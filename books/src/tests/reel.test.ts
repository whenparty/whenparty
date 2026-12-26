import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Reel} from '../scripts/movie/reel.ts'
import {type Event, type Seen, type State, table} from './reel.states.ts'
import {answered, FakeVoice} from './stage.ts'

const frame = 0.05
const seconds = 100
const started = 40
const wound = 70

type Projector = {
  reel: Reel
  voice: FakeVoice
  picture: {second: number}
  told: () => string
  pass: (seconds: number) => Promise<void>
  until: (state: Seen) => Promise<void>
}

const paused = {waiting: 'pausedBeforeVoice', starting: 'pausedInVoice', sounding: 'pausedInVoice', silent: 'pausedWithoutVoice'} as const
const running = {waiting: 'waiting', starting: 'starting', sounding: 'playing', silent: 'silent'} as const
const seen = (reel: Reel): Seen => (reel.state === 'telling' ? (reel.paused ? paused : running)[reel.voiceState] : reel.state)

const shownBy = ({state, paused, isSilent}: Reel): string => JSON.stringify({state, paused, isSilent})

const newProjector = (): Projector => {
  const voice = new FakeVoice()
  const picture = {second: -1}
  const reel = new Reel(seconds, voice, {changed: () => (told = shownBy(reel)), moved: second => (picture.second = second)})
  let told = shownBy(reel)
  const step = async (): Promise<void> => {
    if (voice.sounding) voice.second += frame
    reel.tick(frame)
    await answered()
  }
  return {
    reel,
    voice,
    picture,
    told: () => told,
    pass: async seconds => {
      for (let passed = 0; passed < seconds; passed += frame) await step()
    },
    until: async state => {
      for (let frames = 0; seen(reel) !== state; frames++) {
        assert.ok(frames < 400, `the movie stays ${seen(reel)} and does not become ${state}`)
        await step()
      }
    }
  }
}

const goTo = async ({reel, until}: Projector, state: Seen): Promise<void> => {
  void reel.open(false)
  await until('playing')
  reel.wind(started)
  reel.letGo()
  await until(state)
}

const reach: {readonly [S in State]: (projector: Projector) => Promise<void>} = {
  shut: async () => {},
  opening: async ({reel, until}) => {
    void reel.open(false)
    await until('opening')
  },
  starting: async projector => {
    await goTo(projector, 'playing')
    projector.reel.wind(started)
    projector.reel.letGo()
    projector.voice.holdsStart = true
    await projector.until('starting')
  },
  playing: projector => goTo(projector, 'playing'),
  wound: async projector => {
    await goTo(projector, 'playing')
    projector.reel.wind(started)
  },
  silent: async projector => {
    await goTo(projector, 'playing')
    projector.voice.breakOff()
    await projector.until('silent')
  },
  pausedBeforeVoice: async projector => {
    await reach.wound(projector)
    projector.reel.letGo()
    projector.reel.togglePause()
  },
  pausedInVoice: async projector => {
    await goTo(projector, 'playing')
    projector.reel.togglePause()
  },
  pausedWithoutVoice: async projector => {
    await reach.silent(projector)
    projector.reel.togglePause()
  },
  ended: async projector => {
    await goTo(projector, 'playing')
    projector.voice.second = seconds
    await projector.until('ended')
  },
  closing: async projector => {
    await goTo(projector, 'playing')
    projector.reel.close()
  }
}

const happen: {readonly [E in Event]: (projector: Projector) => Promise<void> | void} = {
  open: ({reel}) => void reel.open(false),
  close: ({reel}) => reel.close(),
  togglePause: ({reel}) => reel.togglePause(),
  wind: ({reel}) => reel.wind(wound),
  letGo: ({reel}) => reel.letGo(),
  again: ({reel}) => void reel.again(),
  voiceStarts: ({voice}) => voice.answer(),
  voiceIsBlocked: ({voice}) => voice.answer('NotAllowedError'),
  voiceFails: ({voice}) => voice.fail(),
  voiceBreaksOff: ({voice}) => voice.breakOff(),
  movieEnds: async ({reel, voice, pass}) => {
    if (voice.sounding) voice.second = seconds
    else await pass(seconds - reel.second)
  },
  voiceIsPausedOutside: ({voice}) => voice.pauseFromOutside(),
  voiceIsPlayedOutside: ({voice}) => voice.playFromOutside()
}

const places = {first: 0, same: started, wound, last: seconds}
const needsTick = new Set<Event>([
  'voiceFails',
  'voiceBreaksOff',
  'movieEnds',
  'voiceIsPausedOutside',
  'voiceIsPlayedOutside',
  'voiceStarts',
  'voiceIsBlocked'
])

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    test(`${cell.risk}: ${event} when the movie is ${state}`, async () => {
      const projector = newProjector()
      const {reel, voice, pass} = projector
      await reach[state](projector)
      await happen[event](projector)
      await answered()
      if (needsTick.has(event)) reel.tick(0)
      await answered()
      const {next, later, place, voice: sound} = cell.outcome
      if (reel.state === 'telling') assert.equal(reel.isSilent, ['silent', 'pausedWithoutVoice'].includes(seen(reel)))
      assert.equal(seen(reel), next)
      const expected = places[place]
      assert.ok(Math.abs(reel.second - expected) < 0.3, `the movie stands at ${reel.second} s and not at ${expected} s`)
      await pass(3)
      assert.equal(seen(reel), later)
      assert.equal(voice.sounding ? 'sounds' : 'is quiet', sound)
      assert.equal(projector.told(), shownBy(reel), 'the buttons know the state of the movie')
      if (sound === 'sounds') assert.ok(Math.abs(reel.second - voice.second) < 0.1, 'the movie keeps to the voice')
    })
  }

