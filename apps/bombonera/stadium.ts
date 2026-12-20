import * as THREE from 'three'
import {position, arc, blue, gold, navy, end, gap, height, isPopular, outer, profile, rear,
  spans, strips, tiers, type Point} from './layout'
import {Building, barrier, chair, dark, iron, ivory, loungeSeats, steel, strip} from './architecture'
import {eastStand} from './boxes'
import {endWalls,exterior} from './exterior'

export {loungeSeats}

// The large 12 is painted directly onto the middle north terrace. Both the
// treads and their vertical faces take part, including at pitch level.
const twelve = [
  '0110011110','1110110011','0110000011','0110000110',
  '0110001100','0110011000','0110110000','1110111111',
]
function terrace(b:Building,tier:number,code:string,a:number,z:number) {
  const {rows,step,start,base}=tiers[tier]
  const tint=tier===1?gold:blue
  for (let i=0;i<rows;i++) {
    const {depth,y}=profile(tier,i)
    const rise=profile(tier,i+1).y-y
    for (let half=0;half<2;half++) {
      const d=depth+half*step*.5, h=y+half*rise*.5
      const run=arc(a,z,d+step*.25)
      const pixel=Math.floor((39-(i*2+half))/4)
      const cuts=[0,run.length]
      if (code==='NM' && pixel>=0 && pixel<twelve.length) {
        // The centre of the goal is at z=0, slightly off the angular midpoint.
        for(let x=0;x<=10;x++) cuts.splice(cuts.length-1,0,run.length-35.5+(x-5)*1.65)
      }
      for(let j=1;j<cuts.length;j++) {
        const s=run.at(cuts[j-1]), t=run.at(cuts[j])
        const ink=j>1 && twelve[pixel][j-2]==='1' ? blue : tint
        const shadow=1-.32*Math.max(0,(i-12)/rows)
        strip(b.shell,s,t,d,h,d+step/2,h,ink,.94*shadow,.7*shadow)
        strip(b.shell,s,t,d+step/2,h,d+step/2,h+rise/2,ink,.65*shadow,shadow)
      }
    }
  }
  // Staggered crush barriers, with an open central gangway.
  for(const [j,i] of [4,9,14,18,22].entries()){
    const {depth,y}=profile(tier,i)
    const line=arc(a,z,depth)
    for(let m=2+(j%2)*1.7;m<line.length-2;m+=4.6) {
      const u=line.at(m-1.37),v=line.at(m+1.37)
      const color=tier===1?0xf8be29:0x2662a0
      b.bars.beam(position(u,depth,y),position(u,depth,y+1.01),.065,color)
      b.bars.beam(position(v,depth,y),position(v,depth,y+1.01),.065,color)
      b.bars.beam(position(u,depth,y+1.01),position(v,depth,y+1.01),.08,color)
    }
  }
  if(tier===0) barrier(b,a,z,start-.2,0,5.95,iron,'wire',4.5)
  else barrier(b,a,z,start-.07,base,.98,tier===1?0xb88a22:iron,'wire')
  // High dividing fences stop at the edge of the seats.
  const side=a===0?z:a
  for (let i=0;i<rows;i+=3) {
    const from=profile(tier,i),to=profile(tier,Math.min(i+3,rows))
    const p=position(side,from.depth,from.y),q=position(side,to.depth,to.y)
    const r=position(side,to.depth,to.y+2.15),s=position(side,from.depth,from.y+2.15)
    b.wire.quad(p,q,r,s,0xffffff,1,1,[0,0,13,14])
    b.bars.beam(p,s,.063,iron);b.bars.beam(s,r,.056,iron)
  }
}

function seating(b:Building,tier:number,code:string,a:number,z:number) {
  const {rows,step}=tiers[tier]
  const concrete=tier===1?0xe9ae15:0x184d8b
  const stairs=tier===1?0xffce43:0xe5ba4a
  const n=code==='M'?8:code==='K'?20:tier===1?20:rows
  for(let i=0;i<n;i++) {
    const {depth:d,y}=profile(tier,i), {depth:D,y:Y}=profile(tier,i+1)
    // Leave a shoulder between the last chair and the raised half-step.
    // The aisle fans out with depth, especially in the tight corners.
    const inset=gap(tier,i)-.14,run=arc(a,z,d+step/2)
    const l=run.at(inset),r=run.at(run.length-inset)
    strip(b.shell,l,r,d,y,D,y,concrete,1,.65)
    strip(b.shell,l,r,D,y,D,Y,concrete,.64,.97)
    // Half-height steps in the aisles. A wide access void takes their
    // place at the vomitory, with side walls and a handrail on both sides.
    for (const [left,right,wall] of [[a,l,l],[r,z,r]]) {
      if (inset>1) {
        strip(b.shell,left,right,d,y-.025,D,Y-.025,dark,.44,.13)
        const p=position(wall,d,y),q=position(wall,D,Y)
        const u=position(wall,D,Y+.85),v=position(wall,d,y+.85)
        b.shell.quad(p,q,u,v,navy)
        b.bars.beam(u,v,.054,steel)
        if(gap(tier,i+1)<1) {
          strip(b.shell,left,right,D,y-1.4,D,Y+.18,iron)
          b.bars.beam(position(left,D,Y+.93),position(right,D,Y+.93),.056,steel)
        }
      } else {
        const mid=(d+D)/2,h=(y+Y)/2
        strip(b.shell,left,right,d,y,mid,y,stairs,.96,.84)
        strip(b.shell,left,right,mid,y,mid,h,stairs,.72,.97)
        strip(b.shell,left,right,mid,h,D,h,stairs,.94,.87)
        strip(b.shell,left,right,D,h,D,Y,stairs,.78,1)
      }
    }
  }
  // One sign per block, not per aisle.
  if(spans[tier].find(s=>s[0]===code)![1]===a) {
    const {depth,y}=profile(tier,n)
    const line=arc(a,z,depth)
    b.marker(position(line.at(.3),depth-.08,y+.21),position(line.at(1.54),depth-.08,y+.21),.62,code)
  }
  if(tier>0) barrier(b,a,z,tiers[tier].start-.11,tiers[tier].base,.86,iron,'glass')
}

