import * as THREE from 'three'
import {crown, oval, PI, topHeight, outside} from './bowl'
import type {Point, Span} from './bowl'
import {concreteMaterial, Frames, Surfaces, Signs} from './construction'
import {deck, type Access, type Local} from './access'

const tau=PI*2, face=crown-7, ledge=face+2.25, segments=312
const stone=0xb8b2a6, rim=0xe0ded6, red=0xbc0924, steel=0x797e83, charcoal=0x333841
// The last deck sits below the original bowl soffit at the inner edge.
const levels=[0,5.2,12.6,19.07,26.5,30.45]
const north=3*PI/2, south=PI/2
// Helical ramps near the four corners. The one at the Sívori-Belgrano
// corner stands on the apron beside Av. Udaondo: on the diagonal, its
// cylinder covered the cycleway and the street next to it (OpenStreetMap).
// It sits 0.2 rad toward the Sívori and 3.5 m closer to the facade, 2.4 m
// clear of the cycleway, with its bridges midway between two of the 124
// rim beams (stadium.ts), as on the diagonals.
export const ramps:{c:number,origin:number}[]=[1,3,5,7].map(i=>i===5?{c:163*PI/124,origin:face+13}:{c:i*PI/4,origin:face+16.5})
export const towers=[north,south,.39,PI-.39]
const half=3.24, stairRadius=3.21, core=.79
const R=8.2, r=4.18, pieces=56, cut=2
const thickness=.36, wallWidth=.17, wallHeight=1
type Vertex=[s:number,d:number,h:number]
type Exit={c:number, origin:number, width:Span}
const turn=(i:number)=>tau*i/pieces
const stairPoint=(i:number,sign:number,y:number):Vertex=>[
  sign*(half+stairRadius*Math.sin(PI*i/20)),stairRadius*Math.cos(PI*i/20),y]
const rampPoint=(i:number,radius:number,y:number):Vertex=>[radius*Math.sin(turn(i)),-radius*Math.cos(turn(i)),y]
const stairExit=(c:number):Exit=>({c,origin:face+10.04,width:[stairPoint(19,1,0)[0],stairPoint(12,1,0)[0]]})
const rampExit=(c:number,origin:number):Exit=>({c,origin,width:[-R*Math.sin(turn(cut)),R*Math.sin(turn(cut))]})
const exits=[...towers.map(stairExit),...ramps.map(({c,origin})=>rampExit(c,origin))]
const banda:Exit={c:south+.22,origin:face,width:[-1.9,1.9]}

// Widths are measured in the access structure's own horizontal frame.
function tangent(c:number,depth:number):Local {
  const [x,,z]=oval(c,depth,0)
  return (s,d,y)=>[x+Math.cos(c)*s-Math.sin(c)*d,y,z+Math.sin(c)*s+Math.cos(c)*d]
}
function local({c,origin}:Exit,[x,y,z]:Point):Vertex {
  const [X,,Z]=oval(c,origin,0)
  return [(x-X)*Math.cos(c)+(z-Z)*Math.sin(c),-(x-X)*Math.sin(c)+(z-Z)*Math.cos(c),y]
}
const ringVertex=(i:number,d:number,h:number)=>oval(tau*i/segments,d,h)

function faceQuad({shell}:Access,p:Local,a:Vertex,b:Vertex,c:Vertex,d:Vertex,tint=stone,front=1,back=front) {
  shell.quad(p(...a),p(...b),p(...c),p(...d),tint,front,back)
}
const lift=([s,d,y]:Vertex,h:number):Vertex=>[s,d,y+h]
const blend=(a:Vertex,b:Vertex,t:number):Vertex=>[
  a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]

