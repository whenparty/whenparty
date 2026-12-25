import assert from 'node:assert/strict'
import {beforeEach, test} from 'node:test'
import type {Tales} from '../scripts/kept-tales.ts'
import {SavedTales} from '../scripts/worker/saved-tales.ts'
import {FakeCaches} from './caches.ts'

const mouse = '/tale/mouse-and-bird'
const cat = '/tale/cat'
const tale = (...urls: string[]) => urls.map(url => ({url, bytes: 1}))
const first: Tales = {'mouse-and-bird': tale('/assets/tale-1.js', '/voice/1.mp3'), cat: tale('/assets/tale-c.js')}
const second: Tales = {
  'mouse-and-bird': tale('/assets/tale-1.js', '/voice/2.mp3', '/assets/pictures-2.bin'),
  cat: tale('/assets/tale-c.js')
}

let caches: FakeCaches
let asked: string[] = []
let answer: (url: string) => Promise<Response>
const FakeFetch = (url: string): Promise<Response> => {
  asked.push(url)
  return answer(url)
}
Object.assign(globalThis, {fetch: FakeFetch})

const savedTales = (tales: Tales): SavedTales => new SavedTales(caches as unknown as CacheStorage, tales)
const store = async (cache: string, ...paths: string[]): Promise<void> => {
  const opened = await caches.open(cache)
  for (const path of paths) await opened.put(path, new Response(path))
}
const storeShelf = async (build: string, tales: Tales): Promise<void> =>
  (await caches.open(`/assets/offline-${build}.bin`)).put('/tales.json', new Response(JSON.stringify(tales)))
const settled = (): Promise<void> => new Promise(resolve => setImmediate(resolve))

beforeEach(() => {
  caches = new FakeCaches()
  asked = []
  answer = async url => new Response(url)
})

test('an update breaks a saved tale: only its changed files load, a new recording too, and the earlier files stay beside them', async () => {
  await store(mouse, '/assets/tale-1.js', '/voice/1.mp3')
  await savedTales(second).update()
  assert.deepEqual(asked, ['/voice/2.mp3', '/assets/pictures-2.bin'])
  assert.deepEqual(caches.pathsIn(mouse), ['/assets/tale-1.js', '/voice/1.mp3', '/voice/2.mp3', '/assets/pictures-2.bin'])
})

test('the app takes a tale without a press: an update loads nothing of a tale that is not saved', async () => {
  await savedTales(second).update()
  assert.deepEqual([asked, await caches.keys()], [[], []])
})

test('an update breaks a saved tale: a tale that the new build lacks does not hold it up', async () => {
  await store(cat, '/assets/tale-c.js')
  await savedTales({}).update()
  assert.deepEqual([asked, caches.pathsIn(cat)], [[], ['/assets/tale-c.js']])
})

test('an update breaks a saved tale: the next try goes on from the files that have come', async () => {
  await store(mouse, '/assets/tale-1.js')
  answer = async url => new Response(url, {status: url === '/voice/2.mp3' ? 200 : 503})
  await assert.rejects(savedTales(second).update(), /503/)
  answer = async url => new Response(url)
  asked = []
  await savedTales(second).update()
  assert.deepEqual(asked, ['/assets/pictures-2.bin'])
})

test('the proxy refuses the files of an update: 0.1 s lies between two requests', async ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']})
  await store(mouse, '/assets/tale-1.js')
  void savedTales(second).update()
  for (let turn = 0; turn < 20; turn++) await settled()
  mock.timers.tick(99)
  for (let turn = 0; turn < 20; turn++) await settled()
  assert.equal(asked.length, 1)
  mock.timers.tick(1)
  for (let turn = 0; turn < 20; turn++) await settled()
  assert.equal(asked.length, 2)
})

test('the app takes a tale without a press: a tale that the reader deletes during an update does not come back', async () => {
  await store(mouse, '/assets/tale-1.js')
  answer = async url => {
    await caches.delete(mouse)
    return new Response(url)
  }
  await savedTales(second).update()
  assert.deepEqual([asked, await caches.keys()], [['/voice/2.mp3'], []])
})

test('a saved tale lacks a file: a file that two tales share lies in the store of each', async () => {
  await store(mouse, '/assets/tale-shared.js')
  await store(cat)
  await savedTales({'mouse-and-bird': tale('/assets/tale-shared.js'), cat: tale('/assets/tale-shared.js')}).update()
  assert.deepEqual(caches.pathsIn(cat), ['/assets/tale-shared.js'])
})

test('an update breaks a saved tale: a tale that the reader saves during an update gets the files of the new build too', async () => {
  await store(cat)
  answer = async url => {
    if (url === '/assets/tale-c.js') await store(mouse, '/assets/tale-1.js', '/voice/1.mp3')
    return new Response(url)
  }
  await savedTales(second).update()
  assert.deepEqual(asked, ['/assets/tale-c.js', '/voice/2.mp3', '/assets/pictures-2.bin'])
})

test('files of earlier builds stay: what no stored shelf needs goes, and with it a tale that no build has', async () => {
  await store(mouse, '/assets/tale-1.js', '/voice/1.mp3', '/voice/2.mp3', '/assets/pictures-2.bin')
  await store(cat, '/assets/tale-c.js')
  await store('other', '/page')
  await savedTales({'mouse-and-bird': second['mouse-and-bird']!}).dropUnneeded()
  assert.deepEqual(await caches.keys(), [mouse, 'other'])
  assert.deepEqual(caches.pathsIn(mouse), ['/assets/tale-1.js', '/voice/2.mp3', '/assets/pictures-2.bin'])
})

test('two deploys in a row break a saved tale: the files that a later stored shelf needs stay', async () => {
  await store(mouse, '/assets/tale-1.js', '/voice/1.mp3', '/voice/2.mp3', '/assets/pictures-2.bin')
  await storeShelf('two', second)
  await caches.open('/assets/offline-three.bin')
  await savedTales({cat: first.cat!}).dropUnneeded()
  assert.deepEqual(caches.pathsIn(mouse), ['/assets/tale-1.js', '/voice/2.mp3', '/assets/pictures-2.bin'])
})
