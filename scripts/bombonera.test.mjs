import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createServer} from 'vite'

const server=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
const load = file => server.ssrLoadModule('/apps/bombonera/'+file+'.ts')
const {buildBowl,findPlace,startingPlace}=await load('bowl')
const {standFloor,EYES}=await load('walking')
const {stadiumMap}=await load('map')
const {sectionFacts}=await load('capacity')
await server.close()

const bowl=buildBowl()
const rows=code=>bowl.sections.find(s=>s.code===code).rows
const range=(first,count)=>Array.from({length:count},(_,i)=>first+i)

test('each location has a stable deep link and starts on its own tread',()=>{
  assert.equal(bowl.sections.length,50)
  const keys=new Set()
  for(const [i,p] of bowl.locations.entries()){
    assert.equal(p.id,i)
    const key=[p.section.code,p.row,p.number].join('/')
    assert.ok(!keys.has(key),key)
    keys.add(key)
    assert.equal(findPlace(bowl,p.section.code,p.row,p.number),p)
    assert.ok([p.x,p.y,p.z,p.yaw,p.spacing].every(Number.isFinite),key)
    const [x,y,z]=standFloor(p,p.x,p.z)
    assert.ok(Math.hypot(x-p.x,y-EYES-p.y,z-p.z)<.01,key)
  }
  assert.equal(startingPlace(bowl).kind,'seat')
  assert.equal(findPlace(bowl,'NOR1',-1,3),undefined)
  assert.equal(findPlace(bowl,'M',8,1),undefined)
})

test('club row and box ranges, including zero, survive the selector mapping',()=>{
  assert.deepEqual(rows('M').map(r=>r.index),range(0,8))
  for (const code of ['LII','LPD']) assert.deepEqual(rows(code).map(r=>r.index),range(1,22))
  for(const side of ['N','S']){
    const prefix=side==='N'?'NOR':'SUR'
    const seats=bowl.seats.filter(p=>p.section.code.startsWith(prefix)||p.section.code==='C'+side)
    for(let row=0;row<=6;row++){
      assert.deepEqual(seats.filter(p=>p.row===row).map(p=>p.number),range(1,row===6?69:95))
    }
    for(const floor of [1,2,3]){
      assert.deepEqual(rows('PA'+floor+side).map(r=>r.index),range(1,floor===1?22:24))
    }
  }
  assert.equal(bowl.seats.filter(p=>p.section.code==='K').length,500)
  assert.ok(bowl.seats.every(p=>p.kind==='seat'))
  assert.equal(bowl.locations.filter(p=>p.kind==='standing').length,189)
  assert.equal(bowl.locations.filter(p=>p.kind==='accessible').length,9)
})

test('the bilingual map exposes every selectable sector and its gate reference',()=>{
  for(const en of [false,true]){
    const svg=stadiumMap(bowl,startingPlace(bowl).section,en)
    const mapped=[...svg.matchAll(/data-code="([^"]+)"/g)].map(m=>m[1])
    assert.deepEqual(new Set(mapped),new Set(bowl.sections.map(s=>s.code)))
    for(const s of bowl.sections) assert.ok(sectionFacts(s,en).gates)
  }
})
