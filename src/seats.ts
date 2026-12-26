import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export interface Seat {
  id: number
  x: number
  y: number
  z: number
  yaw: number
  color: number
  number: number
  armrest?: boolean
  spacing?: number
  sideProfile?: boolean
}

const CELL = 24
const NOMINAL_SPACING = .49

function transform(matrix: THREE.Matrix4, seat: Seat) {
  return matrix.makeRotationY(seat.yaw).setPosition(seat.x, seat.y, seat.z)
}

// Edge-on, the two sheets of the distant chair disappear into the
// concrete. Close the sides with the existing pairs from Lejana:
// 0/2 start the backrest rows and 4/6 the folded pan (modelos/butacas.py).
function closeSides(shell: THREE.BufferGeometry) {
  const geometry = shell.clone()
  geometry.setIndex([...shell.index!.array, 0,2,6, 0,6,4, 1,7,3, 1,5,7])
  const flat = geometry.toNonIndexed()
  flat.computeVertexNormals()
  return flat
}

// Allocate on first use, then reuse the GPU buffers when the camera moves seats.
function batch(
  group: THREE.Group,
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  tinted: boolean,
  fit?: 'rail' | 'arm',
) {
  const matrix = new THREE.Matrix4()
  const scale = new THREE.Vector3(1, 1, 1)
  const color = new THREE.Color()
  let mesh: THREE.InstancedMesh | undefined

  return (items: Seat[]) => {
    if (!items.length) {
      if (mesh) mesh.visible = false
      return
    }
    if (!mesh || items.length > mesh.instanceMatrix.count) {
      if (mesh) {
        group.remove(mesh)
        mesh.dispose()
      }
      const capacity = THREE.MathUtils.ceilPowerOfTwo(items.length)
      mesh = new THREE.InstancedMesh(geometry, material, capacity)
      mesh.name = name
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      if (tinted) {
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
        mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
      }
      group.add(mesh)
    }
    mesh.visible = true
    mesh.count = items.length
    for (let i = 0; i < items.length; i++) {
      const seat = items[i]
      transform(matrix, seat)
      const spacing = seat.spacing ?? NOMINAL_SPACING
      if (fit === 'rail') matrix.scale(scale.set((spacing + .002) / NOMINAL_SPACING, 1, 1))
      if (fit === 'arm') {
        const offset = (spacing - NOMINAL_SPACING) * .5
        matrix.setPosition(seat.x + Math.cos(seat.yaw) * offset, seat.y, seat.z - Math.sin(seat.yaw) * offset)
      }
      mesh.setMatrixAt(i, matrix)
      if (tinted) mesh.setColorAt(i, color.setHex(seat.color))
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }
}

function contactShadow(group: THREE.Group) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(32, 32, 3, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(0,0,0,.55)')
  gradient.addColorStop(.4, 'rgba(0,0,0,.33)')
  gradient.addColorStop(1, 'transparent')
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 64)
  const material = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  })
  // Lifted 1.5 cm: at 4 mm the decal z-fought the tread in the far rows and
  // blinked on and off while the camera turned.
  const geometry = new THREE.PlaneGeometry(.64, .60)
  geometry.rotateX(-Math.PI / 2).translate(0, .015, .041)
  return batch(group, 'Sombra bajo las butacas', geometry, material, false)
}

