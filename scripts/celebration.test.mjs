import assert from 'node:assert/strict'
import {test} from 'node:test'
import {resolve} from 'node:path'
import * as THREE from 'three'
import {createServer} from 'vite'

const sites = [
  {name: 'River', mode: undefined, base: '/src/', engine: '/src/celebration.ts'},
  {name: 'Boca', mode: 'bombonera', base: '/', engine: '/@fs' + resolve('src/celebration.ts')},
]

async function load({mode, base, engine}) {
  const server = await createServer({mode, server: {middlewareMode: true, hmr: false, ws: false}, optimizeDeps: {noDiscovery: true}})
  const get = file => server.ssrLoadModule(file)
  try {
    const [{buildBowl}, {standFloor}, {site}, celebration] = await Promise.all([
      get(base + 'bowl.ts'), get(base + 'walking.ts'), get(base + 'identity.ts'), get(engine),
    ])
    return {server, bowl: buildBowl(), standFloor, site, ...celebration}
  } catch (error) {
    await server.close()
    throw error
  }
}

const position = (mesh, i) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(mesh.instanceMatrix.array, i * 16))
const scaleOf = (mesh, i) => new THREE.Matrix4().fromArray(mesh.instanceMatrix.array, i * 16).determinant()

for (const where of sites) {
  test(`${where.name} · recibimiento seats a fan on every seat, packs the terraces and toggles`, async () => {
    const {server, bowl, standFloor, site, createCelebration} = await load(where)
    try {
      const party = createCelebration(bowl.locations, {colors: site.flag, band: site.flagBand, floor: standFloor, lite: false})
      assert.equal(party.group.visible, false, 'off until the button is pressed')
      assert.equal(party.tick(0), false, 'no frames while off')

      const seats = bowl.locations.filter(p => p.kind === 'seat')
      const terraces = bowl.locations.filter(p => p.kind === 'standing')
      const {bodies, heads, seated, standing} = party.crowd
      assert.equal(seated, seats.length)
      assert.equal(bodies.count, seated + standing)
      assert.equal(heads.count, bodies.count)

      // Fans sit on their own seat, with the head below the eye of the
      // row behind so the pitch stays in view from every seat.
      for (let i = 0; i < seats.length; i += 97) {
        const p = seats[i], at = position(heads, i)
        assert.ok(Math.hypot(at.x - p.x, at.z - p.z) < 1e-3, `fan ${i} off its seat`)
        const top = at.y + party.crowd.head / 2 - p.y
        assert.ok(top > 1.1 && top < 1.3, `seated head top ${top.toFixed(2)}`)
      }

      // Terraces are filled at standing density, on the terrace floor.
      assert.ok(standing >= terraces.length * 30, `${standing} standing fans for ${terraces.length} terrace spots`)
      for (let i = seated; i < bodies.count; i += 31) {
        const at = position(heads, i)
        const near = terraces.reduce((a, p) => Math.min(a, Math.hypot(at.x - p.x, at.z - p.z)), Infinity)
        assert.ok(near < 7, `standing fan ${i} is ${near.toFixed(1)} m from any terrace`)
      }

      // Shirts in club colours.
      const share = hex => {
        const got = new THREE.Color()
        let n = 0
        for (let i = 0; i < bodies.count; i++) if (got.fromBufferAttribute(bodies.instanceColor, i).getHex() === hex) n++
        return n / bodies.count
      }
      for (const hex of site.flag) assert.ok(share(hex) > .25, `colour ${hex.toString(16)} share ${share(hex).toFixed(2)}`)

      // The viewer's own fan steps aside, and comes back.
      const mine = seats[1234]
      party.vacate(mine.id)
      assert.equal(scaleOf(bodies, 1234), 0)
      assert.equal(scaleOf(heads, 1234), 0)
      for (let i = 0; i < party.flags.count; i++) {
        if (scaleOf(party.flags, i) === 0) continue
        const at = position(party.flags, i)
        assert.ok(Math.hypot(at.x - mine.x, at.z - mine.z) > 4, 'a flag waves in front of the viewer')
      }
      party.vacate(null)
      assert.notEqual(scaleOf(bodies, 1234), 0)

      // From a terrace the fans ahead open a gap toward the pitch, or the
      // view would be a wall of backs.
      const spot = terraces[Math.floor(terraces.length / 2)]
      party.vacate(spot.id)
      const ahead = new THREE.Vector2(-spot.x, -spot.z).normalize()
      const blocking = (mesh, i) => {
        if (scaleOf(mesh, i) === 0) return false
        const at = position(mesh, i)
        const along = (at.x - spot.x) * ahead.x + (at.z - spot.z) * ahead.y
        const lateral = Math.abs((at.x - spot.x) * ahead.y - (at.z - spot.z) * ahead.x)
        return along > 0 && along < 12 && lateral < .6
      }
      for (let i = seated; i < bodies.count; i++) assert.ok(!blocking(bodies, i), `fan ${i} blocks the terrace view`)
      for (let i = 0; i < party.flags.count; i++) assert.ok(!blocking(party.flags, i), `flag ${i} blocks the terrace view`)
      party.vacate(null)

      party.set(true, 10)
      assert.equal(party.group.visible, true)
      assert.equal(party.tick(10.5), true, 'continuous frames while it runs')
      party.set(false, 12)
      assert.equal(party.group.visible, false)
      assert.equal(party.tick(12.1), false)

      // Lite keeps the effect but trims the crowd and the paper.
      const lite = createCelebration(bowl.locations, {colors: site.flag, band: site.flagBand, floor: standFloor, lite: true})
      assert.ok(lite.crowd.bodies.count < bodies.count * .8 && lite.crowd.bodies.count > bodies.count * .4)
      assert.ok(lite.confetti.geometry.getAttribute('a').count < party.confetti.geometry.getAttribute('a').count)
    } finally {
      await server.close()
    }
  })

  test(`${where.name} · only flares and fireworks cross the bloom threshold`, async () => {
    const {server, bowl, standFloor, site, createCelebration, luminance} = await load(where)
    try {
      const party = createCelebration(bowl.locations, {colors: site.flag, band: site.flagBand, floor: standFloor, lite: false})
      const BLOOM = 3.6
      assert.ok(party.crowd.bodies.material instanceof THREE.MeshLambertMaterial, 'crowd is matte')
      assert.ok(party.flags.material instanceof THREE.MeshLambertMaterial, 'flags are matte')
      const {flagA, flagB} = party.flags.material.userData.uniforms
      assert.ok(flagA.value.equals(new THREE.Color(site.flag[0])) && flagB.value.equals(new THREE.Color(site.flag[1])))

      const {levels} = party
      assert.ok(levels.confetti < 1.5, `paper ${levels.confetti}`)
      assert.ok(levels.smoke < 1.5, `smoke ${levels.smoke}`)
      assert.ok(luminance(levels.flare) > BLOOM, `flare ${luminance(levels.flare)}`)
      for (const c of levels.fireworks) assert.ok(luminance(c) > BLOOM, `firework ${luminance(c)}`)

      // Sprites stay out of the depth and AO buffers (viewer.ts hides
      // transparent, non-depth-writing objects from GTAO).
      for (const fx of [party.confetti, party.flares, party.smoke, party.fireworks]) {
        assert.equal(fx.material.transparent, true)
        assert.equal(fx.material.depthWrite, false)
      }

      // Flares burn in the terraces, fireworks open above the rim.
      const terraces = bowl.locations.filter(p => p.kind === 'standing')
      const origin = party.flares.geometry.getAttribute('position')
      assert.ok(origin.count >= terraces.length / 3)
      for (let i = 0; i < origin.count; i++) {
        const near = terraces.reduce((a, p) => Math.min(a, Math.hypot(origin.getX(i) - p.x, origin.getZ(i) - p.z)), Infinity)
        assert.ok(near < 7, `flare ${i} outside the terraces`)
      }
      const rim = Math.max(...bowl.locations.map(p => p.y))
      party.set(true, 0)
      for (let t = 0; t < 30; t += .37) {
        party.tick(t)
        for (const c of party.fireworks.material.uniforms.centers.value) {
          assert.ok(c.y > rim + 20, `burst at ${c.y.toFixed(1)} m, rim ${rim.toFixed(1)} m`)
          assert.ok(Math.hypot(c.x, c.z) < 170, 'burst over the stadium')
        }
      }
    } finally {
      await server.close()
    }
  })
}
