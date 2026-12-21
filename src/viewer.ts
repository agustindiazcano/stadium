import * as THREE from 'three'
import {clamp, eyeHeight, locationTitle, PI, placeLabel} from '@ground/bowl'
import {loungeSeats} from '@ground/stadium'
import type {Bowl, Place} from '@ground/bowl'
import {interiors, loungeView, air, airAngles, fieldAngles, exterior} from '@ground/cameras'
import {site} from '@ground/identity'
import {createPitch} from './pitch'
import {createPerimeter, benchSeats} from '@ground/perimeter'
import {createSeats} from './seats'
import {createStadium} from '@ground/stadium'
import {createFixtures} from '@ground/fixtures'
import {environment} from './environment'
import {createAircraft} from './aircraft'
import {setSignsAnimated} from './signs'
import {createCelebration, type Parts} from './celebration'
import {detailFor, type Graphics} from './graphics'
import {EYES, standFloor, walk} from '@ground/walking'
import type {Motion} from '@ground/walking'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js'
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js'

export type View = 'seat' | 'walk' | 'field' | 'air' | 'exterior' | 'free' | 'palco' | 'banda' | 'bodegon' | 'prensa' | 'torre' | 'banco' | 'tunel'
export const walking = (view: View) => view === 'field' || view === 'walk'
// What a hovered or clicked object reports. `onSelect` runs on click; without
// it the object only shows its tag.
export type PickInfo = {title: string, detail: string, onSelect?: () => void}
export type HoverTag = {title: string, detail: string, selectable: boolean, x: number, y: number}
export type State = { place: Place, light: number, view: View }
export type Angles = {yaw: number, pitch: number, zoom: number}
export type {Graphics} from './graphics'
const defaultGraphics: Graphics = {
  resolution: 1, occlusion: true, shadows: true, bloom: true, grass: true, aircraft: true, signs: true, seatDetail: false, ultra: false,
}

