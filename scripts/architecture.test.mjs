import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as THREE from 'three'
import {createServer} from 'vite'

// Canvas painting has no bearing on vertex locations. Only replace the
// canvas, leaving Three's actual buffer geometry and transforms intact.
function buildArchitecture(createStadium) {
  const ctx = new Proxy({
    createImageData: () => ({data: []}),
    getImageData: () => ({data: []}),
    createRadialGradient: () => ({addColorStop() {}}),
    createLinearGradient: () => ({addColorStop() {}}),
  }, {get: (o,k) => o[k] ?? (() => {})})
  const group = new THREE.Group()
  globalThis.document = {createElement: () => ({getContext: () => ctx})}
  try {
    createStadium(group,{})
    group.updateMatrixWorld()
    return group
  } finally {
    delete globalThis.document
  }
}

// Index chair centres horizontally. Test every nearby triangle against
// an oriented box enclosing the actual folded seat (butacas.glb), then
// check headroom. Contact with the supporting tread at y=0 is expected.
function intrusions(group, seats) {
  const cells = new Map()
  const key = (x,z) => x*1000 + z
  const cell = x => Math.floor(x/1.5)
  for (const p of seats) {
    const id = key(cell(p.x),cell(p.z))
    if (!cells.has(id)) cells.set(id,[])
    cells.get(id).push({p, c:Math.cos(p.yaw), s:Math.sin(p.yaw)})
  }
  const chair = new THREE.Box3(new THREE.Vector3(-.22,.05,-.08),new THREE.Vector3(.22,.84,.19))
  const head = new THREE.Box3(new THREE.Vector3(-.17,.84,-.14),new THREE.Vector3(.17,1.33,.14))
  const tri = new THREE.Triangle(), local = new THREE.Triangle()
  const coords = (out,v,{p,c,s}) => {
    const x=v.x-p.x, z=v.z-p.z
    out.set(c*x-s*z,v.y-p.y,s*x+c*z)
  }
  const world = new THREE.Matrix4()
  const hits = new Map()
  group.traverse(o=>{
    if (!o.isMesh || o.material.transparent) return
    const {index, attributes:{position}}=o.geometry
    const vertex = (v,i) => v.fromBufferAttribute(position,index ? index.getX(i):i).applyMatrix4(world)
    for(let i=0;i<(o.isInstancedMesh ? o.count : 1);i++){
      if(o.isInstancedMesh){
        o.getMatrixAt(i,world)
        world.premultiply(o.matrixWorld)
      } else world.copy(o.matrixWorld)
      for(let j=0;j<(index?.count ?? position.count);j+=3) {
        const a=vertex(tri.a,j), b=vertex(tri.b,j+1), c=vertex(tri.c,j+2)
        const bottom=Math.min(a.y,b.y,c.y), top=Math.max(a.y,b.y,c.y)
        const x1=cell(Math.max(a.x,b.x,c.x)+.3), z1=cell(Math.max(a.z,b.z,c.z)+.3)
        for(let x=cell(Math.min(a.x,b.x,c.x)-.3);x<=x1;x++){
          for(let z=cell(Math.min(a.z,b.z,c.z)-.3);z<=z1;z++){
            const near=cells.get(key(x,z))
            if (!near) continue
            for(const item of near){
              const {p}=item
              if(top<p.y+.05 || bottom>p.y+1.33 || hits.has(p.id)) continue
              coords(local.a,a,item); coords(local.b,b,item); coords(local.c,c,item)
              if(chair.intersectsTriangle(local)||head.intersectsTriangle(local)){
                hits.set(p.id,`${p.section.code}/${p.row}/${p.number} @ ${o.name} ${i}:${j/3}`)
              }
            }
          }
        }
      }
    }
  })
  return hits
}

for (const path of ['src','apps/bombonera']) {
  test(`${path} · solid stadium architecture clears every seat and seated head`, async () => {
    const server=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
    try {
      const {buildBowl}=await server.ssrLoadModule(`/${path}/bowl.ts`)
      const {createStadium}=await server.ssrLoadModule(`/${path}/stadium.ts`)
      const hits=intrusions(buildArchitecture(createStadium),buildBowl().seats)
      assert.equal(hits.size,0,[...hits.values()].slice(0,10).join(', '))
    } finally {
      await server.close()
    }
  })
}
