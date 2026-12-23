import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Show} from '../scripts/theatre/show.ts'
import {type Event, type State, table} from './show.states.ts'
import {frame, last, middle, pageSeconds} from './plan.ts'
import {answered, newStage, readAt, type Stage, stateOf} from './stage.ts'

const turnSecond = (middle + 1) * pageSeconds - 3

const reach: {readonly [S in State]: (stage: Stage, page: number) => Promise<void>} = {
  shut: async () => {},
  opening: async stage => void stage.show.open(false),
  waiting: async (stage, page) => {
    await reach.turning(stage, page - 1)
    await stage.until('waiting')
  },
  starting: async (stage, page) => {
    await reach.waiting(stage, page)
    stage.voice.holdsStart = true
    await stage.until('starting')
  },
  playing: readAt,
  afterWords: async (stage, page) => {
    await readAt(stage, page)
    stage.voice.second = (page + 1) * pageSeconds
    if (page === last) stage.voice.breakOff()
    await stage.until('afterWords')
  },
  silent: async (stage, page) => {
    await readAt(stage, page)
    stage.voice.fail()
    await stage.until('silent')
  },
  pausedBeforeVoice: async (stage, page) => {
    await reach.waiting(stage, page)
    stage.show.togglePause()
  },
  pausedInVoice: async (stage, page) => {
    await readAt(stage, page)
    stage.show.togglePause()
  },
  pausedAfterWords: async (stage, page) => {
    await reach.afterWords(stage, page)
    stage.show.togglePause()
  },
  pausedWithoutVoice: async (stage, page) => {
    await readAt(stage, page)
    if (page === last) stage.voice.fail()
    else stage.voice.breakOff()
    await stage.until('silent')
    stage.show.togglePause()
  },
  turning: async (stage, page) => {
    if (page < 0) return void stage.show.open(false)
    await readAt(stage, page)
    stage.show.turn(1)
  },
  turningWithVoice: async stage => {
    await readAt(stage, middle)
    stage.voice.second = turnSecond
    await stage.until('turningWithVoice')
  },
  finishing: async stage => {
    await readAt(stage, last)
    stage.show.turn(1)
  },
  ended: async stage => {
    await readAt(stage, last)
    stage.show.turn(1)
    await stage.until('ended')
  },
  closing: async stage => {
    await readAt(stage, middle)
    stage.show.close()
  }
}

const startPage = (state: State, event: Event): number => {
  if (state === 'turning' || state === 'turningWithVoice') return middle
  if (event === 'nextOnLast' || event === 'voiceEndsTale') return last
  if (event === 'previousOnFirst') return 0
  const afterWords = state === 'afterWords' || state === 'pausedAfterWords'
  return afterWords && event !== 'next' && event !== 'previous' ? last : middle
}

const pageOfVoice = ({show}: Stage): number => (show.state === 'turning' ? middle + 1 : middle)

const soundUpTo = async ({voice, pass}: Stage, second: number): Promise<void> => {
  voice.second = second
  await pass(3 * frame)
}

const happen: {readonly [E in Event]: (stage: Stage) => Promise<void> | void} = {
  open: ({show}) => void show.open(false),
  close: ({show}) => show.close(),
  togglePause: ({show}) => show.togglePause(),
  next: ({show}) => void show.turn(1),
  nextOnLast: ({show}) => void show.turn(1),
  previous: ({show}) => void show.turn(-1),
  previousOnFirst: ({show}) => void show.turn(-1),
  again: ({show}) => void show.again(),
  voiceStarts: ({voice}) => voice.answer(),
  voiceIsBlocked: ({voice}) => voice.answer('NotAllowedError'),
  voiceFails: ({voice}) => voice.fail(),
  voiceLosesNetwork: ({voice}) => voice.loseNetwork(),
  voiceBreaksOff: ({voice}) => voice.breakOff(),
  voiceEndsPage: stage => soundUpTo(stage, (pageOfVoice(stage) + 1) * pageSeconds),
  voicePassesTurn: stage => soundUpTo(stage, turnSecond),
  voiceRanAhead: stage => soundUpTo(stage, (pageOfVoice(stage) + 1) * pageSeconds + 5),
  voiceEndsTale: async stage => {
    stage.voice.second = (last + 1) * pageSeconds
    stage.voice.breakOff()
  },
  voiceIsMovedBack: ({voice}) => void (voice.second = pageSeconds / 4),
  voiceIsPausedOutside: ({voice}) => voice.pauseFromOutside(),
  voiceIsPlayedOutside: ({voice}) => voice.playFromOutside()
}

