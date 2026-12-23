import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Show} from '../scripts/theatre/show.ts'
import {type Event, type State, table} from './show.states.ts'
import {frame, last, middle, newStage, pageSeconds, readAt, type Stage, stateOf} from './stage.ts'

const reach: {readonly [S in State]: (stage: Stage, page: number) => Promise<void>} = {
  shut: async () => {},
  opening: async stage => void stage.show.open(false),
  waiting: async (stage, page) => {
    await readAt(stage, page)
    stage.voice.pauseFromOutside()
    stage.voice.holdsStart = true
    stage.show.spread!.voice = 'waiting'
    await stage.until('waiting')
    await stage.pass(frame)
  },
  playing: readAt,
  silent: async (stage, page) => {
    await readAt(stage, page)
    stage.voice.fail()
    await stage.until('silent')
  },
  paused: async (stage, page) => {
    await readAt(stage, page)
    stage.show.togglePause()
  },
  turning: async stage => {
    await readAt(stage, middle)
    stage.show.turn(1)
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
  if (state === 'turning') return middle
  if (event === 'nextOnLast' || event === 'voiceEndsTale') return last
  return event === 'previousOnFirst' ? 0 : middle
}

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
  voiceEndsPage: stage => soundUpTo(stage, (middle + 1) * pageSeconds),
  voicePassesTurn: stage => soundUpTo(stage, (middle + 1) * pageSeconds - 3),
  voiceRanAhead: stage => soundUpTo(stage, (middle + 1) * pageSeconds + 5),
  voiceEndsTale: async stage => {
    stage.voice.ended = true
    stage.voice.pauseFromOutside()
    await stage.pass(0.5)
  },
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
  return ''
}

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    test(`${cell.risk}: ${event} when the show is ${state}`, async () => {
      const stage = newStage(event === 'voicePassesTurn' ? {turn: (middle + 1) * pageSeconds - 3} : {})
      const start = startPage(state, event)
      await reach[state](stage, start)
      assert.equal(stateOf(stage.show), state)
      const ownEvent = !event.startsWith('voice')
      await happen[event](stage)
      if (!ownEvent) await stage.pass(frame)
      const {next, later, page, voice, atOnce} = cell.outcome
      assert.equal(stateOf(stage.show), next, 'right after the event')
      if (atOnce) assert.equal(stage.voice.sounding, false, 'the voice right after the event')
      if (state === 'waiting' && ownEvent) stage.voice.answer()
      await stage.pass(6)
      const index = stage.show.spread?.index
      assert.deepEqual(
        {
          state: stateOf(stage.show),
          page: named(page, start, index) || pageNow(stage.show, start),
          voice: stage.voice.sounding ? 'sounds' : 'is quiet'
        },
        {state: later, page, voice}
      )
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
  {name: 'a page that the voice reads on from', turn: (middle + 1) * pageSeconds - 3, sounds: true}
])
  test(`the voice breaks off or runs ahead when the tale turns a page: ${name}`, async () => {
    const stage = newStage({turn})
    await readAt(stage, middle)
    await stage.pass(1)
    assert.equal(stateOf(stage.show), 'playing')
    stage.voice.second = (turn ?? (middle + 1) * pageSeconds) - 0.5
    await stage.until('turning')
    assert.equal(stage.voice.sounding, sounds)
    while (stateOf(stage.show) !== 'playing') {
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
  assert.equal(stateOf(stage.show), 'silent')
  await stage.pass(10)
  assert.equal(stage.show.state, 'ended')
})

test('the tale stays silent: a voice that the browser holds back sounds after the next press', async () => {
  const stage = newStage()
  stage.voice.holdsStart = true
  void stage.show.open(false)
  await stage.until('waiting')
  await stage.pass(2)
  stage.voice.answer('NotAllowedError')
  await stage.until('paused')
  stage.show.togglePause()
  await stage.until('playing')
  assert.equal(stage.voice.sounding, true)
})

test('the voice breaks off or runs ahead when the tale turns a page: a page that the reader turns stops the voice', async () => {
  const stage = newStage()
  await readAt(stage, middle)
  stage.show.turn(1)
  assert.equal(stage.voice.sounding, false)
})

for (const pressed of ['at once', 'later'])
  test(`the tale stays silent: a pause while the voice loads, taken back ${pressed}`, async () => {
    const stage = newStage()
    await reach.waiting(stage, middle)
    stage.show.togglePause()
    if (pressed === 'later') await stage.pass(1)
    stage.voice.holdsStart = false
    stage.show.togglePause()
    await stage.until('playing')
    assert.equal(stage.voice.sounding, true)
  })

test('the tale starts again from its first words: a pause after the last word, taken back', async () => {
  const stage = newStage()
  await readAt(stage, last)
  stage.voice.pauseFromOutside()
  stage.voice.ended = true
  await stage.pass(frame)
  stage.show.togglePause()
  stage.show.togglePause()
  assert.equal(stage.voice.sounding, false)
  await stage.until('ended')
})

test('a press is lost: a book that closes while the tale turns a page is silent at once', async () => {
  const stage = newStage({turn: (middle + 1) * pageSeconds - 3})
  await readAt(stage, middle)
  stage.voice.second = (middle + 1) * pageSeconds - 3
  await stage.until('turning')
  assert.equal(stage.voice.sounding, true)
  stage.show.close()
  assert.equal(stage.voice.sounding, false)
  await stage.until('shut')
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

test('the voice sounds when the tale did not ask for it: played from outside the page in a pause before the voice of a page, it waits for the page', async () => {
  const stage = newStage()
  await readAt(stage, middle)
  stage.show.turn(1)
  await stage.until('waiting')
  stage.show.togglePause()
  stage.voice.playFromOutside()
  await stage.pass(frame)
  assert.deepEqual({state: stateOf(stage.show), sounds: stage.voice.sounding}, {state: 'waiting', sounds: false})
  await stage.until('playing')
  assert.equal(Math.floor(stage.voice.second), (middle + 1) * pageSeconds)
})

test('the voice sounds when the tale did not ask for it: played from outside after the reader paused and went on before the voice of a page, it stays quiet', async () => {
  const stage = newStage()
  await readAt(stage, middle)
  stage.show.turn(1)
  await stage.until('waiting')
  stage.show.togglePause()
  stage.show.togglePause()
  stage.voice.playFromOutside()
  assert.deepEqual({state: stateOf(stage.show), sounds: stage.voice.sounding}, {state: 'waiting', sounds: false})
})
