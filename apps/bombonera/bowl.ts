import {arc, blue, boxCount, boxFront, boxWidth, boxY, gap, gold, isPopular, position,
  prefY, prefZ, profile, spans, strips, tiers, yawAt} from './layout'
import type {Bowl, Kind, Section, Place, Point, Row} from '../../src/places'
import {findPlace} from '../../src/places'

export {findPlace, eyeHeight} from '../../src/places'
export type {Bowl, Place, Section, Point} from '../../src/places'
export {PI, clamp} from './layout'

export const stands = ['Oeste', 'Norte', 'Sur · Brandsen', 'Preferencial · Este', 'Palcos · Este']
export const standNames = (en: boolean) => en
  ? ['West', 'North', 'South · Brandsen', 'Preferred · East', 'Boxes · East'] : stands
export const levels = ['Baja','Media','Alta','Preferencial','1.er piso','2.º piso','3.er piso','VIP','Campo']
const enLevels = ['Lower','Middle','Upper','Preferred','1st floor','2nd floor','3rd floor','VIP','Pitch level']
export const isBox = (s: Section) => s.stand === 4
export const tierName = (s: Section, en: boolean) => (en ? enLevels : levels)[s.tier]
const endName = (north: boolean, en: boolean) => north ? (en ? 'North' : 'Norte') : (en ? 'South' : 'Sur')

export function sectionName(s: Section, en=false) {
  if (s.kind === 'standing') return (en ? 'Terrace ' : 'Popular ') + endName(s.stand===1,en) + ' ' + tierName(s,en)
  if (s.kind === 'accessible') return en ? 'Wheelchair area' : 'Sillas de ruedas'
  if (isBox(s)) return endName(s.code.endsWith('N'),en) + ' · ' + s.code
  if (s.code==='LV') return en ? 'LV · Life members' : 'LV · Vitalicios'
  if (s.code==='LD') return en ? 'LD · Ladies' : 'LD · Damas'
  if (s.code==='OF') return en ? 'Official' : 'Oficial'
  return s.code
}
export function locationTitle(s: Section, en=false) {
  if (s.kind==='standing') return sectionName(s,en)
  if (s.kind==='accessible') return en ? 'Accessible platform' : 'Plataforma accesible'
  if (isBox(s)) return (en ? 'Boxes · ' : 'Palcos · ') + tierName(s,en) + ' ' + endName(s.code.endsWith('N'),en)
  if (s.stand===3) return en ? 'Preferred seating' : 'Platea preferencial'
  const where = s.stand === 0 ? (en ? 'West' : 'Oeste') : endName(s.stand===1,en)
  return en ? tierName(s,en) + ' · ' + where : 'Platea ' + levels[s.tier] + ' · ' + where
}
export function placeLabel(p: Place, en=false) {
  const seat = (en ? 'Seat ' : 'Butaca ') + p.number
  const spot = (en ? 'Spot ' : 'Punto ') + p.number
  if (p.kind==='standing') return (en ? ['Front','Middle','Back'] : ['Frente','Centro','Fondo'])[p.row-1]
    + (en ? ' · Standing · ' : ' · De pie · ') + spot
  if (p.kind==='accessible') return (en ? 'East · ' : 'Este · ') + spot
  if (isBox(p.section)) return (en ? 'Box ' : 'Palco ') + p.row + ' · ' + seat
  return (en ? 'Section ' : 'Sector ') + p.section.code + (en ? ' · Row ' : ' · Fila ') + p.row + ' · ' + seat
}

export function startingPlace(bowl: Bowl) {
  return findPlace(bowl,'J',16,24)!
}

