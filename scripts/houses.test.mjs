import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import * as THREE from 'three'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } })
after(() => server.close())
const { buildHouses } = await server.ssrLoadModule('/apps/bombonera/houses.ts')

function build(buildings, roads) {
  globalThis.document = {
    createElement: () => {
      const context = new Proxy({
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      }, { get: (target, key) => target[key] ?? (() => {}) })
      const canvas = { getContext: () => context }
      context.canvas = canvas
      return canvas
    },
  }
  try {
    const city = buildHouses(buildings, roads)
    city.group.updateMatrixWorld(true)
    return city
  } finally {
    delete globalThis.document
  }
}

test('houses keep the roof height, full footprint and outward wall normals', () => {
  const footprint = [[0, 0], [12, 0], [12, 5], [5, 5], [5, 14], [0, 14]]
  for (const pts of [footprint, [...footprint].reverse()]) {
    const { group } = build([{ h: 6.4, k: 'house', pts }], [])
    const hit = (p, d) => new THREE.Raycaster(new THREE.Vector3(...p), new THREE.Vector3(...d)).intersectObject(group)[0]
    for (const [x, z] of [[2, 10], [10, 1]]) assert.ok(Math.abs(hit([x, 30, z], [0, -1, 0]).point.y - 6.4) < 1e-5)
    assert.equal(hit([10, 30, 10], [0, -1, 0]), undefined)
    assert.equal(hit([-2, .02, 10], [1, 0, 0]).point.x, 0)
    assert.equal(hit([15, .02, 1], [-1, 0, 0]).point.x, 12)
  }
})

test('street-facing lots mix access and windows and gain night-time emission', () => {
  const house = { h: 0, k: 'yes', pts: [[0, 0], [10, 0], [10, 8], [0, 8]] }
  const roads = [{ w: 8, c: 'residential', b: 0, pts: [[-12, -8], [24, -8]] }]
  const first = build([house], roads)
  const second = build([house], roads)
  const [mesh] = first.group.children
  const { position, uv } = mesh.geometry.attributes
  assert.deepEqual(position.array, second.group.children[0].geometry.attributes.position.array)
  const groundTiles = []
  let neighbours = 0
  for (let i = 0; i < position.count; i++) {
    if (uv.getY(i) > .5 && uv.getY(i) < .75) {
      assert.equal(position.getZ(i), 0)
      groundTiles.push(Math.floor(uv.getX(i) * 16) % 8)
    }
    if (position.getZ(i) === 8) neighbours++
  }
  // Each module contributes its four vertices. A residential lot has just
  // one entrance, with window bays occupying the rest of the frontage.
  assert.equal(groundTiles.length, 12)
  assert.equal(groundTiles.filter(tile => tile === 0 || tile === 6).length, 4)
  assert.ok(groundTiles.filter(tile => [1, 2, 7].includes(tile)).length >= 4)
  assert.ok(neighbours > 0)
  const height = new THREE.Box3().setFromObject(first.group).max.y
  assert.ok(height >= 3.7 && height <= 8.5)
  first.setTime(2)
  assert.ok(mesh.material.emissiveIntensity > .5)
  first.setTime(0)
  assert.equal(mesh.material.emissiveIntensity, 0)
})
