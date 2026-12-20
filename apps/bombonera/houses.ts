import * as THREE from 'three'
import type { Barrio } from '../../src/city'
import { random } from '../../src/construction'

type Point = [number, number]
type Vertex = [number, number, number]
type Wall = { point: Point, dx: number, dz: number, length: number, street: boolean }
type Segment = { x: number, z: number, dx: number, dz: number, length: number, width: number }
type Tile = [number, number]

const tileSize = 128
const atlasWidth = 16 * tileSize
const atlasHeight = 4 * tileSize
const solid: Tile = [0, 0]
const plaster: Tile = [1, 0]
const sheetMetal: Tile = [2, 0]
const roof: Tile = [3, 0]
const stripedFabric: Tile = [4, 0]
const streetTypes = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'pedestrian', 'service'])
const masonryColours = [0xc3b59f, 0xb9a697, 0xb18572, 0xb0b3ab, 0xc5bfad, 0xa69c8b, 0xb59c73, 0x9f9b91, 0xb09988]
const paintedColours = [0x376b91, 0xcb9c42, 0x4d8c86, 0xb95749, 0x66899d, 0x8d9b70, 0xb97945, 0x4f718b]
const roofColours = [0x625c55, 0x776e62, 0x635f5b, 0x805f50, 0x69716c, 0x575a5c]

