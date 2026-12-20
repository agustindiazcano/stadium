import * as THREE from 'three'
import {crown, ellipseX, ellipseZ, oval, PI, topHeight, outside} from './bowl'
import type {Span} from './bowl'
import {concreteMaterial, Frames, Surfaces, Signs} from './construction'
import {deck, flight, parapet, type Access, type Local} from './access'

const tau = PI*2, face = crown-7
const stone=0xb8b2a6, rim=0xe0ded6, red=0xbc0924, steel=0x797e83, charcoal=0x333841
const paint={wall:stone, tread:0xbebbbb, edge:rim, rail:steel}
const levels = [0,5.2,12.6,19.07,26.5,32.55]
const north = 3*PI/2, south = PI/2
const diagonals = [1,3,5,7].map(i => i*PI/4)
const towers = [north,south,.39,PI-.39]

// Local width stays in metres even for doorways on the long sides of the oval.
function tangent(c:number, depth:number):Local {
  const [x,,z]=oval(c,depth,0)
  return (s,d,y)=>[x+Math.cos(c)*s-Math.sin(c)*d,y,z+Math.sin(c)*s+Math.cos(c)*d]
}

// A complete U-shaped stair. A rounded return joins two opposite flights,
// on the rear run the landing opens onto the corresponding concourse.
function stair(m:Access, c:number) {
  const {shell,bars}=m
  const p=tangent(c,face+10.04)
  const r=3.21, half=3.24, core=.79
  const landing=(sign:number,y:number,connect:boolean) => {
    const a=sign*half
    const boundary:[number,number][]=[]
    for (let k=0;k<=20;k++) {
      const t=PI*k/20
      boundary.push([a+sign*r*Math.sin(t),r*Math.cos(t)])
    }
    const low=y-.33
    for(let k=1;k<boundary.length;k++){
      const [x,d]=boundary[k-1], [X,D]=boundary[k]
      shell.quad(p(a,0,y),p(x,d,y),p(X,D,y),p(a,0,y),stone,.87,.94)
      shell.quad(p(a,0,low),p(X,D,low),p(x,d,low),p(a,0,low),stone,.31,.48)
      const opening=connect && k>=13 && k<=19
      if(opening) {
        shell.quad(p(x,d,low),p(X,D,low),p(X,D,y),p(x,d,y),stone)
      } else {
        // A continuous cap follows the outer curve, including the joint
        // with each straight stringer.
        const inner=(s:number,v:number,h:number) => p(a+(s-a)*.946,v*.946,h)
        shell.quad(p(x,d,low),p(X,D,low),p(X,D,y+1),p(x,d,y+1),stone,.56,1)
        shell.quad(inner(x,d,y),inner(X,D,y),inner(X,D,y+1),inner(x,d,y+1),stone,.48,.8)
        shell.quad(p(x,d,y+1),p(X,D,y+1),inner(X,D,y+1),inner(x,d,y+1),rim)
        bars.beam(inner(x,d,y+1.13),inner(X,D,y+1.13),.053,steel)
        if(k%4===0) bars.beam(inner(x,d,y+1),inner(x,d,y+1.13),.048,steel)
      }
    }
    if(!connect) return
    // The splayed corners of the bridge meet the circular landing flush.
    const edge=boundary[12][0], inside=boundary[19][0]
    for(let j=12;j<19;j++) {
      const [x,d]=boundary[j], [X,D]=boundary[j+1]
      const z=-9.57
      shell.quad(p(x,d,y),p(X,D,y),p(X,z,y),p(x,z,y),stone)
      shell.quad(p(x,d,low),p(X,D,low),p(X,z,low),p(x,z,low),stone,.45)
    }
    for(const [x,d] of [boundary[12],boundary[19]]) {
      if (y>0) parapet(m,p,[x,d,y],[x,-9.57,y],paint)
    }
    if(y>0) bars.beam(p(inside,-4.6,y-.53),p(edge,-4.6,y-.53),.49,stone)
  }
  // The spine carries both flights. Join, cap and flash the top so
  // free flight also sees a finished tower from above and behind.
  const top=levels.at(-1)!
  bars.block(p(0,0,top/2),[2*half,top+.36,core*2],stone,-c)
  bars.block(p(0,0,top+.17),[2*half+.18,.26,core*2+.2],rim,-c)
  for (const [i,h] of levels.entries()) {
    landing(1,h,true)
    if(i===levels.length-1) break
    const H=levels[i+1], mid=(h+H)/2
    flight(m,p,half,-half,core,r,h,mid,paint)
    landing(-1,mid,false)
    flight(m,p,-half,half,-r,-core,mid,H,paint,-1)
  }
  parapet(m,p,[half,core,top],[half,r,top],paint)
  parapet(m,p,[half,-core,0],[half,-r,0],paint)
  // A short pedestal at the missing ends of the alternating flights.
  for(const side of [-1,1]) {
    const x=side*(half+.21)
    bars.beam(p(x,0,-.21),p(x,0,(side>0?top:29.53)-.24),.76,stone)
  }
  if(c===north) {
    const cap=topHeight+1.6
    bars.block(p(0,0,(cap+top)/2),[6.12,cap-top,1.6],stone,-c)
    for(const s of [-1,1]) bars.beam(p(s*2.95,.81,top),p(s*2.95,.81,cap),.09,rim)
    for(let i=0;i<42;i++){
      const at=(j:number,rad:number)=>p(rad*Math.cos(tau*j/42),.86,cap-3.45+rad*Math.sin(tau*j/42))
      shell.quad(at(i,0),at(i,1.32),at(i+1,1.32),at(i+1,0),charcoal)
      bars.beam(at(i,1.32),at(i+1,1.32),.064,steel)
    }
  }
}

