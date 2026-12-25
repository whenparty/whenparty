export class FakeCaches {
  readonly kept = new Map<string, Map<string, Response>>()
  isFull = false

  async open(name: string) {
    const cache = this.kept.get(name) ?? new Map<string, Response>()
    this.kept.set(name, cache)
    return {
      put: async (path: string, response: Response): Promise<void> => {
        if (this.isFull) throw new DOMException('no room', 'QuotaExceededError')
        cache.set(path, response)
      },
      keys: async (): Promise<{url: string}[]> => [...cache.keys()].map(path => ({url: `https://books.when.party${path}`})),
      delete: async (path: string): Promise<boolean> => cache.delete(path)
    }
  }

  async match(path: string, {cacheName}: {cacheName?: string} = {}): Promise<Response | undefined> {
    const found = [...this.kept].find(([name, cache]) => (!cacheName || name === cacheName) && cache.has(path))
    return found?.[1].get(path)!.clone()
  }

  async has(name: string): Promise<boolean> {
    return this.kept.has(name)
  }

  async keys(): Promise<string[]> {
    return [...this.kept.keys()]
  }

  async delete(name: string): Promise<boolean> {
    return this.kept.delete(name)
  }

  pathsIn(name: string): string[] | undefined {
    const cache = this.kept.get(name)
    return cache && [...cache.keys()]
  }
}
