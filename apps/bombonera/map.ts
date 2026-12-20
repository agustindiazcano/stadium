import {locationTitle,sectionName} from './bowl'
import type {Bowl,Place,Section} from './bowl'
import {PI, spans} from './layout'

const f = (x: number) => x.toFixed(1)
// Unfold the overhangs on paper so all three levels remain selectable.
// Left/right and the subdivision stops match the model and club map.
function onPlan(s: number, d: number): [number,number] {
  if (s>9) {const [x,y]=onPlan(18-s,d); return [740-x,y]}
  if (s<4.12) return [181-d-7*Math.sin(PI*s/4.12),409-191*s/4.12]
  if (s<6.53) {
    const a=PI*.5*(s-4.12)/2.41
    return [221-(40+d)*Math.cos(a),218-(40+d)*Math.sin(a)]
  }
  const t=(s-6.53)/2.47
  return [221+149*t,178-d-9*Math.sin(PI*.5*t)]
}
function rim(a: number,b: number,d: number) {
  const count=Math.ceil(Math.abs(b-a)*9)
  return Array.from({length:count+1},(_,i)=>onPlan(a+i*(b-a)/count,d).map(f).join(',')).join('L')
}

export function stadiumMap(bowl:Bowl,active:Section,en=false,place?:Place) {
  const paths:string[]=[],labels:string[]=[]
  function label(x:number,y:number,value:string,size:number,color:string,rotation=0) {
    labels.push(`<text transform="translate(${f(x)} ${f(y)}) rotate(${rotation})" fill="${color}" font-size="${size}">${value}</text>`)
  }
  function item(code:string,d:string,x:number,y:number,caption:string,rotation=0,size=17) {
    const s=bowl.sections.find(v=>v.code===code)!
    const selected=s===active
    const full=locationTitle(s,en)+(s.kind==='seat'?' · '+sectionName(s,en):'')
    const fill=selected?'#ffce30':s.kind==='standing'?'#213c60':s.tier===1?'#1e609e':'#134b85'
    paths.push(`<path role="button" tabindex="0" aria-label="${full}" aria-pressed="${selected}" data-code="${code}" d="${d}" fill="${fill}"><title>${full}</title></path>`)
    label(x,y,caption,size,selected?'#082043':'#f4f9ff',rotation)
  }
  for (const [tier,bands] of spans.entries()) {
    for(const [code,a,b] of bands) {
      const s=bowl.sections.find(v=>v.code===code)!
      const mid=(a+b)/2,d=tier*46
      const [x,y]=onPlan(mid,d+(['LIC','LII','LPC','LPI','LID'].includes(code)?14:23))
      const side=mid<4.12 || mid>13.88
      const title=s.kind==='standing' ? (en?['LOWER','MIDDLE','UPPER']:['BAJA','MEDIA','ALTA'])[tier] : code
      item(code,`M${rim(a,b,d)}L${rim(b,a,d+46)}Z`,x,y,title,side?(mid<9?-90:90):0,s.kind==='standing'?17:code.length>=3?15:18)
    }
  }
  for(const code of ['LV','LD']){
    const s=bowl.sections.find(v=>v.code===code)!
    const [x,y]=onPlan((s.start+s.end)/2,36)
    item(code,`M${rim(s.start,s.end,26)}L${rim(s.end,s.start,46)}Z`,x,y,code,0,14)
  }
  function rect(code:string,x:number,y:number,w:number,h:number,caption:string,size=15) {
    item(code,`M${x} ${y}h${w}v${h}h-${w}Z`,x+w/2,y+h/2,caption,0,size)
  }
  for(const side of [-1,1]) {
    const north=side>0, n=north?'N':'S', x=north?370:181
    for(let j=0;j<3;j++) {
      const code=(north?'NOR':'SUR')+(j+1)
      rect(code,north?370+j*52:318-j*52,411,52,30,code)
    }
    rect('C'+n,north?526:181,411,33,30,'C'+n)
    for(let i=0;i<4;i++) {
      const code=(i?'PA'+i:'VIP')+n
      const text=(i?(en?'FLOOR '+i:i+'° PISO'):'VIP')+' · '+(north?(en?'NORTH':'NORTE'):(en?'SOUTH':'SUR'))
      rect(code,x,441+25*i,189,25,text)
    }
  }
  rect('PMR',96,417,76,25,'PMR')
  const pale='#b1c9e6'
  label(370,14,en?'WEST':'OESTE',15,pale)
  label(14,300,en?'SOUTH  ·  BRANDSEN':'SUR  ·  BRANDSEN',15,pale,-90)
  label(725,300,en?'NORTH':'NORTE',15,pale,90)
  label(370,558,en?'EAST  ·  DEL VALLE IBERLUCEA':'ESTE  ·  DEL VALLE IBERLUCEA',15,pale)
  label(128,463,en?'Accessible':'Accesible',14,pale)
  label(631,429,en?'Preferred':'Preferencial',15,pale)
  label(631,491,en?'Boxes':'Palcos',15,pale)
  const svg=`<svg viewBox="0 0 740 572" aria-label="${en?'Stadium plan':'Plano de la Bombonera'}">
    <g stroke="#061b38" stroke-width="2.3" stroke-linejoin="round">${paths.join('')}</g>
    <g font-family="Barlow Condensed, sans-serif" font-weight="700" pointer-events="none" text-anchor="middle" dominant-baseline="central">${labels.join('')}</g>
    <g transform="translate(370 294) scale(3)" fill="none" stroke="#d6efdd" stroke-width=".6">
      <rect x="-54" y="-35.6" width="108" height="71.2" rx="1" fill="#21775d" stroke="none"/>
      <path d="M-49 -34v68 M-28 -34v68 M-7 -34v68 M14 -34v68 M35 -34v68" stroke="#fff" stroke-width="10.5" opacity=".06"/>
      <rect x="-52.5" y="-34" width="105" height="68"/>
      <path d="M0 -34v68 M-52.5 -20H-36v40h-16.5M52.5 -20H36v40h16.5M-52.5 -9h5v18h-5M52.5 -9h-5v18h5 M36 -7.3a9.15 9.15 0 0 0 0 14.6M-36 -7.3a9.15 9.15 0 0 1 0 14.6"/>
      <circle r="9.15"/><circle r=".7" fill="#fff"/>
    </g>
  </svg>`
  if (!place) return svg
  // Neighbours are real options from this row, including odd/even seats
  // and the shorter last row of the preferred section.
  const row=active.rows.find(r=>r.index===place.row)!
  const i=row.places.indexOf(place)
  const start=Math.max(0,Math.min(i-3,row.places.length-7))
  const nearby=row.places.slice(start,start+7).map(p=>
    `<button data-place="${p.number}" type="button" aria-pressed="${p===place}">${p.number}</button>`).join('')
  return svg + `<div class="nearby"><span>${active.kind!=='seat'?(en?'Spots':'Puntos'):(en?'Seats':'Butacas')}</span>${nearby}</div>`
}
