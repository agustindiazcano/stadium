import * as THREE from 'three'
import { signCycle } from './signs'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { PI, type Point } from './bowl'
import { concreteMaterial, Frames, Surfaces, texture } from './construction'

const floorY = -0.035
const benchX = 14.9
const benchWidth = 15.8
const silver = 0xa2a9ad
const concrete = 0xb6b6b3
const charcoal = 0x292d33
const rubber = 0x15181e
const sides = [-1, 1]

function localFrame(x: number, z: number, yaw: number) {
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  return (offset: number, y: number, depth: number): Point =>
    [x + cos * offset + sin * depth, y, z - sin * offset + cos * depth]
}

function contactMap() {
  return texture(128, 128, ctx => {
    const image = ctx.createImageData(128, 128)
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const across = (x - 63.5) / 63.5
        const depth = (y - 63.5) / 63.5
        const fade = Math.max(0, 1 - across ** 8 - depth ** 2)
        image.data[4 * (y * 128 + x) + 3] = 118 * fade * fade
      }
    }
    ctx.putImageData(image, 0, 0)
  })
}

function createBatches() {
  return { boxes: new Frames(), bars: new Frames(), cushions: new Frames(), panes: new Frames(), shadows: new Frames() }
}

type Batches = ReturnType<typeof createBatches>

function mountBatches(parent: THREE.Group, { boxes, bars, cushions, panes, shadows }: Batches) {
  const hard = new THREE.MeshLambertMaterial()
  const upholstery = new THREE.MeshPhongMaterial({ specular: 0x1a1a1a, shininess: 14 })
  const glass = new THREE.MeshPhongMaterial({
    specular: 0xdaebff, shininess: 52, side: THREE.DoubleSide, transparent: true,
    opacity: 0.3, depthWrite: false, forceSinglePass: true,
  })
  // Contact shadows lie 3–8 mm over the walkway: a depth bias keeps them from
  // z-fighting (blinking) when seen from the far stands.
  const shadow = new THREE.MeshBasicMaterial({
    map: contactMap(), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  })
  boxes.mount(parent, 'Paneles, escaleras y soportes', hard).castShadow = true
  cushions.mount(parent, 'Bancos de suplentes y oficiales', upholstery, new RoundedBoxGeometry(1, 1, 1, 1, 0.2))
  bars.mount(parent, 'Pasamanos y trípodes', hard, new THREE.CylinderGeometry(0.5, 0.5, 1, 8))
  panes.mount(parent, 'Cubiertas de vidrio', glass, new THREE.PlaneGeometry())
  shadows.mount(parent, 'Sombras de contacto', shadow, new THREE.PlaneGeometry().rotateX(-PI / 2))
}

function addWalkway(parent: THREE.Group, { boxes, shadows }: Batches) {
  // Leave actual openings in the slab for the two sunken benches and the
  // players' stairways. UVs are in world units to keep joints continuous.
  const pieces = new Surfaces()
  function slab(start: number, end: number, z0: number, z1: number) {
    const x0 = Math.min(start, end)
    const x1 = Math.max(start, end)
    pieces.quad([x0, floorY, z1], [x1, floorY, z1], [x1, floorY, z0], [x0, floorY, z0],
      0xb7b7b5, 1, 1, [x0 / 4, z1 / 4, x1 / 4, z0 / 4])
  }
  slab(-65, 65, -46, 38.7)
  slab(-65, 65, 43.5, 46)
  for (const sign of sides) {
    const inner = benchX - benchWidth / 2
    const outer = benchX + benchWidth / 2
    slab(sign * 5, sign * inner, 38.7, 43.5)
    slab(sign * outer, sign * 65, 38.7, 43.5)
    slab(sign * inner, sign * outer, 38.7, 39.4)
    slab(sign * inner, sign * outer, 42.45, 43.5)
    shadows.block([0, floorY + 0.003, sign * 43.42], [120, 2.35, 1], 0xffffff)
    shadows.block([sign * 62.37, floorY + 0.003, 0], [79, 2.35, 1], 0xffffff, PI / 2)
    boxes.block([sign * 57.72, floorY, 0], [0.095, 0.01, 76.9], 0x74797a)
    boxes.block([0, floorY, sign * 38.62], [115.5, 0.01, 0.095], 0x74797a)
  }
  pieces.mount(parent, 'Circulación de hormigón', concreteMaterial())
}

