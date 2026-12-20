import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as THREE from 'three'
import {createServer} from 'vite'

// Canvas painting has no bearing on vertex locations.
function build(createStadium) {
  const ctx = new Proxy({
    createImageData: () => ({data: []}),
    getImageData: () => ({data: []}),
    createRadialGradient: () => ({addColorStop() {}}),
    createLinearGradient: () => ({addColorStop() {}}),
  }, {get: (o, k) => o[k] ?? (() => {})})
  const group = new THREE.Group()
  globalThis.document = {createElement: () => ({getContext: () => ctx})}
  try {
    createStadium(group, {})
    group.updateMatrixWorld()
    return group
  } finally {
    delete globalThis.document
  }
}

// Every opaque triangle a seat camera draws. Layer 1 (the exterior shell) is
// switched off from the seats, so it cannot be what closes the bowl there.
function opaqueTriangles(group) {
  const list = []
  const world = new THREE.Matrix4(), v = new THREE.Vector3()
  group.traverse(o => {
    if (!o.isMesh || o.material.transparent || !(o.layers.mask & 1)) return
    const {index, attributes: {position}} = o.geometry
    const count = index?.count ?? position.count
    for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) {
      if (o.isInstancedMesh) {
        o.getMatrixAt(i, world)
        world.premultiply(o.matrixWorld)
      } else world.copy(o.matrixWorld)
      for (let j = 0; j < count; j++) {
        v.fromBufferAttribute(position, index ? index.getX(j) : j).applyMatrix4(world)
        list.push(v.x, v.y, v.z)
      }
    }
  })
  return new Float32Array(list)
}

// Directions from `eye` that no opaque triangle covers: where the sky shows.
// Each triangle is binned by its angular bounds, then rays inside the bounds
// are tested exactly.
function openDirections(eye, triangles, azimuths, elevations) {
  const step = 1 / 4, rows = elevations / step, cols = 360 / step
  const covered = new Uint8Array(rows * cols)
  const dirs = new Float32Array(rows * cols * 3)
  const rad = Math.PI / 180
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const el = (r + .5) * step * rad, az = (c + .5) * step * rad
    dirs.set([Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)], (r * cols + c) * 3)
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const ray = new THREE.Ray(eye.clone(), new THREE.Vector3()), hit = new THREE.Vector3()
  const angles = p => {
    const x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z
    return [Math.atan2(z, x) / rad, Math.atan2(y, Math.hypot(x, z)) / rad]
  }
  for (let i = 0; i < triangles.length; i += 9) {
    a.fromArray(triangles, i); b.fromArray(triangles, i + 3); c.fromArray(triangles, i + 6)
    const pts = [a, b, c].map(angles)
    let lo = Math.min(...pts.map(p => p[1])), hi = Math.max(...pts.map(p => p[1]))
    if (hi < 0 || lo > elevations) continue
    let az = pts.map(p => (p[0] + 360) % 360)
    // Triangles that wrap the 0/360 seam, or sit right over the eye, are
    // tested against the whole ring of azimuths.
    let az0 = Math.min(...az), az1 = Math.max(...az)
    if (az1 - az0 > 180) { az0 = 0; az1 = 360 }
    const near = [a, b, c].some(p => p.distanceTo(eye) < 3)
    if (near) { lo = 0; hi = elevations; az0 = 0; az1 = 360 }
    const r0 = Math.max(0, Math.floor(lo / step) - 1), r1 = Math.min(rows - 1, Math.ceil(hi / step) + 1)
    const c0 = Math.floor(az0 / step) - 1, c1 = Math.ceil(az1 / step) + 1
    for (let r = r0; r <= r1; r++) for (let k = c0; k <= c1; k++) {
      const cell = r * cols + ((k % cols) + cols) % cols
      if (covered[cell]) continue
      ray.direction.fromArray(dirs, cell * 3)
      if (ray.intersectTriangle(a, b, c, false, hit)) covered[cell] = 1
    }
  }
  const open = []
  for (let cell = 0; cell < covered.length; cell++) {
    if (!covered[cell]) open.push(new THREE.Vector3().fromArray(dirs, cell * 3))
  }
  return open
}

test('River · from a Baja inferior seat no sky shows through the closed band under the Alta', async () => {
  const server = await createServer({server: {middlewareMode: true, hmr: false, ws: false}, optimizeDeps: {noDiscovery: true}})
  try {
    const {createStadium, soffit} = await server.ssrLoadModule('/src/stadium.ts')
    const {buildBowl, findPlace, eyeHeight, ellipseX, ellipseZ, crown, rowCounts, tierProfile} =
      await server.ssrLoadModule('/src/bowl.ts')
    const seat = findPlace(buildBowl(), '103', 3, 15)
    assert.ok(seat, 'seat 103/3/15 exists')
    const eye = new THREE.Vector3(seat.x, seat.y + eyeHeight(seat), seat.z)
    const open = openDirections(eye, opaqueTriangles(build(createStadium)), 360, 45)

    // Depth outside the bowl ellipse of a ground position.
    const depth = (x, z) => {
      let lo = -ellipseZ, hi = 200
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2
        if ((x / (ellipseX + m)) ** 2 + (z / (ellipseZ + m)) ** 2 > 1) lo = m
        else hi = m
      }
      return (lo + hi) / 2
    }
    // The enclosed band: behind the last Media row and under the Alta soffit.
    const media = tierProfile(2, rowCounts[2] - 1)
    const back = media.depth + .82 + 1
    const leaks = []
    for (const dir of open) {
      for (let t = 1; t < 260; t += .25) {
        const p = eye.clone().addScaledVector(dir, t)
        const d = depth(p.x, p.z)
        if (d > back && d < crown - 1 && p.y > media.height + .5 && p.y < soffit(d) - .3) {
          leaks.push(`az ${(Math.atan2(dir.z, dir.x) * 180 / Math.PI).toFixed(1)}° el ${(Math.asin(dir.y) * 180 / Math.PI).toFixed(1)}°`
            + ` through depth ${d.toFixed(1)} m, height ${p.y.toFixed(1)} m`)
          break
        }
      }
    }
    assert.equal(leaks.length, 0, `${leaks.length} sky rays cross the band: ${leaks.slice(0, 6).join('; ')}`)
  } finally {
    await server.close()
  }
})