// The ramps turn once between levels. Flatten the last part of the turn
// for a landing with a gap facing the footbridge, including the ground floor.
function ramp(m:Access,c:number) {
  const {shell,bars}=m
  const p=tangent(c,face+16.5)
  const R=8.2, r=4.18, pieces=56, cut=2
  const at=(i:number,rad:number,h:number)=>p(rad*Math.sin(i*tau/pieces),-rad*Math.cos(i*tau/pieces),h)
  const height=(i:number,n:number)=>{
    const fraction=Math.min(1,Math.max(0,(i-cut)/(pieces-2*cut)))
    return levels[n]+(levels[n+1]-levels[n])*fraction
  }
  for(let j=0;j<levels.length-1;j++) {
    for(let i=0;i<pieces;i++) {
      const h=height(i,j), H=height(i+1,j)
      const span=(a:number,y:number,b:number,Y:number,tint:number,f=1,g=f) =>
        shell.quad(at(i,a,h+y),at(i+1,a,H+y),at(i+1,b,H+Y),at(i,b,h+Y),tint,f,g)
      span(r,0,R,0,stone,.72,.95)
      span(R,-.37,r,-.37,stone,.47,.25)
      span(r,-.37,r,.71,stone,.47,.9)
      span(r+.19,.71,r+.19,0,stone,.94,.49)
      span(r,.71,r+.19,.71,rim)
      if (i>=cut && i<pieces-cut) {
        span(R,-.37,R,1.02,stone,.57,1)
        span(R-.19,1.02,R-.19,0,stone,.8,.5)
        span(R,1.02,R-.19,1.02,rim)
        bars.beam(at(i,R-.1,h+1.16),at(i+1,R-.1,H+1.16),.062,steel)
        if(i%3===0) bars.beam(at(i,R-.1,h+1.02),at(i,R-.1,h+1.17),.048,steel)
      } else span(R,-.37,R,0,stone)
      bars.beam(at(i,r+.12,h+1.04),at(i+1,r+.12,H+1.04),.05,steel)
      if(i%2===0) bars.beam(at(i,r+.12,h+.7),at(i,r+.12,h+1.05),.045,steel)
      if(i%7===0) bars.beam(at(i,r-.38,h-.63),at(i,R,h-.63),.46,stone)
    }
  }
  const top=levels.at(-1)!
  for(let i=0;i<pieces;i++) {
    const a=(rad:number,y:number)=>at(i,rad,y),b=(rad:number,y:number)=>at(i+1,rad,y)
    // Continuous inner drum and inspection openings, with bearings
    // supporting the cantilevered ramp on the inner circumference.
    shell.quad(a(3.14,-.2),b(3.14,-.2),b(3.14,top+.67),a(3.14,top+.67),stone,.4,.78)
    shell.quad(p(0,0,top+.67),a(3.14,top+.67),b(3.14,top+.67),p(0,0,top+.67),rim)
    if(i%7===0) bars.beam(a(3.86,-.19),a(3.86,height(i,levels.length-2)-.38),.78,stone)
  }
  const x=R*Math.sin(cut*tau/pieces),D=-R*Math.cos(cut*tau/pieces)
  for(const [i,y] of levels.entries()) {
    // Close both ends across the full radial width.
    if(i===0 || y===top) {
      const s=y===top?1:-1
      deck(m,p,Math.min(0,s*x),Math.max(0,s*x),D,-r,y,stone)
      parapet(m,p,[s*x,D,y],[s*x,-r,y],paint)
    }
    deck(m,p,-x,x,-16.18,D,y,stone)
    if(y>0) {
      for(const s of [-1,1]) parapet(m,p,[s*x,D,y],[s*x,-16.18,y],paint)
      bars.beam(p(-x,-11.34,y-.54),p(x,-11.34,y-.54),.55,stone)
    }
  }
  for(const s of [-1,1]) bars.beam(p(s*1.35,-11.34,-.18),p(s*1.35,-11.34,top-.34),.56,stone)
}

