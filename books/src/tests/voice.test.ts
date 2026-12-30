import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {RecordedVoice} from '../scripts/theatre/voice.ts'
import {answered, type FakeAudio, newVoice} from './recording.ts'
import {type Event, length, pageStart, reached, type State, table} from './voice.states.ts'

type Recording = {audio: FakeAudio; voice: RecordedVoice}

const url = '/voice/tale.mp3'
const start = ({voice}: Recording, second: number): void => void voice.play(second).catch(() => {})

const reach: {readonly [S in State]: (recording: Recording) => Promise<void> | void} = {
  empty: ({audio}) => void (audio.readyState = 0),
  prepared: ({audio, voice}) => {
    audio.readyState = 0
    voice.prepare(url)
  },
  stopped: async recording => {
    await reach.sounding(recording)
    recording.voice.stop()
  },
  starting: async recording => {
    await reach.stopped(recording)
    recording.audio.readyState = 1
    start(recording, pageStart)
  },
  sounding: async recording => {
    const {audio, voice} = recording
    voice.prepare(url)
    await answered()
    start(recording, pageStart)
    await answered()
    audio.sound(reached - pageStart)
  },
  paused: async recording => {
    await reach.sounding(recording)
    recording.voice.pause()
  },
  playedInPause: async recording => {
    await reach.paused(recording)
    happen.playedOutside(recording)
  },
  held: async recording => {
    await reach.sounding(recording)
    recording.voice.hold()
  },
  ended: async recording => {
    await reach.sounding(recording)
    recording.audio.sound(length)
  },
  broken: async recording => {
    await reach.sounding(recording)
    recording.audio.breakDown()
    recording.voice.stop()
  }
}

const happen: {readonly [E in Event]: (recording: Recording) => void} = {
  prepare: ({voice}) => voice.prepare(url),
  play: recording => start(recording, pageStart),
  resume: ({voice}) => void voice.resume(),
  pause: ({voice}) => voice.pause(),
  hold: ({voice}) => voice.hold(),
  stop: ({voice}) => voice.stop(),
  toggleSound: ({voice}) => void (voice.silent = !voice.silent),
  recordingArrives: ({audio}) => audio.arrive(),
  browserRefuses: ({audio}) => audio.refuse(),
  recordingFails: ({audio}) => audio.breakDown(),
  recordingEnds: ({audio}) => audio.sound(length),
  playedOutside: ({audio}) => void audio.play().catch(() => {}),
  pausedOutside: ({audio}) => audio.pause(),
  storeChanges: ({voice}) => void voice.renew(url)
}

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    for (const silent of [false, true])
      test(`${cell.risk}: ${event} when the voice is ${state} and “Sound” is ${silent ? 'off' : 'on'}`, async () => {
        const recording = newVoice()
        const {audio, voice} = recording
        voice.silent = silent
        await reach[state](recording)
        await answered()
        audio.heard = false
        happen[event](recording)
        await answered()
        const {heardWithSound, ...outcome} = cell.outcome
        const {second, calledOn, ended, failed} = voice
        assert.equal(voice.silent, silent !== (event === 'toggleSound'))
        assert.deepEqual(
          {plays: !audio.paused, heard: audio.heard || audio.isHeard, second, calledOn, ended, failed},
          {...outcome, heard: heardWithSound && !voice.silent}
        )
      })
  }

test('a saved tale loses its voice: a recording that Chrome began from the network goes on from the store only under a new address', async () => {
  const recording = newVoice()
  const {audio, voice} = recording
  await reach.starting(recording)
  void voice.renew(url)
  await answered()
  assert.equal(audio.src, url, 'a start under way is not broken off')
  audio.arrive()
  await answered()
  assert.deepEqual({src: audio.src, second: voice.second, paused: voice.paused}, {src: `${url}#1`, second: pageStart, paused: false})
  void voice.renew(url)
  await answered()
  assert.equal(audio.src, `${url}#2`)
  voice.stop()
  voice.prepare(url)
  assert.equal(audio.src, `${url}#2`, 'a book opened again keeps the address')
  voice.prepare('/voice/other.mp3')
  assert.equal(audio.src, '/voice/other.mp3#2')
})

test('a saved tale loses its voice: another tale that is saved does not break off the one that is told, and gets its own new address', async () => {
  const recording = newVoice()
  const {audio, voice} = recording
  const other = '/voice/other.mp3'
  await reach.sounding(recording)
  const {asked} = audio
  await voice.renew(other)
  assert.deepEqual({src: audio.src, asked: audio.asked, paused: audio.paused}, {src: url, asked, paused: false})
  voice.stop()
  voice.prepare(other)
  assert.equal(audio.src, `${other}#1`)
})

test('a saved tale loses its voice: one that is saved before any book was opened asks for no recording', async () => {
  const {audio, voice} = newVoice()
  await voice.renew(url)
  assert.equal(audio.src, '')
  voice.prepare(url)
  assert.equal(audio.src, `${url}#1`)
})

test('the voice sounds before the first page: the press asks for the recording of its tale once', async () => {
  const {audio, voice} = newVoice()
  voice.prepare(url)
  assert.deepEqual({src: audio.src, muted: audio.muted}, {src: url, muted: true})
  await answered()
  assert.equal(audio.asked, 1)
  await voice.play(0)
  assert.equal(audio.heard, true)
})

test('a tale starts again from its first words: a book opened a second time takes its recording from the start and does not load it again', async () => {
  const recording = newVoice()
  const {audio, voice} = recording
  await reach.stopped(recording)
  voice.prepare(url)
  assert.deepEqual({loaded: audio.loaded, second: audio.currentTime}, {loaded: 1, second: 0})
})

test('the voice sounds before the first page: the sound that the reader turns on while the book opens is not heard until the page starts', async () => {
  const recording = newVoice()
  const {audio, voice} = recording
  voice.silent = true
  reach.prepared(recording)
  voice.silent = false
  audio.arrive()
  await answered()
  void audio.play().catch(() => {})
  await answered()
  assert.equal(audio.heard, false)
  await voice.play(0)
  assert.equal(audio.heard, true)
})

test('the reader cannot turn the voice off: a paused tale that the reader silences goes on without sound when it is played from outside the page', async () => {
  const recording = newVoice()
  const {audio, voice} = recording
  await reach.paused(recording)
  voice.silent = true
  audio.heard = false
  await audio.play()
  assert.deepEqual({paused: audio.paused, heard: audio.heard}, {paused: false, heard: false})
})

test('the tale gets stuck: a voice that has reached its end is not taken for one that was paused outside, and a press then is no play', async () => {
  const recording = newVoice()
  const {audio, voice} = recording
  await reach.sounding(recording)
  audio.sound(length)
  assert.equal(voice.ended, true)
  voice.pause()
  await answered()
  assert.equal(voice.calledOn, false)
})

for (const {from, outcome} of [
  {from: length - 0.1, outcome: 'sounds'},
  {from: length, outcome: 'RangeError'}
])
  test(`the tale starts again from its first words: a page at second ${from} of a recording of ${length} s: ${outcome}`, async () => {
    const recording = newVoice()
    await reach.stopped(recording)
    const answer = await recording.voice.play(from).then(
      () => 'sounds',
      (error: Error) => error.name
    )
    assert.equal(answer, outcome)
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