function paintRibbon(ctx: CanvasRenderingContext2D) {
  const red = '#f00729'
  const white = '#fffafa'
  const ink = '#171b22'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = red
  ctx.fillRect(0, 0, ctx.canvas.width, 96)
  ctx.fillStyle = white
  ctx.fillRect(1024, 0, 1024, 96)
  ctx.fillStyle = ink
  ctx.fillRect(3072, 0, 1024, 96)
  function label(value: string, x: number, width: number, colour: string, size = 88) {
    ctx.save()
    ctx.fillStyle = colour
    ctx.font = '900 ' + size + 'px Arial, sans-serif'
    ctx.translate(x, 52)
    ctx.scale(width / ctx.measureText(value).width, 1)
    ctx.fillText(value, 0, 0)
    ctx.restore()
  }
  function stripe(x: number, width: number, colour: string) {
    ctx.save()
    ctx.fillStyle = colour
    ctx.transform(1, 0, -0.82, 1, x + 40, 0)
    ctx.fillRect(-width / 2, 0, width, 96)
    ctx.restore()
  }
  label('RIVER PLATE', 512, 710, white)
  stripe(48, 78, white)
  stripe(106, 16, white)
  stripe(978, 82, white)
  label('Mâs', 1260, 207, red, 91)
  label('MONUMENTAL', 1663, 515, ink, 61)
  ctx.strokeStyle = red
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(1402, 21)
  ctx.quadraticCurveTo(1660, -4, 1920, 21)
  ctx.stroke()
  stripe(2050, 86, red)
  for (const x of [2256, 2864]) {
    stripe(x, 73, white)
    stripe(x + 66, 31, white)
  }
  label('RIVER ID', 2576, 384, white)
  stripe(3072, 58, white)
  label('RIVER PLATE', 3584, 682, white)
  stripe(3990, 57, red)
  stripe(4041, 19, red)
  ctx.fillStyle = 'rgba(0,0,0,.1)'
  for (let y = 0; y < 96; y += 3) ctx.fillRect(0, y, ctx.canvas.width, 1)
}

// First rows on three sides look directly at the back of the LED cabinets.
function paintCabinet(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#14181d'
  ctx.fillRect(0, 0, 512, 192)
  for (const x of [5, 261]) {
    ctx.fillStyle = '#24292d'
    ctx.fillRect(x, 4, 246, 184)
    ctx.fillStyle = '#1d2025'
    ctx.fillRect(x + 4, 8, 238, 177)
    ctx.fillStyle = '#0f1419'
    for (let y = 23; y < 64; y += 5) {
      ctx.fillRect(x + 57, y, 132, 2)
      ctx.fillRect(x + 57, y + 104, 132, 2)
    }
    ctx.fillStyle = '#565961'
    for (const screw of [x + 9, x + 235]) {
      ctx.fillRect(screw, 11, 3, 3)
      ctx.fillRect(screw, 177, 3, 3)
    }
    ctx.fillStyle = '#101013'
    ctx.fillRect(x + 75, 83, 96, 22)
    ctx.fillStyle = '#393e46'
    ctx.fillRect(x + 86, 87, 74, 7)
  }
  ctx.strokeStyle = '#0c0d11'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(0, 113)
  ctx.quadraticCurveTo(165, 214, 251, 109)
  ctx.quadraticCurveTo(355, 220, 512, 113)
  ctx.stroke()
}

