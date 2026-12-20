// Turns the raw Overpass dump into public/barrio.json in the model's frame:
// metres, origin at the centre of the Monumental pitch, +x towards the Sívori
// end (the river side), +z towards San Martín, as in src/bowl.ts.
// Usage: node scripts/osm-build.mjs <raw.json> public/barrio.json
// Data © OpenStreetMap contributors, ODbL.
import { readFile, writeFile } from 'node:fs/promises'

const raw = JSON.parse(await readFile(process.argv[2], 'utf8'))
const elements = raw.elements
// --boca uses the pitch of Alberto J. Armando, with +x pointing to Norte
// and +z to the boxes on Del Valle Iberlucea. Both frames are right-handed.
const boca = process.argv.includes('--boca')
const PITCH = boca ? 105653198 : 23242896
const RADIUS = 1350

// Local tangent plane, metres east/north of the pitch centre.
const pitch = elements.find(e => e.id === PITCH)
const ring = pitch.geometry.slice(0, -1)
const lat0 = ring.reduce((s, p) => s + p.lat, 0) / ring.length
const lon0 = ring.reduce((s, p) => s + p.lon, 0) / ring.length
const mLat = 111132.92 - 559.82 * Math.cos(2 * lat0 * Math.PI / 180)
const mLon = 111412.84 * Math.cos(lat0 * Math.PI / 180)
const en = p => [(p.lon - lon0) * mLon, (p.lat - lat0) * mLat]

// Long axis of the pitch: the longest side of the quadrilateral.
const corners = ring.map(en)
let axis = [1, 0], best = 0
for (let i = 0; i < corners.length; i++) {
  const a = corners[i], b = corners[(i + 1) % corners.length]
  const d = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (d > best) { best = d; axis = [(b[0] - a[0]) / d, (b[1] - a[1]) / d] }
}
// Sívori is the end facing the river: pick the sign that points at the coast.
const coast = elements.filter(e => e.tags?.natural === 'coastline').flatMap(e => e.geometry.map(en))
const towardsCoast = coast.reduce((s, p) => s + p[0] * axis[0] + p[1] * axis[1], 0)
if (boca ? axis[1] < 0 : towardsCoast < 0) axis = [-axis[0], -axis[1]]
// San Martín is the Sívori direction turned 90° clockwise on the plan (the
// ticketing plan has Sívori left and San Martín on top).
const side = [axis[1], -axis[0]]
const toModel = p => {
  const [e, n] = en(p)
  return [round(e * axis[0] + n * axis[1]), round(e * side[0] + n * side[1])]
}
function round(v) { return Math.round(v * 10) / 10 }
const inside = ([x, z]) => Math.hypot(x, z) < RADIUS
// The bowl and its concourse are modelled by hand: drop OSM features there.
const inBowl = ([x, z]) => boca
  ? x > -92 && x < 97 && z > -80 && z < (Math.abs(x) < 58 ? 46 : 36)
  : (x / 150) ** 2 + (z / 128) ** 2 < 1

const roadWidths = {
  motorway: 21, motorway_link: 8, trunk: 18, primary: 16, primary_link: 7, secondary: 13,
  secondary_link: 6, tertiary: 10, tertiary_link: 6, residential: 8, unclassified: 7,
  living_street: 6, service: 5, pedestrian: 5, footway: 2.2, cycleway: 2.2, path: 1.8, steps: 2,
}
const areaKinds = {
  park: 'park', garden: 'park', grass: 'grass', recreation_ground: 'grass', village_green: 'grass',
  pitch: 'pitch', track: 'track', sports_centre: 'sport', swimming_pool: 'pool', playground: 'park',
  water: 'water', sand: 'sand', parking: 'parking', construction: 'construction', golf_course: 'grass',
  meadow: 'grass', scrub: 'park', wood: 'park', railway: 'rail', residential: 'urban', retail: 'urban',
  commercial: 'urban',
}

const out = { attribution: '© OpenStreetMap contributors, ODbL', axis, roads: [], rails: [], areas: [], buildings: [], trees: [], coast: [] }

function levelsHeight(tags) {
  if (tags.height) return parseFloat(tags.height)
  if (tags['building:levels']) return parseFloat(tags['building:levels']) * 3 + 1
  const kind = tags.building
  if (kind === 'house' || kind === 'detached' || kind === 'terrace') return 7
  if (kind === 'apartments' || kind === 'residential') return 0 // decided at runtime
  if (kind === 'roof' || kind === 'shed' || kind === 'kiosk') return 4
  return 0
}

