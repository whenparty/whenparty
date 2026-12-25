import assert from 'node:assert/strict'
import {beforeEach, test} from 'node:test'
import {pack} from '../../build/pack.ts'
import type {Tales} from '../scripts/kept-tales.ts'
import {OfflineStore} from '../scripts/worker/offline-store.ts'
import {SavedTales} from '../scripts/worker/saved-tales.ts'
import {FakeCaches} from './caches.ts'

const site = 'https://books.when.party'
const text = (content: string): Uint8Array => Buffer.from(content)
const packOf = (build: string): Uint8Array =>
  pack([
    {name: '/andrew/', type: 'text/html; charset=utf-8', content: text(`shelf of ${build}`)},
    {name: `/assets/theatre-${build}.js`, type: 'text/javascript', content: text(`theatre of ${build}`)}
  ])

let asked: string[] = []
let lastAsked: unknown
let answer: () => Promise<Response>
const FakeFetch = (request: string | {url: string}): Promise<Response> => {
  lastAsked = request
  asked.push(typeof request === 'string' ? request : request.url)
  return answer()
}
Object.assign(globalThis, {fetch: FakeFetch, location: {origin: site}})

const answers = {
  page: async () => new Response('fresh page'),
  nothing: () => Promise.reject(new TypeError('Failed to fetch')),
  silence: () => new Promise<Response>(() => {}),
  status: (status: number) => async () => new Response(`answer ${status}`, {status}),
  pack: (content: Uint8Array) => async () =>
    new Response(new Uint8Array(content), {
      headers: {
        'content-type': 'application/octet-stream',
        'content-encoding': 'gzip',
        'content-length': '7',
        'cache-control': 'public, max-age=31536000, immutable',
        vary: 'Accept-Encoding',
        'content-security-policy': "default-src 'self'"
      }
    })
}

const settled = (): Promise<void> => new Promise(resolve => setImmediate(resolve))
const request = (path: string, method = 'GET'): Request => {
  const {href, pathname} = new URL(path, site)
  return {method, mode: pathname.endsWith('/') ? 'navigate' : 'cors', url: href, headers: new Headers()} as Request
}

let caches: FakeCaches
const storeOf = (build: string, tales: Tales = {}): OfflineStore => {
  const storage = caches as unknown as CacheStorage
  return new OfflineStore(storage, `/assets/offline-${build}.bin`, new SavedTales(storage, tales))
}
const filled = async (build: string): Promise<OfflineStore> => {
  const store = storeOf(build)
  answer = answers.pack(packOf(build))
  await store.fill()
  asked = []
  return store
}
const fillingSlowly = async (build: string): Promise<{store: OfflineStore; finish: () => Promise<void>}> => {
  const content = new Uint8Array(packOf(build))
  let pour!: ReadableStreamDefaultController<Uint8Array>
  answer = async () => new Response(new ReadableStream({start: into => void (pour = into)}))
  const store = storeOf(build)
  const filling = store.fill()
  pour.enqueue(content.slice(0, -1))
  for (let turn = 0; turn < 20; turn++) await settled()
  const finish = (): Promise<void> => {
    pour.enqueue(content.slice(-1))
    pour.close()
    return filling
  }
  return {store, finish}
}
const nothingNext = {installing: null, waiting: null}
const next = {} as ServiceWorker
const said = async (response: Promise<Response> | undefined): Promise<string> => (await response!).text()

beforeEach(() => {
  caches = new FakeCaches()
  asked = []
})

test('the app shows an old build: with a network, a page comes from the site', async () => {
  const store = await filled('one')
  answer = answers.page
  assert.equal(await said(store.answer(request('/andrew/'))), 'fresh page')
})

for (const [name, lost] of [
  ['there is no network', answers.nothing],
  ['the proxy or the site answers 500', answers.status(500)]
] as const)
  test(`the shelf does not open without a network: ${name}`, async () => {
    const store = await filled('one')
    answer = lost
    assert.equal(await said(store.answer(request('/andrew/?from=home'))), 'shelf of one')
  })

test('the shelf does not open without a network: an answer below 500 is the answer of the site', async () => {
  const store = await filled('one')
  answer = answers.status(499)
  assert.equal(await said(store.answer(request('/andrew/'))), 'answer 499')
})

test('the start hangs in a network that does not answer: the stored page comes after 3 s, and not before', async ({mock}) => {
  const store = await filled('one')
  mock.timers.enable({apis: ['setTimeout']})
  answer = answers.silence
  let shown: string | undefined
  void said(store.answer(request('/andrew/'))).then(page => (shown = page))
  await settled()
  mock.timers.tick(2999)
  await settled()
  assert.equal(shown, undefined)
  mock.timers.tick(1)
  await settled()
  assert.equal(shown, 'shelf of one')
})

