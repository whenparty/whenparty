const storesOfThisGame = 'drawing:'

export type Build = {
  readonly name: string
  readonly files: readonly string[]
}

export class OfflineStore {
  readonly #caches: CacheStorage
  readonly #build: Build
  readonly #name: string

  constructor(caches: CacheStorage, build: Build) {
    this.#caches = caches
    this.#build = build
    this.#name = `${storesOfThisGame}${build.name}`
  }

  async fill(): Promise<void> {
    const store = await this.#caches.open(this.#name)
    await store.addAll([...this.#build.files])
  }

  async takeOver(registration: Pick<ServiceWorkerRegistration, 'installing' | 'waiting'>): Promise<void> {
    const names = await this.#caches.keys()
    if (registration.installing || registration.waiting) return
    const old = names.filter(name => name.startsWith(storesOfThisGame) && name !== this.#name)
    await Promise.all(old.map(name => this.#caches.delete(name)))
  }

  answer(request: Request): Promise<Response> | undefined {
    const {origin, pathname} = new URL(request.url)
    const isStored = request.method === 'GET' && origin === location.origin && this.#build.files.includes(pathname)
    return isStored ? this.#storedOrFetched(request, pathname) : undefined
  }

  async #storedOrFetched(request: Request, pathname: string): Promise<Response> {
    return (await this.#caches.match(pathname, {cacheName: this.#name})) ?? fetch(request)
  }
}