const pageNow = ({spread}: Show, start: number): string => {
  if (!spread) return 'none'
  if (spread.index === start) return 'same'
  if (spread.index === 0) return 'first'
  if (spread.index === last) return 'last'
  return spread.index > start ? 'next' : 'previous'
}

const named = (page: string, start: number, index: number | undefined): string => {
  if (page === 'first' && index === 0) return 'first'
  if (page === 'previous' && index === start - 1) return 'previous'
  if (page === 'next' && index === start + 1) return 'next'
  if (page === 'last' && index === last) return 'last'
  return ''
}

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    test(`${cell.risk}: ${event} when the show is ${state}`, async () => {
      const stage = newStage(event === 'voicePassesTurn' || state === 'turningWithVoice' ? {turn: turnSecond} : {})
      const start = startPage(state, event)
      await reach[state](stage, start)
      assert.equal(stateOf(stage), state)
      const ownEvent = !event.startsWith('voice')
      await happen[event](stage)
      const {next, later, page, voice, atOnce} = cell.outcome
      if (atOnce) assert.equal(stage.voice.sounding ? 'sounds' : 'is quiet', atOnce, 'the voice at once')
      if (!ownEvent) await stage.pass(frame)
      assert.equal(stateOf(stage), next, 'right after the event')
      if (state === 'starting' && (ownEvent || event === 'voiceIsMovedBack')) stage.voice.answer()
      await stage.pass(6)
      const index = stage.show.spread?.index
      assert.deepEqual(
        {
          state: stateOf(stage),
          page: named(page, start, index) || pageNow(stage.show, start),
          voice: stage.voice.sounding ? 'sounds' : 'is quiet'
        },
        {state: later, page, voice}
      )
      if (voice === 'sounds') assert.equal(Math.floor(stage.voice.second / pageSeconds), index, 'the voice reads the page that stands')
      if (later === 'shut' || later === 'ended') assert.equal(stage.show.paused, false, 'what the pause stopped moves again')
    })
  }

const secondsToVoice = async (waited: number): Promise<number> => {
  const {show, voice, pass} = newStage()
  void show.open(false, waited)
  let seconds = waited
  for (; !voice.sounding; seconds += frame) await pass(frame)
  return seconds
}

test('the voice comes late: a shorter flight makes up for a wait of 0.6 s for the theatre', async () => {
  const delay = (await secondsToVoice(0.6)) - (await secondsToVoice(0))
  assert.ok(delay < 1.5 * frame, `the voice starts ${delay.toFixed(2)} s later`)
})

test('a page moves although the reader asked for less motion: the book opens, turns, ends and opens again at once', async () => {
  const {show, pass, sparks} = newStage()
  void show.open(true)
  assert.deepEqual({state: show.state, opened: show.opened, flight: show.flight}, {state: 'telling', opened: 1, flight: 1})
  show.turn(1)
  await pass(3 * frame)
  assert.deepEqual({state: show.state, page: show.spread?.index}, {state: 'telling', page: 1})
  for (let page = 2; page <= last; page++) {
    show.turn(1)
    await pass(3 * frame)
  }
  show.turn(1)
  await pass(3 * frame)
  assert.deepEqual({state: show.state, opened: show.opened, afterword: show.afterword}, {state: 'ended', opened: 0, afterword: 1})
  void show.again()
  await pass(frame)
  assert.deepEqual({state: show.state, opened: show.opened, afterword: show.afterword}, {state: 'telling', opened: 1, afterword: 0})
  assert.deepEqual(sparks, [], 'no sparks fly')
})

type Look = {flight: number; opened: number; glow: number; afterword: number; fold: number; wingsShut: number; sheet: number | null}

const lookOf = ({flight, opened, glow, afterword, turningSheet, spread}: Show): Look => ({
  flight,
  opened,
  glow,
  afterword,
  fold: spread?.fold ?? 0,
  wingsShut: spread?.wingsShut ?? 0,
  sheet: turningSheet
})

