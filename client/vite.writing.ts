import { readFileSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import type { Plugin } from 'vite'

const ID = 'virtual:writing-checker'
const WASM = path.resolve(import.meta.dirname, 'node_modules/harper.js/dist/harper_wasm_slim_bg.wasm')

/**
 * The address of the writing checker's WebAssembly file. Web servers often leave .wasm uncompressed (20 MB), so the
 * build ships it gzipped (8 MB) under a plain name and the worker unpacks it.
 */
export const writingChecker = (): Plugin => {
  let building = false
  return {
    name: 'karya-writing-checker',
    configResolved(config) {
      building = config.command === 'build'
    },
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    load(id) {
      if (id !== `\0${ID}`) return undefined
      if (!building) return `export default ${JSON.stringify(`/@fs${WASM}`)}`
      const file = this.emitFile({ type: 'asset', name: 'writing-checker.bin', source: gzipSync(readFileSync(WASM), { level: 9 }) })
      return `export default import.meta.ROLLUP_FILE_URL_${file}`
    },
  }
}
