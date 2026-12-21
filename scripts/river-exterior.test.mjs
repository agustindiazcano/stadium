import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as THREE from 'three'
import {createServer} from 'vite'

const {PI,sin,cos}=Math
const levels=[0,5.2,12.6,19.07,26.5,30.45]
const towers=[3*PI/2,PI/2,.39,PI-.39]
const steps=56, cut=2, stairHalf=3.24, stairRadius=3.21, rampRadius=8.2
const up=new THREE.Vector3(0,1,0), down=up.clone().negate()

function build(exterior) {
  const ctx=new Proxy({
    createImageData:()=>({data:[]}),
    getImageData:()=>({data:[]}),
    createRadialGradient:()=>({addColorStop(){}}),
    createLinearGradient:()=>({addColorStop(){}}),
  },{get:(o,k)=>o[k]??(()=>{})})
  const root=new THREE.Group()
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try {
    const meshes=exterior(root,{})
    root.updateMatrixWorld()
    return meshes
  } finally {
    delete globalThis.document
  }
}

test('River exterior joins ramp decks, stairs, bridges and the stadium concourses',async()=>{
  const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
  try {
    const {createStadium}=await server.ssrLoadModule('/src/stadium.ts')
    const {crown,oval}=await server.ssrLoadModule('/src/bowl.ts')
    const {ramps}=await server.ssrLoadModule('/src/exterior.ts')
    const [structure,barriers,supports,,shell,frames]=build(createStadium)
    for(const mesh of [shell,frames]) {
      assert.equal(mesh.layers.mask,2)
      assert.equal(mesh.receiveShadow,true)
      assert.equal(mesh.castShadow,true)
    }
    const ray=new THREE.Ray()
    const face=crown-7
    const frame=(c,origin)=>{
      const [x,,z]=oval(c,origin,0)
      return (s,d,h)=>new THREE.Vector3(x+cos(c)*s-sin(c)*d,h,z+sin(c)*s+cos(c)*d)
    }
    const cells=new Map(), cell=value=>Math.floor(value/2)
    const key=(x,z)=>x+','+z
    const indexMesh=(mesh,exterior)=>{
      const positions=mesh.geometry.attributes.position,indices=mesh.geometry.index
      for(let i=0;i<indices.count;i+=3) {
        const [a,b,c]=[0,1,2].map(j=>new THREE.Vector3()
          .fromBufferAttribute(positions,indices.getX(i+j)).applyMatrix4(mesh.matrixWorld))
        const triangle=new THREE.Triangle(a,b,c),normal=triangle.getNormal(new THREE.Vector3())
        for(let x=cell(Math.min(a.x,b.x,c.x));x<=cell(Math.max(a.x,b.x,c.x));x++) {
          for(let z=cell(Math.min(a.z,b.z,c.z));z<=cell(Math.max(a.z,b.z,c.z));z++) {
            const id=key(x,z)
            if(!cells.has(id)) cells.set(id,[])
            cells.get(id).push({triangle,normal,exterior})
          }
        }
      }
    }
    indexMesh(shell,true)
    indexMesh(structure,false)
    const vertical=new THREE.Ray(), point=new THREE.Vector3()
    const check=(p,label,full=false)=>{
      const id=key(cell(p.x),cell(p.z)),hits=[]
      vertical.set(p.clone().addScaledVector(up,2.12),down)
      for(const {triangle,normal,exterior} of cells.get(id)??[]) {
        if(!exterior && !full) continue
        if(Math.abs(normal.y)>.001 && vertical.intersectTriangle(triangle.a,triangle.b,triangle.c,false,point)) {
          if(point.y>p.y+.065) assert.fail(label+' has obstructed headroom at '+point.toArray())
          if(exterior && Math.abs(point.y-p.y)<.045) hits.push(normal.y)
        }
      }
      assert.ok(hits.length,label+' has no floor at '+p.toArray())
      assert.ok(hits.some(y=>y>.85),label+' floor faces away from the route')
      if(full) checkInstances(ray.set(p.clone().addScaledVector(up,.065),up),2.055,full,label+' headroom')
    }
    const matrix=new THREE.Matrix4(), localRay=new THREE.Ray(), result=new THREE.Vector3()
    const instances=[frames,supports,barriers].flatMap(mesh=>{
      mesh.geometry.computeBoundingBox()
      const box=mesh.geometry.boundingBox
      return Array.from({length:mesh.count},(_,i)=>{
        mesh.getMatrixAt(i,matrix)
        const world=matrix.clone().premultiply(mesh.matrixWorld)
        return {name:mesh.name,i,box,bounds:box.clone().applyMatrix4(world),world,inverse:world.clone().invert(),exterior:mesh===frames}
      })
    })
    const checkInstances=(ray,distance,full,label)=>{
      for(const {name,i,box,bounds,world,inverse,exterior} of instances) {
        if(!exterior && !full) continue
        if(!ray.intersectsBox(bounds)) continue
        localRay.copy(ray).applyMatrix4(inverse)
        if(localRay.intersectBox(box,result)) {
          assert.ok(result.applyMatrix4(world).distanceTo(ray.origin)>distance,label+' crosses '+name+' '+i+' at '+result.toArray())
        }
      }
    }
    const passage=(p,s,a,b,y,label)=>{
      const start=p(s,a,y+.85),end=p(s,b,y+.85)
      ray.set(start,end.clone().sub(start).normalize())
      const distance=start.distanceTo(end)
      const full=y===levels.at(-1)
      const covered=new Set()
      for(let x=cell(Math.min(start.x,end.x));x<=cell(Math.max(start.x,end.x));x++) {
        for(let z=cell(Math.min(start.z,end.z));z<=cell(Math.max(start.z,end.z));z++) {
          for(const {triangle,exterior} of cells.get(key(x,z))??[]) if(exterior || full) covered.add(triangle)
        }
      }
      for(const {a,b,c} of covered) {
        if(ray.intersectTriangle(a,b,c,false,point)) {
          assert.ok(point.distanceTo(start)>distance,label+' crosses a concrete barrier')
        }
      }
      checkInstances(ray,distance,full,label)
    }
    // Trace from the tower landing or spiral to the inside of every facade bay.
    // The samples straddle the curved ring seam in several places across the opening.
    for(const [sites,kind] of [[towers.map(c=>({c,origin:face+10.04})),'stair'],[ramps,'ramp']]) {
      for(const {c,origin} of sites) {
        const p=frame(c,origin),port=kind==='stair'?5.03:0
        for(const y of levels) {
          for(const offset of [-.68,0,.68]) {
            const s=port+offset
            const start=kind==='stair'?-3.02:-rampRadius+.12
            const end=face-origin+.12
            const label=kind+' '+c.toFixed(2)+' at '+y+' across '+s.toFixed(2)
            for(let i=0;i<=48;i++) check(p(s,start+(end-start)*i/48,y),label,y===levels.at(-1))
            passage(p,s,start,end,y,label)
          }
        }
      }
    }
    for(const c of towers) {
      const p=frame(c,face+10.04)
      for(let i=1;i<levels.length;i++) {
        const y=levels[i-1],Y=levels[i],mid=(y+Y)/2
        for(const [start,end,d,h,H] of [[stairHalf,-stairHalf,2,y,mid],[-stairHalf,stairHalf,-2,mid,Y]]) {
          const n=Math.round((H-h)/.177)
          for(let j=0;j<n;j++) {
            const s=start+(end-start)*(j+.5)/n
            check(p(s,d,h+(H-h)*(j+1)/n),'individual stair tread')
          }
          check(p(start+Math.sign(start)*.025,d,h),'departure landing at flight')
          check(p(end+Math.sign(end)*.025,d,H),'arrival landing at flight')
        }
        for(let k=1;k<16;k++) {
          const theta=PI*k/16
          check(p(-stairHalf-2*sin(theta),2*cos(theta),mid),'rounded intermediate return')
        }
      }
    }
    for(const {c,origin} of ramps) {
      const p=frame(c,origin)
      for(let n=1;n<levels.length;n++) {
        const y=levels[n-1],H=levels[n]-y
        for(let k=cut-1;k<=steps-cut;k++) {
          const heightAt=i=>y+H*Math.min(1,Math.max(0,(i-cut)/(steps-2*cut)))
          const a=2*PI*k/steps,b=2*PI*(k+1)/steps
          for(const rad of [4.65,6.2,7.6]) {
            // The grade is measured along chords of the actual tessellated ramp.
            check(p(rad*(sin(a)+sin(b))/2,-rad*(cos(a)+cos(b))/2,
              (heightAt(k)+heightAt(k+1))/2),'ramp spiral and flat transitions')
          }
        }
      }
    }
  } finally {
    await server.close()
  }
})

