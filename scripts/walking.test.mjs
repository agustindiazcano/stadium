// Run with node --test scripts/walking.test.mjs. Load the same TypeScript
// modules as the browser without constructing a renderer or a fake DOM.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createServer} from 'vite'

const vite = await createServer({server: {middlewareMode: true, hmr: false}, optimizeDeps: {noDiscovery: true}})
const {buildBowl, findPlace, oval, tierProfile, boundaries} = await vite.ssrLoadModule('/src/bowl.ts')
const {EYES, standFloor, walk, ovalCoords} = await vite.ssrLoadModule('/src/walking.ts')
await vite.close()

const bowl = buildBowl()
const forward = {forward: 1, right: 0, up: 0, run: false}
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`)

test('standing up preserves the horizontal position and tread height at every location', () => {
  for (const p of bowl.locations) {
    const [x, y, z] = standFloor(p, p.x, p.z)
    close(Math.hypot(x - p.x, z - p.z), 0, .01)
    // Accessible points sit 4.5 cm forward of the tread centre, on a 43% slope.
    close(y, p.y + EYES, p.kind === 'accessible' ? .02 : .003)
  }
})

test('walking speed is independent of view direction and diagonals, with analog control', () => {
  for (const yaw of [0, 1.1, Math.PI, -2.2]) {
    for (const right of [-1, 0, 1]) {
      const [x, y, z] = walk({x: 0, z: 0}, yaw, {...forward, right}, 1)
      close(Math.hypot(x, z), 4.5)
      close(y, EYES)
    }
    for (const [input, speed] of [[{forward: .4}, 1.8], [{run: true}, 8]]) {
      const [x, y, z] = walk({x: 0, z: 0}, yaw, {...forward, ...input}, 1)
      close(x, speed * Math.sin(yaw))
      close(z, speed * Math.cos(yaw))
      close(y, EYES)
    }
  }
})

test('the pitch is flat and the player stays inside the boards and outside both nets', () => {
  for (const sign of [-1, 1]) {
    const [x, y, z] = walk({x: 0, z: 0}, sign * Math.PI / 2, forward, 20)
    assert.ok(sign * x > 51 && sign * x <= 52.1)
    close(y, EYES)
    close(z, 0)
    const end = walk({x: 0, z: 6}, sign * Math.PI / 2, forward, 20)
    assert.ok(sign * end[0] >= 57 && sign * end[0] < 58)
    const side = walk({x: 0, z: 0}, 0, {...forward, forward: sign}, 20)
    assert.ok(sign * side[2] > 37 && sign * side[2] <= 38.25)
  }
})

test('walking up a stand follows the slope continuously and stops before the edge', () => {
  for (const code of ['103', '204', '302', '403']) {
    const p = findPlace(bowl, code, 1, 3)
    const tier = p.section.tier
    let {x, y, z} = p
    y += EYES
    for (let i = 0; i < 550; i++) {
      const next = walk({x, z}, p.yaw, forward, 1 / 40, p)
      assert.ok(next[1] >= y - 1e-5 && next[1] < y + .055)
      ;[x, y, z] = next
    }
    assert.ok(y > p.y + EYES + 1)
    assert.ok(y <= tierProfile(tier, [20, 14, 11, 32][tier]).height + EYES + .01)
  }
})

test('upper portals and the internal Media stairs are outside the walking surface', () => {
  for (const [tier, code, row] of [[3, '403', 12], [2, '302', 1]]) {
    const p = findPlace(bowl, code, 1, 3)
    const at = boundaries(tier, 0)[2]
    const [x, , z] = oval(at, tierProfile(tier, row).depth, 0)
    const [cx, , cz] = standFloor(p, x, z)
    const pos = ovalCoords(cx, cz)
    assert.ok(Math.abs(pos.angle - at) > (tier === 3 ? .017 : .008))
  }
})
