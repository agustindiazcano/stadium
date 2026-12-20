import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createServer} from 'vite'

// The ambient light the concourse behind the Media receives comes from its
// cross-section, not from a picked tint: the Alta soffit and the walls cut
// off the sky, and what is left must follow from that geometry.
test('River · ambient light under the Alta falls off with the sky each point sees', async () => {
  const server = await createServer({server: {middlewareMode: true, hmr: false, ws: false}, optimizeDeps: {noDiscovery: true}})
  try {
    const {skyLight, MEDIA_BACK, soffit, SOFFIT_FRONT} = await server.ssrLoadModule('/src/stadium.ts')
    const {upperStart} = await server.ssrLoadModule('/src/bowl.ts')
    const pitch = [-1, 0], down = [0, -1]

    // Away from every occluder a surface sees what it would in open air.
    assert.ok(Math.abs(skyLight(-40, 5, pitch) - 1) < 1e-6, 'open air')

    // The back wall faces the pitch from deep under the overhang.
    const wall = [19.3, 20.5, 22, 24, 26].map(h => skyLight(MEDIA_BACK, h, pitch))
    for (const value of wall) assert.ok(value > .05 && value < .4, `back wall ambient ${value.toFixed(3)}`)
    // Higher up, the soffit hides more of the opening.
    assert.ok(wall.at(-1) < wall[0], 'darker towards the soffit')

    // The soffit is brightest at its lip and darkens towards the wall.
    const normal = [-Math.sin(Math.atan(.577)), -Math.cos(Math.atan(.577))]
    const lip = skyLight(upperStart + .05, SOFFIT_FRONT - .01, normal)
    const deep = skyLight(MEDIA_BACK - .05, soffit(MEDIA_BACK - .05) - .01, normal)
    assert.ok(lip > deep + .2, `soffit lip ${lip.toFixed(3)} vs inner end ${deep.toFixed(3)}`)
    // Sampled clear of the floor's front edge, where the last row meets it.
    assert.ok(skyLight(MEDIA_BACK - .1, 19.08, [0, 1]) < skyLight(23.3, 19.08, [0, 1]), 'floor darkens inwards')
    assert.ok(skyLight(MEDIA_BACK, 20, down) >= 0)
  } finally {
    await server.close()
  }
})