function atlas() {
  function canvas(width = atlasWidth, height = atlasHeight) {
    const result = document.createElement('canvas')
    result.width = width
    result.height = height
    return result.getContext('2d')!
  }
  const paint = canvas(), emission = canvas(atlasWidth / 2, atlasHeight / 2)
  // Emission shares the atlas coordinates and only needs to resolve the panes.
  emission.scale(.5, .5)
  const grain = canvas(tileSize, tileSize)
  const noise = grain.createImageData(tileSize, tileSize)
  const rng = random(705)
  for (let i = 0; i < noise.data.length; i += 4) {
    const tone = rng() < .62 ? 28 : 245
    noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = tone
    noise.data[i + 3] = 6 + rng() * 32
  }
  grain.putImageData(noise, 0, 0)
  emission.fillStyle = '#000'
  emission.fillRect(0, 0, atlasWidth, atlasHeight)
  const ground = 1, upper = 2, lit = 3
  const rect = (x: number, y: number, w: number, h: number, style: string) => {
    paint.fillStyle = style
    paint.fillRect(x, y, w, h)
  }
  function open(x: number, y: number, w: number, h: number, style: number, glowing: boolean) {
    // Rebate, timber or metal frame, slightly blue glass, sill and ironwork.
    rect(x - 5, y - 4, w + 10, h + 8, '#a19786')
    rect(x - 3, y - 3, w + 6, h + 6, style === 1 ? '#6c6053' : '#d9cdb8')
    rect(x, y, w, h, '#282e30')
    rect(x + 2, y + 3, w - 4, h - 5, style === 2 ? '#606864' : '#474e52')
    rect(x + 2, y + 5, w - 4, Math.round(h * .24), '#555e62')
    if (glowing) {
      emission.fillStyle = '#b4b4b4'
      emission.fillRect(x + 2, y + 3, w - 4, h - 5)
    }
    rect(x + w * .5 - 1, y, 2, h, '#353839')
    rect(x, y + h * .53, w, 2, '#383c3c')
    if (glowing) {
      emission.fillStyle = '#252525'
      emission.fillRect(x + w * .5 - 1, y, 2, h)
      emission.fillRect(x, y + h * .53, w, 2)
    }
    if (style === 0) {
      for (let i = .19; i < .95; i += .2) {
        rect(x + w * i, y + h * .2, 1.7, h * .8, '#222929')
        if (glowing) emission.fillRect(x + w * i, y + h * .2, 1.7, h * .8)
      }
      rect(x, y + h * .75, w, 2, '#262b2b')
      if (glowing) emission.fillRect(x, y + h * .75, w, 2)
    }
    rect(x - 5, y + h + 2, w + 10, 2, '#70685f')
    rect(x - 5, y + h, w + 10, 2, '#e2d5bf')
  }
  function door(x: number, y: number, w: number, double: boolean) {
    rect(x - 4, y - 4, w + 8, 132 - y, '#8e8579')
    rect(x, y, w, 128 - y, double ? '#68645e' : '#4b4b47')
    rect(x + 3, y + 3, w - 6, 14, '#30393a')
    rect(x + 3, y + 18, w - 6, 2, '#a6a091')
    rect(x + 4, y + 25, w - 8, 32, double ? '#918777' : '#5b6767')
    if (double) rect(x + w * .5 - 1, y + 21, 2, 108 - y, '#514b43')
    rect(x + w - 9, 97, 4, 3, '#bbaa7f')
  }
  function shutters(x: number, y: number, w: number, h: number) {
    for (const left of [x - 10, x + w + 2]) {
      rect(left, y - 2, 9, h + 1, '#686f66')
      for (let i = y + 2; i < y + h - 1; i += 4) rect(left + 1, i, 7, 1, '#97978a')
      rect(left + 1, y + 26, 7, 2, '#50584f')
    }
  }
  for (let row = 0; row < 4; row++) for (let column = 0; column < 16; column++) {
    if ((row === 0 && column > 4) || (row >= upper && column > 7)) continue
    const x0 = column * tileSize, y0 = row * tileSize
    paint.save()
    paint.translate(x0, y0)
    paint.beginPath()
    paint.rect(0, 0, tileSize, tileSize)
    paint.clip()
    const sheet = row === ground ? column >= 8 : row >= upper ? column >= 4 : column === 2
    rect(0, 0, tileSize, tileSize, column === 0 && row === 0 ? '#fff' : '#ece8df')
    if (row || column) paint.drawImage(grain.canvas, 0, 0)
    if (sheet) {
      // The folds cast narrow vertical shadows even in overcast lighting.
      for (let x = 0; x < tileSize; x += 6) {
        rect(x, 0, 1.2, tileSize, '#bcb6ab')
        rect(x + 1.2, 0, 1.4, tileSize, '#f2ece0')
      }
    }
    if (row === 0 && column === 3) {
      for (let y = 0; y < tileSize; y += 18) {
        rect(0, y, tileSize, 1, '#c8c0b4')
        rect(0, y + 1, tileSize, 1, '#f1ede2')
        for (let x = y % 4 * 9; x < tileSize; x += 36) rect(x, y, 1, 18, '#d6cfc5')
      }
    }
    if (row === 0 && column === 4) {
      for (let x = 0; x < tileSize; x += 20) rect(x, 0, 10, tileSize, '#53615b')
    }
    if (row === ground) {
      emission.save()
      emission.translate(x0, y0)
      rect(0, 103, tileSize, 25, '#8c8273')
      rect(0, 102, tileSize, 2, '#c6bba9')
      rect(0, 121, tileSize, 7, '#766e63')
      const variant = column % 8
      if (variant === 0 || variant === 6) {
        door(variant === 0 ? 41 : 39, variant === 0 ? 38 : 31, variant === 0 ? 46 : 50, variant === 6)
      } else if (variant === 1 || variant === 2 || variant === 7) {
        if (variant === 7) {
          open(26, 47, 30, 45, 0, sheet)
          open(71, 47, 30, 45, 0, sheet)
        } else {
          open(42, 43, 44, 53, variant === 1 ? 0 : 2, variant === 1 && !sheet)
          if (variant === 2) shutters(42, 43, 44, 53)
        }
      } else if (variant === 3) {
        rect(20, 42, 88, 86, '#8c8578')
        rect(23, 46, 82, 82, '#5e5d57')
        for (let y = 48; y < 128; y += 4) rect(24, y, 80, 1, '#8a867a')
        rect(18, 40, 92, 8, '#bbb19e')
      } else if (variant === 4) {
        rect(16, 34, 96, 16, '#a79e8c')
        rect(17, 52, 94, 76, '#544e45')
        open(24, 58, 50, 55, 1, !sheet)
        rect(81, 56, 25, 72, '#353e3d')
        rect(85, 61, 17, 47, '#616863')
      } else {
        door(22, 39, 33, sheet)
        open(72, 48, 32, 47, 0, sheet)
      }
      emission.restore()
    }
    if (row >= upper) {
      // Every upper tile has an unlit and a matching lit version.
      const glow = row === lit
      emission.save()
      emission.translate(x0, y0)
      const variant = column % 4
      if (variant === 3) {
        open(22, 30, 32, 61, 1, glow)
        open(73, 30, 32, 61, 1, glow)
      } else {
        open(variant === 1 ? 34 : 38, variant === 2 ? 32 : 25,
          variant === 1 ? 61 : 52, variant === 2 ? 81 : 67, variant, glow)
      }
      emission.restore()
    }
    paint.restore()
  }
  function texture(context: CanvasRenderingContext2D) {
    const result = new THREE.CanvasTexture(context.canvas)
    result.colorSpace = THREE.SRGBColorSpace
    result.anisotropy = 4
    return result
  }
  return new THREE.MeshLambertMaterial({
    vertexColors: true, map: texture(paint), emissiveMap: texture(emission),
    emissive: 0xffbf78, emissiveIntensity: 0,
  })
}

