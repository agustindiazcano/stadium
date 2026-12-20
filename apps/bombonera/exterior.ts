import * as THREE from 'three'
import {concreteMaterial, Frames, Signs, Surfaces, texture} from '../../src/construction'
import {deck,flight,parapet,type Access,type Local} from '../../src/access'
import {arc,blue,boxY,end,gold,height,navy,outer,position,rear,tiers,yawAt,type Point} from './layout'
import {bluePaint, goldPaint, dark, iron, ivory, steel, strip, type Building} from './architecture'

const zinc=0x97a6ad, cobalt=0x133f7c, yellow=0xffb700, glass=0x355577
const yellowStairs={wall:yellow,tread:0xc79837,edge:gold,rail:iron}
const blueStairs={wall:cobalt,tread:0x485879,edge:blue,rail:steel}

// The south and north party walls end on Del Valle Iberlucea. Raking
// concrete fins follow each deck and carry the loads to the pavement.
// These end returns are also visible between the boxes and the terraces.
export function endWalls(b:Building) {
  const {bars,shell}=b
  for(const s of [0,end]) {
    const x=(depth:number)=>position(s,depth,0)[0]
    const sign=Math.sign(x(0))
    const from=sign*56.65, to=x(outer)
    const yAt=(d:number)=>{
      const i=d>=tiers[2].start?2:d>=tiers[1].start?1:0
      const front=tiers[i], back=rear(i)
      return front.base-.45+(back.y-front.base-.1)*(d-front.start)/(back.depth-front.start)
    }
    for(const [i,t] of tiers.entries()) {
      const start=t.start,stop=tiers[i+1]?.start??outer
      const parts=Math.ceil((stop-start)/3.1)
      const at=(k:number)=>start+(stop-start)*k/parts
      const y=(q:number)=>yAt(Math.min(q,stop-.0001))
      for(let k=0;k<parts;k++) {
        const d=at(k),D=at(k+1)
        const a=x(d),u=x(D)
        const panel=(X:number,H:number):Point=>[X,H,35.52]
        const base=i===2?13.18:0
        if(base) shell.quad(panel(a,0),panel(u,0),panel(u,base),panel(a,base),navy,.42,.82)
        shell.quad(panel(a,base),panel(u,base),panel(u,y(D)),panel(a,y(d)),i===1?cobalt:i===2?yellow:navy,.48,.8)
        if(i===2) shell.quad([a,22.5,35.57],[u,22.5,35.57],[u,y(D),35.57],[a,y(d),35.57],blue,.6,.84)
        bars.beam([a,-.14,35.77],[a,y(d),35.77],.41,blue,.72)
        if(i===2) {
          bars.beam([a,12.4,35.78],[a,23,35.78],.43,gold,.76)
          bars.beam([a,14.1,35.86],[u,19.1,35.86],.47,gold)
        }
        bars.beam([a,y(d)-.32,35.8],[u,y(D)-.32,35.8],.34,i===1?gold:blue)
      }
    }
    // Narrow galleries under the overhangs, including the side faces
    // that would otherwise leave a visible slit between pitched slabs.
    for(let tier=1;tier<3;tier++){
      const t=tiers[tier]
      const a=x(t.start), y0=yAt(t.start-.001)
      const color=tier===1?gold:blue
      bars.block([a,(y0+t.base)/2,35.39],[.48,t.base-y0,.86],color)
      shell.quad([a,y0,35.4],[a,y0,33.4],[a,t.base-.8,33.4],[a,t.base-.8,35.4],color,.4,.83)
    }
    const size=Math.abs(to-from)
    bars.block([(from+to)/2,2.37,36.14],[size,4.74,.89],navy)
    bars.block([(from+to)/2,4.91,36.59],[size,.37,1.91],blue)
    for(let k=0;k<6;k++) {
      const f=from+(to-from)*(k+.5)/6
      bars.block([f,2.09,36.62],[size/6-.39,4.14,.18],iron)
      for(let j=0;j<6;j++)bars.block([f,1.66+j*.43,36.75],[size/6-.47,.064,.074],cobalt)
    }
    const start=sign*57.04
    bars.block([start,3.65,36.33],[.39,7.3,1.76],navy)
    // Fill the wedge between the last radial bay and the street.
    const sEdge:Point=[to,0,35.41]
    shell.quad([to,-.2,36.74],sEdge,[to,height,35.42],[to,4.9,36.74],blue,.6,.97)
  }
}

// A frame tangent to the outside wall. Positive local x points to the
// right for someone looking at a gate from the street.
function local(s:number):Local {
  const angle=yawAt(s,outer)
  const [x,,z]=position(s,outer,0)
  const sin=Math.sin(angle),cos=Math.cos(angle)
  return (u,d,h)=>[x+cos*u+sin*d,h,z-sin*u+cos*d]
}

