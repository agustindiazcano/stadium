export const stands = ['San Martín', 'Centenario', 'Belgrano', 'Sívori']
export const levels = ['Baja inferior', 'Baja', 'Media', 'Alta']
export const PI = Math.PI
const quarter = PI / 2
export const ellipseX = 82
export const ellipseZ = 61.5
export const upperStart = 15.6
export const upperRows = 33
export const step = 0.79
export const crown = upperStart + upperRows * step
export const topHeight = 23.25 + upperRows * 0.476

import type {Bowl, Place, Section, Point, Row} from './places'
export type {Bowl, Place, Section, Point, Row, Kind} from './places'
export {findPlace, eyeHeight} from './places'

// Codes and order are taken from the River ID plan. Row counts, spacing
// and rise are a reconstruction. A section code is independent of seat IDs.
const codes = [
  ['101 102 103 104 105 106', '', '112 113 114 115 116', ''],
  ['201 202 203 204 205 206', 'CENT', '212 213 214 215 216', 'SIV'],
  ['301.1 301.2 302 A B C 305 306.1 306.2', '307.1 307.2 308.1 308.2 309 310.1 310.2 311.1 311.2',
    '313 314 315 316.1', '317.1 317.2 318.1 318.2 319 320.1 320.2 321.1 321.2'],
  ['401 402 403 404 405 406', '407 408 409.1 409.2 410 411.1 411.2',
    '412 413 414 415 416.1 416.2', '417 418 419 420 421.1 421.2'],
]
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))

export function oval(angle: number, depth: number, height: number): Point {
  return [-(ellipseX + depth) * Math.sin(angle), height, (ellipseZ + depth) * Math.cos(angle)]
}

export function ovalSpeed(angle: number, depth: number) {
  return Math.hypot((ellipseX + depth) * Math.cos(angle), (ellipseZ + depth) * Math.sin(angle))
}

// A short offset along a row, in metres. Evaluate the speed at the
// midpoint so the two sides of a stair stay centred even on the bends.
export function alongRow(angle: number, depth: number, metres: number) {
  const half = metres / (2 * ovalSpeed(angle, depth))
  return angle + metres / ovalSpeed(angle + half, depth)
}

// The moat and the Baja inferior turn each corner on a circle, as in the
// photos: the side rows wrap round and run into the end terraces, which only
// keep the straight width behind the goal. Offsets past the flat part of a
// side are front arc length, so a given offset is the same radial line on
// every row.
export const bend = 14
export const flatSide = 62.5 - bend
export const flatEnd = 43.5 - bend
const wrap = flatSide + bend * quarter

const turn = (offset: number) => clamp((Math.abs(offset) - flatSide) / bend, 0, quarter)

export function straight(stand: number, offset: number, depth: number, height: number): Point {
  if (stand % 2 === 0 && Math.abs(offset) > flatSide) {
    const phi = turn(offset), r = bend + depth
    const u = Math.sign(offset) * (flatSide + r * Math.sin(phi))
    const n = flatEnd + r * Math.cos(phi)
    return stand === 0 ? [-u, height, n] : [u, height, -n]
  }
  const length = (stand % 2 ? 62.5 : 43.5) + depth
  switch (stand) {
    case 0: return [-offset, height, length]
    case 1: return [-length, height, -offset]
    case 2: return [offset, height, -length]
    default: return [length, height, offset]
  }
}

// Yaw of a seat facing the pitch at this offset.
export function facing(stand: number, offset: number) {
  return -stand * quarter - (stand % 2 === 0 ? Math.sign(offset) * turn(offset) : 0)
}

// Real distance along a row from its centre, and back.
export function travel(offset: number, depth: number) {
  const extra = Math.max(0, Math.abs(offset) - flatSide)
  return Math.sign(offset) * (Math.abs(offset) - extra + extra * (bend + depth) / bend)
}
export function untravel(distance: number, depth: number) {
  const extra = Math.max(0, Math.abs(distance) - flatSide)
  return Math.sign(distance) * (Math.abs(distance) - extra + extra * bend / (bend + depth))
}

