import {partsOf, readPack} from '../pack.ts'

const ownCaches = '/assets/offline-'
const pagePatienceMilliseconds = 3000
const filePatienceMilliseconds = 10_000
const aboutThePackItself = ['cache-control', 'content-encoding', 'content-length', 'vary']

const after = <Result>(milliseconds: number, result: Result): Promise<Result> =>
  new Promise(resolve => setTimeout(() => resolve(result), milliseconds))

export class OfflineStore {
  readonly #caches: CacheStorage
  readonly #packUrl: string

  constructor(caches: CacheStorage, packUrl: string) {
    this.#caches = caches
    this.#packUrl = packUrl
  }

  async fill(): Promise<void> {
    const response = await fetch(this.#packUrl)
    if (!response.ok || !response.body) throw new Error(`The files for the app did not load: ${response.status}`)
    const headers = new Headers(response.headers)
    for (const name of aboutThePackItself) headers.delete(name)
    const cache = await this.#caches.open(this.#packUrl)
    for await (const {entry, bytes} of readPack(partsOf(response.body))) {
      headers.set('content-type', entry.type!)
      await cache.put(entry.name, new Response(bytes, {headers}))
    }
    if (!(await this.#caches.has(this.#packUrl))) throw new Error('Another build has deleted the files for the app')
  }

  async dropEarlier(): Promise<void> {
    const inOrderMade = await this.#caches.keys()
    const earlier = inOrderMade.slice(0, Math.max(0, inOrderMade.indexOf(this.#packUrl))).filter(name => name.startsWith(ownCaches))
    await Promise.all(earlier.map(name => this.#caches.delete(name)))
  }

  answer(request: Request): Promise<Response> | undefined {
    const {origin, pathname} = new URL(request.url)
    if (request.method !== 'GET' || origin !== location.origin) return undefined
    if (request.mode === 'navigate') return this.#page(request, pathname)
    if (pathname.startsWith('/assets/')) return this.#file(request, pathname)
    return undefined
  }

  async #page(request: Request, pathname: string): Promise<Response> {
    const stored = await this.#caches.match(pathname, {cacheName: this.#packUrl})
    if (!stored) return fetch(request)
    const fresh = fetch(request).then(
      response => (response.status < 500 ? response : stored),
      () => stored
    )
    return Promise.race([fresh, after(pagePatienceMilliseconds, stored)])
  }

  async #file(request: Request, pathname: string): Promise<Response> {
    const stored = await this.#caches.match(pathname)
    return stored ?? Promise.race([fetch(request), after(filePatienceMilliseconds, Response.error())])
  }
}
