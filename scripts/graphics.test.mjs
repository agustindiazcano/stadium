import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createServer} from 'vite'

async function load() {
  const server = await createServer({server: {middlewareMode: true, hmr: false, ws: false}, optimizeDeps: {noDiscovery: true}})
  try {
    return {server, ...(await server.ssrLoadModule('/src/graphics.ts'))}
  } catch (error) {
    await server.close()
    throw error
  }
}

test('graphics presets: Alta stays the default, Ultra is opt-in, phones keep Baja', async () => {
  const {server, presets, parseGraphics, detailFor, RESOLUTIONS, showsCity} = await load()
  try {
    // The existing levels do not change.
    assert.deepEqual(presets.high, {resolution: 1, occlusion: true, shadows: true, bloom: true, grass: true, aircraft: true, signs: true, seatDetail: true, ultra: false, city: true})
    assert.deepEqual(presets.medium, {resolution: 1, occlusion: false, shadows: true, bloom: true, grass: true, aircraft: true, signs: true, seatDetail: false, ultra: false, city: false})
    assert.deepEqual(presets.low, {resolution: .75, occlusion: false, shadows: false, bloom: false, grass: false, aircraft: true, signs: true, seatDetail: false, ultra: false, city: false})
    // Ultra is High plus supersampling and the ultra detail switch.
    assert.deepEqual(presets.ultra, {...presets.high, resolution: 1.5, ultra: true})
    assert.deepEqual(Object.keys(presets), ['low', 'medium', 'high', 'ultra'])
    assert.ok(RESOLUTIONS.includes(1.5))

    // Defaults: nothing saved.
    assert.deepEqual(parseGraphics(null, false), presets.high)
    assert.deepEqual(parseGraphics(null, true), presets.low)
    assert.deepEqual(parseGraphics('not json', false), presets.high)
    // Settings saved before Ultra existed load without it.
    const old = {resolution: 1, occlusion: true, shadows: true, bloom: true, grass: true, aircraft: true, signs: true, seatDetail: true}
    assert.deepEqual(parseGraphics(JSON.stringify(old), false), presets.high)
    assert.deepEqual(parseGraphics(JSON.stringify(presets.ultra), false), presets.ultra)
    assert.deepEqual(parseGraphics(JSON.stringify({...presets.high, resolution: 3}), false), presets.high, 'unknown resolution')
    // The neighbourhood from the seats comes with Alta and above: a saved
    // Media keeps it off, a saved Alta gets it.
    const {city: _, ...medium} = presets.medium
    assert.equal(parseGraphics(JSON.stringify(medium), false).city, false)
    assert.equal(parseGraphics(JSON.stringify(old), false).city, true)
    assert.equal(parseGraphics(JSON.stringify({...presets.high, city: false}), false).city, false)

    // Outside views always draw the neighbourhood; seat and walk views only
    // where the stands leave it in sight (Boca) and the option is on.
    for (const view of ['air', 'free', 'exterior']) assert.equal(showsCity(view, false, false), true)
    for (const view of ['seat', 'walk', 'field', 'palco']) {
      assert.equal(showsCity(view, false, true), false, `${view} in River`)
      assert.equal(showsCity(view, true, false), false, `${view} with the option off`)
      assert.equal(showsCity(view, true, true), true, `${view} in Boca`)
    }

    // What the switch changes, and that it only adds detail.
    const alta = detailFor(false), ultra = detailFor(true)
    assert.equal(alta.shadowSize, 2048)
    assert.equal(ultra.shadowSize, 4096)
    // The normal offset is about one shadow texel: it halves with the texel.
    assert.ok(Math.abs(ultra.normalBias * ultra.shadowSize - alta.normalBias * alta.shadowSize) < 1e-9)
    assert.ok(ultra.aoSamples > alta.aoSamples)
    assert.ok(ultra.seatRanges[0] > alta.seatRanges[0] && ultra.seatRanges[1] > alta.seatRanges[1])
    assert.ok(ultra.anisotropy >= alta.anisotropy)
  } finally {
    await server.close()
  }
})