// All number plates share one atlas and one draw call. The rear plaque follows
// the backrest, while the front plaque sits on the raised rim of the folded pan.
function numberPlates(group: THREE.Group, seats: Seat[]) {
  const numbers = [...new Set(seats.map(seat => seat.number))]
  const indices = new Map(numbers.map((value, index) => [value, index]))
  const columns = 16
  const rows = Math.max(1, Math.ceil(numbers.length / columns))
  const canvas = document.createElement('canvas')
  canvas.width = columns * 96
  canvas.height = rows * 48
  const context = canvas.getContext('2d')!
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.font = 'bold 35px Arial'
  numbers.forEach((value, i) => {
    const x = (i % columns) * 96
    const y = Math.floor(i / columns) * 48
    context.beginPath()
    context.roundRect(x + 3, y + 3, 90, 42, 13)
    context.fillStyle = '#18191c'
    context.fill()
    context.lineWidth = 1.75
    context.strokeStyle = '#858789'
    context.stroke()
    context.fillStyle = '#f4f4f5'
    context.fillText(String(value), x + 48, y + 26, 78)
  })
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({
    map, alphaTest: .35, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }))
  mesh.name = 'Números de butaca'
  mesh.visible = false
  group.add(mesh)
  const point = new THREE.Vector3()
  const matrix = new THREE.Matrix4()
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]]

  return (near: Seat[]) => {
    mesh.visible = near.length > 0
    if (!mesh.visible) return
    const positions: number[] = []
    const uv: number[] = []
    const triangles: number[] = []
    for (const seat of near) {
      const index = indices.get(seat.number)!
      transform(matrix, seat)
      for (const side of [1, -1]) {
        const start = positions.length / 3
        for (const [u, v] of corners) {
          const x = side * (u - .5) * .047
          const y = (v - .5) * .020
          if (side === 1) point.set(x, .778 + y, .1705 + y * .24)
          else point.set(x, .715 + y, -.034 - y * .19)
          point.applyMatrix4(matrix)
          positions.push(point.x, point.y, point.z)
          uv.push((index % columns + u) / columns, 1 - (Math.floor(index / columns) + 1 - v) / rows)
        }
        triangles.push(start, start + 1, start + 2, start, start + 2, start + 3)
      }
    }
    mesh.geometry.dispose()
    mesh.geometry = new THREE.BufferGeometry()
    mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    mesh.geometry.setIndex(triangles)
    mesh.geometry.computeVertexNormals()
  }
}

