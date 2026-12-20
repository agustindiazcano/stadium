import * as THREE from 'three'
import type {Place, Point} from './places'

// A "recibimiento": the welcome the stands give the team as it walks out.
// Fans fill every seat and pack the terraces, flags wave, paper rains from
// the upper tiers, flares burn in the populares and fireworks open above
// the rim. Everything here is decoration: it is kept out of the exported
// model and of the picking proxies, and adds no lights (a new light would
// recompile every shader). Only the flares and the fireworks are bright
// enough to bloom; every lit surface stays matte.

export interface CelebrationOptions {
  colors: readonly number[]
  band: 'diagonal' | 'horizontal'
  /** Standing floor under (x, z) for a terrace place, as walking.ts gives it. */
  floor: (place: Place, x: number, z: number) => Point
  lite: boolean
}

/** What the show is made of; each can be switched on and off. */
export const PARTS = ['crowd', 'flags', 'banners', 'smoke', 'confetti', 'flares', 'fireworks'] as const
export type Part = typeof PARTS[number]
export type Parts = Record<Part, boolean>
/** The "hinchada" preset: everything at once. */
export const HINCHADA: Parts = {crowd: true, flags: true, banners: true, smoke: true, confetti: true, flares: true, fireworks: true}

// Rec. 709 weights, as the bloom high-pass uses.
export const luminance = (c: THREE.Color) => .2126*c.r + .7152*c.g + .0722*c.b

function random(seed: number) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

// Seated fans sit on the chair: body from the seat pan up, head topping at
// 1.26 m, under the eye of the row behind (1.16 m above a floor that is at
// least a riser higher). Terrace fans stand.
const BODY = {width: .44, depth: .3}
const HEAD = .25
const SEATED = {bottom: .42, top: 1.02}
const STANDING = {bottom: .02, top: 1.46}
const JUMP = .11
// Fans per chunk: small enough that the stands behind the camera and the
// far ones are dropped or simplified, large enough to keep draws few.
const CHUNK = 512
// A chunk takes the simple fan once the largest gap between the two
// shapes projects below this many pixels.
const LOD_PIXELS = .5

// Paper and smoke are unlit sprites: their brightness follows the time of
// day so they sit with the matte stands around them.
const SPRITE_LIGHT = [1, .78, .62]
const PAPER = 1.05
const SMOKE = .95
// Coloured smoke is dense and keeps the canister's dye: a shade lighter
// than the paper, well under the bloom threshold.
const DYE = 1.1
// A flare burns at about 16 times a white wall's diffuse level: its core
// blooms at any flicker. Fireworks start at luminance 4.2 and fade: higher,
// tone mapping washed every colour to white.
const FLARE = new THREE.Color(1, .18, .07).multiplyScalar(16)
const FLICKER = .82
const BURST = 4.2

// The viewer's own fan, flags and flares within this radius make way for
// the camera.
const PERSONAL = 4.2

const spriteScale = `uniform float halfHeight;
float pixels(float size, vec4 mv) { return size * projectionMatrix[1][1] * halfHeight / -mv.z; }`

// A fan in its own frame: origin on the floor or seat pan, facing +z.
// Torso and head are both convex, so the largest gap between two levels of
// detail is the largest gap between their support functions.
function fanGeometry(pose: {bottom: number, top: number}, sides: number, detail: 0 | 1) {
  const torso = new THREE.CylinderGeometry(.5, .38, 1, sides, 1, false)
    .scale(BODY.width, pose.top - pose.bottom, BODY.depth)
    .translate(0, (pose.bottom + pose.top) / 2, 0)
    .toNonIndexed()
  // About 40 triangles for the near fan (a seven-sided torso, wider at the
  // shoulders, and a twenty-face head); an octahedron head and a
  // five-sided torso where the difference is under half a pixel.
  const skull = (detail ? new THREE.IcosahedronGeometry(HEAD / 2, 0) : new THREE.OctahedronGeometry(HEAD / 2, 0))
    .scale(.78, 1, .88)
    .translate(0, pose.top + .01 + HEAD / 2, 0)
  const parts = [torso, skull]
  const position: number[] = [], normal: number[] = [], part: number[] = []
  parts.forEach((g, k) => {
    position.push(...g.getAttribute('position').array)
    normal.push(...g.getAttribute('normal').array)
    for (let i = 0; i < g.getAttribute('position').count; i++) part.push(k)
    g.dispose()
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('part', new THREE.Float32BufferAttribute(part, 1))
  return geometry
}

function fanExtent(geometry: THREE.BufferGeometry) {
  const p = geometry.getAttribute('position')
  let reach = 0, bottom = Infinity, top = -Infinity
  for (let i = 0; i < p.count; i++) {
    reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i)))
    bottom = Math.min(bottom, p.getY(i))
    top = Math.max(top, p.getY(i))
  }
  return {reach, bottom, top}
}

function hausdorff(a: THREE.BufferGeometry, b: THREE.BufferGeometry) {
  const support = (g: THREE.BufferGeometry, part: number, u: THREE.Vector3) => {
    const p = g.getAttribute('position'), k = g.getAttribute('part')
    let best = -Infinity
    for (let i = 0; i < p.count; i++) if (k.getX(i) === part) best = Math.max(best, p.getX(i) * u.x + p.getY(i) * u.y + p.getZ(i) * u.z)
    return best
  }
  // Sampled on a dense Fibonacci sphere of directions, with a 5 % margin
  // for the maximum falling between samples (the test checks random
  // directions against the result).
  const N = 4000, u = new THREE.Vector3()
  let gap = 0
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), phi = i * Math.PI * (3 - Math.sqrt(5))
    u.set(Math.cos(phi) * r, y, Math.sin(phi) * r)
    for (const part of [0, 1]) gap = Math.max(gap, Math.abs(support(a, part, u) - support(b, part, u)))
  }
  return gap * 1.05
}

