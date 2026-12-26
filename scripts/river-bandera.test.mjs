import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createServer} from 'vite'

const vite = await createServer({server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
const {buildBowl, findPlace, oval, alongRow, step, tierProfile, walkway} = await vite.ssrLoadModule('/src/bowl.ts')
const {standFloor, ovalCoords} = await vite.ssrLoadModule('/src/walking.ts')
await vite.close()
const bowl = buildBowl()
const section = code => bowl.sections.find(s => s.code === code)
const red = 0xc30b25, white = 0xf8f7ef

test('River · the San Martín flag stops at the aisles between the two whole mosaics', () => {
  for (const code of ['203','204']) {
    const rows = section(code).rows
    const solid = color => rows.filter(r => r.places.every(p => p.color === color)).map(r => r.index)
    assert.deepEqual(solid(red), [8,9])
    assert.deepEqual(solid(white), [6,7,10,11])
    for (const {index, places} of rows) {
      if (index < 6 || index > 11) assert.ok(places.every(p => p.color !== red && p.color !== white))
    }
  }
  for (const code of ['202','205']) {
    for (const {index,places} of section(code).rows) {
      assert.ok(places.every(p => p.color !== red))
      const ink = places.filter(p => p.color === white)
      if (index === 1 || index === 15) assert.equal(ink.length, 0)
      else {
        assert.ok(ink.length >= 10)
        assert.ok(ink.at(-1).number - ink[0].number >= 40, `${code}/${index} clipped`)
      }
    }
  }
})

test('River · San Martín keeps the seat numbers, continuous curve, aisle width and landing height', () => {
  const distance = (p, q) => Math.hypot(p.x-q.x,p.z-q.z)
  for (const code of ['201','202','203','204','205','206']) {
    const {start,end,rows} = section(code)
    assert.equal(rows.length,15)
    let rise = 0
    for (const {index,places} of rows) {
      const first = places[0], last = places.at(-1)
      const depth = (index-.5)*step
      const margin = walkway(1,index-1) + first.spacing/2
      assert.ok(Math.abs(ovalCoords(first.x,first.z).angle-alongRow(start,depth,margin)) < 1e-6)
      assert.ok(Math.abs(ovalCoords(last.x,last.z).angle-alongRow(end,depth,-margin)) < 1e-6)
      for (const [i,seat] of places.entries()) {
        assert.equal(findPlace(bowl,code,index,i+1),seat)
        assert.ok(Math.abs(ovalCoords(seat.x,seat.z).depth-depth) < 1e-5)
        if (i) assert.ok(Math.abs(distance(places[i-1],seat)-seat.spacing) < .001)
      }
      if (index > 1) {
        const delta = first.y - rows[index-2].places[0].y
        assert.ok(delta > rise && delta < .41)
        rise = delta
      }
    }
    assert.equal(rows.at(-1).places[0].y,tierProfile(1,14).height)
  }
  assert.equal(bowl.seats.length,61793)
})

test('River · walkers stay on their own side of the flag walls and the glazed corners', () => {
  for (const sign of [-1,1]) {
    const codes = sign === 1 ? ['204','205','CENT','104','105'] : ['203','202','SIV','103','102']
    const [flag, mosaic, end, inner, outer] = codes.map(c => findPlace(bowl,c,3,1))
    for (const depth of [1,6,11]) {
      const angleAt = (p, angle) => {
        const [x,,z] = oval(sign*angle,depth,0)
        const [u,,v] = standFloor(p,x,z)
        return sign*ovalCoords(u,v).angle
      }
      const divide = Math.abs(sign === 1 ? flag.section.end : flag.section.start)
      assert.ok(angleAt(flag, .5) < angleAt(mosaic, .1))
      assert.ok(angleAt(flag, .5) > divide, 'the stair beside the wall stays open')
      assert.ok(angleAt(mosaic, 1) < Math.PI/4)
      assert.ok(angleAt(end, .5) > Math.PI/4)
    }
    assert.ok(Math.abs(standFloor(inner,-sign*20,51)[0]) < Math.abs(standFloor(outer,0,51)[0]))
  }
})
