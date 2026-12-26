import {createHash} from 'node:crypto'
import {globSync, readFileSync, writeFileSync} from 'node:fs'
import path from 'node:path'
import {gzipSync} from 'node:zlib'
import {build, defineConfig, type Plugin} from 'vite'
import {readBooks} from './build/books.ts'
import {bytesIn, checkDisk} from './build/disk.ts'
import {offlineFiles} from './build/offline.ts'
import {pack} from './build/pack.ts'
import {type Built, filesOfTales} from './build/tales.ts'

const pages = path.resolve('.pages')
const dist = path.resolve('dist')
const books = readBooks('src/andrew')
const stagesOfBooks = new Set(['theatre', 'accordion'])

const stagesEarly = (): Plugin => ({
  name: 'stages-early',
  transformIndexHtml: {
    order: 'post',
    handler: (_, {bundle = {}, chunk}) => {
      const chunks = Object.values(bundle).filter(file => file.type === 'chunk')
      const stages = chunks.filter(
        ({name, fileName}) =>
          stagesOfBooks.has(name) &&
          chunks.some(opener => chunk?.imports.includes(opener.fileName) && opener.dynamicImports.includes(fileName))
      )
      const loaded = new Set([chunk?.fileName, ...(chunk?.imports ?? [])])
      const early = new Set(stages.flatMap(({fileName, imports}) => [fileName, ...imports]).filter(file => !loaded.has(file)))
      return [...early].map(file => ({tag: 'link', attrs: {rel: 'modulepreload', crossorigin: true, href: `/${file}`}, injectTo: 'head'}))
    }
  }
})

const talesOnPages = (): Plugin => ({
  name: 'tales-on-pages',
  transformIndexHtml: {
    order: 'post',
    handler: (_, {bundle, path}) =>
      path.includes('/andrew/')
        ? [
            {
              tag: 'script',
              attrs: {type: 'application/json', id: 'files-of-tales'},
              children: JSON.stringify(filesOfTales(bundle as Built, books)),
              injectTo: 'body'
            }
          ]
        : []
  }
})

const offlineShelf = (): Plugin => ({
  name: 'offline-shelf',
  async writeBundle(_, bundle) {
    const files = pack(offlineFiles(dist))
    const url = `/assets/offline-${createHash('sha256').update(files).digest('hex').slice(0, 8)}.bin`
    writeFileSync(path.join(dist, url), files)
    await build({
      configFile: false,
      logLevel: 'warn',
      define: {offlinePackUrl: JSON.stringify(url), filesOfTales: JSON.stringify(filesOfTales(bundle as Built, books))},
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
    this.info(checkDisk(bytesIn(dist), books))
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
  plugins: [stagesEarly(), talesOnPages(), offlineShelf(), compressed(), diskCheck()]
})
