import * as THREE from 'three'
import type { Point } from './bowl'

export function texture(width: number, height: number, paint: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 8
  return map
}

export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Light painted concrete: a small 256 px tile of fine grain and a few soft
// stains (64 KB of texels). A cheap world-space tint, sampled from the same
// tile at a large scale, hides the 3 m repeat across the bowl.
export function concreteMaterial() {
  const noise = random(1913)
  const size = 256
  const map = texture(size, size, ctx => {
    const pixels = ctx.createImageData(size, size)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const v = 238 + noise() * 16 - noise() * 14
      pixels.data.set([v, v, v * .988, 255], i)
    }
    ctx.putImageData(pixels, 0, 0)
    for (let i = 0; i < 14; i++) {
      const x = noise() * size, y = noise() * size, r = 12 + noise() * 40
      const stain = ctx.createRadialGradient(x, y, 0, x, y, r)
      stain.addColorStop(0, noise() < .6 ? 'rgba(80,76,68,.06)' : 'rgba(255,255,255,.06)')
      stain.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = stain
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    // Formwork joint along one edge of the tile.
    ctx.fillStyle = 'rgba(40,40,38,.1)'
    ctx.fillRect(0, 0, 1, size)
  })
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map })
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 concretePoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nconcretePoint = (modelMatrix * vec4(position, 1.0)).xyz;')
    shader.fragmentShader = 'varying vec3 concretePoint;\n' + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      #include <map_fragment>
      float macro = texture2D(map, concretePoint.xz / 61.0 + concretePoint.y / 97.0).r;
      float macro2 = texture2D(map, concretePoint.zx / 23.0 + 0.37).g;
      diffuseColor.rgb *= 0.78 + 0.13 * macro + 0.04 * macro2;
    `)
  }
  return material
}

type UV = [number, number, number, number]

// Faces with the same material share one draw call. Each edge can have its
// own brightness to approximate occlusion under ledges and between rows.
export class Surfaces {
  private vertices: number[] = []
  private colors: number[] = []
  private uv: number[] = []
  private triangles: number[] = []
  private color = new THREE.Color()

  quad(a: Point, b: Point, c: Point, d: Point, tint: number, front = 1, back = front, uv?: UV) {
    const start = this.vertices.length / 3
    this.vertices.push(...a, ...b, ...c, ...d)
    this.triangles.push(start, start+1, start+2, start, start+2, start+3)
    const {r,g,b:blue} = this.color.setHex(tint)
    for (const shade of [front,front,back,back]) this.colors.push(r*shade,g*shade,blue*shade)
    if (uv) {
      const [u,v,s,t] = uv
      this.uv.push(u,v,s,v,s,t,u,t)
    } else {
      for (const [x,y,z] of [a,b,c,d]) this.uv.push((x + y * .7) / 3, (z + y * .8) / 3)
    }
  }

  mount(parent: THREE.Object3D, name: string, material: THREE.Material) {
    const geo = new THREE.BufferGeometry()
    geo.setIndex(this.triangles)
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, material)
    mesh.name = name
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
}

const yAxis = new THREE.Vector3(0,1,0)

export class Frames {
  private transforms: THREE.Matrix4[] = []
  private tints: number[] = []

  beam(a: Point, b: Point, size: number, color: number, thickness = size) {
    const from = new THREE.Vector3(...a)
    const to = new THREE.Vector3(...b)
    const dir = to.clone().sub(from)
    const scale = new THREE.Vector3(size, dir.length(), thickness)
    const rotation = new THREE.Quaternion().setFromUnitVectors(yAxis,dir.normalize())
    this.transforms.push(new THREE.Matrix4().compose(from.lerp(to,.5), rotation, scale))
    this.tints.push(color)
  }

  block(center: Point, size: Point, color: number, angle = 0, pitch = 0) {
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, angle, 0, 'YXZ'))
    this.transforms.push(new THREE.Matrix4().compose(new THREE.Vector3(...center), rotation, new THREE.Vector3(...size)))
    this.tints.push(color)
  }

  mount(parent: THREE.Object3D, name: string, material: THREE.Material, shape: THREE.BufferGeometry = new THREE.BoxGeometry()) {
    const instances = new THREE.InstancedMesh(shape, material, this.transforms.length)
    const color = new THREE.Color()
    this.transforms.forEach((matrix, index) => {
      instances.setMatrixAt(index, matrix)
      instances.setColorAt(index, color.setHex(this.tints[index]))
    })
    instances.name = name
    instances.receiveShadow = true
    parent.add(instances)
    return instances
  }
}

// Street signs share one small atlas. Extruded walls use vertex colours,
// keeping the crisp typography separate from the concrete grain.
export class Signs {
  private sheet = new Surfaces()
  private labels: string[] = []
  constructor(private background:string, private ink:string, private accent:string) {}

  add(a:Point,b:Point,height:number,label:string) {
    if (!this.labels.includes(label)) this.labels.push(label)
    const i=this.labels.indexOf(label)
    if(i>=32) throw new Error('Sign atlas full')
    const u=i%4/4, v=1-(Math.floor(i/4)+1)/8
    this.sheet.quad(a,b,[b[0],b[1]+height,b[2]],[a[0],a[1]+height,a[2]],0xffffff,1,1,[u,v,u+.25,v+.125])
  }

  mount(group:THREE.Group, crest:HTMLImageElement) {
    const map=texture(2048,1024,g=>{
      this.labels.forEach((name,i)=>{
        const x=(i%4)*512,y=Math.floor(i/4)*128
        g.fillStyle=this.background
        g.fillRect(x,y,512,128)
        g.fillStyle=this.accent
        g.fillRect(x+10,y+10,7,108)
        g.drawImage(crest,x+39,y+15,82,98)
        g.textAlign='left'
        g.textBaseline='middle'
        g.font='700 65px "Barlow Condensed",sans-serif'
        g.fillStyle=this.ink
        g.fillText(name,x+146,y+65,340)
      })
    })
    return this.sheet.mount(group,'Accesos exteriores',new THREE.MeshLambertMaterial({map,side:THREE.DoubleSide}))
  }
}
