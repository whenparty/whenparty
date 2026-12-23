import assert from 'node:assert/strict'
import {test} from 'node:test'
import {RecordedVoice} from '../scripts/theatre/voice.ts'

class FakeAudio {
  src = ''
  currentTime = 0
  paused = true
  heard = false
  began = 0
  readyState = 4
  ended = false
  error: object | null = null
  #muted = false
  readonly #listeners = new Map<string, () => void>()

  get muted(): boolean {
    return this.#muted
  }

  set muted(muted: boolean) {
    this.#muted = muted
    this.heard ||= !muted && !this.paused
  }

  addEventListener(event: string, listener: () => void): void {
    this.#listeners.set(event, listener)
  }

  getAttribute(name: string): string | null {
    return name === 'src' && this.src ? this.src : null
  }

  load(): void {
    this.error = null
    this.currentTime = 0
  }

  async play(): Promise<void> {
    if (this.error) throw new Error('the file did not load')
    this.paused = false
    this.#listeners.get('play')?.()
    if (this.paused) throw Object.assign(new Error('a pause broke the play off'), {name: 'AbortError'})
    this.began++
    this.heard ||= !this.muted
  }

  pause(): void {
    this.paused = true
  }
}

const newVoice = (): {audio: FakeAudio; voice: RecordedVoice} => {
  const audio = new FakeAudio()
  return {audio, voice: new RecordedVoice(audio as unknown as HTMLAudioElement)}
}
const answered = (): Promise<void> => new Promise(resolve => setImmediate(resolve))

test('the voice sounds before the first page: the press only gets the leave to play, without a sound', async () => {
  const {audio, voice} = newVoice()
  voice.prepare('/voice/tale.mp3')
  assert.equal(audio.src, '/voice/tale.mp3')
  await answered()
  assert.deepEqual({paused: audio.paused, heard: audio.heard, began: audio.began}, {paused: true, heard: false, began: 1})
})

test('the voice sounds before the first page: a tale opened again only gets the leave to play too', async () => {
  const {audio, voice} = newVoice()
  await voice.play(0)
  voice.pause()
  voice.prepare('/voice/tale.mp3')
  await answered()
  assert.equal(audio.paused, true)
})

test('the voice sounds before the first page: the sound that the reader turns on while the book opens is not heard until the page starts', async () => {
  const {audio, voice} = newVoice()
  voice.silent = true
  voice.prepare('/voice/tale.mp3')
  voice.silent = false
  await answered()
  assert.deepEqual({paused: audio.paused, heard: audio.heard}, {paused: true, heard: false})
  await voice.play(0)
  assert.equal(audio.heard, true)
})

test('the reader cannot turn the voice off: the recording plays on without sound, and the sound comes back at once', async () => {
  const {audio, voice} = newVoice()
  await voice.play(0)
  voice.silent = true
  assert.deepEqual(
    {silent: voice.silent, muted: audio.muted, paused: audio.paused, sounding: voice.sounding},
    {silent: true, muted: true, paused: false, sounding: true}
  )
  voice.silent = false
  assert.deepEqual({silent: voice.silent, muted: audio.muted, paused: audio.paused}, {silent: false, muted: false, paused: false})
})

test('the reader cannot turn the voice off: the next page starts without sound', async () => {
  const {audio, voice} = newVoice()
  await voice.play(0)
  voice.silent = true
  voice.stop()
  await voice.play(20)
  assert.deepEqual({muted: audio.muted, paused: audio.paused}, {muted: true, paused: false})
})

test('the reader cannot turn the voice off: a paused tale that the reader silences goes on without sound when it is played from outside the page', async () => {
  const {audio, voice} = newVoice()
  await voice.play(0)
  voice.pause()
  voice.silent = true
  audio.heard = false
  await audio.play()
  assert.deepEqual({paused: audio.paused, heard: audio.heard}, {paused: false, heard: false})
})

test('the tale stays silent: a page that comes before the leave to play keeps its voice', async () => {
  const {audio, voice} = newVoice()
  voice.prepare('/voice/tale.mp3')
  void voice.play(0)
  await answered()
  assert.deepEqual({paused: audio.paused, heard: audio.heard}, {paused: false, heard: true})
})

test('the voice starts in the middle: a tale opened again starts from its beginning', async () => {
  const {audio, voice} = newVoice()
  voice.prepare('/voice/tale.mp3')
  audio.currentTime = 40
  voice.prepare('/voice/tale.mp3')
  assert.equal(audio.currentTime, 0)
})

for (const {at, from, second, why} of [
  {at: 20.1, from: 20, second: 20.1, why: 'a tenth of a second away, it reads on without a break'},
  {at: 20.2, from: 20, second: 20, why: 'further away, it goes to the start of the page'},
  {at: 3, from: 20, second: 20, why: 'behind, it goes to the start of the page'}
])
  test(`a page starts with the words of another page: ${why}`, async () => {
    const {audio, voice} = newVoice()
    audio.currentTime = at
    await voice.play(from)
    assert.equal(voice.second, second)
  })

test('the tale stays silent: a voice that did not load is asked for again at the next page', async () => {
  const {audio, voice} = newVoice()
  audio.error = {code: 2}
  assert.equal(voice.failed, true)
  await voice.play(20)
  assert.deepEqual({failed: voice.failed, sounding: voice.sounding, second: voice.second}, {failed: false, sounding: true, second: 20})
})

for (const {paused, readyState, sounding} of [
  {paused: false, readyState: 3, sounding: true},
  {paused: false, readyState: 2, sounding: false},
  {paused: true, readyState: 4, sounding: false}
])
  test(`the picture runs ahead of the voice: ${paused ? 'a paused' : 'a playing'} voice with data ${readyState} ${sounding ? 'sounds' : 'does not sound'}`, () => {
    const {audio, voice} = newVoice()
    Object.assign(audio, {paused, readyState})
    assert.deepEqual({sounding: voice.sounding, paused: voice.paused}, {sounding, paused})
  })

test('the voice goes on after the pause', async () => {
  const {audio, voice} = newVoice()
  await voice.play(0)
  voice.pause()
  assert.equal(audio.paused, true)
})

for (const {after, rests, paused} of [
  {after: 'before the first page', rests: [], paused: true},
  {after: 'after the tale stopped its voice', rests: ['stop'], paused: true},
  {after: 'after the reader paused the page', rests: ['pause'], paused: false},
  {after: 'after the tale stopped a voice that the reader had paused', rests: ['pause', 'stop'], paused: true}
] as const)
  test(`the voice sounds when the tale did not ask for it: something outside the page plays it ${after}`, async () => {
    const {audio, voice} = newVoice()
    voice.prepare('/voice/tale.mp3')
    await answered()
    for (const rest of rests) {
      await voice.play(0)
      voice[rest]()
      assert.equal(audio.paused, true)
    }
    await audio.play().catch(() => {})
    assert.equal(audio.paused, paused)
  })