function slab(m:Access,p:Local,outline:Vertex[]) {
  // The local plane is left-handed when viewed from above.
  const area=outline.reduce((sum,a,i)=>{
    const b=outline[(i+1)%outline.length]
    return sum+a[0]*b[1]-b[0]*a[1]
  },0)
  const [a,b,c,d]=area<0?outline:[...outline].reverse()
  if(d) {
    faceQuad(m,p,a,b,c,d,stone,.91,.78)
    faceQuad(m,p,lift(d,-thickness),lift(c,-thickness),lift(b,-thickness),lift(a,-thickness),stone,.30,.44)
  } else {
    faceQuad(m,p,a,b,blend(b,c,.5),c)
    faceQuad(m,p,lift(a,-thickness),lift(c,-thickness),lift(blend(b,c,.5),-thickness),lift(b,-thickness),stone,.30,.44)
  }
}
function guard(m:Access,p:Local,a:Vertex,b:Vertex,A:Vertex,B:Vertex,post=true) {
  // a,b follow the exposed edge and A,B follow its inset.
  faceQuad(m,p,lift(a,-thickness),lift(b,-thickness),lift(b,wallHeight),lift(a,wallHeight),stone,.54,.94)
  faceQuad(m,p,A,lift(A,wallHeight),lift(B,wallHeight),B,stone,.54,.86)
  faceQuad(m,p,lift(a,wallHeight),lift(b,wallHeight),lift(B,wallHeight),lift(A,wallHeight),rim)
  const centre=blend(a,A,.5),end=blend(b,B,.5)
  m.bars.beam(p(...lift(centre,1.13)),p(...lift(end,1.13)),.053,steel)
  if(post) m.bars.beam(p(...lift(centre,1)),p(...lift(centre,1.155)),.047,steel)
}
function guardCap(m:Access,p:Local,a:Vertex,b:Vertex) {
  faceQuad(m,p,a,b,lift(b,wallHeight),lift(a,wallHeight))
}

function footprint(exit:Exit,depth:number,y:number,inset=0) {
  const index=Math.round(exit.c*segments/tau)
  const path:Vertex[]=[]
  for(let i=index+5;i>index-5;i--) {
    const a=local(exit,ringVertex(i,depth,y)),b=local(exit,ringVertex(i-1,depth,y))
    const start=Math.max(a[0],exit.width[0]),end=Math.min(b[0],exit.width[1])
    if(start>=end) continue
    const at=(s:number)=>{
      const t=(s-a[0])/(b[0]-a[0])
      return inset===0?blend(a,b,t):local(exit,blend(ringVertex(i,depth-inset,y),ringVertex(i-1,depth-inset,y),t))
    }
    if(!path.length) path.push(at(start))
    path.push(at(end))
  }
  return path
}
function sample(path:Vertex[],s:number) {
  const right=path.findIndex(v=>v[0]>=s-1e-8)
  if(right<=0) return path[right===0?0:path.length-1]
  const a=path[right-1],b=path[right]
  return blend(a,b,(s-a[0])/(b[0]-a[0]))
}
function bridge(m:Access,p:Local,exit:Exit,edge:Vertex[],level:number,inset:[Vertex,Vertex]) {
  const y=levels[level]
  const terminal=level===0 || level===levels.length-1
  const depth=level===levels.length-1?face+1.64:ledge
  const seam=footprint(exit,depth,y)
  const rebate=terminal?undefined:footprint(exit,depth,y,wallWidth)
  const stations=[...new Set([...edge.slice(1,-1),...seam].map(v=>v[0]))].sort((a,b)=>a-b)
  for(let i=1;i<stations.length;i++) {
    const a=stations[i-1],b=stations[i]
    if(b-a>1e-7) slab(m,p,[sample(edge,a),sample(edge,b),sample(seam,b),sample(seam,a)])
  }
  for(const k of [0,1]) {
    const a=edge[k===0?0:edge.length-1],b=seam[k===0?0:seam.length-1]
    const inner=inset[k]
    const end:Vertex=rebate?rebate[k===0?0:rebate.length-1]:[b[0]+(k===0?wallWidth:-wallWidth),b[1],y]
    const middleA=blend(a,b,.25/Math.abs(a[1]-b[1]))
    const middleB=blend(b,a,.25/Math.abs(a[1]-b[1]))
    const insetAt=([s,d,h]:Vertex):Vertex=>[s+(k===0?wallWidth:-wallWidth),d,h]
    const path=[a,middleA,middleB,b], lining=[inner,insetAt(middleA),insetAt(middleB),end]
    if(k===0) {
      path.reverse()
      lining.reverse()
    }
    for(let i=1;i<path.length;i++) guard(m,p,path[i-1],path[i],lining[i-1],lining[i])
    if(terminal) guardCap(m,p,b,end)
  }
}

