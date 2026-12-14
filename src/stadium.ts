import * as THREE from 'three'
import { boundaries, crown, ellipseX, ellipseZ, limit, oval, PI, rowCounts, step, straight,
  tierProfile, topHeight, upperStart, walkway } from './bowl'
import type { Point } from './bowl'
import { concreteMaterial, Frames, Surfaces, texture } from './construction'

const tau = 2 * PI
const white = 0xf9f8f4
const cement = 0xd1d0ca
const rail = 0x7f858b
const dark = 0x33363b

// The logo is painted across multiple individual treads. The monogram on
// Centenario and the year on Sívori follow the changing depth of the steps.
function terracePaint(crest: HTMLImageElement, end: number) {
  return texture(1024, 1024, ctx => {
    ctx.fillStyle = '#f7f6f1'
    ctx.fillRect(0,0,1024,1024)
    ctx.fillStyle = '#c40e24'
    if (end === 3) {
      ctx.font = 'bold 880px "Barlow Condensed", sans-serif'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.fillText('1901', 512, 445, 895)
    } else {
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(512,512,460,457,0,0,tau)
      ctx.clip()
      ctx.drawImage(crest, 12.2, 12.6, 28.6, 29.9, 30, 30, 964, 964)
      const pixels = ctx.getImageData(0,0,1024,1024)
      for (let i=0; i<pixels.data.length; i+=4) {
        const ink = pixels.data[i] < 140
        pixels.data[i] = ink ? 195 : 247
        pixels.data[i+1] = ink ? 14 : 246
        pixels.data[i+2] = ink ? 36 : 241
      }
      ctx.putImageData(pixels,0,0)
      ctx.restore()
    }
  })
}

function addStraightRows(parent: THREE.Group, terraces: Surfaces, metal: Frames, crest: HTMLImageElement, stand: number) {
  const end = stand % 2 === 1
  const paint = new Surfaces()
  const line = (t: number, d: number, h: number) => straight(stand, t, d, h)
  const edges = boundaries(0, stand)

  for (let i = 0; i < rowCounts[0]; i++) {
    const {depth, height} = tierProfile(0,i)
    const next = depth + step
    const below = i ? tierProfile(0,i-1).height : -.05
    const left = limit(stand,depth)
    const right = limit(stand,next)
    const color = end ? white : 0xb3b3ae
    const breaks = end ? [-11.5,11.5] : edges.slice(1,-1).flatMap(x => [x-.76,x+.76])
    const bounds = [-left, ...breaks.filter(x => Math.abs(x) < left),left]
    for (let j=1; j<bounds.length; j++) {
      const start = bounds[j-1]
      const finish = bounds[j]
      const t0 = Math.max(-right, Math.min(start,right))
      const t1 = Math.max(-right, Math.min(finish,right))
      const middle = (start + finish) * .5
      const aisle = edges.some(x => Math.abs(x-middle) < .8)
      if (end && Math.abs(middle) < 11.5) {
        const v = i/rowCounts[0]
        const v1 = (i + 1)/rowCounts[0]
        paint.quad(line(start,depth,height), line(finish,depth,height), line(t1,next,height), line(t0,next,height),
          0xffffff,1,.82,[0,v,1,v1])
        paint.quad(line(start,depth,below), line(finish,depth,below), line(finish,depth,height), line(start,depth,height),
          0xffffff,.72,1,[0,v,1,v+.012])
      } else {
        const riser = aisle ? white : color
        terraces.quad(line(start,depth,height),line(finish,depth,height),line(t1,next,height),line(t0,next,height),riser,1,end?.8:.58)
        terraces.quad(line(start,depth,below),line(finish,depth,below),line(finish,depth,height),line(start,depth,height),riser,.65,1)
      }
    }
    if (end && i % 5 === 2) {
      for (let t = -32 + (i%2) * 3; t < right - 3.2; t += 6) {
        if (t < -right+.5) continue
        for (const x of [t,t+3.1]) metal.beam(line(x,depth+.15,height), line(x,depth+.15,height+1), .058, rail)
        metal.beam(line(t,depth+.15,height+1),line(t+3.1,depth+.15,height+1),.071,rail)
      }
    }
    for (const sign of [-1,1]) {
      const a = left * sign, b = right * sign
      terraces.quad(line(a,depth,0),line(b,next,0),line(b,next,height),line(a,depth,height),cement,.47,.87)
    }
  }

  const height = tierProfile(0,20).height
  const last = rowCounts[0]*step
  const span = limit(stand,last)
  terraces.quad(line(-span,last,height),line(span,last,height),line(span,last+.04,0),line(-span,last+.04,0),cement)
  if (end) paint.mount(parent, stand === 3 ? 'Sívori · 1901' : 'Centenario · CARP',
    new THREE.MeshLambertMaterial({map:terracePaint(crest,stand), vertexColors:true, side:THREE.DoubleSide}))

  // Perimeter barrier. The lateral rails are lower than the end fences.
  const length = limit(stand,0)
  const sections = Math.ceil(length/1.3)
  const high = end ? 2.93 : 1.77
  for (let i=0; i<=sections; i++) {
    const x = -length + i*2*length/sections
    metal.beam(line(x,-.03,.63),line(x,-.03,high),.052,rail)
  }
  for (const h of [high,1.12]) metal.beam(line(-length,-.03,h),line(length,-.03,h),.056,rail)
}

