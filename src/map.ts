import { locationTitle, stands } from './bowl'
import type { Bowl, Section } from './bowl'

type Radius = [number, number]
type Region = { path: string, x: number, y: number, angle: number }

// The plan opens up the narrow tiers so their sections can be tapped. Angular
// boundaries and the order of the codes come directly from the 3D seating plan.
const rings: Radius[][] = [
  [[143, 97], [164, 117]],
  [[167, 120], [193, 144]],
  [[197, 148], [236, 184]],
]
const innerY = 66
const lowerScale = 100 / 56.5
const platformY = 81
const highlight = '#ec2038'

const round = (n: number) => Math.round(n * 100) / 100

function edge([rx, ry]: Radius, angle: number) {
  return `${round(rx * Math.sin(angle))} ${round(-ry * Math.cos(angle))}`
}

function curvedSection(section: Section): Region {
  const [inner, outer] = rings[section.tier - 1]
  const { start, end } = section
  const angle = (start + end) / 2
  const xRadius = (outer[0] + inner[0]) / 2
  const yRadius = (outer[1] + inner[1]) / 2
  const outside = `M${edge(outer, start)} A${outer.join(' ')} 0 0 1 ${edge(outer, end)}`
  if (section.kind === 'standing') {
    const side = section.stand === 1 ? 1 : -1
    return {
      path: `${outside} L${101 * side} ${innerY * side} V${-innerY * side}Z`,
      x: 131 * side, y: 0, angle: 90 * side,
    }
  }
  const inside = `L${edge(inner, end)} A${inner.join(' ')} 0 0 0 ${edge(inner, start)}Z`
  const x = xRadius * Math.sin(angle)
  const y = -yRadius * Math.cos(angle)
  // At the ends of San Martín Media there is only room for a radial label.
  const textDirection = end - start < 0.08
    ? Math.atan2(y, x)
    : Math.atan2(yRadius * Math.sin(angle), xRadius * Math.cos(angle))
  const degrees = textDirection * 180 / Math.PI
  return {
    path: outside + inside, x, y,
    angle: section.stand % 2 === 1 ? 0 : ((degrees + 270) % 180) - 90,
  }
}

function lowerSection(section: Section): Region {
  const sign = section.stand === 0 ? -1 : 1
  const [rx, ry] = rings[0][0]
  const left = round(lowerScale * (sign < 0 ? section.start : -section.end))
  const right = round(lowerScale * (sign < 0 ? section.end : -section.start))
  const boundary = (x: number) => round(sign * ry * Math.sqrt(1 - (x / rx) ** 2))
  const front = section.kind === 'accessible' ? platformY : sign * innerY
  const path = `M${left} ${front} V${boundary(left)} A${rx} ${ry} 0 0 ${sign < 0 ? 1 : 0} ${right} ${boundary(right)} V${front}Z`
  const corner = left === -100 || right === 100
  const x = (left + right) / 2 * (corner ? 0.925 : 1)
  const back = section.kind === 'seat' && sign > 0 && left < 0 && right > 0 ? platformY : boundary(x)
  return { path, x, y: (front + back) / 2 - (corner ? sign : 0), angle: 0 }
}

function pitch(mini: boolean) {
  const stripes = mini ? '' : `<path stroke="#fff" opacity=".07" stroke-width="10"
    d="M-85 -58v116 M-65 -58v116 M-45 -58v116 M-25 -58v116 M-5 -58v116
       M15 -58v116 M35 -58v116 M55 -58v116 M75 -58v116"/>`
  const boxes = mini ? '' : `<path d="M-90 -16h9v32h-9 M90 -16h-9v32h9
    M-62 -12a15.7 15.7 0 0 1 0 24 M62 -12a15.7 15.7 0 0 0 0 24"/>
    <path stroke-width="2.6" stroke-linecap="round" d="M-71 0h.1 M0 0h.1 M71 0h.1"/>`
  return `<g pointer-events="none" aria-hidden="true">
    <rect x="-96" y="-62" width="192" height="124" rx="6" fill="#2f7252"/>
    ${stripes}
    <g fill="none" stroke="#e0f4e8" stroke-opacity=".85" stroke-width="${mini ? 4 : 1.2}">
      <rect x="-90" y="-58" width="180" height="116"/>
      <path d="M0 -58v116 M-90 -34h28v68h-28 M90 -34h-28v68h28"/>
      <circle r="15.7"/>${boxes}
    </g>
  </g>`
}

function standNames() {
  return stands.map((name, index) => {
    const x = [0, 249, 0, -249][index]
    const y = [-198, 0, 198, 0][index]
    const angle = [0, 90, 0, -90][index]
    return `<text transform="translate(${x} ${y}) rotate(${angle})" font-size="13" letter-spacing="2">${name.toUpperCase()}</text>`
  }).join('')
}

export function stadiumMap(bowl: Bowl, active: Section, mini: boolean): string {
  const paths: string[] = []
  const labels: string[] = []
  let marker = ''
  for (const section of bowl.sections) {
    const { path, x, y, angle } = section.tier === 0 ? lowerSection(section) : curvedSection(section)
    const selected = active.code === section.code
    const cx = round(x)
    const cy = round(y)
    if (mini) {
      paths.push(`<path d="${path}" fill="${selected ? highlight : '#f0f3f7'}" fill-opacity="${selected ? 1 : 0.66}"/>`)
      if (selected) marker = `<circle cx="${cx}" cy="${cy}" r="14" fill="#fff" stroke="${highlight}" stroke-width="10"/>`
      continue
    }

    const fill = selected ? highlight : ['#5d6570', '#505966', '#646c76', '#505966'][section.tier]
    const title = `${locationTitle(section)} · Sector ${section.code}`
    paths.push(`<path d="${path}" fill="${fill}" role="button" tabindex="0" data-code="${section.code}"
      aria-pressed="${selected}" aria-label="${title}"><title>${title}</title></path>`)
    const narrow = section.end - section.start < 0.08
    if (section.kind === 'standing') {
      // Named like the ticketing plan: the stand over "BAJA", along the end.
      const stand = stands[section.stand].toUpperCase()
      labels.push(`<text transform="translate(${cx} ${cy}) rotate(${round(angle)})" font-size="11" letter-spacing="1.5">
        <tspan x="0" dy="-.6em">${stand}</tspan><tspan x="0" dy="1.2em">BAJA</tspan></text>`)
      continue
    }
    const code = section.code
    const sideTier = section.tier === 2 && section.stand % 2 === 1
    const size = narrow ? 8 : sideTier ? 9 : section.tier === 3 ? 12 : 10.5
    const fit = code.includes('.') ? ` textLength="${narrow || sideTier ? 18 : 23}" lengthAdjust="spacingAndGlyphs"` : ''
    labels.push(`<text transform="translate(${cx} ${cy}) rotate(${round(angle)})" font-size="${size}"${fit}>${code}</text>`)
  }
  const viewBox = mini ? '-242 -188 484 376' : '-260 -210 520 420'
  const accessibility = mini ? 'aria-hidden="true"' : 'role="group" aria-label="Sectores del Monumental"'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="100%" ${accessibility}>
    <g stroke="#191b20" stroke-linejoin="round" stroke-width="${mini ? 3.6 : 1.8}">${paths.join('')}</g>
    ${pitch(mini)}
    ${mini ? marker : `<g pointer-events="none" text-anchor="middle" dominant-baseline="central" aria-hidden="true"
      font-family="DM Sans, Arial, sans-serif" font-weight="700" fill="#fafbfd">${labels.join('')}${standNames()}</g>`}
  </svg>`
}
