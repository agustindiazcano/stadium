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
    group.add(mesh)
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
  const flagGeometry = new THREE.PlaneGeometry(1.6, 1.05, 14, 6).translate(.8, -.525, 0)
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
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFlag = uv;
        // Cloth ripples away from the pole, out of step from flag to flag.
        float seed = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .61;
        transformed.z += sin(uv.x * 5.5 - time * 6.0 + seed) * .17 * uv.x;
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
    group.add(mesh)
  }

  // ---- paper: falls from above a random place, drifting and spinning.
  const papers = lite ? 7000 : 18000
  const paperColors = [new THREE.Color(0xffffff), new THREE.Color(colors[0]), new THREE.Color(colors[1])]
  const paperA = new Float32Array(papers * 4), paperB = new Float32Array(papers * 4)
  for (let i = 0; i < papers; i++) {
    const p = places[Math.floor(rand() * places.length)]
    const top = p.y + 3 + rand() * 18
    paperA.set([p.x + (rand() - .5) * 3, top, p.z + (rand() - .5) * 3, top - p.y - .15], i * 4)
    paperB.set([.7 + rand() * .7, rand() * 3, rand() * 6.283, rand() < .6 ? 0 : 1 + Math.floor(rand() * 2)], i * 4)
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

  const effects = [confetti, flares, smoke, fireworks]
  const size = new THREE.Vector2()
  for (const fx of effects) {
    // Positions come from the shaders: the attribute bounds mean nothing.
    fx.frustumCulled = false
    fx.onBeforeRender = renderer => {
      const target = renderer.getRenderTarget()
      sprites.halfHeight.value = (target ? target.height : renderer.getDrawingBufferSize(size).y) / 2
    }
    group.add(fx)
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
    flags, confetti, flares, smoke, fireworks,
    levels: {confetti: PAPER, smoke: SMOKE, flare: FLARE.clone().multiplyScalar(FLICKER), fireworks: burstColors},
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
      shells(now)
      cull(camera, height)
      jump(now)
      return true
    },
  }
}

export type Celebration = ReturnType<typeof createCelebration>