function portals(terraces: Surfaces, metal: Frames, at: number) {
  const floor = tierProfile(3,8)
  const top = tierProfile(3,17)
  const p = (t:number,d:number,h:number) => oval(at + t/105, d, h)
  const a = floor.depth, b = top.depth
  const low = floor.height-.47, high = top.height
  terraces.quad(p(-1.6,a,low),p(1.6,a,low),p(1.6,b,low-2.4),p(-1.6,b,low-2.4),0x202327,.4,.08)
  terraces.quad(p(-1.64,b,low-2.5),p(1.64,b,low-2.5),p(1.64,b,high),p(-1.64,b,high),0x1c1d1e,.1,.65)
  for (const sign of [-1,1]) {
    const s = 1.52*sign, u = 1.85*sign
    terraces.quad(p(s,a,low-.1),p(s,b,low-2.5),p(s,b,high+.72),p(s,a,low+.75),cement,.09,.6)
    terraces.quad(p(s,a,low+.75),p(s,b,high+.72),p(u,b,high+.72),p(u,a,low+.75),white)
    terraces.quad(p(u,a,low-.4),p(u,b,high-1.1),p(u,b,high+.72),p(u,a,low+.75),white,.7,1)
    terraces.quad(p(s,a,low),p(u,a,low),p(u,a,low+.75),p(s,a,low+.75),white)
    metal.beam(p(s,a,low+.97),p(s,b,high+.93),.052,rail)
    for (let k=0; k<5; k++) metal.beam(p(s,a+(b-a)*k/4,low+(high-low)*k/4+.7),p(s,a+(b-a)*k/4,low+(high-low)*k/4+1),.04,rail)
  }
  metal.beam(p(-1.86,b,high+.93),p(1.86,b,high+.93),.05,rail)
  terraces.quad(p(-1.84,b,high-.25),p(1.84,b,high-.25),p(1.84,b,high+.72),p(-1.84,b,high+.72),white)
  for (let i=0; i<8; i++) {
    const y = low - .22*i, z = a+.37*i
    terraces.quad(p(-1.5,z,y),p(1.5,z,y),p(1.5,z+.37,y),p(-1.5,z+.37,y),0x747677,.33,.16)
  }
}