function stair(m:Access,c:number,signs?:Signs) {
  const exit=stairExit(c),p=tangent(c,exit.origin),{bars}=m
  const landing=(sign:number,y:number,level?:number)=>{
    const centre:Vertex=[sign*half,0,y]
    const edge=Array.from({length:21},(_,i)=>stairPoint(i,sign,y))
    const inner=(a:Vertex):Vertex=>blend(a,centre,wallWidth/stairRadius)
    for(let i=1;i<edge.length;i++) {
      const a=edge[i-1],b=edge[i]
      slab(m,p,[centre,a,b])
      if(level!==undefined && i>=13 && i<=19) continue
      if(sign>0) guard(m,p,a,b,inner(a),inner(b),i%4===0)
      else guard(m,p,b,a,inner(b),inner(a),i%4===0)
    }
    if(level!==undefined) {
      bridge(m,p,exit,edge.slice(12,20).reverse(),level,[inner(edge[19]),inner(edge[12])])
      if(level) bars.beam(p(edge[19][0],-4.6,y-.53),p(edge[12][0],-4.6,y-.53),.49,stone)
    }
  }
  const run=(a:number,b:number,d:number,D:number,h:number,H:number)=>{
    const n=Math.round((H-h)/.177), dx=(b-a)/n,dy=(H-h)/n
    const outward=d>0?D:d, inward=d>0?d:D
    const outerStart:Vertex=[a,outward,h], outerEnd:Vertex=[b,outward,H]
    const outerInset=(v:Vertex):Vertex=>[v[0],outward-Math.sign(outward)*wallWidth,v[2]]
    guard(m,p,outerEnd,outerStart,outerInset(outerEnd),outerInset(outerStart))
    const rail=inward+Math.sign(outward)*.12
    bars.beam(p(a,rail,h+1.03),p(b,rail,H+1.03),.065,steel)
    for(let i=0;i<=5;i++) {
      const t=i/5,x=a+(b-a)*t,y=h+(H-h)*t
      // The posts start on the actual tread, including the first riser.
      const tread=h+Math.min(n,Math.floor(t*n)+1)*dy
      bars.beam(p(x,rail,tread),p(x,rail,y+1.05),.047,steel)
    }
    const A:Vertex=[a,d,h],B:Vertex=[a,D,h],C:Vertex=[b,D,H],E:Vertex=[b,d,H]
    const soffit=[A,E,C,B].map(v=>lift(v,-thickness))
    if(dx<0) soffit.reverse()
    faceQuad(m,p,soffit[0],soffit[1],soffit[2],soffit[3],stone,.3,.48)
    for(let i=0;i<n;i++) {
      const s=a+i*dx,x=i===n-1?b:a+(i+1)*dx,y=h+i*dy,Y=i===n-1?H:h+(i+1)*dy
      const A:Vertex=[s,d,y],B:Vertex=[s,D,y],C:Vertex=[s,D,Y],E:Vertex=[s,d,Y]
      if(dx<0) {
        faceQuad(m,p,C,E,[x,d,Y],[x,D,Y],0xbebbbb,.88,.7)
        faceQuad(m,p,B,A,E,C,stone,.58,.85)
      } else {
        faceQuad(m,p,E,C,[x,D,Y],[x,d,Y],0xbebbbb,.88,.7)
        faceQuad(m,p,A,B,C,E,stone,.58,.85)
      }
      const v:Vertex=[s,inward,Y],w:Vertex=[x,inward,Y]
      if(dx<0) faceQuad(m,p,lift([s,inward,y],-thickness),lift(w,-thickness),w,v,stone,.41,.84)
      else faceQuad(m,p,lift([s,inward,y],-thickness),lift(w,-thickness),w,v,stone,.41,.84)
    }
  }
  const top=levels.at(-1)!
  bars.block(p(0,0,top/2),[2*half,top+.36,2*(core-.06)],stone,-c)
  bars.block(p(0,0,top+.17),[2*half+.12,.26,2*(core-.02)],rim,-c)
  for(const [i,h] of levels.entries()) {
    landing(1,h,i)
    if(i===levels.length-1) break
    const H=levels[i+1],mid=(h+H)/2
    run(half,-half,core,stairRadius,h,mid)
    landing(-1,mid)
    run(-half,half,-stairRadius,-core,mid,H)
  }
  const end=(s:number,y:number)=>{
    const a:Vertex=[half,s*stairRadius,y],b:Vertex=[half,s*core,y]
    const A:Vertex=[half+wallWidth,a[1],y],B:Vertex=[half+wallWidth,b[1],y]
    if(s>0) guard(m,p,b,a,B,A)
    else guard(m,p,a,b,A,B)
    guardCap(m,p,b,B)
  }
  end(1,top)
  end(-1,0)
  for(const side of [-1,1]) {
    const x=side*(half+.21)
    const underside=(side>0?top:(levels.at(-2)!+top)/2)-.24
    bars.beam(p(x,0,-.21),p(x,0,underside),.76,stone)
  }
  if(c===north && signs) signTower(m,p,c,signs)
}