const reading: Look = {flight: 1, opened: 1, glow: 0, afterword: 0, fold: 0, wingsShut: 0, sheet: null}
const resting: Partial<Record<State, Look>> = {
  playing: reading,
  waiting: reading,
  ended: {...reading, opened: 0, afterword: 1},
  shut: {...reading, flight: 0, opened: 0}
}
const longestJump = 0.2

test('the book jumps: every movement of a performance is smooth and ends where it should', async () => {
  const {show, voice, pass, until, rustles, sparks} = newStage({riseDelay: 0.95})
  const sheets: number[] = []
  let before = lookOf(show)
  let page = show.spread
  const tick = show.tick.bind(show)
  show.tick = seconds => {
    tick(seconds)
    const now = lookOf(show)
    const samePage = show.spread === page
    for (const part of ['flight', 'opened', 'glow', 'afterword', ...(samePage ? (['fold', 'wingsShut'] as const) : [])] as const)
      assert.ok(Math.abs(now[part] - before[part]) <= longestJump, `${part} goes from ${before[part]} to ${now[part]} while ${show.state}`)
    if (now.sheet !== null) sheets.push(now.sheet)
    if (show.spread && (now.sheet !== null || now.opened < before.opened))
      assert.deepEqual({fold: now.fold, wingsShut: now.wingsShut}, {fold: 1, wingsShut: 1}, 'the figures lie down before the book moves')
    before = now
    page = show.spread
  }
  const rest = async (state: State): Promise<void> => {
    await until(state)
    await pass(frame)
    assert.deepEqual(lookOf(show), resting[state], state)
  }
  const turned = (): string => {
    const [first, last] = [sheets[0]!, sheets.at(-1)!]
    sheets.length = 0
    return first < 0.1 && last > 0.9 ? 'forward' : first > 0.9 && last < 0.1 ? 'back' : `from ${first} to ${last}`
  }
  void show.open(false)
  await rest('playing')
  assert.deepEqual(rustles.splice(0), ['page', 'cover'])
  show.turn(1)
  await rest('playing')
  assert.equal(turned(), 'forward')
  show.turn(-1)
  await rest('playing')
  assert.equal(turned(), 'back')
  assert.deepEqual(rustles.splice(0), ['page', 'page'])
  show.close()
  await rest('shut')
  const readToTheEnd = async (): Promise<void> => {
    void show.open(false)
    await until('playing')
    for (let page = 1; page <= last; page++) {
      show.turn(1)
      await until('playing')
    }
    rustles.length = 0
    show.turn(1)
    await rest('ended')
    assert.deepEqual(rustles, ['page'])
    assert.equal(voice.sounding, false)
  }
  await readToTheEnd()
  show.close()
  await rest('shut')
  await readToTheEnd()
  void show.again()
  await rest('playing')
  assert.deepEqual(sparks, ['opening', 'opening', 'opening', 'opening'], 'sparks fly each time the book opens')
  show.close()
  await rest('shut')
})

const openAgain = async (stage: Stage): Promise<void> => {
  await reach.ended(stage, last)
  void stage.show.again()
}

const departures = [
  {opening: 'the first time', opens: reach.opening, after: 0.1, shutWithin: 1.7},
  {opening: 'the first time', opens: reach.opening, after: 0.5, shutWithin: 1.7},
  {opening: 'the first time', opens: reach.opening, after: 1, shutWithin: 1.7},
  {opening: 'the first time', opens: reach.opening, after: 1.6, shutWithin: 1.7},
  {opening: 'the first time', opens: reach.opening, after: 2.6, shutWithin: 2.3},
  {opening: 'once more after its end', opens: openAgain, after: 0.1, shutWithin: 1.7},
  {opening: 'once more after its end', opens: openAgain, after: 1.7, shutWithin: 2.3}
]

for (const {opening, opens, after, shutWithin} of departures)
  test(`a press is lost: a book that opens ${opening} turns back where it is when the reader leaves it after ${after} s`, async () => {
    const stage = newStage()
    const {show, voice, pass} = stage
    await opens(stage, 0)
    await pass(after)
    assert.equal(stateOf(stage), 'opening')
    const age = show.spread?.age ?? 0
    show.close()
    let before = lookOf(show)
    let seconds = 0
    for (; show.state !== 'shut'; seconds += frame) {
      await pass(frame)
      const now = lookOf(show)
      for (const part of ['flight', 'opened', 'glow', 'afterword'] as const) {
        assert.ok(now[part] <= before[part], `${part} grows from ${before[part]} to ${now[part]}`)
        assert.ok(before[part] - now[part] <= longestJump, `${part} goes from ${before[part]} to ${now[part]}`)
      }
      assert.ok((show.spread?.age ?? age) <= age, 'no figure rises any more')
      assert.equal(voice.sounding, false)
      before = now
    }
    assert.deepEqual(lookOf(show), resting.shut)
    assert.ok(seconds < shutWithin + frame / 2, `the shelf is back after ${seconds.toFixed(2)} s`)
  })

