import * as THREE from 'three'
import { SOFFIT_FRONT, SOFFIT_BACK, soffit, MEDIA_BACK, skyLight, mediaShade, alongRow, bend, boundaries, lowerAisles, mediaStairs, outside, stairTop, crown, ellipseX, ellipseZ, flatEnd, oval, ovalSpeed as speed, PI, rowCounts, spans, step,
  onSanMartin, straight, tierProfile, topHeight, travel, untravel, upperStart, walkway } from './bowl'
import type { Point, Span } from './bowl'
import { concreteMaterial, Frames, Surfaces, texture } from './construction'

import {riverExterior} from './exterior'
import {bajaGallery, cornerMonitor, galleryEdge, sanMartinBay, sanMartinPartitions, underSanMartin} from './sanMartin'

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
  const aisles = lowerAisles(stand)

  // Intersect the ray along this tread with the oval wall. The back edge
  // can split into *three* disjoint spans as the corner narrows. Snapping
  // the ends to the next surviving span stretched a sheet of concrete
  // straight across the chairs below whenever one span disappeared.
  const wall = (s: number) => {
    const [x,,z] = line(s,0,0), [u,,v] = line(s,1,0)
    const dx = (u-x)/ellipseX, dz = (v-z)/ellipseZ
    const a = dx*dx + dz*dz, b = dx*x/ellipseX + dz*z/ellipseZ
    const c = (x/ellipseX)**2 + (z/ellipseZ)**2 - 1
    return (Math.sqrt(b*b-a*c)-b)/a + .02
  }

  // Cut points along a stretch: its ends, the aisles and, round the corner,
  // every half metre so the treads follow the curve.
  const cuts = (a: number, b: number, breaks: number[]) => {
    const points = [a, ...breaks.filter(x => x > a && x < b), b]
    const fine: number[] = [points[0]]
    for (let j=1; j<points.length; j++) {
      const p = points[j-1], q = points[j]
      const curved = Math.max(Math.abs(p), Math.abs(q)) > (end ? 11.5 : 62.5 - bend)
      const pieces = curved ? Math.ceil((q-p)/.5) : 1
      for (let k=1; k<=pieces; k++) fine.push(p + (q-p)*k/pieces)
    }
    return fine
  }

  for (let i = 0; i < rowCounts[0]; i++) {
    const {depth, height} = tierProfile(0,i)
    const next = depth + step
    const below = i ? tierProfile(0,i-1).height : -.05
    const here = spans(stand,depth)
    const ahead = spans(stand,next)
    const color = end ? white : 0xb3b3ae
    // Aisles are 1.52 m wide on the ground; round the corner offsets are
    // front arc length, so the same width takes less offset further back.
    const half = (x: number) => Math.abs(x) > 62.5 - bend ? .76 * bend / (bend + depth) : .76
    const breaks = end ? [-11.5,11.5] : aisles.flatMap(x => [x-half(x),x+half(x)])
    breaks.push(...ahead.flat())
    breaks.sort((a,b) => a-b)
    for (const [left, right] of here) {
      const points = cuts(left, right, breaks)
      for (let j=1; j<points.length; j++) {
        const start = points[j-1]
        const finish = points[j]
        const d0 = Math.min(next,wall(start)), d1 = Math.min(next,wall(finish))
        const back0 = line(start,d0,height), back1 = line(finish,d1,height)
        // Close the cheek against the wall, including its recessed black band.
        if (d0 < next || d1 < next) {
          terraces.quad(line(start,d0,0),line(finish,d1,0),back1,back0,cement,.47,.87)
        }
        const middle = (start + finish) * .5
        const aisle = aisles.some(x => Math.abs(x-middle) < half(x) + .04)
        if (end && Math.abs(middle) < 11.5) {
          const v = i/rowCounts[0]
          const v1 = (i + 1)/rowCounts[0]
          paint.quad(line(start,depth,height), line(finish,depth,height), back1, back0,
            0xffffff,1,.82,[0,v,1,v1])
          paint.quad(line(start,depth,below), line(finish,depth,below), line(finish,depth,height), line(start,depth,height),
            0xffffff,.72,1,[0,v,1,v+.012])
        } else {
          const riser = aisle ? white : color
          const underSeats = stand === 0 && !aisle
          terraces.quad(line(start,depth,height),line(finish,depth,height),back1,back0,riser,
            underSeats ? .80 : 1, underSeats ? .38 : end ? .8 : .58)
          terraces.quad(line(start,depth,below),line(finish,depth,below),line(finish,depth,height),line(start,depth,height),riser,.65,1)
        }
      }
      // Only the end terrace needs a return along its straight side.
      // Curved side rows share that wall or end on the ellipse itself.
      for (const a of [left,right]) {
        if (!end || Math.abs(a) < flatEnd - 1e-6) continue
        const d = Math.min(next,wall(a))
        terraces.quad(line(a,depth,0),line(a,d,0),line(a,d,height),line(a,depth,height),cement,.47,.87)
      }
    }
    const right = Math.max(0, ...ahead.map(s => s[1]))
    if (end && i % 5 === 2) {
      for (let t = -32 + (i%2) * 3; t < right - 3.2; t += 6) {
        if (t < -right+.5) continue
        for (const x of [t,t+3.1]) metal.beam(line(x,depth+.15,height), line(x,depth+.15,height+1), .058, rail)
        metal.beam(line(t,depth+.15,height+1),line(t+3.1,depth+.15,height+1),.071,rail)
      }
    }
  }

  const height = tierProfile(0,20).height
  const last = rowCounts[0]*step
  // Behind the last row the terrace used to stop at a wall and leave an open
  // pit down to the ground before the bowl wall: up to 3 m behind the ends.
  // A landing at the height of the last tread now runs back to that wall.
  for (const [a, b] of spans(stand,last)) {
    const pieces = Math.max(1, Math.ceil((b-a)/1.5))
    for (let j=0; j<pieces; j++) {
      const s = a + (b-a)*j/pieces, t = a + (b-a)*(j+1)/pieces
      terraces.quad(line(s,last,height),line(t,last,height),line(t,wall(t),height),line(s,wall(s),height),cement,.95,.9)
    }
  }
  if (end) paint.mount(parent, stand === 3 ? 'Sívori · 1901' : 'Centenario · CARP',
    new THREE.MeshLambertMaterial({map:terracePaint(crest,stand), vertexColors:true, side:THREE.DoubleSide}))

  // Side barrier: it follows the curve of the corners, with posts at a real
  // 1.3 m spacing. The ends get the glazed fence of addEndFence instead.
  if (end) return
  const reach = travel(spans(stand,0)[0][1],0)
  const sections = Math.ceil(2*reach/1.3)
  const high = 1.77
  const posts = Array.from({length: sections + 1}, (_, i) => untravel(-reach + i*2*reach/sections, 0))
  for (const x of posts) metal.beam(line(x,-.03,.63),line(x,-.03,high),.052,rail)
  for (const h of [high,1.12]) {
    for (let i=1; i<posts.length; i++) metal.beam(line(posts[i-1],-.03,h),line(posts[i],-.03,h),.056,rail)
  }
}