const inside = ([x, , z]: Point) => (x / ellipseX) ** 2 + (z / ellipseZ) ** 2 <= 1
export type Span = [number, number]

// The stretches of a lower row inside the elliptical wall behind it. Where the
// wall pinches the corner, a high side row breaks in two: a stub survives
// beside the end terrace.
export function spans(stand: number, depth: number): Span[] {
  if (stand % 2) {
    const x = 62.5 + depth
    const half = Math.min(flatEnd, ellipseZ * Math.sqrt(Math.max(0, 1 - (x / ellipseX) ** 2)))
    return half > 0 ? [[-half, half]] : []
  }
  const test = (s: number) => inside(straight(stand, s, depth, 0))
  const edge = (a: number, b: number) => {
    // a and b differ in test(); narrow down to the crossing.
    const inA = test(a)
    for (let i = 0; i < 24; i++) {
      const m = (a + b) / 2
      if (test(m) === inA) a = m
      else b = m
    }
    return (a + b) / 2
  }
  const half: Span[] = []
  const grid = .5
  let open: number | null = test(0) ? 0 : null
  for (let s = grid; s < wrap + grid; s += grid) {
    const t = Math.min(s, wrap), prev = s - grid
    if (test(t) !== test(prev)) {
      const crossing = edge(prev, t)
      if (open === null) open = crossing
      else { half.push([open, crossing]); open = null }
    }
  }
  if (open !== null) half.push([open, wrap])
  const mirrored: Span[] = []
  for (const [a, b] of half) {
    if (a === 0) mirrored.push([-b, b])
    else mirrored.push([-b, -a], [a, b])
  }
  return mirrored.sort((p, q) => p[0] - q[0])
}

// Aisles of the lower sides: the section boundaries, plus a stairway halfway
// round each corner, which the photos show splitting the curved rows.
export function lowerAisles(stand: number) {
  const edges = boundaries(0, stand).slice(1, -1)
  if (stand % 2) return edges
  const middle = flatSide + bend * quarter / 2
  return [-middle, ...edges, middle]
}

// A stairway climbs from the Baja landing through the Media front wall into
// every Media aisle, as in the photos. Each is 1.6 m wide; the returned
// angle ranges are normalised to [0, 2π) so ring loops can cut them out.
export const stairTop = 4
export function mediaStairs(): Span[] {
  const list: Span[] = []
  const tau = 2 * PI
  for (let stand = 0; stand < 4; stand++) {
    for (const c of boundaries(2, stand).slice(1, -1)) {
      const d = 13.25
      const w = .8 / ovalSpeed(c, d)
      const a = ((c - w) % tau + tau) % tau, b = a + 2 * w
      if (b > tau) list.push([a, tau], [0, b - tau])
      else list.push([a, b])
    }
  }
  return list
}

// The parts of [a, b] that miss every hole.
export function outside(a: number, b: number, holes: Span[]): Span[] {
  let pieces: Span[] = [[a, b]]
  for (const [h0, h1] of holes) {
    pieces = pieces.flatMap(([p, q]): Span[] => h1 <= p || h0 >= q ? [[p, q]]
      : [...(h0 > p ? [[p, h0] as Span] : []), ...(h1 < q ? [[h1, q] as Span] : [])])
  }
  return pieces
}

export function tierProfile(tier: number, row: number, stand?: number) {
  if (tier === 0) return { depth: row * step, height: 0.95 + row * 0.244 + row * row * 0.0023 }
  if (tier === 1) {
    // Reconstruct a progressively steeper San Martín Baja between the
    // existing front edge and the fixed landing at the foot of the Media.
    const last = rowCounts[1] - 1
    const rake = stand === 0 && row > 0 && row < last ? .0032 * row * (row - last) : 0
    return { depth: row * step, height: 7.65 + row * .355 + rake }
  }
  if (tier === 2) return { depth: 13.25 + row * 0.82, height: 14.7 + row * 0.399 }
  return { depth: upperStart + row * step, height: 23.25 + row * 0.476 }
}

export const rowCounts = [21, 15, 12, upperRows]