test('the book jumps: a book that is left while it flies is back on the shelf after 1.1 s, and opens again', async () => {
  const {show, pass, until} = newStage()
  void show.open(false)
  await pass(0.1)
  show.close()
  await pass(1.1 + 2 * frame)
  assert.equal(show.state, 'shut')
  void show.open(false)
  await until('playing')
  assert.deepEqual({flight: show.flight, opened: show.opened, index: show.spread?.index}, {flight: 1, opened: 1, index: 0})
})

const strayings = [
  {voice: 'a little ahead', ahead: 0.25, afterFrame: 0.2},
  {voice: 'far ahead, as after a stall', ahead: 5, afterFrame: 0},
  {voice: 'far behind', ahead: -5, afterFrame: 0}
]

for (const {voice: where, ahead, afterFrame} of strayings)
  test(`a figure moves away from its words: the voice is ${where}`, async () => {
    const stage = newStage()
    await readAt(stage, middle)
    await soundUpTo(stage, (middle + 0.5) * pageSeconds)
    stage.voice.second += ahead
    const apart = (): number => stage.show.spread!.second - 0.9 - (stage.voice.second - middle * pageSeconds)
    await stage.pass(frame)
    assert.equal(Math.abs(apart()).toFixed(2), afterFrame.toFixed(2))
    await stage.pass(1)
    assert.ok(Math.abs(apart()) < 0.01, `the picture is ${apart()} s away`)
  })

test('a figure moves away from its words: the picture waits while the voice loads', async () => {
  const stage = newStage()
  await readAt(stage, middle)
  await stage.pass(1)
  stage.voice.sounding = false
  const {second} = stage.show.spread!
  await stage.pass(1)
  assert.equal(stage.show.spread!.second, second)
})

for (const {name, turn, sounds} of [
  {name: 'a page with a pause after it', turn: undefined, sounds: false},
  {name: 'a page that the voice reads on from', turn: turnSecond, sounds: true}
])
  test(`the voice breaks off or runs ahead when the tale turns a page: ${name}`, async () => {
    const stage = newStage({turn})
    await readAt(stage, middle)
    await stage.pass(1)
    assert.equal(stateOf(stage), 'playing')
    stage.voice.second = (turn ?? (middle + 1) * pageSeconds) - 0.5
    await stage.until(sounds ? 'turningWithVoice' : 'turning')
    while (stateOf(stage) !== 'playing') {
      const before = stage.voice.second
      await stage.pass(frame)
      assert.ok(!sounds || stage.voice.second - before < 2 * frame, 'the voice jumps')
    }
    const {index, second} = stage.show.spread!
    assert.equal(index, middle + 1)
    assert.ok(Math.abs(second - 0.9 - (stage.voice.second - index * pageSeconds)) < frame + 0.01)
  })

test('a tale without a voice stops: each page stays as long as its voice would, up to the end', async () => {
  const stage = newStage()
  await readAt(stage, last - 1)
  stage.voice.fail()
  stage.voice.neverLoads = true
  await stage.until('silent')
  await stage.pass(pageSeconds - 2)
  assert.equal(stage.show.spread!.index, last - 1)
  await stage.pass(5)
  assert.equal(stage.show.spread!.index, last)
  await stage.pass(pageSeconds - 5)
  assert.equal(stateOf(stage), 'silent')
  await stage.pass(10)
  assert.equal(stage.show.state, 'ended')
})

test('the tale stays silent: a pause while the voice loads, taken back at once', async () => {
  const stage = newStage()
  await reach.starting(stage, middle)
  stage.show.togglePause()
  stage.show.togglePause()
  await answered()
  stage.voice.playFromOutside()
  assert.equal(stage.voice.sounding, false, 'the voice waits for the page to ask for it')
  await stage.until('playing')
  assert.equal(stage.voice.sounding, true)
})