// Sívori Baja and Centenario Baja are closed off, after the photos: a low
// parapet at the front carries a fence of glass panels between steel posts,
// and a wall that climbs with the terrace, glazed along its top, divides
// them from the side rows that wrap the corner.
function addEndFence(terraces: Surfaces, metal: Frames, glass: Surfaces, stand: number) {
  const line = (t: number, d: number, h: number) => straight(stand, t, d, h)
  const [[, width]] = spans(stand, 0)
  const front = -.38, back = -.1, parapet = 1.1, top = 3.4, pane = 0x5d7384

  terraces.quad(line(-width,front,0),line(width,front,0),line(width,front,parapet),line(-width,front,parapet),cement,.62,.9)
  terraces.quad(line(-width,front,parapet),line(width,front,parapet),line(width,back,parapet),line(-width,back,parapet),cement,.95,.95)
  const bays = Math.ceil(2*width/2.5)
  for (let i=0; i<=bays; i++) {
    const t = -width + i*2*width/bays
    metal.beam(line(t,-.24,parapet),line(t,-.24,top),.085,rail)
    if (i === bays) break
    const u = t + 2*width/bays
    glass.quad(line(t+.06,-.24,parapet+.06),line(u-.06,-.24,parapet+.06),line(u-.06,-.24,top-.05),line(t+.06,-.24,top-.05),pane)
  }
  for (const h of [parapet+.04, top]) metal.beam(line(-width,-.24,h),line(width,-.24,h),.07,rail)

  // The dividing walls run back until the bowl wall starts to narrow the
  // terrace, which closes it from there on.
  const profile: [number, number][] = [[front, parapet]]
  for (let i=0; i<rowCounts[0]; i++) {
    const {depth, height} = tierProfile(0,i)
    const [[, half]] = spans(stand, depth + step)
    profile.push([depth + step/2, height + parapet])
    if (half < width - 1e-6) break
  }
  for (const sign of [-1,1]) {
    const o = width*sign
    for (let i=1; i<profile.length; i++) {
      const [d0,h0] = profile[i-1], [d1,h1] = profile[i]
      for (const s of [-.15,.15]) terraces.quad(line(o+s,d0,0),line(o+s,d1,0),line(o+s,d1,h1),line(o+s,d0,h0),cement,.5,.8)
      terraces.quad(line(o-.15,d0,h0),line(o-.15,d1,h1),line(o+.15,d1,h1),line(o+.15,d0,h0),cement,.95,.95)
      glass.quad(line(o,d0,h0),line(o,d1,h1),line(o,d1,h1+1),line(o,d0,h0+1),pane)
      metal.beam(line(o,d0,h0+1),line(o,d1,h1+1),.06,rail)
      if (i % 2 === 1) metal.beam(line(o,d0,h0),line(o,d0,h0+1.03),.07,rail)
    }
    const [d,h] = profile[profile.length-1]
    metal.beam(line(o,d,h),line(o,d,h+1.03),.07,rail)
    terraces.quad(line(o-.15,front,0),line(o+.15,front,0),line(o+.15,front,parapet),line(o-.15,front,parapet),cement,.7,.7)
  }
}

// A stairway from the Baja landing up through the Media front wall to the
// fourth Media row, after the photos: white steps between solid side walls
// that stand a metre above the flight, each with a handrail.
function mediaStair(terraces: Surfaces, metal: Frames, at: number) {
  const width = .8 / speed(at, 13.25)
  const p = (t: number, d: number, h: number) => oval(at + t*width, d, h)
  const d0 = 11.95, h0 = 12.62
  const {depth: d1, height: h1} = tierProfile(2, stairTop)
  const count = Math.round((h1 - h0) / .2)
  const rise = (h1 - h0) / count, run = (d1 - d0) / count
  for (let k=0; k<count; k++) {
    const d = d0 + k*run, h = h0 + k*rise
    terraces.quad(p(-1,d,h),p(1,d,h),p(1,d,h+rise),p(-1,d,h+rise),white,.6,.75)
    terraces.quad(p(-1,d,h+rise),p(1,d,h+rise),p(1,d+run,h+rise),p(-1,d+run,h+rise),white,1,.95)
  }
  const line = (d: number) => h0 + (d - d0) * (h1 - h0) / (d1 - d0)
  for (const side of [-1,1]) {
    const t = side * 1.06, o = side * .96
    // Walls: from the landing to a metre above the flight, then capped.
    for (const u of [o, t]) terraces.quad(p(u,d0,h0-.02),p(u,d1,h0-.02),p(u,d1,h1+1),p(u,d0,h0+1),cement,.55,.8)
    terraces.quad(p(o,d0,h0+1),p(o,d1,h1+1),p(t,d1,h1+1),p(t,d0,h0+1),cement,.95,.95)
    terraces.quad(p(o,d0,h0-.02),p(t,d0,h0-.02),p(t,d0,h0+1),p(o,d0,h0+1),cement,.7,.7)
    metal.beam(p(side*.9,d0+.2,line(d0+.2)+.9),p(side*.9,d1-.1,line(d1-.1)+.9),.045,rail)
  }
}

// A local frame on the facade: d is depth out from the bowl ellipse along
// the radial line at angle c, s runs along the facade, h is height.
function facadeFrame(c: number) {
  const across = [Math.cos(c), Math.sin(c)]
  return (d: number, s: number, h: number): Point => {
    const [x,,z] = oval(c, d, h)
    return [x + across[0]*s, h, z + across[1]*s]
  }
}