// The Mâs Monumental sign at the Sívori end, after the night aerial
// (Infobae, 24 Dec 2025): two round pylons stand in front of the stair
// tower and carry the dark sign box on a red steel truss, its top near the
// rim. Proportions are read from that photo against the tower's 12.9 m
// width; the sizes are estimates.
function signTower(m:Access,p:Local,c:number,signs:Signs) {
  const {bars}=m
  const out=6.1, gap=11.4, radius=1, top=topHeight+3, box=5.6, truss=1.4
  const sides=16
  for(const s of [-gap,gap]) {
    for(let i=0;i<sides;i++) {
      const a=tau*i/sides,b=tau*(i+1)/sides
      const at=(t:number,y:number):Vertex=>[s+radius*Math.cos(t),out+radius*Math.sin(t),y]
      faceQuad(m,p,at(a,-.1),at(b,-.1),at(b,top+.8),at(a,top+.8),rim,.75,.9)
    }
    bars.block(p(s,out,top+.86),[2*radius+.1,.12,2*radius+.1],rim,0)
  }
  const width=2*gap-2*radius
  bars.block(p(0,out,top-box/2),[width,box,1.4],0x252c3a,-c)
  // Same frame as the stand signs: s runs left to right seen from outside.
  signs.add(p(-width/2,out+.72,top-box+.2),p(width/2,out+.72,top-box+.2),width/4,'MÂS MONUMENTAL')
  // Warren truss under the box, between the pylons.
  const bays=10, low=top-box-truss, high=top-box
  for(const d of [out-.55,out+.55]) {
    bars.beam(p(-width/2,d,low),p(width/2,d,low),.16,0xb8432a)
    bars.beam(p(-width/2,d,high),p(width/2,d,high),.16,0xb8432a)
    for(let k=0;k<bays;k++) {
      const a=-width/2+width*k/bays,b=a+width/bays
      bars.beam(p(a,d,k%2?high:low),p(b,d,k%2?low:high),.11,0xb8432a)
    }
  }
}

function ramp(m:Access,c:number,origin:number) {
  const exit=rampExit(c,origin),p=tangent(c,exit.origin),{bars}=m
  // Bridge beams halfway between the cylinder and the facade ledge.
  const span=-(R+origin-ledge)/2
  const at=rampPoint
  const height=(i:number,n:number)=>levels[n]+(levels[n+1]-levels[n])*(i-cut)/(pieces-2*cut)
  const section=(i:number,j:number,h:number,H:number,outerGuard:boolean)=>{
    const a=at(i,r,h),b=at(j,r,H),A=at(i,R,h),B=at(j,R,H)
    slab(m,p,[a,b,B,A])
    guard(m,p,a,b,at(i,r+wallWidth,h),at(j,r+wallWidth,H),i%3===0)
    if(outerGuard) guard(m,p,B,A,at(j,R-wallWidth,H),at(i,R-wallWidth,h),i%3===0)
  }
  for(let n=0;n<levels.length-1;n++) {
    for(let i=cut;i<pieces-cut;i++) {
      const h=height(i,n),H=height(i+1,n)
      section(i,i+1,h,H,true)
      if(i%7===0) bars.beam(p(...at(i,r-.9,h-.36)),p(...at(i,R-.12,h-.36)),.46,stone)
    }
  }
  for(const [n,y] of levels.entries()) {
    for(let i=-cut;i<cut;i++) section(i,i+1,y,y,false)
    const edge=Array.from({length:2*cut+1},(_,i)=>at(i-cut,R,y))
    bridge(m,p,exit,edge,n,[at(-cut,R-wallWidth,y),at(cut,R-wallWidth,y)])
    if(n===0 || n===levels.length-1) {
      const i=n===0?-cut:cut,j=i+Math.sign(i)*.18
      const a=at(i,r,y),b=at(i,R,y),A=at(j,r,y),B=at(j,R,y)
      if(i<0) guard(m,p,b,a,B,A)
      else guard(m,p,a,b,A,B)
    }
    if(n) bars.beam(p(-2.15,span,y-.54),p(2.15,span,y-.54),.55,stone)
  }
  const top=levels.at(-1)!
  for(let i=0;i<pieces;i++) {
    const a=at(i,3.14,top+.67),b=at(i+1,3.14,top+.67),o:Vertex=[0,0,top+.67]
    faceQuad(m,p,lift(b,-top-.87),lift(a,-top-.87),a,b,stone,.4,.78)
    faceQuad(m,p,o,b,blend(a,b,.5),a,rim)
    if(i%7===0) {
      const lastBearing=i<cut || i>=pieces-cut?top:height(i,levels.length-2)
      bars.beam(p(...at(i,3.48,-.19)),p(...at(i,3.48,lastBearing-thickness)),.67,stone)
    }
  }
  for(const s of [-1,1]) bars.beam(p(s*1.35,span,-.18),p(s*1.35,span,top-.34),.56,stone)
}

