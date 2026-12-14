import * as THREE from 'three'
import { Frames, random } from './construction'

// Núñez from OpenStreetMap (scripts/osm-build.mjs): streets, blocks, parks,
// the river shore, building footprints and street trees, in the model frame.
// Data © OpenStreetMap contributors, ODbL.

type P = [number, number]
export type Barrio = {
  roads: { w: number, c: string, b: number, pts: P[] }[]
  rails: P[][]
  areas: { k: string, pts: P[] }[]
  buildings: { h: number, k: string, pts: P[] }[]
  trees: [number, number, number][]
  coast: P[]
}

const areaColours: Record<string, [number, number]> = {
  // colour, layer (higher draws over lower)
  urban: [0x9b9a94, 0], construction: [0x9d8f77, 1], parking: [0x6f7173, 1], rail: [0x75706a, 1],
  grass: [0x6e8a50, 2], park: [0x5d7d47, 2], sand: [0xcbb98d, 2], sport: [0x7b8a69, 2],
  pitch: [0x4f8744, 3], track: [0xa25a40, 3], pool: [0x3f8fb5, 3], water: [0x3b6476, 3],
}
const roadColours: Record<string, number> = {
  motorway: 0x3e4144, motorway_link: 0x43464a, trunk: 0x404346, primary: 0x47494c, secondary: 0x4b4d50,
  tertiary: 0x505255, residential: 0x55575a, unclassified: 0x55575a, living_street: 0x77797a,
  service: 0x5c5e60, pedestrian: 0xa9a49a, footway: 0xb9b3a7, cycleway: 0x8a4e45, path: 0xa39a86, steps: 0xb0aba0,
}

// Flat triangles facing up from a polygon outline.
function fill(target: number[], colours: number[], pts: P[], y: number, colour: THREE.Color) {
  const contour = pts.map(([x, z]) => new THREE.Vector2(x, z))
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
    const [p, q, r] = [pts[a], pts[b], pts[c]]
    const up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]) > 0
    for (const v of up ? [p, q, r] : [p, r, q]) {
      target.push(v[0], y, v[1])
      colours.push(colour.r, colour.g, colour.b)
    }
  }
}

// A strip of constant width along a polyline, mitred at the joints.
function ribbon(target: number[], colours: number[], pts: P[], width: number, y: number, colour: THREE.Color) {
  const half = width / 2
  const offsets = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    let dx = b[0] - a[0], dz = b[1] - a[1]
    const l = Math.hypot(dx, dz) || 1
    dx /= l; dz /= l
    // Miter: scale by 1/cos of half the turn, capped at sharp corners.
    let scale = 1
    if (i > 0 && i < pts.length - 1) {
      const sx = p[0] - pts[i - 1][0], sz = p[1] - pts[i - 1][1], sl = Math.hypot(sx, sz) || 1
      const cos = (sx / sl) * dx + (sz / sl) * dz
      scale = 1 / Math.max(.5, Math.sqrt((1 + cos) / 2))
    }
    return [-dz * half * scale, dx * half * scale]
  })
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], [oa, ob] = [offsets[i - 1], offsets[i]]
    const quad = [[a[0] + oa[0], a[1] + oa[1]], [a[0] - oa[0], a[1] - oa[1]], [b[0] - ob[0], b[1] - ob[1]], [b[0] + ob[0], b[1] + ob[1]]]
    for (const k of [0, 2, 1, 0, 3, 2]) {
      target.push(quad[k][0], y, quad[k][1])
      colours.push(colour.r, colour.g, colour.b)
    }
  }
}

function flatMesh(name: string, positions: number[], colours: number[], layer: number) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => i % 3 === 1 ? 1 : 0), 3))
  // Layers lie a few centimetres apart; from far stands that is below depth
  // precision, so a growing polygon offset keeps each one on top of the last.
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true, polygonOffset: layer > 0, polygonOffsetFactor: -layer, polygonOffsetUnits: -4 * layer,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = name
  mesh.receiveShadow = true
  mesh.renderOrder = -10 + layer
  return mesh
}

// The river: the coastline (land on its left) closed far out over the water.
function riverOutline(coast: P[]): P[] {
  if (coast.length < 2) return []
  const start = coast[0], end = coast[coast.length - 1]
  return [...coast, [end[0], -6000], [8000, -6000], [8000, 6000], [start[0], 6000]]
}

function heightOf(b: Barrio['buildings'][number], rand: () => number) {
  if (b.h > 0) return b.h
  // No height in OSM: Núñez apartment blocks run 6 to 14 storeys, the rest
  // of the fabric is two or three.
  if (b.k === 'apartments' || b.k === 'residential') return 18 + Math.floor(rand() * 9) * 3
  if (b.k === 'house' || b.k === 'detached') return 7
  return 7 + Math.floor(rand() * 3) * 3
}

