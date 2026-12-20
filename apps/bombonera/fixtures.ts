import * as THREE from 'three'
import {Frames,Surfaces,texture} from '../../src/construction'
import {signCycle} from '../../src/signs'
import {boxY, position, height, outer, yawAt, gold, blue, navy, PI, type Point} from './layout'
import {dark, iron, steel, ivory, bluePaint, goldPaint, strip} from './architecture'
import {messageBoard} from './perimeter'

function screens(parent:THREE.Group,bars:Frames,crest:HTMLImageElement) {
  const map=texture(2048,1024,g=>{
    g.fillStyle='#082453';g.fillRect(0,0,2048,1024)
    for(let i=0;i<20;i++){
      g.fillStyle=`rgba(43,136,226,${.03+i*.009})`
      g.beginPath();g.moveTo(i*116,0);g.lineTo(i*116-550,1024);g.lineTo(i*116-410,1024);g.lineTo(i*116+140,0);g.fill()
    }
    g.fillStyle=goldPaint
    g.fillRect(0,435,2048,155)
    g.drawImage(crest,665,80,718,852)
    g.fillStyle=bluePaint;g.textAlign='center';g.textBaseline='middle'
    g.font='800 96px "Barlow Condensed"'
    g.fillText('BOCA',345,515);g.fillText('JUNIORS',1703,515)
    g.fillStyle='rgba(6,8,18,.22)'
    for(let j=0;j<1024;j+=5) g.fillRect(0,j,2048,1)
  })
  const face=new THREE.MeshBasicMaterial({map})
  const title=texture(2048,512,g=>{
    g.fillStyle=bluePaint;g.fillRect(0,0,2048,512)
    g.fillStyle='#f8f5df';g.font='700 156px "Barlow Condensed"'
    g.textAlign='center';g.fillText('C L U B   A T L É T I C O',1024,169,1850)
    g.fillStyle=goldPaint;g.font='800 343px "Barlow Condensed"'
    g.fillText('BOCA JUNIORS',1024,462,1920)
  })
  const sign=new THREE.MeshBasicMaterial({map:title})
  const panel=(w:number,h:number,p:Point,yaw:number,m:THREE.Material,name:string)=>{
    const screen=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m)
    screen.rotation.y=yaw
    screen.position.set(...p);screen.name=name
    parent.add(screen)
  }
  // The main screen rises above Norte. The two smaller ones are on the
  // towers at either end of the boxes rather than on the south terrace.
  const x=96.4,y=height+8.32
  bars.block([x,y,0],[1.6,9.43,21.05],dark)
  bars.block([x,y-5.76,0],[1.5,3.57,18.94],navy)
  panel(20.5,8.85,[x-.83,y,0],-PI/2,face,'Pantalla Norte')
  panel(18.52,3.41,[x-.81,y-5.77,0],-PI/2,sign,'Club Atlético Boca Juniors')
  panel(19.84,8.72,[x+.84,y,0],PI/2,face,'Dorso de pantalla Norte')
  for (const side of [-1,1]) {
    bars.block([x+1.5,height+3,side*7.8],[1.4,19,1.12],navy)
    bars.beam([x+1.4,height+11,side*7.8],[x+1.4,height-3,-side*7.8],.37,steel)
    bars.block([side*52.64,25.82,36.49],[9.1,4.67,.33],dark)
    panel(8.83,4.4,[side*52.64,25.82,36.29],PI,face,side>0?'Pantalla TN':'Pantalla TS')
  }
  return {face,sign}
}

function flags(group:THREE.Group,bars:Frames) {
  const cloth=new Surfaces()
  for (const x of [-36,-12,12,36]){
    const y=boxY(3)+3.87
    bars.beam([x,y,38.7],[x,y+5,38.7],.068,steel)
    const arg=x===-12 || x===36
    for(let i=0;i<14;i++) {
      const point=(n:number,j:number):Point=>{
        const t=n/14
        return [x+2.31*t,y+4.98-.46*j-.29*t+.13*t*Math.sin(9*t+j*.29),38.7+.25*Math.sin(10*t+j*.12)]
      }
      for(let j=0;j<3;j++) cloth.quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),
        arg?(j===1?0xffffff:0x79bbf4):(j===1?gold:blue))
    }
  }
  cloth.mount(group,'Banderas del techo',new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}))
}