function facade(m:Access, signs:Signs) {
  const {shell,bars}=m
  const n=312, ledge=face+2.25
  const portals:Span[]=[]
  for(const c of [...towers,...diagonals,south+.22]) {
    const w=face+ellipseX*Math.cos(c)**2+ellipseZ*Math.sin(c)**2
    const offset=towers.includes(c)?4.95:0
    portals.push([c-(offset+2.26)/w,c-(offset-2.26)/w])
  }
  for(let i=0;i<n;i++) {
    const a=tau*i/n,b=tau*(i+1)/n,mid=(a+b)/2
    const ring=(d:number,h:number,D:number,H:number,color:number,s=1,t=s)=>
      shell.quad(oval(a,d,h),oval(b,d,h),oval(b,D,H),oval(a,D,H),color,s,t)
    const sivori=Math.abs(mid-north)<.54
    const band=Math.abs(mid-south)<.205
    const bay=portals.some(([l,r])=>mid>l-.01 && mid<r+.01)
    // Apron and base. Recessed doors sit in front of the continuous back wall.
    ring(face-.16,-.21,face-.16,32.85,0x262934,.5,.39)
    ring(face,-.05,face+7.6,-.05,0xaca8a0,.41,.95)
    ring(face+7.6,-.05,face+7.6,-.18,stone)
    ring(face,-.1,face,4.85,0x4a5d6b,.38,.89)
    if(!bay) {
      ring(face+.17,-.06,face+.17,.52,stone,.65,.9)
      ring(face+.17,.52,face+.17,1.25,sivori?0x444b53:red)
      ring(face+.17,1.25,face+.17,1.58,rim)
    }
    for(let j=1;j<levels.length-1;j++){
      const h=levels[j],H=levels[j+1]
      if(!band || j>2) {
        const shade = sivori ? [0x283844,0x304352,0x2c3943][i%3] : (i%8<5?0x566774:0x364552)
        if(!bay) {
          ring(face,h+.04,face,H-.38,shade,.45,.85)
          for(const dy of [1.2,3.28]) ring(face+.045,h+dy,face+.045,h+dy+.1,charcoal)
        }
        if(j<4) bars.beam(oval(a,face+.068,h),oval(a,face+.068,H-.2),.097,0x9c9f9d)
      }
    }
    for(const [j,h] of levels.entries()) {
      if (!j) continue
      const end=j===5
      const color=sivori && j===3 ? red : end?stone:rim
      const edge=end?face+1.64:ledge
      ring(face-.18,h,edge,h,stone,.52,.86)
      ring(edge,h-.4,face-.16,h-.4,stone,.62,.32)
      ring(edge,h-.4,edge,h,color,.59,.97)
      if(end) continue
      const high=h+(sivori?1.33:.93)
      for (const [u,v] of outside(a,b,portals)){
        const section=(d:number,y:number,D:number,Y:number,tint:number,f=1,g=f)=>
          shell.quad(oval(u,d,y),oval(v,d,y),oval(v,D,Y),oval(u,D,Y),tint,f,g)
        section(edge,h,edge,high,color,.96,1)
        section(edge-.19,high,edge-.19,h,stone,.87,.45)
        section(edge-.19,high,edge,high,color)
        if(!sivori) bars.beam(oval(u,edge-.09,high+.19),oval(v,edge-.09,high+.19),.056,steel)
      }
    }
    // Glazed Sívori cladding carries a continuous horizontal red band.
    if(sivori&&!bay) {
      for(const j of [1,2,3]) {
        const h=levels[j]+1.3,H=levels[j+1]-.41
        ring(ledge-.14,h,ledge-.14,H,i%9===0?0x243542:0x374757,.72,1)
        bars.beam(oval(a,ledge-.09,h),oval(a,ledge-.09,H),.054,charcoal)
      }
    }
    if(i%3===0) {
      const c=a
      if(!bay) {
        bars.beam(oval(c,face+.45,-.17),oval(c,face+.45,32.58),.65,stone)
        if(!sivori && !band) {
          for (const y of [5.2,12.6,19.07,26.5])
            bars.beam(oval(c,face+.5,y-2.2),oval(c,ledge-.18,y-.23),.39,stone)
        }
      }
      // The flared rim rests on short radial ribs above the last full
      // concourse. Keep the ground-floor entrances free of diagonal struts.
      bars.beam(oval(c,face+1.28,26.56),oval(c,face+1.28,33.65),.56,stone)
      bars.beam(oval(c,face+.4,32.51),oval(c,crown+1.96,37.49),.61,rim,.82)
      bars.beam(oval(c,face+1.21,30.58),oval(c,crown-.76,35.6),.44,stone)
    }
    for(let k=1;k<=6;k++){
      const depth=face+1.26*k, y=topHeight-6+k*.696
      ring(depth,y-.23,depth,y+.03,stone,.71,.45)
      ring(depth-.29,y-.23,depth,y-.23,stone,.42,.7)
    }
    if(i%2===0) bars.beam(oval(a,face+.07,1.5),oval(a,face+.07,4.87),.115,steel)
  }
  // Short entrance bays. Stand signs identify the side, without assigning
  // a fixed match-day gate to every ticket.
  for(const [index,stand] of ['SAN MARTÍN','CENTENARIO','BELGRANO','SÍVORI'].entries()){
    for(const offset of [-.58,-.27,-.105,.115,.29,.565]){
      const c=(tau+index*PI/2+offset)%tau
      if ((index===3 && offset===.29) || (index===1 && offset===.29)) continue
      const p=tangent(c,face)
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
  for(const c of towers) stair(m,c)
  for(const c of diagonals) ramp(m,c)
  const solid=m.shell.mount(group,'Fachada, escaleras y rampas',concreteMaterial())
  const steelwork=m.bars.mount(group,'Ménsulas, pasamanos y molinetes',new THREE.MeshLambertMaterial())
  solid.castShadow=steelwork.castShadow=true
  signs.mount(group,crest)
  group.traverse(o=>o.layers.set(1))
  parent.add(group)
  return [solid,steelwork]
}