// The glazed footbridge seen beside Banda: a glass box on white trusses at
// the Media concourse, running out from the Centenario facade to a concrete
// stair core. Position and length are approximate.
function footbridge(frame: Frames, terraces: Surfaces, glass: Surfaces) {
  const face = crown-7, c = PI/2 + .22
  const p = facadeFrame(c)
  const h = 12.6, start = face + 2.2, end = face + 40, half = 1.9, tall = 3.2
  terraces.quad(p(start,-half,h),p(start,half,h),p(end,half,h),p(end,-half,h),cement,.95,.9)
  terraces.quad(p(start,-half,h-.5),p(end,-half,h-.5),p(end,half,h-.5),p(start,half,h-.5),0x9a9c9c,.4,.4)
  terraces.quad(p(start,-half,h+tall),p(end,-half,h+tall),p(end,half,h+tall),p(start,half,h+tall),0xd9dadb,.8,.8)
  const bays = Math.round((end - start) / 3.2)
  for (const s of [-half, half]) {
    glass.quad(p(start,s,h),p(end,s,h),p(end,s,h+tall),p(start,s,h+tall),0x5d7384)
    frame.beam(p(start,s,h),p(end,s,h),.22,white)
    frame.beam(p(start,s,h+tall),p(end,s,h+tall),.22,white)
    for (let k=0; k<=bays; k++) {
      const d = start + (end-start)*k/bays
      frame.beam(p(d,s,h),p(d,s,h+tall),.16,white)
      if (k < bays) {
        const e = start + (end-start)*(k+1)/bays
        frame.beam(k%2 ? p(d,s,h) : p(d,s,h+tall), k%2 ? p(e,s,h+tall) : p(e,s,h),.12,white)
      }
    }
  }
  for (const d of [start + (end-start)*.45]) frame.beam(p(d,0,0),p(d,0,h-.5),1.3,cement)
  const [x,,z] = p(end+3.5,0,0)
  frame.block([x,(h+tall+1)/2,z],[7.5,h+tall+1,7.5],0x8e9192,-c)
}

// The Mâs Monumental entrance, after the photos: the club name over glass
// doors on the base, sheltered by a white tensile membrane on masts. Placed
// by the Sívori corner; the position is approximate.
function entrance(parent: THREE.Group, frame: Frames, crest: HTMLImageElement) {
  const face = crown-7, c = 3*PI/2 + .32
  const p = facadeFrame(c)
  const span = 34, reach = 15
  const membrane = new Surfaces()
  const peaks = 4
  const lift = (u: number, v: number) => 3.3 + 2.4*Math.sin(PI*v)*(.55 + .45*Math.cos(2*PI*peaks*u))
  const nu = 64, nv = 10
  for (let i=0; i<nu; i++) for (let j=0; j<nv; j++) {
    const u0 = i/nu, u1 = (i+1)/nu, v0 = j/nv, v1 = (j+1)/nv
    const at = (u: number, v: number) => p(face + 2.3 + reach*v, (u - .5)*span, lift(u, v))
    membrane.quad(at(u0,v0),at(u1,v0),at(u1,v1),at(u0,v1),0xffffff,.95,.85)
  }
  membrane.mount(parent,'Lona de la entrada Mâs Monumental',
    new THREE.MeshLambertMaterial({vertexColors:true, side:THREE.DoubleSide, emissive:0x2a2a2a})).castShadow = true
  // A mast under each inner peak; the edge peaks rest on the corner posts.
  for (let k=1; k<peaks; k++) {
    const u = k/peaks
    const at = p(face + 2.3 + reach*.5, (u - .5)*span, 0)
    frame.beam(at,[at[0],lift(u,.5)+.8,at[2]],.28,0xe7e8e8)
  }
  for (const u of [0, 1]) for (const v of [.25, .75, 1]) {
    const at = p(face + 2.3 + reach*v, (u - .5)*span, 0)
    frame.beam(at,[at[0],lift(u,v),at[2]],.18,0xe7e8e8)
  }
  // Sign on the parapet above the doors.
  const sign = new Surfaces()
  const map = texture(2048, 160, g => {
    g.fillStyle = '#f4f3ef'
    g.fillRect(0,0,2048,160)
    g.drawImage(crest,1024-930,18,118,124)
    g.fillStyle = '#7c7f84'
    g.font = '700 112px "Barlow Condensed", sans-serif'
    g.textBaseline = 'middle'
    g.fillText('MÂS MONUMENTAL',1024-780,86)
  })
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping
  sign.quad(p(face+2.26,-span/2,4.9),p(face+2.26,span/2,4.9),p(face+2.26,span/2,6.25),p(face+2.26,-span/2,6.25),0xffffff,1,1,[0,0,1,1])
  sign.mount(parent,'Cartel de la entrada Mâs Monumental',new THREE.MeshLambertMaterial({map, side:THREE.DoubleSide}))
}

// Banda's curtain wall on the Centenario facade, after the photos: two
// storeys of blue-grey glass in front of the recessed wall, ruled by white
// transoms, with the restaurant's name in white on the glass.
function bandaFacade(parent: THREE.Group, terraces: Surfaces, frame: Frames) {
  const face = crown-7, d = face+.9
  const banda = lounges.find(l => l.kind === 'banda')!
  const a0 = banda.mid - banda.w, a1 = banda.mid + banda.w
  const pieces = 40
  const at = (k: number) => a0 + (a1-a0)*k/pieces
  for (const [low, high] of [[5.2, 12.25], [12.6, 18.72]]) {
    for (let k=0; k<pieces; k++) {
      terraces.quad(oval(at(k),d,low),oval(at(k+1),d,low),oval(at(k+1),d,high),oval(at(k),d,high),0x4b6273,.55,1)
      if (k % 2 === 0) frame.beam(oval(at(k),d+.08,low),oval(at(k),d+.08,high),.09,white)
    }
    for (let h=low+1.2; h<high; h+=1.2) {
      for (let k=0; k<pieces; k++) frame.beam(oval(at(k),d+.08,h),oval(at(k+1),d+.08,h),.07,white)
    }
  }
  const sign = new Surfaces()
  const map = texture(1024, 256, g => {
    g.clearRect(0,0,1024,256)
    g.fillStyle = '#ffffff'
    g.font = '600 230px "Barlow Condensed", sans-serif'
    g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText('banda', 512, 128)
  })
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping
  const s0 = banda.mid + .06, s1 = banda.mid - .06, n = 12
  for (let k=0; k<n; k++) {
    const p = s0 + (s1-s0)*k/n, q = s0 + (s1-s0)*(k+1)/n
    sign.quad(oval(p,d+.25,7.6),oval(q,d+.25,7.6),oval(q,d+.25,10.6),oval(p,d+.25,10.6),0xffffff,1,1,[k/n,0,(k+1)/n,1])
  }
  sign.mount(parent,'Cartel de Banda en la fachada',new THREE.MeshLambertMaterial({map, alphaTest:.5, side:THREE.DoubleSide}))
}

