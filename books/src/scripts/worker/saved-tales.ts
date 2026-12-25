import {download} from '../download.ts'
import {missingFiles, storedShelves, taleCaches, type Tales} from '../kept-tales.ts'

const millisecondsForOneMore = 100

export class SavedTales {
  readonly ofShelf: Tales
  readonly #caches: CacheStorage

  constructor(caches: CacheStorage, ofShelf: Tales) {
    this.#caches = caches
    this.ofShelf = ofShelf
  }

  async update(): Promise<void> {
    for (let missing = await this.#missing(); missing.length > 0; missing = await this.#missing())
      for (const {cacheName, url} of missing)
        await Promise.all([this.#take(cacheName, url), new Promise(resolve => setTimeout(resolve, millisecondsForOneMore))])
  }

  async dropUnneeded(): Promise<void> {
    const names = (await this.#caches.keys()).filter(name => name.startsWith(taleCaches))
    const stored = await Promise.all(names.map(async name => ({name, files: await (await this.#caches.open(name)).keys()})))
    const shelves = [this.ofShelf, ...(await storedShelves(this.#caches))]
    for (const {name, files} of stored) {
      const needed = new Set(shelves.flatMap(tales => (tales[name.slice(taleCaches.length)] ?? []).map(({url}) => url)))
      if (needed.size === 0) await this.#caches.delete(name)
      else {
        const cache = await this.#caches.open(name)
        for (const {url} of files) {
          const {pathname} = new URL(url)
          if (!needed.has(pathname)) await cache.delete(pathname)
        }
      }
    }
  }

  async #missing(): Promise<{cacheName: string; url: string}[]> {
    const names = await this.#caches.keys()
    const saved = Object.entries(this.ofShelf).filter(([slug]) => names.includes(taleCaches + slug))
    const missing = await Promise.all(
      saved.map(async ([slug, files]) =>
        (await missingFiles(this.#caches, slug, files)).map(({url}) => ({cacheName: taleCaches + slug, url}))
      )
    )
    return missing.flat()
  }

  async #take(cacheName: string, url: string): Promise<void> {
    if (!(await this.#caches.has(cacheName))) return
    const response = await download(url)
    if (await this.#caches.has(cacheName)) await (await this.#caches.open(cacheName)).put(url, response)
  }
}