class Surfaces {
  private position: number[] = []
  private colour: number[] = []
  private uv: number[] = []
  private indices: number[] = []

  private add(points: Vertex[], tint: THREE.Color, tile: Tile, corners: [number, number][]) {
    const index = this.position.length / 3
    for (let i = 0; i < points.length; i++) {
      this.position.push(...points[i])
      this.colour.push(tint.r, tint.g, tint.b)
      const [u, v] = corners[i]
      // Sample inside each cell to protect the edges as the atlas mipmaps.
      this.uv.push((tile[0] * tileSize + 4 + u * (tileSize - 8)) / atlasWidth,
        1 - (tile[1] * tileSize + 4 + v * (tileSize - 8)) / atlasHeight)
    }
    this.indices.push(index, index + 1, index + 2)
    if (points.length === 4) this.indices.push(index, index + 2, index + 3)
  }

  quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex, tint: THREE.Color, tile = solid) {
    this.add([a, b, c, d], tint, tile, [[0, 1], [0, 0], [1, 0], [1, 1]])
  }

  triangle(a: Vertex, b: Vertex, c: Vertex, tint: THREE.Color, tile = solid, textureBounds?: [number, number, number, number]) {
    if (textureBounds) {
      const [x, z, w, d] = textureBounds
      this.add([a, b, c], tint, tile, [a, b, c].map(p => [(p[0] - x) / w, (p[2] - z) / d]))
    } else {
      this.add([a, b, c], tint, tile, [[0, 0], [.5, 1], [1, 0]])
    }
  }

  mesh(material: THREE.MeshLambertMaterial) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colour, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }
}

const cellSize = 30
const cellKey = (x: number, z: number, size: number) => `${Math.floor(x / size)}:${Math.floor(z / size)}`

function streets(roads: Barrio['roads'], buildings: Barrio['buildings']) {
  const cells = new Map<string, Segment[]>()
  const points = buildings.flatMap(b => b.pts)
  const west = Math.min(...points.map(p => p[0])) - 30, east = Math.max(...points.map(p => p[0])) + 30
  const north = Math.min(...points.map(p => p[1])) - 30, south = Math.max(...points.map(p => p[1])) + 30
  for (const road of roads) {
    if (!streetTypes.has(road.c) || road.w < 2.5 || road.b > 0) continue
    for (let i = 1; i < road.pts.length; i++) {
      const [x, z] = road.pts[i - 1], [qx, qz] = road.pts[i]
      const length = Math.hypot(qx - x, qz - z)
      if (length < .1 || Math.max(x, qx) < west || Math.min(x, qx) > east ||
        Math.max(z, qz) < north || Math.min(z, qz) > south) continue
      const segment = { x, z, dx: (qx - x) / length, dz: (qz - z) / length, length, width: road.w }
      for (let ci = Math.floor((Math.min(x, qx) - 24) / cellSize); ci * cellSize <= Math.max(x, qx) + 24; ci++) {
        for (let cj = Math.floor((Math.min(z, qz) - 24) / cellSize); cj * cellSize <= Math.max(z, qz) + 24; cj++) {
          const key = `${ci}:${cj}`
          let items = cells.get(key)
          if (!items) cells.set(key, items = [])
          items.push(segment)
        }
      }
    }
  }
  return cells
}

function facesStreet(p: Point, dx: number, dz: number, length: number, segments: Map<string, Segment[]>) {
  for (const t of [.2, .5, .8]) {
    const x = p[0] + t * length * dx, z = p[1] + t * length * dz
    for (const road of segments.get(cellKey(x, z, cellSize)) ?? []) {
      if (Math.abs(road.dx * dx + road.dz * dz) < .62) continue
      const s = THREE.MathUtils.clamp((x - road.x) * road.dx + (z - road.z) * road.dz, 0, road.length)
      const rx = road.x + s * road.dx - x, rz = road.z + s * road.dz - z
      if (rx * dz - rz * dx > 1.5 && Math.hypot(rx, rz) < road.width * .5 + 8) return true
    }
  }
  return false
}