// Underside of the Alta: a straight slab from its front edge to the crown.
export const SOFFIT_FRONT = 21.91, SOFFIT_BACK = 36.95
export const soffit = (depth: number) =>
  SOFFIT_FRONT + (depth - upperStart) * (SOFFIT_BACK - SOFFIT_FRONT) / (crown - upperStart)
// The wall behind the last Media row. It has to reach the soffit: the
// facade behind it lives on layer 1, which the seat views do not draw, so
// any gap between them shows the sky.
export const MEDIA_BACK = 24.5
export const CONCOURSE_FLOOR = 19.07

// Ambient light under the Alta, relative to the same surface in open air.
// The hemisphere light reaches every face in full and the screen-space AO
// only sees half a metre, so neither knows that the soffit hides the sky
// from the back of the Media. This integrates the cosine-weighted light
// arriving at (depth, height) with normal n over the stand's cross-section,
// treated as extruded round the ring: the sky gives 1, sunlit ground and
// the Media rows give their albedo, and the shaded concourse itself only
// a little bounce.
// The rear Media rows lie under the same overhang: the treads there get a
// quarter or less of the front row's light (mediaShade), so what they send
// on to the wall is a quarter of sunlit ground.
const GROUND = .35, BOUNCE = .06, SHADED = GROUND * .25
type Segment = [number, number, number, number, number]
const section = (): Segment[] => {
  const media = tierProfile(2, rowCounts[2]), top = soffit(MEDIA_BACK)
  const lip = 14.7 + (upperStart - 13.25) * (media.height - .4 - 14.7) / (media.depth - 13.25)
  return [
    [upperStart, SOFFIT_FRONT, MEDIA_BACK, top, BOUNCE],
    [MEDIA_BACK, CONCOURSE_FLOOR, MEDIA_BACK, top, BOUNCE],
    [23.05, CONCOURSE_FLOOR, MEDIA_BACK, CONCOURSE_FLOOR, BOUNCE],
    [13.25, 14.7, upperStart, lip, GROUND],
    [upperStart, lip, media.depth, media.height - .4, SHADED],
  ]
}
// The Media rows' own stepped shading is drawn by hand, so a point on them
// leaves the rows out (rows = false) and is compared with the front row.
export function skyLight(depth: number, height: number, [nd, nh]: [number, number], rows = true) {
  const walls = rows ? section() : section().slice(0, 3)
  const length = Math.hypot(nd, nh), ud = nd / length, uh = nh / length
  const d0 = depth + ud * 1e-3, h0 = height + uh * 1e-3
  let lit = 0, open = 0
  const samples = 180
  for (let k = 0; k < samples; k++) {
    const angle = ((k + .5) / samples - .5) * PI
    const c = Math.cos(angle), s = Math.sin(angle)
    const rd = ud * c - uh * s, rh = ud * s + uh * c
    const free = rh > 0 ? 1 : GROUND
    let nearest = Infinity, value = free
    for (const [a, b, e, f, albedo] of walls) {
      // Ray (d0,h0)+t(rd,rh) against the segment (a,b)-(e,f).
      const sd = e - a, sh = f - b
      const det = rd * sh - rh * sd
      if (Math.abs(det) < 1e-12) continue
      const t = ((a - d0) * sh - (b - h0) * sd) / det
      const u = ((a - d0) * rh - (b - h0) * rd) / det
      if (t > 0 && u >= 0 && u <= 1 && t < nearest) { nearest = t; value = albedo }
    }
    lit += c * value
    open += c * free
  }
  return lit / open
}
export function mediaShade(row: number) {
  const at = (r: number) => tierProfile(2, r), next = (r: number) => tierProfile(2, r + 1).depth
  const tread = (r: number) => skyLight((at(r).depth + next(r)) / 2, at(r).height, [0, 1], false)
  const riser = (r: number) => skyLight(at(r).depth, at(r).height - .2, [-1, 0], false)
  return {tread: Math.min(1, tread(row) / tread(0)), riser: Math.min(1, riser(row) / riser(0))}
}