function entrances(m:Access,signs:Signs) {
  const {bars}=m
  // Locations around the perimeter follow the CABJ and AFA access plans.
  // The clear widths, canopy sizes and heights are reconstructed.
  const doors:[number,string][]=[
    [.37,'8'],[.92,'7'],[3.31,'6'],[3.89,'6 B'],[4.49,'5 B'],
    [4.99,'5'],[5.53,'4'],[6.12,'3'],[6.61,'2'],[7.05,'1'],
    [10.99,'20'],[11.35,'19'],[11.71,'18'],[12.17,'17'],[12.62,'16'],
    [13.08,'15'],[13.59,'14'],[14.38,'13'],[15.21,'12'],[17.28,'11 B'],[17.79,'11'],
  ]
  for(const [s,id] of doors){
    const p=local(s), angle=yawAt(s,outer)
    const front=1.33
    const box=(u:number,d:number,h:number,w:number,l:number,H:number,c:number)=>
      bars.block(p(u,d,h),[w,H,l],c,angle)
    box(0,.25,2.28,5.27,1.28,4.66,navy)
    deck(m,p,-2.92,2.92,-.4,2.11,4.97,blue)
    box(0,1.18,4.02,5.16,.22,1.22,navy)
    signs.add(p(-2.42,front,3.48),p(2.42,front,3.48),1.13,'PUERTA '+id)
    for(const u of [-2.55,2.55]) {
      box(u,1.17,2.29,.27,.48,4.68,cobalt)
      box(u,1.47,1.47,.21,.084,.71,gold)
      bars.beam(p(u,.9,3.52),p(u,2.04,4.71),.082,steel)
    }
    // Metal shutters, pedestrian gate and three waist-high turnstiles.
    for(let j=0;j<14;j++) box(0,1.05,.14+j*.239,4.71,.17,.225,j%3?0x254d7d:0x2f5889)
    for(let j=-1;j<=1;j++) {
      const u=j*1.36
      box(u,1.73,.5,.17,.58,1,iron)
      box(u,1.73,1.06,.22,.71,.15,zinc)
      bars.beam(p(u,1.74,1),p(u+.6,1.74,1),.043,zinc)
    }
  }
}

// Blue and gold access flights behind the exposed ribs. The full stair
// is built between adjacent platforms, including the inner return flight.
function galleries(m:Access) {
  const {shell,bars}=m
  const rail=arc(0,end,outer)
  const bays=64, width=rail.length/bays
  const edge=(i:number)=>rail.at(i*width)
  const backs=[12.35,16.02,19.69,23.36,26.76,30.16]
  const flightBays=[2,10,17,25,34,42,50,59]
  for(let i=0;i<bays;i++) {
    const a=edge(i), z=edge(i+1)
    const stair=flightBays.some(j=>i>=j&&i<j+3)
    const run=(d:number,y:number,D:number,Y:number,c:number,f=1,g=f)=>
      strip(shell,a,z,outer+d,y,outer+D,Y,c,f,g)
    run(-.74,-.18,-.74,12.39,cobalt,.55,.9)
    run(-.48,.3,-.48,.68,navy)
    run(-.57,5.12,-.57,5.38,blue)
    run(-.57,8.24,-.57,8.58,blue)
    run(-.49,11.67,-.49,12.17,gold)
    // Clerestories over the lower entrances, with deep reveals and mullions.
    for(const y of [6.27,9.34]){
      run(-.51,y,-.51,y+1.15,glass,.52,1)
      run(-.68,y,-.34,y,steel)
      run(-.54,y+1.15,-.18,y+1.22,ivory)
      for(let k=0;k<6;k++){
        const s=edge(i+k/6)
        bars.beam(position(s,outer-.42,y),position(s,outer-.42,y+1.16),.066,zinc)
      }
    }
    run(-4.76,12.07,-4.76,30.23,dark,.48,.25)
    run(-4.76,30.23,-.54,height-1.1,navy,.22,.64)
    run(-.54,height-1.1,-.54,height+.87,blue,.58,1)
    run(-.54,height+.87,.17,height+.87,cobalt)
    // The projecting yellow brackets end on a continuous transfer beam.
    for (const [h,k,tint] of [[-.18,12.42,cobalt],[12.24,23.38,yellow],[23.38,height+1.34,cobalt]]) {
      bars.beam(position(a,outer+.12,h),position(a,outer+.12,k),.44,tint,.83)
      if(h>0)bars.beam(position(a,outer-4.77,h),position(a,outer-4.77,Math.min(k-2,29.62)),.44,tint,.43)
    }
    for(const [j,h] of backs.entries()) {
      const color=j<4?yellow:cobalt
      const landing=j===0||j===3||j===5
      if(landing || !stair) {
        run(-4.76,h,-.19,h,0x696d71,.4,.7)
        run(-.19,h-.36,-4.76,h-.36,navy,.55,.22)
      }
      if(!stair || landing) {
        const parapetHeight=j===3?1.35:j===0?.28:.94
        run(-.19,h-.38,-.19,h+parapetHeight,color,.63,.98)
        run(-.19,h+parapetHeight,-.52,h+parapetHeight,color)
        run(-.52,h+parapetHeight,-.52,h,color,.9,.58)
        if(!stair && !landing) {
          bars.beam(position(a,outer-.26,h+1.28),position(z,outer-.26,h+1.28),.056,steel)
          for(const f of [.25,.5,.75]) {
            const e=edge(i+f)
            bars.beam(position(e,outer-.26,h+.9),position(e,outer-.26,h+1.31),.045,steel)
          }
        }
      }
    }
    if(!stair) {
      bars.beam(position(a,outer-3.22,12.5),position(a,outer+.13,18.75),.63,yellow,.86)
      bars.beam(position(a,outer-3.19,24.47),position(a,outer+.04,29.77),.57,blue,.74)
    }
    bars.beam(position(a,outer+.05,height+.61),position(z,outer+.05,height+.61),.21,blue)
  }
  for(const [index,j] of flightBays.entries()) {
    const mid=width*(j+1.5), half=width*1.5-.54, tip=half-2.8
    const p:Local=(x,d,y)=>position(rail.at(mid-x),outer+d,y)
    for(let k=0;k<backs.length-1;k++){
      const low=backs[k],high=backs[k+1],sign=(index+k)%2===0?1:-1
      const paint=k<3?yellowStairs:blueStairs
      const x=sign*tip
      flight(m,p,-x,x,-2.36,-.47,low,high,paint)
      flight(m,p,x,-x,-4.47,-2.58,low,high,paint,-1)
      for(const side of [-1,1]) {
        const a=side*tip,b=side*half
        deck(m,p,a,b,-4.5,-.47,low,paint.tread,.37)
        parapet(m,p,[a,-.47,low],[b,-.47,low],paint)
      }
    }
  }
}

