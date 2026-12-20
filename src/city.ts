import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { random } from './construction'
import { neighbourhood } from '@ground/neighbourhood'

// The area around the selected stadium from OpenStreetMap (scripts/osm-build.mjs): streets, blocks, parks,
// the river shore, building footprints and street trees, in the model frame.
// Data © OpenStreetMap contributors, ODbL.

type P = [number, number]
export type Barrio = {
  name?: string
  roads: { w: number, c: string, b: number, pts: P[] }[]
  rails: P[][]
  areas: { k: string, pts: P[] }[]
  buildings: { h: number, k: string, pts: P[] }[]
  trees: [number, number, number][]
  coast: P[]
}
export type District = Pick<Barrio, 'buildings' | 'trees'> & {
  group?: THREE.Group
  setTime?: (mode: number) => void
}

const areaColours: Record<string, [number, number]> = {
  // colour, layer (higher draws over lower)
  urban: [0x86857f, 0], construction: [0x9d8f77, 1], parking: [0x6f7173, 1], rail: [0x75706a, 1],
  grass: [0x6e8a50, 2], park: [0x5d7d47, 2], sand: [0xcbb98d, 2], sport: [0x7b8a69, 2],
  pitch: [0x4f8744, 3], track: [0xa25a40, 3], pool: [0x3f8fb5, 3], water: [0x3b6476, 3],
}
const roadColours: Record<string, number> = {
  motorway: 0x3e4144, motorway_link: 0x43464a, trunk: 0x404346, primary: 0x47494c, secondary: 0x4b4d50,
  tertiary: 0x505255, residential: 0x55575a, unclassified: 0x55575a, living_street: 0x77797a,
  service: 0x5c5e60, pedestrian: 0xa9a49a, footway: 0xb9b3a7, cycleway: 0x8a4e45, path: 0xa39a86, steps: 0xb0aba0,
}

// Flat triangles facing up from a polygon outline.
function fill(target: number[], colours: number[], pts: P[], y: number, colour: THREE.Color) {
  const contour = pts.map(([x, z]) => new THREE.Vector2(x, z))
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
    const [p, q, r] = [pts[a], pts[b], pts[c]]
    const up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]) > 0
    for (const v of up ? [p, q, r] : [p, r, q]) {
      target.push(v[0], y, v[1])
      colours.push(colour.r, colour.g, colour.b)
    }
  }
}

// A strip of constant width along a polyline, mitred at the joints.
function ribbon(target: number[], colours: number[], pts: P[], width: number, y: number, colour: THREE.Color) {
  const half = width / 2
  const offsets = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    let dx = b[0] - a[0], dz = b[1] - a[1]
    const l = Math.hypot(dx, dz) || 1
    dx /= l; dz /= l
    // Miter: scale by 1/cos of half the turn, capped at sharp corners.
    let scale = 1
    if (i > 0 && i < pts.length - 1) {
      const sx = p[0] - pts[i - 1][0], sz = p[1] - pts[i - 1][1], sl = Math.hypot(sx, sz) || 1
      const cos = (sx / sl) * dx + (sz / sl) * dz
      scale = 1 / Math.max(.5, Math.sqrt((1 + cos) / 2))
    }
    return [-dz * half * scale, dx * half * scale]
  })
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], [oa, ob] = [offsets[i - 1], offsets[i]]
    const quad = [[a[0] + oa[0], a[1] + oa[1]], [a[0] - oa[0], a[1] - oa[1]], [b[0] - ob[0], b[1] - ob[1]], [b[0] + ob[0], b[1] + ob[1]]]
    for (const k of [0, 2, 1, 0, 3, 2]) {
      target.push(quad[k][0], y, quad[k][1])
      colours.push(colour.r, colour.g, colour.b)
    }
  }
}

function flatMesh(name: string, positions: number[], colours: number[], layer: number) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => i % 3 === 1 ? 1 : 0), 3))
  // Layers lie a few centimetres apart; from far stands that is below depth
  // precision, so a growing polygon offset keeps each one on top of the last.
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true, polygonOffset: layer > 0, polygonOffsetFactor: -layer, polygonOffsetUnits: -4 * layer,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = name
  mesh.receiveShadow = true
  mesh.renderOrder = -10 + layer
  return mesh
}

