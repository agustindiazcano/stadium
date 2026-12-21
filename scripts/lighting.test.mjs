import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as THREE from 'three'
import {createServer} from 'vite'

const serve = () => createServer({server: {middlewareMode: true, hmr: false, ws: false}, optimizeDeps: {noDiscovery: true}})

// Canvas painting has no bearing on lights or geometry.
function withCanvas(build) {
  const ctx = new Proxy({
    createImageData: () => ({data: []}),
    getImageData: () => ({data: []}),
    createRadialGradient: () => ({addColorStop() {}}),
    createLinearGradient: () => ({addColorStop() {}}),
    measureText: () => ({width: 10}),
  }, {get: (o, k) => o[k] ?? (() => {})})
  globalThis.document = {createElement: () => ({getContext: () => ctx})}
  try { return build() } finally { delete globalThis.document }
}

test('Lighting · sky and sun keep a clear-sky balance without crossing the bloom threshold', async () => {
  const server = await serve()
  try {
    const {rig, PEAK, ALBEDO} = await server.ssrLoadModule('/src/lighting.ts')
    for (const [mode, name] of ['day', 'dusk', 'night'].entries()) {
      const {sun, hemisphere, fill} = rig[mode]
      const elevation = Math.atan2(sun.position[1], Math.hypot(sun.position[0], sun.position[2]))
      const fillElevation = Math.atan2(fill.position[1], Math.hypot(fill.position[0], fill.position[2]))
      const direct = sun.intensity * Math.sin(elevation)
      const diffuse = hemisphere.skyLight + fill.intensity * Math.sin(fillElevation)
      // A white wall square to the sun gets the sun and half of sky and
      // ground; it must stay where the bloom threshold (3.6) was measured
      // to be safe.
      const peak = sun.intensity + (hemisphere.skyLight + hemisphere.groundLight) / 2
      assert.ok(peak <= PEAK, `${name}: sun-facing peak ${peak.toFixed(3)}`)
      if (name === 'night') {
        // At night the floodlights are the light; sky and moon are a fraction.
        assert.ok(diffuse + direct < .6, `night ambient ${(diffuse + direct).toFixed(3)}`)
        continue
      }
      // Clear sky: with the sun at 55° the sky gives 13–20 % of the light
      // on the ground, with the sun at 15° 35–50 %.
      const share = diffuse / (diffuse + direct)
      const [low, high] = name === 'day' ? [.13, .2] : [.35, .5]
      assert.ok(share >= low && share <= high, `${name} diffuse share ${share.toFixed(3)}`)
      // Light thrown back from below: albedo times the light on the ground.
      const bounce = ALBEDO * (diffuse + direct)
      assert.ok(Math.abs(hemisphere.groundLight - bounce) / bounce < .1, `${name} ground light ${hemisphere.groundLight} vs ${bounce.toFixed(3)}`)
      assert.ok(ALBEDO >= .15 && ALBEDO <= .3)
    }
  } finally {
    await server.close()
  }
})

test('Lighting · floodlights cast shadows, and the Alta shades the wall behind the Media', async () => {
  const server = await serve()
  try {
    globalThis.matchMedia ??= () => ({matches: false})
    const {createFixtures} = await server.ssrLoadModule('/src/fixtures.ts')
    const {createStadium, MEDIA_BACK, soffit, inLounge, CEILING} = await server.ssrLoadModule('/src/stadium.ts')
    const {oval} = await server.ssrLoadModule('/src/bowl.ts')
    const scene = new THREE.Group()
    withCanvas(() => { createFixtures(scene, {}); createStadium(scene, {}) })
    scene.updateMatrixWorld(true)
    const floods = []
    scene.traverse(o => { if (o.isSpotLight) floods.push(o) })
    assert.equal(floods.length, 6)
    for (const flood of floods) {
      assert.equal(flood.castShadow, true, 'floodlight casts shadows')
      assert.ok(flood.shadow.mapSize.x >= 512)
      // The far stands lie up to ~250 m away.
      assert.ok(flood.shadow.camera.far >= 260)
    }

    // A floodlight across the pitch, 43 m up, does see the foot of the
    // back wall under the Alta lip; higher up the Alta hides it. Every line
    // that any opaque surface blocks must be blocked by one that casts a
    // shadow, or the map lets the beam through.
    const opaque = [], casters = []
    scene.traverse(o => {
      if (!o.isMesh || o.material.transparent) return
      opaque.push(o)
      if (o.castShadow) casters.push(o)
    })
    const ray = new THREE.Raycaster()
    const leaks = [], seen = []
    for (let k = 0; k < 48; k++) {
      const angle = (k + .5) * 2 * Math.PI / 48
      for (const h of [20, 22.5, 25]) {
        if (h > soffit(MEDIA_BACK) - .2) continue
        // Inside a lounge the wall only starts above the room's ceiling.
        if (inLounge(angle) && h < CEILING) continue
        const target = new THREE.Vector3(...oval(angle, MEDIA_BACK - .05, h))
        for (const flood of floods) {
          const from = flood.getWorldPosition(new THREE.Vector3())
          const toward = target.clone().sub(from)
          ray.set(from, toward.clone().normalize())
          ray.far = toward.length() - .1
          const shadowed = ray.intersectObjects(casters, false).length > 0
          if (!shadowed && ray.intersectObjects(opaque, false).length) leaks.push(`${angle.toFixed(2)} rad, ${h} m by ${ray.intersectObjects(opaque, false)[0].object.name}`)
          if (!shadowed && h >= 22.5) seen.push(`${angle.toFixed(2)} rad, ${h} m`)
        }
      }
    }
    assert.equal(leaks.length, 0, `blocked only by surfaces without shadows: ${leaks.slice(0, 6).join('; ')}`)
    assert.equal(seen.length, 0, `floodlights reach the upper wall at ${seen.slice(0, 6).join('; ')}`)
  } finally {
    await server.close()
  }
})
