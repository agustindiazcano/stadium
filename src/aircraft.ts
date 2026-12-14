import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// A narrow-body airliner (A320 class, metres) on approach to Aeroparque.
// Local axes: nose towards +z, up +y, left wing towards +x.
// The livery is generic: no real airline is depicted.

const LENGTH = 37.6
const HALF = LENGTH / 2

// Fuselage radius along the body, from nose (+) to tail (−).
const profile: [number, number][] = [
  [HALF, 0], [HALF - .18, .52], [HALF - .55, .98], [HALF - 1.2, 1.42], [HALF - 2.2, 1.76],
  [HALF - 3.6, 1.95], [HALF - 5, 1.98], [-7, 1.98], [-9, 1.88], [-11.5, 1.6],
  [-14, 1.18], [-16.2, .78], [-17.9, .42], [-HALF, .2], [-HALF - .05, 0],
]

function livery() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 512
  const g = canvas.getContext('2d')!
  // u (x) runs around the body: 0 belly, .25 right side, .5 crown, .75 left side.
  // v (y) runs from tail (0) to nose (1); the canvas is flipped vertically by three.
  g.fillStyle = '#f4f5f7'
  g.fillRect(0, 0, 2048, 512)
  const belly = g.createLinearGradient(0, 0, 2048, 0)
  belly.addColorStop(0, '#9aa1aa')
  belly.addColorStop(.16, '#c9cdd2')
  belly.addColorStop(.2, 'rgba(244,245,247,0)')
  belly.addColorStop(.8, 'rgba(244,245,247,0)')
  belly.addColorStop(.84, '#c9cdd2')
  belly.addColorStop(1, '#9aa1aa')
  g.fillStyle = belly
  g.fillRect(0, 0, 2048, 512)
  for (const side of [.25, .75]) {
    const centre = side * 2048
    const dir = side < .5 ? 1 : -1
    // Cheatline below the windows, widening towards the tail.
    g.fillStyle = '#1d3f8f'
    g.beginPath()
    g.moveTo(centre - dir * 40, 30)
    g.lineTo(centre - dir * 40, 470)
    g.lineTo(centre - dir * 58, 470)
    g.lineTo(centre - dir * 140, 30)
    g.fill()
    g.fillStyle = '#6cb4e4'
    g.fillRect(centre - dir * 28 - 4, 60, 8, 400)
    // Cabin windows and doors.
    const windowRow = centre + dir * 62
    g.fillStyle = '#20252c'
    for (let y = 90; y < 432; y += 9.4) {
      if (Math.abs(y - 250) < 6) continue
      g.fillRect(windowRow - 6, y, 12, 5.4)
    }
    g.strokeStyle = '#a7adb5'
    g.lineWidth = 2
    for (const y of [70, 438, 248]) g.strokeRect(windowRow - 16, y - 10, 30, 20)
    // Cockpit windows.
    g.fillStyle = '#15191e'
    g.beginPath()
    g.moveTo(centre + dir * 54, 478)
    g.lineTo(centre + dir * 120, 478)
    g.lineTo(centre + dir * 130, 494)
    g.lineTo(centre + dir * 48, 494)
    g.fill()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

function finPaint() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const g = canvas.getContext('2d')!
  g.fillStyle = '#1d3f8f'
  g.fillRect(0, 0, 512, 512)
  g.fillStyle = '#6cb4e4'
  g.beginPath()
  g.moveTo(0, 330)
  g.bezierCurveTo(170, 260, 330, 200, 512, 60)
  g.lineTo(512, 150)
  g.bezierCurveTo(330, 270, 170, 330, 0, 400)
  g.fill()
  g.fillStyle = '#f4f5f7'
  g.beginPath()
  g.arc(300, 300, 54, 0, Math.PI * 2)
  g.fill()
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

// A lifting surface between two chord lines, each given by leading and
// trailing edge points. The section is a flattened lozenge with its
// thickest point at 30 % chord.
function surface(rootLE: THREE.Vector3, rootTE: THREE.Vector3, tipLE: THREE.Vector3, tipTE: THREE.Vector3,
  rootThickness: number, tipThickness: number, up = new THREE.Vector3(0, 1, 0)) {
  const section = (le: THREE.Vector3, te: THREE.Vector3, t: number) => {
    const crest = le.clone().lerp(te, .3)
    return [le, crest.clone().addScaledVector(up, t / 2), te, crest.clone().addScaledVector(up, -t / 2)]
  }
  const a = section(rootLE, rootTE, rootThickness)
  const b = section(tipLE, tipTE, tipThickness)
  const positions: number[] = []
  const quad = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, s: THREE.Vector3) => {
    for (const v of [p, q, r, p, r, s]) positions.push(v.x, v.y, v.z)
  }
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    quad(a[i], a[j], b[j], b[i])
  }
  quad(b[0], b[1], b[2], b[3])
  quad(a[3], a[2], a[1], a[0])
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function mirror(geometry: THREE.BufferGeometry) {
  const copy = geometry.clone().scale(-1, 1, 1)
  // Mirroring flips the winding: swap two vertices of every triangle.
  const p = copy.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1)
    p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2))
    p.setXYZ(i + 2, x, y, z)
  }
  copy.computeVertexNormals()
  return copy
}

