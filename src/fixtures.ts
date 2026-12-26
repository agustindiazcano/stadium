import * as THREE from 'three'
import { crown, galleryLintel, galleryTop, mediaStairs, onSanMartin, oval, outside, PI, topHeight } from './bowl'
import { Frames, Surfaces, texture } from './construction'
import { signCycle } from './signs'

function displayBoards(parent: THREE.Group, crest: HTMLImageElement, structural: Frames) {
  // Eight 512 px messages; the ring scrolls one message every cycle.
  const messages = ['RIVER PLATE','MÂS MONUMENTAL','RIVER ID','DESDE 1901','RIVER PLATE','BIENVENIDOS','EL MÁS GRANDE','MÂS MONUMENTAL']
  const palettes = [['#cb0723','#ffffff'],['#f7f5f0','#cb0723'],['#15181d','#ffffff'],['#cb0723','#ffffff']]
  const led = texture(4096,96,g => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    messages.forEach((message, i) => {
      const x = i*512
      const [back, ink] = palettes[i%4]
      g.fillStyle = back
      g.fillRect(x,0,512,96)
      g.drawImage(crest,x+10,8,64,80)
      g.fillStyle = ink
      g.font = '700 68px "Barlow Condensed", sans-serif'
      g.fillText(message, x+293,50,391)
    })
    // Visible pixel rows, as on a real LED panel.
    g.fillStyle = 'rgba(0,0,0,.14)'
    for (let y = 0; y < 96; y += 3) g.fillRect(0, y, 4096, 1)
  })
  const ribbon = new Surfaces()
  const n = 248
  // The ribbon breaks where the Media stairways pass through its wall.
  const holes = mediaStairs()
  for (let i=0; i<n; i++) {
    const a=i*2*PI/n, b=(i+1)*2*PI/n
    const gallery = onSanMartin((a+b)/2)
    const low = gallery ? galleryLintel+.045 : 13.37
    const high = gallery ? galleryTop-.045 : 14.27
    const depth = gallery ? 13.08 : 13.16
    for (const [s,t] of outside(a,b,holes)) {
      const u0 = (i + (s-a)/(b-a))*13/n, u1 = (i + (t-a)/(b-a))*13/n
      ribbon.quad(oval(s,depth,low),oval(t,depth,low),oval(t,depth,high),oval(s,depth,high),
        0xffffff,1,1,[u0,0,u1,1])
    }
  }
  const strip = new THREE.MeshBasicMaterial({map:led,side:THREE.DoubleSide})
  ribbon.mount(parent,'Cinta LED 360°',strip)
  // Sívori giant screen: a 28 × 14 m LED wall on a steel frame over the crown
  // of the upper tier, facing the pitch, with a service catwalk underneath.
  // As photographed in 2024–26: a 25.6 × 14.4 m LED face in a thin black
  // frame, a deep box clad in dark ribbed sheet behind it with a sloping top,
  // a railing and three slim masts on top, carried by two pale lateral
  // columns that drop outside the Sívori facade to the ground.
  const x = 82+crown+1.84
  const PW = 25.6, PH = 14.4
  const cy = topHeight+1.25+PH/2, top = cy+PH/2
  const clad = 0x1d1f23, frame = 0x0e0f11, column = 0xb9bbb8, rail = 0x8d9297
  // Bezel: the LED face sits 17 cm proud of the box so they never z-fight.
  structural.block([x+.3,cy+PH/2+.12,0],[.14,.26,PW+.5],frame)
  structural.block([x+.3,cy-PH/2-.12,0],[.14,.26,PW+.5],frame)
  for (const side of [-1,1]) structural.block([x+.3,cy,side*(PW/2+.12)],[.14,PH+.5,.26],frame)
  // Cabinet with ribbed back and a sloping roof.
  structural.block([x+1.75,cy,0],[2.4,PH+.5,PW+.5],clad)
  for (let h=-PH/2; h<=PH/2; h+=.45) structural.block([x+2.98,cy+h,0],[.06,.16,PW+.4],0x2a2c31)
  structural.beam([x+.4,top+.35,0],[x+3.05,top-.25,0],.12,0x2a2c31,PW+.6)
  // Lateral columns, square in plan, from the ground to above the frame.
  for (const side of [-1,1]) {
    const z = side*(PW/2+1.35)
    structural.block([x+1.75,(top+1)/2,z],[2.2,top+1,2],column)
    structural.block([x+1.75,top+1.05,z],[2.5,.18,2.3],0x9fa29f)
    // Shadow gaps marking the precast joints.
    for (let h=6; h<top; h+=6) structural.block([x+1.75,h,z],[2.24,.05,2.04],0x8c8f8c)
  }
  // Roof railing and three lightning-rod masts, as in front-on photos.
  for (const h of [.55,1.1]) structural.block([x+.45,top+.35+h,0],[.05,.05,PW+.4],rail)
  for (let j=-PW/2; j<=PW/2; j+=1.6) structural.block([x+.45,top+.9,j],[.05,1.1,.05],rail)
  for (const j of [-PW*.4, 0, PW*.4]) structural.block([x+1.6,top+3.2,j],[.08,5.6,.08],rail)

  // Four full-screen slides stacked in one texture; the cycle wipes between them.
  const W = 1024, H = 512
  const slides = texture(W, H*4, g => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const font = (weight: number, size: number) => `${weight} ${size}px "Barlow Condensed", sans-serif`
    // Slide 1: crest on red with the club name.
    let o = 0
    const red = g.createLinearGradient(0,0,W,H)
    red.addColorStop(0,'#e4002b'); red.addColorStop(1,'#8f0019')
    g.fillStyle = red; g.fillRect(0,o,W,H)
    g.fillStyle = 'rgba(255,255,255,.12)'
    g.beginPath(); g.moveTo(0,o+H); g.lineTo(W*.62,o); g.lineTo(W*.82,o); g.lineTo(W*.2,o+H); g.fill()
    g.drawImage(crest, 90, o+76, 290, 360)
    g.fillStyle = 'white'
    g.font = font(800,150); g.fillText('RIVER', 690, o+190, 560)
    g.font = font(800,150); g.fillText('PLATE', 690, o+340, 560)
    // Slide 2: the 2018 Copa Libertadores final in Madrid, River 3–1 Boca
    // after extra time at the Bernabéu.
    o = H
    g.fillStyle = '#0d0f12'; g.fillRect(0,o,W,H)
    g.fillStyle = '#e4002b'; g.fillRect(0,o,W,70)
    g.fillStyle = 'white'; g.font = font(700,48); g.fillText('FINAL LIBERTADORES · MADRID 2018', W/2, o+38, W-40)
    g.drawImage(crest, 90, o+130, 150, 186)
    g.font = font(800,92); g.fillText('RIVER', 270+110, o+225, 260)
    g.fillStyle = '#2b2f36'; g.fillRect(560,o+150,140,150); g.fillRect(720,o+150,140,150)
    g.fillStyle = 'white'; g.font = font(800,130); g.fillText('3', 630, o+230); g.fillText('1', 790, o+230)
    g.fillStyle = '#9aa0a8'; g.font = font(700,44); g.fillText('BOCA', 790, o+345)
    g.fillStyle = '#e4002b'; g.fillRect(330,o+400,364,70)
    g.fillStyle = 'white'; g.font = font(800,56); g.fillText('FINAL · 9/12/2018', 512, o+438, 340)
    // Slide 3: welcome on white.
    o = 2*H
    g.fillStyle = '#f7f5f0'; g.fillRect(0,o,W,H)
    g.fillStyle = '#e4002b'
    g.beginPath(); g.moveTo(0,o+H*.86); g.lineTo(W,o+H*.66); g.lineTo(W,o+H*.76); g.lineTo(0,o+H*.96); g.fill()
    g.fillStyle = '#15181d'; g.font = font(600,70); g.fillText('BIENVENIDOS AL', W/2, o+120)
    g.fillStyle = '#e4002b'; g.font = font(800,150); g.fillText('MÂS MONUMENTAL', W/2, o+240, 940)
    // Slide 4: 1901 on black with the crest.
    o = 3*H
    g.fillStyle = '#121418'; g.fillRect(0,o,W,H)
    g.save()
    g.beginPath(); g.rect(0,o,W,H); g.clip() // keep the stroke out of slide 3
    g.strokeStyle = '#e4002b'; g.lineWidth = 26
    g.beginPath(); g.moveTo(-40,o+H+40); g.lineTo(W*.55,o-40); g.stroke()
    g.restore()
    g.drawImage(crest, 640, o+90, 270, 335)
    g.fillStyle = 'white'; g.font = font(800,220); g.fillText('1901', 330, o+250)
    g.fillStyle = '#e4002b'; g.font = font(700,56); g.fillText('DESDE SIEMPRE', 330, o+390)
    // LED pixel pitch.
    g.fillStyle = 'rgba(0,0,0,.18)'
    for (let v=0; v<H*4; v+=4) g.fillRect(0,v,W,1)
    for (let u=0; u<W; u+=4) g.fillRect(u,0,1,H*4)
  })
  // The back of the cabinet, facing the river, is a navy panel with the
  // stadium name in white, as photographed. Set in the project's own type,
  // without the naming sponsor's logo mark. It stands 22 cm off the ribs.
  const rear = texture(1024, 576, g => {
    g.fillStyle = '#1b2230'; g.fillRect(0,0,1024,576)
    g.textBaseline = 'middle'
    g.fillStyle = '#f4f3ef'
    g.font = '800 250px "Barlow Condensed", sans-serif'
    g.textAlign = 'right'; g.fillText('MÂS', 470, 330)
    g.font = '700 92px "Barlow Condensed", sans-serif'
    g.textAlign = 'left'; g.fillText('MONUMENTAL', 510, 300, 440)
    g.strokeStyle = '#f4f3ef'; g.lineWidth = 12; g.lineCap = 'round'
    g.beginPath(); g.moveTo(520,230); g.quadraticCurveTo(700,120,930,150); g.stroke()
  })
  const back = new THREE.Mesh(new THREE.PlaneGeometry(PW+.4, PH+.4).rotateY(PI/2),
    new THREE.MeshLambertMaterial({map: rear}))
  back.position.set(x+3.2, cy, 0)
  back.name = 'Dorso de la pantalla Sívori'
  parent.add(back)
  slides.repeat.set(1, .25)
  const screen = new THREE.MeshBasicMaterial({map: slides})
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH).rotateY(-PI/2), screen)
  panel.position.set(x+.38, cy, 0)
  panel.name = 'Pantalla gigante Sívori'
  parent.add(panel)
  return {strip,screen,led,slides}
}