function portals(terraces: Surfaces, metal: Frames, at: number) {
  const floor = tierProfile(3,8)
  const top = tierProfile(3,17)
  const p = (t:number,d:number,h:number) => oval(at + t/105, d, h)
  const a = floor.depth, b = top.depth
  const low = floor.height-.47, high = top.height
  // The descent must start behind the bearing. Otherwise its first few
  // steps and the black tunnel floor poke through the exposed soffit.
  const landing = underSanMartin(at) ? MEDIA_BACK + .15 : a
  if (landing > a)
    terraces.quad(p(-1.6,a,low),p(1.6,a,low),p(1.6,landing,low),p(-1.6,landing,low),0x414449,.65,.35)
  terraces.quad(p(-1.6,landing,low),p(1.6,landing,low),p(1.6,b,low-2.4),p(-1.6,b,low-2.4),0x202327,.4,.08)
  terraces.quad(p(-1.64,b,low-2.5),p(1.64,b,low-2.5),p(1.64,b,high),p(-1.64,b,high),0x1c1d1e,.1,.65)
  for (const sign of [-1,1]) {
    const s = 1.52*sign, u = 1.85*sign
    const top = low+.75+(high-low-.03)*(landing-a)/(b-a)
    if (landing > a)
      terraces.quad(p(s,a,low-.1),p(s,landing,low-.1),p(s,landing,top),p(s,a,low+.75),cement,.09,.6)
    terraces.quad(p(s,landing,low-.1),p(s,b,low-2.5),p(s,b,high+.72),p(s,landing,top),cement,.09,.6)
    terraces.quad(p(s,a,low+.75),p(s,b,high+.72),p(u,b,high+.72),p(u,a,low+.75),white)
    terraces.quad(p(u,a,low-.4),p(u,b,high-1.1),p(u,b,high+.72),p(u,a,low+.75),white,.7,1)
    terraces.quad(p(s,a,low),p(u,a,low),p(u,a,low+.75),p(s,a,low+.75),white)
    metal.beam(p(s,a,low+.97),p(s,b,high+.93),.052,rail)
    for (let k=0; k<5; k++) metal.beam(p(s,a+(b-a)*k/4,low+(high-low)*k/4+.7),p(s,a+(b-a)*k/4,low+(high-low)*k/4+1),.04,rail)
  }
  metal.beam(p(-1.86,b,high+.93),p(1.86,b,high+.93),.05,rail)
  terraces.quad(p(-1.84,b,high-.25),p(1.84,b,high-.25),p(1.84,b,high+.72),p(-1.84,b,high+.72),white)
  for (let i=0; i<8; i++) {
    const y = low - .22*i, z = landing+.37*i
    terraces.quad(p(-1.5,z,y),p(1.5,z,y),p(1.5,z+.37,y),p(-1.5,z+.37,y),0x747677,.33,.16)
  }
}

