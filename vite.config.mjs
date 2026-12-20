import {cpSync, mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {defineConfig} from 'vite'

// Each build imports one set of stands, maps and camera presets. Neither
// the other stadium's meshes nor its street data are sent to the browser.
export default defineConfig(({mode}) => {
  const boca = mode === 'bombonera'
  const root = resolve(boca ? 'apps/bombonera' : '.')
  const publicDir = resolve(boca ? '.vite/bombonera-public' : 'public')
  if (boca) {
    mkdirSync(publicDir, {recursive: true})
    for (const name of ['fonts','cielos','butacas.glb','arboles.glb']) {
      cpSync(resolve('public', name), resolve(publicDir, name), {recursive: true})
    }
    cpSync(resolve(root, 'public'), publicDir, {recursive: true})
  }
  return {
    root, publicDir,
    resolve: {alias: {'@ground': boca ? root : resolve('src')}},
    server: {fs: {allow: [resolve('.')]}},
    build: {
      outDir: resolve(boca ? 'dist-bombonera' : 'dist'),
      emptyOutDir: true,
    },
  }
})