test('the shelf does not open without a network: a page that the app lacks waits for the site', async ({mock}) => {
  const store = await filled('one')
  mock.timers.enable({apis: ['setTimeout']})
  let arrive = (_: Response): void => {}
  answer = () => new Promise(resolve => (arrive = resolve))
  const page = said(store.answer(request('/andrew/new-tale/')))
  await settled()
  mock.timers.tick(60_000)
  await settled()
  arrive(new Response('a new tale'))
  assert.equal(await page, 'a new tale')
})

test('two builds mix: a page comes from its own build and a hashed file from the build that has it, without a request', async () => {
  const [one, two] = [await filled('one'), await filled('two')]
  answer = answers.nothing
  assert.equal(await said(one.answer(request('/andrew/'))), 'shelf of one')
  assert.equal(await said(two.answer(request('/andrew/'))), 'shelf of two')
  asked = []
  assert.equal(await said(one.answer(request('/assets/theatre-two.js'))), 'theatre of two')
  assert.equal(await said(two.answer(request('/assets/theatre-one.js'))), 'theatre of one')
  assert.deepEqual(asked, [])
})

test('a pressed book waits without end in a network that does not answer: a file that the app lacks fails after 10 s, and not before', async ({
  mock
}) => {
  const store = await filled('one')
  mock.timers.enable({apis: ['setTimeout']})
  answer = answers.silence
  let response: Response | undefined
  void store.answer(request('/assets/tale-one.js'))!.then(came => (response = came))
  await settled()
  mock.timers.tick(9999)
  await settled()
  assert.equal(response, undefined)
  mock.timers.tick(1)
  await settled()
  assert.equal((response as Response | undefined)?.type, 'error')
})

test('a pressed book finds no scenes: with a network, a file that the app lacks comes from the site', async () => {
  const store = await filled('one')
  answer = answers.page
  assert.equal(await said(store.answer(request('/assets/tale-one.js'))), 'fresh page')
  assert.deepEqual(asked, [`${site}/assets/tale-one.js`])
})

for (const [name, other] of [
  ['a voice asked for in another way', request('/voice/mouse-and-bird.074efdad.mp3', 'POST')],
  ['a file of another site', request('https://static.cloudflareinsights.com/assets/beacon.js')],
  ['a file that no build hashes', request('/app/manifest.json')],
  ['a request that is no GET', request('/assets/theatre-one.js', 'HEAD')]
] as const)
  test(`the app stands between the page and the site where it should not: ${name} goes to the network`, async () => {
    const store = await filled('one')
    assert.equal(store.answer(other), undefined)
  })

test('the proxy refuses the install: it asks once, also for 50 tales', async () => {
  const pages = Array.from({length: 50}, (_, tale) => ({name: `/andrew/tale-${tale}/`, type: 'text/html', content: text(`tale ${tale}`)}))
  answer = answers.pack(pack(pages))
  await storeOf('fifty').fill()
  assert.deepEqual(asked, ['/assets/offline-fifty.bin'])
  answer = answers.nothing
  assert.equal(await said(storeOf('fifty').answer(request('/andrew/tale-49/'))), 'tale 49')
})

test('a stored page breaks: it has its own type and the policy of the site, and no headers of the pack’s body', async () => {
  const store = await filled('one')
  answer = answers.nothing
  const page = await store.answer(request('/andrew/'))!
  assert.deepEqual(Object.fromEntries(page.headers), {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': "default-src 'self'"
  })
})

for (const [name, broken, message] of [
  ['the network is gone', answers.nothing, /Failed to fetch/],
  ['the proxy refuses it', answers.status(503), /503/],
  ['it breaks off', answers.pack(packOf('two').subarray(0, -1)), /ended too early/]
] as const)
  test(`a failed update breaks the app: ${name}, and the earlier build goes on`, async () => {
    const one = await filled('one')
    answer = broken
    await assert.rejects(storeOf('two').fill(), message)
    answer = answers.nothing
    assert.equal(await said(one.answer(request('/andrew/'))), 'shelf of one')
  })

test('files of earlier builds stay: only the files of this build and what others keep remain', async () => {
  await filled('one')
  const two = await filled('two')
  await caches.open('tales')
  await two.takeOver(nothingNext)
  assert.deepEqual(await caches.keys(), ['/assets/offline-two.bin', 'tales'])
})

test('two deploys in a row break the app: a build that takes over keeps the store that a later one still fills', async () => {
  await filled('one')
  const two = await filled('two')
  const {store: three, finish} = await fillingSlowly('three')
  await two.takeOver({...nothingNext, installing: next})
  await finish()
  await three.takeOver(nothingNext)
  answer = answers.nothing
  assert.equal(await said(three.answer(request('/andrew/'))), 'shelf of three')
  assert.deepEqual(await caches.keys(), ['/assets/offline-three.bin'])
})

test('two deploys in a row break the app: a build that takes over keeps the store of a later one that waits', async () => {
  const one = await filled('one')
  await filled('two')
  await one.takeOver({...nothingNext, waiting: next})
  assert.deepEqual(await caches.keys(), ['/assets/offline-one.bin', '/assets/offline-two.bin'])
})

