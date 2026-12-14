import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { Frames, random, texture } from './construction'
import { PI } from './bowl'

const skies = ['dia', 'tarde', 'noche']

async function skyDome(scene: THREE.Scene) {
  const loader = new THREE.TextureLoader()
  const maps = await Promise.all(skies.map(async name => {
    const sky = await loader.loadAsync(import.meta.env.BASE_URL + 'cielos/' + name + '.webp')
    sky.colorSpace = THREE.SRGBColorSpace
    sky.wrapS = THREE.RepeatWrapping
    return sky
  }))
  const material = new THREE.ShaderMaterial({
    uniforms: {
      clouds: {value: maps[1]},
      dayClouds: {value: maps[0]},
      mode: {value: 1},
    },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 sight;
      void main() {
        sight = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: `
      varying vec3 sight;
      uniform sampler2D clouds, dayClouds;
      uniform int mode;
      void main() {
        vec3 d = normalize(sight);
        float elevation = asin(d.y);
        float azimuth = atan(d.x,d.z);
        float polar = max(0.002, elevation * .63662);
        vec2 uv = vec2(.609 + (azimuth - .53)*.159155, polar);
        // atan() wraps at ±π, so u jumps by 1 along one meridian. Take the
        // gradients modulo 1, or the GPU picks the smallest mip there and
        // draws a visible seam.
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        dx.x -= floor(dx.x + .5);
        dy.x -= floor(dy.x + .5);
        vec3 color = textureGrad(clouds,uv,dx,dy).rgb;
        if(mode==1) {
          float warmth = 1.-smoothstep(.0,.43,elevation);
          color *= mix(vec3(.79,.86,1.06),vec3(1.33,.89,.68),warmth);
          vec3 sun = normalize(vec3(.58,.15,1.));
          float r = distance(d,sun);
          color += vec3(1.,.42,.14) * (.45*exp(-r*4.) + .79*exp(-r*23.));
          color += vec3(1.,.89,.66) * 2.2 * (1.-smoothstep(.006,.011,r));
          color = mix(color,vec3(.93,.51,.32), .32*exp(-abs(elevation)*17.));
        }
        if(mode==2) {
          // Buenos Aires at night: no stars to speak of, a near-black zenith,
          // and clouds lit from below by the city, a dull violet that warms
          // toward the horizon. Cloud shapes come from the day sky (white
          // where red catches up with blue), turned so they don't repeat it.
          vec2 cuv = uv + vec2(.37, 0.);
          vec3 day = textureGrad(dayClouds, cuv, dx, dy).rgb;
          float cloud = smoothstep(.62, .9, day.r / max(day.b, .001)) * smoothstep(.0, .06, elevation);
          float low = exp(-max(elevation, 0.) * 5.);
          color = vec3(.0022, .0021, .0034) + vec3(.020, .012, .024) * low;
          vec3 lit = mix(vec3(.034, .022, .05), vec3(.07, .04, .06), low);
          color = mix(color, lit * (.55 + .6 * day.g), cloud);
        }
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1,48,32),material)
  dome.name = 'Cielo'
  dome.frustumCulled = false
  dome.renderOrder = 100
  scene.add(dome)
  return (mode: number) => {
    material.uniforms.mode.value = mode
    material.uniforms.clouds.value = maps[mode]
  }
}

// The distant city is a stylized backdrop. A low horizon on the Sívori
// side opens up the view in the direction of the Río de la Plata.
function surroundings(scene: THREE.Scene) {
  const group = new THREE.Group()
  group.name = 'Núñez · entorno aproximado'
  const blocks = new Frames(), parks = new Frames(), towers = new Frames()
  const rand = random(1938)
  const surfaces = new THREE.MeshLambertMaterial()
  blocks.block([0,-1.15,0],[2600,2,2600],0x5a7151)
  blocks.block([945,-.04,0],[900,.12,2600],0x90aab1)
  for (let index=-10; index<11; index++) {
    blocks.block([index*68,-.11,0],[12,.14,1400],0x797c7e)
    blocks.block([0,-.12,index*80],[1520,.12,12],0x797c7e)
  }
  const {windows, setNight} = facadeMaterial(rand)
  for (let i=0; i<1350; i++) {
    const a = rand() * PI*2, r = 193 + rand()*676
    const x = r*Math.cos(a), z = r*Math.sin(a)
    if (x>440 || (x>125 && Math.abs(z)<360)) continue
    const h = (8 + Math.pow(rand(),3)*93) * Math.min(1,r/490)
    const shade = .7+rand()*.29
    const color = new THREE.Color(shade,shade*.97,shade*.92).getHex()
    const w = 11 + rand()*16, length=12 + rand()*18
    towers.block([x,h/2,z],[w,h,length],color)
    blocks.block([x,h+.55,z],[w+.24,1.1,length+.24],0xb9bcc0)
    if (h>22) blocks.block([x,h+2.1,z],[w*.6,3,length*.6],0x999b9c)
  }
  for (let i=0; i<2100; i++) {
    const a = rand()*2*PI
    const radius = 142+rand()*327
    const r = rand()*5.7+3
    parks.block([Math.cos(a)*radius,r*.63,Math.sin(a)*(radius-17)],[r,r*1.2,r],rand()<.5 ? 0x415f3e : 0x547749)
  }
  blocks.mount(group,'Calles, terrazas y río',surfaces)
  parks.mount(group,'Arboleda',surfaces,new THREE.IcosahedronGeometry(1,0))
  towers.mount(group,'Edificios',windows)
  scene.add(group)
  return setNight
}

// Four façade styles of Núñez and Belgrano: brick with balconies, white
// plaster with dark windows, a glass curtain wall and post-war concrete.
// Each style is a 24 × 24 m cell of an atlas: eight floors of 3 m, eight bays.
// The fragment shader maps it by world position, so storeys keep their real
// size on every building, and picks a style from the building's position.
function facadeMaterial(rand: () => number) {
  const S = 256, F = S/8
  const paintStyle = (g: CanvasRenderingContext2D, ox: number, oy: number, style: number, lit: boolean) => {
    const walls = ['#9c5a44','#e6e1d6','#5e7684','#b9b4a9']
    const frames = ['#e9e2d4','#cfc9bd','#a9b9c2','#8d8a84']
    g.fillStyle = lit ? '#000' : walls[style]
    g.fillRect(ox,oy,S,S)
    if (!lit) {
      for (let i=0; i<700; i++) {
        const shade = rand()
        g.fillStyle = shade < .5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'
        g.fillRect(ox+rand()*S, oy+rand()*S, 1+rand()*3, 1+rand()*3)
      }
      // Weathering streaks below the slabs.
      for (let i=0; i<40; i++) {
        const x = ox+rand()*S, y = oy+Math.floor(rand()*8)*F+F*.8
        const streak = g.createLinearGradient(0,y,0,y+F*.9)
        streak.addColorStop(0,'rgba(30,28,25,.16)')
        streak.addColorStop(1,'rgba(30,28,25,0)')
        g.fillStyle = streak
        g.fillRect(x,y,2+rand()*5,F*.9)
      }
    }
    for (let floor=0; floor<8; floor++) {
      const y = oy + floor*F
      if (!lit && style !== 2) {
        g.fillStyle = 'rgba(255,255,255,.22)'
        g.fillRect(ox,y+F-5,S,5)
        g.fillStyle = 'rgba(0,0,0,.18)'
        g.fillRect(ox,y+F,S,2)
      }
      for (let bay=0; bay<8; bay++) {
        const x = ox + bay*F
        const on = rand() < (style === 2 ? .38 : .3)
        const warm = rand() < .72
        const glass = ['#2c3a46','#26313a','#3d5566','#33414b'][style]
        const ww = style === 2 ? F-4 : style === 3 ? F*.7 : F*.56
        const wh = style === 2 ? F-6 : F*.56
        const wx = x + (F-ww)/2, wy = y + (style === 2 ? 3 : F*.18)
        if (lit) {
          if (!on) continue
          g.fillStyle = warm ? '#ffcf8a' : '#dfe9ff'
          g.globalAlpha = .55 + rand()*.45
          g.fillRect(wx+2,wy+2,ww-4,wh-4)
          g.globalAlpha = 1
          continue
        }
        if (style !== 2) {
          g.fillStyle = frames[style]
          g.fillRect(wx-3,wy-3,ww+6,wh+6)
        }
        const sky = g.createLinearGradient(0,wy,0,wy+wh)
        sky.addColorStop(0, style === 2 ? '#8aa3b4' : '#55606a')
        sky.addColorStop(1, glass)
        g.fillStyle = sky
        g.fillRect(wx,wy,ww,wh)
        if (rand() < .35 && style !== 2) {
          // Drawn blinds.
          g.fillStyle = 'rgba(220,214,200,.85)'
          g.fillRect(wx,wy,ww,wh*(.2+rand()*.6))
        }
        if (style === 2) {
          g.fillStyle = '#9fb0ba'
          g.fillRect(x,y,F,2)
          g.fillRect(x,y,2,F)
        }
        if (style === 0 && bay%2 === 0) {
          // Balcony slab and railing spanning two bays.
          g.fillStyle = '#d8d2c6'
          g.fillRect(x+4,y+F*.8,F*2-8,F*.08)
          g.fillStyle = 'rgba(40,40,40,.55)'
          for (let r=0; r<F*2-8; r+=5) g.fillRect(x+4+r,y+F*.6,1.5,F*.2)
          g.fillRect(x+4,y+F*.6,F*2-8,2)
        }
      }
    }
  }
  const atlas = texture(S*2,S*2,g => {
    for (let s=0; s<4; s++) paintStyle(g,(s%2)*S,Math.floor(s/2)*S,s,false)
  })
  const glow = texture(S*2,S*2,g => {
    for (let s=0; s<4; s++) paintStyle(g,(s%2)*S,Math.floor(s/2)*S,s,true)
  })
  atlas.wrapS = atlas.wrapT = glow.wrapS = glow.wrapT = THREE.ClampToEdgeWrapping
  const windows = new THREE.MeshLambertMaterial({map:atlas, emissiveMap:glow, emissive:0xffffff, emissiveIntensity:0})
  windows.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 cityPoint;\nvarying vec3 cityNormal;\nvarying float cityStyle;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
        #include <begin_vertex>
        vec4 cityWorld = modelMatrix * instanceMatrix * vec4(position, 1.0);
        cityPoint = cityWorld.xyz;
        cityNormal = normal;
        vec2 origin = instanceMatrix[3].xz;
        cityStyle = floor(fract(sin(dot(origin, vec2(12.9898, 78.233))) * 43758.5453) * 4.0);
      `)
    shader.fragmentShader = 'varying vec3 cityPoint;\nvarying vec3 cityNormal;\nvarying float cityStyle;\n' +
      shader.fragmentShader
        .replace('#include <map_fragment>', /* glsl */`
          vec2 cell = vec2(mod(cityStyle, 2.0), floor(cityStyle / 2.0)) * 0.5;
          float along = abs(cityNormal.x) > 0.5 ? cityPoint.z : cityPoint.x;
          vec2 raw = vec2(along, cityPoint.y - 4.0) / 24.0;
          vec2 facadeUv = cell + (0.004 + fract(raw) * 0.492);
          vec2 dx = dFdx(raw) * 0.492, dy = dFdy(raw) * 0.492;
          vec4 facade = textureGrad(map, facadeUv, dx, dy);
          float roof = step(0.5, cityNormal.y);
          float shop = step(cityPoint.y, 4.0) * (1.0 - roof);
          vec3 storefront = mix(vec3(0.16, 0.18, 0.2), vec3(0.62, 0.6, 0.55), step(0.82, fract(along / 6.0)));
          storefront = mix(storefront, vec3(0.55, 0.53, 0.5), step(3.4, cityPoint.y));
          vec3 gravel = vec3(0.56, 0.55, 0.53) * (0.9 + 0.1 * sin(cityPoint.x * 3.1) * sin(cityPoint.z * 2.7));
          vec3 facadeColour = mix(facade.rgb, storefront, shop);
          diffuseColor.rgb *= mix(facadeColour, gravel, roof);
        `)
        .replace('#include <emissivemap_fragment>', /* glsl */`
          vec3 nightGlow = textureGrad(emissiveMap, facadeUv, dx, dy).rgb;
          nightGlow = mix(nightGlow, vec3(1.0, 0.82, 0.55) * step(0.82, fract(along / 6.0 + 0.4)) * 0.8, shop);
          totalEmissiveRadiance *= nightGlow * (1.0 - roof);
        `)
  }
  return {
    windows,
    setNight: (mode: number) => { windows.emissiveIntensity = [0, .25, 1.15][mode] },
  }
}

export async function environment(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const sky = await skyDome(scene)
  const city = surroundings(scene)
  const sun = new THREE.DirectionalLight()
  const hemisphere = new THREE.HemisphereLight()
  const fill = new THREE.DirectionalLight()
  fill.position.set(-45,96,-31)
  scene.add(sun,hemisphere,fill)
  const fog = new THREE.FogExp2(0xc4c6c9)
  scene.fog = fog
  // Soft image-based reflections for the physically based materials (seats, aircraft).
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture
  pmrem.dispose()
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  sun.castShadow = true
  const size = window.innerWidth < 760 ? 1024 : 2048
  sun.shadow.mapSize.set(size,size)
  Object.assign(sun.shadow.camera,{left:-134,right:134,bottom:-120,top:120,near:1,far:550})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -.00028
  sun.shadow.normalBias = .072
  sun.shadow.radius = 2
  return (mode: number) => {
    sky(mode)
    city(mode)
    sun.position.set(128,[302,58,235][mode],166)
    sun.color.setHex([0xfff5e8,0xffb778,0xeef4ff][mode])
    sun.intensity = [2.38,2.18,.62][mode]
    fill.color.setHex([0xeaf3ff,0xffedde,0xdfeaff][mode])
    fill.intensity = [.14,1.28,.42][mode]
    hemisphere.color.setHex([0xf4f8ff,0xfff2ed,0x9fb2db][mode])
    hemisphere.groundColor.setHex([0xc2bfb2,0xaf9f99,0x3b4256][mode])
    hemisphere.intensity = [1.75,1.96,.5][mode]
    scene.environmentIntensity = [1,.85,.35][mode]
    // Night haze matches the violet city glow on the horizon.
    fog.color.setHex([0xb8c5d3,0xf7c2a3,0x1d1826][mode])
    fog.density = [.00132,.0015,.0011][mode]
    renderer.shadowMap.needsUpdate = true
  }
}