function at(wall: Wall, along: number, up: number, out = 0): Vertex {
  const { point: [x, z], dx, dz } = wall
  return [x + along * dx + out * dz, up, z + along * dz - out * dx]
}

function wallPanel(mesh: Surfaces, wall: Wall, from: number, to: number, bottom: number, top: number, tint: THREE.Color, tile: Tile) {
  mesh.quad(at(wall, from, bottom), at(wall, from, top), at(wall, to, top), at(wall, to, bottom), tint, tile)
}

function box(mesh: Surfaces, wall: Wall, from: number, to: number, bottom: number, top: number, inside: number, outside: number, tint: THREE.Color, tile = solid) {
  const a = at(wall, from, bottom, outside), b = at(wall, from, top, outside)
  const c = at(wall, to, top, outside), d = at(wall, to, bottom, outside)
  const e = at(wall, from, bottom, inside), f = at(wall, from, top, inside)
  const g = at(wall, to, top, inside), h = at(wall, to, bottom, inside)
  mesh.quad(a, b, c, d, tint, tile)
  mesh.quad(h, g, f, e, tint, tile)
  mesh.quad(e, f, b, a, tint)
  mesh.quad(d, c, g, h, tint)
  mesh.quad(b, f, g, c, tint, tile)
  mesh.quad(e, a, d, h, tint)
}

function balcony(mesh: Surfaces, wall: Wall, from: number, width: number, y: number, tint: THREE.Color) {
  const a = from + width * .18, b = from + width * .82
  const metal = new THREE.Color(0x414341)
  box(mesh, wall, a - .08, b + .08, y, y + .14, -.04, .72, tint)
  box(mesh, wall, a, b, y + .94, y + 1, .66, .73, metal)
  const count = Math.ceil((b - a) / .19)
  for (let i = 0; i <= count; i++) {
    const x = a + (b - a) * i / count
    mesh.quad(at(wall, x - .022, y + .14, .7), at(wall, x - .022, y + .95, .7),
      at(wall, x + .022, y + .95, .7), at(wall, x + .022, y + .14, .7), metal)
  }
  box(mesh, wall, a, a + .05, y + .94, y + 1, 0, .72, metal)
  box(mesh, wall, b - .05, b, y + .94, y + 1, 0, .72, metal)
}

function awning(mesh: Surfaces, wall: Wall, left: number, width: number, y: number, tint: THREE.Color) {
  const a = left + width * .105, b = left + width * .9
  const frame = new THREE.Color(0x686a63)
  mesh.quad(at(wall, a, y - .34, .81), at(wall, a, y, 0), at(wall, b, y, 0), at(wall, b, y - .34, .81), tint, stripedFabric)
  mesh.quad(at(wall, b, y - .355, .81), at(wall, b, y - .015, 0),
    at(wall, a, y - .015, 0), at(wall, a, y - .355, .81), tint, stripedFabric)
  mesh.quad(at(wall, a, y - .47, .81), at(wall, a, y - .345, .81),
    at(wall, b, y - .345, .81), at(wall, b, y - .47, .81), tint, stripedFabric)
  box(mesh, wall, a + .07, a + .104, y - .42, y - .38, .01, .81, frame)
  box(mesh, wall, b - .104, b - .07, y - .42, y - .38, .01, .81, frame)
}