// The river: the coastline (land on its left) closed far out over the water.
function riverOutline(coast: P[]): P[] {
  if (coast.length < 2) return []
  const start = coast[0], end = coast[coast.length - 1]
  return [...coast, [end[0], -6000], [8000, -6000], [8000, 6000], [start[0], 6000]]
}

// The Río de la Plata is silty, a brownish grey rather than blue; what reads
// as blue from the stands is the sky in it. A tiling ripple normal map and a
// low roughness give that reflection without any per-frame animation.
function riverMaterial(base: THREE.Material) {
  const S = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = S
  const g = canvas.getContext('2d')!
  const image = g.createImageData(S, S)
  const rand = random(1536)
  // Sum of a few tileable waves in different directions, as a height field.
  const waves = Array.from({ length: 9 }, () => ({
    kx: Math.round((rand() - .5) * 14), kz: Math.round(1 + rand() * 9), phase: rand() * 6.3, amp: .4 + rand(),
  }))
  const height = (x: number, z: number) => waves.reduce((s, w) =>
    s + w.amp * Math.sin(2 * Math.PI * (w.kx * x + w.kz * z) / S + w.phase), 0)
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const dx = height(x + 1, z) - height(x - 1, z), dz = height(x, z + 1) - height(x, z - 1)
    const n = new THREE.Vector3(-dx * .35, 1, -dz * .35).normalize()
    const i = (z * S + x) * 4
    image.data[i] = (n.x * .5 + .5) * 255
    image.data[i + 1] = (n.z * .5 + .5) * 255
    image.data[i + 2] = n.y * 255
    image.data[i + 3] = 255
  }
  g.putImageData(image, 0, 0)
  const normalMap = new THREE.CanvasTexture(canvas)
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping
  normalMap.anisotropy = 8
  // The scene's environment is a grey studio, right for glass but milky on
  // water. Instead the river reflects the horizon sky, which is the fog
  // colour of each time of day, weighted by Fresnel: dark looking down,
  // sky-coloured at grazing angles. The sun still adds its own glint.
  const water = new THREE.MeshStandardMaterial({
    color: 0x5a5140, roughness: .38, metalness: 0, normalMap, normalScale: new THREE.Vector2(.07, .07),
    envMapIntensity: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12,
  })
  water.onBeforeCompile = shader => {
    // Two samples of the ripple tile at unrelated scales and angles, so the
    // repeat never lines up into a visible grid.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_maps>', /* glsl */`
        vec2 swell = mat2(0.8, -0.6, 0.6, 0.8) * vNormalMapUv * 0.37 + 0.31;
        vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz + texture2D(normalMap, swell).xyz - 1.0;
        mapN = mapN * 2.0 - 1.0;
        mapN.xy *= normalScale;
        normal = normalize(tbn * mapN);
      `)
      .replace('#include <opaque_fragment>', /* glsl */`
        #include <opaque_fragment>
        #ifdef USE_FOG
          float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          float fresnel = 0.03 + 0.97 * pow(1.0 - facing, 5.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * vec3(0.72, 0.7, 0.66), fresnel * 0.7);
        #endif
      `)
  }
  base.dispose()
  return water
}

function heightOf(b: Barrio['buildings'][number], rand: () => number) {
  if (b.h > 0) return b.h
  // No height in OSM: Núñez apartment blocks run 6 to 14 storeys, the rest
  // of the fabric is two or three.
  if (b.k === 'apartments' || b.k === 'residential') return 18 + Math.floor(rand() * 9) * 3
  if (b.k === 'house' || b.k === 'detached') return 7
  return 7 + Math.floor(rand() * 3) * 3
}

// Extruded footprints sharing one draw call. A vec4 attribute carries
// (distance along the wall, height, façade style, roof flag) for the shader.
function buildingMesh(buildings: Barrio['buildings'], material: THREE.Material) {
  const rand = random(1901)
  const position: number[] = [], normal: number[] = [], facade: number[] = []
  for (const b of buildings) {
    let pts = b.pts
    const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0)
    if (Math.abs(area) < 20) continue
    if (area < 0) pts = [...pts].reverse()
    const h = heightOf(b, rand)
    const style = Math.floor(rand() * 4)
    let along = rand() * 24
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length]
      const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz)
      if (l < .05) continue
      const n = [dz / l, 0, -dx / l]
      const corners = [[a, 0, along], [c, 0, along + l], [c, h, along + l], [a, h, along]] as const
      for (const k of [0, 2, 1, 0, 3, 2]) {
        const [p, y, s] = corners[k]
        position.push(p[0], y, p[1])
        normal.push(...n)
        facade.push(s, y, style, 0)
      }
      along += l
      // Terrace parapet: a metre of plain concrete above the roof, both faces.
      const top = [[a, h], [c, h], [c, h + 1], [a, h + 1]] as const
      const inset = [-n[0] * .25, -n[2] * .25]
      for (const face of [1, -1]) {
        for (const j of face > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
          const [p, y] = top[j]
          const shift = face > 0 ? 0 : 1
          position.push(p[0] + inset[0] * shift, y, p[1] + inset[1] * shift)
          normal.push(n[0] * face, 0, n[2] * face)
          facade.push(p[0], y, style, 1)
        }
      }
    }
    // Water tank on many roofs, as on most Buenos Aires buildings.
    if (h > 9 && rand() < .55) {
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length
      const box = new THREE.BoxGeometry(2.6, 2.2, 2.6).translate(cx, h + 1.1, cz).toNonIndexed()
      const bp = box.getAttribute('position'), bn = box.getAttribute('normal')
      for (let i = 0; i < bp.count; i++) {
        position.push(bp.getX(i), bp.getY(i), bp.getZ(i))
        normal.push(bn.getX(i), bn.getY(i), bn.getZ(i))
        facade.push(bp.getX(i) * 3, bp.getZ(i), style, 1)
      }
    }
    const contour = pts.map(([x, z]) => new THREE.Vector2(x, z))
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      const [p, q, r] = [pts[i], pts[j], pts[k]]
      const up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]) > 0
      for (const v of up ? [p, q, r] : [p, r, q]) {
        position.push(v[0], h, v[1])
        normal.push(0, 1, 0)
        facade.push(v[0], v[1], style, 1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('facade', new THREE.Float32BufferAttribute(facade, 4))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Edificios · OSM'
  mesh.receiveShadow = true
  return mesh
}

// The three species modelled in modelos/arboles.py: tipa, plátano, palmera.
export type Species = THREE.BufferGeometry[]
export async function loadSpecies(): Promise<Species> {
  const file = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'arboles.glb')
  const byName = new Map<string, THREE.BufferGeometry>()
  file.scene.traverse(o => { if (o instanceof THREE.Mesh) byName.set(o.name, o.geometry) })
  return ['Tipa', 'Plátano', 'Palmera'].map(name => byName.get(name) ?? new THREE.IcosahedronGeometry(4, 1))
}

// Núñez streets are mostly lined with tipas and plátanos; palms are the
// exception. Mapped heights scale each tree; the rest vary ±20 %.
function forest(planted: [number, number, number][], species: Species, rand: () => number) {
  const group = new THREE.Group()
  group.name = 'Arbolado'
  const tall = species.map(g => { g.computeBoundingBox(); return g.boundingBox!.max.y || 10 })
  const pick = planted.map(() => { const r = rand(); return r < .52 ? 0 : r < .92 ? 1 : 2 })
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  species.forEach((geometry, kind) => {
    const mine = planted.filter((_, i) => pick[i] === kind)
    const mesh = new THREE.InstancedMesh(geometry, material, mine.length)
    mesh.name = ['Tipas', 'Plátanos', 'Palmeras'][kind]
    mine.forEach(([x, z, h], i) => {
      const s = h ? THREE.MathUtils.clamp(h / tall[kind], .5, 1.6) : .8 + rand() * .4
      rotation.setFromAxisAngle(up, rand() * Math.PI * 2)
      matrix.compose(new THREE.Vector3(x, -.2, z), rotation, scale.set(s, s * (.9 + rand() * .2), s))
      mesh.setMatrixAt(i, matrix)
    })
    mesh.computeBoundingSphere()
    group.add(mesh)
  })
  return group
}

export function buildCity(data: Barrio, facades: THREE.Material, species: Species) {
  const group = new THREE.Group()
  group.name = (data.name ?? 'Núñez') + ' · OpenStreetMap'
  const colour = new THREE.Color()

  // Ground beyond the data and under the blocks.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x7c7b74 }))
  ground.position.y = -.2
  ground.name = 'Suelo'
  ground.receiveShadow = true
  group.add(ground)

  const layers = new Map<number, { p: number[], c: number[] }>()
  const layer = (n: number) => layers.get(n) ?? layers.set(n, { p: [], c: [] }).get(n)!
  for (const a of data.areas) {
    const [hex, n] = areaColours[a.k] ?? areaColours.urban
    const L = layer(n + 1)
    fill(L.p, L.c, a.pts, -.18 + n * .01, colour.setHex(hex))
  }
  for (const rail of data.rails) {
    const L = layer(5)
    ribbon(L.p, L.c, rail, 3.4, -.12, colour.setHex(0x6a635a))
    ribbon(L.p, L.c, rail, 1.6, -.115, colour.setHex(0x4a4540))
  }
  // Wide roads first so footpaths and crossings paint over them.
  const roads = [...data.roads].sort((a, b) => b.w - a.w)
  for (const r of roads) {
    const narrow = r.w < 3
    const L = layer(narrow ? 7 : 6)
    ribbon(L.p, L.c, r.pts, r.w, narrow ? -.1 : -.11, colour.setHex(roadColours[r.c] ?? 0x55575a))
  }
  const names = ['Manzanas', 'Áreas', 'Plazas y pasto', 'Canchas y agua', '', 'Vías', 'Calles', 'Veredas y sendas']
  for (const [n, L] of [...layers].sort((a, b) => a[0] - b[0])) group.add(flatMesh(names[n] || 'Capa ' + n, L.p, L.c, n))

  // River.
  const outline = riverOutline(data.coast)
  let water: THREE.MeshStandardMaterial | undefined
  if (outline.length) {
    const p: number[] = [], c: number[] = []
    fill(p, c, outline, -.16, colour.setHex(0xffffff))
    const river: THREE.Mesh = flatMesh('Río de la Plata', p, c, 3)
    water = riverMaterial(river.material as THREE.Material)
    river.material = water
    // One ripple tile every 70 m, from the world position.
    river.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(
      p.flatMap((v, i) => i % 3 === 1 ? [] : [v / 70]), 2))
    group.add(river)
  }

  // Only extrude the footprints that don't already have a detailed model.
  const district = neighbourhood(data)
  group.add(buildingMesh(district.buildings, facades))
  if (district.group) {
    district.group.traverse(object => object.layers.set(1))
    group.add(district.group)
  }

  // Street trees at their mapped positions, plus a few inside parks.
  const rand = random(77)
  const planted: [number, number, number][] = []
  const plant = (x: number, z: number, h: number) => planted.push([x, z, h])
  for (const [x, z, h] of district.trees) plant(x, z, h)
  for (const a of data.areas) {
    if (a.k !== 'park') continue
    const xs = a.pts.map(p => p[0]), zs = a.pts.map(p => p[1])
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    const count = Math.min(60, Math.floor((x1 - x0) * (z1 - z0) / 260))
    for (let i = 0; i < count; i++) {
      const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0)
      if (insidePolygon(x, z, a.pts)) plant(x, z, 0)
    }
  }
  group.add(forest(planted, species, rand))
  // At night the moon lit the silty water brighter than the black sky it
  // should mirror: darken the body colour and roughen the glint.
  const setTime = (mode: number) => {
    district.setTime?.(mode)
    if (!water) return
    water.color.setHex([0x5a5140, 0x5a5140, 0x1c1a17][mode])
    water.roughness = [.38, .38, .6][mode]
  }
  // Hide all occluded geometry, including the forest. A single tree batch
  // spans the neighbourhood so frustum culling alone cannot reject it.
  const setBuildings = (visible: boolean) => {
    for (const object of group.children) object.visible = visible || object === ground
  }
  return { group, setTime, setBuildings }
}

function insidePolygon(x: number, z: number, pts: P[]) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j]
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
