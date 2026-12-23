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
  gettingLeave: ({audio, voice}) => {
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
  pausedOutside: ({audio}) => audio.pause()
}

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    for (const silent of [false, true])
      test(`${cell.risk}: ${event} when the voice is ${state} and «Звук» is ${silent ? 'off' : 'on'}`, async () => {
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

test('the voice sounds before the first page: the press asks for the recording of its tale once', async () => {
  const {audio, voice} = newVoice()
  voice.prepare(url)
  assert.deepEqual({src: audio.src, muted: audio.muted}, {src: url, muted: true})
  await answered()
  assert.equal(audio.began, 1)
})

test('the voice sounds before the first page: the sound that the reader turns on while the book opens is not heard until the page starts', async () => {
  const recording = newVoice()
  const {audio, voice} = recording
  voice.silent = true
  reach.gettingLeave(recording)
  voice.silent = false
  audio.arrive()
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

test('the tale stays silent: a page that comes before the leave to play keeps its voice', async () => {
  const recording = newVoice()
  const {audio} = recording
  reach.gettingLeave(recording)
  start(recording, pageStart)
  audio.arrive()
  await answered()
  assert.deepEqual({paused: audio.paused, heard: audio.heard}, {paused: false, heard: true})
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