// Footprints against the OpenStreetMap ways of the neighbourhood: towers
// and ramps stand on the apron, never on a street or a cycleway. Footpaths
// cross the apron and may pass under a bridge or beside a tower.
test('River ramps and stair towers keep off the streets and cycleways',async()=>{
  const {readFileSync}=await import('node:fs')
  const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
  try {
    const {crown,oval}=await server.ssrLoadModule('/src/bowl.ts')
    const {ramps,towers:stairs}=await server.ssrLoadModule('/src/exterior.ts')
    const {roads}=JSON.parse(readFileSync('public/barrio.json','utf8'))
    const walk=new Set(['footway','path','pedestrian','steps'])
    const face=crown-7
    const gap=([x,z],[a,b])=>{
      const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)))
      return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)
    }
    const sites=[
      ...ramps.map(({c,origin})=>({c,origin,radius:rampRadius,kind:'ramp'})),
      // A stair tower: two landings of radius 3.21 m either side of a 6.5 m core.
      ...stairs.map(c=>({c,origin:face+10.04,radius:stairHalf+stairRadius,kind:'stair'})),
    ]
    for(const {c,origin,radius,kind} of sites) {
      const [x,,z]=oval(c,origin,0)
      for(const road of roads) {
        if(walk.has(road.c)) continue
        for(let k=1;k<road.pts.length;k++) {
          const clear=gap([x,z],[road.pts[k-1],road.pts[k]])-(road.w??4)/2-radius
          assert.ok(clear>1,`${kind} at ${c.toFixed(2)} is ${(-clear).toFixed(1)} m into a ${road.c}`)
        }
      }
    }
  } finally {
    await server.close()
  }
})