// Extruded footprints sharing one draw call. A vec4 attribute carries
// (distance along the wall, height, façade style, roof flag) for the shader.
function buildingMesh(buildings: Barrio['buildings'], material: THREE.Material) {
  const rand = random(1901)
  const position: number[] = [], normal: number[] = [], facade: number[] = []
  for (const b of buildings) {
    let pts = b.pts
    const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0)
    if (Math.abs(area) < 20) continue
    if (area < 0) pts = [...pts].reverse()
    const h = heightOf(b, rand)
    const style = Math.floor(rand() * 4)
    let along = rand() * 24
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length]
      const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz)
      if (l < .05) continue
      const n = [dz / l, 0, -dx / l]
      const corners = [[a, 0, along], [c, 0, along + l], [c, h, along + l], [a, h, along]] as const
      for (const k of [0, 2, 1, 0, 3, 2]) {
        const [p, y, s] = corners[k]
        position.push(p[0], y, p[1])
        normal.push(...n)
        facade.push(s, y, style, 0)
      }
      along += l
    }
    const contour = pts.map(([x, z]) => new THREE.Vector2(x, z))
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      const [p, q, r] = [pts[i], pts[j], pts[k]]
      const up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]) > 0
      for (const v of up ? [p, q, r] : [p, r, q]) {
        position.push(v[0], h, v[1])
        normal.push(0, 1, 0)
        facade.push(v[0], v[1], style, 1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('facade', new THREE.Float32BufferAttribute(facade, 4))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Edificios · OSM'
  mesh.receiveShadow = true
  return mesh
}

export function buildCity(data: Barrio, facades: THREE.Material) {
  const group = new THREE.Group()
  group.name = 'Núñez · OpenStreetMap'
  const colour = new THREE.Color()

  // Ground beyond the data and under the blocks.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x8f8e88 }))
  ground.position.y = -.2
  ground.name = 'Suelo'
  ground.receiveShadow = true
  group.add(ground)

  const layers = new Map<number, { p: number[], c: number[] }>()
  const layer = (n: number) => layers.get(n) ?? layers.set(n, { p: [], c: [] }).get(n)!
  for (const a of data.areas) {
    const [hex, n] = areaColours[a.k] ?? areaColours.urban
    const L = layer(n + 1)
    fill(L.p, L.c, a.pts, -.18 + n * .01, colour.setHex(hex))
  }
  for (const rail of data.rails) {
    const L = layer(5)
    ribbon(L.p, L.c, rail, 3.4, -.12, colour.setHex(0x6a635a))
    ribbon(L.p, L.c, rail, 1.6, -.115, colour.setHex(0x4a4540))
  }
  // Wide roads first so footpaths and crossings paint over them.
  const roads = [...data.roads].sort((a, b) => b.w - a.w)
  for (const r of roads) {
    const narrow = r.w < 3
    const L = layer(narrow ? 7 : 6)
    ribbon(L.p, L.c, r.pts, r.w, narrow ? -.1 : -.11, colour.setHex(roadColours[r.c] ?? 0x55575a))
  }
  const names = ['Manzanas', 'Áreas', 'Plazas y pasto', 'Canchas y agua', '', 'Vías', 'Calles', 'Veredas y sendas']
  for (const [n, L] of [...layers].sort((a, b) => a[0] - b[0])) group.add(flatMesh(names[n] || 'Capa ' + n, L.p, L.c, n))

  // River.
  const outline = riverOutline(data.coast)
  if (outline.length) {
    const p: number[] = [], c: number[] = []
    fill(p, c, outline, -.16, colour.setHex(0x3b6476))
    const river = flatMesh('Río de la Plata', p, c, 3)
    group.add(river)
  }

  group.add(buildingMesh(data.buildings, facades))

  // Street trees at their mapped positions, plus a few inside parks.
  const trees = new Frames()
  const rand = random(77)
  const plant = (x: number, z: number, h: number) => {
    const r = h ? h * .35 : 3 + rand() * 3.5
    trees.block([x, r * .95, z], [r, r * 1.25, r], rand() < .5 ? 0x415f3e : 0x547749, rand() * 6)
  }
  for (const [x, z, h] of data.trees) plant(x, z, h)
  for (const a of data.areas) {
    if (a.k !== 'park') continue
    const xs = a.pts.map(p => p[0]), zs = a.pts.map(p => p[1])
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    const count = Math.min(60, Math.floor((x1 - x0) * (z1 - z0) / 260))
    for (let i = 0; i < count; i++) {
      const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0)
      if (insidePolygon(x, z, a.pts)) plant(x, z, 0)
    }
  }
  trees.mount(group, 'Arbolado', new THREE.MeshLambertMaterial(), new THREE.IcosahedronGeometry(1, 0))
  return group
}

function insidePolygon(x: number, z: number, pts: P[]) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j]
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