// The CABJ access plan and tariff table are complementary. The table
// supplies the L and M row ranges, the preferred-seat bands and the open
// box numbers. Individual offsets, aisles and all other numbering are
// estimates. See DATOS.md for the distinction and links to both sources.
export function buildBowl(): Bowl {
  const sections: Section[] = [], locations: Place[] = [], seats: Place[] = []
  function sector(code: string, stand: number, tier: number, start: number, end: number, kind: Kind = 'seat') {
    const section: Section = {code, stand, tier, start, end, kind, rows:[]}
    sections.push(section)
    return section
  }
  function add(section: Section, index: number, number: number, [x,y,z]: Point, yaw: number, color: number, spacing: number) {
    let row: Row | undefined = section.rows.at(-1)
    if (!row || row.index!==index) {
      row = {index,places:[]}
      section.rows.push(row)
    }
    const place: Place = {
      x,y,z, yaw, spacing, id:locations.length, number, row:index, section,
      kind:section.kind, color, armrest:section.tier!==2,
    }
    row.places.push(place)
    locations.push(place)
    if (section.kind==='seat') seats.push(place)
  }
  for (const [tier, bands] of spans.entries()) {
    const byCode = new Map<string, Section>()
    for (const [code,a,b] of bands) {
      const standing = isPopular(code)
      const stand = standing ? (code[0]==='N'?1:2) : code==='K'?1 : code==='M'||code==='P'?2:0
      const s = sector(code,stand,tier,a,b,standing?'standing':'seat')
      byCode.set(code,s)
      if (!standing) continue
      // The terraces don't have allocated seats. Each point samples a real
      // tread, with a clear strip between the two rows of crush barriers.
      for (const [zone,i] of [3,11,19].entries()) {
        const {y,depth} = profile(tier,i)
        const d = depth + tiers[tier].step*.25
        const table = arc(a,b,d), count = Math.round(table.length/6)
        for (let j=0;j<count;j++) {
          const t = table.at(table.length*(j+.5)/count)
          add(s,zone+1,j+1,position(t,d,y),yawAt(t,d),blue,table.length/count)
        }
      }
    }
    // These areas occupy the back of the lower stand, not an extra layer
    // of seats at the same positions as the main L blocks.
    const life = tier===0 ? sector('LV',0,0,7.46,8.52) : null
    const ladies = tier===0 ? sector('LD',0,0,10.77,12.04) : null
    const lanes = strips(tier).filter(({code})=>!isPopular(code))
    for (let i=0;i<tiers[tier].rows;i++) {
      const {y,depth}=profile(tier,i), d=depth + tiers[tier].step/2
      const lower: {s:Section,t:number,spacing:number}[] = []
      for (const {code,a,b} of lanes) {
        // The M boxes and press rooms occupy the back of the second tier.
        if (code==='M' && i>7 || code==='K' && i>=20 || tier===1 && i>=20) continue
        const table=arc(a,b,d), inset=gap(tier,i)
        const n = code==='K' ? 25 : Math.floor((table.length-2*inset)/(tier===1?.52:.494))
        if (n<1) continue
        const spacing=(table.length-2*inset)/n
        for (let k=0;k<n;k++) {
          const t=table.at(inset+(k+.5)*spacing)
          let s=byCode.get(code)!
          if (tier===0) {
            if (i>=14 && life && t>=life.start && t<=life.end) s=life
            if (i>=14 && ladies && t>=ladies.start && t<=ladies.end) s=ladies
            lower.push({s,t,spacing})
            continue
          }
          const row = code==='M' ? i : i+1
          const prev = s.rows.at(-1)
          const num=(prev?.index===row ? prev.places.length : 0)+1
          const shade = ((num*5+i*3)%7)-3
          const ink = tier===1 ? gold : blue
          add(s,row,num,position(t,d,y),yawAt(t,d),ink+shade*0x000101,spacing)
        }
      }
      // Number from midfield out, odd on the I side and even on the P
      // side. Continue across section boundaries so 171+ is addressable.
      for (const side of [-1,1]) {
        const half=lower.filter(p=>side<0 ? p.t<9 : p.t>=9)
        if (side<0) half.reverse()
        half.forEach(({s,t,spacing},j)=>{
          add(s,i+1,j*2+(side<0?1:2),position(t,d,y),yawAt(t,d),blue+(j%6)*0x010102,spacing)
        })
      }
    }
  }

  // The club publishes 95 positions in rows 0–5 and 69 in row 6.
  // Use the same numbering on either side of halfway. The divisions
  // between the three blocks and the end cap follow the access plan.
  for (const side of [-1,1]) {
    const names = side>0 ? ['NOR1','NOR2','NOR3','CN'] : ['SUR1','SUR2','SUR3','CS']
    const blocks = names.map((code,i)=>sector(code,3,3,side*[0,16,32,48][i],side*[16,32,48,51][i]))
    for (let i=0;i<=6;i++) {
      const width = i===6 ? 22 : 30
      for (let j=0;j<(i===6?69:95);j++) {
        const group=Math.min(3,Math.floor(j/width))
        const x=side*(.48+j*.508+group*.72)
        const color=j<(i===6?13:18) ? gold : blue
        add(blocks[group],i,j+1,[x,prefY(i),prefZ(i)+.3825],0,color,.508)
      }
    }
  }
  const accessible=sector('PMR',3,3,-49,-37,'accessible')
  for (let j=0;j<9;j++) add(accessible,1,j+1,[-48+j*1.28,prefY(6),prefZ(6)+.55],0,blue,1.28)

  for (const side of [-1,1]) {
    for (const floor of [1,2,3,0]) {
      const name=(floor===0?'VIP':'PA'+floor)+(side>0?'N':'S')
      const s=sector(name,4,floor===0?7:3+floor,side*.1,side*48)
      const width=boxWidth(floor)
      const columns=floor===1 ? 4 : 3
      for (let j=0;j<boxCount(floor);j++) {
        for (let r=0;r<2;r++) {
          for (let k=0;k<columns;k++) {
            const x=side*(j+(k+.5)/columns)*width
            add(s,j+1,r*columns+k+1,[x,boxY(floor)+r*.34,boxFront+.78+r*.94],0,
              j<5?gold:blue,width/columns)
          }
        }
      }
    }
  }
  return {sections, locations, seats}
}
