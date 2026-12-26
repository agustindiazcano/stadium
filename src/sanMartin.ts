import {alongRow, bajaWalls, boundaries, clamp, ellipseX, ellipseZ, galleryLintel, galleryTop, lowerDivider, MEDIA_BACK,
  oval, PI, rowCounts, skyLight, soffit, step, tierProfile, upperStart} from './bowl'
import type {Point} from './bowl'
import type {Frames, Surfaces} from './construction'

const stone = 0xccc8bf, cap = 0xebe8df, steel = 0x737a7c

// r measures distance up the flight in row pitches. Follow the slope
// along the top of the parapet, burying its skirt below the half steps.
type Profile = (r: number, across: number, above: number) => Point
function parapet(concrete: Surfaces, p: Profile, half: number, rows: number) {
  for (let i = 0; i < rows; i++) {
    const j = i + 1
    for (const side of [-half, half]) {
      concrete.quad(p(i,side,-1.3),p(j,side,-1.3),p(j,side,0),p(i,side,0),stone,.5,.93)
    }
    concrete.quad(p(i,-half,0),p(j,-half,0),p(j,half,0),p(i,half,0),cap)
  }
  for (const i of [0, rows])
    concrete.quad(p(i,-half,-1.3),p(i,half,-1.3),p(i,half,0),p(i,-half,0),stone,.56,.92)
}

// Continue the exposed structure around the corner as far as Centenario
// Media 308.1, the viewing side of the glass partition. Leave the other
// stands and the Banda room beyond it on their own structural grid.
const endBay = boundaries(2, 1)[3]
export function underSanMartin(angle: number) {
  const a = Math.atan2(Math.sin(angle), Math.cos(angle))
  return a >= -PI/4 && a < endBay
}

// A radial cantilever deepens towards its bearing. The transverse ribs
// follow the pitch of the upper treads, between consecutive cantilevers.
export function sanMartinBay(concrete: Surfaces, frame: Frames, a: number, b: number, floor: number) {
  const pier = MEDIA_BACK - .6
  const bottom = (d: number) => soffit(upperStart) - .48 + (d - upperStart)*.29
  const bearing = bottom(pier)
  const p = (side: number, d: number, h: number) => oval(alongRow(a, d, side*.24), d, h)
  const front = upperStart - .08
  const shade = (d: number) => skyLight(d, bottom(d), [-1, 0])
  const lip = shade(front), inside = shade(pier)
  for (const side of [-1,1]) {
    concrete.quad(p(side,front,bottom(front)),p(side,front,soffit(upperStart)+.08),
      p(side,MEDIA_BACK,soffit(MEDIA_BACK)+.05),p(side,MEDIA_BACK,bottom(MEDIA_BACK)),stone,lip,inside)
  }
  concrete.quad(p(-1,front,bottom(front)),p(1,front,bottom(front)),p(1,MEDIA_BACK,bottom(MEDIA_BACK)),
    p(-1,MEDIA_BACK,bottom(MEDIA_BACK)),stone,.8*lip,.8*inside)
  concrete.quad(p(-1,front,bottom(front)),p(1,front,bottom(front)),p(1,front,soffit(upperStart)+.08),
    p(-1,front,soffit(upperStart)+.08),cap,.68,1)

  // Keep the bearing clear of the last row and the glazing below the
  // private boxes. Outside the boxes the piers start on the concourse.
  frame.block(oval(a,pier,(floor+bearing)/2),[.72,bearing-floor,.82],0x93918b,-a)
  frame.block(oval(a,pier,bearing-.16),[.98,.38,1.02],0xa8a69f,-a)
  if (!underSanMartin(b)) return
  const beam = (d: number, low: number, high: number, width: number, tint: number, shade: number) => {
    const s = d-width/2, t = d+width/2
    for (const edge of [s,t])
      concrete.quad(oval(a,edge,low),oval(b,edge,low),oval(b,edge,high),oval(a,edge,high),tint,shade,shade*.68)
    concrete.quad(oval(a,s,low),oval(b,s,low),oval(b,t,low),oval(a,t,low),tint,shade*.78)
  }
  beam(pier,bearing,soffit(pier)+.26,.82,stone,inside)
  // Three shallow ribs under each pair of treads. Leave the strip
  // lights at the back of the Media in the gap between two ribs.
  const spacing = 2*step/3
  for (let d = upperStart+.06+spacing; d < pier-.45; d += spacing) {
    const h = soffit(d)
    beam(d,h-.18,h+.09,.115,cap,skyLight(d, h-.2, [-1,-.4]))
  }
}

// On the Centenario side, a small suspended monitor hangs off the end
// of the girder. Its size and bracket are estimates from the bay spacing.
export function cornerMonitor(frame: Frames, metal: Frames, at: number) {
  const d = upperStart-.94, y = soffit(upperStart)-.54
  const graphite = 0x212326
  const point = (across: number, depth: number, height: number) =>
    oval(alongRow(at, depth, across),depth,height)
  const center = point(.12,d,y)
  const yaw = -at-.38, pitch = .32
  // Rotate the bezel, panel and bracket around the same mounting point.
  const local = (x: number, h: number, z: number): Point => {
    const depth = h*Math.sin(pitch)+z*Math.cos(pitch)
    return [center[0]+x*Math.cos(yaw)+depth*Math.sin(yaw),
      y+h*Math.cos(pitch)-z*Math.sin(pitch),center[2]-x*Math.sin(yaw)+depth*Math.cos(yaw)]
  }
  frame.block(center,[1.11,.65,.1],graphite,yaw,pitch)
  frame.block(local(0,0,.06),[1.05,.59,.03],0x141820,yaw,pitch)
  for (const s of [-.31,.31]) {
    const top = local(s,.55,-.1)
    const anchor = point(.16,upperStart+.32+s,y+.60)
    frame.beam(local(s,.12,-.055),top,.04,graphite)
    frame.beam(top,anchor,.04,graphite)
  }
  // Services bend round the lip, staying tucked against the concrete.
  for (const off of [.30,.38]) {
    const run = [
      point(off,upperStart+2.55,y+1.99), point(off,upperStart+.23,y+.44),
      point(off,upperStart-.17,y+.39), point(off,upperStart-.25,y+.18),
      local(.22,.1,-.15), local(.22,.1,-.045),
    ]
    for (let j=1; j<run.length; j++) metal.beam(run[j-1],run[j],.032,0x3e4140)
  }
}

