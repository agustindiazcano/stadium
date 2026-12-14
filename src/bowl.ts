import type { Seat } from './seats'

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

export type Point = [number, number, number]
export type Kind = 'seat' | 'standing' | 'accessible'
export interface Place extends Seat {
  section: Section
  row: number
  kind: Kind
}
export interface Row {
  index: number
  places: Place[]
}
export interface Section {
  code: string
  stand: number
  tier: number
  start: number
  end: number
  rows: Row[]
  kind: Kind
}
export interface Bowl {
  sections: Section[]
  locations: Place[]
  seats: Place[]
}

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

export function straight(stand: number, offset: number, depth: number, height: number): Point {
  const length = (stand % 2 ? 62.5 : 43.5) + depth
  switch (stand) {
    case 0: return [-offset, height, length]
    case 1: return [-length, height, -offset]
    case 2: return [offset, height, -length]
    default: return [length, height, offset]
  }
}

export function limit(stand: number, depth: number) {
  const side = stand % 2 === 0
  const radial = side ? ellipseZ : ellipseX
  const length = (side ? 43.5 : 62.5) + depth
  return Math.min(side ? 56.5 : 37.5, (side ? ellipseX : ellipseZ) * Math.sqrt(Math.max(0, 1 - (length / radial) ** 2)))
}

export function tierProfile(tier: number, row: number) {
  if (tier === 0) return { depth: row * step, height: 0.95 + row * 0.244 + row * row * 0.0023 }
  if (tier === 1) return { depth: row * step, height: 7.65 + row * 0.355 }
  if (tier === 2) return { depth: 13.25 + row * 0.82, height: 14.7 + row * 0.399 }
  return { depth: upperStart + row * step, height: 23.25 + row * 0.476 }
}

export const rowCounts = [21, 15, 12, upperRows]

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

// The standing ends are sold as named sectors, "Sívori Baja" and
// "Centenario Baja", not as a generic "popular".
export function sectionName(section: Section) {
  return section.kind === 'standing' ? stands[section.stand] + ' Baja' : section.code
}

export function locationTitle(section: Section) {
  const name = stands[section.stand]
  if (section.kind === 'accessible') return name + ' Accesible'
  if (section.kind === 'standing') return sectionName(section)
  if (section.tier === 2 && /^[ABC]$/.test(section.code)) return 'Palco ' + section.code + ' · ' + name
  return name + ' ' + levels[section.tier]
}

export function placeLabel(place: Place) {
  if (place.kind === 'accessible') return 'Plataforma · Punto ' + place.number
  if (place.kind === 'standing') return sectionName(place.section) + ' · De pie · ' + ['Frente', 'Centro', 'Fondo'][place.row - 1] + ' · Punto ' + place.number
  return 'Sector ' + place.section.code + ' · Fila ' + place.row + ' · Butaca ' + place.number
}

export function eyeHeight(place: Place) {
  return place.kind === 'standing' ? 1.64 : 1.16
}

export function findPlace(bowl: Bowl, code: string, row: number, number: number) {
  const section = bowl.sections.find(item => item.code === code)
  return section?.rows.find(item => item.index === row)?.places.find(place => place.number === number)
}

// Sample a row by travelled distance, so spacing remains uniform around the corners.
function arcTable(start: number, end: number, depth: number) {
  const distances = [0]
  const segments = Math.ceil((end - start) * 100)
  const delta = (end - start) / segments
  for (let i = 0; i < segments; i++) {
    const a = start + (i + 0.5) * delta
    const speed = Math.hypot((ellipseX + depth) * Math.cos(a), (ellipseZ + depth) * Math.sin(a))
    distances.push(distances[i] + speed * delta)
  }
  let index = 0
  return {
    length: distances[segments],
    angle(distance: number) {
      while (index + 1 < segments && distances[index + 1] < distance) index++
      const progress = (distance - distances[index]) / (distances[index + 1] - distances[index])
      return start + delta * (index + progress)
    },
  }
}