export function createFixtures(scene: THREE.Object3D, crest:HTMLImageElement) {
  const frames = new Frames(), lights = new Frames(), pipes = new Frames()
  const group = new THREE.Group()
  group.name = 'Cintas de luz y pantallas'
  const {strip,screen,led,slides} = displayBoards(group,crest,frames)
  const cycle = signCycle(8, 1.1)
  const white = 0xe0e0d9
  const glare = texture(128,128,ctx => {
    const gradient = ctx.createRadialGradient(64,64,0,64,64,64)
    gradient.addColorStop(0,'rgba(255,255,248,.91)')
    gradient.addColorStop(.092,'rgba(245,247,255,.5)')
    gradient.addColorStop(.26,'rgba(224,234,255,.23)')
    gradient.addColorStop(.61,'rgba(193,220,255,.055)')
    gradient.addColorStop(1,'rgba(155,204,255,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0,0,128,128)
  })
  const glows = new Float32Array(2*62*3)
  for (let stand=0; stand<2; stand++) {
    const y = topHeight + 4.4
    const angle = (index:number) => stand * PI - .79 + 1.58 * index / 62
    for (let j=0; j<62; j++) {
      const a = angle(j), b = angle(j+1)
      const p = (x:number, h:number, t:number) => oval(t,crown+x,y+h)
      for (const [d,h] of [[.72,.88],[-.72,.88],[0,-.68]]) {
        pipes.beam(p(d,h,a),p(d,h,b),.14,white)
      }
      for (const side of [-1,1]) {
        const apex = p(.72*side,.88,(a+b)*.5)
        pipes.beam(p(0,-.68,a),apex,.092,white)
        pipes.beam(apex,p(0,-.68,b),.092,white)
      }
      if (j%4===0 || j===61) {
        for (const offset of [-.23,.23]) pipes.beam(p(2,-3.55,a+offset*.045),p(0,-.68,a),.21,white)
        pipes.beam(p(3.2,-5.2,a),p(.72,.88,a),.18,white)
      }
      const current = (a+b)/2
      for (let k=0; k<3; k++) {
        const t = a+(b-a)*(k+.5)/3
        frames.block(p(-.66,.11,t),[.8,1.08,.34],0x383d42,-t,-.17)
        for (const h of [-.15,.37]) lights.block(p(-.91,h,t),[.68,.4,.11],0xfafaf4,-t,-.17)
      }
      glows.set(p(-1.15,.09,current), (stand*62+j)*3)
    }
  }
  const material = new THREE.MeshBasicMaterial()
  lights.mount(group,'Reflectores LED',material)
  frames.mount(group,'Soportes de luminarias',new THREE.MeshLambertMaterial())
  pipes.mount(group,'Reticulado superior',new THREE.MeshLambertMaterial(),new THREE.CylinderGeometry(.5,.5,1,6,1,true))
  const halo = new THREE.PointsMaterial({map:glare, size:16.5,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.BufferAttribute(glows,3))
  const lamps = new THREE.Points(geometry,halo)
  lamps.name = 'Resplandor'
  lamps.renderOrder = 12
  group.add(lamps)

  // Floodlight banks over San Martín and Belgrano. Each spot throws its beam
  // across to the far half of the pitch, so the turf is evenly and brightly lit
  // while the stands stay in the softer spill. The light count never changes,
  // so switching the time of day does not recompile any shader.
  const floods: THREE.SpotLight[] = []
  for (const base of [0, PI]) {
    for (const offset of [-.42, 0, .42]) {
      const [x, y, z] = oval(base + offset, crown - 1.2, topHeight + 4.2)
      const flood = new THREE.SpotLight(0xf1f4ff, 0, 0, .74, .7, 0)
      flood.position.set(x, y, z)
      // Without shadows the beams went through the Alta and lit the wall
      // behind the Media. The maps are only redrawn when the time changes.
      flood.castShadow = true
      const size = typeof innerWidth === 'number' && innerWidth < 760 ? 512 : 1024
      flood.shadow.mapSize.set(size, size)
      flood.shadow.camera.near = 5
      flood.shadow.camera.far = 300
      flood.shadow.bias = -.0004
      flood.shadow.normalBias = .06
      flood.target.position.set(x * .35, 0, -z * .3)
      group.add(flood, flood.target)
      floods.push(flood)
    }
  }
  scene.add(group)
  const setTime = (mode:number) => {
    strip.color.setScalar([.8,1.1,1.8][mode])
    screen.color.setScalar([.87,1,1.08][mode])
    // Above the bloom threshold (3.6): the lamps are the only thing that glows.
    material.color.setScalar(mode===0?.63:6)
    halo.opacity = [0,.43,.93][mode]
    lamps.visible = mode !== 0
    for (const flood of floods) flood.intensity = [0,.32,1.05][mode]
  }
  // Advance the 360° ring; returns true while a message is sliding in.
  function tick(seconds: number) {
    const step = cycle.offset(seconds)
    led.offset.x = step / 8
    slides.offset.y = step / 4
    return cycle.moving(seconds)
  }
  return Object.assign(setTime, {tick, wait: cycle.wait})
}
