import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Show} from '../scripts/theatre/show.ts'
import type {RecordedVoice} from '../scripts/theatre/voice.ts'
import {answered, type FakeAudio, newVoice} from './recording.ts'
import {frame, last, pageSeconds, planOf} from './plan.ts'

type Reading = {
  show: Show
  audio: FakeAudio
  voice: RecordedVoice
  pass: (seconds: number) => Promise<void>
  until: (reached: () => boolean) => Promise<void>
}

const newReading = (): Reading => {
  const {audio, voice} = newVoice()
  const show = new Show(planOf(), voice, {changed: () => {}, spreadRaised: () => {}, sparked: () => {}, rustled: () => {}})
  voice.prepare('/voice/tale.mp3')
  const step = async (): Promise<void> => {
    audio.sound(frame)
    show.tick(frame)
    await answered()
  }
  return {
    show,
    audio,
    voice,
    pass: async seconds => {
      for (let passed = 0; passed < seconds; passed += frame) await step()
    },
    until: async reached => {
      for (let frames = 0; !reached(); frames++) {
        assert.ok(frames < 400, `the show stays ${show.state} on page ${show.spread?.index}`)
        await step()
      }
    }
  }
}

const readAt = async ({show, until}: Reading, page: number): Promise<void> => {
  const reads = (): boolean => show.state === 'telling' && show.spread?.voice === 'sounding'
  void show.open(false)
  await until(reads)
  while (show.spread!.index < page) {
    show.turn(1)
    await until(reads)
  }
}

const playFromOutside = async (audio: FakeAudio): Promise<void> => {
  void audio.play().catch(() => {})
  await answered()
}

test('the voice sounds when the tale did not ask for it: played from outside in a pause before the voice of a page, before the next frame', async () => {
  const reading = newReading()
  const {show, audio, until} = reading
  await readAt(reading, 0)
  show.turn(1)
  await until(() => show.state === 'telling')
  show.togglePause()
  await playFromOutside(audio)
  assert.equal(audio.paused, true)
  await until(() => show.spread?.voice === 'sounding')
  assert.equal(Math.floor(audio.currentTime), pageSeconds)
})

test('the tale starts again from its first words: played from outside in a pause after its last word', async () => {
  const reading = newReading()
  const {show, audio, pass, until} = reading
  await readAt(reading, last)
  audio.currentTime = audio.length - frame
  await pass(2 * frame)
  show.togglePause()
  await playFromOutside(audio)
  assert.equal(audio.paused, true)
  await until(() => show.state === 'ended')
})

test('the voice sounds when the tale did not ask for it: a tale that lost its voice to the network stops the rest of the recording', async () => {
  const reading = newReading()
  const {show, audio, until} = reading
  await readAt(reading, 1)
  audio.loseNetwork()
  await until(() => show.isSilent)
  assert.equal(audio.paused, true)
})

test('the voice sounds when the tale did not ask for it: a book that turns back while its voice still loads keeps it quiet, and opens again with its first words', async () => {
  const {show, audio, voice, pass, until} = newReading()
  audio.readyState = 0
  void show.open(false)
  await pass(0.5)
  show.close()
  assert.equal(audio.paused, true)
  await playFromOutside(audio)
  assert.equal(audio.paused, true)
  await until(() => show.state === 'shut')
  voice.prepare('/voice/tale.mp3')
  void show.open(false)
  await pass(0.5)
  audio.arrive()
  assert.equal(audio.heard, false)
  await until(() => show.spread?.voice === 'sounding')
  assert.equal(Math.floor(audio.currentTime), 0)
})
