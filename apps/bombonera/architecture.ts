import * as THREE from 'three'
import {Frames, Surfaces, concreteMaterial, texture} from '../../src/construction'
import {position, arc, type Point} from './layout'

export const iron = 0x23344c
export const ivory = 0xe9e6ce
export const dark = 0x081623
export const steel = 0x99abbd
export const bluePaint = '#063979', goldPaint = '#ffca19'

export function laminatedGlass() {
  return new THREE.MeshPhongMaterial({
    color:0x95c2db, specular:0x889aa6, transparent:true, opacity:.16, shininess:48,
    side:THREE.DoubleSide, depthWrite:false, forceSinglePass:true,
  })
}

export function meshFence() {
  const map=texture(64,64,g=>{
    g.clearRect(0,0,64,64)
    g.strokeStyle='#2c3440'
    g.lineWidth=2.2
    g.beginPath()
    g.moveTo(0,0);g.lineTo(64,64);g.moveTo(64,0);g.lineTo(0,64)
    g.stroke()
  })
  return new THREE.MeshLambertMaterial({
    map,side:THREE.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,opacity:.72,
  })
}

// Structural shells, glass and small profiles stay batched by material,
// including on the two narrow ends. No individual mesh per seat or rail.
export class Building {
  shell = new Surfaces()
  windows = new Surfaces()
  bars = new Frames()
  wire = new Surfaces()
  labels = new Surfaces()
  // The atlas keeps the numbering and legends legible close to each portal.
  private captions: string[]=[]
  marker(a:Point,b:Point,h:number,text:string) {
    if (!this.captions.includes(text)) this.captions.push(text)
    const i=this.captions.indexOf(text)
    const x=(i%8)/8,y=1-(Math.floor(i/8)+1)/8
    this.labels.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,1,1,[x,y,x+.125,y+.125])
  }
  mount(group:THREE.Group) {
    const structure=this.shell.mount(group,'Hormigón · Bandejas y palcos',concreteMaterial())
    structure.castShadow=true
    const frames=this.bars.mount(group,'Estructura, escaleras y barandas',new THREE.MeshLambertMaterial())
    this.windows.mount(group,'Cristales de los palcos',laminatedGlass())
    this.wire.mount(group,'Tejido de protección',meshFence())
    const map=texture(2048,1024,g=>{
      this.captions.forEach((caption,i)=>{
        const x=(i%8)*256, y=Math.floor(i/8)*128
        g.fillStyle=bluePaint; g.fillRect(x,y,256,128)
        g.fillStyle=goldPaint; g.fillRect(x+6,y+6,244,116)
        g.fillStyle=bluePaint; g.fillRect(x+10,y+10,236,108)
        g.textAlign='center'; g.textBaseline='middle'
        g.font='800 84px "Barlow Condensed",sans-serif'
        g.fillStyle='#fff'
        g.fillText(caption,x+128,y+65,215)
      })
    })
    const plaques=this.labels.mount(group,'Sectores y accesos',new THREE.MeshLambertMaterial({map,side:THREE.DoubleSide}))
    return [structure,frames,plaques]
  }
}

// A quad strip follows two rows of arbitrary depth and height.
export function strip(surface:Surfaces,a:number,b:number,d:number,y:number,D:number,Y:number,
  color:number,front=1,back=front,repeat=0) {
  const n=Math.max(1,Math.ceil((b-a)*7))
  let p=position(a,d,y),q=position(a,D,Y)
  for(let j=1;j<=n;j++) {
    const t=a+(b-a)*j/n
    const u=position(t,d,y),v=position(t,D,Y)
    surface.quad(p,u,v,q,color,front,back,repeat ? [(j-1)/n*repeat,0,j/n*repeat,1] : undefined)
    p=u; q=v
  }
}

export function barrier(building:Building,a:number,b:number,d:number,y:number,h:number,
  color:number,kind:'wire'|'rail'|'glass'='rail',spacing=2.4) {
  const {bars,windows,wire}=building
  const curve=arc(a,b,d), n=Math.max(1,Math.ceil(curve.length/spacing))
  let prev=position(a,d,y),top=position(a,d,y+h)
  for(let i=0;i<=n;i++) {
    const s=curve.at(curve.length*i/n),p=position(s,d,y),q=position(s,d,y+h)
    bars.beam(p,q,kind==='wire'?.068:.039,color)
    if(i) {
      bars.beam(top,q,.048,color)
      if(kind==='wire') wire.quad(prev,p,q,top,0xffffff,1,1,[0,0,curve.length/n*7,h*7])
      else if(kind==='glass') windows.quad(prev,p,q,top,0xffffff)
      else bars.beam([prev[0],y+h*.45,prev[2]],[p[0],y+h*.45,p[2]],.031,color)
    }
    prev=p;top=q
  }
}

export type LoungeSeat = {lounge:string,label:string,at:THREE.Vector3,eye:THREE.Vector3}
export const loungeSeats:LoungeSeat[]=[]

export function chair(bars:Frames,p:Point,yaw:number,name:string,i:number) {
  const [x,y,z]=p
  const sin=Math.sin(yaw), cos=Math.cos(yaw)
  bars.block([x,y+.24,z],[.12,.48,.12],iron,yaw)
  bars.block([x,y+.51,z],[.48,.13,.47],0x183964,yaw)
  bars.block([x+.18*sin,y+.87,z+.18*cos],[.46,.72,.095],0x173b6e,yaw,.085)
  loungeSeats.push({lounge:name,label:'Asiento '+i,at:new THREE.Vector3(x,y+.4,z),
    eye:new THREE.Vector3(x,y+1.32,z)})
}