export async function createSeats(scene: THREE.Scene, seats: Seat[]) {
  let closeRange = 3.7, mediumRange = 16
  const lod = (distanceSquared: number) => distanceSquared < closeRange ** 2 ? 0 :
    distanceSquared < mediumRange ** 2 ? 1 : 2
  const file = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'butacas.glb')
  const group = new THREE.Group()
  group.name = 'Butacas'
  scene.add(group)

  const geometry = (name: string) => (file.scene.getObjectByName(name) as THREE.Mesh).geometry
  // Moulded polypropylene shells: a satin sheen that picks up the sky, and
  // powder-coated steel frames with a duller, slightly metallic finish.
  // Polypropylene: a diffuse body under a thin, rough sheen (low clearcoat),
  // so highlights stay soft and never mirror-like.
  const shell = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: .58, metalness: 0, envMapIntensity: .35,
    clearcoat: .25, clearcoatRoughness: .5, specularIntensity: .45,
  })
  const hardware = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .3, envMapIntensity: .4 })
  const simplified = new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: .62, metalness: 0, envMapIntensity: .3,
  })
  const distant = geometry('Lejana')
  const profiled = seats.some(s => s.sideProfile) ? closeSides(distant) : distant
  const mid = geometry('Media')
  const detailed = geometry('Carcasa')
  const updateMedium = batch(group, 'Butacas medias', mid, simplified, true)
  const updateSupports = batch(group, 'Soportes medios', geometry('Soporte'), simplified, false, 'rail')
  const updateNear = batch(group, 'Carcasas', detailed, shell, true)
  const updateFrames = batch(group, 'Estructuras', geometry('Estructura'), hardware, false)
  const updateRails = batch(group, 'Rieles', geometry('Riel'), hardware, false, 'rail')
  const updateArms = batch(group, 'Apoyabrazos', geometry('Apoyabrazos'), hardware, false, 'arm')
  const updateShadows = contactShadow(group)
  const updateNumbers = numberPlates(group, seats)

  type Cell = {
    seats: Seat[]
    bounds: THREE.Box3
    update: (items: Seat[]) => void
    allDistant: boolean
  }
  const cells = new Map<string, Cell>()
  const point = new THREE.Vector3()
  for (const seat of seats) {
    const key = seat.sideProfile ? 'perfil/' + Math.floor(seat.x / CELL)
      : [seat.x, seat.y, seat.z].map(value => Math.floor(value / CELL)).join('/')
    let cell = cells.get(key)
    if (!cell) {
      cell = {
        seats: [],
        bounds: new THREE.Box3(),
        update: batch(group, 'Butacas lejanas ' + key, seat.sideProfile ? profiled : distant, simplified, true),
        allDistant: false,
      }
      cells.set(key, cell)
    }
    cell.seats.push(seat)
    cell.bounds.expandByPoint(point.set(seat.x, seat.y + .5, seat.z))
  }
  for (const cell of cells.values()) cell.bounds.expandByScalar(.55)

  const eye = new THREE.Vector3()
  let selected: number | null = null
  function distanceSquared(seat: Seat) {
    return point.set(seat.x, seat.y + .58, seat.z).distanceToSquared(eye)
  }

  function focus(position: THREE.Vector3, active: number | null) {
    eye.copy(position)
    selected = active
    const near: Seat[] = []
    const rails: Seat[] = []
    const medium: Seat[] = []
    const arms: Seat[] = []
    for (const cell of cells.values()) {
      if (cell.bounds.distanceToPoint(eye) > mediumRange) {
        if (!cell.allDistant) cell.update(cell.seats)
        cell.allDistant = true
        continue
      }
      const far: Seat[] = []
      for (const seat of cell.seats) {
        const level = lod(distanceSquared(seat))
        if (level === 0) {
          rails.push(seat)
          if (seat.armrest) arms.push(seat)
        }
        if (seat.id === selected) continue
        if (level === 0) near.push(seat)
        else if (level === 1) medium.push(seat)
        else far.push(seat)
      }
      cell.update(far)
      cell.allDistant = far.length === cell.seats.length
    }
    updateMedium(medium)
    updateSupports(medium)
    updateNear(near)
    updateFrames(near)
    updateRails(rails)
    updateArms(arms)
    updateShadows(near.concat(medium))
    updateNumbers(near)
  }

  // Cull whole cells and then individual chairs before testing the actual
  // visible triangles. The stable ID is independent of each batch's ordering.
  const proxy = new THREE.Mesh(detailed, simplified)
  const hits: THREE.Intersection[] = []
  function pick(raycaster: THREE.Raycaster) {
    let nearest: {id: number, distance: number} | null = null
    const ray = raycaster.ray
    for (const cell of cells.values()) {
      if (!ray.intersectsBox(cell.bounds)) continue
      for (const seat of cell.seats) {
        if (seat.id === selected) continue
        point.set(seat.x, seat.y + .48, seat.z)
        if (ray.distanceSqToPoint(point) > .56 ** 2) continue
        proxy.geometry = modelFor(seat, lod(distanceSquared(seat)))
        transform(proxy.matrixWorld, seat)
        hits.length = 0
        proxy.raycast(raycaster, hits)
        for (const hit of hits) {
          if (!nearest || hit.distance < nearest.distance) nearest = { id: seat.id, distance: hit.distance }
        }
      }
    }
    return nearest
  }

  // Hover glow: a slightly enlarged additive copy of the chair under the pointer.
  const models = [detailed, mid, distant]
  const modelFor = (seat: Seat, level: number) => level === 2 && seat.sideProfile ? profiled : models[level]
  const byId = new Map(seats.map(seat => [seat.id, seat]))
  const glow = new THREE.Mesh(detailed, new THREE.MeshBasicMaterial({
    color: 0xffd98a, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    side: THREE.DoubleSide,
  }))
  glow.name = 'Butaca resaltada'
  glow.matrixAutoUpdate = false
  glow.visible = false
  glow.renderOrder = 5
  group.add(glow)
  let hovered: number | null = null
  function hover(id: number | null) {
    if (id === hovered) return false
    hovered = id
    const seat = id === null ? undefined : byId.get(id)
    glow.visible = !!seat
    if (seat) {
      const distance = distanceSquared(seat)
      glow.geometry = modelFor(seat, lod(distance))
      const grow = 1.04 + Math.min(.5, Math.sqrt(distance) / 220)
      transform(glow.matrix, seat).scale(new THREE.Vector3(grow, grow, grow))
      glow.matrix.setPosition(seat.x, seat.y - .01, seat.z)
    }
    return true
  }

  // Ranges (m) of the full and the medium seat model.
  function setDetail(close: number, medium: number) {
    closeRange = close
    mediumRange = medium
    focus(eye, selected)
    if (hovered !== null) {
      const id = hovered
      hover(null)
      hover(id)
    }
  }
  focus(eye, null)
  return { focus, pick, hover, setDetail, template: {shell: mid, support: geometry('Soporte')} }
}
