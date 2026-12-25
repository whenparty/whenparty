import {load} from '../download.ts'
import {shelfCaches, talesOfShelf} from '../kept-tales.ts'
import {readPack} from '../pack.ts'
import type {SavedTales} from './saved-tales.ts'
import {voiceAnswer} from './voice-answer.ts'

const pagePatienceMilliseconds = 3000
const filePatienceMilliseconds = 10_000

const after = <Result>(milliseconds: number, result: Result): Promise<Result> =>
  new Promise(resolve => setTimeout(() => resolve(result), milliseconds))

export class OfflineStore {
  readonly #caches: CacheStorage
  readonly #packUrl: string
  readonly #tales: SavedTales

  constructor(caches: CacheStorage, packUrl: string, tales: SavedTales) {
    this.#caches = caches
    this.#packUrl = packUrl
    this.#tales = tales
  }

  async fill(): Promise<void> {
    const {headers, parts} = await load(this.#packUrl)
    const cache = await this.#caches.open(this.#packUrl)
    for await (const {entry, bytes} of readPack(parts)) {
      headers.set('content-type', entry.type!)
      await cache.put(entry.name, new Response(bytes, {headers}))
    }
    await this.#tales.update()
    await cache.put(talesOfShelf, Response.json(this.#tales.ofShelf))
    if (!(await this.#caches.has(this.#packUrl))) throw new Error('Another build has deleted the files for the app')
  }

  async takeOver(registration: Pick<ServiceWorkerRegistration, 'installing' | 'waiting'>): Promise<void> {
    const inOrderMade = (await this.#caches.keys()).filter(name => name.startsWith(shelfCaches))
    const isNextComing = registration.installing || registration.waiting
    const own = inOrderMade.indexOf(this.#packUrl)
    const unneeded = inOrderMade.filter((_, place) => own >= 0 && (place < own || (place > own && !isNextComing)))
    await Promise.all(unneeded.map(name => this.#caches.delete(name)))
    await this.#tales.dropUnneeded()
  }

  answer(request: Request): Promise<Response> | undefined {
    const {origin, pathname, search} = new URL(request.url)
    if (origin !== location.origin) return undefined
    if (pathname.startsWith('/voice/') && ['GET', 'HEAD'].includes(request.method)) return this.#voice(request, pathname + search)
    if (request.method !== 'GET') return undefined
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

  async #voice(request: Request, path: string): Promise<Response> {
    const stored = await this.#caches.match(path)
    return stored ? voiceAnswer(stored, request) : fetch(request)
  }
}