function addBoards(parent: THREE.Group, { boxes, bars, shadows }: Batches) {
  const faces = new Surfaces()
  const backs = new Surfaces()
  const xLimit = 58.45
  const zLimit = 39.45
  const chamfer = 2.45
  const sideX = xLimit - chamfer
  const sideZ = zLimit - chamfer
  const gap = 24
  function bank(x: number, z: number, length: number, yaw: number, patterns: number) {
    const point = localFrame(x, z, yaw)
    const half = length / 2
    faces.quad(point(-half, 0.013, 0), point(half, 0.013, 0), point(half, 0.873, 0),
      point(-half, 0.873, 0), 0xffffff, 1, 1, [0, 0, patterns, 1])
    // Keep depth separation from the LED faces even from the opposite stand.
    boxes.block(point(0, 0.43, -0.09), [length, 0.93, 0.022], 0x22252a, yaw)
    boxes.block(point(0, 0.855, -0.092), [length, 0.097, 0.179], 0x4a4d52, yaw)
    boxes.block(point(0, 0, -0.092), [length, 0.072, 0.179], 0x22252a, yaw)
    shadows.block(point(0, floorY + 0.005, -0.26), [length + 0.2, 1.45, 1], 0xffffff, yaw)
    const panels = Math.round(length / 2)
    backs.quad(point(half, 0.035, -0.181), point(-half, 0.035, -0.181),
      point(-half, 0.813, -0.181), point(half, 0.813, -0.181), 0xffffff, 1, 1, [0, 0, panels, 1])
    for (let i = 0; i < panels; i++) {
      const offset = length * ((i + 0.5) / panels - 0.5)
      boxes.block(point(offset, 0.43, -0.221), [0.34, 0.38, 0.1], charcoal, yaw)
      boxes.block(point(offset, 0.47, -0.274), [0.17, 0.048, 0.014], 0x515459, yaw)
      boxes.block(point(offset, 0.004, -0.39), [0.14, 0.081, 0.7], charcoal, yaw)
      bars.beam(point(offset, 0.32, -0.26), point(offset, 0.04, -0.66), 0.048, 0x585a5a)
    }
  }
  bank(0, -zLimit, 2 * sideX, 0, 3)
  for (const sign of sides) {
    bank(sign * xLimit, 0, 2 * sideZ, -sign * PI / 2, 2)
    bank(sign * (sideX + gap) / 2, zLimit, sideX - gap, PI, 1)
    for (const end of sides) {
      bank(sign * (sideX + chamfer / 2), end * (sideZ + chamfer / 2), chamfer * Math.SQRT2,
        Math.atan2(-sign, -end), 0.03)
    }
  }
  const material = new THREE.MeshBasicMaterial({
    map: texture(4096, 96, paintRibbon), toneMapped: false,
    polygonOffset: true, polygonOffsetUnits: -2,
  })
  const cabinets = new THREE.MeshLambertMaterial({ map: texture(512, 192, paintCabinet) })
  backs.mount(parent, 'Gabinetes de los LED', cabinets)
  faces.mount(parent, 'Publicidad LED de campo', material)
  return material
}

// Every bench seat, for picking: label, seat point and seated eye.
export type BenchSeat = { label: string, at: THREE.Vector3, eye: THREE.Vector3 }
export const benchSeats: BenchSeat[] = []

function addBenchSeats({ boxes, cushions, shadows }: Batches, center: number, row: number, floor: number, count: number, name: string) {
  const pitch = 0.61
  for (let i = 0; i < count; i++) {
    const x = center + pitch * (i + 0.5 - count / 2)
    benchSeats.push({
      label: name + ' · Asiento ' + (i + 1),
      at: new THREE.Vector3(x, floor + 0.49, row - 0.08),
      eye: new THREE.Vector3(x, floor + 1.27, row - 0.02),
    })
  }
  boxes.block([center, floor + 0.18, row], [count * pitch, 0.091, 0.23], silver)
  shadows.block([center, floor + 0.009, row], [count * pitch + 0.5, 1.54, 1], 0xffffff)
  for (let i = 0; i < count; i++) {
    const x = center + pitch * (i + 0.5 - count / 2)
    boxes.block([x, floor + 0.14, row], [0.084, 0.28, 0.12], 0x7d858a)
    boxes.block([x, floor + 0.019, row], [0.25, 0.03, 0.24], silver)
    cushions.block([x, floor + 0.4, row - 0.08], [0.52, 0.172, 0.54], 0x25292f)
    cushions.block([x, floor + 0.82, row + 0.19], [0.565, 0.94, 0.158], charcoal, 0, 0.12)
    cushions.block([x, floor + 1.245, row + 0.202], [0.405, 0.318, 0.181], 0x343940, 0, 0.13)
    for (const sign of sides) {
      boxes.block([x + sign * 0.228, floor + 0.685, row + 0.08], [0.07, 0.65, 0.16], rubber, 0, 0.19)
      cushions.block([x + sign * 0.25, floor + 0.64, row - 0.098], [0.077, 0.095, 0.46], 0x1e2025)
    }
  }
}