export async function createViewer(canvas: HTMLCanvasElement, bowl: Bowl, onSelect: (place: Place)=>void,
  onPose: (eye: THREE.Vector3, yaw: number, horizontalFov: number) => void) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, powerPreference: 'high-performance', alpha: false,
  })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(60, 1, .052, 1900)
  const logo = new Image()
  logo.src = import.meta.env.BASE_URL + site.logo
  const [seating, time] = await Promise.all([
    createSeats(scene,bowl.seats),environment(scene,renderer),logo.decode(),document.fonts.load('700 36px "Barlow Condensed"'),
  ])
  // Phones and touch-first screens get lighter effects (no AO, sparser grass).
  const lite = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600
  // The model export only includes the stadium. Keep the neighbourhood,
  // picking proxies, dynamic seat batches and atmospheric effects separate.
  const stadium = new THREE.Group()
  scene.add(stadium)
  const grass = createPitch(stadium,logo,lite)
  const perimeter = createPerimeter(stadium,logo)
  const obstacles = createStadium(stadium,logo)
  const lights = createFixtures(stadium,logo)
  const plane = createAircraft(scene)
  // Off until the button asks for it. Outside the stadium group, so the
  // exported model stays empty of fans and fireworks; added before the AO
  // pass collects the sprites it must skip.
  const celebration = createCelebration(bowl.locations, {colors: site.flag, band: site.flagBand, floor: standFloor, lite})
  scene.add(celebration.group)
  const buffer = new THREE.Vector2()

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
      // Cloth that moves in its vertex shader would sit flat in them.
      if (m && !Array.isArray(m) && (m.transparent && !m.depthWrite || o.userData.noAO)) see.push(o)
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
  // night), so only the floodlight lamps (driven at 6) bloom, plus the flares
  // and fireworks of the welcome show (celebration.ts).
  const bloom = new UnrealBloomPass(new THREE.Vector2(1,1), .6, .4, 3.6)
  composer.addPass(bloom)
  // Broadcast look: filmic tone curve, then a display-space grade.
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  // Exposure follows the time of day: see lighting.ts.
  composer.addPass(new OutputPass())
  const grade = new ShaderPass({
    uniforms: {
      tDiffuse: {value: null},
      saturation: {value: 1.1},
      curve: {value: .3},
      lift: {value: new THREE.Vector3()},
      gain: {value: new THREE.Vector3()},
      vignette: {value: .16},
      greenMute: {value: .5},
      grain: {value: .018},
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse;
      uniform float saturation, curve, vignette, greenMute, grain;
      uniform vec3 lift, gain;
      varying vec2 vUv;
      void main() {
        vec4 source = texture2D(tDiffuse, vUv);
        vec3 c = source.rgb;
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // Photochemical greens: the turf and trees lose their video-game
        // saturation and lean towards olive, as on film stock.
        float green = smoothstep(0.0, 0.12, c.g - max(c.r, c.b));
        c = mix(c, mix(vec3(luma), c, 0.55) * vec3(1.03, 0.97, 0.9), green * greenMute);
        c = mix(vec3(luma), c, saturation);
        c = mix(c, c * c * (3.0 - 2.0 * c), curve);          // S-curve
        c += lift * (1.0 - luma) * (1.0 - luma) + gain * luma * luma; // split toning
        // Shoulder: highlights roll off instead of clipping to white.
        c = mix(c, 1.0 - exp(-c * 1.6) * 1.0, 0.18);
        vec2 d = vUv - 0.5;
        c *= 1.0 - vignette * dot(d, d) * 2.4;
        // Fine static grain, strongest in the mid-tones. Static on purpose:
        // animating it would need continuous frames.
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        c += n * grain * (1.0 - abs(luma * 2.0 - 1.0));
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), source.a);
      }`,
  })
  composer.addPass(grade)
  // Cinematic, large-format film look: restrained saturation, olive greens,
  // steel-blue shadows and neutral-warm highlights. Day stays naturalistic,
  // dusk adds amber in the highlights, night goes cold and contrasty.
  const looks = [
    {saturation:.84, curve:.36, lift:[-.012,.002,.016], gain:[.014,.006,-.01], vignette:.22, greenMute:.55},
    {saturation:.86, curve:.38, lift:[-.008,.0,.018], gain:[.03,.012,-.016], vignette:.26, greenMute:.45},
    {saturation:.82, curve:.42, lift:[-.014,.006,.03], gain:[.006,.008,.01], vignette:.3, greenMute:.35},
  ]

  let current: State
  let frame = 0
  const angles = {yaw:0, pitch:0, zoom:1}
  let saved: Angles | undefined
  let locked = false
  const center = new THREE.Vector3()
  const motion: Motion = {forward:0, right:0, up:0, run:false}
  let motionAt = 0
  let wake = 0
  const lodAnchor = new THREE.Vector3(Infinity,0,0)

  function move(now: number) {
    const dt = Math.min(.12, now - motionAt)
    motionAt = now
    const ground = walking(current.view)
    if (!ground && current.view !== 'free') return false
    if (!motion.forward && !motion.right && (ground || !motion.up)) return false
    if (ground) {
      const start = current.view === 'walk' ? current.place : undefined
      camera.position.set(...walk(camera.position, angles.yaw, motion, dt, start))
    } else {
      const forward = new THREE.Vector3(Math.sin(angles.yaw), 0, Math.cos(angles.yaw))
      const right = new THREE.Vector3(-forward.z, 0, forward.x)
      const speed = 14 * (1 + Math.max(0, camera.position.y) / 40)
      camera.position.addScaledVector(forward, motion.forward*speed*dt)
        .addScaledVector(right, motion.right*speed*dt)
      camera.position.y = clamp(camera.position.y + motion.up*speed*dt, .4, 420)
      const radius = Math.hypot(camera.position.x, camera.position.z)
      // Far enough to reach the river shore, short of the mapped edge.
      if (radius > 1250) camera.position.multiplyScalar(1250/radius)
    }
    if (camera.position.distanceToSquared(lodAnchor) > (current.view === 'walk' ? 2.25 : 9)) {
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

  // Keep the user's resolution and ambient occlusion fixed, including while
  // turning, flying or watching a moving sign. This also avoids reallocating
  // the composer's full-size targets in the middle of a gesture.
  const user: Graphics = {...defaultGraphics}
  const applyOcclusion = () => { if (occlusion) occlusion.enabled = user.occlusion }
  const applyBloom = () => { bloom.enabled = user.bloom && (current?.light ?? 0) > 0 }

  // Target the nearest façade at street level. As the camera climbs,
  // move the pivot into the bowl to keep the entire footprint in view.
  function orbitExterior() {
    const {yaw, pitch} = angles
    const dx = Math.sin(yaw), dz = Math.cos(yaw)
    const radius = 1 / Math.hypot(dx / exterior.x, dz / exterior.z)
    const pivot = (radius - 58) * (1 - THREE.MathUtils.smoothstep(-pitch, .25, 1.16))
    const range = radius - pivot
    const r = pivot + range * Math.cos(pitch)
    camera.position.set(-dx*r, exterior.target - range*Math.sin(pitch), exterior.offset - dz*r)
  }

  function draw() {
    frame = 0
    const now = performance.now()/1000
    if (current.view === 'exterior') orbitExterior()
    const moving = move(now)
    if (moving && hoverActive) scheduleHover()
    grass(camera.position, user.grass)
    const aspect = camera.aspect
    const wide = current.view === 'air' ? 1.13 : .99
    const height = current.view === 'air' ? .665 : .53
    // Very wide vertical fields of view stretch the edges on portrait
    // screens, making a simple turn look like a change in zoom.
    const tangent = Math.min(lite ? .94 : 1.28, Math.max(height,wide/aspect))
    camera.fov = clamp(2 * Math.atan(tangent/angles.zoom)*180/PI, 12, 112)
    // Depth precision scales with the near plane: 5 cm suits a seat, but from
    // the air it made the turf z-fight the concrete 3.5 cm beneath it.
    // Your own chair is hidden and the next row is half a metre away, so a
    // 20 cm near plane is safe from a seat and gives four times the depth
    // precision for the thin contact shadows under every row.
    camera.near = current.view === 'seat' ? .2 : current.view === 'walk' || interiors[current.view] ? .12 : clamp(camera.position.y*.008, .052, 2.5)
    camera.updateProjectionMatrix()
    const cos = Math.cos(angles.pitch)
    center.set(Math.sin(angles.yaw)*cos,Math.sin(angles.pitch),Math.cos(angles.yaw)*cos)
    camera.lookAt(center.add(camera.position))
    onPose(camera.position, angles.yaw, 2 * Math.atan(aspect * Math.tan(camera.fov * PI / 360)))
    const flying = planeInView(now)
    perimeter.tick(now) // same cycle as the ring
    const boards = lights.tick(now)
    // The crowd is culled and simplified for this camera and buffer height.
    const party = celebration.tick(now, camera, renderer.getDrawingBufferSize(buffer).y)
    composer.render()
    clearTimeout(wake)
    if (moving || flying || boards || party) invalidate()
    else {
      wake = window.setTimeout(watchPlane, nextWake(now))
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
      if (view === 'tunel') angles.pitch = .2 // up the stairs, towards the light
    } else if (view === 'walk') {
      const eye = camera.position
      angles.yaw = Math.atan2(-eye.x, -eye.z)
      angles.pitch = -Math.atan2(eye.y, Math.hypot(eye.x, eye.z)) * .85
    } else if (view === 'seat') {
      angles.yaw = Math.atan2(-x,-z)
      angles.pitch = -Math.atan2(y+eyeHeight(place),Math.hypot(x,z))*.85
    } else if (view === 'field') {
      angles.yaw = fieldAngles[0]
      angles.pitch = fieldAngles[1]
    } else if (view === 'exterior') {
      angles.yaw = exterior.yaw
      angles.pitch = -.23
      orbitExterior()
    } else if (view === 'free') {
      angles.pitch = 0
    } else {
      angles.yaw = airAngles[0]
      angles.pitch = airAngles[1]
    }
    invalidate()
  }

  function setState(next: State, orientation?: Angles) {
    if (!current || next.light !== current.light) {
      lights(next.light)
      perimeter.setTime(next.light)
      grass.setTime(next.light)
      time.setTime(next.light)
      plane.setTime(next.light)
      celebration.setTime(next.light)
      bloom.strength = [0,.3,.55][next.light]
      bloom.enabled = user.bloom && next.light > 0
      const look = looks[next.light]
      grade.uniforms.saturation.value = look.saturation
      grade.uniforms.curve.value = look.curve
      grade.uniforms.vignette.value = look.vignette
      grade.uniforms.greenMute.value = look.greenMute
      grade.uniforms.lift.value.fromArray(look.lift)
      grade.uniforms.gain.value.fromArray(look.gain)
    }
    const change = !current || current.place !== next.place || current.view !== next.view
    if (change) {
      if (current && current.view === 'seat') saved = {...angles}
      if (current && current.place !== next.place) saved = undefined
      const {x,y,z,id} = next.place
      const standingUp = next.view === 'walk' && current?.view === 'seat' && current.place === next.place
      current = next
      // Exterior-only detail lives on its own layer. Interior frames avoid
      // processing the neighbourhood and stair towers twice (colour + AO).
      const outside = next.view === 'air' || next.view === 'free' || next.view === 'exterior'
      if (outside !== camera.layers.isEnabled(1)) {
        if (outside) camera.layers.enable(1)
        else camera.layers.disable(1)
        ray.layers.mask = camera.layers.mask
        renderer.shadowMap.needsUpdate = true
      }
      time.setBuildings(outside)
      if (next.view === 'seat') camera.position.set(x,y + eyeHeight(next.place),z)
      if (next.view === 'walk') camera.position.set(...standFloor(next.place, x, z))
      if (next.view === 'field') camera.position.set(0,EYES,0)
      if (next.view === 'air') camera.position.set(...air)
      if (next.view === 'exterior') centerView()
      const inside = interiors[next.view]
      if (inside) camera.position.set(...inside)
      // Free flight starts where the camera already is, looking the same way.
      const keep = next.view === 'free'
      // From too high, or from a deep link (camera still at the origin,
      // under the turf), start over the side stand instead.
      if (keep && (camera.position.y > 120 || camera.position.y < 1)) camera.position.set(-40,45,-70)
      seating.focus(camera.position, next.view==='seat' ? id : null)
      celebration.vacate(next.view === 'seat' || next.view === 'walk' ? id : null)
      lodAnchor.copy(camera.position)
      if (saved && next.view === 'seat') Object.assign(angles,saved)
      else if (keep) angles.zoom = 1
      else if (!standingUp && next.view !== 'exterior') centerView()
    } else current = next
    if (orientation) Object.assign(angles,orientation)
    invalidate()
  }

  function resize() {
    const {width,height} = canvas.getBoundingClientRect()
    if (!width || !height) return
    const ratio = user.resolution * Math.min(window.devicePixelRatio, 2, Math.sqrt(2900000/(width*height)))
    camera.aspect = width/height
    renderer.setPixelRatio(ratio)
    renderer.setSize(width,height,false)
    composer.setPixelRatio(ratio)
    composer.setSize(width,height)
    if (current) invalidate()
  }
  new ResizeObserver(resize).observe(canvas)
  resize()

  const english = () => document.documentElement.lang === 'en'
  const ray = new THREE.Raycaster()
  // Extra objects (lounge chairs, ...) that take part in hover and click
  // alongside the bowl seats. Returns a function that unregisters it.
  const pickables: {object: THREE.Object3D, resolve: (hit: THREE.Intersection) => PickInfo | null}[] = []
  function addPickable(object: THREE.Object3D, resolve: (hit: THREE.Intersection) => PickInfo | null) {
    const entry = {object, resolve}
    pickables.push(entry)
    return () => { const i = pickables.indexOf(entry); if (i >= 0) pickables.splice(i, 1) }
  }
  // Lounge chairs, stools and sofa places: invisible boxes that take part in
  // picking only while you are inside that lounge. Clicking one sits you
  // there, looking at the centre spot.
  const proxies = new THREE.InstancedMesh(new THREE.BoxGeometry(.55, .9, .55),
    new THREE.MeshBasicMaterial({visible: false}), loungeSeats.length)
  proxies.name = 'Selección de asientos de salones'
  loungeSeats.forEach((s, i) => proxies.setMatrixAt(i, new THREE.Matrix4().makeTranslation(s.at.x, s.at.y + .2, s.at.z)))
  proxies.computeBoundingSphere()
  scene.add(proxies)
  function sitAt(eye: THREE.Vector3) {
    camera.position.copy(eye)
    angles.yaw = Math.atan2(-eye.x, -eye.z)
    angles.pitch = -Math.atan2(eye.y, Math.hypot(eye.x, eye.z)) * .8
    angles.zoom = 1
    lodAnchor.copy(eye)
    seating.focus(eye, null)
    invalidate()
  }
  addPickable(proxies, hit => {
    const seat = hit.instanceId === undefined ? null : loungeSeats[hit.instanceId]
    if (!seat || loungeView[seat.lounge] !== current.view) return null
    return {title: seat.lounge, detail: seat.label, onSelect: () => sitAt(seat.eye)}
  })
  // Bench seats can be picked from any view: clicking one takes you down to
  // the bench and sits you there. main.ts owns the view (hash, buttons), so
  // the switch goes through it.
  let requestView = (view: View) => setState({...current, view})
  function setViewHandler(handler: (view: View) => void) { requestView = handler }
  // Each seat's pick volume fills the dugout up to its glass roof: from the
  // stands the sunken seats themselves are hidden by the front rows.
  const benchProxies = new THREE.InstancedMesh(new THREE.BoxGeometry(.6, 2.3, 2.1),
    new THREE.MeshBasicMaterial({visible: false}), benchSeats.length)
  benchProxies.name = 'Selección de asientos del banco'
  benchSeats.forEach((s, i) => benchProxies.setMatrixAt(i, new THREE.Matrix4().makeTranslation(s.at.x, s.at.y + .7, s.at.z - .5)))
  benchProxies.computeBoundingSphere()
  scene.add(benchProxies)
  addPickable(benchProxies, hit => {
    const seat = hit.instanceId === undefined ? null : benchSeats[hit.instanceId]
    if (!seat) return null
    const [bench, number] = seat.label.split(' · Asiento ')
    return {title: bench, detail: 'Asiento ' + number, onSelect: () => {
      if (current.view !== 'banco') requestView('banco')
      sitAt(seat.eye)
    }}
  })
  // Standing terraces and the accessible platform have no chairs to hit, so
  // each spot gets an invisible block covering its share of the terrace. It
  // is tall because the terrace climbs under it: from the stands the ray
  // meets its top, from the pitch its front, above the steps either way.
  const spots = bowl.locations.filter(p => p.kind !== 'seat')
  const spotProxies = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({visible: false}), spots.length)
  spotProxies.name = 'Selección de lugares de pie'
  spots.forEach((p, i) => {
    const [width, depth, height] = p.kind === 'standing' ? [site.terraceWidth, site.terraceDepth, 3.2] : [1.25, 1.6, 1.8]
    spotProxies.setMatrixAt(i, new THREE.Matrix4().makeRotationY(p.yaw)
      .setPosition(p.x, p.y + height/2 - .6, p.z).scale(new THREE.Vector3(width, height, depth)))
  })
  spotProxies.computeBoundingSphere()
  scene.add(spotProxies)
  addPickable(spotProxies, hit => {
    const place = hit.instanceId === undefined ? null : spots[hit.instanceId]
    if (!place || place === current.place) return null
    return {title: locationTitle(place.section, english()), detail: placeLabel(place, english()), onSelect: () => onSelect(place)}
  })
  type Target = PickInfo & {distance: number, seat: number | null}
  // Nearest thing under the cursor, unless the structure is in front of it.
  function locate(x: number, y: number): Target | null {
    const bounds = canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(2*(x-bounds.left)/bounds.width-1,1-2*(y-bounds.top)/bounds.height),camera)
    let best: Target | null = null
    const seat = seating.pick(ray)
    if (seat) {
      const place = bowl.locations[seat.id]
      best = {distance: seat.distance, seat: seat.id, title: locationTitle(place.section, english()), detail: placeLabel(place, english()), onSelect: () => onSelect(place)}
    }
    for (const {object, resolve} of pickables) {
      if (!object.visible) continue
      for (const hit of ray.intersectObject(object, true)) {
        const info = resolve(hit)
        if (!info) continue
        if (!best || hit.distance < best.distance) best = {...info, distance: hit.distance, seat: null}
        break
      }
    }
    if (!best) return null
    ray.far = best.distance-.003
    const blocked = ray.intersectObjects(obstacles,false).length
    ray.far = Infinity
    return blocked ? null : best
  }
  function pick(x:number, y:number) {
    locate(x,y)?.onSelect?.()
  }

  function zoom(factor:number) {
    angles.zoom = clamp(angles.zoom*factor,.63,5)
    invalidate()
  }
  function turn(x:number,y:number) {
    const speed = 2*Math.tan(camera.fov*PI/360)/canvas.clientHeight
    angles.yaw += x*speed
    angles.pitch = current.view === 'exterior'
      ? clamp(angles.pitch + y*speed, -1.42, .24)
      : clamp(angles.pitch + y*speed, -1.569, 1.569)
    invalidate()
  }

  const pointers = new Map<number, {x:number,y:number}>()
  let pinch = 0
  let pinching = false
  let tapped: {x:number,y:number} | null = null
  function span() {
    const [a,b] = pointers.values()
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
  }
  function resetGesture() {
    tapped = null
    pinch = 0
    pinching = false
    pointers.clear()
    canvas.classList.remove('dragging')
  }
  window.addEventListener('blur', resetGesture)
  window.addEventListener('resize', resetGesture)
  // Safari also dispatches native gestures. Only this canvas owns the pinch.
  for (const type of ['gesturestart', 'gesturechange', 'touchmove', 'contextmenu']) {
    canvas.addEventListener(type, e => { if (e.cancelable) e.preventDefault() }, {passive: false})
  }
  canvas.addEventListener('pointerdown',e=>{
    if (e.button!==0 || document.pointerLockElement === canvas) return
    if (e.isPrimary) resetGesture()
    if (pointers.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    const point = {x:e.clientX,y:e.clientY}
    pointers.set(e.pointerId,point)
    tapped = pointers.size === 1 && e.isPrimary ? point : null
    // Only two fingers that both started on the 3D view can zoom it.
    if (pointers.size === 2 && e.pointerType === 'touch') pinch = span()
    canvas.classList.add('dragging')
    scheduleHover()
  })
  // Hover glow and tag, throttled to one lookup per frame. No lookups while
  // dragging, walking or with a dialog open.
  let hoverAt: {x:number,y:number} | null = null
  let hoverTag = false
  let hoverActive = false
  let hoverFrame = 0
  let onHover: ((tag: HoverTag | null) => void) | undefined
  function scheduleHover() {
    if (!hoverFrame) hoverFrame = requestAnimationFrame(updateHover)
  }
  function updateHover() {
    hoverFrame = 0
    const idle = !!hoverAt && !pointers.size && !motion.forward && !motion.right &&
      document.pointerLockElement !== canvas && !document.querySelector('dialog[open]')
    const target = idle ? locate(hoverAt!.x, hoverAt!.y) : null
    hoverActive = !!target
    canvas.style.cursor = target?.onSelect ? 'pointer' : ''
    if (seating.hover(target?.seat ?? null)) invalidate()
    onHover?.(target && hoverTag ? {title: target.title, detail: target.detail, selectable: !!target.onSelect, x: hoverAt!.x, y: hoverAt!.y} : null)
  }
  canvas.addEventListener('pointerleave',()=>{
    hoverAt = null
    scheduleHover()
  })
  document.addEventListener('pointerlockchange', () => {
    hoverAt = null
    resetGesture()
    scheduleHover()
  })
  document.addEventListener('mousemove', e => {
    if (document.pointerLockElement === canvas && walking(current.view)) {
      turn(-e.movementX, -e.movementY)
    }
  })
  canvas.addEventListener('pointermove',e=>{
    if (document.pointerLockElement === canvas) return
    if (e.pointerType !== 'touch') {
      hoverAt = {x:e.clientX,y:e.clientY}
      hoverTag = e.pointerType === 'mouse' && e.buttons === 0
      scheduleHover()
    }
    const previous = pointers.get(e.pointerId)
    if (!previous) return
    const x = e.clientX, y = e.clientY
    if (tapped && Math.hypot(x-tapped.x,y-tapped.y)>4) tapped=null
    pointers.set(e.pointerId,{x,y})
    if (pinch && pointers.size === 2) {
      const distance = span()
      if (pinching || Math.abs(distance - pinch) > 10) {
        zoom(distance / pinch)
        pinch = distance
        pinching = true
      }
    }
    if (pointers.size===1 && !tapped) {
      const direction = walking(current.view) ? -1 : 1
      turn(direction * (x - previous.x), direction * (y - previous.y))
    }
  })
  function release(e:PointerEvent) {
    if (!pointers.delete(e.pointerId)) return
    pinch = 0
    pinching = false
    hoverTag = false // shown again on the next mouse move
    if (e.type === 'pointerup' && tapped && !motion.forward && !motion.right) pick(e.clientX,e.clientY)
    tapped = null
    if (!pointers.size) canvas.classList.remove('dragging')
  }
  canvas.addEventListener('pointerup',release)
  canvas.addEventListener('pointercancel',release)
  canvas.addEventListener('lostpointercapture',release)
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    if (pointers.size) return
    scheduleHover()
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
    draw()
    return new Promise<Blob>((resolve,reject)=>{
      canvas.toBlob(result=>result ? resolve(result) : reject(new Error('PNG')), 'image/png')
    })
  }
  // Integrate the previous input up to the event. A quick tap between two
  // rendered frames should still result in a step, even on a slow phone.
  function setMotion(next: Partial<Motion>) {
    if (current) move(performance.now() / 1000)
    Object.assign(motion,next)
    invalidate()
  }
  function setHoverHandler(handler: (tag: HoverTag | null) => void) { onHover = handler }
  // Applies the graphics panel options live. Cheap to call repeatedly.
  // Ultra detail: finer sun shadows, more AO samples and full anisotropic
  // filtering. Alta keeps the values it had (lite phones their own map).
  const anisotropy = new WeakMap<THREE.Texture, number>()
  function applyUltra(ultra: boolean) {
    const detail = detailFor(ultra)
    time.setShadowDetail(ultra ? detail.shadowSize : null, detail.normalBias)
    occlusion?.updateGtaoMaterial({samples: detail.aoSamples})
    occlusion?.updatePdMaterial({samples: detail.aoSamples})
    const most = renderer.capabilities.getMaxAnisotropy()
    scene.traverse(o => {
      const materials = (o as THREE.Mesh).material
      for (const m of Array.isArray(materials) ? materials : materials ? [materials] : []) {
        for (const value of Object.values(m)) {
          if (!(value instanceof THREE.Texture) || value.anisotropy <= 1 && !anisotropy.has(value)) continue
          if (!anisotropy.has(value)) anisotropy.set(value, value.anisotropy)
          const next = ultra ? Math.min(most, detail.anisotropy) : anisotropy.get(value)!
          if (value.anisotropy !== next) { value.anisotropy = next; value.needsUpdate = true }
        }
      }
    })
  }
  function setGraphics(options: Graphics) {
    const detail = detailFor(options.ultra)
    if (options.seatDetail !== user.seatDetail || options.ultra !== user.ultra) {
      const [close, medium] = options.seatDetail ? detail.seatRanges : [3.7, 16]
      seating.setDetail(close, medium)
    }
    if (options.ultra !== user.ultra) applyUltra(options.ultra)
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
  async function exportModel() {
    const {stadiumGLB} = await import('./export')
    return stadiumGLB(renderer, stadium, grass.turf, seating.template, bowl.seats, site.name)
  }
  function setCelebration(on: boolean) {
    celebration.set(on, performance.now()/1000)
    invalidate()
  }
  function setCelebrationParts(parts: Partial<Parts>) {
    celebration.setParts(parts)
    invalidate()
  }
  return {setCelebration,setCelebrationParts,setState,zoom,turn,centerView,capture,exportModel,angles,setMotion,setGraphics,lite,addPickable,setHoverHandler,setViewHandler}
}
