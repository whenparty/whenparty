import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Reading, type Room} from '../scripts/reading.ts'
import {type Event, type State, table} from './reading.states.ts'

type Book = {pathname: string}
const book = {pathname: '/andrew/book/'}
const another = {pathname: '/andrew/another/'}
const books = [book, another]
const names = new Map<string | undefined, 'the book' | 'another'>([
  [book.pathname, 'the book'],
  [another.pathname, 'another']
])
const answered = (): Promise<void> => new Promise(resolve => setImmediate(resolve))

class FakeRoom implements Room<Book> {
  readonly reading: Reading<Book>
  standing: Book | undefined
  onHand: Book | undefined
  focused: Book | undefined
  text = false
  reloaded = false
  #visited = ['/', '/andrew/']
  closing = false
  #answer: ((ready: boolean) => void) | undefined

  constructor(hasShelf: boolean, address = '/andrew/') {
    this.reading = new Reading(books, hasShelf, this)
    this.pathname = address
  }

  get pathname(): string {
    return this.#visited.at(-1)!
  }

  set pathname(pathname: string) {
    this.#visited.splice(-1, 1, pathname)
  }

  enter({pathname}: Book): void {
    this.#visited.push(pathname)
  }

  goBack(): void {
    setImmediate(() => {
      this.#visited.pop()
      this.reading.followAddress()
    })
  }

  reload(): void {
    this.reloaded = true
  }

  getReady(asked: Book): Promise<boolean> {
    this.onHand = asked
    return new Promise(answer => (this.#answer = answer))
  }

  open(opened: Book): void {
    this.standing = opened
  }

  get visits(): number {
    return this.#visited.length
  }

  close(): void {
    assert.ok(this.standing, 'only a book that stands open can close')
    this.closing = true
  }

  putBack(): void {
    this.onHand = undefined
  }

  showText(): void {
    this.onHand = undefined
    this.text = true
  }

  welcomeBack(shut: Book): void {
    this.standing = this.onHand = undefined
    this.focused = shut
  }

  go(address: string): void {
    this.pathname = address
    this.reading.followAddress()
  }

  async theatreAnswers(ready: boolean): Promise<void> {
    this.#answer?.(ready)
    this.#answer = undefined
    await answered()
  }

  async bookShuts(): Promise<void> {
    if (!this.closing) return
    this.closing = false
    this.reading.shut()
    await answered()
  }

  async settle(): Promise<void> {
    for (let round = 0; round < 4; round++) {
      await answered()
      await this.theatreAnswers(true)
      await this.bookShuts()
    }
  }
}

const reach: {readonly [S in State]: (room: FakeRoom) => Promise<void>} = {
  resting: async () => {},
  pressed: async ({reading}) => void reading.press(book),
  takenBack: async room => {
    await reach.pressed(room)
    room.go('/andrew/')
  },
  open: async room => {
    await reach.pressed(room)
    await room.theatreAnswers(true)
  },
  leaving: async room => {
    await reach.open(room)
    room.reading.leave()
    await answered()
  }
}

const happen: {readonly [E in Event]: (room: FakeRoom) => Promise<void> | void} = {
  press: ({reading}) => void reading.press(book),
  pressAnother: ({reading}) => void reading.press(another),
  leave: ({reading}) => reading.leave(),
  addressOfShelf: room => room.go('/andrew/'),
  addressOfBook: room => room.go(book.pathname),
  addressOfAnother: room => room.go(another.pathname),
  theatreArrives: room => room.theatreAnswers(true),
  theatreFails: room => room.theatreAnswers(false),
  bookShuts: room => room.bookShuts()
}

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    test(`${cell.risk}: ${event} when the book is ${state}`, async () => {
      const room = new FakeRoom(true)
      await reach[state](room)
      await happen[event](room)
      await room.settle()
      const {standing, onHand, pathname, text} = room
      assert.deepEqual(
        {
          standing: names.get(standing?.pathname) ?? 'none',
          address: names.get(pathname) ?? (pathname === '/andrew/' ? 'shelf' : pathname),
          text
        },
        cell.later
      )
      assert.equal(onHand, standing, 'a book in the hand is the one that stands open')
    })
  }

test('the focus gets lost: it goes back to the book that has shut', async () => {
  const room = new FakeRoom(true)
  await reach.open(room)
  room.reading.leave()
  await room.settle()
  assert.equal(room.focused, book)
})

test('a book opened by its own link has no way to the shelf: it opens at its address and closes at the first press', async () => {
  const room = new FakeRoom(false, book.pathname)
  await reach.open(room)
  assert.equal(room.standing, book)
  room.reading.followAddress()
  assert.equal(room.reloaded, false)
  room.reading.leave()
  room.reading.leave()
  await room.settle()
  assert.deepEqual(
    {standing: room.standing, focused: room.focused, address: room.pathname},
    {standing: undefined, focused: book, address: book.pathname}
  )
})

test('the address and the book part: Back from the page of a tale that was loaded again shows the shelf', () => {
  const room = new FakeRoom(false, book.pathname)
  room.go('/andrew/')
  assert.equal(room.reloaded, true)
})

test('the address and the book part: Forward opens the book and leaves one step back to the shelf', async () => {
  const room = new FakeRoom(true)
  const {visits} = room
  room.go(book.pathname)
  await room.settle()
  assert.deepEqual({standing: room.standing, visits: room.visits}, {standing: book, visits})
})

test('the address and the book part: an address that stays the same leaves the book open', async () => {
  const room = new FakeRoom(true)
  await reach.open(room)
  room.reading.followAddress()
  assert.equal(room.closing, false)
})

test('a press is lost: after a theatre that failed, the next press asks for it again', async () => {
  const room = new FakeRoom(false, book.pathname)
  await reach.pressed(room)
  await room.theatreAnswers(false)
  assert.equal(room.text, true)
  void room.reading.press(book)
  assert.equal(room.onHand, book)
})