function addDugout(batches: Batches, center: number) {
  const { boxes, panes } = batches
  const floor = -0.32
  boxes.block([center, floor - 0.03, 40.93], [benchWidth, 0.06, 3.09], 0x3b3f44)
  boxes.block([center, -0.127, 39.48], [benchWidth, 0.195, 0.17], concrete)
  boxes.block([center, -0.246, 39.61], [benchWidth, 0.148, 0.39], 0x858a8d)
  boxes.block([center, 0.414, 42.37], [benchWidth, 1.47, 0.17], concrete)
  addBenchSeats(batches, center, 41.66, floor, 24, 'Banco de suplentes · lado ' + (center > 0 ? 'Sívori' : 'Centenario'))
  // Bottle carriers on the dugout floor at both ends, and a loose bottle.
  for (const end of sides) addBottles(batches, center + end * (benchWidth / 2 - 0.55), floor, 40.95, end * 0.3)
  batches.bars.beam([center + 2.1, floor + 0.45, 41.45], [center + 2.1, floor + 0.67, 41.45], 0.078, 0x3f9a3c)
  batches.bars.beam([center + 2.1, floor + 0.67, 41.45], [center + 2.1, floor + 0.72, 41.45], 0.05, 0xf2f2ee)

  // Smoked glass laid on steel mullions, with an unobstructed field side.
  const width = benchWidth - 0.16
  panes.block([center, 1.422, 41.312], [width, 2.13, 1], 0x88b5bb, 0, -PI / 2 - 0.058)
  panes.block([center, 1.257, 42.32], [width, 0.209, 1], 0x729aa9)
  boxes.block([center, 1.48, 40.25], [width, 0.044, 0.064], silver)
  boxes.block([center, 1.355, 42.34], [width, 0.065, 0.084], 0x69777b)
  for (let i = 0; i <= 8; i++) {
    const x = center + width * (i / 8 - 0.5)
    boxes.block([x, 1.413, 41.302], [0.033, 0.053, 2.155], silver, 0, 0.058)
    boxes.block([x, 1.218, 42.32], [0.064, 0.313, 0.091], 0x59656b)
    boxes.block([x, 0.57, 42.457], [0.014, 1.149, 0.009], 0x898a88)
    boxes.block([x, 1.104, 42.435], [0.17, 0.093, 0.072], 0x7a8081)
  }
  for (const sign of sides) {
    const x = center + sign * width / 2
    boxes.block([x, 0.127, 40.923], [0.17, 0.895, 3.06], concrete)
    panes.block([x, 0.966, 41.305], [2.095, 0.803, 1], 0x81adb1, PI / 2)
    boxes.block([x, 1.01, 40.268], [0.041, 0.91, 0.041], silver)
  }
}

// Sports-drink squeeze bottles in a six-bottle wire carrier: green bodies,
// white push-pull caps. Unbranded, like everything else in the model.
function addBottles({ boxes, bars }: Batches, x: number, y: number, z: number, yaw = 0) {
  const point = localFrame(x, z, yaw)
  boxes.block(point(0, y + 0.012, 0), [0.29, 0.024, 0.2], rubber, yaw)
  for (const sx of sides) boxes.block(point(sx * 0.145, y + 0.13, 0), [0.012, 0.22, 0.2], rubber, yaw)
  bars.beam(point(-0.15, y + 0.33, 0), point(0.15, y + 0.33, 0), 0.016, rubber)
  for (let i = 0; i < 6; i++) {
    const bx = (i % 3 - 1) * 0.092, bz = (Math.floor(i / 3) - 0.5) * 0.092
    if (i === 4) continue // one is out on the bench
    bars.beam(point(bx, y + 0.03, bz), point(bx, y + 0.25, bz), 0.078, 0x3f9a3c)
    bars.beam(point(bx, y + 0.25, bz), point(bx, y + 0.29, bz), 0.05, 0xf2f2ee)
    bars.beam(point(bx, y + 0.29, bz), point(bx, y + 0.315, bz), 0.018, 0xf2f2ee)
  }
}

function addCooler(batches: Batches, x: number) {
  const { boxes, shadows, cushions } = batches
  shadows.block([x, floorY + 0.004, 40.03], [1.26, 0.98, 1], 0xffffff)
  cushions.block([x, 0.211, 40.03], [0.73, 0.49, 0.504], 0xb41822)
  cushions.block([x, 0.471, 40.03], [0.758, 0.077, 0.534], 0xe8e8df)
  for (const sign of sides) {
    boxes.block([x + sign * 0.362, 0.322, 40.03], [0.059, 0.089, 0.155], 0x352d31)
  }
  addBottles(batches, x + Math.sign(x) * 0.7, floorY, 40.05, 0.2)
}

