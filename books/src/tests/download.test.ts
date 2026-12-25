import assert from 'node:assert/strict'
import {test} from 'node:test'
import {download} from '../scripts/download.ts'

let pour!: ReadableStreamDefaultController<Uint8Array>
let isCutOff = false
let respond: () => Promise<Response>
const FakeFetch = async (_: string, {signal}: RequestInit): Promise<Response> => {
  isCutOff = false
  signal!.addEventListener('abort', () => (isCutOff = true))
  return respond()
}
Object.assign(globalThis, {fetch: FakeFetch})

const answers = {
  slowly: async () => new Response(new ReadableStream({start: into => void (pour = into)})),
  silence: () => new Promise<Response>(() => {})
}
const settled = (): Promise<void> => new Promise(resolve => setImmediate(resolve))

test('the ring stands still for ever: a site that does not answer counts as gone after 20 s, and not before', async ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']})
  respond = answers.silence
  let failure: Error | undefined
  download('/voice/1.mp3').catch((error: Error) => (failure = error))
  await settled()
  mock.timers.tick(19_999)
  await settled()
  assert.equal(failure, undefined)
  mock.timers.tick(1)
  await settled()
  assert.match(failure!.message, /did not answer/)
  assert.equal(isCutOff, true)
})

test('the ring stands still for ever: a network that falls silent in the middle counts as gone 20 s after its last bytes', async ({
  mock
}) => {
  mock.timers.enable({apis: ['setTimeout']})
  respond = answers.slowly
  let failure: Error | undefined
  download('/voice/1.mp3').catch((error: Error) => (failure = error))
  await settled()
  mock.timers.tick(15_000)
  pour.enqueue(new Uint8Array(5))
  await settled()
  mock.timers.tick(19_999)
  await settled()
  assert.equal(failure, undefined)
  mock.timers.tick(1)
  await settled()
  assert.match(failure!.message, /did not answer/)
  assert.equal(isCutOff, true)
})

test('a stored file breaks: it keeps the headers of the site apart from those of the body on its way', async () => {
  respond = async () =>
    new Response('la la', {
      headers: {
        'content-type': 'audio/mpeg',
        etag: '"1"',
        'content-encoding': 'gzip',
        'content-length': '3',
        'cache-control': 'immutable',
        vary: 'Accept-Encoding'
      }
    })
  const file = await download('/voice/1.mp3')
  assert.deepEqual([await file.text(), Object.fromEntries(file.headers)], ['la la', {'content-type': 'audio/mpeg', etag: '"1"'}])
})
