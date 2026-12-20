import type {Point} from './places'
import type {Frames, Surfaces} from './construction'

// The local axes run along the façade, away from the pitch and vertically.
// The same construction works on the oval and on a straight party wall.
export type Local = (x:number, d:number, h:number) => Point
export type Access = {shell: Surfaces, bars: Frames}
export type Paint = {wall:number, tread:number, edge:number, rail:number}

export function deck({shell}: Access, p:Local, a:number, b:number, d:number, D:number, y:number,
  color:number, thickness=.33) {
  const h=y-thickness
  shell.quad(p(a,d,y),p(b,d,y),p(b,D,y),p(a,D,y),color,.75,.95)
  shell.quad(p(a,D,h),p(b,D,h),p(b,d,h),p(a,d,h),color,.44,.27)
  for (const depth of [d,D]) shell.quad(p(a,depth,h),p(b,depth,h),p(b,depth,y),p(a,depth,y),color,.52,.9)
  for (const x of [a,b]) shell.quad(p(x,d,h),p(x,D,h),p(x,D,y),p(x,d,y),color,.52,.9)
}

export function parapet({shell,bars}:Access, p:Local, from:[number,number,number], to:[number,number,number],
  paint:Paint, height=1) {
  // Two sides, coping and a raised rail. The inner face returns along
  // the slab so the wall is solid even when seen from the upper landings.
  const [x,d,h]=from,[X,D,H]=to
  const scale=.17/Math.hypot(X-x,D-d)
  const u=(D-d)*scale,v=(x-X)*scale
  const a=(s:number,dh:number)=>p(x+s*u,d+s*v,h+dh)
  const b=(s:number,dh:number)=>p(X+s*u,D+s*v,H+dh)
  for(const k of [0,1]) shell.quad(a(k,-.32),b(k,-.32),b(k,height),a(k,height),paint.wall,.59,1)
  shell.quad(a(0,height),b(0,height),b(1,height),a(1,height),paint.edge)
  bars.beam(a(.5,height+.13),b(.5,height+.13),.052,paint.rail)
  bars.beam(a(.5,height),a(.5,height+.15),.05,paint.rail)
  if (scale<.08) bars.beam(b(.5,height),b(.5,height+.15),.05,paint.rail)
}

// A full run of individual treads, closed risers and the inclined soffit
// beneath them. Ascending from either end keeps the rail facing the street.
export function flight(m:Access, p:Local, x:number, X:number, d:number, D:number, h:number, H:number,
  paint:Paint, outside=1) {
  const {shell,bars}=m
  const n=Math.max(1,Math.round((H-h)/.177))
  const dx=(X-x)/n,dy=(H-h)/n
  for (let i=0;i<n;i++) {
    const a=x+i*dx,b=a+dx,y=h+i*dy
    shell.quad(p(a,d,y),p(a,D,y),p(a,D,y+dy),p(a,d,y+dy),paint.tread,.47,.85)
    shell.quad(p(a,d,y+dy),p(a,D,y+dy),p(b,D,y+dy),p(b,d,y+dy),paint.tread,.94,.62)
  }
  shell.quad(p(x,d,h-.32),p(x,D,h-.32),p(X,D,H-.32),p(X,d,H-.32),paint.tread,.29,.48)
  const outer=outside>0?D:d, inner=outside>0?d:D
  const a:[number,number,number]=[x,outer,h], b:[number,number,number]=[X,outer,H]
  if (dx*outside>0) parapet(m,p,a,b,paint)
  else parapet(m,p,b,a,paint)
  // The exposed stringer closes the notches on the side facing the well.
  shell.quad(p(x,inner,h-.32),p(X,inner,H-.32),p(X,inner,H+.2),p(x,inner,h+.2),paint.wall,.41,.84)
  const rail=inner+outside*.12
  bars.beam(p(x,rail,h+1.03),p(X,rail,H+1.03),.065,paint.rail)
  for(let i=0;i<=5;i++) {
    const s=x+(X-x)*i/5,y=h+(H-h)*i/5
    bars.beam(p(s,rail,y),p(s,rail,y+1.04),.047,paint.rail)
  }
}
