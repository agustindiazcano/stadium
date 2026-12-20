import {end, PI, position} from './layout'

function rim(depth:number) {
  return Array.from({length:91},(_,i)=>{
    const [x,,z]=position(i/90*end,depth,0)
    return x.toFixed(1)+' '+z.toFixed(1)
  }).join('L')
}
export function createMinimap(button:HTMLElement) {
  button.innerHTML=`<svg viewBox="-119 -99 238 168" aria-hidden="true">
    <defs><radialGradient id="sight"><stop stop-color="#fff" stop-opacity=".93"/><stop offset="1" stop-color="#fff" stop-opacity=".18"/></radialGradient></defs>
    <g id="mini-ground" stroke="#061c39" stroke-width="1.6">
      <path d="M${rim(36)}Z" fill="#3578b5"/>
      <path d="M${rim(23)}Z" fill="#e7ad2b"/>
      <path d="M${rim(11)}Z" fill="#2864a4"/>
      <path d="M${rim(0)}Z" fill="#20795a"/>
      <rect x="-57" y="35" width="114" height="12" fill="#3776b0"/>
      <path d="M-48 41H48" stroke="#ffe27a" stroke-width="3"/>
      <g fill="none" stroke="#d9f8e7" stroke-width="1.3">
        <rect x="-52.5" y="-34" width="105" height="68"/>
        <path d="M0 -34V34M-52.5 -20H-36V20H-52.5M52.5 -20H36V20H52.5"/>
        <circle r="9.15"/>
      </g>
    </g>
    <g id="mini-player">
      <path id="mini-cone" fill="url(#sight)" stroke="white" stroke-width=".85"/>
      <path d="M0 -16 6 -6 0 -8 -6 -6Z" fill="white" stroke="#081b30"/>
      <circle r="7" fill="#051b3b"/><circle r="4.5" stroke="white" stroke-width="2" fill="#ffbe18"/>
    </g>
    <g text-anchor="middle" dominant-baseline="central" fill="white" font-size="11">
      <text y="-88">OESTE</text><text transform="translate(-105 -14) rotate(-90)">SUR</text>
      <text transform="translate(109 -14) rotate(90)">NORTE</text><text y="58">PALCOS</text>
    </g>
  </svg><span id="mini-distance"></span>`
  const ground=button.querySelector('#mini-ground')!, marker=button.querySelector('#mini-player')!
  const cone=button.querySelector('#mini-cone')!, meter=button.querySelector('#mini-distance')!
  const en=()=>document.documentElement.lang==='en'
  button.addEventListener('click',()=>{
    const open=button.getAttribute('aria-expanded')!=='true'
    button.setAttribute('aria-expanded',String(open))
    button.title=open?(en()?'Collapse minimap':'Reducir minimapa'):(en()?'Expand minimap':'Ampliar minimapa')
  })
  const sides=button.querySelectorAll('text')
  let lastFov=0,lastPose='',lastScale=0,lastLanguage=''

  return ({x,z}:{x:number,z:number},yaw:number,fov:number)=>{
    if(lastLanguage!==document.documentElement.lang) {
      lastLanguage=document.documentElement.lang
      const labels=en()?['WEST','SOUTH','NORTH','BOXES']:['OESTE','SUR','NORTE','PALCOS']
      sides.forEach((side,i)=>{side.textContent=labels[i]})
    }
    const scale=1/Math.max(1,Math.abs(x)/97,Math.abs(z)/(z>0?48:80))
    const pose=`translate(${(x*scale).toFixed(2)} ${(z*scale).toFixed(2)}) rotate(${(180-yaw*180/PI).toFixed(1)})`
    if(lastPose!==pose) {marker.setAttribute('transform',pose);lastPose=pose}
    if(lastScale!==scale) {ground.setAttribute('transform',`scale(${scale})`);lastScale=scale}
    if(lastFov!==fov) {
      const dx=50*Math.sin(fov/2),dy=-50*Math.cos(fov/2)
      cone.setAttribute('d',`M0 0L${-dx} ${dy}A50 50 0 0 1 ${dx} ${dy}Z`)
      lastFov=fov
    }
    const label=Math.round(Math.hypot(x,z))+(en()?' m to center':' m al centro')
    if(meter.textContent!==label) meter.textContent=label
  }
}