// A glazed entrance opening onto Brandsen. The mullions, metal canopy
// and name board are separate geometry, so the shadows track the sun.
function brandsen(m:Access, group:THREE.Group, crest:HTMLImageElement) {
  const {bars,shell}=m
  const angle=yawAt(2.18,outer),p=local(2.18)
  const box=(x:number,d:number,y:number,w:number,l:number,h:number,c:number)=>
    bars.block(p(x,d,y),[w,h,l],c,angle)
  const surface=new Surfaces()
  const panels=14
  deck(m,p,-14.5,14.5,-.42,3.05,12.04,navy,.6)
  deck(m,p,-14.4,14.4,.14,5.26,4.66,blue,.42)
  for(const side of [-1,1]) {
    box(side*14.21,1.35,5.91,.44,3.44,11.97,blue)
    box(side*14.18,3.11,6.01,.14,.15,11.98,gold)
  }
  for(let i=0;i<=panels;i++) {
    const x=2*(i-panels/2)
    if(i<panels) {
      const c=i%4===0?0x395b78:0x234262
      shell.quad(p(x,2.62,-.08),p(x+2,2.62,-.08),p(x+2,2.62,11.76),p(x,2.62,11.76),c,.46,1)
      box(x+1,2.74,1.9,1.9,.12,3.71,0x162533)
      box(x+.23,2.87,1.4,.048,.09,1.51,zinc)
    }
    box(x,2.77,5.87,.083,.2,11.8,steel)
    if(i%4===1) box(x,4.86,2.1,.21,.29,4.31,navy)
  }
  for(const y of [.22,3.83,5.18,7.34,9.42,11.48])box(0,2.83,y,28,.14,.099,steel)
  box(0,5.19,4.31,28.79,.18,.69,navy)
  box(0,5.33,4.65,28.92,.12,.15,gold)
  const map=texture(2048,256,g=>{
    g.fillStyle='#092954';g.fillRect(0,0,2048,256)
    g.drawImage(crest,38,18,185,220)
    g.font='800 171px "Barlow Condensed",sans-serif'
    g.textBaseline='middle'
    g.fillStyle='#f7f5e7'
    g.fillText('CLUB ATLÉTICO',281,135,839)
    g.fillStyle=goldPaint
    g.fillText('BOCA JUNIORS',1162,135,840)
  })
  surface.quad(p(-13.1,3.15,6.53),p(13.1,3.15,6.53),p(13.1,3.15,9.81),p(-13.1,3.15,9.81),0xffffff,1,1,[0,0,1,1])
  surface.mount(group,'Ingreso de Brandsen 805',new THREE.MeshLambertMaterial({map,side:THREE.DoubleSide}))
}