export function sanMartinPartitions(concrete: Surfaces, metal: Frames, glass: Surfaces) {
  for (const sign of [-1, 1]) {
    // The straight flight below the flag ends at the ellipse, not at
    // the last seat. Follow the landing all the way to the retaining wall.
    const lower: Profile = (r, across, above) => {
      const x = lowerDivider.x + across
      const wall = ellipseZ * Math.sqrt(1 - (x / ellipseX) ** 2)
      const z = r > rowCounts[0] ? wall : 43.5 + r * step
      const {height} = tierProfile(0, clamp(r - .5, 0, rowCounts[0]-1))
      return [sign*x, height + .86 + above, z]
    }
    parapet(concrete, lower, lowerDivider.half, rowCounts[0]+1)

    const rows = rowCounts[1]
    for (const wall of bajaWalls) {
      const p: Profile = (r, across, above) => {
        const depth = r * step
        const a = alongRow(wall.angle, depth, wall.offset + across)
        const {height} = tierProfile(1, clamp(r - .5, 0, rows-1), 0)
        return oval(sign*a, depth, height + (wall.glass ? .75 : .93) + above)
      }
      parapet(concrete, p, wall.half, rows)
      if (!wall.glass) continue

      // One pane per bay, on the shared edge of the two terraces.
      // The posts carry both the top rail and the retaining channel.
      const bays = Math.ceil(rows * step / 1.8)
      const top = 1.65
      for (let i = 0; i <= bays; i++) {
        const r = rows*i/bays, s = rows*(i+1)/bays
        metal.beam(p(r,0,-.04),p(r,0,top+.02),.064,steel)
        if (i === bays) break
        for (const h of [.07, top]) metal.beam(p(r,0,h),p(s,0,h),.046,steel)
        glass.quad(p(r,0,.07),p(s,0,.07),p(s,0,top),p(r,0,top),0x76b0b9)
      }
    }
  }
}

export const galleryEdge = 12.42

// Recessed circulation behind the last Baja row. Two steps down keep
// the headroom under the fascia, while the stairs start on the landing.
export function bajaGallery(concrete: Surfaces, frame: Frames, a: number, b: number, index: number,
  closeLeft: boolean, closeRight: boolean) {
  const front = 13.20, back = 14.95, landing = tierProfile(1,rowCounts[1]-1).height
  const mid = landing-.18, floor = mid-.18, edge = (front+galleryEdge)/2
  const band = (d: number, h: number, e: number, k: number, color: number, lo: number, hi = lo) =>
    concrete.quad(oval(a,d,h),oval(b,d,h),oval(b,e,k),oval(a,e,k),color,lo,hi)
  const side = (at: number, d: number, e: number) =>
    concrete.quad(oval(at,d,floor),oval(at,e,floor),oval(at,e,galleryLintel),oval(at,d,galleryLintel),stone,.34,.6)

  band(galleryEdge,landing,galleryEdge,mid,stone,.75,.6)
  band(galleryEdge,mid,edge,mid,stone,.75,.67)
  band(edge,mid,edge,floor,stone,.67,.5)
  band(edge,floor,back,floor,stone,.65,.34)
  band(front,galleryLintel,front,galleryTop,0x70747a,.75,1)
  band(front,galleryTop,13.32,galleryTop,cap,1)
  band(13.32,galleryTop,13.32,14.68,stone,.85)
  band(front,galleryLintel,back,galleryLintel,stone,.6,.25)
  for (const at of [a,b]) {
    if (at === a ? !closeLeft : !closeRight) continue
    side(at,front,back)
    concrete.quad(oval(at,galleryEdge,floor),oval(at,front,floor),
      oval(at,front,landing),oval(at,galleryEdge,landing),stone,.5,.68)
  }

  // Alternate a solid rear wall with deeper, shaded access passages.
  if (index%4 === 1 && !closeLeft && !closeRight) {
    const deep = back+1.55
    for (const at of [a,b]) side(at,back,deep)
    band(back,floor,deep,floor,stone,.34,.1)
    band(back,galleryLintel,deep,galleryLintel,stone,.25,.1)
    band(deep,floor,deep,galleryLintel,0x363738,.45,.2)
  } else band(back,floor,back,galleryLintel,stone,.52,.35)
  if (index%2 === 0 && !closeLeft && (!closeRight || alongRow(a,front,.4) < b)) {
    const h = galleryLintel-floor
    frame.block(oval(a,front+.35,floor+h/2),[.46,h,.56],stone,-a)
    frame.block(oval(a,front+.35,galleryLintel-.13),[.73,.26,.68],stone,-a)
  }
}