function addCurvedRows(terraces: Surfaces, metal: Frames, tier: number, stand: number) {
  const edges = boundaries(tier,stand)
  const standing = tier === 1 && stand % 2 === 1
  if (tier === 3) for (const angle of edges.slice(0,-1)) portals(terraces,metal,angle)
  for (let i=0; i<rowCounts[tier]; i++) {
    const {height,depth} = tierProfile(tier,i)
    const previous = tierProfile(tier,i-1).height
    const next = tierProfile(tier,i+1).depth
    const side = tier === 2 ? .51 : 1
    const cut = tier === 3 && i >= 8 && i < 17 ? 1.58/105 : 0
    const base = standing ? (i>=5 && i<=7 ? 0xd8142a : white) : tier === 2 ? 0x74787d : 0xc2c1bd
    for (let j = 1; j < edges.length; j++) {
      const start = edges[j-1]
      const end = edges[j]
      const aisle = standing ? 0 : walkway(tier,i) / (ellipseX + depth - 8)
      const count = Math.ceil((end-start)*35)
      const a = start + aisle, b = end - aisle
      for (let k=0; k<count; k++) {
        const s = a + k*(b-a)/count, t = a + (k+1)*(b-a)/count
        terraces.quad(oval(s,depth,height),oval(t,depth,height),oval(t,next,height),oval(s,next,height),base,side,side*(standing?.84:.52))
        terraces.quad(oval(s,depth,previous),oval(t,depth,previous),oval(t,depth,height),oval(s,depth,height),base,side*.5,side)
      }
      if (standing) {
        if (i%5 === 3) {
          for (let k=0; k<16; k++) {
            const s = a + (k+.15)*(b-a)/16, t = a + (k+.59)*(b-a)/16
            for (const x of [s,t]) metal.beam(oval(x,depth,height),oval(x,depth,height+.98),.058,rail)
            metal.beam(oval(s,depth,height+.98),oval(t,depth,height+.98),.071,rail)
          }
        }
        continue
      }
      for (const [s,t] of [[start+cut,a],[b,end-cut]]) {
        const half = (previous + height)*.5, d = (depth + next)*.5
        terraces.quad(oval(s,depth,previous),oval(t,depth,previous),oval(t,depth,half),oval(s,depth,half),white,side*.7,side)
        terraces.quad(oval(s,depth,half),oval(t,depth,half),oval(t,d,half),oval(s,d,half),white,side,side*.9)
        terraces.quad(oval(s,d,half),oval(t,d,half),oval(t,d,height),oval(s,d,height),white,side*.68,side)
        terraces.quad(oval(s,d,height),oval(t,d,height),oval(t,next,height),oval(s,next,height),white,side,side*.9)
      }
    }
  }
}

function addRings(terraces: Surfaces, metal: Frames, frame: Frames) {
  const segments = 248
  for (let i=0; i<segments; i++) {
    const a = tau*i/segments, b = tau*(i+1)/segments
    const ring = (d:number, h:number, d2:number, h2:number, c:number, s=1,t=s) =>
      terraces.quad(oval(a,d,h),oval(b,d,h),oval(b,d2,h2),oval(a,d2,h2),c,s,t)
    ring(0,-.12,0,7.31,cement,.38,.8)
    ring(11.82,12.62,13.3,12.62,cement,.78,.52)
    ring(13.25,12.61,13.25,14.33,0x50535b)
    // The lounges replace the shallow ledge and dark back wall with rooms.
    if (!inLounge((a+b)/2)) {
      ring(23.05,19.07,24.5,19.07,cement,.31,.14)
      ring(24.5,19.07,24.5,24,0x26292c,.48,.09)
    } else ring(24.5,CEILING,24.5,24,0x26292c,.48,.09)
    ring(upperStart,21.91,upperStart,23.01,white,.6,1)
    ring(upperStart,21.91,crown,36.95,0x878782,.44,.76)
    ring(crown,36.95,crown,topHeight,cement,.72,.98)
    ring(crown,topHeight-.48,crown+1.73,topHeight-.48,cement)
    ring(crown+1.73,topHeight-.48,crown+1.73,topHeight+1.23,0xa8aba9,.64,1)
    ring(crown+1.73,topHeight+1.23,crown+2.03,topHeight+1.23,white)
    ring(crown+2.03,topHeight+1.23,crown+2.03,topHeight-1.02,cement)
    ring(crown+2.03,topHeight-1.02,crown-7,topHeight-6,0x898b8a)
    ring(crown-7,0,crown-7,topHeight-6,0x575e64,.36,.72)
    for (const [depth,h] of [[-.07,7.65],[13.2,14.7],[upperStart-.08,23.25],[crown+1.85,topHeight+1.23]]) {
      for (const dy of [.35,.76]) metal.beam(oval(a,depth,h+dy),oval(b,depth,h+dy),.046,rail)
      metal.beam(oval(a,depth,h-.47),oval(a,depth,h+.79),.052,rail)
    }
    if (i%2 === 0) {
      if (!inLounge(a)) frame.beam(oval(a,24.1,18.85),oval(a,24.1,26.5),.58,cement)
      else frame.beam(oval(a,24.1,CEILING),oval(a,24.1,26.5),.58,cement)
      frame.beam(oval(a,upperStart,21.76),oval(a,crown,36.77),.38,0x939598)
      frame.beam(oval(a,crown-6,0),oval(a,crown+1.8,topHeight-1),.82,0x909397)
    }
    if (i%4===0) frame.beam(oval(a,23.4,19),oval(a,23.4,26.5),.38,0x84878a)
  }
}

