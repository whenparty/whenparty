import assert from 'node:assert/strict'
import {beforeEach, test} from 'node:test'
import {pack} from '../../build/pack.ts'
import {type Picture, Pictures} from '../scripts/theatre/pictures.ts'
import {type Event, type State, table} from './pictures.states.ts'

const packOfTwo = new Uint8Array(
  pack([
    {name: 'fir', content: Buffer.from('tall')},
    {name: 'truck', content: Buffer.from('a wide one')}
  ])
)
const sizes: Record<string, {width: number; height: number}> = {tall: {width: 1, height: 4}, 'a wide one': {width: 6, height: 3}}

let requests = 0
let errors: Error[] = []
let cutOff = false
let refusal: number | undefined
let send: (part: Uint8Array) => Promise<void>

const FakeImageBitmap = async (picture: Blob, {resizeWidth}: ImageBitmapOptions = {}): Promise<{width: number; height: number}> => {
  const {width, height} = sizes[await picture.text()]!
  return resizeWidth ? {width: resizeWidth, height: (height * resizeWidth) / width} : {width, height}
}
const FakeFetch = async (_: string, {signal}: {signal: AbortSignal}): Promise<Response> => {
  signal.throwIfAborted()
  requests++
  if (refusal) return new Response('', {status: refusal})
  const {readable, writable} = new TransformStream<Uint8Array>()
  const sending = writable.getWriter()
  let sent = false
  signal.addEventListener('abort', () => {
    if (sent) return
    cutOff = true
    void sending.abort(signal.reason)
  })
  send = async part => {
    sent = true
    void sending.write(part)
    await sending.close()
    await answered()
  }
  return new Response(readable)
}
const answered = (): Promise<void> => new Promise(resolve => setImmediate(resolve))

Object.assign(globalThis, {createImageBitmap: FakeImageBitmap, fetch: FakeFetch})
console.warn = (error: Error) => errors.push(error)

beforeEach(() => {
  requests = 0
  errors = []
  refusal = undefined
})

const reach: {readonly [S in State]: (pictures: Pictures) => Promise<void>} = {
  missing: async pictures => {
    await reach.coming(pictures)
    await happen.packBreaks(pictures)
  },
  coming: async pictures => {
    void pictures.ask()
    await answered()
  },
  here: async pictures => {
    await reach.coming(pictures)
    await happen.packArrives(pictures)
  },
  stopped: async pictures => {
    await reach.coming(pictures)
    await happen.stop(pictures)
  }
}

const happen: {readonly [E in Event]: (pictures: Pictures) => Promise<void>} = {
  ask: async pictures => {
    void pictures.ask()
    await answered()
  },
  packArrives: () => send(packOfTwo),
  packBreaks: () => send(packOfTwo.subarray(0, -1)),
  stop: async pictures => {
    pictures.stop()
    await answered()
  }
}

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    test(`${cell.risk}: ${event} when the pack is ${state}`, async () => {
      const pictures = new Pictures('/pictures.bin', () => {})
      await reach[state](pictures)
      requests = 0
      errors = []
      cutOff = false
      await happen[event](pictures)
      assert.deepEqual({requests, errors: errors.length, here: !!pictures.get('truck'), cutOff}, cell.outcome)
    })
  }

test('a figure has no picture: every picture of the pack comes with its shape', async () => {
  const arrived: Picture[] = []
  const pictures = new Pictures('/pictures.bin', picture => arrived.push(picture))
  await reach.here(pictures)
  assert.deepEqual([pictures.get('fir')!.aspect, pictures.get('truck')!.aspect], [0.25, 2])
  assert.deepEqual(arrived, [pictures.get('fir'), pictures.get('truck')])
  assert.ok(arrived.every(({texture}) => texture.version > 0))
})

test('a figure has no picture: a refused pack is an error with its status', async () => {
  refusal = 503
  await new Pictures('/pictures.bin', () => {}).ask()
  assert.match(errors[0]!.message, /did not load: 503/)
})

test('a figure has no picture: a picture that is still unpacked when the theatre goes does not reach it', async () => {
  const arrived: Picture[] = []
  const pictures = new Pictures('/pictures.bin', picture => {
    arrived.push(picture)
    pictures.stop()
  })
  await reach.here(pictures)
  assert.equal(arrived.length, 1)
})

test('an iPhone runs out of memory: a picture is unpacked in the width asked for it, and the others in their own', async () => {
  const pictures = new Pictures(
    '/pictures.bin',
    () => {},
    name => (name === 'truck' ? 2 : undefined)
  )
  await reach.here(pictures)
  assert.deepEqual([pictures.get('fir')!.texture.image, pictures.get('truck')!.texture.image], [sizes.tall, {width: 2, height: 1}])
})