export function boundaries(tier: number, stand: number) {
  if (tier === 0) {
    return stand === 0 ? [-56.5, -35, -13, 0, 13, 35, 56.5] : [-56.5, -34, -11.5, 11.5, 34, 56.5]
  }
  let divisions: number[]
  if (tier === 1 && stand === 0) divisions = [0, .15, .36, .5, .64, .85, 1]
  else if (tier === 2 && stand === 0) divisions = [0, .044, .192, .36, .453, .547, .64, .808, .956, 1]
  else if (tier === 2 && stand === 2) divisions = [0, .25, .5, .75, 1]
  // Centenario Alta as on the current ticketing plan: a narrow 407, a wide
  // 408, 409 split in two, then 410 and 411.1/411.2.
  else if (tier === 3 && stand === 1) divisions = [0, .12, .31, .45, .53, .68, .87, 1]
  else if (tier === 3 && stand === 3) divisions = [0, .182, .363, .545, .727, .909, 1]
  else if (tier === 3 && stand === 2) divisions = [0, .182, .364, .545, .727, .91, 1]
  else {
    const n = codes[tier][stand].split(' ').length
    divisions = Array.from({length: n + 1}, (_, i) => i / n)
  }
  return divisions.map(value => (stand + value - 0.5) * quarter)
}

// Measured outwards from the centre of San Martín. The solid divisions
// sit on the mosaic side of each stair, leaving one uninterrupted flight.
// The outer two carry the glass separating the seated and standing areas.
const sanMartin = boundaries(1, 0)
export const lowerDivider = {x: boundaries(0, 0)[4] + .61, half: .09}
export const bajaWalls = [
  {angle: sanMartin[4], offset: .68, half: .10, glass: false},
  {angle: sanMartin[6], offset: 0, half: .14, glass: true},
]

export const onSanMartin = (angle: number) => Math.cos(angle) > Math.SQRT1_2
// The gallery behind the flag opens underneath the LED fascia.
export const galleryLintel = tierProfile(2, 0).height - .4
export const galleryTop = tierProfile(2, 0).height + .35

// The standing ends are sold as named sectors, "Sívori Baja" and
// "Centenario Baja", not as a generic "popular".
export function sectionName(section: Section, _english = false) {
  return section.kind === 'standing' ? stands[section.stand] + ' Baja' : section.code
}

export function locationTitle(section: Section, _english = false) {
  const name = stands[section.stand]
  if (section.kind === 'accessible') return name + ' Accesible'
  if (section.kind === 'standing') return sectionName(section)
  if (section.tier === 2 && /^[ABC]$/.test(section.code)) return 'Palco ' + section.code + ' · ' + name
  return name + ' ' + levels[section.tier]
}

export function placeLabel(place: Place, _english = false) {
  if (place.kind === 'accessible') return 'Plataforma · Punto ' + place.number
  if (place.kind === 'standing') return sectionName(place.section) + ' · De pie · ' + ['Frente', 'Centro', 'Fondo'][place.row - 1] + ' · Punto ' + place.number
  return 'Sector ' + place.section.code + ' · Fila ' + place.row + ' · Butaca ' + place.number
}

// Sample a row by travelled distance, so spacing remains uniform around the corners.
function arcTable(start: number, end: number, depth: number) {
  const distances = [0]
  const segments = Math.ceil((end - start) * 100)
  const delta = (end - start) / segments
  for (let i = 0; i < segments; i++) {
    const a = start + (i + 0.5) * delta
    distances.push(distances[i] + ovalSpeed(a, depth) * delta)
  }
  let index = 0
  return {
    length: distances[segments],
    angle(distance: number, followCurve: boolean) {
      while (index + 1 < segments && distances[index + 1] < distance) index++
      if (followCurve) return alongRow(start + delta*index, depth, distance - distances[index])
      const progress = (distance - distances[index]) / (distances[index + 1] - distances[index])
      return start + delta * (index + progress)
    },
  }
}