function addTunnel(batches: Batches) {
  const { boxes, bars, panes } = batches
  boxes.block([0, -0.15, 41.1], [3.28, 0.24, 4.8], 0x4e5053)
  boxes.block([0, 0.41, 43.265], [10, 1, 0.22], concrete)
  boxes.block([0, 0.718, 43.13], [10, 0.2, 0.14], charcoal)
  boxes.block([0, 0.714, 43.05], [10, 0.049, 0.035], 0xde0927)
  addBenchSeats(batches, 0, 42.195, floorY, 4, 'Banco de oficiales')
  panes.block([0, 1.506, 42.071], [3.31, 1.802, 1], 0x89acb7, 0, -PI / 2)
  boxes.block([0, 1.51, 41.17], [3.36, 0.063, 0.058], silver)
  for (const sign of sides) {
    const x = sign * 3.32
    // The stairs now open into the tunnel corridor (addTunnelCorridor).
    for (const edge of sides) {
      const jamb = x + edge * 1.5
      boxes.block([jamb, -1.065, 43.072], [0.133, 3.28, 0.125], 0x7c1223)
      boxes.block([jamb, -1.065, 42.99], [0.034, 3.28, 0.045], 0xe5b4a9)
      bars.beam([jamb, 0.58, 39.31], [jamb, -1.57, 43.06], 0.044, silver)
    }
    boxes.block([sign * 1.59, 0.72, 42.97], [0.076, 1.56, 0.092], charcoal)
    boxes.block([sign * 1.59, 1.5, 42.07], [0.054, 0.06, 1.816], silver)
    for (let i = 0; i < 15; i++) {
      const z = 38.85 + i * 0.3
      const y = floorY - 0.172 * i
      const tread = new THREE.Color(0x494d51).multiplyScalar(1 - 0.064 * i)
      boxes.block([x, y - 0.097, z], [3.36, 0.193, 0.30], tread.getHex())
      boxes.block([x, y, z - 0.138], [3.29, 0.009, 0.021], silver)
    }
    for (const boundary of [1.64, 5]) {
      const wallX = sign * boundary
      boxes.block([wallX, -1.182, 41.08], [0.14, 2.98, 4.79], concrete)
      panes.block([wallX, 0.612, 41.18], [4.51, 0.633, 1], 0x8ab9bd, PI / 2)
      bars.beam([wallX, 0.944, 38.89], [wallX, 0.944, 43.35], 0.056, silver)
      for (const z of [38.935, 41.18, 43.29]) {
        boxes.block([wallX, 0.621, z], [0.047, 0.655, 0.047], silver)
      }
    }
  }
}

// The single players' tunnel (2023) under San Martín, after photos: both
// stairs come down into one corridor with an exposed concrete ceiling and
// beams, walls clad in vertical red and white slats, a dark rubber floor,
// and the crest painted on the white wall at the far end.
export const TUNNEL_FLOOR = -2.44
const TUNNEL_END = 51.5
function addTunnelCorridor(parent: THREE.Group, crest: HTMLImageElement) {
  const walls = new Frames(), lights = new Frames()
  const y0 = TUNNEL_FLOOR, h = 2.75, top = y0 + h
  const z0 = 43.12, z1 = TUNNEL_END, half = 5.07
  const zc = (z0 + z1) / 2, len = z1 - z0
  walls.block([0, y0 - .05, zc], [half * 2, .1, len], 0x23262a)          // rubber floor
  walls.block([0, top + .08, zc], [half * 2, .16, len], 0x6f6d68)        // slab
  for (let z = z0 + .8; z < z1; z += 1.6) walls.block([0, top - .2, z], [half * 2, .4, .3], 0x7d7b75)
  // Slatted side walls and the strip between the stairs: 12 cm slats.
  const slats = (x: number, za: number, zb: number) => {
    for (let z = za, k = 0; z < zb - .01; z += .12, k++)
      walls.block([x, y0 + h / 2, z + .06], [.06, h, .115], k % 2 ? 0xf1efea : 0xb3141f)
  }
  for (const s of sides) slats(s * (half - .03), z0, z1 - .05)
  for (let x = -1.64, k = 0; x < 1.64; x += .12, k++)
    walls.block([x + .06, y0 + h / 2, z0 + .03], [.115, h, .06], k % 2 ? 0xf1efea : 0xb3141f)
  // Plain wall above the stair openings, up to the slab.
  for (const s of sides) walls.block([s * 3.32, y0 + 2.62, z0 + .03], [3.3, .3, .06], 0xf1efea)
  walls.block([0, y0 + h / 2, z1], [half * 2, h, .1], 0xf3f1ec)          // end wall
  // Linear lights along both sides of the ceiling.
  for (const s of [-2.6, 2.6]) lights.block([s, top - .03, zc], [.12, .04, len - .6], 0xfff3df)
  walls.mount(parent, 'Túnel de salida', new THREE.MeshLambertMaterial({ emissive: 0x3a3632 }))
  lights.mount(parent, 'Luces del túnel', new THREE.MeshBasicMaterial())
  // Crest on the end wall.
  const canvas = document.createElement('canvas')
  canvas.width = 512; canvas.height = 640
  const g = canvas.getContext('2d')!
  const aspect = (crest.naturalWidth || 1) / (crest.naturalHeight || 1)
  const ch = 600, cw = ch * aspect
  g.drawImage(crest, 256 - cw / 2, 20, cw, ch)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.875).rotateY(PI),
    new THREE.MeshBasicMaterial({ map, transparent: true, color: 0xd8d6d2,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }))
  decal.position.set(0, y0 + 1.55, z1 - .06)
  decal.name = 'Escudo del túnel'
  parent.add(decal)
}