function buildAirliner() {
  const group = new THREE.Group()
  group.name = 'Avión de línea'

  const lathe = new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)).reverse(), 40)
  lathe.rotateX(Math.PI / 2)
  // Upswept tail cone and a slightly flattened belly.
  const pos = lathe.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i)
    let y = pos.getY(i)
    if (y < 0) y *= .94
    if (z < -8) y += ((-8 - z) / 10.8) ** 1.6 * 1.35
    pos.setY(i, y)
  }
  lathe.computeVertexNormals()
  // LatheGeometry runs v from first to last point: the reversed profile starts at the tail.
  const paint = new THREE.MeshStandardMaterial({ map: livery(), roughness: .32, metalness: .05 })
  const body = new THREE.Mesh(lathe, paint)
  group.add(body)

  const white = new THREE.MeshStandardMaterial({ color: 0xe9ebee, roughness: .38, metalness: .08 })
  const grey = new THREE.MeshStandardMaterial({ color: 0xa9aeb5, roughness: .45, metalness: .35 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: .6 })
  const fin = new THREE.MeshStandardMaterial({ map: finPaint(), roughness: .34, metalness: .05 })

  // Low-mounted swept wing with dihedral and sharklets.
  const wing = surface(v(1.95, -1.05, 2.4), v(1.95, -1.05, -5.6), v(17.4, .55, -7.6), v(17.4, .55, -9.15), .95, .22)
  const sharklet = surface(v(17.4, .55, -7.55), v(17.4, .55, -9.15), v(17.75, 2.95, -9.35), v(17.75, 2.95, -10.15), .18, .08,
    v(1, 0, 0))
  const wings = mergeGeometries([wing, mirror(wing), sharklet, mirror(sharklet)])
  group.add(new THREE.Mesh(wings, grey))

  // Wing-to-body fairing.
  const fairing = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), white)
  fairing.scale.set(2.25, 1.05, 6.4)
  fairing.position.set(0, -1.35, -1.2)
  group.add(fairing)

  const stabiliser = surface(v(.6, .95, -14.2), v(.6, .95, -18), v(6.2, 1.45, -17.4), v(6.2, 1.45, -18.75), .4, .12)
  group.add(new THREE.Mesh(mergeGeometries([stabiliser, mirror(stabiliser)]), white))

  const tail = surface(v(0, 1.4, -10.9), v(0, 1.4, -18.3), v(0, 7.9, -16.6), v(0, 7.9, -18.95), .42, .14, v(1, 0, 0))
  const uv: number[] = []
  const tp = tail.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < tp.count; i++) uv.push((-tp.getZ(i) - 10.9) / 8.05, (tp.getY(i) - 1.4) / 6.5)
  tail.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  group.add(new THREE.Mesh(tail, fin))

  // Turbofan nacelles with pylons.
  const nacelle = new THREE.LatheGeometry([
    [.0, -2.6], [.42, -2.55], [.72, -2.1], [.98, -1], [1.06, .6], [1.02, 1.6], [.92, 1.95], [.78, 1.98],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 28).rotateX(Math.PI / 2)
  const intake = new THREE.CircleGeometry(.8, 24).translate(0, 0, 1.97)
  for (const side of [-1, 1]) {
    const x = side * 5.75
    const engine = new THREE.Mesh(nacelle, white)
    engine.position.set(x, -2.25, 3.3)
    const fan = new THREE.Mesh(intake, dark)
    fan.position.copy(engine.position)
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(.32, 1.1, 4.4), white)
    pylon.position.set(x, -1.4, 2.2)
    pylon.rotation.x = .08
    group.add(engine, fan, pylon)
  }

  // Lowered gear on approach.
  for (const [x, z] of [[-3.8, -1.8], [3.8, -1.8], [0, 12.5]]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, 2.1, 8), grey)
    strut.position.set(x, -2.95, z)
    const wheels = new THREE.Mesh(new THREE.CylinderGeometry(.58, .58, .9, 16).rotateZ(Math.PI / 2), dark)
    wheels.position.set(x, -4.05, z)
    group.add(strut, wheels)
  }
  return group
}

