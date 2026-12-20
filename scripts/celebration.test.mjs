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
// Fan i of the whole crowd: its chunk and slot.
const fanPosition = (crowd, i) => { const {mesh, index} = crowd.fan(i); return position(mesh, index) }
const fanScale = (crowd, i) => { const {mesh, index} = crowd.fan(i); return scaleOf(mesh, index) }
const fanColor = (crowd, i, attribute) => { const {mesh, index} = crowd.fan(i); return new THREE.Color().fromBufferAttribute(attribute(mesh), index) }
// Top of a fan's head above the instance origin (the floor or seat pan).
const headTop = crowd => mesh => { mesh.geometry.computeBoundingBox(); return mesh.geometry.boundingBox.max.y }

for (const where of sites) {
  test(`${where.name} · recibimiento seats a fan on every seat, packs the terraces and toggles`, async () => {
    const {server, bowl, standFloor, site, createCelebration} = await load(where)
    try {
      const party = createCelebration(bowl.locations, {colors: site.flag, band: site.flagBand, floor: standFloor, lite: false})
      assert.equal(party.group.visible, false, 'off until the button is pressed')
      assert.equal(party.tick(0), false, 'no frames while off')

      const seats = bowl.locations.filter(p => p.kind === 'seat')
      const terraces = bowl.locations.filter(p => p.kind === 'standing')
      const {crowd} = party
      const {seated, standing} = crowd
      assert.equal(seated, seats.length)
      assert.equal(crowd.count, seated + standing)
      assert.equal(crowd.chunks.reduce((n, mesh) => n + mesh.count, 0), crowd.count, 'every fan in exactly one chunk')

      // Fans sit on their own seat, with the head below the eye of the
      // row behind so the pitch stays in view from every seat.
      for (let i = 0; i < seats.length; i += 97) {
        const p = seats[i], at = fanPosition(crowd, i)
        assert.ok(Math.hypot(at.x - p.x, at.z - p.z) < 1e-3, `fan ${i} off its seat`)
        const top = at.y + headTop(crowd)(crowd.fan(i).mesh) - p.y
        assert.ok(top > 1.1 && top < 1.3, `seated head top ${top.toFixed(2)}`)
      }

      // Terraces are filled at standing density, on the terrace floor.
      assert.ok(standing >= terraces.length * 30, `${standing} standing fans for ${terraces.length} terrace spots`)
      for (let i = seated; i < crowd.count; i += 31) {
        const at = fanPosition(crowd, i)
        const near = terraces.reduce((a, p) => Math.min(a, Math.hypot(at.x - p.x, at.z - p.z)), Infinity)
        assert.ok(near < 7, `standing fan ${i} is ${near.toFixed(1)} m from any terrace`)
      }

      // Shirts in club colours.
      const share = hex => {
        const got = new THREE.Color()
        let n = 0
        for (let i = 0; i < crowd.count; i++) if (fanColor(crowd, i, mesh => mesh.instanceColor).getHex() === hex) n++
        return n / crowd.count
      }
      for (const hex of site.flag) assert.ok(share(hex) > .25, `colour ${hex.toString(16)} share ${share(hex).toFixed(2)}`)

      // The viewer's own fan steps aside, and comes back.
      const mine = seats[1234]
      party.vacate(mine.id)
      assert.equal(fanScale(crowd, 1234), 0)
      for (let i = 0; i < party.flags.count; i++) {
        if (scaleOf(party.flags, i) === 0) continue
        const at = position(party.flags, i)
        assert.ok(Math.hypot(at.x - mine.x, at.z - mine.z) > 4, 'a flag waves in front of the viewer')
      }
      party.vacate(null)
      assert.notEqual(fanScale(crowd, 1234), 0)

      // From a terrace the fans ahead open a gap toward the pitch, or the
      // view would be a wall of backs.
      const spot = terraces[Math.floor(terraces.length / 2)]
      party.vacate(spot.id)
      const ahead = new THREE.Vector2(-spot.x, -spot.z).normalize()
      const blocking = (scale, at) => {
        if (scale === 0) return false
        const along = (at.x - spot.x) * ahead.x + (at.z - spot.z) * ahead.y
        const lateral = Math.abs((at.x - spot.x) * ahead.y - (at.z - spot.z) * ahead.x)
        return along > 0 && along < 12 && lateral < .6
      }
      for (let i = seated; i < crowd.count; i++) assert.ok(!blocking(fanScale(crowd, i), fanPosition(crowd, i)), `fan ${i} blocks the terrace view`)
      for (let i = 0; i < party.flags.count; i++) assert.ok(!blocking(scaleOf(party.flags, i), position(party.flags, i)), `flag ${i} blocks the terrace view`)
      party.vacate(null)

      party.set(true, 10)
      assert.equal(party.group.visible, true)
      assert.equal(party.tick(10.5), true, 'continuous frames while it runs')
      party.set(false, 12)
      assert.equal(party.group.visible, false)
      assert.equal(party.tick(12.1), false)

      // Lite keeps the effect but trims the crowd and the paper.
      const lite = createCelebration(bowl.locations, {colors: site.flag, band: site.flagBand, floor: standFloor, lite: true})
      assert.ok(lite.crowd.count < crowd.count * .8 && lite.crowd.count > crowd.count * .4)
      assert.ok(lite.confetti.geometry.getAttribute('a').count < party.confetti.geometry.getAttribute('a').count)
    } finally {
      await server.close()
    }
  })

  test(`${where.name} · recibimiento draws only the crowd chunks in view, simplified only below half a pixel`, async () => {
    const {server, bowl, standFloor, site, createCelebration} = await load(where)
    try {
      const party = createCelebration(bowl.locations, {colors: site.flag, band: site.flagBand, floor: standFloor, lite: false})
      const {crowd} = party
      const seats = bowl.locations.filter(p => p.kind === 'seat')
      assert.ok(crowd.chunks.length > 20, `${crowd.chunks.length} chunks`)
      for (const mesh of crowd.chunks) assert.ok(mesh.count <= crowd.chunkSize, `chunk of ${mesh.count}`)

      // The simplified fan stays within crowd.error of the detailed one in
      // every direction (support functions of two convex parts).
      const support = (geometry, part, u) => {
        const p = geometry.getAttribute('position'), k = geometry.getAttribute('part')
        let best = -Infinity
        for (let i = 0; i < p.count; i++) if (k.getX(i) === part) best = Math.max(best, p.getX(i) * u.x + p.getY(i) * u.y + p.getZ(i) * u.z)
        return best
      }
      const u = new THREE.Vector3()
      for (const [detailed, simple] of crowd.lods) {
        for (let n = 0; n < 300; n++) {
          u.randomDirection()
          for (const part of [0, 1]) {
            const gap = Math.abs(support(detailed, part, u) - support(simple, part, u))
            assert.ok(gap <= crowd.error + 1e-6, `LOD gap ${gap.toFixed(3)} m over ${crowd.error.toFixed(3)} m`)
          }
        }
        assert.ok(simple.index ? simple.index.count < detailed.index.count : simple.getAttribute('position').count < detailed.getAttribute('position').count * .7)
      }

      // Each chunk's box holds its fans, feet to the top of a jumping head.
      for (let i = 0; i < crowd.count; i += 5) {
        const {mesh} = crowd.fan(i), at = fanPosition(crowd, i)
        const chest = at.clone().setY(at.y + headTop(crowd)(mesh) - .3)
        assert.ok(mesh.boundingBox.containsPoint(chest), `fan ${i} outside its chunk`)
        assert.ok(mesh.boundingBox.max.y >= at.y + headTop(crowd)(mesh), `fan ${i} head above its chunk`)
      }

      // Heads wear skin, shirts the club colours: one draw per chunk.
      for (const mesh of crowd.chunks.slice(0, 5)) assert.ok(mesh.geometry.getAttribute('skin'), 'per-fan skin tone')

      party.set(true, 0)
      const height = 720
      for (const seat of [seats[Math.floor(seats.length / 3)], seats[seats.length - 40]]) {
        const camera = new THREE.PerspectiveCamera(60, 16 / 9, .2, 3000)
        camera.position.set(seat.x, seat.y + 1.16, seat.z)
        camera.lookAt(0, 0, 0)
        camera.updateMatrixWorld()
        const versions = crowd.chunks.map(mesh => mesh.instanceMatrix.version)
        party.tick(1.3, camera, height)
        const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
        const focal = height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
        let shown = 0, simplified = 0, triangles = 0, inside = 0
        crowd.chunks.forEach((mesh, c) => {
          const inView = frustum.intersectsBox(mesh.boundingBox)
          assert.equal(mesh.visible, inView, `chunk ${c} visibility`)
          if (!inView) {
            if (c >= crowd.firstStandingChunk) assert.equal(mesh.instanceMatrix.version, versions[c], `chunk ${c} jumps out of view`)
            return
          }
          shown += mesh.count
          triangles += mesh.count * mesh.geometry.getAttribute('position').count / 3
          if (c >= crowd.firstStandingChunk) assert.ok(mesh.instanceMatrix.version > versions[c], `chunk ${c} frozen in view`)
          if (crowd.lods.some(([, simple]) => mesh.geometry.getAttribute('position').array === simple.getAttribute('position').array)) {
            simplified += mesh.count
            // Every fan of a simplified chunk, at its feet, chest and head
            // top: a shift of crowd.error moves it at most half a pixel.
            for (let i = 0; i < mesh.count; i += 3) {
              const at = position(mesh, i)
              for (const lift of [0, .8, headTop(crowd)(mesh)]) {
                const v = at.clone().setY(at.y + lift).applyMatrix4(camera.matrixWorldInverse)
                const z = -v.z, x = v.x / z, y = v.y / z
                if (!frustum.containsPoint(at.clone().setY(at.y + lift))) continue
                const shift = crowd.error * focal * Math.hypot(1, x, y) / z
                assert.ok(shift <= .5 + 1e-9, `chunk ${c} fan ${i} simplified with a ${shift.toFixed(2)} px shift`)
              }
            }
          }
        })
        // Nothing the camera can see is dropped.
        // A fan's own box: half a metre around its feet, up to its head.
        const own = new THREE.Box3()
        for (let i = 0; i < crowd.count; i++) {
          const {mesh} = crowd.fan(i), at = fanPosition(crowd, i)
          own.min.set(at.x - .3, at.y, at.z - .3)
          own.max.set(at.x + .3, at.y + headTop(crowd)(mesh) + .11, at.z + .3)
          if (!frustum.intersectsBox(own)) continue
          inside++
          assert.ok(mesh.visible, `fan ${i} in view but culled`)
        }
        // Chunks are compact: few fans out of view are drawn with them
        // (measured: 1.2 times the fans in view at River, 1.5 at Boca, where
        // the frustum's sides cut across the steep, curved tiers).
        assert.ok(shown < inside * 1.6 + crowd.chunkSize, `${shown} fans drawn, ${inside} in view`)
        const all = crowd.count * crowd.lods[0][0].getAttribute('position').count / 3
        assert.ok(triangles < all * .7, `${triangles} of ${all} triangles`)
        assert.ok(simplified > shown * .2, `${simplified} of ${shown} drawn fans simplified`)
      }

      // Without a camera (tests, export) everything stays drawable.
      party.tick(2)
      for (const mesh of crowd.chunks) assert.equal(mesh.visible, true)
    } finally {
      await server.close()
    }
  })

  test(`${where.name} · hinchada preset, per-element toggles, big flags and coloured smoke`, async () => {
    const {server, bowl, standFloor, site, createCelebration, PARTS, luminance} = await load(where)
    try {
      const party = createCelebration(bowl.locations, {colors: site.flag, band: site.flagBand, floor: standFloor, lite: false})
      assert.deepEqual(PARTS, ['crowd', 'flags', 'banners', 'smoke', 'confetti', 'flares', 'fireworks'])
      // The default ("hinchada") has every element on.
      for (const part of PARTS) assert.equal(party.parts[part], true, part)
      party.set(true, 0)
      const shown = () => Object.fromEntries(PARTS.map(part => [part, party.objects[part].some(o => o.visible)]))
      for (const part of PARTS) {
        party.setParts({[part]: false})
        assert.equal(shown()[part], false, `${part} off`)
        for (const other of PARTS) if (other !== part) assert.equal(shown()[other], true, `${other} stays on`)
        party.setParts({[part]: true})
        assert.equal(shown()[part], true, `${part} back on`)
      }

      // One big flag per terrace stand, unrolled over the heads of the
      // standing fans, from the top edge down.
      const terraces = bowl.locations.filter(p => p.kind === 'standing')
      const {banners} = party
      assert.ok(banners.length >= 2, `${banners.length} big flags`)
      let worst = 0
      for (const banner of banners) {
        const p = banner.geometry.getAttribute('position'), uv = banner.geometry.getAttribute('uv')
        for (let i = 0; i < p.count; i += 7) {
          // Boca's terraces are stacked: the nearest spot in space, not in plan.
          const gap = t => Math.hypot(t.x - p.getX(i), t.y + 2.5 - p.getY(i), t.z - p.getZ(i))
          const near = terraces.reduce((best, t) => gap(t) < gap(best) ? t : best)
          assert.ok(Math.hypot(near.x - p.getX(i), near.z - p.getZ(i)) < 9, 'big flag over a terrace')
          // Over the heads (1.72 m) even at the bottom of a wave.
          const [fx, under, fz] = standFloor(near, p.getX(i), p.getZ(i))
          // Past the terrace's edge the floor is clamped: no fans there.
          if (Math.hypot(fx - p.getX(i), fz - p.getZ(i)) > .3) continue
          assert.ok(p.getY(i) - banner.userData.swing / 2 - under > 1.75, `big flag ${(p.getY(i) - under).toFixed(2)} m above the terrace floor`)
          // and within reach of raised hands.
          worst = Math.max(worst, p.getY(i) - under)
        }
        // Bounds hold the cloth at full swing.
        banner.geometry.computeBoundingBox()
        assert.ok(banner.geometry.boundingSphere.radius >= banner.geometry.boundingBox.getSize(new THREE.Vector3()).length() / 2 + banner.userData.swing - 1e-6)
        assert.ok(uv.count > 200, 'a cloth needs a fine grid to fold')
        // Seen from above, the front face (DoubleSide flips a back face's normal).
        const n = banner.geometry.getAttribute('normal')
        for (let i = 0; i < n.count; i++) assert.ok(n.getY(i) > .2, `normal ${n.getY(i).toFixed(2)} faces up`)
      }
      assert.ok(worst < 3.6, `big flag up to ${worst.toFixed(2)} m above the floor`)
      // Together they cover most of the standing crowd (a fan stands on
      // about 0.62 m by 0.62 m).
      const area = banners.reduce((sum, banner) => {
        const p = banner.geometry.getAttribute('position'), index = banner.geometry.index
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
        for (let k = 0; k < index.count; k += 3) {
          a.fromBufferAttribute(p, index.getX(k)); b.fromBufferAttribute(p, index.getX(k + 1)); c.fromBufferAttribute(p, index.getX(k + 2))
          sum += b.sub(a).cross(c.sub(a)).length() / 2
        }
        return sum
      }, 0)
      assert.ok(area > party.crowd.standing * .62 ** 2 * .6, `big flags cover ${area.toFixed(0)} m²`)
      // Lowered from the top: nothing at the start, all of it after the drop.
      party.set(true, 100)
      party.tick(100)
      assert.equal(banners[0].material.userData.uniforms.reveal.value, 0)
      party.tick(100 + party.timing.drop + 1)
      assert.equal(banners[0].material.userData.uniforms.reveal.value, 1)

      // Coloured smoke in the club colours, matte (below bloom).
      const {colouredSmoke} = party
      assert.equal(colouredSmoke.material.transparent, true)
      assert.equal(colouredSmoke.material.depthWrite, false)
      const tint = colouredSmoke.geometry.getAttribute('tint')
      const hexes = new Set()
      for (let i = 0; i < tint.count; i++) hexes.add(new THREE.Color(tint.getX(i), tint.getY(i), tint.getZ(i)).getHex())
      for (const hex of site.flag) assert.ok(hexes.has(new THREE.Color(hex).getHex()), `smoke colour ${hex.toString(16)}`)
      assert.ok(party.levels.colouredSmoke < 1.5)

      // Papelitos: most sheets in club colours.
      const b = party.confetti.geometry.getAttribute('b')
      let coloured = 0
      for (let i = 0; i < b.count; i++) if (b.getW(i) > 0) coloured++
      assert.ok(coloured / b.count > .6, `coloured paper ${(coloured / b.count).toFixed(2)}`)
    } finally {
      await server.close()
    }
  })

  test(`${where.name} · only flares and fireworks cross the bloom threshold`, async () => {
    const {server, bowl, standFloor, site, createCelebration, luminance} = await load(where)
    try {
      const party = createCelebration(bowl.locations, {colors: site.flag, band: site.flagBand, floor: standFloor, lite: false})
      const BLOOM = 3.6
      for (const mesh of party.crowd.chunks) assert.ok(mesh.material instanceof THREE.MeshLambertMaterial, 'crowd is matte')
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
