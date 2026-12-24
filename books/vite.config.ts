import {createHash} from 'node:crypto'
import {globSync, readFileSync, writeFileSync} from 'node:fs'
import path from 'node:path'
import {gzipSync} from 'node:zlib'
import {build, defineConfig, type Plugin} from 'vite'
import {readBooks} from './build/books.ts'
import {bytesIn, checkDisk, sizeOf} from './build/disk.ts'
import {offlineFiles} from './build/offline.ts'
import {pack} from './build/pack.ts'

const pages = path.resolve('.pages')
const dist = path.resolve('dist')

const theatreEarly = (): Plugin => ({
  name: 'theatre-early',
  transformIndexHtml: {
    order: 'post',
    handler: (_, {bundle = {}, chunk}) => {
      const chunks = Object.values(bundle).filter(file => file.type === 'chunk')
      const theatre = chunks.find(({name}) => name === 'theatre')!.fileName
      const needsTheatre = chunks.some(
        ({fileName, dynamicImports}) => chunk?.imports.includes(fileName) && dynamicImports.includes(theatre)
      )
      return needsTheatre ? [{tag: 'link', attrs: {rel: 'modulepreload', crossorigin: true, href: `/${theatre}`}, injectTo: 'head'}] : []
    }
  }
})

const offlineShelf = (): Plugin => ({
  name: 'offline-shelf',
  async writeBundle() {
    const files = pack(offlineFiles(dist))
    const url = `/assets/offline-${createHash('sha256').update(files).digest('hex').slice(0, 8)}.bin`
    writeFileSync(path.join(dist, url), files)
    await build({
      configFile: false,
      logLevel: 'warn',
      define: {offlinePackUrl: JSON.stringify(url)},
      build: {
        outDir: dist,
        emptyOutDir: false,
        copyPublicDir: false,
        rollupOptions: {input: 'src/scripts/worker/worker.ts', output: {format: 'iife', entryFileNames: 'worker.js'}}
      }
    })
  }
})

const compressed = (): Plugin => ({
  name: 'compressed-copies',
  closeBundle() {
    for (const file of globSync(['**/*.{html,css,js,svg}', 'assets/offline-*.bin'], {cwd: dist}))
      writeFileSync(path.join(dist, `${file}.gz`), gzipSync(readFileSync(path.join(dist, file)), {level: 9}))
  }
})

const diskCheck = (): Plugin => ({
  name: 'disk-check',
  closeBundle() {
    this.info(checkDisk(bytesIn(dist), readBooks('src/andrew').map(sizeOf)))
  }
})

export default defineConfig({
  root: pages,
  build: {
    outDir: dist,
    emptyOutDir: true,
    modulePreload: {polyfill: false},
    license: {fileName: 'licenses/libraries.txt'},
    rollupOptions: {input: globSync('**/*.html', {cwd: pages}).map(page => path.join(pages, page))}
  },
  plugins: [theatreEarly(), offlineShelf(), compressed(), diskCheck()]
})
