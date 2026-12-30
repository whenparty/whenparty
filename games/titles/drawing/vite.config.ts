import {createHash} from 'node:crypto'
import {globSync, readFileSync} from 'node:fs'
import path from 'node:path'
import {devHeaders} from '@whenparty/netcode/dev-headers'
import {build, defineConfig, type Plugin, type ResolvedConfig} from 'vite'
import type {Build} from './src/worker/offline-store.ts'

const root = import.meta.dirname

const licences = {'balsamiq-sans.txt': 'src/fonts/balsamiq-sans-license.txt', 'fluent-emoji.txt': 'src/emoji/fluent-emoji-license.txt'}

const licencesOfOthers = (): Plugin => ({
  name: 'licences-of-others',
  generateBundle() {
    for (const [name, file] of Object.entries(licences)) {
      this.emitFile({type: 'asset', fileName: `licenses/${name}`, source: readFileSync(path.join(root, file))})
    }
  }
})

const readBuild = (dist: string, {base}: ResolvedConfig): Build => {
  const files = globSync('**/*.*', {cwd: dist, exclude: ['licenses/**']}).sort()
  const contents = createHash('sha256')
  for (const file of files) contents.update(file).update(readFileSync(path.join(dist, file)))
  return {
    name: contents.digest('hex').slice(0, 8),
    files: files.map(file => base + (file === 'index.html' ? '' : file))
  }
}

const offlineWorker = (): Plugin => {
  let config: ResolvedConfig
  return {
    name: 'offline-worker',
    apply: 'build',
    configResolved(resolved) {
      config = resolved
    },
    async writeBundle({dir}) {
      await build({
        root,
        configFile: false,
        logLevel: 'warn',
        define: {buildOfThisWorker: JSON.stringify(readBuild(dir!, config))},
        build: {
          outDir: dir!,
          emptyOutDir: false,
          copyPublicDir: false,
          rollupOptions: {input: path.join(root, 'src/worker/worker.ts'), output: {format: 'iife', entryFileNames: 'worker.js'}}
        }
      })
    }
  }
}

export default defineConfig({
  base: '/drawing/',
  build: {modulePreload: {polyfill: false}},
  server: {headers: devHeaders},
  preview: {headers: devHeaders},
  plugins: [licencesOfOthers(), offlineWorker()]
})
