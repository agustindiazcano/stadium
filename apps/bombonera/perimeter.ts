import * as THREE from 'three'
import {Frames, Surfaces, texture} from '../../src/construction'
import {signCycle} from '../../src/signs'
import {blue, gold, navy, type Point} from './layout'
import {bluePaint, goldPaint, dark, steel, ivory, laminatedGlass, iron} from './architecture'

type BenchSeat={at:THREE.Vector3,eye:THREE.Vector3,label:string}
export const benchSeats:BenchSeat[]=[]

export function messageBoard(crest:HTMLImageElement) {
  const texts=['BOCA JUNIORS','LA BOMBONERA','1905','XENEIZE']
  const map=texture(2048,512,g=>{
    g.textAlign='center'; g.textBaseline='middle'
    for(const [i,text] of texts.entries()) {
      const y=(3-i)*128
      g.fillStyle=i%2?goldPaint:bluePaint
      g.fillRect(0,y,2048,128)
      g.fillStyle=i%2?bluePaint:goldPaint
      g.font='800 94px "Barlow Condensed",sans-serif'
      for(let j=0;j<3;j++){
        const x=(j+.5)*2048/3
        g.fillText(text,x,y+66,480)
        g.drawImage(crest,x-326,y+18,77,92)
        for(let n=0;n<3;n++) g.fillRect(x+264,y+35+n*23,39,10)
      }
    }
  })
  map.repeat.y=.25
  return map
}

export function createPerimeter(parent:THREE.Object3D,crest:HTMLImageElement) {
  const group=new THREE.Group(), frames=new Frames(), glass=new Surfaces()
  group.name='Campo · perímetro y bancos'
  parent.add(group)
  benchSeats.length=0
  // Apron between the procedural turf and the concrete edge of the stands.
  frames.block([0,-.105,0],[122,.12,87],0x235a32)
  const panels=new Surfaces(), map=messageBoard(crest), cycle=signCycle()
  function panel(a:Point,b:Point) {
    const length=Math.hypot(a[0]-b[0],a[2]-b[2])
    panels.quad(a,b,[b[0],.87,b[2]],[a[0],.87,a[2]],0xffffff,1,1,[0,.009,length/18,.991])
    const angle=Math.atan2(a[2]-b[2],b[0]-a[0])
    frames.block([(a[0]+b[0])/2-Math.sin(angle)*.11,.44,(a[2]+b[2])/2-Math.cos(angle)*.11],[length,.9,.16],iron,angle)
  }
  const points:Point[]=[
    [-56.89,.02,26],[-56.89,.02,-25],[-54.52,.02,-34.85],[-41.1,.02,-37.7],
    [41.1,.02,-37.7],[54.52,.02,-34.85],[57.3,.02,-25],[57.3,.02,26],
  ]
  for(let i=0;i+1<points.length;i++) panel(points[i],points[i+1])
  const board=new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide})
  panels.mount(group,'Carteles LED de campo',board)
  for(const side of [-1,1]) {
    for(let j=0;j<19;j++) {
      const x=side*(7.6+j*.626)
      frames.block([x,.22,37.01],[.16,.46,.32],iron)
      frames.block([x,.47,36.91],[.55,.14,.53],blue)
      frames.block([x,.83,37.15],[.53,.84,.146],navy,0,.08)
      frames.block([x,1.26,37.2],[.44,.26,.18],blue)
      frames.block([x,1.16,37.075],[.45,.09,.033],gold)
      for(const s of [-1,1]) frames.block([x+.26*s,.81,36.94],[.044,.12,.39],iron)
      benchSeats.push({label:'Banco de suplentes · '+(side>0?'Norte':'Sur')+' · Asiento '+(j+1),
        at:new THREE.Vector3(x,.44,36.94),eye:new THREE.Vector3(x,1.2,36.88)})
    }
    const middle=side*13.235
    frames.block([middle,.07,36.92],[12.64,.115,1.21],dark)
    frames.block([middle,1.94,37.05],[12.76,.117,1.52],blue)
    frames.block([middle,1.916,36.277],[12.77,.06,.032],gold)
    frames.block([middle,1,37.61],[12.68,1.92,.085],navy)
    for(const s of [-1,1]) {
      const x=middle+6.31*s
      frames.beam([x,0,36.64],[x,1.89,36.32],.072,steel)
      glass.quad([x,0,36.64],[x,0,37.59],[x,1.89,37.59],[x,1.89,36.32],0xffffff)
    }
    // Technical area dashes and the two corner TV cameras.
    for(let i=0;i<28;i++) frames.block([middle-6.84+i*.51,.018,35.42],[.255,.018,.044],ivory)
    for(const end of [-1,1]){
      const x=side*53.4,z=end*32.04
      for(let i=0;i<3;i++) {
        const a=i*Math.PI*2/3
        frames.beam([x+.51*Math.cos(a),0,z+.51*Math.sin(a)],[x,1.29,z],.041,iron)
      }
      frames.block([x,1.47,z],[.47,.41,.88],dark,-side*end*.8)
      frames.block([x-side*.27,1.47,z-end*.27],[.32,.31,.42],iron,-side*end*.8)
    }
    if(side<0) panel([-22,.02,35.98],[-48,.02,35.98])
    else panel([48,.02,35.98],[22,.02,35.98])
  }

  // The passage under the straight stand opens directly onto the pitch.
  frames.block([0,.04,40.4],[3.4,.07,8.47],0x134579)
  frames.block([0,2.365,40.85],[3.32,.21,8.3],navy)
  frames.block([0,1.27,44.72],[3.32,2.58,.1],blue)
  for(const side of [-1,1]){
    frames.block([side*1.5,1.14,40.79],[.145,2.48,8.15],blue)
    frames.block([side*1.418,1.12,40.79],[.055,.4,8.15],gold)
    frames.block([side*1.38,.88,40.79],[.07,.075,8.15],steel)
    frames.block([side*1.4,2.18,40.79],[.1,.11,8.15],ivory)
    for(let i=0;i<=5;i++) frames.block([side*1.36,1.14,36.8+1.55*i],[.065,2.28,.07],navy)
  }
  for(let j=0;j<5;j++) frames.block([0,2.23,37.27+j*1.48],[1.58,.055,.19],0xfffade)
  frames.mount(group,'Bancos de suplentes, manga y cámaras',new THREE.MeshLambertMaterial())
  glass.mount(group,'Laterales de los bancos',laminatedGlass())
  return {
    setTime(mode:number){board.color.setScalar([.89,1,1.17][mode])},
    tick(t:number){map.offset.y=cycle.offset(t)*.25},
  }
}