for (const e of elements) {
  const tags = e.tags ?? {}
  if (e.type === 'node') {
    if (tags.natural === 'tree') {
      const p = toModel(e)
      if (inside(p) && !inBowl(p)) out.trees.push([...p, parseFloat(tags.height) || 0])
    }
    continue
  }
  if (e.id === PITCH || (boca && [248598885,369948707,503647155].includes(e.id))) continue
  const geometry = e.geometry ?? e.members?.find(m => m.role === 'outer')?.geometry
  if (!geometry) continue
  const pts = geometry.filter(Boolean).map(toModel)
  if (!pts.some(inside)) continue
  if (!boca && tags.natural === 'coastline') { out.coast.push({ id: e.id, pts }); continue }
  if (tags.natural === 'tree_row') {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]]
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7))
      for (let k = 0; k < n; k++) {
        const p = [round(a[0] + (b[0] - a[0]) * k / n), round(a[1] + (b[1] - a[1]) * k / n)]
        if (inside(p) && !inBowl(p)) out.trees.push([...p, 0])
      }
    }
    continue
  }
  if (tags.building) {
    const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0])
    if (inBowl(c) || !inside(c) || pts.length < 4) continue
    out.buildings.push({ h: round(levelsHeight(tags)), k: tags.building, pts: pts.slice(0, -1) })
    continue
  }
  if (tags.railway === 'rail') { out.rails.push(pts); continue }
  if (tags.highway && roadWidths[tags.highway] && !tags.area) {
    if (pts.every(inBowl)) continue
    const bridge = tags.bridge === 'yes' || tags.layer > 0
    out.roads.push({ w: roadWidths[tags.highway], c: tags.highway, b: bridge ? 1 : 0, pts })
    continue
  }
  const kind = areaKinds[tags.leisure] ?? areaKinds[tags.landuse] ?? areaKinds[tags.natural] ?? areaKinds[tags.amenity]
  if (kind && pts.length > 3 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) {
    const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0])
    if (inBowl(c)) continue
    out.areas.push({ k: kind, pts: pts.slice(0, -1) })
  }
}

// Join the coastline ways end to end into one chain (land on the left).
const chains = out.coast.map(c => c.pts)
let chain = chains.shift() ?? []
while (chains.length) {
  const end = chain.at(-1), start = chain[0]
  const i = chains.findIndex(c => Math.hypot(c[0][0] - end[0], c[0][1] - end[1]) < 1)
  if (i >= 0) { chain = chain.concat(chains.splice(i, 1)[0].slice(1)); continue }
  const j = chains.findIndex(c => Math.hypot(c.at(-1)[0] - start[0], c.at(-1)[1] - start[1]) < 1)
  if (j >= 0) { chain = chains.splice(j, 1)[0].concat(chain.slice(1)); continue }
  chain = chain.concat(chains.shift()) // gap: keep going
}
out.coast = chain