export function createFixtures(parent:THREE.Object3D,crest:HTMLImageElement) {
  const group=new THREE.Group(),bars=new Frames(),bulbs=new Frames()
  group.name='Iluminación, pantallas y cartelería'
  parent.add(group)
  const {face,sign}=screens(group,bars,crest)
  flags(group,bars)
  const boards=new Surfaces()
  const map=messageBoard(crest)
  const cycle=signCycle()
  // Long straight ribbons frame the preferred stand. Only the face of the
  // upper cantilever carries a ribbon, leaving the yellow landing exposed.
  for(const [y,z,h] of [[2.29,37.5,.72],[6.46,37.85,.92],[10.84,37.85,.68]]) {
    boards.quad([48,y,z],[-48,y,z],[-48,y+h,z],[48,y+h,z],0xffffff,1,1,[0,.01,5,.99])
  }
  strip(boards,.02,17.98,17.68,21.49,17.68,22.27,0xffffff,1,1,19)
  const advertising=new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide})
  boards.mount(group,'Frentes LED',advertising)

  const floodlights:THREE.SpotLight[]=[]
  function flood(p:Point) {
    const lamp=new THREE.SpotLight(0xf1f5ff,0,0,.82,.78,0)
    lamp.position.set(...p)
    lamp.target.position.set(p[0]*.27,0,-p[2]*.28)
    group.add(lamp,lamp.target)
    floodlights.push(lamp)
  }
  // Truss and rectangular banks. One fixed light per coverage area, never
  // a dynamic light per lamp. The white faces alone pass the bloom cutoff.
  for(const t of [.84,3.38,5.72,7.07,8.14,9.86,10.93,12.28,14.62,17.16]) {
    const angle=yawAt(t,outer)
    const [x,,z]=position(t,outer-1,0)
    const bank=height+4.25
    const local=(u:number,y:number,v:number):Point=>[x+u*Math.cos(angle)+v*Math.sin(angle),y,z-u*Math.sin(angle)+v*Math.cos(angle)]
    for(const s of [-1,1]){
      bars.beam(local(s*2.98,height,.38),local(s*2.98,bank+1.17,.38),.13,steel)
      bars.beam(local(s*2.98,height+1,1.62),local(s*2.98,bank,.38),.1,iron)
      bars.beam(local(s*2.98,height+1.27,.38),local(-s*2.98,bank-.91,.38),.069,steel)
    }
    for(let i=-1;i<=1;i++) {
      bars.block(local(0,bank+i*.74,.33),[7.5,.085,.14],steel,angle)
      for(let j=-5;j<=5;j++){
        bulbs.block(local(j*.685,bank+i*.74,-.17),[.51,.48,.09],ivory,angle,-.38)
        bars.block(local(j*.685,bank+i*.74,.045),[.59,.56,.33],iron,angle,-.38)
      }
    }
  }
  const roof=boxY(3)+4.99
  for (let j=-36;j<=36;j++){
    const x=j*1.3
    bars.block([x,roof,37.17],[.74,.53,.46],iron,0,.42)
    bulbs.block([x,roof-.1,36.91],[.62,.42,.095],ivory,0,.42)
  }
  for (const x of [-43,0,43]) {
    flood([x,40,-72])
    flood([x,27,36.6])
  }
  bars.mount(group,'Cerchas, mástiles y pantallas',new THREE.MeshLambertMaterial())
  const lamps=new THREE.MeshBasicMaterial()
  bulbs.mount(group,'Reflectores',lamps)
  function setTime(mode:number) {
    for(const lamp of floodlights) lamp.intensity=[0,.34,1.14][mode]
    lamps.color.setScalar(mode===0?.85:6)
    advertising.color.setScalar([.78,.9,1.15][mode])
    face.color.setScalar([.8,1,1.4][mode])
    sign.color.setScalar([.8,.9,1.07][mode])
  }
  function tick(t:number){map.offset.y=cycle.offset(t)*.25;return cycle.moving(t)}
  return Object.assign(setTime,{tick,wait:cycle.wait})
}