function facade(mesh: Surfaces, wall: Wall, height: number, base: number, rng: () => number) {
  const parcels = wall.street ? Math.max(1, Math.round(wall.length / (8 + rng() * 3))) : 1
  const floors = Math.max(1, Math.round((height - .4) / 3.25))
  const ground = floors === 1 ? height : Math.min(3.6, height * .54)
  const storey = (height - ground) / Math.max(1, floors - 1)
  const tint = new THREE.Color(), trim = new THREE.Color()
  const [x, z] = wall.point
  const stadiumFront = Math.abs(x) < 133 && Math.abs(z) < 107
  for (let i = 0; i < parcels; i++) {
    const from = i * wall.length / parcels, to = (i + 1) * wall.length / parcels
    const sheet = wall.street && rng() < (stadiumFront ? .27 : .2)
    const painted = wall.street && rng() < (stadiumFront ? .58 : .28)
    const colours = painted || sheet ? paintedColours : masonryColours
    tint.setHex(i === 0 && !painted && !sheet ? base : colours[Math.floor(rng() * colours.length)])
    trim.copy(tint).lerp(new THREE.Color(0xb4ab98), .26)
    const modules = Math.max(1, Math.round((to - from) / 3.4))
    const width = (to - from) / modules
    const isDetailed = wall.street && wall.length >= 2.1 && height >= 2.6
    if (!isDetailed) {
      wallPanel(mesh, wall, from, to, -.14, height, tint, sheet ? sheetMetal : plaster)
      continue
    }
    const commercial = rng()
    const entry = modules >= 3 && rng() < .5 ? 1 : 0
    const service = modules > 1 ? modules - 1 : 0
    const doorStyle = rng() < .53 ? 0 : 6
    const windowStart = Math.floor(rng() * 3)
    const cornice = Math.floor(rng() * 4)
    for (let j = 0; j < modules; j++) {
      const left = from + j * width, right = left + width
      let style = [1, 2, 7][(windowStart + j) % 3]
      if (j === entry) style = modules === 1 && width > 2.9 ? 5 : doorStyle
      if (j === service && width > 2.9 && commercial < .21) style = commercial < .14 ? 4 : 3
      wallPanel(mesh, wall, left, right, -.14, ground, tint, [style + (sheet ? 8 : 0), 1])
      if (style === 4) {
        const top = Math.min(ground * .86, 3.18)
        if (commercial < .08) {
          awning(mesh, wall, left, width, top, new THREE.Color(stadiumFront ? 0xc2ac76 : 0x9c886e))
        } else {
          box(mesh, wall, left + width * .11, right - width * .11, top - .08, top + .01, -.04, .48,
            trim.clone().multiplyScalar(.75), sheetMetal)
        }
      }
      const above = Math.floor(rng() * 4) + (sheet ? 4 : 0)
      for (let f = 1; f < floors; f++) {
        const y = ground + (f - 1) * storey
        wallPanel(mesh, wall, left, right, y, y + storey, tint, [above, rng() < .37 ? 3 : 2])
        if (above % 4 === 2 && f === 1 && rng() < .3 && width > 2.65) balcony(mesh, wall, left, width, y + .29, trim)
      }
    }
    if (cornice !== 0 || sheet) {
      const depth = sheet ? .20 : cornice === 2 ? .14 : .09
      box(mesh, wall, from, to, height - (cornice === 3 ? .23 : .12), height + .045, -.14, depth, trim)
      if (cornice === 2 && !sheet) {
        box(mesh, wall, from, to, height - .27, height - .16, -.08, .075, trim.clone().multiplyScalar(.83))
      }
    }
  }
}

function pointDistance(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const t = THREE.MathUtils.clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz), 0, 1)
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)
}

function tank(mesh: Surfaces, point: Point, wall: Wall, height: number) {
  const tint = new THREE.Color(0x505452), lid = new THREE.Color(0x646965)
  const top: Vertex = [point[0], height + 1.64, point[1]]
  const stand = { ...wall, point }
  box(mesh, stand, -.61, .61, height, height + .42, -.58, .58, new THREE.Color(0x938d80))
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5, b = (i + 1) * Math.PI / 5
    const p: Vertex = [point[0] + .56 * Math.cos(a), height + 1.53, point[1] + .56 * Math.sin(a)]
    const q: Vertex = [point[0] + .56 * Math.cos(b), height + 1.53, point[1] + .56 * Math.sin(b)]
    mesh.quad([p[0], height + .42, p[2]], p, q, [q[0], height + .42, q[2]], tint)
    mesh.triangle(p, top, q, lid)
  }
}

function terraceShed(mesh: Surfaces, point: Point, edge: Wall, height: number, tint: THREE.Color) {
  const wall = { ...edge, point }
  const frame = new THREE.Color(0x737065)
  for (const [x, z] of [[-1.44, -.97], [-1.44, .97], [1.44, -.97], [1.44, .97]]) {
    box(mesh, wall, x - .055, x + .055, height, height + 1.83 - z * .15, z - .055, z + .055, frame)
  }
  // A single sheet slopes toward the open terrace, independent of the slab below.
  const a = at(wall, -1.6, height + 1.66, 1.15), b = at(wall, -1.6, height + 2, -1.15)
  const c = at(wall, 1.6, height + 2, -1.15), d = at(wall, 1.6, height + 1.66, 1.15)
  mesh.quad(a, b, c, d, tint, sheetMetal)
  mesh.quad(d, c, b, a, frame)
}

