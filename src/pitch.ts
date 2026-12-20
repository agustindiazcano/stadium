import {site} from '@ground/identity'
import * as THREE from 'three'
import { ParametricGeometry } from 'three/addons/geometries/ParametricGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Coordinates in metres. The white paint runs inside the 105 × 68 m rectangle.
const lineWidth = 0.11
const halfLength = 52.5 - lineWidth / 2
const halfWidth = 34 - lineWidth / 2
const postCentre = 3.66 + lineWidth / 2
const crossbar = 2.44 + lineWidth / 2
const sides = [-1, 1]

function grassNoise() {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  let seed = 1901
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    pixels[i] = seed >>> 24
  }
  const texture = new THREE.DataTexture(pixels, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function belgranoSignage() {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = ctx.strokeStyle = 'white'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 53px Arial, sans-serif'
  ctx.fillText('Vivir y jugar con Grandeza', 2048, 69, 900)
  for (const x of [375, 3721]) {
    ctx.font = '900 64px Arial, sans-serif'
    ctx.fillText('Mâs', x - 116, 70, 114)
    ctx.font = '900 32px Arial, sans-serif'
    ctx.fillText('MONUMENTAL', x + 58, 78, 220)
    ctx.beginPath()
    ctx.moveTo(x - 46, 53)
    ctx.bezierCurveTo(x + 10, 34, x + 103, 34, x + 161, 53)
    ctx.lineWidth = 6
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.anisotropy = 8
  return texture
}

// Paint and grass share a surface. Filtering the lines in screen space keeps
// the markings readable from the upper tier without z-fighting at pitch level.
const grassShader = /* glsl */ `
  varying vec2 fieldPoint;
  uniform sampler2D turfNoise;
  uniform sampler2D perimeterSigns;
  uniform sampler2D pitchCrest;
  uniform sampler2D pitchWords;

  float paint(float distanceToLine, float radius) {
    float blur = max(0.001, 0.55 * fwidth(distanceToLine));
    float width = radius + min(0.032, 0.16 * blur);
    return clamp((width + blur - abs(distanceToLine)) / (2.0 * blur), 0.0, min(1.0, width / blur));
  }

  float fieldMarkings(vec2 p) {
    vec2 q = abs(p);
    vec2 edge = q - vec2(52.445, 33.945);
    float centre = length(p);
    float penalty = length(vec2(q.x - 41.5, p.y));
    float marks = paint(max(edge.x, edge.y), 0.055);
    marks = max(marks, paint(p.x, 0.055) * step(edge.y, 0.0));
    marks = max(marks, paint(centre - 9.095, 0.055));
    marks = max(marks, paint(min(centre, penalty), 0.112));
    float area = paint(max(36.055 - q.x, q.y - 20.105), 0.055);
    area = max(area, paint(max(47.055 - q.x, q.y - 9.105), 0.055));
    marks = max(marks, area * step(edge.x, 0.0));
    marks = max(marks, paint(penalty - 9.095, 0.055) * step(q.x, 36.055));
    float corners = paint(length(edge) - 0.945, 0.055);
    marks = max(marks, corners * step(max(edge.x, edge.y), 0.0));
    float tick = paint(edge.x + 10.15, 0.055) * step(abs(edge.y - 0.33), 0.13);
    tick = max(tick, paint(edge.y + 10.15, 0.055) * step(abs(edge.x - 0.33), 0.13));
    return max(marks, tick);
  }

  float contactShadows(vec2 q) {
    vec2 post = q - vec2(52.445, 3.715);
    float frame = length(vec2(post.y, post.x - clamp(post.x, 0.0, 2.73)));
    frame = min(frame, length(vec2(post.x - 2.73, max(post.y, 0.0))));
    float foot = min(length(post), length(q - vec2(52.445, 33.945)));
    foot = min(foot, length(q - vec2(55.65, 4.10)));
    float edge = min(57.5 - q.x, 38.5 - q.y);
    return (1.0 - 0.35 * exp(-12.0 * frame)) * (1.0 - 0.55 * exp(-5.8 * foot))
      * (1.0 - 0.19 * exp(-edge * 2.7));
  }

  float projectedRod(vec2 p, vec2 base, vec2 extension, float radius, float blur) {
    vec2 delta = p - base;
    float along = clamp(dot(delta, extension) / max(0.0001, dot(extension, extension)), 0.0, 1.0);
    float distanceToRod = length(delta - extension * along);
    return smoothstep(-blur, blur, radius - distanceToRod) * min(1.0, radius / blur);
  }

  // With shadow maps disabled on mobile, project the goal frame and flags
  // directly onto the ground using the current light direction.
  float pitchShadow(vec2 p) {
    #if NUM_DIR_LIGHTS > 0 && NUM_DIR_LIGHT_SHADOWS == 0
      vec3 sun = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
      vec2 stepXZ = -sun.xz / max(sun.y, 0.22);
      float blur = 0.023 + min(0.18, 0.24 * length(fwidth(p)));
      if (abs(p.x) < 40.0 || sun.y <= 0.0) return 1.0;
      vec2 relative = p - vec2(sign(p.x) * 52.445, 0.0);
      float shade = 0.0;
      if (abs(p.y) < 16.0) {
        vec2 left = vec2(0.0, -3.715);
        vec2 right = vec2(0.0, 3.715);
        vec2 offset = stepXZ * 2.495;
        shade = projectedRod(relative, left, offset, 0.055, blur);
        shade = max(shade, projectedRod(relative, right, offset, 0.055, blur));
        shade = max(shade, projectedRod(relative, left + offset, right - left, 0.055, blur + 0.024));
        vec2 rear = vec2(sign(p.x) * 3.205, sign(p.y) * 4.1);
        shade = max(shade, projectedRod(relative, rear, stepXZ * 2.65, 0.026, blur));
      } else if (abs(p.y) > 25.0) {
        vec2 flag = vec2(0.0, sign(p.y) * 33.945);
        shade = projectedRod(relative, flag, stepXZ * 1.57, 0.018, blur);
        shade = max(shade, projectedRod(relative, flag + stepXZ * 1.31, vec2(-0.34, 0.17), 0.09, blur + 0.05));
      }
      return 1.0 - shade * min(0.56, 0.34 * sun.y * directionalLights[0].color.r);
    #else
      return 1.0;
    #endif
  }

  vec3 pitchColour(vec2 p) {
    vec2 q = abs(p);
    vec3 broad = texture2D(turfNoise, p / 780.0 + 0.26).rgb - 0.5;
    vec3 clumps = texture2D(turfNoise, p / 95.0 + 0.76).rgb - 0.5;
    vec3 speckle = texture2D(turfNoise, p / 16.5).rgb - 0.5;
    vec3 blades = texture2D(turfNoise, p * vec2(0.85, 0.37)).rgb - 0.5;
    vec3 tufts = texture2D(turfNoise, p * vec2(0.12, 0.24) + 0.004 * blades.xy).rgb - 0.5;
    float tractor = texture2D(turfNoise, p * vec2(0.034, 0.001)).a - 0.5;
    // Six 6 m passes, followed by three 5.5 m passes per half.
    float pass = sign(p.x) * (min(q.x, 36.0)/6.0 + max(0.0, q.x - 36.0)/5.5);
    float band = sin(PI * pass + 0.014 * clumps.x + 0.011 * speckle.g);
    // Mowed blades lean along the direction of travel (±z): a band looks light
    // when the blades lean away from the eye, so the stripes swap with the
    // stand you are in and fade when looking along them.
    vec3 toEye = normalize(cameraPosition - vec3(p.x, 0.0, p.y));
    float lean = toEye.z / max(0.05, length(toEye.xz));
    // Continuous through zero: a hard sign() flip drew a seam on the turf
    // along the line under the camera.
    float facing = clamp(lean / 0.7, -1.0, 1.0);
    facing *= mix(0.42, 1.0, smoothstep(0.05, 0.7, abs(lean)));
    float stripe = 0.5 + 0.5 * facing * (2.0 * smoothstep(-0.09, 0.09, band) - 1.0);
    float lateral = smoothstep(-0.26, 0.26, sin(PI * p.y / 5.67));
    float border = max(q.x - 54.3, q.y - 35.65);
    float apron = smoothstep(-0.03, 0.03, border);
    // Hybrid ryegrass: a deep, slightly olive green rather than a pure hue.
    // Linear values; the light band is the same grass seen with the grain.
    vec3 lawn = mix(vec3(0.052, 0.13, 0.032), vec3(0.09, 0.19, 0.05), stripe);
    lawn *= 0.96 + 0.08 * lateral + 0.071 * tractor;
    lawn = mix(lawn, vec3(0.037, 0.136, 0.048), apron);
    lawn *= 1.0 + 0.12 * broad.r + 0.09 * clumps.g + 0.14 * speckle.r;
    lawn += vec3(0.015, 0.012, -0.006) * (broad.b + clumps.r + speckle.b);
    // Per time of day: darker grass by day and dusk; the paint is untouched.
    lawn *= turfGain;

    vec2 mouth = vec2((q.x - 51.2) * 0.65, q.y * 0.37);
    float wear = 0.38 * exp(-dot(mouth, mouth));
    wear += 0.35 * exp(-length(vec2(q.x - 41.5, q.y)) * 2.0);
    wear += 0.15 * exp(-length(p) * 1.6);
    wear += 0.1 * exp(-abs(q.y - 34.0) * 2.0);
    lawn = mix(lawn, vec3(0.31, 0.215, 0.088), wear * (0.84 + clumps.b + speckle.g));
    // Low sun or floodlights skimming the turf give it a pale sheen.
    float grazing = pow(1.0 - clamp(toEye.y, 0.0, 1.0), 4.0);
    lawn = mix(lawn, lawn * 1.15 + vec3(0.008, 0.012, 0.016), grazing * 0.25);
    // The sign strip is 4096 × 128 and is stretched over the whole turf, so from
    // above the GPU picks a 1-texel-tall mip that averages all the lettering
    // and paints the grass white. Mask it to its band and take gradients only
    // along the strip.
    vec2 signUv = vec2(0.5 - p.x / 115.0, (p.y + 38.5) / 2.85);
    float signBand = step(0.0, signUv.y) * step(signUv.y, 1.0) * step(abs(signUv.x - 0.5), 0.5);
    float sponsor = signBand * textureGrad(perimeterSigns, signUv,
      vec2(dFdx(signUv.x), 0.0), vec2(dFdy(signUv.x), 0.0)).a;
    float pigment = max(fieldMarkings(p + 0.014 * blades.xy), 0.79 * sponsor);
    vec3 painted = mix(lawn, vec3(0.89, 0.91, 0.82), pigment * (0.96 + 0.075 * speckle.y));
    // Painted crest in the centre circle and wordmarks behind both goals.
    vec2 crestUv = vec2(p.x, -p.y) / 15.0 + 0.5;
    vec4 crestInk = texture2D(pitchCrest, clamp(crestUv, 0.0, 1.0));
    crestInk.a *= step(abs(crestUv.x - 0.5), 0.5) * step(abs(crestUv.y - 0.5), 0.5);
    vec2 wordUv = vec2(sign(p.x) * p.y / 26.0 + 0.5, (q.x - 55.15) / 2.4 + 0.5);
    vec4 wordInk = texture2D(pitchWords, clamp(wordUv, 0.0, 1.0));
    wordInk.a *= step(abs(wordUv.x - 0.5), 0.5) * step(abs(wordUv.y - 0.5), 0.5);
    float grain = 0.88 + 0.12 * speckle.y + 0.1 * blades.g;
    painted = mix(painted, crestInk.rgb * (lawn * 2.2 + 0.32) * grain, crestInk.a * 0.82);
    painted = mix(painted, wordInk.rgb * (lawn * 2.2 + 0.32) * grain, wordInk.a * 0.8);
    painted *= 1.0 + 0.32 * blades.r + 0.1 * blades.b + 0.2 * tufts.g;
    return painted * contactShadows(q) * pitchShadow(p);
  }
`

// Paint stencils for the turf, in linear colour with alpha as paint coverage.
function crestStencil(crest: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const g = canvas.getContext('2d')!
  const aspect = (crest.naturalWidth || 1) / (crest.naturalHeight || 1)
  const h = 900, w = h * aspect
  g.drawImage(crest, 512 - w / 2, 512 - h / 2, w, h)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function wordStencil() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 190
  const g = canvas.getContext('2d')!
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#f4f2ea'
  g.font = '900 150px "Barlow Condensed", Arial, sans-serif'
  g.fillText(site.turfWord, 1024, 100, 1960)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function createTurf(crest: HTMLImageElement) {
  const noise = grassNoise()
  const signs = site.paintedCrest ? belgranoSignage() : new THREE.CanvasTexture(document.createElement('canvas'))
  const crestPaint = site.paintedCrest ? crestStencil(crest) : new THREE.CanvasTexture(document.createElement('canvas'))
  const words = wordStencil()
  const material = new THREE.MeshLambertMaterial()
  const gain = new THREE.Color(1, 1, 1)
  material.userData.turfGain = gain
  material.onBeforeCompile = shader => {
    shader.uniforms.turfNoise = { value: noise }
    shader.uniforms.turfGain = { value: gain }
    shader.uniforms.perimeterSigns = { value: signs }
    shader.uniforms.pitchCrest = { value: crestPaint }
    shader.uniforms.pitchWords = { value: words }
    shader.vertexShader = 'varying vec2 fieldPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nfieldPoint = position.xz;'
    )
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 turfGain;\n' + grassShader + '\nvoid main() {')
      .replace('#include <map_fragment>', /* glsl */`
        // Derivatives first: discarding before pitchColour() would leave
        // helper pixels undefined and break the fwidth-based line filtering.
        diffuseColor.rgb *= pitchColour(fieldPoint);
        vec2 cornerGap = max(abs(fieldPoint) - vec2(55.5, 36.5), 0.0);
        if (length(cornerGap) > 2.0) discard;`)
  }
  material.addEventListener('dispose', () => {
    noise.dispose()
    signs.dispose()
    crestPaint.dispose()
    words.dispose()
  })
  // A fine grid instead of the few long earcut slivers of a ShapeGeometry: those
  // interpolated fieldPoint badly and showed up as a pale triangle from above.
  // The 2 m rounding of the 115 × 77 m outline is cut in the fragment shader.
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(115, 77, 46, 31).rotateX(-Math.PI / 2), material)
  grass.name = 'Césped · ' + site.name
  grass.receiveShadow = true
  return grass
}

function netMaterial() {
  // A single repeating square of woven netting. Mipmaps average the thin
  // threads as they become sub-pixel in distant seats.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'black'
  ctx.fillRect(0, 0, 128, 128)
  ctx.strokeStyle = ctx.fillStyle = 'white'
  ctx.lineWidth = 6
  ctx.strokeRect(0, 0, 128, 128)
  for (const x of [0, 128]) {
    for (const y of [0, 128]) {
      ctx.beginPath()
      ctx.arc(x, y, 5, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  const material = new THREE.MeshLambertMaterial({
    alphaMap: map, emissive: 0x777d81, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
  })
  return material
}

function setColour(geometry: THREE.BufferGeometry, hex: number) {
  const colour = new THREE.Color(hex)
  const colours = new Float32Array(3 * geometry.getAttribute('position').count)
  for (let i = 0; i < colours.length; i += 3) colour.toArray(colours, i)
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3))
}

type Point = [number, number, number]

function cylinder(from: Point, to: Point, radius: number, colour = 0xffffff) {
  const start = new THREE.Vector3(...from)
  const end = new THREE.Vector3(...to)
  const centre = start.clone().lerp(end, 0.5)
  const axis = end.sub(start)
  const geometry = new THREE.CylinderGeometry(radius, radius, axis.length(), radius > 0.03 ? 16 : 8)
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()))
  geometry.translate(centre.x, centre.y, centre.z)
  setColour(geometry, colour)
  const radii = new Float32Array(geometry.getAttribute('position').count).fill(radius)
  geometry.setAttribute('rodRadius', new THREE.BufferAttribute(radii, 1))
  return geometry
}

function frameMaterial() {
  // At long distances the crossbar would be narrower than one pixel and
  // break up into dots. Enlarge only the sub-pixel rods, up to a fixed cap.
  const material = new THREE.MeshLambertMaterial({ vertexColors: true })
  const viewport = new THREE.Vector4()
  material.onBeforeRender = renderer => renderer.getCurrentViewport(viewport)
  material.onBeforeCompile = shader => {
    shader.uniforms.pitchViewport = { value: viewport }
    shader.vertexShader = 'attribute float rodRadius;\nuniform vec4 pitchViewport;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        float depth = -(modelViewMatrix * vec4(position, 1.0)).z;
        float scale = depth / (projectionMatrix[1][1] * max(1.0, pitchViewport.w));
        float pixels = mix(0.72, 1.55, smoothstep(0.012, 0.055, rodRadius));
        transformed += normal * clamp(scale * pixels - rodRadius, 0.0, rodRadius * 1.7);
      `)
  }
  return material
}

function buildGoal(end: number, frame: THREE.BufferGeometry[], net: THREE.BufferGeometry[]) {
  const front = end * halfLength
  const rear = end * (halfLength + 2.73)
  frame.push(cylinder([front, crossbar, -3.77], [front, crossbar, 3.77], lineWidth / 2))
  frame.push(cylinder([rear, 0.023, -postCentre], [rear, 0.023, postCentre], 0.023))
  for (const side of sides) {
    const z = side * postCentre
    frame.push(cylinder([front, 0, z], [front, crossbar, z], lineWidth / 2))
    frame.push(cylinder([front, 0.023, z], [rear, 0.023, z], 0.023))
    const anchor: Point = [end * 55.65, 2.65, side * 4.1]
    frame.push(cylinder([anchor[0], 0, anchor[2]], anchor, 0.026, 0x37424a))
    frame.push(cylinder(anchor, [end * (halfLength + 2.34), 2.46, z], 0.009, 0xdce2e4))
  }

  // Common parametric edges keep the hanging panels joined at every seam.
  function surface(depth: number, height: number, across: number, output: THREE.Vector3) {
    const bow = 4 * across * (1 - across)
    const sag = 4 * depth * (1 - depth)
    const reach = 2.73 - 0.39 * height + 0.13 * bow * Math.sin(Math.PI * height)
    const top = crossbar - 0.035 * depth - 0.12 * depth * bow - 0.1 * sag
    const width = postCentre + 0.065 * sag * Math.sin(Math.PI * height)
    output.set(end * (halfLength + depth * reach), height * top, (2 * across - 1) * width)
  }
  function panel(columns: number, rows: number, point: (u: number, v: number, out: THREE.Vector3) => void) {
    const geometry = new ParametricGeometry(point, 16, 12)
    const uv = geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * columns, uv.getY(i) * rows)
    net.push(geometry)
  }
  panel(62, 21, (u, v, out) => surface(1, v, u, out))
  panel(62, 20, (u, v, out) => surface(v, 1, u, out))
  for (const edge of [0, 1]) panel(20, 21, (u, v, out) => surface(u, v, edge, out))
}

function buildFlag(x: number, z: number, frame: THREE.BufferGeometry[], flags: THREE.BufferGeometry[]) {
  frame.push(cylinder([x, 0, z], [x, 1.57, z], 0.018))
  frame.push(cylinder([x, 0, z], [x, 0.08, z], 0.025, 0x606466))
  for (const part of sides) {
    const fabric = new ParametricGeometry((u, v, out) => {
      const fold = Math.sin(7.1 * u + v * 0.5) * u
      out.set(x - 0.39 * u, 1.31 + (1 - u) * v * 0.225 * part - 0.104 * u, z + 0.17 * u + 0.078 * fold)
    }, 14, 4)
    setColour(fabric, site.flag[part===1 ? 1 : 0])
    flags.push(fabric)
  }
}

// A procedural tuft: five to seven tapered, slightly curved blades, darker at
// the root. Alpha is cut out with alphaTest, so no sorting is needed.
function tuftTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const g = canvas.getContext('2d')!
  const noise = (() => { let s = 77; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 })()
  for (let i = 0; i < 7; i++) {
    const x = 18 + noise() * 92, lean = (noise() - .5) * 46, top = 8 + noise() * 40, w = 4 + noise() * 4
    const shade = g.createLinearGradient(0, 128, 0, top)
    shade.addColorStop(0, '#7d9a5c')
    shade.addColorStop(1, noise() < .5 ? '#b9d38f' : '#a6c47d')
    g.fillStyle = shade
    g.beginPath()
    g.moveTo(x - w / 2, 128)
    g.quadraticCurveTo(x + lean * .3, (128 + top) / 2, x + lean, top)
    g.quadraticCurveTo(x + lean * .3 + w * .2, (128 + top) / 2, x + w / 2, 128)
    g.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

// Instanced grass cards around the camera, for the pitch-side and front-row
// views. The patch follows the camera snapped to the grid and every tuft's
// jitter, size and heading come from a hash of its world cell, so tufts stay
// put as you move. Nothing is updated on the CPU except the patch centre.
function grassCards(lite: boolean) {
  const spacing = lite ? .1 : .065
  const radius = 7.5
  const n = Math.ceil(2 * radius / spacing)
  const cells = new Float32Array(n * n * 2)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    cells.set([(i - n / 2) * spacing, (j - n / 2) * spacing], (i * n + j) * 2)
  }
  const card = new THREE.PlaneGeometry(.1, .07).translate(0, .035, 0)
  const cross = mergeGeometries([card, card.clone().rotateY(Math.PI / 2)])
  // Light the blades like the turf beneath them.
  const normals = cross.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0)
  const geometry = new THREE.InstancedBufferGeometry().copy(cross as unknown as THREE.InstancedBufferGeometry)
  geometry.instanceCount = n * n
  geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(cells, 2))
  const centre = { value: new THREE.Vector2() }
  const material = new THREE.MeshLambertMaterial({ map: tuftTexture(), alphaTest: .5, side: THREE.DoubleSide })
  material.onBeforeCompile = shader => {
    shader.uniforms.grassCentre = centre
    shader.vertexShader = 'attribute vec2 cell;\nuniform vec2 grassCentre;\nvarying float grassStripe;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
        vec2 id = floor((grassCentre + cell) / ${spacing.toFixed(3)} + 0.5);
        float h1 = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
        float h2 = fract(sin(dot(id, vec2(39.3468, 11.135))) * 24634.6345);
        vec2 base = (id + vec2(h1, h2) - 0.5) * ${spacing.toFixed(3)};
        float fade = smoothstep(${radius.toFixed(1)}, ${(radius * .55).toFixed(2)}, distance(base, cameraPosition.xz));
        fade *= step(abs(base.x), 54.4) * step(abs(base.y), 35.4);
        float turn = h1 * 6.2832;
        vec3 transformed = position * vec3(0.8 + 0.5 * h2, (0.65 + 0.7 * h1) * fade, 1.0);
        transformed.xz = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * transformed.xz + base;
        float q = abs(base.x);
        float pass = sign(base.x) * (min(q, 36.0) / 6.0 + max(0.0, q - 36.0) / 5.5);
        grassStripe = smoothstep(-0.2, 0.2, sin(3.14159265 * pass));
      `)
    shader.fragmentShader = 'varying float grassStripe;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */`
        #include <map_fragment>
        diffuseColor.rgb *= mix(vec3(0.36, 0.42, 0.33), vec3(0.5, 0.55, 0.44), grassStripe);
      `)
      // Both faces of a card are lit as the ground they grow from: without
      // this, back faces flip the normal downwards and read as dark specks.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Matas de césped'
  mesh.frustumCulled = false
  return {
    mesh,
    update(camera: THREE.Vector3, enabled = true) {
      // Only when the camera is low and within reach of the turf: otherwise
      // every tuft would fade to nothing but still cost vertex work.
      const outside = Math.hypot(Math.max(0, Math.abs(camera.x) - 54.4), Math.max(0, Math.abs(camera.z) - 35.4))
      mesh.visible = enabled && camera.y < 14 && outside < radius
      centre.value.set(Math.round(camera.x / spacing) * spacing, Math.round(camera.z / spacing) * spacing)
    },
  }
}

export function createPitch(scene: THREE.Object3D, crest: HTMLImageElement, lite = false) {
  const frame: THREE.BufferGeometry[] = []
  const net: THREE.BufferGeometry[] = []
  const flags: THREE.BufferGeometry[] = []
  for (const end of sides) {
    buildGoal(end, frame, net)
    for (const side of sides) buildFlag(end * halfLength, side * halfWidth, frame, flags)
  }
  const goals = new THREE.Mesh(mergeGeometries(frame), frameMaterial())
  goals.name = 'Arcos y postes'
  goals.castShadow = true
  const nets = new THREE.Mesh(mergeGeometries(net), netMaterial())
  nets.name = 'Redes'
  const corners = new THREE.Mesh(mergeGeometries(flags), new THREE.MeshLambertMaterial({
    vertexColors: true, side: THREE.DoubleSide,
  }))
  corners.name = 'Banderines'
  corners.castShadow = true
  const tufts = grassCards(lite)
  const turf = createTurf(crest)
  scene.add(turf, goals, nets, corners, tufts.mesh)
  // In sunlight the turf read pale and plasticky next to photos of the
  // ground: a darker, slightly less saturated green by day and at dusk.
  // Floodlit night keeps the full value.
  const turfMaterial = turf.material as THREE.MeshLambertMaterial
  const setTime = (mode: number) => {
    const [r, g, b] = [[.6, .64, .62], [.66, .68, .65], [1, 1, 1]][mode] ?? [1, 1, 1]
    ;(turfMaterial.userData.turfGain as THREE.Color).setRGB(r, g, b)
  }
  setTime(0)
  return Object.assign(tufts.update, {setTime, turf})
}