// The seat mosaics are drawn in seat units, as the photos show them: the
// vertical strokes are three seats wide, the bars two rows tall, and the
// letters stand 13 rows high from the second row up, centred on each row.
const tall = 13
type Glyph = { width: number, ink: (x: number, y: number) => boolean }
const bowlOf = (w: number) => (x: number, y: number) =>
  x < 3 || (y < 2 && x < w - 1) || (y >= 6 && y < 8 && x < w - 1) || (x >= w - 3 && y >= 1 && y < 7)
const glyphs: Record<string, Glyph> = {
  R: { width: 10, ink: (x, y) => bowlOf(10)(x, y) || (y >= 8 && Math.abs(x - (5 + (y - 8) * .875)) <= 1.5) },
  P: { width: 10, ink: bowlOf(10) },
  I: { width: 3, ink: () => true },
  V: { width: 10, ink: (x, y) => { const l = y * 3.5 / (tall - 1); return (x >= l && x < l + 3) || (x >= 10 - 3 - l && x < 10 - l) } },
  E: { width: 8, ink: (x, y) => x < 3 || y < 2 || y >= tall - 2 || (y >= 5.5 && y < 7.5) },
  L: { width: 8, ink: (x, y) => x < 3 || y >= tall - 2 },
  A: { width: 10, ink: (x, y) => ((x < 3 || x >= 7) && !(y === 0 && (x === 0 || x === 9))) || y < 2 || (y >= 6 && y < 8) },
  T: { width: 10, ink: (x, y) => y < 2 || (x >= 3.5 && x < 6.5) },
}

// Whether seat `seat` of `count` in a row is lit for `word`; `row` counts
// from the front row.
function mosaic(word: string, seat: number, count: number, row: number) {
  const y = tall - row
  if (y < 0 || y >= tall) return false
  const letters = [...word].map(c => glyphs[c])
  const gap = 1
  const width = letters.reduce((sum, g) => sum + g.width, 0) + gap * (letters.length - 1)
  let x = seat - Math.floor((count - width) / 2)
  for (const glyph of letters) {
    if (x >= 0 && x < glyph.width) return glyph.ink(x, y)
    x -= glyph.width + gap
  }
  return false
}

function fabric(section: Section, row: number, seat: number, id: number, count: number) {
  const { code, tier, stand } = section
  if (tier === 1) {
    if ((code === '202' || code === '205') && mosaic(code === '202' ? 'RIVER' : 'PLATE', seat, count, row)) return 0xf8f7ef
    // Two rows of each colour, with graphite margins. The red pair
    // straddles a tread boundary and stops at the two concrete dividers.
    if (code === '203' || code === '204') {
      const distance = Math.abs(row - Math.floor(rowCounts[1] / 2) - .5)
      if (distance < 1) return 0xc30b25
      if (distance < 3) return 0xf8f7ef
    }
    if (stand === 2) {
      const distance = Math.abs(row - 7)
      if (distance <= 1) return 0xc30b25
      if (distance <= 5) return 0xf8f7ef
    }
  }
  const tone = ((id * 7919) % 13) - 6
  return (tier === 2 ? 0x393d44 : 0x515760) + tone * 0x010101
}