function broadcastCamera({ boxes, bars, shadows }: Batches, x: number, z: number) {
  const yaw = Math.atan2(-x, -z)
  const point = localFrame(x, z, yaw)
  shadows.block([x, floorY + 0.007, z], [1.35, 1.54, 1], 0xffffff, yaw)
  for (let i = 0; i < 3; i++) {
    const angle = i * 2 * PI / 3
    const dx = Math.sin(angle)
    const dz = Math.cos(angle)
    boxes.block(point(dx * 0.5, 0, dz * 0.5), [0.097, 0.076, 0.094], rubber)
    shadows.block(point(dx * 0.5, floorY + 0.008, dz * 0.5), [0.265, 0.23, 1], 0xffffff)
    bars.beam(point(dx * 0.09, 1.086, dz * 0.09), point(dx * 0.33, 0.43, dz * 0.33), 0.088, charcoal)
    bars.beam(point(dx * 0.33, 0.43, dz * 0.33), point(dx * 0.5, floorY, dz * 0.5), 0.058, silver)
  }
  boxes.block(point(0, 1.12, 0), [0.24, 0.16, 0.255], 0x33353b, yaw)
  boxes.block(point(0, 1.341, -0.136), [0.318, 0.29, 0.52], 0x575c62, yaw)
  boxes.block(point(0, 1.372, 0.289), [0.421, 0.38, 0.475], charcoal, yaw)
  boxes.block(point(0, 1.39, 0.53), [0.373, 0.322, 0.023], rubber, yaw)
  boxes.block(point(0, 1.57, 0.372), [0.437, 0.024, 0.573], 0x46484d, yaw)
  bars.beam(point(0, 1.384, 0.54), point(0, 1.384, 0.567), 0.286, 0x243747)
  boxes.block(point(0, 1.56, -0.23), [0.23, 0.19, 0.094], rubber, yaw)
  boxes.block(point(0, 1.661, -0.23), [0.09, 0.023, 0.033], 0xdc1237, yaw)
  boxes.block(point(0, 1.562, -0.279), [0.195, 0.125, 0.012], 0x365047, yaw)
  for (const sign of sides) {
    bars.beam(point(sign * 0.12, 1.23, -0.1), point(sign * 0.21, 1.01, -0.56), 0.025, silver)
    bars.beam(point(sign * 0.21, 1.01, -0.56), point(sign * 0.235, 0.971, -0.716), 0.051, charcoal)
  }
}

export function createPerimeter(scene: THREE.Object3D, crest: HTMLImageElement) {
  const cycle = signCycle(8, 1.1)
  const perimeter = new THREE.Group()
  perimeter.name = 'Perímetro del campo'
  const batches = createBatches()
  addWalkway(perimeter, batches)
  const leds = addBoards(perimeter, batches)
  addTunnel(batches)
  addTunnelCorridor(perimeter, crest)
  for (const sign of sides) {
    addDugout(batches, sign * benchX)
    addCooler(batches, sign * 6.26)
    for (const end of sides) broadcastCamera(batches, sign * 60.23, end * 8.32)
    broadcastCamera(batches, sign * 25.39, 40.95)
  }
  mountBatches(perimeter, batches)
  scene.add(perimeter)
  return {
    setTime(mode: number) {
      leds.color.setScalar([1, 0.93, 0.8][mode] ?? 1)
    },
    // The pitch-side boards rotate through their four 1024 px messages.
    tick(seconds: number) {
      leds.map!.offset.x = cycle.offset(seconds) / 4
      return cycle.moving(seconds)
    },
    wait: cycle.wait,
  }
}
