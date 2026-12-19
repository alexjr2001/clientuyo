import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function offlineAppShell(): Plugin {
  return {
    name: 'clientuyo-offline-app-shell',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle)
        .filter((fileName) => /\.(js|css)$/.test(fileName))
        .map((fileName) => `/${fileName}`)
      const buildId = createHash('sha256').update(assets.join('\n')).digest('hex').slice(0, 8)
      const worker = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
        .replace("const CACHE_NAME = 'clientuyo-shell-v1'", `const CACHE_NAME = 'clientuyo-shell-${buildId}'`)
        .replace('const BUILD_ASSETS = []', `const BUILD_ASSETS = ${JSON.stringify(assets)}`)

      this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker })
    }
  }
}

export default defineConfig({
  plugins: [react(), offlineAppShell()]
})
