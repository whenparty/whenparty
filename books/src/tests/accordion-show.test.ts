import assert from 'node:assert/strict'
import {test} from 'node:test'
import {AccordionShow} from '../scripts/accordion/accordion-show.ts'
import {type Event, type State, table} from './accordion-show.states.ts'
import {answered, FakeVoice} from './stage.ts'

const frame = 0.05
const seconds = 100
const turns = [0, 20, 40, 60, 80]
const cameraLeads = 1.7

type Book = {
  show: AccordionShow
  voice: FakeVoice
  toldPage: () => number
  timesTold: () => number
  pass: (seconds: number) => Promise<void>
  until: (state: State) => Promise<void>
}

const paused = {waiting: 'pausedBeforeVoice', starting: 'pausedInVoice', sounding: 'pausedInVoice', silent: 'pausedWithoutVoice'} as const
const running = {waiting: 'waiting', starting: 'starting', sounding: 'playing', silent: 'silent'} as const
const seen = (show: AccordionShow): State => (show.state === 'telling' ? (show.paused ? paused : running)[show.voiceState] : show.state)

const newBook = (): Book => {
  const voice = new FakeVoice()
  let [page, times] = [0, 0]
  const changed = (): void => {
    page = show.spread.index
    times++
  }
  const show = new AccordionShow(turns, seconds, voice, {changed, moved: () => {}})
  const step = async (): Promise<void> => {
    if (voice.sounding) voice.second += frame
    show.tick(frame)
    await answered()
  }
  return {
    show,
    voice,
    toldPage: () => page,
    timesTold: () => times,
    pass: async seconds => {
      for (let passed = 0; passed < seconds; passed += frame) await step()
    },
    until: async state => {
      for (let frames = 0; seen(show) !== state; frames++) {
        assert.ok(frames < 400, `the accordion stays ${seen(show)} and does not become ${state}`)
        await step()
      }
    }
  }
}

const goTo = async ({show, until}: Book, second: number): Promise<void> => {
  void show.open(false)
  await until('playing')
  show.wind(second)
  show.letGo()
}

const reach: {readonly [S in State]: (book: Book, second: number) => Promise<void>} = {
  shut: async () => {},
  opening: async ({show}) => void show.open(false),
  waiting: goTo,
  starting: async (book, second) => {
    await goTo(book, second)
    book.voice.holdsStart = true
    await book.until('starting')
  },
  playing: async (book, second) => {
    await goTo(book, second)
    await book.until('playing')
  },
  silent: async (book, second) => {
    await reach.playing(book, second)
    book.voice.breakOff()
    await book.until('silent')
  },
  pausedBeforeVoice: async (book, second) => {
    await goTo(book, second)
    book.show.togglePause()
  },
  pausedInVoice: async (book, second) => {
    await reach.playing(book, second)
    book.show.togglePause()
  },
  pausedWithoutVoice: async (book, second) => {
    await reach.silent(book, second)
    book.show.togglePause()
  },
  ended: async book => {
    await reach.playing(book, seconds - frame)
    await book.until('ended')
  },
  closing: async (book, second) => {
    await reach.playing(book, second)
    book.show.close()
  }
}

const standsAt: {readonly [E in Event]: number} = {
  next: 45,
  previous: 45,
  nextOnLastPage: 85,
  previousOnFirstPage: 5,
  voiceComesToNextPage: turns[3]! - cameraLeads - 0.5
}

const happen: {readonly [E in Event]: (book: Book) => Promise<boolean> | boolean} = {
  next: ({show}) => show.turn(1),
  previous: ({show}) => show.turn(-1),
  nextOnLastPage: ({show}) => show.turn(1),
  previousOnFirstPage: ({show}) => show.turn(-1),
  voiceComesToNextPage: async ({pass}) => {
    await pass(1)
    return false
  }
}

const pageOf = {same: 0, 'next page': 1, 'page before': -1, end: 0} as const

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    test(`${cell.risk}: ${event} when the accordion is ${state}`, async () => {
      const book = newBook()
      const {show, voice, toldPage, pass} = book
      await reach[state](book, standsAt[event])
      const before = {page: show.spread.index, second: show.second}
      const {turns: isTurned, place, later, voice: sound} = cell.outcome
      assert.equal(await happen[event](book), isTurned)
      const {index} = show.spread
      assert.equal(index, before.page + pageOf[place])
      assert.equal(toldPage(), index, 'the buttons know the page')
      if (isTurned) assert.equal(show.second, turns[index]! - 0.1, 'the voice starts right before the words of the page')
      if (place === 'end') assert.equal(show.second, seconds)
      if (place === 'same') assert.equal(show.second, before.second)
      voice.holdsStart = later === 'starting'
      await pass(1.5)
      assert.equal(seen(show), later)
      assert.equal(voice.sounding ? 'sounds' : 'is quiet', sound)
    })
  }

test('the accordion and the voice part: the buttons hear of a new page once, when the voice comes to it', async () => {
  const book = newBook()
  await reach.playing(book, standsAt.voiceComesToNextPage)
  const before = book.timesTold()
  await book.pass(1)
  assert.equal(book.timesTold(), before + 1)
})

test('a press is lost: a page back from the second page leads to the start of the tale', async () => {
  const book = newBook()
  await reach.playing(book, 25)
  book.show.turn(-1)
  assert.equal(book.show.second, 0)
})

test('a button promises what it does not do: the accordion has as many pages as its voice comes to', () => {
  assert.equal(newBook().show.spreadCount, turns.length)
})