// --- Infill ---------------------------------------------------------------
// OSM maps only part of Núñez's buildings. Buenos Aires blocks are built
// wall to wall on narrow lots, so the gaps are filled the same way: walk both
// sides of every residential street and place lots facing it, dropping any
// that would touch a street, open ground, water, a mapped building or the
// stadium grounds.
let seed = 1938
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const CELL = 40
const grid = new Map()
const gridAdd = (key, item) => (grid.get(key) ?? grid.set(key, []).get(key)).push(item)
const cellsOf = (x0, z0, x1, z1, fn) => {
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
    for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) fn(i + ',' + j)
}
const bounds = pts => {
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1])
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
}
const insidePoly = (x, z, pts) => {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j]
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2))
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)
}
// Index road segments (with their half width) and blocking polygons.
const segments = []
for (const r of out.roads) for (let i = 1; i < r.pts.length; i++) {
  const s = { a: r.pts[i - 1], b: r.pts[i], half: r.w / 2 }
  const [x0, z0, x1, z1] = bounds([s.a, s.b])
  cellsOf(x0 - 12, z0 - 12, x1 + 12, z1 + 12, k => gridAdd('s' + k, s))
}
for (const rail of out.rails) for (let i = 1; i < rail.length; i++) {
  const s = { a: rail[i - 1], b: rail[i], half: 6 }
  const [x0, z0, x1, z1] = bounds([s.a, s.b])
  cellsOf(x0 - 12, z0 - 12, x1 + 12, z1 + 12, k => gridAdd('s' + k, s))
}
const blockers = [
  ...out.areas.filter(a => a.k !== 'urban').map(a => a.pts),
  ...out.buildings.map(b => b.pts),
]
for (const pts of blockers) {
  const box = bounds(pts)
  cellsOf(box[0], box[1], box[2], box[3], k => gridAdd('p' + k, { pts, box }))
}
const river = chain.length ? [...chain, [chain.at(-1)[0], -6000], [8000, -6000], [8000, 6000], [chain[0][0], 6000]] : []
const lots = []
const blocked = (corners, centre, ownRoad) => {
  const [x, z] = centre
  if (Math.hypot(x, z) > RADIUS - 30) return true
  if (boca ? [centre, ...corners].some(inBowl) : (x / 195) ** 2 + (z / 170) ** 2 < 1) return true
  if (river.length && insidePoly(x, z, river)) return true
  const probes = [centre, ...corners]
  for (const [px, pz] of probes) {
    const key = Math.floor(px / CELL) + ',' + Math.floor(pz / CELL)
    for (const s of grid.get('s' + key) ?? []) {
      const d = segDist(px, pz, s.a, s.b)
      if (d < s.half + (s === ownRoad ? 1.5 : 2.5)) return true
    }
    for (const p of grid.get('p' + key) ?? []) {
      if (px < p.box[0] || px > p.box[2] || pz < p.box[1] || pz > p.box[3]) continue
      if (insidePoly(px, pz, p.pts)) return true
    }
    for (const l of grid.get('l' + key) ?? []) if (insidePoly(px, pz, l)) return true
  }
  return false
}
const fronting = new Set(['residential', 'tertiary', 'secondary', 'primary', 'living_street', 'unclassified'])
for (const r of out.roads) {
  if (!fronting.has(r.c)) continue
  for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i]
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz)
    if (len < 10) continue
    const ux = dx / len, uz = dz / len
    const s = { a, b, half: r.w / 2 }
    for (const side of [-1, 1]) {
      const nx = -uz * side, nz = ux * side
      let t = 5
      while (t < len - 5) {
        const front = 8 + rand() * 4.5
        const depth = 14 + rand() * 16
        const off = r.w / 2 + 2.2 // sidewalk
        const c = [a[0] + ux * (t + front / 2) + nx * (off + depth / 2), a[1] + uz * (t + front / 2) + nz * (off + depth / 2)]
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([f, d]) =>
          [round(c[0] + ux * f * front / 2 + nx * d * depth / 2), round(c[1] + uz * f * front / 2 + nz * d * depth / 2)])
        // Shrink the probe corners slightly so neighbours may share a wall.
        const probe = corners.map(([x, z]) => [x + (c[0] - x) * .06, z + (c[1] - z) * .06])
        if (!blocked(probe, c, s)) {
          lots.push(corners)
          const box = bounds(corners)
          cellsOf(box[0], box[1], box[2], box[3], k => gridAdd('l' + k, corners))
        }
        t += front
      }
    }
  }
}
// Heights: mostly three to five storeys, a band of 7–12 and a few towers,
// taller towards the avenues (Libertador, Cabildo) on the side away from
// the river.
for (const pts of lots) {
  const r = rand()
  const floors = boca ? (r < .95 ? 1 + Math.floor(rand() * 3) : 4 + Math.floor(rand() * 3)) : r < .55 ? 2 + Math.floor(rand() * 4) : r < .9 ? 6 + Math.floor(rand() * 7) : 13 + Math.floor(rand() * 10)
  out.buildings.push({ h: floors * 3 + 1, k: 'infill', pts })
}

if (boca) {
  out.name = 'La Boca'
  out.pitch = PITCH
  out.centre = [lat0, lon0]
  out.date = raw.osm3s.timestamp_osm_base
}
await writeFile(process.argv[3], JSON.stringify(out))
const count = k => out.areas.filter(a => a.k === k).length
console.log({
  axisDeg: Math.round(Math.atan2(axis[1], axis[0]) * 180 / Math.PI), roads: out.roads.length, rails: out.rails.length,
  buildings: out.buildings.length, infill: lots.length, trees: out.trees.length, coast: out.coast.length, parks: count('park'),
  grass: count('grass'), water: count('water'), pitches: count('pitch'),
  coastStart: out.coast[0], coastEnd: out.coast.at(-1),
})