test('after a rollback, a press on «Сохранить» is lost: the first build installed again leaves no later store', async () => {
  await filled('one')
  await filled('two')
  await caches.open('tales')
  const one = await filled('one')
  await one.takeOver(nothingNext)
  assert.deepEqual(await caches.keys(), ['/assets/offline-one.bin', 'tales'])
})

test('a rollback breaks the app: the first build installed again after the second opens without a network', async () => {
  await filled('one')
  await filled('two')
  const one = await filled('one')
  await one.takeOver(nothingNext)
  answer = answers.nothing
  assert.equal(await said(one.answer(request('/andrew/'))), 'shelf of one')
})

test('a rollback breaks the app: when the second build deletes the store that the first fills again, the install fails and the second goes on', async () => {
  await filled('one')
  const two = await filled('two')
  const {finish} = await fillingSlowly('one')
  await two.takeOver(nothingNext)
  await assert.rejects(finish(), /deleted/)
  answer = answers.nothing
  assert.equal(await said(two.answer(request('/andrew/'))), 'shelf of two')
})

test('a rollback breaks the app: a build that takes over without its store deletes no other', async () => {
  await filled('one')
  await filled('two')
  await storeOf('three').takeOver(nothingNext)
  assert.deepEqual(await caches.keys(), ['/assets/offline-one.bin', '/assets/offline-two.bin'])
})

const voice = '/voice/mouse-and-bird.074efdad.mp3'

for (const method of ['GET', 'HEAD'])
  test(`the voice does not play: a ${method} for a voice that the app lacks goes to the network as it is`, async () => {
    const store = await filled('one')
    answer = answers.status(206)
    const forVoice = request(voice, method)
    assert.equal((await store.answer(forVoice)!).status, 206)
    assert.equal(lastAsked, forVoice, 'with its Range')
    assert.equal(asked.length, 1)
  })

test('the voice does not play: a voice with a query, which the site does not have, goes to the network', async () => {
  const store = await filled('one')
  await (await caches.open('/tale/mouse-and-bird')).put(voice, new Response('la'))
  answer = answers.status(404)
  assert.equal((await store.answer(request(`${voice}?again`))!).status, 404)
})

test('a saved tale does not play without a network: its voice, its scenes and its pictures come from the store', async () => {
  const store = await filled('one')
  const files = [voice, '/assets/tale-one.js', '/assets/pictures-one.bin']
  for (const file of files) await (await caches.open('/tale/mouse-and-bird')).put(file, new Response(file))
  answer = answers.nothing
  assert.deepEqual(await Promise.all(files.map(file => said(store.answer(request(file))))), files)
  assert.deepEqual(asked, [])
})

test('an update breaks a saved tale: the shelf counts as stored only once the changed files of the tale are stored too', async () => {
  const tales = {'mouse-and-bird': [{url: '/assets/tale-two.js', bytes: 3}]}
  await caches.open('/tale/mouse-and-bird')
  let arrive = (_: Response): void => {}
  answer = answers.pack(packOf('two'))
  const filling = storeOf('two', tales).fill()
  answer = () => new Promise(resolve => (arrive = resolve))
  while (asked.length < 2) await settled()
  const shelf = '/assets/offline-two.bin'
  assert.equal(await caches.match('/tales.json', {cacheName: shelf}), undefined)
  arrive(new Response('two'))
  await filling
  assert.deepEqual(await (await caches.match('/tales.json', {cacheName: shelf}))!.json(), tales)
  assert.deepEqual(caches.pathsIn('/tale/mouse-and-bird'), ['/assets/tale-two.js'])
})

test('an update breaks a saved tale: without its changed files the update fails, and the shelf does not count as stored', async () => {
  await caches.open('/tale/mouse-and-bird')
  answer = answers.pack(packOf('two'))
  const filling = storeOf('two', {'mouse-and-bird': [{url: '/assets/tale-two.js', bytes: 3}]}).fill()
  answer = answers.nothing
  await assert.rejects(filling, /Failed to fetch/)
  assert.equal(await caches.match('/tales.json', {cacheName: '/assets/offline-two.bin'}), undefined)
})

test('files of earlier builds stay: a build that takes over removes the files of a saved tale that no build needs', async () => {
  const tale = await caches.open('/tale/mouse-and-bird')
  for (const file of ['/assets/tale-one.js', '/assets/tale-two.js']) await tale.put(file, new Response(file))
  await filled('one')
  answer = answers.pack(packOf('two'))
  const two = storeOf('two', {'mouse-and-bird': [{url: '/assets/tale-two.js', bytes: 3}]})
  await two.fill()
  assert.deepEqual(caches.pathsIn('/tale/mouse-and-bird'), ['/assets/tale-one.js', '/assets/tale-two.js'])
  await two.takeOver(nothingNext)
  assert.deepEqual(caches.pathsIn('/tale/mouse-and-bird'), ['/assets/tale-two.js'])
})
