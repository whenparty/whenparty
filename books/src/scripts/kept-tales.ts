export type TaleFile = {readonly url: string; readonly bytes: number}
export type TaleFiles = readonly TaleFile[]
export type Tales = {readonly [slug: string]: TaleFiles}

export const shelfCaches = '/assets/offline-'
export const taleCaches = '/tale/'
export const talesOfShelf = '/tales.json'

export const storedShelves = async (caches: CacheStorage): Promise<Tales[]> => {
  const names = (await caches.keys()).filter(name => name.startsWith(shelfCaches))
  const lists = await Promise.all(names.map(cacheName => caches.match(talesOfShelf, {cacheName})))
  return Promise.all(lists.flatMap(list => (list ? [list.json() as Promise<Tales>] : [])))
}

export const missingFiles = async (caches: CacheStorage, slug: string, files: TaleFiles): Promise<TaleFiles> => {
  const stored = await Promise.all(files.map(({url}) => caches.match(url, {cacheName: taleCaches + slug})))
  return files.filter((_, index) => !stored[index])
}

export class KeptTales {
  readonly #caches: CacheStorage

  constructor(caches: CacheStorage) {
    this.#caches = caches
  }

  async isWhole(slug: string): Promise<boolean> {
    const files = (await storedShelves(this.#caches)).at(-1)?.[slug]
    return !!files && (await missingFiles(this.#caches, slug, files)).length === 0
  }

  async missing(slug: string, filesOfPage: TaleFiles): Promise<TaleFiles> {
    const shelves = await storedShelves(this.#caches)
    const isPageStored = shelves.some(tales => JSON.stringify(tales[slug]) === JSON.stringify(filesOfPage))
    const files = isPageStored ? shelves.at(-1)![slug] : filesOfPage
    return missingFiles(this.#caches, slug, files ?? [])
  }

  async add(slug: string, responses: ReadonlyMap<string, Response>): Promise<void> {
    const cache = await this.#caches.open(taleCaches + slug)
    for (const [url, response] of responses) await cache.put(url, response)
  }

  async remove(slug: string): Promise<void> {
    await this.#caches.delete(taleCaches + slug)
  }
}