function addCurvedRows(terraces: Surfaces, metal: Frames, tier: number, stand: number) {
  const edges = boundaries(tier,stand)
  const standing = tier === 1 && stand % 2 === 1
  const sanMartin = stand === 0 && tier === 1
  if (tier === 3) for (const angle of edges.slice(0,-1)) portals(terraces,metal,angle)
  for (let i=0; i<rowCounts[tier]; i++) {
    const {height,depth} = tierProfile(tier,i,stand)
    const previous = tierProfile(tier,i-1,stand).height
    const next = tierProfile(tier,i+1).depth
    const side = tier === 2 ? .51 : 1
    // The back of the Media sits under the Alta and sees little sky.
    const {tread: up, riser: front} = tier === 2 ? mediaShade(i) : {tread: 1, riser: 1}
    const cut = tier === 3 && i >= 8 && i < 17 ? 1.58/105 : 0
    const base = standing ? (i>=5 && i<=7 ? 0xd8142a : white) : tier === 2 ? 0x74787d : sanMartin ? 0xa6a7a6 : 0xc2c1bd
    for (let j = 1; j < edges.length; j++) {
      const start = edges[j-1]
      const end = edges[j]
      // Cut the concrete and the stair from the same arcs as the seats.
      // Reuse the back edge as the next riser's bottom, including at the
      // changing radius in the corner. Keep the subdivision count fixed.
      const gap = standing ? 0 : walkway(tier,i)
      const edge = (at: number, d: number, sign: number) => sanMartin
        ? alongRow(at, d, sign * gap) : at + sign * gap / (ellipseX + depth - 8)
      const count = Math.ceil((end-start) * (sanMartin ? 100 : 35))
      const a = edge(start,depth,1), b = edge(end,depth,-1)
      const u = edge(start,next,1), v = edge(end,next,-1)
      for (let k=0; k<count; k++) {
        const s = a + k*(b-a)/count, t = a + (k+1)*(b-a)/count
        const p = u + k*(v-u)/count, q = u + (k+1)*(v-u)/count
        terraces.quad(oval(s,depth,height),oval(t,depth,height),oval(q,next,height),oval(p,next,height),base,
          side*up,side*up*(standing ? .84 : sanMartin ? .34 : .52))
        terraces.quad(oval(s,depth,previous),oval(t,depth,previous),oval(t,depth,height),oval(s,depth,height),base,side*front*.5,side*front)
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
      // The first Media rows leave their inner aisles to the stairways.
      const stairs = tier === 2 && i < stairTop
      for (const [s,t,backS,backT,inner] of [[start+cut,a,start+cut,u,j>1],[b,end-cut,v,end-cut,j<edges.length-1]] as const) {
        if (stairs && inner) continue
        const half = (previous + height)*.5, d = (depth + next)*.5
        const midS = (s+backS)/2, midT = (t+backT)/2
        terraces.quad(oval(s,depth,previous),oval(t,depth,previous),oval(t,depth,half),oval(s,depth,half),white,side*front*.7,side*front)
        terraces.quad(oval(s,depth,half),oval(t,depth,half),oval(midT,d,half),oval(midS,d,half),white,side*up,side*up*.9)
        terraces.quad(oval(midS,d,half),oval(midT,d,half),oval(midT,d,height),oval(midS,d,height),white,side*front*.68,side*front)
        terraces.quad(oval(midS,d,height),oval(midT,d,height),oval(backT,next,height),oval(backS,next,height),white,side*up,side*up*.9)
        // The row's end face above the half step. Without it a grazing ray
        // from across the pitch slips under the treads and out of the bowl.
        const row = t === a ? t : s
        const mid = t === a ? midT : midS
        terraces.quad(oval(row,depth,half),oval(mid,d,half),oval(mid,d,height),oval(row,depth,height),white,side*front*.6,side*front*.8)
      }
    }
  }
}

// The parts of [a, b] left out by the sorted, disjoint pieces.
function between(a: number, b: number, pieces: Span[]): Span[] {
  const gaps: Span[] = []
  let at = a
  for (const [p, q] of pieces) {
    if (p > at) gaps.push([at, p])
    at = Math.max(at, q)
  }
  if (b > at) gaps.push([at, b])
  return gaps
}

export { SOFFIT_FRONT, SOFFIT_BACK, soffit, MEDIA_BACK, skyLight, mediaShade } from './bowl'

const DADO = 20.2, DOOR_TOP = 21.5, DOOR_HALF = .8

function addRings(terraces: Surfaces, metal: Frames, frame: Frames, glow: Surfaces, lights: Frames) {
  const segments = 248
  const wallTop = soffit(MEDIA_BACK)
  // Ambient light under the Alta, from the stand's cross-section.
  const toPitch: [number, number] = [-1, 0]
  const inWall = (h: number) => skyLight(MEDIA_BACK, h, toPitch)
  const slope = Math.atan((SOFFIT_BACK - SOFFIT_FRONT) / (crown - upperStart))
  const onSoffit = (d: number) => skyLight(d, soffit(d) - .01, [-Math.sin(slope), -Math.cos(slope)])
  const underside = [upperStart, 18, 20.5, 22.5, MEDIA_BACK]
  const floor0 = skyLight(23.3, 19.08, [0, 1]), floor1 = skyLight(MEDIA_BACK - .01, 19.08, [0, 1])
  const tint = (hex: number, f: number) => new THREE.Color(hex).multiplyScalar(f).getHex()
  const column = tint(cement, skyLight(23.8, 22, toPitch)), strut = tint(0x84878a, skyLight(23.2, 22, toPitch))
  const rooms = lounges.flatMap(({mid, w}): Span[] => {
    const a = ((mid - w) % tau + tau) % tau, b = a + 2*w
    return b > tau ? [[a, tau], [0, b - tau]] : [[a, b]]
  })
  const holes = mediaStairs()
  for (let i=0; i<segments; i++) {
    const a = tau*i/segments, b = tau*(i+1)/segments
    const ring = (d:number, h:number, d2:number, h2:number, c:number, s=1,t=s) =>
      terraces.quad(oval(a,d,h),oval(b,d,h),oval(b,d2,h2),oval(a,d2,h2),c,s,t)
    // In the four corners the wall under the Baja tier carries a recessed black
    // band: it starts where the end terrace stops and runs a short way along
    // the side, behind the last side rows. The recess is real depth, not a
    // decal, so it holds up at distance without z-fighting.
    const [x, , z] = oval((a+b)/2, 0, 0)
    if (Math.abs(z) > 37.5 && Math.abs(x) > 44) {
      ring(0,-.12,0,4.9,cement,.38,.68)
      ring(0,4.9,.4,4.9,0x2a2c2f,.3,.2)
      ring(.4,4.9,.4,6.45,0x141516,.12,.2)
      ring(.4,6.45,0,6.45,0x1c1d1f,.1,.1)
      ring(0,6.45,0,7.31,cement,.74,.8)
    } else ring(0,-.12,0,7.31,cement,.38,.8)
    const sanMartin = onSanMartin((a+b)/2)
    if (sanMartin) {
      // A low, capped parapet follows the turn between the two rakes.
      ring(0,7.31,-.14,7.31,cement,.5)
      ring(-.14,7.31,-.14,8.15,cement,.65,1)
      ring(-.14,8.15,.03,8.15,white)
      ring(.03,8.15,.03,7.65,cement,.95,.65)
    }
    ring(11.82,12.62,sanMartin ? galleryEdge : 13.3,12.62,cement,.78,.52)
    // The Media front wall opens where a stairway climbs through it.
    const spans = outside(a,b,holes)
    for (const [s,t] of spans) {
      if (sanMartin) {
        const left = s > a || !onSanMartin(a-.001)
        const right = t < b || !onSanMartin(b+.001)
        bajaGallery(terraces,frame,s,t,i,left,right)
        // The handrail ends on each cheek. Carrying it through the
        // opening put a bar across the stairs at head height.
        metal.beam(oval(s,13.24,15.46),oval(t,13.24,15.46),.046,rail)
        metal.beam(oval(s,13.24,15.04),oval(s,13.24,15.48),.052,rail)
        if (right) metal.beam(oval(t,13.24,15.04),oval(t,13.24,15.48),.052,rail)
      } else terraces.quad(oval(s,13.25,12.61),oval(t,13.25,12.61),oval(t,13.25,14.33),oval(s,13.25,14.33),0x50535b)
    }
    // The lounges replace the shallow ledge and dark back wall with rooms.
    // Segments are cut at the lounge ends, which fall between ring vertices:
    // deciding by the midpoint left a sliver of sky beside each room.
    const band = (s:number, t:number, d:number, h:number, d2:number, h2:number, c:number, f:number, k:number) =>
      terraces.quad(oval(s,d,h),oval(t,d,h),oval(t,d2,h2),oval(s,d2,h2),c,f,k)
    // Behind the last Media row: the concourse's painted back wall, a grey
    // dado at the bottom and lit doorways to the circulation behind, under
    // a row of fittings on the Alta soffit. Bay spacing and door size are
    // an approximation. Every shade here is the ambient light that point
    // receives under the overhang (skyLight), not a picked tone.
    const open = outside(a,b,rooms)
    const wall = (s:number, t:number, h:number) => {
      if (h < DADO) band(s,t,MEDIA_BACK,h,MEDIA_BACK,DADO,0x8e9092,inWall(h),inWall(DADO))
      const levels = [Math.max(h,DADO), 22.5, 24.8, wallTop]
      for (let k=1; k<levels.length; k++)
        band(s,t,MEDIA_BACK,levels[k-1],MEDIA_BACK,levels[k],cement,inWall(levels[k-1]),inWall(levels[k]))
    }
    const c = (a+b)/2, w = DOOR_HALF/speed(c,MEDIA_BACK)
    const door = i%6 === 3 && open.length === 1 && open[0][0] === a && open[0][1] === b
    for (const [s,t] of open) {
      band(s,t,23.05,19.07,MEDIA_BACK,19.07,cement,floor0,floor1)
      if (!door) { wall(s,t,19.07); continue }
      wall(s,c-w,19.07)
      wall(c+w,t,19.07)
      wall(c-w,c+w,DOOR_TOP)
      // A recess 1.3 m into the wall gets about half the light of its mouth.
      const deep = MEDIA_BACK + 1.3, mouth = inWall(20.3)
      band(c-w,c+w,MEDIA_BACK,19.07,deep,19.07,cement,floor1,floor1*.5)
      band(c-w,c+w,MEDIA_BACK,DOOR_TOP,deep,DOOR_TOP,cement,mouth*.6,mouth*.3)
      for (const e of [c-w,c+w]) terraces.quad(oval(e,MEDIA_BACK,19.07),oval(e,deep,19.07),oval(e,deep,DOOR_TOP),oval(e,MEDIA_BACK,DOOR_TOP),cement,mouth*.8,mouth*.4)
      glow.quad(oval(c-w,deep,19.07),oval(c+w,deep,19.07),oval(c+w,deep,DOOR_TOP),oval(c-w,deep,DOOR_TOP),0xd8cdb8,.85,1)
    }
    for (const [s,t] of between(a,b,open)) band(s,t,MEDIA_BACK,CEILING,MEDIA_BACK,wallTop,cement,inWall(CEILING),inWall(wallTop))
    // Strip lights under the soffit, between the columns.
    if (i%2 === 1) {
      const d = 22.3, at = oval(c,d,soffit(d)-.15)
      lights.block(at,[1.3,.08,.22],0xfff3df,along(c,d))
    }
    ring(upperStart,SOFFIT_FRONT,upperStart,23.01,white,.6,1)
    // The soffit seen from the bowl darkens from its lip towards the wall;
    // past the wall it is out of sight.
    for (let k=1; k<underside.length; k++) {
      const p = underside[k-1], q = underside[k]
      ring(p,soffit(p),q,soffit(q),0x878782,onSoffit(p),onSoffit(q))
    }
    ring(MEDIA_BACK,wallTop,crown,SOFFIT_BACK,0x878782,onSoffit(MEDIA_BACK),onSoffit(MEDIA_BACK))
    ring(crown,SOFFIT_BACK,crown,topHeight,cement,.72,.98)
    ring(crown,topHeight-.48,crown+1.73,topHeight-.48,cement)
    ring(crown+1.73,topHeight-.48,crown+1.73,topHeight+1.23,0xa8aba9,.64,1)
    ring(crown+1.73,topHeight+1.23,crown+2.03,topHeight+1.23,white)
    ring(crown+2.03,topHeight+1.23,crown+2.03,topHeight-1.02,cement)
    ring(crown+2.03,topHeight-1.02,crown-7,topHeight-6,0x898b8a)
    for (const [depth,h] of [[-.07,7.65],[13.2,14.7],[upperStart-.08,23.25],[crown+1.85,topHeight+1.23]]) {
      if (sanMartin && depth === 13.2) continue
      const parapet = sanMartin && depth < 0
      for (const dy of parapet ? [.76] : [.35,.76]) metal.beam(oval(a,depth,h+dy),oval(b,depth,h+dy),.046,rail)
      metal.beam(oval(a,depth,h+(parapet ? .48 : -.47)),oval(a,depth,h+.79),.052,rail)
    }
    if (i%2 === 0 && underSanMartin(a)) {
      sanMartinBay(terraces,frame,a,a+2*tau/segments,inLounge(a) ? CEILING : FLOOR)
      frame.beam(oval(a,MEDIA_BACK,wallTop-.15),oval(a,crown,36.77),.38,0x939598)
    } else if (i%2 === 0) {
      // Columns carry the soffit, so they stop at its underside.
      frame.beam(oval(a,24.1,inLounge(a) ? CEILING : 18.85),oval(a,24.1,soffit(24.1)),.58,column)
      frame.beam(oval(a,upperStart,21.76),oval(a,crown,36.77),.38,0x939598)
    }
    if (i%4===0 && !underSanMartin(a)) frame.beam(oval(a,23.4,19),oval(a,23.4,soffit(23.4)),.38,strut)
  }
  cornerMonitor(frame,metal,44*tau/segments)
}

// Glazed hospitality spaces between the Media and Alta tiers, behind the last
// Media row: club boxes over San Martín, the Banda restaurant at Centenario
// Media and the 1901 bodegón over Belgrano. Layouts are an approximation.
export const GLASS = 23.4      // glazing line (depth from the bowl ellipse)
export const BACK = 31         // rear wall
export const FLOOR = 19.07
export const CEILING = 22.54
export type Lounge = { name: string, mid: number, w: number, kind: 'boxes' | 'restaurant' | 'banda' }
export const lounges: Lounge[] = [
  { name: 'Palcos San Martín', mid: 0, w: .173, kind: 'boxes' },
  { name: 'Banda · Centenario Media', mid: PI/2, w: .2, kind: 'banda' },
  { name: 'Bodegón 1901 · Belgrano', mid: PI, w: .248, kind: 'restaurant' },
]
export function inLounge(angle: number) {
  return lounges.some(l => Math.abs(Math.atan2(Math.sin(angle - l.mid), Math.cos(angle - l.mid))) < l.w)
}

// Every chair, stool and sofa seat in the lounges, for picking: where the
// eye of someone sitting there is, and how to name the place.
export type LoungeSeat = { lounge: string, label: string, eye: THREE.Vector3, at: THREE.Vector3 }
export const loungeSeats: LoungeSeat[] = []
function seatAt(lounge: string, label: string, angle: number, depth: number, seatHeight: number) {
  const at = new THREE.Vector3(...oval(angle, depth, seatHeight))
  const eye = new THREE.Vector3(...oval(angle, depth, seatHeight + .78))
  loungeSeats.push({ lounge, label, eye, at })
}

// Yaw that turns a block's local x axis along the ellipse at this angle.
function along(angle: number, depth: number) {
  const dx = -(ellipseX + depth) * Math.cos(angle), dz = -(ellipseZ + depth) * Math.sin(angle)
  return Math.atan2(-dz, dx)
}

// Banda, after photos of the room: a lower tier at the glass with round
// marble tables and oxblood leather chairs, a 40 cm step with a white nosing
// and a black rail, and on the upper tier grey-green velvet banquettes, the
// bar with a red-lit front and a bottle shelf, planters, an exposed black
// ceiling with ducts and white dome pendants.
function bandaRoom(lounge: Lounge, at: (i: number) => number, pieces: number, room: Surfaces, lamps: Surfaces,
  furniture: Frames, block: (angle: number, depth: number, h: number, size: Point, color: number) => void, frames: Frames) {
  const {mid, w, name} = lounge
  const STEP = GLASS + 3.3, RISE = .4, upper = FLOOR + RISE
  const marble = 0xe4e0d8, leather = 0x3f1818, velvet = 0x66705f, black = 0x1a1b1d, oak = 0x8a6a48
  const turn = (t: number, d: number) => along(t, d)
  // Upper tier, its riser and nosing.
  for (let j = 0; j < pieces; j++) {
    const a = at(j), b = at(j + 1)
    room.quad(oval(a, STEP, upper), oval(b, STEP, upper), oval(b, BACK, upper), oval(a, BACK, upper), 0x8e8a82, 1, .9)
    room.quad(oval(a, STEP, FLOOR), oval(b, STEP, FLOOR), oval(b, STEP, upper), oval(a, STEP, upper), 0x8f8b84)
    room.quad(oval(a, STEP - .02, upper - .05), oval(b, STEP - .02, upper - .05), oval(b, STEP - .02, upper + .005), oval(a, STEP - .02, upper + .005), 0xf2f0ea)
  }
  // Black rail along the step, open at three stairs.
  const stairs = [-.55, 0, .55].map(k => mid + k * w)
  const open = (t: number) => stairs.some(s => Math.abs(t - s) * speed(t, STEP) < .9)
  const railSteps = Math.round(w * 2 * speed(mid, STEP) / .5)
  for (let k = 0; k < railSteps; k++) {
    const t0 = mid - w + 2 * w * k / railSteps, t1 = mid - w + 2 * w * (k + 1) / railSteps
    if (open(t0) || open(t1)) continue
    frames.beam(oval(t0, STEP + .12, upper + .95), oval(t1, STEP + .12, upper + .95), .04, black)
    frames.beam(oval(t0, STEP + .12, upper + .45), oval(t1, STEP + .12, upper + .45), .02, black)
    if (k % 3 === 0) frames.beam(oval(t0, STEP + .12, upper), oval(t0, STEP + .12, upper + .95), .035, black)
  }
  // Round marble table: two crossed square tops read as an octagon.
  const table = (t: number, d: number, base: number) => {
    const yaw = turn(t, d)
    for (const r of [0, PI / 4]) furniture.block(oval(t, d, base + .75), [.82, .035, .82], marble, yaw + r)
    block(t, d, base + .37, [.07, .74, .07], black)
    for (const r of [0, PI / 4]) furniture.block(oval(t, d, base + .02), [.45, .04, .45], black, yaw + r)
  }
  // Tub chair facing the table centre.
  let chairs = 0
  const chair = (t: number, d: number, base: number, face: number, label: string) => {
    const yaw = turn(t, d) + face
    const back = [Math.sin(yaw) * .2, Math.cos(yaw) * .2]
    const p = oval(t, d, base)
    furniture.block([p[0], base + .45, p[2]], [.5, .12, .5], leather, yaw)
    furniture.block([p[0] - back[0], base + .72, p[2] - back[1]], [.54, .46, .1], leather, yaw)
    for (const s of [-1, 1]) furniture.block([p[0] + Math.cos(yaw) * .25 * s, base + .62, p[2] - Math.sin(yaw) * .25 * s], [.08, .28, .42], leather, yaw)
    for (const [lx, lz] of [[-.18, -.18], [.18, -.18], [-.18, .18], [.18, .18]])
      furniture.block([p[0] + lx, base + .2, p[2] + lz], [.04, .4, .04], oak, yaw)
    seatAt(name, label + ' · Silla ' + (++chairs), t, d, base + .45)
  }
  // Lower tier: a row of tables for four at the glass.
  const front = Math.floor(2 * w * speed(mid, GLASS) / 3.4)
  let tables = 0
  for (let k = 0; k < front; k++) {
    const t = mid - w + 2 * w * (k + .5) / front, d = GLASS + 1.55
    if (Math.abs(t - mid) * speed(t, d) < 1.6) continue // aisle to the central stair
    const label = 'Salón · Mesa ' + (++tables)
    chairs = 0
    table(t, d, FLOOR)
    const step = 1 / speed(t, d)
    for (const [dx, dz, face] of [[-.72, 0, PI / 2], [.72, 0, -PI / 2], [0, -.74, 0], [0, .74, PI]] as const)
      chair(t + dx * step, d + dz, FLOOR, face, label)
  }
  // Upper tier: curved velvet banquettes, each with two tables and chairs.
  const booths = Math.floor(2 * w * speed(mid, STEP + 2) / 5.2)
  for (let k = 0; k < booths; k++) {
    const t = mid - w + 2 * w * (k + .5) / booths, d = STEP + 2.2
    if (Math.abs(t - mid) * speed(t, d) < 3.4) continue // the bar
    const len = 4.2 / speed(t, d)
    for (let s = 0; s < 6; s++) {
      const u = t - len / 2 + len * (s + .5) / 6, curl = Math.abs(s - 2.5) / 2.5
      block(u, d + .55 - curl * .25, upper + .22, [.72, .44, .62], velvet)
      block(u, d + .95 - curl * .25, upper + .66, [.72, .62, .16], velvet)
    }
    const label = 'Terraza alta · Sillón ' + (k + 1)
    chairs = 0
    for (const off of [-1, 1]) {
      const u = t + off * len * .26
      table(u, d - .25, upper)
      seatAt(name, label + ' · Lugar ' + (off < 0 ? 1 : 2), u, d + .55, upper + .45)
      chair(u, d - 1.05, upper, PI, label)
    }
  }
  // Bar: black top, red-lit front, stools, and a shelf of bottles behind.
  const barLen = 6.2 / speed(mid, BACK - 2.2)
  for (let k = 0; k < 8; k++) {
    const t = mid - barLen / 2 + barLen * (k + .5) / 8, seg = barLen / 8 * speed(t, BACK - 2.2) * 1.02
    block(t, BACK - 2.2, upper + .55, [seg, 1.1, .62], 0x2a1f1a)
    block(t, BACK - 2.2, upper + 1.12, [seg, .05, .75], black)
    const a = t - barLen / 16, b = t + barLen / 16
    lamps.quad(oval(a, BACK - 2.52, upper + .1), oval(b, BACK - 2.52, upper + .1), oval(b, BACK - 2.52, upper + 1.05), oval(a, BACK - 2.52, upper + 1.05), 0xd2333a)
    // Stools.
    block(t, BACK - 3.05, upper + .38, [.05, .76, .05], black)
    block(t, BACK - 3.05, upper + .78, [.38, .06, .38], black)
    seatAt(name, 'Barra · Banqueta ' + (k + 1), t, BACK - 3.05, upper + .78)
    // Back bar: two black shelves with bottles.
    for (const h of [1.35, 1.95]) {
      block(t, BACK - .3, upper + h, [seg, .04, .32], black)
      for (let n = 0; n < 5; n++) {
        const u = t - barLen / 16 + barLen / 8 * (n + .5) / 5
        block(u, BACK - .3, upper + h + .16, [.08, .28, .08], [0x3d6b3a, 0xa8742c, 0x6b2a20, 0xd9d2c2, 0x2b4a63][(k * 5 + n) % 5])
      }
    }
  }
  // Planters with leafy plants by the stairs.
  for (const s of stairs) for (const side of [-1, 1]) {
    const t = s + side * 1.25 / speed(s, STEP)
    block(t, STEP + .45, upper + .3, [.55, .6, .55], black)
    for (let n = 0; n < 4; n++) block(t + (n - 1.5) * .12 / speed(t, STEP), STEP + .45 + (n % 2) * .15, upper + .8 + n * .1, [.5, .45, .5], 0x3f6b35)
  }
  // Exposed ceiling: two runs of black ducts and white dome pendants.
  const ducts = 24
  for (let k = 0; k < ducts; k++) {
    const a = mid - w + 2 * w * k / ducts, b = mid - w + 2 * w * (k + 1) / ducts
    // Kept tight to the slab, above the window head, so they never cut the view.
    for (const d of [GLASS + 2.6, BACK - 1.6]) frames.beam(oval(a, d, CEILING - .2), oval(b, d, CEILING - .2), .3, 0x111214)
  }
  for (let k = 0; k < Math.floor(2 * w * speed(mid, GLASS + 3) / 2.2); k++) {
    const t = mid - w + (k + .5) * 2.2 / speed(mid, GLASS + 3)
    for (const d of [GLASS + 1.55, STEP + 2.2]) {
      // Hung high at the glass so they sit above the window head.
      const drop = d < STEP ? .35 : .8
      block(t, d, CEILING - drop / 2, [.012, drop, .012], black)
      block(t, d, CEILING - drop - .09, [.34, .18, .34], 0xf4f2ec)
      const s = .12 / speed(t, d)
      lamps.quad(oval(t - s, d - .12, CEILING - drop - .19), oval(t + s, d - .12, CEILING - drop - .19), oval(t + s, d + .12, CEILING - drop - .19), oval(t - s, d + .12, CEILING - drop - .19), 0xffe2b8)
    }
  }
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
    const boxes = kind === 'boxes', banda = kind === 'banda'
    // Banda: pale stone floor, an exposed black ceiling and light timber
    // panelling, as in the photos of the room.
    const floor = boxes ? 0x3b3f46 : banda ? 0x96928a : 0x7a5a3e
    const wall = boxes ? 0xd8d2c6 : banda ? 0xc4a47c : 0x9c7b5a
    const ceiling = banda ? 0x1c1d1f : 0xeceae4
    for (let j=0; j<pieces; j++) {
      const a=at(j), b=at(j+1)
      glass.quad(oval(a,GLASS,19.5),oval(b,GLASS,19.5),oval(b,GLASS,22.1),oval(a,GLASS,22.1),j%3===0 ? 0x5d7384 : 0x4f6576)
      terraces.quad(oval(a,23.31,19.07),oval(b,23.31,19.07),oval(b,23.31,19.5),oval(a,23.31,19.5),cement)
      terraces.quad(oval(a,22.7,22.1),oval(b,22.7,22.1),oval(b,22.7,22.54),oval(a,22.7,22.54),white)
      terraces.quad(oval(a,22.7,22.54),oval(b,22.7,22.54),oval(b,24.6,23),oval(a,24.6,23),0x787a80)
      frames.beam(oval(a,23.32,19.5),oval(a,23.32,22.12),.074,dark)
      // Shell: floor, ceiling and rear wall.
      room.quad(oval(a,GLASS-.05,FLOOR),oval(b,GLASS-.05,FLOOR),oval(b,BACK,FLOOR),oval(a,BACK,FLOOR),floor,1,.9)
      room.quad(oval(a,GLASS-.05,CEILING),oval(b,GLASS-.05,CEILING),oval(b,BACK,CEILING),oval(a,BACK,CEILING),ceiling,.9,.8)
      // Timber panels with dark joints.
      room.quad(oval(a,BACK,FLOOR),oval(b,BACK,FLOOR),oval(b,BACK,CEILING),oval(a,BACK,CEILING),banda && j%2 ? 0xb8976f : wall,.8,.95)
      // Recessed ceiling lights.
      const c = (a+b)/2, s = (b-a)*.18
      if (!banda) for (const d of [25.5, 28.6]) {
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
          seatAt(lounge.name, `Palco ${j/4+1} · Fila ${row+1} · Banqueta ${k+1}`, t, d, base+.76)
        }
        block(c, BACK-.6, FLOOR+.24, [span*speed(c,BACK)*.6, .48, .85], 0x6e2430)
        block(c, BACK-.2, FLOOR+.62, [span*speed(c,BACK)*.6, .5, .25], 0x6e2430)
        block(c, BACK-.06, FLOOR+1.75, [1.6, .92, .05], 0x101114)
        block(c + span*.38, BACK-.5, FLOOR+.5, [1.4, 1, .6], 0x3a2a1e) // drinks counter
      }
    } else if (banda) {
      bandaRoom(lounge, at, pieces, room, lamps, furniture, block, frames)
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
        const table = (depth < GLASS+2 ? 0 : columns) + k + 1
        for (const [n,[dx,dz]] of ([[-.68,0],[.68,0],[0,-.68],[0,.68]] as const).entries()) {
          seatAt(lounge.name, `Mesa ${table} · Silla ${n+1}`, t+dx*step, depth+dz, FLOOR+.46)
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

export function createStadium(scene: THREE.Object3D, crest: HTMLImageElement) {
  const parent = new THREE.Group()
  parent.name = 'Mâs Monumental · Arquitectura'
  const terraces = new Surfaces(), metal = new Frames(), frame = new Frames(), fence = new Surfaces()
  for (let stand=0; stand<4; stand++) {
    addStraightRows(parent,terraces,metal,crest,stand)
    if (stand % 2) addEndFence(terraces,metal,fence,stand)
    for (const at of boundaries(2,stand).slice(1,-1)) mediaStair(terraces,metal,at)
    for (let tier=1; tier<4; tier++) addCurvedRows(terraces,metal,tier,stand)
  }
  const glow = new Surfaces(), lights = new Frames()
  sanMartinPartitions(terraces,metal,fence)
  addRings(terraces,metal,frame,glow,lights)
  // Lit from inside: unshaded, and well under the bloom threshold.
  glow.mount(parent,'Pasillos tras la Media',new THREE.MeshBasicMaterial({vertexColors:true}))
  lights.mount(parent,'Luminarias bajo la Alta',new THREE.MeshBasicMaterial())
  const exterior = riverExterior(parent,crest)
  footbridge(frame,terraces,fence)
  entrance(parent,frame,crest)
  bandaFacade(parent,terraces,frame)
  const suites = clubSuites(parent,terraces,frame)
  const structure = terraces.mount(parent,'Bandejas y accesos',concreteMaterial())
  structure.castShadow = true
  const barriers = metal.mount(parent,'Paravalanchas y barandas',new THREE.MeshStandardMaterial({roughness:.5,metalness:.55,envMapIntensity:.6}), new THREE.CylinderGeometry(.5,.5,1,6,1,true))
  const supports = frame.mount(parent,'Columnas y vigas',new THREE.MeshLambertMaterial())
  // The columns under the Alta stand between the floodlights and the wall.
  supports.castShadow = true
  // Same rule as the lounge glazing: transparent without depth writes, so the
  // ambient occlusion pass leaves it out.
  fence.mount(parent,'Vallas de vidrio de Sívori, Centenario y San Martín Baja',new THREE.MeshStandardMaterial({
    vertexColors:true, side:THREE.DoubleSide, transparent:true, opacity:.14, roughness:.08, metalness:0,
    envMapIntensity:.6, depthWrite:false,
  })).receiveShadow = false
  scene.add(parent)
  return [structure,barriers,supports,suites,...exterior]
}