function lightSprite() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const g = canvas.getContext('2d')!
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(.18, 'rgba(255,255,255,.75)')
  gradient.addColorStop(.45, 'rgba(255,255,255,.14)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gradient
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(canvas)
}

type Beacon = { sprite: THREE.Sprite, size: number, period: number, phase: number, duty: number, always: boolean }

// Final approach parallel to the Río de la Plata shore, east of the stadium.
// Reports from Núñez put approaches to runway 13 at roughly 60–200 m here.
const START = new THREE.Vector3(420, 270, 2100)
const END = new THREE.Vector3(420, 70, -2100)
const SPEED = 72 // m/s, about 140 knots
const INTERVAL = 75 // seconds between the start of two passes
const FIRST = 4

export function createAircraft(scene: THREE.Scene) {
  const plane = buildAirliner()
  plane.visible = false
  scene.add(plane)

  const glow = lightSprite()
  const beacons: Beacon[] = []
  const beacon = (color: number, at: THREE.Vector3, size: number, period = 0, phase = 0, duty = 1, always = false) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, sizeAttenuation: false, fog: false,
    }))
    sprite.position.copy(at)
    sprite.renderOrder = 20
    plane.add(sprite)
    beacons.push({ sprite, size, period, phase, duty, always })
  }
  beacon(0xff2a2a, v(17.75, 2.95, -9.9), .012)
  beacon(0x2aff6a, v(-17.75, 2.95, -9.9), .012)
  beacon(0xffffff, v(17.6, .6, -9.4), .018, 1.2, 0, .06)
  beacon(0xffffff, v(-17.6, .6, -9.4), .018, 1.2, .02, .06)
  beacon(0xffffff, v(0, .5, -HALF - .1), .014, 1.2, .1, .06)

  const path = END.clone().sub(START)
  const duration = path.length() / SPEED
  const heading = path.clone().normalize()
  const ahead = new THREE.Vector3()
  let mode = 0
  let origin = -1

  // With reduced motion the aircraft holds still at the middle of its pass.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches

  let enabled = true

  function update(seconds: number) {
    if (!enabled) {
      plane.visible = false
      return false
    }
    if (origin < 0) origin = seconds + FIRST - INTERVAL
    const t = still ? duration * .5 : (seconds - origin) % INTERVAL
    plane.visible = t < duration
    if (!plane.visible) return false
    plane.position.copy(START).addScaledVector(path, t / duration)
    plane.lookAt(ahead.copy(plane.position).add(heading))
    plane.rotateX(-.045) // nose-up attitude on the glide path
    for (const b of beacons) {
      const on = !b.period || ((seconds + b.phase) % b.period) / b.period < b.duty
      const lit = b.always || mode > 0
      b.sprite.visible = on && lit
      b.sprite.scale.setScalar(b.size * (mode === 0 ? .7 : 1))
    }
    return !still
  }

  // Seconds until the next pass begins.
  function wait(seconds: number) {
    if (still || !enabled) return 3600
    if (origin < 0) return FIRST
    const t = (seconds - origin) % INTERVAL
    return t < duration ? 0 : INTERVAL - t
  }

  // Whether the aircraft, where update() last put it, falls inside the view.
  const bounds = new THREE.Sphere(new THREE.Vector3(), 30)
  function seen(frustum: THREE.Frustum) {
    return plane.visible && frustum.intersectsSphere(bounds.set(plane.position, 30))
  }

  function setEnabled(on: boolean) {
    enabled = on
    if (!on) plane.visible = false
  }

  return { update, wait, seen, setEnabled, setTime(next: number) { mode = next } }
}
