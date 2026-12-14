// Turns the raw Overpass dump into public/barrio.json in the model's frame:
// metres, origin at the centre of the Monumental pitch, +x towards the Sívori
// end (the river side), +z towards San Martín, as in src/bowl.ts.
// Usage: node scripts/osm-build.mjs <raw.json> public/barrio.json
// Data © OpenStreetMap contributors, ODbL.
import { readFile, writeFile } from 'node:fs/promises'

const raw = JSON.parse(await readFile(process.argv[2], 'utf8'))
const elements = raw.elements
const PITCH = 23242896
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
if (towardsCoast < 0) axis = [-axis[0], -axis[1]]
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
const inBowl = ([x, z]) => (x / 150) ** 2 + (z / 128) ** 2 < 1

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
  if (e.id === PITCH) continue
  const geometry = e.geometry ?? e.members?.find(m => m.role === 'outer')?.geometry
  if (!geometry) continue
  const pts = geometry.filter(Boolean).map(toModel)
  if (!pts.some(inside)) continue
  if (tags.natural === 'coastline') { out.coast.push({ id: e.id, pts }); continue }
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

await writeFile(process.argv[3], JSON.stringify(out))
const count = k => out.areas.filter(a => a.k === k).length
console.log({
  axisDeg: Math.round(Math.atan2(axis[1], axis[0]) * 180 / Math.PI), roads: out.roads.length, rails: out.rails.length,
  buildings: out.buildings.length, trees: out.trees.length, coast: out.coast.length, parks: count('park'),
  grass: count('grass'), water: count('water'), pitches: count('pitch'),
  coastStart: out.coast[0], coastEnd: out.coast.at(-1),
})