export function createCelebration(places: Place[], options: CelebrationOptions) {
  const {colors, band, floor, lite} = options
  const rand = random(1901)
  const group = new THREE.Group()
  group.name = 'Recibimiento'
  group.visible = false
  const parts: Parts = {...HINCHADA}
  const layers = Object.fromEntries(PARTS.map(part => {
    const layer = new THREE.Group()
    layer.name = 'Recibimiento · ' + part
    group.add(layer)
    return [part, layer]
  })) as Record<Part, THREE.Group>

  // ---- crowd
  const seats = places.filter(p => p.kind === 'seat')
  const terraces = places.filter(p => p.kind === 'standing')
  type Fan = {x: number, y: number, z: number, yaw: number, standing: boolean, phase: number, id: number}
  const fans: Fan[] = []
  // Lite keeps three seats in five: the stands still read as full.
  const seatIndex: number[] = []
  seats.forEach((p, k) => {
    if (lite && rand() >= .6) return
    seatIndex.push(k)
    fans.push({x: p.x, y: p.y, z: p.z, yaw: p.yaw, standing: false, phase: 0, id: p.id})
  })
  const seated = fans.length
  // Terrace spots are samples 6 to 8 m apart. Fill each terrace on a
  // jittered grid, keeping only points where the walkable floor of the
  // nearest spot lies right under them (not clamped to an edge).
  const pitch = lite ? .8 : .62
  const terraceOf: unknown[] = []
  for (const section of new Set(terraces.map(p => p.section))) {
    const spots = terraces.filter(p => p.section === section)
    const xs = spots.map(p => p.x), zs = spots.map(p => p.z)
    for (let x = Math.min(...xs) - 6; x < Math.max(...xs) + 6; x += pitch) {
      for (let z = Math.min(...zs) - 6; z < Math.max(...zs) + 6; z += pitch) {
        const fx = x + (rand() - .5) * pitch * .6, fz = z + (rand() - .5) * pitch * .6
        let near = spots[0], best = Infinity
        for (const p of spots) {
          const d = Math.hypot(p.x - fx, p.z - fz)
          if (d < best) { best = d; near = p }
        }
        if (best > 6.5) continue
        const [gx, gy, gz] = floor(near, fx, fz)
        if (Math.hypot(gx - fx, gz - fz) > .12) continue
        // The whole terrace jumps together, rolling around the stand.
        const phase = Math.atan2(fz, fx) * 4 + rand() * .5
        fans.push({x: gx, y: gy, z: gz, yaw: near.yaw + (rand() - .5) * .6, standing: true, phase, id: -1})
        terraceOf.push(section)
      }
    }
  }
  const standing = fans.length - seated

  const shirts = [colors[0], colors[1], colors[0], colors[1], 0x24272e, 0x1d2a44]
  const skins = [0x3a2a20, 0x5a4232, 0x7d5d45, 0xa07d62, 0x2a211c]
  // One draw per chunk: torso and head share a mesh, the head taking its
  // tone from a per-fan attribute instead of the shirt colour.
  const fanMaterial = new THREE.MeshLambertMaterial()
  fanMaterial.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float part;\nattribute vec3 skin;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n  vColor.rgb = mix(vColor.rgb, skin, part);')
  }
  fanMaterial.customProgramCacheKey = () => 'fan'
  const lods = [SEATED, STANDING].map(pose => [fanGeometry(pose, 7, 1), fanGeometry(pose, 5, 0)] as const)
  const error = Math.max(...lods.map(([detailed, simple]) => hausdorff(detailed, simple)))

  // Compact chunks of neighbouring fans, so the renderer can drop the
  // stands behind the camera and the far chunks can use the simpler fan.
  // Each section (seated or terrace) is halved at the median of its
  // longest side until a piece holds at most CHUNK fans; seated chunks
  // come first.
  const members: number[][] = []
  const split = (list: number[]) => {
    if (list.length <= CHUNK) { members.push(list); return }
    const extent = (axis: 'x' | 'y' | 'z') => {
      let lo = Infinity, hi = -Infinity
      for (const i of list) { lo = Math.min(lo, fans[i][axis]); hi = Math.max(hi, fans[i][axis]) }
      return hi - lo
    }
    const axis = (['x', 'y', 'z'] as const).reduce((a, b) => extent(b) > extent(a) ? b : a)
    const sorted = [...list].sort((a, b) => fans[a][axis] - fans[b][axis] || a - b)
    const half = Math.ceil(sorted.length / 2)
    split(sorted.slice(0, half))
    split(sorted.slice(half))
  }
  const sections = new Map<unknown, number[]>()
  for (let i = 0; i < fans.length; i++) {
    const section = i < seated ? seats[seatIndex[i]].section : terraceOf[i - seated]
    const list = sections.get(section) ?? sections.set(section, []).get(section)!
    list.push(i)
  }
  for (const list of sections.values()) if (list[0] < seated) split(list)
  for (const list of sections.values()) if (list[0] >= seated) split(list)
  const chunkOf = new Int32Array(fans.length), slotOf = new Int32Array(fans.length)
  members.forEach((list, c) => list.forEach((i, slot) => { chunkOf[i] = c; slotOf[i] = slot }))
  const firstStandingChunk = members.findIndex(list => list[0] >= seated) < 0 ? members.length : members.findIndex(list => list[0] >= seated)

  // Colours drawn in fan order, as before the crowd was split.
  const shirtOf: number[] = [], skinOf: number[] = []
  for (let i = 0; i < fans.length; i++) {
    shirtOf.push(shirts[Math.floor(rand() * shirts.length)])
    skinOf.push(skins[Math.floor(rand() * skins.length)])
  }
  const turn = new THREE.Matrix4(), post = new THREE.Matrix4()
  const color = new THREE.Color()
  const center = new THREE.Vector3()
  const chunks = members.map((list, c) => {
    const [detailed] = lods[c < firstStandingChunk ? 0 : 1]
    const skin = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3)
    const geometry = (source: THREE.BufferGeometry) => {
      const g = new THREE.BufferGeometry()
      for (const name of ['position', 'normal', 'part']) g.setAttribute(name, source.getAttribute(name))
      g.setAttribute('skin', skin)
      return g
    }
    const [hi, lo] = lods[c < firstStandingChunk ? 0 : 1].map(geometry)
    const mesh = new THREE.InstancedMesh(hi, fanMaterial, list.length)
    mesh.name = 'Hinchas'
    mesh.receiveShadow = true
    mesh.userData.lods = [hi, lo]
    const box = new THREE.Box3()
    list.forEach((i, slot) => {
      const f = fans[i]
      turn.makeRotationY(f.yaw).setPosition(f.x, f.y, f.z)
      mesh.setMatrixAt(slot, turn)
      mesh.setColorAt(slot, color.setHex(shirtOf[i]))
      color.setHex(skinOf[i]).toArray(skin.array, slot * 3)
      box.expandByPoint(center.set(f.x, f.y, f.z))
    })
    // A box hugs a stand's rows far closer than a sphere: widen the fan
    // origins by the fan's own extent at any heading, and by the jump.
    const extent = fanExtent(detailed)
    box.min.add(center.set(-extent.reach, extent.bottom, -extent.reach))
    box.max.add(center.set(extent.reach, extent.top + JUMP, extent.reach))
    mesh.boundingBox = box
    mesh.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    layers.crowd.add(mesh)
    return mesh
  })
  const baseY = new Float32Array(fans.map(f => f.y))
  const fan = (i: number) => ({mesh: chunks[chunkOf[i]], index: slotOf[i]})

  // ---- flags on poles: every terrace spot (half of them in lite) and one
  // in every 600 seats.
  const holders: Place[] = [
    ...terraces.filter(() => !lite || rand() < .5),
    ...seats.filter(() => rand() < (lite ? 1/1200 : 1/600)),
  ]
  const POLE = 3.3
  const flagGeometry = new THREE.PlaneGeometry(1.6, 1.05, 20, 6).translate(.8, -.525, 0)
  const flagMaterial = new THREE.MeshLambertMaterial({side: THREE.DoubleSide})
  const flagUniforms = {
    time: {value: 0},
    flagA: {value: new THREE.Color(colors[0])},
    flagB: {value: new THREE.Color(colors[1])},
  }
  flagMaterial.userData.uniforms = flagUniforms
  flagMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, flagUniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float time;\nvarying vec2 vFlag;')
      // Cloth ripples away from the pole, out of step from flag to flag.
      // The ripple's own slope gives the normal: the cloth (x, y(x), z(x))
      // faces (-dz/dx, 0, 1), so folds catch and lose the light as they
      // travel instead of reading as a rigid sheet. Normals come first in
      // the Lambert vertex shader, so the phase is computed there.
      .replace('#include <beginnormal_vertex>', `
        float seed = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .61;
        float phase = uv.x * 5.5 - time * 6.0 + seed;
        float slope = (cos(phase) * 5.5 * uv.x + sin(phase)) * .17 / 1.6;
        vec3 objectNormal = normalize(vec3(-slope, 0., 1.));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFlag = uv;
        transformed.z += sin(phase) * .17 * uv.x;
        transformed.y -= .08 * uv.x * uv.x * (1.0 + sin(time * 2.3 + seed));`)
    const stripe = band === 'diagonal' ? 'abs(vFlag.x + vFlag.y - 1.0) < .2' : 'abs(vFlag.y - .5) < .17'
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 flagA;\nuniform vec3 flagB;\nvarying vec2 vFlag;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec4 diffuseColor = vec4( ${stripe} ? flagB : flagA, opacity );`)
  }
  flagMaterial.customProgramCacheKey = () => 'flag-' + band
  const flags = new THREE.InstancedMesh(flagGeometry, flagMaterial, holders.length)
  const poles = new THREE.InstancedMesh(new THREE.BoxGeometry(.035, POLE - .9, .035).translate(0, (POLE + .9) / 2, 0),
    new THREE.MeshLambertMaterial({color: 0x34363a}), holders.length)
  flags.name = 'Banderas'
  poles.name = 'Banderas · mástiles'
  holders.forEach((p, i) => {
    turn.makeRotationY(rand() * Math.PI * 2).setPosition(p.x, p.y + POLE, p.z)
    flags.setMatrixAt(i, turn)
    poles.setMatrixAt(i, post.makeTranslation(p.x, p.y, p.z))
  })
  for (const mesh of [flags, poles]) {
    mesh.computeBoundingSphere()
    layers.flags.add(mesh)
  }
  // The cloth moves in the vertex shader: the AO buffers would see it flat.
  flags.userData.noAO = true

  // ---- paper: falls from above a random place, drifting and spinning.
  // Seven sheets in ten are in the club colours, the rest white.
  const papers = lite ? 7000 : 18000
  const paperColors = [new THREE.Color(0xffffff), new THREE.Color(colors[0]), new THREE.Color(colors[1])]
  const paperA = new Float32Array(papers * 4), paperB = new Float32Array(papers * 4)
  for (let i = 0; i < papers; i++) {
    const p = places[Math.floor(rand() * places.length)]
    const top = p.y + 3 + rand() * 18
    paperA.set([p.x + (rand() - .5) * 3, top, p.z + (rand() - .5) * 3, top - p.y - .15], i * 4)
    paperB.set([.7 + rand() * .7, rand() * 3, rand() * 6.283, rand() < .3 ? 0 : 1 + Math.floor(rand() * 2)], i * 4)
  }
  const paperGeometry = new THREE.BufferGeometry()
  paperGeometry.setAttribute('a', new THREE.BufferAttribute(paperA, 4))
  paperGeometry.setAttribute('b', new THREE.BufferAttribute(paperB, 4))
  // Only the vertex count matters: the shader places every point.
  paperGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(papers * 3), 3))
  const sprites = {time: {value: 0}, halfHeight: {value: 500}, light: {value: SPRITE_LIGHT[0]}}
  const confetti = new THREE.Points(paperGeometry, new THREE.ShaderMaterial({
    uniforms: {...sprites, palette: {value: paperColors}, level: {value: PAPER}},
    transparent: true, depthWrite: false,
    vertexShader: `${spriteScale}
      uniform float time;
      attribute vec4 a;
      attribute vec4 b;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vTurn;
      varying float vFlip;
      uniform vec3 palette[3];
      uniform float light;
      uniform float level;
      void main() {
        float t = max(0., time - b.y);
        float fall = mod(t * b.x, a.w);
        vec3 p = vec3(a.x + sin(t * 1.7 + b.z) * .6, a.y - fall, a.z + cos(t * 1.3 + b.z) * .6);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float size = pixels(.14, mv);
        gl_PointSize = clamp(size, 1., 28.);
        // A sheet far away covers less than a pixel: fade it instead.
        vAlpha = step(b.y, time) * clamp(size, .25, 1.);
        // A tumbling sheet: its width and brightness follow the flip.
        float flip = sin(time * 6. + b.z * 3.);
        vTurn = time * 2. + b.z;
        vFlip = max(abs(flip), .15);
        int k = int(b.w);
        vColor = (k == 0 ? palette[0] : k == 1 ? palette[1] : palette[2]) * (.45 + .55 * abs(flip)) * light * level;
      }`,
    fragmentShader: `varying vec3 vColor; varying float vAlpha; varying float vTurn; varying float vFlip;
      void main() {
        vec2 q = gl_PointCoord - .5;
        q = mat2(cos(vTurn), -sin(vTurn), sin(vTurn), cos(vTurn)) * q;
        if (abs(q.x) > .34 || abs(q.y) > .24 * vFlip) discard;
        gl_FragColor = vec4(vColor, vAlpha);
      }`,
  }))
  confetti.name = 'Papelitos'


  // ---- big flags ("banderas grandes"): one per terrace stand, passed down
  // over the heads of the standing fans from the top of the stand. The
  // cloth is a ruled surface between the top and bottom of each column, so
  // the shader can roll up whatever has not been lowered yet into a
  // cylinder at the leading edge.
  // Held 2.5 m over the floor, on raised hands; never more than 3.6 m.
  const LIFT = 2.5, REACH = 1.1, WAVE = [.2, .12], ROLL = .28
  const swing = WAVE[0] + WAVE[1] + ROLL * 2
  const timing = {drop: 7, hold: 26, period: 46}
  const bannerUniforms = {
    time: {value: 0},
    reveal: {value: 0},
    flagA: {value: new THREE.Color(colors[0])},
    flagB: {value: new THREE.Color(colors[1])},
  }
  const bannerMaterial = new THREE.MeshLambertMaterial({side: THREE.DoubleSide})
  bannerMaterial.userData.uniforms = bannerUniforms
  bannerMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, bannerUniforms)
    // Heads under the cloth lift it in travelling bumps: a surface
    // y = f(x, z) + h(x, z, t) over the stand's own slope f has the normal
    // (-(fx + hx), 1, -(fz + hz)), with f's gradient taken from the flat
    // cloth's normal. The rolled part wraps a cylinder of radius ROLL whose
    // axis runs along the leading edge.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float time;
        uniform float reveal;
        attribute vec3 top;
        attribute vec3 mid;
        attribute vec3 bottom;
        attribute float knee;
        // Distance along the column from the top, and the point there.
        float arc(float v, float l1, float l2) { return v < knee ? v / knee * l1 : l1 + (v - knee) / (1. - knee) * l2; }
        vec3 at(float v) { return v < knee ? mix(top, mid, v / knee) : mix(mid, bottom, (v - knee) / (1. - knee)); }
        varying vec2 vBanner;
        const vec2 K1 = vec2(.55, .31), K2 = vec2(-.23, .71);`)
      .replace('#include <beginnormal_vertex>', `
        float s = min(uv.y, reveal);
        vec3 lead = at(s);
        float l1 = length(mid - top), l2 = length(bottom - mid);
        vec3 down = normalize(s < knee ? mid - top : bottom - mid);
        vec3 base = normal;
        float p1 = dot(K1, lead.xz) - time * 2.1, p2 = dot(K2, lead.xz) - time * 1.3;
        // Waves fade into the roll so the two meet.
        float calm = smoothstep(0., .04, reveal - uv.y + .04) * smoothstep(0., .5, reveal);
        float h = (${WAVE[0].toFixed(2)} * sin(p1) + ${WAVE[1].toFixed(2)} * sin(p2)) * calm;
        vec2 dh = (${WAVE[0].toFixed(2)} * cos(p1) * K1 + ${WAVE[1].toFixed(2)} * cos(p2) * K2) * calm;
        vec3 objectNormal = normalize(vec3(base.x / base.y - dh.x, 1., base.z / base.y - dh.y));
        float wrap = (arc(uv.y, l1, l2) - arc(s, l1, l2)) / ${ROLL.toFixed(2)};
        if (wrap > 0.) objectNormal = normalize(-base * cos(wrap) + down * sin(wrap));`)
      .replace('#include <begin_vertex>', `
        vBanner = uv;
        vec3 transformed = lead + vec3(0., h, 0.);
        if (wrap > 0.) transformed = lead + ${ROLL.toFixed(2)} * (base * (1. - cos(wrap)) + down * sin(wrap));`)
    const stripe = band === 'diagonal' ? 'abs(vBanner.x * 3. + vBanner.y - 2.) < .35' : 'abs(vBanner.y - .5) < .17'
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 flagA;\nuniform vec3 flagB;\nvarying vec2 vBanner;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec4 diffuseColor = vec4( ${stripe} ? flagB : flagA, opacity );`)
  }
  bannerMaterial.customProgramCacheKey = () => 'banner-' + band
  const banners: THREE.Mesh[] = []
  const bannerSection: unknown[] = []
  const bySection = new Map<unknown, number[]>()
  for (let i = seated; i < fans.length; i++) {
    const list = bySection.get(terraceOf[i - seated]) ?? bySection.set(terraceOf[i - seated], []).get(terraceOf[i - seated])!
    list.push(i)
  }
  for (const [section, list] of bySection) {
    if (list.length < 40) continue
    // Azimuth around the stand's own mean direction: the ends of the
    // bowl straddle ±π.
    let mx = 0, mz = 0
    for (const i of list) { mx += fans[i].x; mz += fans[i].z }
    const heading = Math.atan2(mz, mx)
    const angle = (i: number) => {
      const a = Math.atan2(fans[i].z, fans[i].x) - heading
      return Math.atan2(Math.sin(a), Math.cos(a))
    }
    const lo = Math.min(...list.map(angle)), hi = Math.max(...list.map(angle))
    const radius = list.reduce((sum, i) => sum + Math.hypot(fans[i].x, fans[i].z), 0) / list.length
    const COLUMNS = Math.max(8, Math.min(48, Math.round((hi - lo) * radius / 2))), ROWS = lite ? 10 : 16
    // Each slice of azimuth spans from its innermost fan to its outermost,
    // a step in so the hem rests on shoulders. The line between them is
    // lifted until it clears every fan in the slice: the stand's profile
    // is not straight (landings, a wall between levels), and the fans'
    // own floor is the only floor known to be under the cloth.
    const slices: number[][] = Array.from({length: COLUMNS + 1}, () => [])
    for (const i of list) slices[Math.round((angle(i) - lo) / (hi - lo) * COLUMNS)].push(i)
    const reach = (i: number) => Math.hypot(fans[i].x, fans[i].z)
    const spots = terraces.filter(p => p.section === section)
    const ground = (x: number, z: number) => {
      let near = spots[0], best = Infinity
      for (const p of spots) {
        const d = Math.hypot(p.x - x, p.z - z)
        if (d < best) { best = d; near = p }
      }
      const [gx, gy, gz] = floor(near, x, z)
      // Off the walkable floor (a wall, an aisle) nothing stands under it.
      return Math.hypot(gx - x, gz - z) > .3 ? null : gy
    }
    const at = (c: number) => heading + lo + (hi - lo) * c / COLUMNS
    const line = slices.map((all, c) => {
      // Where a slice crosses a stairwell or a wall, the cloth covers only
      // the run of fans above the last gap.
      const sorted = [...all].sort((a, b) => reach(a) - reach(b))
      let from = 0
      for (let k = 1; k < sorted.length; k++) if (reach(sorted[k]) - reach(sorted[k - 1]) > 2.5) from = k
      if (from >= sorted.length) return null
      const r0 = reach(sorted[sorted.length - 1]) - .4
      let r1 = Math.min(reach(sorted[from]) + .4, r0 - .1)
      // The floor under the column's own line, every half metre.
      const cos = Math.cos(at(c)), sin = Math.sin(at(c))
      const profile: [number, number][] = []
      for (let r = r1; r <= r0 + 1e-6; r += Math.min(.5, (r0 - r1) / 2)) {
        const y = ground(cos * r, sin * r)
        if (y !== null) profile.push([r, y])
      }
      // A wall between two levels of the stand (a rise of more than a
      // metre between samples) ends the cloth: it covers the upper level.
      let wall = 0
      for (let k = 1; k < profile.length; k++) if (profile[k][1] - profile[k - 1][1] > 1) wall = k
      profile.splice(0, wall)
      if (profile.length < 2 || profile[profile.length - 1][0] - profile[0][0] < 2) return null
      r1 = profile[0][0]
      const y0 = profile[profile.length - 1][1], y1 = profile[0][1]
      // The stand steepens toward the back, so its profile sags under the
      // chord: the cloth bends once, at the deepest sag, and each half is
      // lifted until it clears the floor under it.
      const segment = (ra: number, ya: number, rb: number, yb: number, r: number) => ya + (yb - ya) * (ra - r) / (ra - rb)
      let sag = profile[0]
      for (const p of profile) if (segment(r0, y0, r1, y1, p[0]) - p[1] > segment(r0, y0, r1, y1, sag[0]) - sag[1]) sag = p
      const k = Math.min(Math.max(Math.round((r0 - sag[0]) / (r0 - r1) * ROWS), 1), ROWS - 1) / ROWS
      const rk = r0 + (r1 - r0) * k
      const yk = Math.min(segment(r0, y0, r1, y1, rk), sag[1] + segment(r0, y0, r1, y1, rk) - segment(r0, y0, r1, y1, sag[0]))
      let upper = 0, lower = 0
      for (const [r, y] of profile) {
        if (r >= rk) upper = Math.max(upper, y - segment(r0, y0, rk, yk, r))
        if (r <= rk) lower = Math.max(lower, y - segment(rk, yk, r1, y1, r))
      }
      return [r0, y0 + upper, rk, yk + Math.max(upper, lower), r1, y1 + lower, k]
    })
    for (let c = 0; c <= COLUMNS; c++) {
      if (line[c]) continue
      // An empty slice (a gangway or an exit) borrows its neighbours'.
      let a = c, b = c
      while (a > 0 && !line[a]) a--
      while (b < COLUMNS && !line[b]) b++
      const from = line[a] ?? line[b]!, to = line[b] ?? line[a]!
      line[c] = from.map((v, k) => (v + to[k]) / 2)
    }
    // A column that crosses a stairwell or a drop at the end of the stand
    // would hang far above the floor there: the cloth spans the longest
    // run of columns that stay within reach of raised hands.
    // Point of column c at v, from the top (0) to the bottom (1).
    const along = (c: number, v: number) => {
      const [r0, y0, rk, yk, r1, y1, k] = line[c]!
      const r = v < k ? r0 + (rk - r0) * v / k : rk + (r1 - rk) * (v - k) / (1 - k)
      const y = v < k ? y0 + (yk - y0) * v / k : yk + (y1 - yk) * (v - k) / (1 - k)
      return [Math.cos(at(c)) * r, y + LIFT, Math.sin(at(c)) * r]
    }
    const held = line.map((_, c) => {
      for (let j = 0; j <= ROWS * 2; j++) {
        const [x, y, z] = along(c, j / ROWS / 2), under = ground(x, z)
        if (under !== null && y - LIFT - under > REACH) return false
      }
      return true
    })
    let first = 0, last = -1
    for (let c = 0, run = 0; c <= COLUMNS; c++) {
      run = held[c] ? run + 1 : 0
      if (run > last - first + 1) { first = c - run + 1; last = c }
    }
    if (last - first < 4) continue
    const tops: number[] = [], mids: number[] = [], bottoms: number[] = [], knees: number[] = [], position: number[] = [], uv: number[] = []
    for (let c = first; c <= last; c++) {
      const k = line[c]![6]
      for (let j = 0; j <= ROWS; j++) {
        tops.push(...along(c, 0))
        mids.push(...along(c, k))
        bottoms.push(...along(c, 1))
        knees.push(k)
        position.push(...along(c, j / ROWS))
        uv.push((c - first) / (last - first), j / ROWS)
      }
    }
    const index: number[] = []
    for (let c = 0; c < last - first; c++) {
      for (let j = 0; j < ROWS; j++) {
        const a = c * (ROWS + 1) + j, b = a + ROWS + 1
        // Front faces up: a DoubleSide material flips the normal of a
        // back face, which would light the cloth from below.
        index.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('top', new THREE.Float32BufferAttribute(tops, 3))
    geometry.setAttribute('mid', new THREE.Float32BufferAttribute(mids, 3))
    geometry.setAttribute('bottom', new THREE.Float32BufferAttribute(bottoms, 3))
    geometry.setAttribute('knee', new THREE.Float32BufferAttribute(knees, 1))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    // The shader moves the cloth up to `swing` off the flat sheet.
    geometry.computeBoundingBox()
    geometry.boundingSphere = geometry.boundingBox!.getBoundingSphere(new THREE.Sphere())
    geometry.boundingSphere.radius += swing
    const banner = new THREE.Mesh(geometry, bannerMaterial)
    banner.name = 'Bandera grande'
    banner.receiveShadow = true
    banner.userData.swing = swing
    banner.userData.noAO = true
    layers.banners.add(banner)
    banners.push(banner)
    bannerSection.push(section)
  }
  function lower(t: number) {
    const k = ((t % timing.period) + timing.period) % timing.period
    const {drop, hold} = timing
    return k < drop ? k / drop : k < drop + hold ? 1 : k < 2 * drop + hold ? 1 - (k - drop - hold) / drop : 0
  }

  // ---- flares, held up in the terraces, each with its plume of smoke.
  const burning = terraces.filter(() => rand() < (lite ? .35 : .6))
  if (burning.length < Math.ceil(terraces.length / 3)) burning.push(...terraces.slice(0, Math.ceil(terraces.length / 3) - burning.length))
  const flareAt = new Float32Array(burning.length * 3)
  burning.forEach((p, i) => flareAt.set([p.x + (rand() - .5) * 2, p.y + 2.1, p.z + (rand() - .5) * 2], i * 3))
  const flareGeometry = new THREE.BufferGeometry()
  flareGeometry.setAttribute('position', new THREE.BufferAttribute(flareAt, 3))
  const flareSeed = new Float32Array(burning.length).map(() => rand() * 100)
  flareGeometry.setAttribute('seed', new THREE.BufferAttribute(flareSeed, 1))
  const flares = new THREE.Points(flareGeometry, new THREE.ShaderMaterial({
    uniforms: {...sprites, core: {value: FLARE}},
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `${spriteScale}
      uniform float time;
      attribute float seed;
      varying float vFlicker;
      void main() {
        vec3 p = position + vec3(sin(time * 2.1 + seed), 0., cos(time * 1.7 + seed)) * .12;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(pixels(.45, mv), 4., 48.);
        vFlicker = ${FLICKER.toFixed(2)} + ${(1 - FLICKER).toFixed(2)} * (.5 + .5 * sin(time * 23. + seed * 7.)) * (.6 + .4 * sin(time * 9. + seed));
      }`,
    fragmentShader: `uniform vec3 core; varying float vFlicker;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        if (r > 1.) discard;
        float hot = smoothstep(1., .25, r);
        gl_FragColor = vec4(core * vFlicker * hot, hot);
      }`,
  }))
  flares.name = 'Bengalas'

  const PUFFS = lite ? 8 : 14
  const smokeAt = new Float32Array(burning.length * PUFFS * 3)
  const smokeSeed = new Float32Array(burning.length * PUFFS)
  for (let i = 0; i < burning.length * PUFFS; i++) {
    smokeAt.set(flareAt.subarray(Math.floor(i / PUFFS) * 3, Math.floor(i / PUFFS) * 3 + 3), i * 3)
    smokeSeed[i] = (i % PUFFS) / PUFFS + rand() * .05
  }
  const smokeGeometry = new THREE.BufferGeometry()
  smokeGeometry.setAttribute('position', new THREE.BufferAttribute(smokeAt, 3))
  smokeGeometry.setAttribute('seed', new THREE.BufferAttribute(smokeSeed, 1))
  const smoke = new THREE.Points(smokeGeometry, new THREE.ShaderMaterial({
    uniforms: {...sprites, level: {value: SMOKE}},
    transparent: true, depthWrite: false,
    vertexShader: `${spriteScale}
      uniform float time;
      uniform float light;
      uniform float level;
      attribute float seed;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float age = fract(time / 7. + seed);
        // The plume rises and drifts with the wind, widening as it goes.
        vec3 p = position + vec3(.9, 1.2, .4) * age * 7. + vec3(sin(seed * 40.), 0., cos(seed * 40.)) * age * 1.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(pixels(.8 + age * 6., mv), 256.);
        // Lit red by the flare near its base, grey once clear of it.
        vColor = mix(vec3(1., .32, .24) * .9, vec3(.6, .6, .63) * light, smoothstep(0., .4, age)) * level;
        vAlpha = .34 * (1. - age) * smoothstep(0., .06, age);
      }`,
    fragmentShader: `varying vec3 vColor; varying float vAlpha;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        gl_FragColor = vec4(vColor, vAlpha * smoothstep(1., .2, r));
      }`,
  }))
  smoke.name = 'Humo de bengalas'


  // ---- coloured smoke: canisters set off in the terraces, each in one of
  // the club colours, a dense plume that rolls up and drifts with the wind.
  const canisters = terraces.filter(() => rand() < (lite ? .25 : .45))
  if (canisters.length < 2) canisters.push(...terraces.slice(0, 2))
  const DYE_PUFFS = lite ? 10 : 18
  const dyeAt = new Float32Array(canisters.length * DYE_PUFFS * 3)
  const dyeSeed = new Float32Array(canisters.length * DYE_PUFFS)
  const dyeTint = new Float32Array(canisters.length * DYE_PUFFS * 3)
  canisters.forEach((p, c) => {
    const at = [p.x + (rand() - .5) * 3, p.y + 1.2, p.z + (rand() - .5) * 3]
    color.setHex(colors[c % colors.length])
    const offset = rand()
    for (let k = 0; k < DYE_PUFFS; k++) {
      const i = c * DYE_PUFFS + k
      dyeAt.set(at, i * 3)
      dyeSeed[i] = offset + k / DYE_PUFFS
      color.toArray(dyeTint, i * 3)
    }
  })
  const dyeGeometry = new THREE.BufferGeometry()
  dyeGeometry.setAttribute('position', new THREE.BufferAttribute(dyeAt, 3))
  dyeGeometry.setAttribute('seed', new THREE.BufferAttribute(dyeSeed, 1))
  dyeGeometry.setAttribute('tint', new THREE.BufferAttribute(dyeTint, 3))
  const colouredSmoke = new THREE.Points(dyeGeometry, new THREE.ShaderMaterial({
    uniforms: {...sprites, level: {value: DYE}},
    transparent: true, depthWrite: false,
    vertexShader: `${spriteScale}
      uniform float time;
      uniform float light;
      uniform float level;
      attribute float seed;
      attribute vec3 tint;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float age = fract(time / 9. + seed);
        // Heavier than the flare's plume: it spreads over the heads first,
        // then rises and leans downwind.
        float turn = fract(seed * 7.31) * 6.283;
        vec3 p = position + vec3(cos(turn), 0., sin(turn)) * sqrt(age) * 4.
          + vec3(.8, 0., .35) * age * 9. + vec3(0., 1., 0.) * age * age * 10.;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(pixels(1.6 + age * 7., mv), 320.);
        vColor = tint * light * level;
        vAlpha = .55 * (1. - age) * smoothstep(0., .05, age);
      }`,
    fragmentShader: `varying vec3 vColor; varying float vAlpha;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        gl_FragColor = vec4(vColor, vAlpha * smoothstep(1., .15, r));
      }`,
  }))
  colouredSmoke.name = 'Humo de colores'

  // ---- fireworks: shells burst in turn above the rim.
  const rim = Math.max(...places.map(p => p.y))
  const SHELLS = lite ? 4 : 6, SPARKS = lite ? 100 : 180, PERIOD = 4.6
  const burstColors = [colors[0], colors[1], 0xffd98a].map(hex => {
    // Lift dark club colours (Boca's blue) toward white so the burst can
    // reach the bloom threshold without extreme channel values.
    const c = new THREE.Color(hex).lerp(new THREE.Color(1, 1, 1), .15)
    return c.multiplyScalar(BURST / luminance(c))
  })
  const sparkDir = new Float32Array(SHELLS * SPARKS * 3)
  const sparkShell = new Float32Array(SHELLS * SPARKS)
  const dir = new THREE.Vector3()
  for (let i = 0; i < SHELLS * SPARKS; i++) {
    dir.randomDirection().multiplyScalar(.75 + rand() * .25)
    sparkDir.set([dir.x, dir.y, dir.z], i * 3)
    sparkShell[i] = Math.floor(i / SPARKS)
  }
  const sparkGeometry = new THREE.BufferGeometry()
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkDir, 3))
  sparkGeometry.setAttribute('shell', new THREE.BufferAttribute(sparkShell, 1))
  const centers = Array.from({length: SHELLS}, () => new THREE.Vector3(0, rim + 40, 0))
  const shellColors = Array.from({length: SHELLS}, (_, i) => burstColors[i % burstColors.length].clone())
  const starts = Array.from({length: SHELLS}, () => -100)
  const fireworks = new THREE.Points(sparkGeometry, new THREE.ShaderMaterial({
    uniforms: {...sprites, centers: {value: centers}, tints: {value: shellColors}, starts: {value: starts}},
    defines: {SHELLS},
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `${spriteScale}
      uniform float time;
      uniform vec3 centers[SHELLS];
      uniform vec3 tints[SHELLS];
      uniform float starts[SHELLS];
      attribute float shell;
      varying vec3 vColor;
      void main() {
        int s = int(shell);
        float t = time - starts[s];
        vec3 p = centers[s] + position * 24. * (1. - exp(-t * 1.6)) / 1.6 - vec3(0., 2.4 * t * t, 0.);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(pixels(.6, mv), 2., 24.);
        float fade = t < 0. || t > 2.8 ? 0. : pow(1. - t / 2.8, 1.4);
        // Late sparks crackle.
        fade *= t > 1.6 ? step(.4, fract(sin(dot(position.xy, vec2(12.9, 78.2)) + time * 9.) * 437.5)) : 1.;
        vColor = tints[s] * fade;
      }`,
    fragmentShader: `varying vec3 vColor;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        if (r > 1. || dot(vColor, vColor) == 0.) discard;
        gl_FragColor = vec4(vColor * smoothstep(1., .3, r), 1.);
      }`,
  }))
  fireworks.name = 'Fuegos artificiales'

  const effects = [[confetti, 'confetti'], [flares, 'flares'], [smoke, 'flares'], [colouredSmoke, 'smoke'], [fireworks, 'fireworks']] as const
  const size = new THREE.Vector2()
  for (const [fx, part] of effects) {
    // Positions come from the shaders: the attribute bounds mean nothing.
    fx.frustumCulled = false
    fx.onBeforeRender = renderer => {
      const target = renderer.getRenderTarget()
      sprites.halfHeight.value = (target ? target.height : renderer.getDrawingBufferSize(size).y) / 2
    }
    layers[part].add(fx)
  }

  // ---- state
  let active = false, start = 0
  const cycles = new Array(SHELLS).fill(-1)
  const place = random(77)
  function shells(now: number) {
    for (let i = 0; i < SHELLS; i++) {
      const t = now - start - i * PERIOD / SHELLS
      const cycle = Math.floor(t / PERIOD)
      if (t < 0 || cycle === cycles[i]) continue
      cycles[i] = cycle
      // Over the far stands and just beyond, low enough to fill the sky
      // seen from a seat.
      const a = place() * Math.PI * 2, r = 60 + place() * 80
      centers[i].set(Math.cos(a) * r, rim + 22 + place() * 30, Math.sin(a) * r * .8)
      shellColors[i].copy(burstColors[Math.floor(place() * burstColors.length)])
      starts[i] = i * PERIOD / SHELLS + cycle * PERIOD
    }
  }

  // Only chunks in view jump: the others would upload matrices for
  // nothing, and catch up on the frame they come into view.
  function jump(now: number) {
    if (!parts.crowd) return
    for (let c = firstStandingChunk; c < chunks.length; c++) {
      const mesh = chunks[c]
      if (!mesh.visible) continue
      const m = mesh.instanceMatrix.array
      members[c].forEach((i, slot) => {
        m[slot * 16 + 13] = baseY[i] + JUMP * Math.abs(Math.sin(now * Math.PI * 2 + fans[i].phase))
      })
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  const frustum = new THREE.Frustum(), viewProjection = new THREE.Matrix4()
  const corner = new THREE.Vector3()
  // Upper bound, in pixels, of how far any point of the chunk moves on
  // screen when it is displaced by `error` metres. A displacement e at
  // view depth Z and direction (x', y') = (X/Z, Y/Z) projects to at most
  // e·f·sqrt(1 + x'² + y'²)/Z; over a box in front of the camera, Z is
  // smallest and |x'|, |y'| largest at its corners.
  function blur(box: THREE.Box3, camera: THREE.Camera, focal: number, tanX: number, tanY: number) {
    let depth = Infinity, ax = 0, ay = 0
    for (let k = 0; k < 8; k++) {
      corner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z)
        .applyMatrix4(camera.matrixWorldInverse)
      const z = -corner.z
      if (z <= 1e-3) return Infinity
      depth = Math.min(depth, z)
      ax = Math.max(ax, Math.abs(corner.x / z))
      ay = Math.max(ay, Math.abs(corner.y / z))
    }
    // Only the part inside the frustum is seen.
    return error * focal * Math.sqrt(1 + Math.min(ax, tanX) ** 2 + Math.min(ay, tanY) ** 2) / depth
  }
  function cull(camera?: THREE.Camera, height = 0) {
    if (!camera) {
      for (const mesh of chunks) {
        mesh.visible = true
        mesh.geometry = mesh.userData.lods[0]
      }
      return
    }
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    // Pixels per unit of x' or y', and the frustum's half-extent in them.
    const p = camera.projectionMatrix.elements
    const focal = p[5] * height / 2, tanX = 1 / p[0], tanY = 1 / p[5]
    for (const mesh of chunks) {
      const box = mesh.boundingBox!
      mesh.visible = frustum.intersectsBox(box)
      if (!mesh.visible) continue
      mesh.geometry = mesh.userData.lods[blur(box, camera, focal, tanX, tanY) <= LOD_PIXELS ? 1 : 0]
    }
  }

  let vacated: number | null = null
  const hidden: [THREE.InstancedMesh, number, THREE.Matrix4][] = []
  const moved: (() => void)[] = []
  function vacate(id: number | null) {
    if (id === vacated) return
    for (const restore of moved.splice(0)) restore()
    for (const [mesh, i, m] of hidden.splice(0)) {
      mesh.setMatrixAt(i, m)
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.needsUpdate = true
    }
    vacated = id
    const me = id === null ? undefined : places[id]
    if (!me) return
    const hide = (mesh: THREE.InstancedMesh, i: number) => {
      const m = new THREE.Matrix4()
      mesh.getMatrixAt(i, m)
      hidden.push([mesh, i, m])
      mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0))
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.needsUpdate = true
    }
    // Seated, the eye clears the heads in front. Standing in a terrace it
    // does not: open a narrow wedge toward the pitch, the way one looks
    // between the heads ahead, and a step around the viewer.
    const terrace = me.kind === 'standing'
    const reach = Math.hypot(me.x, me.z) || 1
    const fx = -me.x / reach, fz = -me.z / reach
    const inWay = (x: number, z: number, personal: number) => {
      const dx = x - me.x, dz = z - me.z
      if (Math.hypot(dx, dz) < personal) return true
      if (!terrace) return false
      const along = dx * fx + dz * fz, lateral = Math.abs(dx * fz - dz * fx)
      return along > 0 && along < 30 && lateral < .9 + along * .22
    }
    const mine = fans.findIndex(f => f.id === id)
    if (mine >= 0) hide(chunks[chunkOf[mine]], slotOf[mine])
    if (terrace) {
      for (let i = seated; i < fans.length; i++) {
        if (inWay(fans[i].x, fans[i].z, 1.8)) hide(chunks[chunkOf[i]], slotOf[i])
      }
    }
    holders.forEach((p, i) => {
      // Overhead flags hang low over a terrace viewer: keep them further off.
      if (inWay(p.x, p.z, terrace ? 7 : PERSONAL)) { hide(flags, i); hide(poles, i) }
    })
    // Under a big flag the camera would see only cloth.
    if (terrace) {
      banners.forEach((banner, i) => {
        if (bannerSection[i] !== me.section) return
        banner.visible = false
        moved.push(() => { banner.visible = true })
      })
    }
    // Nor a canister at one's feet.
    for (let c = 0; c < canisters.length; c++) {
      if (!inWay(dyeAt[c * DYE_PUFFS * 3], dyeAt[c * DYE_PUFFS * 3 + 2], PERSONAL + 2)) continue
      const at = dyeGeometry.getAttribute('position') as THREE.BufferAttribute
      for (let k = c * DYE_PUFFS; k < (c + 1) * DYE_PUFFS; k++) {
        const y = at.getY(k)
        moved.push(() => { at.setY(k, y); at.needsUpdate = true })
        at.setY(k, y - 1e4)
      }
      at.needsUpdate = true
    }
    // A flare and its smoke right at the camera would fill the frame.
    for (let i = 0; i < burning.length; i++) {
      if (!inWay(flareAt[i * 3], flareAt[i * 3 + 2], PERSONAL)) continue
      for (const [geometry, n] of [[flareGeometry, 1], [smokeGeometry, PUFFS]] as const) {
        const at = geometry.getAttribute('position') as THREE.BufferAttribute
        for (let k = i * n; k < (i + 1) * n; k++) {
          const y = at.getY(k)
          moved.push(() => { at.setY(k, y); at.needsUpdate = true })
          at.setY(k, y - 1e4)
        }
        at.needsUpdate = true
      }
    }
  }

  return {
    group,
    crowd: {chunks, seated, standing, count: fans.length, fan, lods, error, chunkSize: CHUNK, firstStandingChunk},
    flags, banners, confetti, flares, smoke, colouredSmoke, fireworks,
    timing,
    levels: {confetti: PAPER, smoke: SMOKE, colouredSmoke: DYE, flare: FLARE.clone().multiplyScalar(FLICKER), fireworks: burstColors},
    /** Each part's top object, visible while the part is on. */
    objects: Object.fromEntries(PARTS.map(part => [part, [layers[part] as THREE.Object3D]])) as Record<Part, THREE.Object3D[]>,
    get parts(): Readonly<Parts> { return parts },
    setParts(next: Partial<Parts>) {
      Object.assign(parts, next)
      for (const part of PARTS) layers[part].visible = parts[part]
    },
    get active() { return active },
    set(on: boolean, now: number) {
      active = on
      group.visible = on
      start = now
      cycles.fill(-1)
      starts.fill(-100)
      if (on) shells(now)
    },
    vacate,
    setTime(light: number) { sprites.light.value = SPRITE_LIGHT[light] ?? 1 },
    /**
     * Advances the animation; true while it needs continuous frames. With
     * the camera and the drawing-buffer height, drops the crowd chunks out
     * of view and simplifies the far ones.
     */
    tick(now: number, camera?: THREE.Camera, height?: number) {
      if (!active) return false
      const t = now - start
      sprites.time.value = t
      flagUniforms.time.value = t
      bannerUniforms.time.value = t
      bannerUniforms.reveal.value = lower(t)
      shells(now)
      cull(camera, height)
      jump(now)
      return true
    },
  }
}

export type Celebration = ReturnType<typeof createCelebration>