// Glazed hospitality spaces between the Media and Alta tiers, behind the last
// Media row: club boxes over San Martín, the Banda restaurant at Centenario
// Media and the 1901 bodegón over Belgrano. Layouts are an approximation.
export const GLASS = 23.4      // glazing line (depth from the bowl ellipse)
export const BACK = 31         // rear wall
export const FLOOR = 19.07
export const CEILING = 22.54
export type Lounge = { name: string, mid: number, w: number, kind: 'boxes' | 'restaurant' }
export const lounges: Lounge[] = [
  { name: 'Palcos San Martín', mid: 0, w: .173, kind: 'boxes' },
  { name: 'Banda · Centenario Media', mid: PI/2, w: .2, kind: 'restaurant' },
  { name: 'Bodegón 1901 · Belgrano', mid: PI, w: .248, kind: 'restaurant' },
]
export function inLounge(angle: number) {
  return lounges.some(l => Math.abs(Math.atan2(Math.sin(angle - l.mid), Math.cos(angle - l.mid))) < l.w)
}

// Metres per radian along the ellipse at this angle and depth.
function speed(angle: number, depth: number) {
  return Math.hypot((ellipseX + depth) * Math.cos(angle), (ellipseZ + depth) * Math.sin(angle))
}

// Yaw that turns a block's local x axis along the ellipse at this angle.
function along(angle: number, depth: number) {
  const dx = -(ellipseX + depth) * Math.cos(angle), dz = -(ellipseZ + depth) * Math.sin(angle)
  return Math.atan2(-dz, dx)
}