test('the voice and the movie part: a voice moved back from outside takes the slider and the text along', async () => {
  const projector = newProjector()
  await reach.playing(projector)
  projector.voice.second = 5
  projector.reel.tick(frame)
  assert.equal(projector.reel.second, 5)
})

test('the picture stays behind: it goes to the place of the slider at once, also in a pause, and to the start for «Ещё раз»', async () => {
  const projector = newProjector()
  const {reel, picture} = projector
  await reach.pausedInVoice(projector)
  reel.wind(wound)
  assert.equal(picture.second, wound)
  reel.letGo()
  reel.togglePause()
  await projector.until('playing')
  projector.voice.second = seconds
  await projector.until('ended')
  void reel.again()
  assert.equal(picture.second, 0)
})

for (const {left, state} of [
  {left: 0.9, state: 'ended'},
  {left: 1.1, state: 'silent'}
] as const)
  test(`the movie gets stuck: a recording that ends ${left} s before the movie leaves it ${state}`, async () => {
    const projector = newProjector()
    await reach.playing(projector)
    projector.voice.second = seconds - left
    projector.voice.breakOff()
    projector.reel.tick(0)
    assert.equal(seen(projector.reel), state)
  })

for (const {to, stands} of [
  {to: -3, stands: 0},
  {to: 103, stands: seconds}
])
  test(`a press breaks the movie: wound to ${to} s it stands at ${stands} s`, async () => {
    const projector = newProjector()
    await reach.playing(projector)
    projector.reel.wind(to)
    assert.equal(projector.reel.second, stands)
  })

test('the movie flies although the reader asked for less motion: it is open and shut at once', async () => {
  const {reel} = newProjector()
  void reel.open(true)
  reel.tick(0)
  await answered()
  assert.deepEqual([reel.flight, reel.state], [1, 'telling'])
  reel.close()
  reel.tick(0)
  await answered()
  assert.deepEqual([reel.flight, reel.state], [0, 'shut'])
})

test('the open movie jumps: closed while it opens, it turns back from where it is', async () => {
  const {reel, pass} = newProjector()
  void reel.open(false)
  await pass(0.5)
  const reached = reel.flight
  assert.ok(reached > 0 && reached < 1)
  reel.close()
  reel.tick(0)
  assert.equal(reel.flight, reached)
  await pass(1)
  assert.equal(reel.flight, 0)
})

test('the movie jumps after a hidden tab: a long frame moves a silent movie by 0.05 s', async () => {
  const projector = newProjector()
  await reach.silent(projector)
  const reached = projector.reel.second
  projector.reel.tick(30)
  assert.equal((projector.reel.second - reached).toFixed(3), '0.050')
})

test('a press breaks the movie: shut in a pause and opened again, it tells from the start', async () => {
  const projector = newProjector()
  await reach.pausedInVoice(projector)
  projector.reel.close()
  assert.equal(projector.reel.paused, false)
  await projector.until('shut')
  void projector.reel.open(false)
  assert.equal(projector.reel.second, 0)
  await projector.until('playing')
  assert.ok(projector.reel.second < 1)
})

test('a press is lost: a second press on «На полку» does not hold the movie up', async () => {
  const {reel, pass} = newProjector()
  void reel.open(true)
  reel.tick(0)
  await answered()
  reel.calm = false
  reel.close()
  await pass(0.6)
  reel.close()
  await pass(0.4)
  assert.equal(reel.state, 'shut')
})

test('a press is lost: a pause taken back at once, while the voice starts, lets the movie go on', async () => {
  const projector = newProjector()
  await reach.starting(projector)
  projector.voice.holdsStart = false
  projector.reel.togglePause()
  projector.reel.togglePause()
  await answered()
  await projector.pass(1)
  assert.equal(seen(projector.reel), 'playing')
})

test('the voice and the movie part: moved in a pause, the movie goes on from there when headphones play it', async () => {
  const projector = newProjector()
  await reach.pausedInVoice(projector)
  projector.reel.wind(wound)
  projector.reel.letGo()
  projector.voice.playFromOutside()
  assert.equal(projector.voice.sounding, false, 'the old place is not heard')
  await projector.pass(1)
  assert.equal(seen(projector.reel), 'playing')
  assert.ok(projector.reel.second > wound)
})

test('a press is lost: headphones play a paused voice at once, before the next frame', async () => {
  const projector = newProjector()
  await reach.pausedInVoice(projector)
  projector.voice.playFromOutside()
  assert.equal(projector.voice.sounding, true)
})

test('the voice sounds when the movie did not ask for it: paused before its voice, the movie keeps it quiet', async () => {
  const projector = newProjector()
  await reach.pausedBeforeVoice(projector)
  projector.voice.playFromOutside()
  assert.equal(projector.voice.sounding, false)
})

test('the movie gets stuck: it goes on without a voice that cannot start at this place', async () => {
  const projector = newProjector()
  projector.voice.neverLoads = true
  void projector.reel.open(false)
  await projector.until('silent')
  await projector.pass(1)
  assert.ok(projector.reel.second > 0.9)
})

test('the voice and the movie part: while the voice waits for the network, the movie stands with it', async () => {
  const projector = newProjector()
  await reach.playing(projector)
  projector.voice.sounding = false
  projector.reel.second = projector.voice.second
  projector.reel.tick(frame)
  assert.equal(projector.reel.second, projector.voice.second)
  assert.equal(seen(projector.reel), 'playing')
})