const letterShapes: Record<string, string[]> = {
  R:['11110','10001','10001','11110','10100','10010','10001'],
  I:['111','010','010','010','010','010','111'],
  V:['10001','10001','10001','10001','10001','01010','00100'],
  E:['11111','10000','10000','11110','10000','10000','11111'],
  P:['11110','10001','10001','11110','10000','10000','10000'],
  L:['10000','10000','10000','10000','10000','10000','11111'],
  A:['01110','10001','10001','11111','10001','10001','10001'],
  T:['11111','00100','00100','00100','00100','00100','00100'],
}

function mosaic(word: string, across: number, row: number) {
  const text = [...word].map(letter => letterShapes[letter][6 - Math.floor(row / 2)]).join('0')
  return text[Math.floor(across * text.length)] === '1'
}

function fabric(section: Section, row: number, fraction: number, id: number) {
  const { code, tier, stand } = section
  if (tier === 1) {
    if ((code === '202' || code === '205') && row < 14 && mosaic(code === '202' ? 'RIVER' : 'PLATE', fraction, row)) return 0xf8f7ef
    if (stand === 2 || code === '203' || code === '204') {
      if (row >= 6 && row <= 8) return 0xc30b25
      if (row === 4 || row === 10) return 0xf8f7ef
    }
  }
  const tone = ((id * 7919) % 13) - 6
  return (tier === 2 ? 0x393d44 : 0x515760) + tone * 0x010101
}

export function buildBowl(): Bowl {
  const sections: Section[] = []
  const locations: Place[] = []
  const seats: Place[] = []

  function add(section: Section, row: Row, point: Point, yaw: number, fraction: number, spacing?: number) {
    const [x, y, z] = point
    const place: Place = {
      x, y, z, yaw, spacing, id: locations.length, number: row.places.length + 1, section, row: row.index,
      color: fabric(section, row.index - 1, fraction, locations.length), armrest: section.tier < 3, kind: section.kind,
    }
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
              add(section, row, point, -stand * quarter, 0)
            }
            section.rows.push(row)
          }
          continue
        }

        for (let n = 0; n < rowCounts[tier]; n++) {
          const row: Row = {index: n + 1, places: []}
          const {depth, height} = tierProfile(tier, n)
          const center = depth + (tier === 2 ? .41 : step / 2)
          if (tier === 0) {
            const edge = limit(stand, depth + step) - .5
            const start = Math.max(section.start + .77, -edge)
            const end = Math.min(section.end - .77, edge)
            const count = Math.floor((end - start) / .505)
            for (let k = 0; k < count; k++) {
              const fraction = (k + .5) / count
              const along = start + (end - start) * fraction
              if (stand === 2 && n >= 18 && Math.abs(along) < 9) continue
              add(section, row, straight(stand, along, center, height), -stand * quarter, fraction, (end-start)/count)
            }
          } else {
            const arc = arcTable(section.start, section.end, center)
            const gap = walkway(tier, n)
            const count = Math.floor((arc.length - 2 * gap) / (tier === 2 ? .543 : .496))
            for (let k = 0; k < count; k++) {
              const fraction = (k + .5) / count
              const a = arc.angle(gap + fraction * (arc.length - 2 * gap))
              const yaw = Math.atan2(-Math.sin(a) * (ellipseZ + center), Math.cos(a) * (ellipseX + center))
              add(section, row, oval(a, center, height), yaw, fraction, (arc.length-2*gap)/count)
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
  for (let i = -6; i <= 6; i++) add(accessible, row, straight(2, i * 1.32, platform.depth + .35, platform.height), -PI, 0)
  accessible.rows.push(row)
  sections.push(accessible)
  return {sections, locations, seats}
}

export function walkway(tier: number, index: number) {
  if (tier === 3 && index >= 8 && index < 17) return 3
  return tier === 3 ? 1.02 : .84
}