test('the voice and the page part: the voice of a page starts when its figures stand, also after a pause', async () => {
  const stage = newStage()
  await readAt(stage, middle)
  stage.show.turn(1)
  await stage.until('waiting')
  stage.show.togglePause()
  stage.show.togglePause()
  assert.equal(stage.voice.sounding, false)
  await stage.until('playing')
  assert.equal(stage.voice.sounding, true)
  assert.ok(stage.show.spread!.age >= 0.9, `the figures stand for ${stage.show.spread!.age} s`)
})

test('the tale starts again from its first words: a pause right after its last word, before the next frame, and a play from outside', async () => {
  const stage = newStage()
  await readAt(stage, last)
  stage.voice.second = (last + 1) * pageSeconds
  stage.voice.breakOff()
  stage.show.togglePause()
  stage.voice.playFromOutside()
  assert.equal(stage.voice.sounding, false)
  await stage.until('ended')
})

test('the tale gets stuck: the network goes in a pause, and the next press lets the tale go on without its voice', async () => {
  const stage = newStage()
  await readAt(stage, middle)
  stage.show.togglePause()
  stage.voice.loseNetwork()
  stage.voice.holdsStart = true
  stage.show.togglePause()
  await stage.pass(1)
  assert.equal(stateOf(stage), 'silent')
})

test('the tale gets stuck: a pause at the last word of a page, taken back while the recording loads again', async () => {
  const stage = newStage()
  await readAt(stage, middle)
  stage.voice.second = (middle + 1) * pageSeconds
  stage.show.togglePause()
  stage.voice.holdsStart = true
  stage.show.togglePause()
  await stage.pass(frame)
  await stage.until('playing')
  assert.equal(stage.show.spread!.index, middle + 1)
})

test('a page starts with the words of another page: played from outside in a pause after the last word of a page, the voice keeps the next words for their page', async () => {
  const stage = newStage()
  await reach.afterWords(stage, middle)
  stage.show.togglePause()
  stage.voice.playFromOutside()
  assert.equal(stage.voice.sounding, false)
})

test('the voice and the page part: a voice moved back in a pause starts its page again', async () => {
  const stage = newStage()
  await reach.pausedInVoice(stage, middle)
  await happen.voiceIsMovedBack(stage)
  stage.show.togglePause()
  await stage.pass(1)
  assert.equal(Math.floor(stage.voice.second / pageSeconds), middle)
})

for (const {before, returns} of [
  {before: 0.4, returns: false},
  {before: 0.6, returns: true}
])
  test(`the voice and the page part: a voice ${before} s before its page ${returns ? 'goes to its start' : 'reads on'}`, async () => {
    const stage = newStage()
    await readAt(stage, middle)
    stage.voice.second = middle * pageSeconds - before
    stage.show.tick(frame)
    assert.equal(stage.voice.second === middle * pageSeconds, returns)
  })

test('the voice breaks off or runs ahead when the tale turns a page: a page that comes at once lets the voice finish the page before', async () => {
  const stage = newStage({turn: turnSecond})
  void stage.show.open(true)
  await stage.until('playing')
  stage.show.turn(1)
  await stage.until('playing')
  await soundUpTo(stage, turnSecond)
  await stage.pass(0.3)
  assert.equal(stage.show.spread!.index, middle + 1)
  assert.ok(stage.voice.second < turnSecond + 1, `the voice jumps to ${stage.voice.second}`)
})

test('a figure has no picture: every page raises its own scene, and the first one again for the next reading', async () => {
  const stage = newStage()
  await readAt(stage, last)
  stage.show.turn(1)
  await stage.until('ended')
  void stage.show.again()
  await stage.until('playing')
  assert.deepEqual(stage.raised, [0, 1, 2, 3, 0])
})

test('the book jumps: a late frame moves the turning page no further than a short one', async () => {
  const stage = newStage()
  await readAt(stage, 0)
  stage.show.turn(1)
  while (stage.show.turningSheet === null) await stage.pass(frame)
  const before = stage.show.turningSheet
  stage.show.tick(1)
  const moved = stage.show.turningSheet! - before
  assert.ok(moved <= 0.08, `the page jumps ${moved.toFixed(2)} of its turn`)
})
