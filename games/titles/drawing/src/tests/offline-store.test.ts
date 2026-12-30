import assert from 'node:assert/strict'
import {beforeEach, test} from 'node:test'
import {type Build, OfflineStore} from '../worker/offline-store.ts'

const site = 'https://games.when.party'
const page = '/drawing/'
const scriptOf = (build: string): string => `/drawing/assets/index-${build}.js`
const buildOf = (name: string): Build => ({name, files: [page, scriptOf(name)]})

class FakeCaches {
  readonly #stores = new Map<string, Map<string, Response>>()

  async open(name: string) {
    const store = this.#stores.get(name) ?? new Map<string, Response>()
    this.#stores.set(name, store)
    return {
      addAll: async (paths: readonly string[]): Promise<void> => {
        const responses = await Promise.all(paths.map(path => fetch(path)))
        if (responses.some(({ok}) => !ok)) throw new TypeError('Request failed')
        paths.forEach((path, place) => store.set(path, responses[place]))
      }
    }
  }

  async match(path: string, {cacheName}: {cacheName: string}): Promise<Response | undefined> {
    return this.#stores.get(cacheName)?.get(path)?.clone()
  }

  async keys(): Promise<string[]> {
    return [...this.#stores.keys()]
  }

  async delete(name: string): Promise<boolean> {
    return this.#stores.delete(name)
  }
}

let answer: (path: string) => Promise<Response>
const FakeFetch = (request: string | Request): Promise<Response> => {
  const {pathname} = new URL(typeof request === 'string' ? request : request.url, site)
  return answer(pathname)
}
Object.assign(globalThis, {fetch: FakeFetch, location: {origin: site}})

const answers = {
  build: (name: string) => async (path: string) => new Response(`${path} of ${name}`),
  nothing: () => Promise.reject(new TypeError('Failed to fetch')),
  silence: () => new Promise<Response>(() => {})
}

let caches: FakeCaches
const storeOf = (build: string): OfflineStore => new OfflineStore(caches as unknown as CacheStorage, buildOf(build))
const filled = async (build: string): Promise<OfflineStore> => {
  const store = storeOf(build)
  answer = answers.build(build)
  await store.fill()
  return store
}
const requestFor = (address: string, method = 'GET'): Request => new Request(new URL(address, site), {method})
const shown = async (store: OfflineStore, address: string): Promise<string | undefined> => (await store.answer(requestFor(address)))?.text()
const noneComing = {installing: null, waiting: null}
const coming = {} as ServiceWorker

beforeEach(() => {
  caches = new FakeCaches()
})

for (const file of [page, `${page}?from=home`, scriptOf('one')])
  test(`the game waits for the site: ${file} comes from the store at once, whatever the site does`, async () => {
    const store = await filled('one')
    answer = answers.silence
    const {pathname} = new URL(file, site)
    assert.equal(await shown(store, file), `${pathname} of one`)
  })

for (const file of [page, scriptOf('one')])
  test(`the game never opens again once the browser has dropped the stored files: ${file} comes from the site`, async () => {
    answer = answers.build('the site')
    assert.equal(await shown(storeOf('one'), file), `${file} of the site`)
  })

for (const [what, request] of [
  ['the page of another game', requestFor('/tictactoe/')],
  ['a request that is no GET', requestFor(page, 'HEAD')],
  ['the same path of another site', requestFor(`https://static.cloudflareinsights.com${page}`)]
] as const)
  test(`the worker stands between a page and the site where it should not: ${what} goes to the network`, async () => {
    const store = await filled('one')
    assert.equal(store.answer(request), undefined)
  })

test('a build stored in part takes the place of a whole one: its install fails when a file does not come', async () => {
  answer = async path => new Response(path, {status: path === page ? 200 : 503})
  await assert.rejects(storeOf('one').fill(), TypeError)
})

test('files of old builds stay, or the other games lose theirs: a build that takes over deletes only old builds of this game', async () => {
  for (const name of ['tictactoe:one', 'whenparty:drawing:one']) await caches.open(name)
  await filled('one')
  const two = await filled('two')
  await two.takeOver(noneComing)
  assert.deepEqual(await caches.keys(), ['tictactoe:one', 'whenparty:drawing:one', 'drawing:two'])
})

for (const [when, registration] of [
  ['is being stored', {...noneComing, installing: coming}],
  ['waits', {...noneComing, waiting: coming}]
] as const)
  test(`two deploys in a row break the game: a build that takes over keeps the files of the next one, which ${when}`, async () => {
    const one = await filled('one')
    const two = await filled('two')
    await one.takeOver(registration)
    answer = answers.nothing
    assert.equal(await shown(two, page), `${page} of two`)
  })