function clubSuites(parent: THREE.Group, terraces: Surfaces, frames: Frames) {
  const glass = new Surfaces()
  const room = new Surfaces()
  const lamps = new Surfaces()
  const furniture = new Frames()
  const block = (angle: number, depth: number, h: number, size: Point, color: number) =>
    furniture.block(oval(angle, depth, h), size, color, along(angle, depth))
  for (const lounge of lounges) {
    const {mid, w, kind} = lounge
    const pieces = Math.round(w * 170)
    const at = (i:number) => mid + (i/pieces-.5)*2*w
    const boxes = kind === 'boxes'
    const floor = boxes ? 0x3b3f46 : 0x7a5a3e
    const wall = boxes ? 0xd8d2c6 : 0x9c7b5a
    for (let j=0; j<pieces; j++) {
      const a=at(j), b=at(j+1)
      glass.quad(oval(a,GLASS,19.5),oval(b,GLASS,19.5),oval(b,GLASS,22.1),oval(a,GLASS,22.1),j%3===0 ? 0x5d7384 : 0x4f6576)
      terraces.quad(oval(a,23.31,19.07),oval(b,23.31,19.07),oval(b,23.31,19.5),oval(a,23.31,19.5),cement)
      terraces.quad(oval(a,22.7,22.1),oval(b,22.7,22.1),oval(b,22.7,22.54),oval(a,22.7,22.54),white)
      terraces.quad(oval(a,22.7,22.54),oval(b,22.7,22.54),oval(b,24.6,23),oval(a,24.6,23),0x787a80)
      frames.beam(oval(a,23.32,19.5),oval(a,23.32,22.12),.074,dark)
      // Shell: floor, ceiling and rear wall.
      room.quad(oval(a,GLASS-.05,FLOOR),oval(b,GLASS-.05,FLOOR),oval(b,BACK,FLOOR),oval(a,BACK,FLOOR),floor,1,.9)
      room.quad(oval(a,GLASS-.05,CEILING),oval(b,GLASS-.05,CEILING),oval(b,BACK,CEILING),oval(a,BACK,CEILING),0xeceae4,.9,.8)
      room.quad(oval(a,BACK,FLOOR),oval(b,BACK,FLOOR),oval(b,BACK,CEILING),oval(a,BACK,CEILING),wall,.8,.95)
      // Recessed ceiling lights.
      const c = (a+b)/2, s = (b-a)*.18
      for (const d of [25.5, 28.6]) {
        lamps.quad(oval(c-s,d-.3,CEILING-.01),oval(c+s,d-.3,CEILING-.01),oval(c+s,d+.3,CEILING-.01),oval(c-s,d+.3,CEILING-.01),0xffe9c8)
      }
    }
    for (const end of [at(0), at(pieces)]) {
      room.quad(oval(end,GLASS,FLOOR),oval(end,BACK,FLOOR),oval(end,BACK,CEILING),oval(end,GLASS,CEILING),wall,.85,.85)
    }
    if (boxes) {
      // Private boxes of four glazing bays: partitions, a drinks ledge at
      // the glass, two rows of bar stools, a sofa and a screen at the back.
      for (let j=0; j<pieces; j+=4) {
        const a = at(j), b = at(Math.min(pieces, j+4)), c = (a+b)/2
        if (j) room.quad(oval(a,GLASS,FLOOR),oval(a,BACK,FLOOR),oval(a,BACK,CEILING),oval(a,GLASS,CEILING),0xcfc8bb,.8,.8)
        const span = (b-a)
        block(c, GLASS+.35, FLOOR+1.02, [span*speed(c,GLASS)*.9, .05, .45], 0xe8e2d6)
        block(c, GLASS+.35, FLOOR+.5, [span*speed(c,GLASS)*.9, 1, .06], 0x6b4f38)
        // Two rows of stools on a slim post, the rear row on a 30 cm riser.
        room.quad(oval(a,GLASS+1.6,FLOOR+.3),oval(b,GLASS+1.6,FLOOR+.3),oval(b,BACK-1.2,FLOOR+.3),oval(a,BACK-1.2,FLOOR+.3),0x34373d)
        room.quad(oval(a,GLASS+1.6,FLOOR),oval(b,GLASS+1.6,FLOOR),oval(b,GLASS+1.6,FLOOR+.3),oval(a,GLASS+1.6,FLOOR+.3),0x6b4f38)
        for (const row of [0,1]) for (let k=0; k<5; k++) {
          const t = a + span*(k+.5)/5, d = GLASS+.95+row*1.15, base = FLOOR+row*.3
          block(t, d, base+.37, [.05,.74,.05], 0x8c9096)
          block(t, d, base+.76, [.42,.07,.4], 0x24262a)
          block(t, d+.2, base+1.0, [.42,.4,.05], 0x24262a)
        }
        block(c, BACK-.6, FLOOR+.24, [span*speed(c,BACK)*.6, .48, .85], 0x6e2430)
        block(c, BACK-.2, FLOOR+.62, [span*speed(c,BACK)*.6, .5, .25], 0x6e2430)
        block(c, BACK-.06, FLOOR+1.75, [1.6, .92, .05], 0x101114)
        block(c + span*.38, BACK-.5, FLOOR+.5, [1.4, 1, .6], 0x3a2a1e) // drinks counter
      }
    } else {
      // Restaurant: a bar along the rear wall and tables of four on a grid.
      // The bar is built from short straight runs that follow the curve.
      for (let k=0; k<12; k++) {
        const t = mid + w*.55*((k+.5)/6-1), len = w*.55/6*speed(t,BACK-1.2)*1.02
        block(t, BACK-1.2, FLOOR+.55, [len, 1.1, .7], 0x3a2a1e)
        block(t, BACK-1.2, FLOOR+1.12, [len, .05, .8], 0xd9d4ca)
        block(t, BACK-.1, FLOOR+1.9, [len, 1.2, .08], 0x2a1d14)
      }
      const columns = Math.floor(2*w*speed(mid,GLASS)/3.1)
      for (const depth of [GLASS+1.5, GLASS+3.6]) for (let k=0; k<columns; k++) {
        const t = at(0) + 2*w*(k+.5)/columns
        block(t, depth, FLOOR+.74, [.9,.04,.9], 0xf2efe8)
        block(t, depth, FLOOR+.37, [.08,.74,.08], 0x222222)
        const step = 1/speed(t,depth)
        for (const [dx,dz] of [[-.68,0],[.68,0],[0,-.68],[0,.68]]) {
          block(t+dx*step, depth+dz, FLOOR+.22, [.05,.44,.05], 0x2a2a2a)
          block(t+dx*step, depth+dz, FLOOR+.46, [.42,.05,.42], 0x5a3b28)
          block(t+dx*1.3*step, depth+dz*1.3, FLOOR+.72, dz ? [.42,.48,.04] : [.04,.48,.42], 0x5a3b28)
        }
      }
    }
  }
  room.mount(parent,'Interiores de palcos y restaurantes',
    new THREE.MeshLambertMaterial({vertexColors:true, side:THREE.DoubleSide, emissive:0x2a241c}))
  furniture.mount(parent,'Mobiliario interior',new THREE.MeshLambertMaterial({emissive:0x1a1612}))
  lamps.mount(parent,'Luminarias interiores',new THREE.MeshBasicMaterial({vertexColors:true}))
  // Clear, slightly tinted glazing: mostly reflection at grazing angles.
  const pane = glass.mount(parent,'Vidrios de palcos',new THREE.MeshStandardMaterial({
    vertexColors:true, side:THREE.DoubleSide, transparent:true, opacity:.2, roughness:.05, metalness:0,
    envMapIntensity:.55, depthWrite:false,
  }))
  pane.receiveShadow = false
  return pane
}

export function createStadium(scene: THREE.Scene, crest: HTMLImageElement) {
  const parent = new THREE.Group()
  parent.name = 'Mâs Monumental · Arquitectura'
  const terraces = new Surfaces(), metal = new Frames(), frame = new Frames()
  for (let stand=0; stand<4; stand++) {
    addStraightRows(parent,terraces,metal,crest,stand)
    for (let tier=1; tier<4; tier++) addCurvedRows(terraces,metal,tier,stand)
  }
  addRings(terraces,metal,frame)
  const suites = clubSuites(parent,terraces,frame)
  const structure = terraces.mount(parent,'Bandejas y accesos',concreteMaterial())
  structure.castShadow = true
  const barriers = metal.mount(parent,'Paravalanchas y barandas',new THREE.MeshStandardMaterial({roughness:.5,metalness:.55,envMapIntensity:.6}), new THREE.CylinderGeometry(.5,.5,1,6,1,true))
  const supports = frame.mount(parent,'Columnas y vigas',new THREE.MeshLambertMaterial())
  scene.add(parent)
  return [structure,barriers,supports,suites]
}
