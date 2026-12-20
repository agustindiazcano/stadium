import {EYES, walkingOn} from '../../src/movement'
import type {Place, Point} from '../../src/places'
import {boxFront, boxWidth, boxY, clamp, end, outer, position, prefFront, prefY, profile, tiers} from './layout'

export {EYES} from '../../src/movement'
export type {Motion} from '../../src/movement'

// Inverse of the ruled surface in layout.ts. Seed on the nearest radial
// line, then solve in the two local directions. Unlike polar coordinates
// this also works along the nearly straight, steep end terraces.
export function coordinates(x:number,z:number) {
  let s=0,d=0,best=Infinity
  for (let i=0;i<=end*3;i++) {
    const t=i/3
    const [a,,b]=position(t,0,0), [c,,e]=position(t,outer,0)
    const u=c-a,v=e-b
    const f=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v),0,1)
    const dist=(x-a-f*u)**2+(z-b-f*v)**2
    if(dist<best){ s=t; d=f*outer; best=dist }
  }
  for(let i=0;i<7;i++) {
    const [a,,b]=position(s,d,0), dx=x-a,dz=z-b
    if(dx*dx+dz*dz<1e-12) break
    const [c,,e]=position(s+.0001,d,0), [f,,g]=position(s,d+1,0)
    const u=(c-a)*1e4,v=(e-b)*1e4, m=f-a,n=g-b
    const det=u*n-v*m
    if(Math.abs(det)<1e-8) break
    s=clamp(s+(dx*n-dz*m)/det,0,end)
    d=clamp(d+(dz*u-dx*v)/det,0,outer)
  }
  return {s,d}
}

export function standFloor(place:Place,x:number,z:number): Point {
  const {section}=place
  if(section.stand===4){
    const floor=section.tier===7 ? 0 : section.tier-3
    const side=Math.sign(place.x), w=boxWidth(floor)
    const px=clamp(side*x,(place.row-1)*w+.22,place.row*w-.22)
    z=clamp(z,boxFront+.38,boxFront+2.38)
    return [side*px,boxY(floor)+(z>=boxFront+1.27?.34:0)+EYES,z]
  }
  if(section.stand===3){
    const r=clamp((z-prefFront)/.765,0.35,6.75)
    return [clamp(x,-50.55,50.55),prefY(Math.floor(r))+EYES,prefFront+r*.765]
  }
  const {tier}=section, {s,d}=coordinates(x,z)
  const t=tiers[tier]
  const u=clamp(s, .023,end-.023)
  const rows=tier===1 ? (u>3.09 && u<4.12 ? 8 : 20) : tier===2 && u>13.84 && u<14.8 ? 20 : t.rows
  const r=clamp((d-t.start)/t.step,.245,rows-.35)
  const i=Math.floor(r)
  const h=profile(tier,i).y
  const half=([u<4.94||u>13.06,u<3.09||u>13.88,u<2.85||u>14.8][tier] && r-i>=.5)
  const y=half?(h+profile(tier,i+1).y)/2:h
  return position(u,t.start+r*t.step,y+EYES)
}

function insideField(x:number,z:number) {
  x=Math.abs(x)
  return x<56.3 && z>-36.1 && z<35.35 && !(x>52.1 && x<55.95 && Math.abs(z)<4.4)
}

export const walk=walkingOn(standFloor,insideField,.72)
