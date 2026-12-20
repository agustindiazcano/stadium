import * as THREE from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {Seat} from './seats'

type Template = {shell: THREE.BufferGeometry, support: THREE.BufferGeometry}

// glTF can't store the turf shader. Bake it once, with diffuse white light.
// An orthographic view keeps the markings to scale while the slight angle
// makes the alternating mowing directions visible in the albedo.
function bakePitch(renderer: THREE.WebGLRenderer, turf: THREE.Mesh) {
  const w = 2048, h = Math.round(w * 77 / 115)
  const scene = new THREE.Scene()
  scene.add(new THREE.AmbientLight(0xffffff, Math.PI), turf.clone())
  const camera = new THREE.OrthographicCamera(-57.5, 57.5, 38.5 * .8, -38.5 * .8, 1, 300)
  camera.position.set(0, 160, 120)
  camera.lookAt(0, 0, 0)
  const pixels = new Uint8Array(w * h * 4)
  const target = new THREE.WebGLRenderTarget(w, h, {colorSpace: THREE.SRGBColorSpace})
  const previous = renderer.getRenderTarget()
  const alpha = renderer.getClearAlpha()
  try {
    renderer.setRenderTarget(target)
    renderer.setClearAlpha(0)
    renderer.render(scene, camera)
    renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels)
  } finally {
    renderer.setRenderTarget(previous)
    renderer.setClearAlpha(alpha)
    target.dispose()
  }
  const map = new THREE.DataTexture(pixels, w, h)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  return new THREE.MeshStandardMaterial({map, alphaTest: .5})
}

// Separate alpha maps (the goal nets) need to be folded into the base color.
function netTexture(alpha: THREE.Texture) {
  const image = alpha.image as HTMLCanvasElement
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i + 3] = pixels.data[i + 1]
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 255
  }
  ctx.putImageData(pixels, 0, 0)
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

function materialFor(source: THREE.MeshLambertMaterial | THREE.MeshBasicMaterial | THREE.MeshStandardMaterial) {
  const material = new THREE.MeshStandardMaterial({
    color: source.color, side: source.side, vertexColors: source.vertexColors,
    opacity: source.opacity, transparent: source.transparent, alphaTest: source.alphaTest,
    map: source.alphaMap ? netTexture(source.alphaMap) : source.map?.clone() ?? null,
  })
  // The renderer drives the floodlights above white for bloom.
  const {r, g, b} = material.color
  material.color.multiplyScalar(1 / Math.max(1, r, g, b))
  if ('emissive' in source) material.emissive.copy(source.emissive)
  if ('metalness' in source) {
    material.metalness = source.metalness
    material.roughness = source.roughness
  }
  return material
}

// Blender imports EXT_mesh_gpu_instancing transforms but ignores custom
// instance colors. Batch by tint so the mosaics and steelwork survive import.
function byColor<T>(items: T[], tint: (item: T) => number) {
  const groups = new Map<number, T[]>()
  for (const item of items) {
    const key = tint(item)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(item)
  }
  return groups
}

function addSeats(model: THREE.Scene, template: Template, seats: Seat[]) {
  const group = new THREE.Group()
  group.name = 'Butacas'
  const matrix = new THREE.Matrix4()
  const material = new THREE.MeshStandardMaterial({vertexColors: true, side: THREE.DoubleSide, roughness: .62})
  for (const [hex, row] of byColor(seats, seat => seat.color)) {
    const shell = template.shell.clone()
    const colors = shell.getAttribute('color')
    const ink = new THREE.Color(hex)
    for (let i = 0; i < colors.count; i++) {
      colors.setXYZ(i, ink.r * colors.getX(i), ink.g * colors.getY(i), ink.b * colors.getZ(i))
    }
    const mesh = new THREE.InstancedMesh(mergeGeometries([shell, template.support]), material, row.length)
    mesh.name = 'Butacas ' + ink.getHexString()
    row.forEach(({x, y, z, yaw}, i) => mesh.setMatrixAt(i, matrix.makeRotationY(yaw).setPosition(x, y, z)))
    group.add(mesh)
  }
  model.add(group)
}

export async function stadiumGLB(renderer: THREE.WebGLRenderer, stadium: THREE.Group, turf: THREE.Mesh, template: Template, seats: Seat[], name: string) {
  const model = new THREE.Scene()
  model.name = name
  const matrix = new THREE.Matrix4()
  const color = new THREE.Color()
  stadium.updateMatrixWorld()
  stadium.traverseVisible(source => {
    // Skip lights, glow sprites and the patch of procedural grass at the camera.
    if (!(source instanceof THREE.Mesh) || source.geometry instanceof THREE.InstancedBufferGeometry) return
    const material = source === turf ? bakePitch(renderer, turf) : materialFor(source.material)
    material.name = source.name
    if (source instanceof THREE.InstancedMesh) {
      const indices = Array.from({length: source.count}, (_, i) => i)
      const groups = byColor(indices, i => {
        source.getColorAt(i, color)
        return color.getHex()
      })
      for (const [hex, ids] of groups) {
        const tint = material.clone()
        tint.color.multiply(color.setHex(hex))
        const mesh = new THREE.InstancedMesh(source.geometry, tint, ids.length)
        mesh.name = source.name
        ids.forEach((id, i) => {
          source.getMatrixAt(id, matrix)
          mesh.setMatrixAt(i, matrix.premultiply(source.matrixWorld))
        })
        model.add(mesh)
      }
    } else {
      const mesh = new THREE.Mesh(source.geometry, material)
      mesh.name = source.name
      mesh.applyMatrix4(source.matrixWorld)
      model.add(mesh)
    }
  })
  addSeats(model, template, seats)
  const result = await new GLTFExporter().parseAsync(model, {binary: true})
  if (!(result instanceof ArrayBuffer)) throw new Error('Expected a binary glTF')
  return new Blob([result], {type: 'model/gltf-binary'})
}
