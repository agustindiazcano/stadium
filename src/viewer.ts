import * as THREE from 'three'
import {clamp, eyeHeight, oval, PI} from './bowl'
import {FLOOR, GLASS} from './stadium'
import type {Bowl, Place} from './bowl'
import {createPitch} from './pitch'
import {createPerimeter} from './perimeter'
import {createSeats} from './seats'
import {createStadium} from './stadium'
import {createFixtures} from './fixtures'
import {environment} from './environment'
import {createAircraft} from './aircraft'
import {setSignsAnimated} from './signs'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js'
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js'

export type View = 'seat' | 'field' | 'air' | 'free' | 'palco' | 'banda' | 'bodegon'
// Inside the glazed lounges: a seat at the back of the central San Martín box,
// and a table in each restaurant.
const interiors: Partial<Record<View, [number, number, number]>> = {
  palco: oval(.012, GLASS + 3.1, FLOOR + 1.95),
  banda: oval(PI/2 + .04, GLASS + 4.4, FLOOR + 1.2),
  bodegon: oval(PI - .06, GLASS + 4.4, FLOOR + 1.2),
}
export type Motion = {forward: number, right: number, up: number}
export type State = { place: Place, light: number, view: View }
export type Angles = {yaw: number, pitch: number, zoom: number}
// Options of the graphics panel. `resolution` multiplies the pixel ratio.
export type Graphics = {
  resolution: number, occlusion: boolean, shadows: boolean, bloom: boolean,
  grass: boolean, aircraft: boolean, signs: boolean,
}
const defaultGraphics: Graphics = {
  resolution: 1, occlusion: true, shadows: true, bloom: true, grass: true, aircraft: true, signs: true,
}