// The street face of the preferential seats is a narrow building, flush
// with the pavement. Frame the circulation glazing between the box levels.
function delValle(m:Access,group:THREE.Group, signs:Signs,crest:HTMLImageElement) {
  const {bars,shell}=m
  const rear=45.33
  const box=(x:number,z:number,y:number,w:number,d:number,h:number,c:number)=>bars.block([x,y,z],[w,h,d],c)
  box(0,44.97,3.57,113.89,.61,7.37,cobalt)
  box(0,45.18,15.77,96.67,.27,17.65,blue)
  for(const s of [-1,1]){
    const x=s*52.65
    for (const level of [6.7,11.13,15.46,19.84,24.18]) {
      box(x,rear,level,8.63,.34,1.03,navy)
      box(x,rear+.18,level+.48,8.74,.12,.12,gold)
      for(let j=0;j<4;j++) box(x,rear,level+j*.33+1.69,6.41,.14,.22,glass)
    }
    const p:Local=(u,d,y)=>[x+u,y,rear+d]
    deck(m,p,-4.39,4.39,-.32,1.12,4.75,navy)
    for (const i of [-1,1]){
      const a=x+i*2.12
      const panel=s<0?'9':'10'
      const code=i*s>0?panel+' B':panel
      box(a,rear+.03,1.65,3.95,.18,3.31,dark)
      signs.add([a-1.97,3.43,rear+.19],[a+1.97,3.43,rear+.19],.91,'PUERTA '+code)
      for(let j=0;j<14;j++)box(a-1.83+j*.28,rear+.2,1.61,.055,.085,3.22,cobalt)
    }
    for (const u of [x-4.27,x+4.27]) box(u,rear,13.97,.24,.31,28.08,navy)
  }
  for(let j=0;j<4;j++){
    const y=boxY(j)
    box(0,rear+.07,y-.39,96.61,.31,.64,cobalt)
    box(0,rear+.23,y-.62,96.62,.12,.16,navy)
    box(0,rear+.14,y+2.37,96.34,.16,.97,0x213c5b)
    for(let k=-24;k<=24;k++) {
      box(k*1.993,rear+.28,y+2.37,.086,.11,.98,zinc)
      if(k%6===0) {
        box(k*1.993,rear+.32,y+1.75,1.87,.19,3.94,glass)
        for(const side of [-1,1])box(k*1.993+side*.93,rear+.47,y+1.73,.084,.15,4.08,steel)
        box(k*1.993,rear+.47,y+2.35,1.83,.16,.064,zinc)
      }
    }
  }
  box(0,rear+.17,24.05,96.6,.51,.76,navy)
  box(0,rear+.29,24.51,96.57,.56,.19,gold)
  // Abstract bands evoke the neighbourhood's painted walls.
  for(let i=0;i<24;i++) {
    const x=i*4-48
    const col=[0x125898,0x0d3769,0x236bad,0x122a53][(i*7)%4]
    const y=1.2+1.1*Math.sin(i*.7)
    const Y=1.2+1.1*Math.sin((i+1)*.7)
    shell.quad([x,y,45.41],[x+4,Y,45.41],[x+4,5.28,45.41],[x,5.28,45.41],col)
    shell.quad([x,y,45.46],[x+4,Y,45.46],[x+4,Y+.55,45.46],[x,y+.55,45.46],yellow)
  }
  const map=texture(2048,256,g=>{
    g.fillStyle=bluePaint;g.fillRect(0,0,2048,256)
    for(const x of [24,1835]) g.drawImage(crest,x,20,181,216)
    g.textAlign='center';g.textBaseline='middle'
    g.fillStyle=goldPaint
    g.font='800 192px "Barlow Condensed",sans-serif'
    g.fillText('L A   B O M B O N E R A',1024,136,1505)
  })
  const name=new THREE.Mesh(new THREE.PlaneGeometry(34,4.25),new THREE.MeshLambertMaterial({map}))
  name.name='Del Valle Iberlucea · La Bombonera'
  name.position.set(0,14.29,rear+.62)
  group.add(name)
}

export function exterior(parent:THREE.Group,crest:HTMLImageElement) {
  const group=new THREE.Group()
  group.name='La Bombonera · Fachadas'
  const m={shell:new Surfaces(),bars:new Frames()}
  const signs=new Signs(bluePaint,'#fff',goldPaint)
  galleries(m)
  entrances(m,signs)
  brandsen(m,group,crest)
  delValle(m,group,signs,crest)
  signs.mount(group,crest)
  const walls=m.shell.mount(group,'Fachadas y circulaciones',concreteMaterial())
  const frames=m.bars.mount(group,'Ménsulas, ventanales y accesos',new THREE.MeshLambertMaterial())
  walls.castShadow=frames.castShadow=true
  group.traverse(o=>o.layers.set(1))
  parent.add(group)
  return [walls,frames]
}