// The Belgrano facade renewal (Infobae, 9 Sep and 24 Dec 2025): 180 m of
// front with 843 m² of glass and 428 m² of composite aluminium in "three
// white and red stripes that recall the club flag". 428 m² over 180 m is
// 2.38 m of stripes; the photo shows a wide white one above the glass and
// a narrower red one. Their height on the facade is an estimate: centred
// on the first glazed level, where the concourse slab above does not hide
// them from the street or the air.
const belgranoHalf=(()=>{
  // Half of 180 m of facade, as an angle either side of the stand's axis.
  let length=0,i=0
  const start=Math.round(PI*segments/tau)
  while(length<90) {
    const [x,,z]=ringVertex(start+i,face,0),[X,,Z]=ringVertex(start+i+1,face,0)
    length+=Math.hypot(X-x,Z-z)
    i++
  }
  return i*tau/segments
})()
const stripes:[number,number][]=[[.95,0xf2f1ec],[.55,red],[.88,0xf2f1ec]]

function facade(m:Access, signs:Signs) {
  const {shell,bars}=m
  const highExits=[...exits,banda]
  const inside=(i:number,depth:number,all:Exit[],margin=0)=>{
    const point=ringVertex(i,depth,0)
    return all.some(exit=>{
      const [s,d]=local(exit,point)
      return d<8 && d>-26 && s>exit.width[0]-margin && s<exit.width[1]+margin
    })
  }
  for(let i=0;i<segments;i++) {
    const a=tau*i/segments,b=tau*(i+1)/segments,mid=(a+b)/2
    const section=(u:number,v:number,d:number,h:number,D:number,H:number,color:number,s=1,t=s)=>{
      const at=(f:number,depth:number,y:number)=>blend(ringVertex(i,depth,y),ringVertex(i+1,depth,y),f)
      shell.quad(at(u,d,h),at(v,d,h),at(v,D,H),at(u,D,H),color,s,t)
    }
    const ring=(d:number,h:number,D:number,H:number,color:number,s=1,t=s)=>section(0,1,d,h,D,H,color,s,t)
    const remaining=(d:number,all:Exit[])=>{
      const holes:Span[]=[]
      for(const exit of all) {
        const [x,depth]=local(exit,ringVertex(i,d,0)),[X,D]=local(exit,ringVertex(i+1,d,0))
        if(depth>8 || D>8 || depth<-25 || D<-25) continue
        if(Math.min(x,X)>=exit.width[1] || Math.max(x,X)<=exit.width[0]) continue
        const start=(exit.width[1]-x)/(X-x),end=(exit.width[0]-x)/(X-x)
        holes.push([Math.min(start,end),Math.max(start,end)])
      }
      return outside(0,1,holes)
    }
    const wall=(d:number,h:number,H:number,tint:number,all:Exit[],s=1,t=s)=>{
      for(const [u,v] of remaining(d,all)) section(v,u,d,h,d,H,tint,s,t)
    }
    const sivori=Math.abs(mid-north)<.54
    const belgrano=Math.abs(mid-PI)<belgranoHalf
    const band=Math.abs(mid-south)<.205
    const bay=inside(i,face,highExits,.75)
    // Keep the recessed backing above each door and terminate it at the jambs.
    for(const [j,h] of levels.entries()) {
      const active=j===2?highExits:exits,H=levels[j+1]??35
      const clear=Math.min(h+2.65,H)
      wall(face-.16,h,clear,0x262934,active,.5,.43)
      if(clear<H) ring(face-.16,H,face-.16,clear,0x262934,.43,.5)
    }
    // A single curb-height rise joins the apron to the ground-level decks.
    ring(face,-.16,face+7.6,-.16,0xaca8a0,.41,.95)
    ring(face+7.6,-.2,face+7.6,-.16,stone)
    wall(face,-.1,4.85,0x4a5d6b,exits,.38,.89)
    wall(face+.17,-.06,.52,stone,exits,.65,.9)
    wall(face+.17,.52,1.25,sivori?0x444b53:red,exits)
    wall(face+.17,1.25,1.58,rim,exits)
    ring(face-.18,0,ledge,0,stone,.52,.86)
    for(let j=1;j<levels.length-1;j++){
      const h=levels[j],H=levels[j+1],active=j===2?highExits:exits
      if(!band || j>2) {
        const shade=sivori?[0x283844,0x304352,0x2c3943][i%3]:(i%8<5?0x566774:0x364552)
        wall(face,h+.04,H-.38,shade,active,.45,.85)
        if(belgrano && j===1) {
          let y=(h+H-stripes.reduce((sum,[height])=>sum+height,0))/2
          for(const [height,tint] of stripes) {
            wall(face+.17,y,y+height,tint,active,.6,.9)
            y+=height
          }
        }
        for(const dy of [1.2,3.28]) wall(face+.045,h+dy,h+dy+.1,charcoal,active)
        if(j<4 && !bay) bars.beam(oval(a,face+.068,h),oval(a,face+.068,H-.2),.097,0x9c9f9d)
      }
    }
    for(const [j,h] of levels.entries()) {
      if(!j) continue
      const end=j===levels.length-1
      const color=sivori && j===3?red:end?stone:rim
      const edge=end?face+1.64:ledge,active=j===2?highExits:exits
      ring(face-.18,h,edge,h,stone,.52,.86)
      ring(edge,h-thickness,face-.18,h-thickness,stone,.62,.32)
      for(const [u,v] of remaining(edge,active)) section(v,u,edge,h-thickness,edge,h,color,.59,.97)
      if(end) continue
      const high=h+wallHeight, inset=edge-wallWidth
      const at=(t:number,d:number,y:number)=>blend(ringVertex(i,d,y),ringVertex(i+1,d,y),t)
      // Use the slab chord rather than a second, independently sampled arc.
      for(const [u,v] of remaining(edge,active)){
        section(v,u,edge,h,edge,high,color,.96,1)
        section(u,v,inset,h,inset,high,stone,.45,.87)
        section(v,u,inset,high,edge,high,color)
        const rail=inset+wallWidth/2
        bars.beam(at(u,rail,high+.13),at(v,rail,high+.13),.053,steel)
        bars.beam(at(u,rail,high),at(u,rail,high+.155),.047,steel)
        if(j===2 && Math.abs(mid-banda.c)<.05 && u>1e-8) shell.quad(at(u,edge,h),at(u,inset,h),at(u,inset,high),at(u,edge,high),color)
        if(j===2 && Math.abs(mid-banda.c)<.05 && v<1-1e-8) shell.quad(at(v,inset,h),at(v,edge,h),at(v,edge,high),at(v,inset,high),color)
      }
    }
    // Glazed Sívori cladding carries a continuous horizontal red band.
    if(sivori) {
      for(const j of [1,2,3]) {
        const h=levels[j]+1.3,H=levels[j+1]-.41
        wall(ledge-.14,h,H,i%9===0?0x243542:0x374757,exits,.72,1)
        if(!bay) bars.beam(oval(a,ledge-.09,h),oval(a,ledge-.09,H),.054,charcoal)
      }
    }
    if(i%3===0) {
      const c=a
      if(!bay) {
        if(!bay) bars.beam(oval(c,face+.45,-.17),oval(c,face+.45,32.58),.65,stone)
        if(!sivori && !band) {
          for (const y of [5.2,12.6,19.07,26.5])
            bars.beam(oval(c,face+.5,y-2.2),oval(c,ledge-.18,y-.23),.39,stone)
        }
      }
      // The flared rim rests on short radial ribs above the last full
      // concourse. Keep the ground-floor entrances free of diagonal struts.
      if(!bay) bars.beam(oval(c,face+1.28,26.56),oval(c,face+1.28,33.65),.56,stone)
      if(!bay) bars.beam(oval(c,face+.4,32.51),oval(c,crown+1.96,37.49),.61,rim,.82)
      if(!bay) bars.beam(oval(c,face+1.21,30.58),oval(c,crown-.76,35.6),.44,stone)
    }
    for(let k=1;k<=6;k++){
      const depth=face+1.26*k, y=topHeight-6+k*.696
      const spans=y-.23<levels.at(-1)!+2.2?remaining(depth,exits):[[0,1] as Span]
      for(const [u,v] of spans) {
        section(v,u,depth,y-.23,depth,y+.03,stone,.71,.45)
        section(v,u,depth-.29,y-.23,depth,y-.23,stone,.42,.7)
      }
    }
    if(i%2===0 && !bay) bars.beam(oval(a,face+.07,1.5),oval(a,face+.07,4.87),.115,steel)
  }
  // Short entrance bays. Stand signs identify the side, without assigning
  // a fixed match-day gate to every ticket.
  for(const [index,stand] of ['SAN MARTÍN','CENTENARIO','BELGRANO','SÍVORI'].entries()){
    for(const offset of [-.58,-.27,-.105,.115,.29,.565]){
      const c=(tau+index*PI/2+offset)%tau
      if ((index===3 && offset===.29) || (index===1 && offset===.29)) continue
      const p=tangent(c,face)
      if(exits.some(exit=>{
        const [s,d]=local(exit,p(0,3,0))
        return d<0 && d>-19 && s>exit.width[0]-5 && s<exit.width[1]+5
      })) continue
      deck(m,p,-4.85,4.85,.19,4.33,4.09,charcoal,.25)
      for(const side of [-1,1]){
        const x=side*4.47
        bars.beam(p(x,3.83,-.15),p(x,3.83,4),.29,charcoal)
      }
      bars.block(p(0,4.14,3.4),[9.65,.96,.22],charcoal,-c)
      signs.add(p(-2.32,4.33,2.89),p(2.32,4.33,2.89),1.13,stand)
      for(let j=-3;j<=3;j++){
        const x=j*1.24
        bars.block(p(x,.91,1.48),[1.21,2.96,.25],0x24323f,-c)
        bars.beam(p(x-.59,1.1,0),p(x-.59,1.1,3.12),.055,rim)
        bars.beam(p(x-.52,1.1,1.11),p(x+.51,1.1,1.11),.057,steel)
        bars.block(p(x,2.86,.56),[.18,1.12,.55],steel,-c)
        bars.block(p(x,2.86,1.11),[.24,.12,.6],red,-c)
        bars.beam(p(x,2.86,.93),p(x+.51,2.86,.93),.046,rim)
      }
    }
  }
}

export function riverExterior(parent:THREE.Group, crest:HTMLImageElement) {
  const group=new THREE.Group()
  group.name='Monumental · Exterior'
  const m={shell:new Surfaces(),bars:new Frames()}
  const signs=new Signs('#303743','#ffffff','#dd0732')
  facade(m,signs)
  for(const c of towers) stair(m,c,signs)
  for(const {c,origin} of ramps) ramp(m,c,origin)
  const solid=m.shell.mount(group,'Fachada, escaleras y rampas',concreteMaterial())
  const steelwork=m.bars.mount(group,'Ménsulas, pasamanos y molinetes',new THREE.MeshLambertMaterial())
  solid.castShadow=steelwork.castShadow=true
  signs.mount(group,crest)
  group.traverse(o=>o.layers.set(1))
  parent.add(group)
  return [solid,steelwork]
}