function pressAndSuites(b:Building) {
  const {shell,windows,bars}=b
  // Glazed press booths behind the middle seats and the enclosed M rooms.
  for(const [a,z,i,count] of [[4.12,13.88,20,37],[3.09,4.12,8,4]]) {
    const {depth:d,y}=profile(1,i)
    const D=d+3.8
    strip(shell,a,z,d,y,D,y,0x536579)
    strip(shell,a,z,D,y,D,y+2.9,dark,.45,.17)
    strip(shell,a,z,d,y,d,y+.7,navy)
    strip(shell,a,z,d,y+2.45,d,y+2.9,blue)
    strip(shell,a,z,d-.38,y+2.89,D,y+2.89,ivory,.8,.45)
    strip(windows,a,z,d,y+.7,d,y+2.45,0xffffff)
    const curve=arc(a,z,d)
    for(let j=0;j<count;j++) {
      const s=curve.at(curve.length*j/count), t=curve.at(curve.length*(j+1)/count)
      const p=position(s,d,y+.69)
      // Short transoms track the glass at the bend above the last row.
      // A single straight chord would project into the adjoining seats.
      bars.beam(p,position(s,d,y+2.48),.092,ivory)
      const pieces=Math.ceil((t-s)*10)
      for(let k=0;k<pieces;k++) {
        const u=s+(t-s)*k/pieces,v=s+(t-s)*(k+1)/pieces
        for(const h of [.69,2.48]) bars.beam(position(u,d,y+h),position(v,d,y+h),.075,steel)
        bars.beam(position(u,d+.49,y+.82),position(v,d+.49,y+.82),.28,iron,.42)
      }
      const mid=(s+t)/2
      bars.beam(position(mid-.022,d+1.3,y+2.79),position(mid+.022,d+1.3,y+2.79),.085,ivory)
      if(Math.abs(mid-9)<1.6) {
        const [x,,z]=position(mid,d+1.64,y)
        chair(bars,[x,y,z],Math.PI,'Cabinas de prensa',j+1)
      }
    }
  }
  const k=profile(2,20),back=rear(2)
  strip(shell,13.84,14.8,k.depth,k.y,back.depth,k.y,navy)
  strip(shell,13.84,14.8,back.depth,k.y,back.depth,back.y,blue)
  barrier(b,13.84,14.8,k.depth+.18,k.y,1.05,steel)
}

// The two projecting decks have exposed soffits and radial ribs. The blue
// and gold circulation ramps are visible through the open outer facade.
function structure(b:Building) {
  const {shell,bars}=b
  for (const [tier,{start:d,base:y}] of tiers.entries()) {
    const {depth:D,y:Y}=rear(tier)
    const tint=tier===1?gold:blue
    strip(shell,0,end,d-.3,y-.94,d-.3,y+.11,tint,.7,1)
    strip(shell,0,end,d-.3,y+.11,d,y+.11,tint)
    strip(shell,0,end,d-.3,y-.94,D,Y-1.4,tier===1?gold:navy,.58,.34)
    strip(shell,0,end,D,Y-1.4,D,Y,tint)
    if(tier===0) {
      strip(shell,0,end,D,Y,D+3,Y,navy)
      strip(shell,0,end,D+3,Y,D+3,Y+3.3,navy,.45,.24)
      barrier(b,4.94,13.06,-.35,.97,.9,iron,'glass')
    }
    for (const s of [0,end]) {
      shell.quad(position(s,d-.3,y-.94),position(s,D,Y-1.4),position(s,D,Y+.02),position(s,d-.3,y+.11),tint)
      bars.beam(position(s,d,y+.94),position(s,D,Y+1.04),.088,tint)
      for(let i=0;i<=tiers[tier].rows;i+=2) {
        const p=profile(tier,i)
        bars.beam(position(s,p.depth,p.y-.17),position(s,p.depth,p.y+1.03),.075,tint)
      }
    }
    if(tier===0) continue
    const curve=arc(0,end,D)
    for(let i=0;i<=64;i++) {
      const s=curve.at(curve.length*i/64)
      bars.beam(position(s,d+.4,y-.73),position(s,D,Y-1.36),.36,tint,.43)
      bars.beam(position(s,D-.4,tier===2?14:0),position(s,D-.4,Y-1.25),.46,navy,.65)
    }
  }
  endWalls(b)
  strip(shell,0,end,rear(2).depth,height,outer,height,blue)
  strip(shell,0,end,outer,height,outer,height+1.31,blue)
  barrier(b,0,end,outer-.18,height+1.26,.64,steel)
}

export function createStadium(parent:THREE.Object3D,crest:HTMLImageElement) {
  loungeSeats.length=0
  const group=new THREE.Group()
  group.name='Estadio Alberto J. Armando'
  const b=new Building()
  for (let tier=0;tier<3;tier++) {
    for (const {a,b:z,code} of strips(tier)) {
      if (isPopular(code)) terrace(b,tier,code,a,z)
      else seating(b,tier,code,a,z)
    }
  }
  structure(b)
  pressAndSuites(b)
  eastStand(b,group,crest)
  const obstacles=[...b.mount(group),...exterior(group,crest)]
  parent.add(group)
  return obstacles
}
