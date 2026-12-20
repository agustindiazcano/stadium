import * as THREE from 'three'
import {texture} from '../../src/construction'
import {boxCount, boxFront, boxWidth, boxY, prefY, prefZ, gold, navy, blue, type Point} from './layout'
import {Building,chair,iron,steel,ivory,dark} from './architecture'

export function eastStand(b:Building,group:THREE.Group,crest:HTMLImageElement) {
  const {bars,shell,windows}=b
  function block(x:number,y:number,z:number,w:number,h:number,d:number,c:number) {
    bars.block([x,y,z],[w,h,d],c)
  }
  // Make actual slabs, not paper-thin treads. They also separate the
  // pickable seats on the overhanging floors at the same x,z.
  function slab(x:number,y:number,z:number,w:number,d:number,h:number,c:number) {
    const a=x-w/2,u=x+w/2,f=z-d/2,r=z+d/2
    shell.quad([u,y,f],[a,y,f],[a,y,r],[u,y,r],c)
    shell.quad([u,y-h,f],[a,y-h,f],[a,y,f],[u,y,f],c,.8,1)
    shell.quad([a,y-h,f],[u,y-h,f],[u,y-h,r],[a,y-h,r],c,.72,.47)
    for(const s of [a,u]) shell.quad([s,y-h,f],[s,y-h,r],[s,y,r],[s,y,f],c)
  }
  function rail(x:number,y:number,z:number,w:number,glass=true) {
    block(x,y+.89,z,w,.044,.054,steel)
    block(x,y+.18,z,w,.08,.085,iron)
    if(glass) windows.quad([x+w/2,y+.18,z],[x-w/2,y+.18,z],[x-w/2,y+.89,z],[x+w/2,y+.89,z],0xffffff)
    else for(const h of [.4,.63]) block(x,y+h,z,w,.024,.03,steel)
    const n=Math.ceil(w/1.85)
    for(let i=0;i<=n;i++) block(x-w/2+i*w/n,y+.45,z,.048,.9,.05,steel)
  }

  // Pitch-side galleries, player entrance and 7 rows of preferencial.
  for(const side of [-1,1]) {
    block(side*25.8,1.35,42.95,48.7,2.7,.34,dark)
    for(let j=0;j<10;j++) {
      const x=side*(2.4+4.97*j)
      block(x,1.36,38.36,.29,2.7,.4,blue)
      block(x+side*2.45,1.16,39.78,4.55,2.32,.13,0x102737)
      block(x+side*2.45,.4,38.74,4.53,.8,.12,navy)
      block(x+side*2.45,2.13,39.48,3.5,.065,.12,ivory)
    }
  }
  for(let r=0;r<=6;r++) {
    const y=prefY(r),z=prefZ(r)
    slab(0,y,z+.3825,101.4,.765,r?.36:.48,blue)
    for(const side of [-1,1]) {
      for (const j of [1,2,3]){
        const x=side*(.224+j*(30*.508+.72)-.36)
        if (r<6) block(x,y+.077,z+.57,.65,.154,.39,gold)
      }
    }
  }
  rail(0,prefY(0),prefZ(0)-.06,100)
  slab(0,prefY(6),44,101.4,2.05,.32,blue)
  block(0,5.95,44.8,100,2.19,.36,navy)
  for(const side of [-1,1]) {
    block(side*43,prefY(6)-.038,42.92,12,.08,1.3,0x23548e)
    b.marker([side*43+.75,5.18,44.59],[side*43-.75,5.18,44.59],.74,side<0?'PMR':'NORTE')
  }

  // The glazed VIP level is underneath three tiers of open boxes.
  for(let floor=0;floor<4;floor++) {
    const y=boxY(floor),d=boxFront, count=boxCount(floor), w=boxWidth(floor)
    slab(0,y,41.56,96.65,7.02,.41,navy)
    slab(0,y+.34,42.15,96.6,5.7,.34,0x3f536b)
    block(0,y-.49,d+.03,96.6,.53,.17,blue)
    block(0,y-.76,d+.02,96.6,.07,.2,ivory)
    block(0,y+2.2,44.94,96.55,3.75,.33,navy)
    for(const side of [-1,1]) {
      for(let j=0;j<count;j++) {
        const x=side*(j+.5)*w,edge=side*(j+1)*w
        const post=j%4===3 || j===count-1
        // Partitions stop below eye height, and the load bearing columns
        // are set back from the front row to leave the lateral view open.
        block(edge,y+.54,d+1.42,.053,1.08,2.77,0xb2b3a3)
        block(edge,y+1.11,d+1.42,.063,.07,2.77,ivory)
        if(post) block(edge,y+2.05,d+2.85,.22,4.08,.27,0xc9c8b9)
        block(x,y+1.97,43.68,w-.04,2.78,.18,j%4 ? 0x172937:0x2d4456)
        block(edge,y+2.12,43.43,.09,3.86,.18,ivory)
        block(x,y+3.71,41.86,w*.73,.072,.19,0xfff4c1)
        block(edge,y+.48,d+.05,.06,.94,.07,ivory)
        if (j%2===0) b.marker([x+.32,y+.31,d-.015],[x-.32,y+.31,d-.015],.31,String(j+1))
        if (floor===0) {
          block(edge,y+2.15,d+.13,.083,3.94,.089,steel)
          block(x,y+3.45,d+.13,w,.083,.12,steel)
          windows.quad([x+w/2,y,d+.13],[x-w/2,y,d+.13],[x-w/2,y+3.94,d+.13],[x+w/2,y+3.94,d+.13],0xffffff)
        }
      }
    }
    rail(0,y,d-.06,96.25,floor!==0)
    block(0,y+3.44,38.53,96.62,.39,1.32,0xc1bfb5)
  }
  const roof=boxY(3)+3.87
  slab(0,roof,41.06,98,8.57,.46,ivory)
  block(0,roof+.26,36.93,98,.66,.34,navy)
  block(0,roof+.64,36.93,98,.1,.39,gold)
  // White metal canopy with raised seams, visible from the aerial camera.
  for(let i=-48;i<=48;i+=2) block(i,roof+.09,41.4,.06,.2,7.8,0xc1c9c9)
  for(let i=-42;i<=42;i+=6) block(i,roof+.61,43.66,3,.99,1.45,0xaeb4b1)

  const signMap=texture(512,1024,g=>{
    g.fillStyle='#092e65';g.fillRect(0,0,512,1024)
    g.drawImage(crest,78,76,356,423)
    g.textAlign='center'
    g.fillStyle='#ffcc27';g.font='800 158px "Barlow Condensed"'
    g.fillText('1905',256,715)
    g.fillRect(0,826,512,85)
  })
  const signMaterial=new THREE.MeshLambertMaterial({map:signMap})
  for(const side of [-1,1]) {
    const x=side*52.64
    // The tower cantilevers above the end seats. Its core narrows at
    // street level so rows 0–5 can reach both ends of Preferencial.
    const base = side*53.94
    block(x,15.9,43.82,8.94,18.6,2.9,navy)
    block(base,3.3,41.18,6.24,6.6,8.18,navy)
    block(base,2.11,36.96,6.23,4.1,.24,0x173756)
    block(base,2.03,36.75,5.06,4.07,.15,dark)
    b.marker([base+.68,3.02,36.62],[base-.68,3.02,36.62],.66,side>0?'TN':'TS')
    for(let j=0;j<5;j++){
      const y=boxY(3)+(j-4)*3.35
      const width=j?8.52:5.25
      const front=j?36.59:38.84
      slab(x,y,front+2.64,width,5.28,.28,ivory)
      block(x,y-.25,front+.04,width,.48,.22,blue)
      block(x,y+1.49,41.75,width,3.02,.25,dark)
      for(let i=-2;i<=2;i++){
        const u=x+width*i/4
        block(u,y+1.5,front+2.78,.13,3.02,.15,steel)
      }
      rail(x,y,front,width,false)
      b.marker([x+.64,y+.23,front-.035],[x-.64,y+.23,front-.035],.59,(side>0?'TN':'TS')+(j+1))
      if(side===1 && j===4) {
        for(const k of [-3,-2,-1,1,2,3]) chair(bars,[x+k*1.04,y,front+2.26],0,'Torre Norte',k+4)
      } else {
        for(let k=-4;k<=4;k++) {
          const v=x+k*width/10
          block(v,y+.39,front+1.25,.45,.46,.48,blue)
          block(v,y+.76,front+1.47,.44,.62,.1,blue)
        }
      }
    }
    for(const edge of [-1,1]) block(x+edge*4.36,15.04,40.32,.31,16.8,7.83,blue)
    block(x,23.46,40.31,9,.42,7.8,ivory)
    block(x,25.76,40.3,8.96,4.69,7.51,blue)
    const mural=new THREE.Mesh(new THREE.PlaneGeometry(6.65,13.3),signMaterial)
    mural.position.set(x+side*4.57,15.75,40.65)
    mural.rotation.y=side*Math.PI/2
    mural.name='Torre · Escudo'
    group.add(mural)
    // Three-legged steel lattice mast with a taper above the tower screen.
    const leg=(j:number,h:number):Point=>{
      const a=2*Math.PI*j/3, r=1.19*(1-h/25)+.04
      return [x+Math.sin(a)*r,28+h,41+Math.cos(a)*r]
    }
    for(let k=0;k<3;k++) for(let m=0;m<12;m++){
      const low=leg(k,m*2),high=leg(k,m*2+2)
      bars.beam(low,high,.082,steel)
      bars.beam(low,leg(k+1,m*2),.061,iron)
      bars.beam(low,leg(k+1,m*2+2),.05,steel)
      bars.beam(high,leg(k+1,m*2),.046,steel)
    }
    bars.beam([x,51,41],[x,55.4,41],.085,steel)
  }
}