function buildHouse(mesh: Surfaces, points: Point[], height: number, walls: Wall[], rng: () => number) {
  const base = masonryColours[Math.floor(rng() * masonryColours.length)]
  for (const wall of walls) facade(mesh, wall, height, base, rng)

  const xs = points.map(p => p[0]), zs = points.map(p => p[1])
  const x = Math.min(...xs), z = Math.min(...zs)
  const bounds: [number, number, number, number] = [x, z, Math.max(...xs) - x, Math.max(...zs) - z]
  const colour = new THREE.Color(roofColours[Math.floor(rng() * roofColours.length)])
  if (rng() < .61) {
    const trim = colour.clone().lerp(new THREE.Color(base), .35)
    const top = height + .3 + rng() * .24
    for (const wall of walls) {
      if (wall.length > .45) box(mesh, wall, .025, wall.length - .025, height - .015, top, -.175, -.025, trim)
    }
  }
  const supports = rng() < .36 && height >= 3.5
  let fixture: Point | undefined
  let clearance = 1.35
  const triangles = THREE.ShapeUtils.triangulateShape(points.map(p => new THREE.Vector2(...p)), [])
  for (const [i, j, k] of triangles) {
    const a = points[i], b = points[j], c = points[k]
    const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0
    const p: Vertex = [a[0], height, a[1]], q: Vertex = [b[0], height, b[1]], r: Vertex = [c[0], height, c[1]]
    mesh.triangle(p, up ? q : r, up ? r : q, colour, roof, bounds)
    mesh.triangle([p[0], -.14, p[2]], [up ? r[0] : q[0], -.14, up ? r[2] : q[2]],
      [up ? q[0] : r[0], -.14, up ? q[2] : r[2]], colour)
    if (supports) {
      const centre: Point = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]
      const gap = Math.min(...points.map((point, index) => pointDistance(centre, point, points[(index + 1) % points.length])))
      if (gap > clearance) {
        clearance = gap
        fixture = centre
      }
    }
  }
  if (fixture) {
    const style = rng()
    if (style < .29 && clearance >= 2.1) {
      terraceShed(mesh, fixture, walls[0], height, colour.clone().lerp(new THREE.Color(0x9eaaa6), .45))
    } else if (style < .43) {
      const wall = { ...walls[0], point: fixture }
      box(mesh, wall, -1, 1, height, height + 1.75, -.8, .8, colour.clone().lerp(new THREE.Color(0xc6bda9), .57), plaster)
      box(mesh, wall, -1.08, 1.08, height + 1.75, height + 1.84, -.88, .88, colour)
    } else {
      tank(mesh, fixture, walls[0], height)
    }
  }
}

export function buildHouses(buildings: Barrio['buildings'], roads: Barrio['roads']) {
  const group = new THREE.Group()
  group.name = 'La Boca · Fachadas y azoteas'
  if (buildings.length === 0) return { group, setTime: (_mode: number) => {} }
  const streetGrid = streets(roads, buildings)
  const chunks = new Map<string, Surfaces>()
  for (const building of buildings) {
    let points = building.pts.filter((p, i, pts) => Math.hypot(p[0] - pts[(i + 1) % pts.length][0],
      p[1] - pts[(i + 1) % pts.length][1]) >= .02)
    if (points.length < 3) continue
    const area = THREE.ShapeUtils.area(points.map(p => new THREE.Vector2(...p)))
    if (Math.abs(area) < .01) continue
    if (area < 0) points = points.reverse()
    const [x, z] = points[0]
    const rng = random(Math.imul(Math.round(x * 100), 73856093) ^ Math.imul(Math.round(z * 100), 19349663))
    const height = building.h > 0 ? building.h : building.k === 'apartments' ? 9.6 : rng() < .72 ? 3.7 + rng() * .85 : 6.6 + rng() * 1.15
    const walls = points.map((p, i) => {
      const [qx, qz] = points[(i + 1) % points.length]
      const length = Math.hypot(qx - p[0], qz - p[1])
      const dx = (qx - p[0]) / length, dz = (qz - p[1]) / length
      return { point: p, dx, dz, length, street: facesStreet(p, dx, dz, length, streetGrid) }
    })
    const key = cellKey(x, z, 160)
    let mesh = chunks.get(key)
    if (!mesh) chunks.set(key, mesh = new Surfaces())
    buildHouse(mesh, points, height, walls, rng)
  }
  const material = atlas()
  for (const surfaces of chunks.values()) group.add(surfaces.mesh(material))
  return { group, setTime: (mode: number) => { material.emissiveIntensity = [0, .36, 1.05][mode] ?? 0 } }
}