export function buildBowl(): Bowl {
  const sections: Section[] = []
  const locations: Place[] = []
  const seats: Place[] = []

  function add(section: Section, row: Row, point: Point, yaw: number, spacing?: number, count = 1) {
    const [x, y, z] = point
    const place: Place = {
      x, y, z, yaw, spacing, id: locations.length, number: row.places.length + 1, section, row: row.index,
      color: fabric(section, row.index - 1, row.places.length, locations.length, count), armrest: section.tier < 3, kind: section.kind,
    }
    if (section.stand === 0 && section.tier === 1) place.sideProfile = true
    row.places.push(place)
    locations.push(place)
    if (section.kind === 'seat') seats.push(place)
  }

  for (const [tier, bands] of codes.entries()) {
    for (const [stand, labels] of bands.entries()) {
      if (!labels) continue
      const points = boundaries(tier, stand)
      for (const [i, code] of labels.split(' ').entries()) {
        const standing = tier === 1 && stand % 2 === 1
        const section: Section = {code, tier, stand, start: points[i], end: points[i+1], rows: [], kind: standing ? 'standing' : 'seat'}
        sections.push(section)
        if (standing) {
          for (const [index, n] of [2, 13, 28].entries()) {
            const row: Row = {index: index + 1, places: []}
            for (let j = -3; j <= 3; j++) {
              const {height, depth} = tierProfile(n > 20 ? 1 : 0, n > 20 ? n - 21 : n)
              const point = n > 20 ? oval(stand * quarter + j * 0.16, depth + 0.4, height) : straight(stand, j * 8, depth + 0.4, height)
              add(section, row, point, -stand * quarter)
            }
            section.rows.push(row)
          }
          continue
        }

        for (let n = 0; n < rowCounts[tier]; n++) {
          const row: Row = {index: n + 1, places: []}
          const {depth, height} = tierProfile(tier, n, stand)
          const center = depth + (tier === 2 ? .41 : step / 2)
          if (tier === 0) {
            // The outer plan boundary means "to the end of the row", which
            // now runs round the corner. Seats keep half a metre off the wall.
            const first = section.start <= -56.5 ? -Infinity : section.start
            const last = section.end >= 56.5 ? Infinity : section.end
            const stairs = lowerAisles(stand).filter(x => x > first && x < last)
            for (const [a, b] of spans(stand, depth + step)) {
              const fences = [Math.max(a, first), ...stairs.filter(x => x > a && x < b), Math.min(b, last)]
              for (let j = 1; j < fences.length; j++) {
                const p = fences[j-1], q = fences[j]
                if (q <= p) continue
                // .77 m clear of an aisle, half a metre clear of a wall.
                const start = travel(p, center) + (p === a ? .5 : .77)
                const end = travel(q, center) - (q === b ? .5 : .77)
                const count = Math.floor((end - start) / .505)
                for (let k = 0; k < count; k++) {
                  const fraction = (k + .5) / count
                  const along = untravel(start + (end - start) * fraction, center)
                  if (stand === 2 && n >= 18 && Math.abs(along) < 9) continue
                  add(section, row, straight(stand, along, center, height), facing(stand, along), (end-start)/count)
                }
              }
            }
          } else {
            const arc = arcTable(section.start, section.end, center)
            const gap = walkway(tier, n)
            const count = Math.floor((arc.length - 2 * gap) / (tier === 2 ? .543 : .496))
            for (let k = 0; k < count; k++) {
              const fraction = (k + .5) / count
              const a = arc.angle(gap + fraction * (arc.length - 2 * gap), stand === 0 && tier === 1)
              const yaw = Math.atan2(-Math.sin(a) * (ellipseZ + center), Math.cos(a) * (ellipseX + center))
              add(section, row, oval(a, center, height), yaw, (arc.length-2*gap)/count, count)
            }
          }
          if (row.places.length) section.rows.push(row)
        }
      }
    }
  }
  const accessible: Section = {code: 'PMR', tier: 0, stand: 2, start: -9, end: 9, rows: [], kind: 'accessible'}
  const row: Row = {index:1, places:[]}
  const platform = tierProfile(0, 20)
  for (let i = -6; i <= 6; i++) add(accessible, row, straight(2, i * 1.32, platform.depth + .35, platform.height), -PI)
  accessible.rows.push(row)
  sections.push(accessible)
  return {sections, locations, seats}
}

export function walkway(tier: number, index: number) {
  if (tier === 3 && index >= 8 && index < 17) return 3
  return tier === 3 ? 1.02 : .84
}

export function startingPlace(bowl: Bowl) {
  const row = bowl.sections.find(s => s.code === '203')!.rows[8]
  return row.places[Math.floor((row.places.length-1)/2)]
}

export const standNames = (_english: boolean) => stands
export const tierName = (s: Section, en: boolean) =>
  s.kind === 'standing' ? (en ? 'Lower (standing)' : 'Baja (de pie)') :
    en ? ['Lower front','Lower','Middle','Upper'][s.tier] : levels[s.tier]
export const isBox = (_section: Section) => false