export async function createViewer(canvas: HTMLCanvasElement, bowl: Bowl, onSelect: (place: Place)=>void) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, powerPreference: 'high-performance', alpha: false,
  })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(60, 1, .052, 1900)
  const logo = new Image()
  logo.src = import.meta.env.BASE_URL + 'river.svg'
  const [seating, time] = await Promise.all([
    createSeats(scene,bowl.seats),environment(scene,renderer),logo.decode(),document.fonts.load('700 36px "Barlow Condensed"'),
  ])
  // Phones and touch-first screens get lighter effects (no AO, sparser grass).
  const lite = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600
  const grass = createPitch(scene,logo,lite)
  const perimeter = createPerimeter(scene)
  const obstacles = createStadium(scene,logo)
  const lights = createFixtures(scene,logo)
  const plane = createAircraft(scene)

  // Bloom only for dusk and night, where lamps, LED ring and windows glow.
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType, samples:4}))
  composer.addPass(new RenderPass(scene,camera))
  // Ambient occlusion darkens the contact between seats, steps and railings.
  // Skipped on small or touch-first screens to keep phones fluid.
  // ?noao turns it off, to compare.
  // Always built (unless ?noao) so the graphics panel can switch it on live;
  // setGraphics decides whether it runs.
  const occlusion = new URLSearchParams(location.search).has('noao') ? null : new GTAOPass(scene,camera,1,1)
  if (occlusion) {
    occlusion.updateGtaoMaterial({radius:.55, distanceExponent:1.4, thickness:1.2, scale:1.1, samples:12})
    occlusion.updatePdMaterial({radius:6, rings:2, samples:12})
    occlusion.blendIntensity = .85
    // Walls are often seen from behind (DoubleSide): with the default
    // front-only override they vanished from the AO buffers, which then shaded
    // them with the stands beyond. Glass, nets and sprites stay out of the
    // buffers too, so AO is computed on what is seen through them.
    occlusion.normalMaterial.side = THREE.DoubleSide
    const see: THREE.Object3D[] = []
    scene.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined
      if (m && !Array.isArray(m) && m.transparent && !m.depthWrite) see.push(o)
    })
    const renderAO = occlusion.render.bind(occlusion)
    occlusion.render = (...args: Parameters<typeof renderAO>) => {
      const shown = see.filter(o => o.visible)
      for (const o of shown) o.visible = false
      renderAO(...args)
      for (const o of shown) o.visible = true
    }
    composer.addPass(occlusion)
  }
  // The threshold sits above anything a lit matte surface can reach (measured:
  // sunlit white concrete and pitch paint peak at 3.15 at dusk, 1.54 at
  // night), so only the floodlight lamps (driven at 6) bloom.
  const bloom = new UnrealBloomPass(new THREE.Vector2(1,1), .6, .4, 3.6)
  composer.addPass(bloom)
  // Broadcast look: filmic tone curve, then a display-space grade.
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  composer.addPass(new OutputPass())
  const grade = new ShaderPass({
    uniforms: {
      tDiffuse: {value: null},
      saturation: {value: 1.1},
      curve: {value: .3},
      lift: {value: new THREE.Vector3()},
      gain: {value: new THREE.Vector3()},
      vignette: {value: .16},
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse;
      uniform float saturation, curve, vignette;
      uniform vec3 lift, gain;
      varying vec2 vUv;
      void main() {
        vec4 source = texture2D(tDiffuse, vUv);
        vec3 c = source.rgb;
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(luma), c, saturation);
        c = mix(c, c * c * (3.0 - 2.0 * c), curve);          // gentle S-curve
        c += lift * (1.0 - luma) * (1.0 - luma) + gain * luma * luma; // split toning
        vec2 d = vUv - 0.5;
        c *= 1.0 - vignette * dot(d, d) * 2.4;
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), source.a);
      }`,
  })
  composer.addPass(grade)
  // Day: Premier League-style clean whites and vivid turf. Dusk: warm gold.
  // Night: Champions League-style teal shadows, crisp floodlit highlights.
  const looks = [
    {saturation:1.1, curve:.28, lift:[-.006,.002,.014], gain:[.012,.006,-.006], vignette:.14},
    {saturation:1.06, curve:.3, lift:[.004,-.002,.016], gain:[.03,.012,-.012], vignette:.2},
    {saturation:1.04, curve:.34, lift:[-.008,.01,.03], gain:[.004,.008,.016], vignette:.24},
  ]

  let current: State
  let frame = 0
  const angles = {yaw:0, pitch:0, zoom:1}
  let saved: Angles | undefined
  let locked = false
  const center = new THREE.Vector3()
  const motion: Motion = {forward:0, right:0, up:0}
  let last = 0
  let wake = 0
  const lodAnchor = new THREE.Vector3(Infinity,0,0)

  function fly(dt: number) {
    if (current.view !== 'free' || (!motion.forward && !motion.right && !motion.up)) return false
    const speed = 14 * (1 + Math.max(0, camera.position.y) / 40)
    const forward = new THREE.Vector3(Math.sin(angles.yaw), 0, Math.cos(angles.yaw))
    const right = new THREE.Vector3(-forward.z, 0, forward.x)
    camera.position.addScaledVector(forward, motion.forward*speed*dt)
      .addScaledVector(right, motion.right*speed*dt)
    camera.position.y = clamp(camera.position.y + motion.up*speed*dt, .4, 420)
    const radius = Math.hypot(camera.position.x, camera.position.z)
    // Far enough to reach the river shore, short of the mapped edge.
    if (radius > 1250) camera.position.multiplyScalar(1250/radius)
    if (camera.position.distanceToSquared(lodAnchor) > 9) {
      lodAnchor.copy(camera.position)
      seating.focus(camera.position, null)
    }
    return true
  }

  // Off-screen work is skipped: the aircraft only drives continuous frames
  // while it is inside the view, and is otherwise watched with a cheap timer.
  const frustum = new THREE.Frustum()
  const viewProjection = new THREE.Matrix4()
  function planeInView(now: number) {
    if (!plane.update(now)) return false
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    return plane.seen(frustum)
  }
  // Sleep until the aircraft or the LED boards next need frames.
  function nextWake(now: number) {
    const planeDelay = plane.wait(now) ? plane.wait(now) : .25
    return Math.min(planeDelay, lights.wait(now)) * 1000 + 30
  }
  function watchPlane() {
    const now = performance.now()/1000
    if (planeInView(now) || !lights.wait(now)) invalidate()
    else wake = window.setTimeout(watchPlane, nextWake(now))
  }

  // While the view is moving, frames drop ambient occlusion and, on slow
  // GPUs, render at a reduced resolution; a full-quality frame follows once
  // everything settles.
  let lastInput = 0
  let settle = 0
  let busy = false
  let slow = 0
  const quality = {scale: 1}
  // User choices from the graphics panel, kept apart from the automatic
  // degradation in setBusy; the effective state combines both.
  const user: Graphics = {...defaultGraphics}
  let degraded = false
  const applyOcclusion = () => { if (occlusion) occlusion.enabled = user.occlusion && !degraded }
  const applyBloom = () => { bloom.enabled = user.bloom && (current?.light ?? 0) > 0 }
  function setBusy(next: boolean) {
    if (next === busy) return
    busy = next
    // Only degrade on GPUs that cannot keep up: toggling AO on every drag made
    // contact shadows blink in and out on fast machines.
    degraded = busy && slow > 3
    applyOcclusion()
    const scale = degraded ? .65 : 1
    if (scale !== quality.scale) {
      quality.scale = scale
      resize()
    }
  }

  function draw() {
    frame = 0
    const now = performance.now()/1000
    const dt = Math.min(.1, last ? now-last : 0)
    // Count frames that were well over budget while interacting.
    if (busy && last) slow = dt > .028 ? slow + 1 : Math.max(0, slow - .25)
    last = now
    const moving = fly(dt)
    if (moving) lastInput = now
    grass(camera.position, user.grass)
    const aspect = camera.aspect
    const wide = current.view === 'air' ? 1.13 : .99
    const height = current.view === 'air' ? .665 : .53
    const tangent = Math.min(1.28,Math.max(height,wide/aspect))
    camera.fov = clamp(2 * Math.atan(tangent/angles.zoom)*180/PI, 12, 112)
    // Depth precision scales with the near plane: 5 cm suits a seat, but from
    // the air it made the turf z-fight the concrete 3.5 cm beneath it.
    // Your own chair is hidden and the next row is half a metre away, so a
    // 20 cm near plane is safe from a seat and gives four times the depth
    // precision for the thin contact shadows under every row.
    camera.near = current.view === 'seat' ? .2 : interiors[current.view] ? .12 : clamp(camera.position.y*.008, .052, 2.5)
    camera.updateProjectionMatrix()
    const cos = Math.cos(angles.pitch)
    center.set(Math.sin(angles.yaw)*cos,Math.sin(angles.pitch),Math.cos(angles.yaw)*cos)
    camera.lookAt(center.add(camera.position))
    const flying = planeInView(now)
    perimeter.tick(now) // same cycle as the ring
    const boards = lights.tick(now)
    setBusy(moving || flying || now - lastInput < .25)
    composer.render()
    clearTimeout(wake)
    clearTimeout(settle)
    if (moving || flying || boards) invalidate()
    else {
      last = 0
      wake = window.setTimeout(watchPlane, nextWake(now))
      // One sharp frame with full effects after the last movement.
      if (busy) settle = window.setTimeout(invalidate, 260)
    }
  }
  function invalidate() {
    if (!frame && !locked) frame = requestAnimationFrame(draw)
  }

  function centerView() {
    const {place,view} = current
    const {x,y,z} = place
    angles.zoom = 1
    const inside = interiors[view]
    if (inside) {
      const [ix,iy,iz] = inside
      angles.yaw = Math.atan2(-ix,-iz)
      angles.pitch = -Math.atan2(iy,Math.hypot(ix,iz))*.8
    } else if (view === 'seat') {
      angles.yaw = Math.atan2(-x,-z)
      angles.pitch = -Math.atan2(y+eyeHeight(place),Math.hypot(x,z))*.85
    } else if (view === 'field') {
      angles.yaw = 1.23
      angles.pitch = .118
    } else if (view === 'free') {
      angles.pitch = 0
    } else {
      angles.yaw = .24
      angles.pitch = -1.06
    }
    invalidate()
  }

  function setState(next: State, orientation?: Angles) {
    if (!current || next.light !== current.light) {
      lights(next.light)
      perimeter.setTime(next.light)
      time(next.light)
      plane.setTime(next.light)
      bloom.strength = [0,.3,.55][next.light]
      bloom.enabled = user.bloom && next.light > 0
      const look = looks[next.light]
      grade.uniforms.saturation.value = look.saturation
      grade.uniforms.curve.value = look.curve
      grade.uniforms.vignette.value = look.vignette
      grade.uniforms.lift.value.fromArray(look.lift)
      grade.uniforms.gain.value.fromArray(look.gain)
    }
    const change = !current || current.place !== next.place || current.view !== next.view
    if (change) {
      if (current && current.view === 'seat') saved = {...angles}
      if (current && current.place !== next.place) saved = undefined
      const {x,y,z,id} = next.place
      current = next
      if (next.view === 'seat') camera.position.set(x,y + eyeHeight(next.place),z)
      if (next.view === 'field') camera.position.set(0,1.73,0)
      if (next.view === 'air') camera.position.set(-19,165,-86)
      const inside = interiors[next.view]
      if (inside) camera.position.set(...inside)
      // Free flight starts where the camera already is, looking the same way.
      const keep = next.view === 'free'
      // From too high, or from a deep link (camera still at the origin,
      // under the turf), start over the Belgrano side instead.
      if (keep && (camera.position.y > 120 || camera.position.y < 1)) camera.position.set(-40,45,-70)
      seating.focus(camera.position, next.view==='seat' ? id : null)
      lodAnchor.copy(camera.position)
      if (saved && next.view === 'seat') Object.assign(angles,saved)
      else if (!keep) centerView()
      else angles.zoom = 1
    } else current = next
    if (orientation) Object.assign(angles,orientation)
    invalidate()
  }

  function resize() {
    const {width,height} = canvas.getBoundingClientRect()
    if (!width || !height) return
    const ratio = quality.scale * user.resolution * Math.min(window.devicePixelRatio, 2, Math.sqrt(2900000/(width*height)))
    camera.aspect = width/height
    renderer.setPixelRatio(ratio)
    renderer.setSize(width,height,false)
    composer.setPixelRatio(ratio)
    composer.setSize(width,height)
    if (current) invalidate()
  }
  new ResizeObserver(resize).observe(canvas)
  resize()

  const ray = new THREE.Raycaster()
  function pick(x:number, y:number) {
    const bounds = canvas.getBoundingClientRect()
    const cursor = new THREE.Vector2(2*(x-bounds.left)/bounds.width-1,1-2*(y-bounds.top)/bounds.height)
    ray.setFromCamera(cursor,camera)
    const nearest = seating.pick(ray)
    if (!nearest) return
    ray.far = nearest.distance-.003
    const blocked = ray.intersectObjects(obstacles,false).length
    ray.far = Infinity
    if (!blocked) onSelect(bowl.locations[nearest.id])
  }

  function zoom(factor:number) {
    angles.zoom = clamp(angles.zoom*factor,.63,5)
    lastInput = performance.now()/1000
    invalidate()
  }
  function turn(x:number,y:number) {
    const speed = 2*Math.tan(camera.fov*PI/360)/canvas.clientHeight
    angles.yaw += x*speed
    angles.pitch = clamp(angles.pitch + y*speed,-1.569,1.569)
    lastInput = performance.now()/1000
    invalidate()
  }

  const pointers = new Map<number, {x:number,y:number}>()
  let tapped: {x:number,y:number} | null = null
  function span() {
    const [a,b] = pointers.values()
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
  }
  canvas.addEventListener('pointerdown',e=>{
    if (e.button!==0) return
    canvas.setPointerCapture(e.pointerId)
    const point = {x:e.clientX,y:e.clientY}
    pointers.set(e.pointerId,point)
    tapped = pointers.size === 1 ? point : null
    canvas.classList.add('dragging')
  })
  // Hover glow for mice and pens, throttled to one seat lookup per frame.
  let hoverAt: {x:number,y:number} | null = null
  let hoverFrame = 0
  function updateHover() {
    hoverFrame = 0
    let id: number | null = null
    if (hoverAt && !pointers.size) {
      const bounds = canvas.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(2*(hoverAt.x-bounds.left)/bounds.width-1,1-2*(hoverAt.y-bounds.top)/bounds.height),camera)
      id = seating.pick(ray)?.id ?? null
    }
    canvas.style.cursor = id === null ? '' : 'pointer'
    if (seating.hover(id)) invalidate()
  }
  canvas.addEventListener('pointerleave',()=>{
    hoverAt = null
    if (!hoverFrame) hoverFrame = requestAnimationFrame(updateHover)
  })
  canvas.addEventListener('pointermove',e=>{
    if (e.pointerType !== 'touch') {
      hoverAt = {x:e.clientX,y:e.clientY}
      if (!hoverFrame) hoverFrame = requestAnimationFrame(updateHover)
    }
    const previous = pointers.get(e.pointerId)
    if (!previous) return
    const x = e.clientX, y = e.clientY
    if (tapped && Math.hypot(x-tapped.x,y-tapped.y)>4) tapped=null
    const distance = pointers.size === 2 ? span() : 0
    pointers.set(e.pointerId,{x,y})
    if (distance) zoom(span()/distance)
    if (pointers.size===1 && !tapped) turn(x-previous.x,y-previous.y)
  })
  function release(e:PointerEvent) {
    if (!pointers.delete(e.pointerId)) return
    if (e.type === 'pointerup' && tapped) pick(e.clientX,e.clientY)
    tapped = null
    if (!pointers.size) canvas.classList.remove('dragging')
  }
  canvas.addEventListener('pointerup',release)
  canvas.addEventListener('pointercancel',release)
  canvas.addEventListener('lostpointercapture',release)
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?18:1),-160,160)*.00165))
  },{passive:false})
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    locked = true
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    locked = false
    renderer.shadowMap.needsUpdate = true
    invalidate()
  })

  function capture() {
    if (frame) cancelAnimationFrame(frame)
    lastInput = 0 // full quality for the snapshot
    draw()
    return new Promise<Blob>((resolve,reject)=>{
      canvas.toBlob(result=>result ? resolve(result) : reject(new Error('PNG')), 'image/png')
    })
  }
  // Free flight: main.ts maps keys and on-screen controls to a motion vector
  // in the range −1…1 per axis (forward, strafe right, rise).
  function setMotion(next: Partial<Motion>) {
    Object.assign(motion,next)
    invalidate()
  }
  // Applies the graphics panel options live. Cheap to call repeatedly.
  function setGraphics(options: Graphics) {
    const shadowsChanged = options.shadows !== user.shadows
    const resolutionChanged = options.resolution !== user.resolution
    Object.assign(user, options)
    applyOcclusion()
    applyBloom()
    plane.setEnabled(user.aircraft)
    setSignsAnimated(user.signs)
    if (shadowsChanged) {
      renderer.shadowMap.enabled = user.shadows
      // Programs are compiled with or without shadow code: rebuild them.
      scene.traverse(o => {
        const material = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(material)) material.forEach(m => { m.needsUpdate = true })
        else if (material) material.needsUpdate = true
      })
      renderer.shadowMap.needsUpdate = true
    }
    if (resolutionChanged) resize()
    // Wake the sleeping timer so the aircraft or boards react right away.
    clearTimeout(wake)
    invalidate()
  }
  return {setState,zoom,turn,centerView,capture,angles,setMotion,setGraphics,lite}
}
