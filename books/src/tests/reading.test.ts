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
  lit: Book | undefined
  text = false
  reloaded = false
  #visited = ['/', '/andrew/']
  closing = false
  #answer: ((ready: boolean) => void) | undefined

  constructor(hasShelf: boolean, address = '/andrew/') {
    this.reading = new Reading(hasShelf ? books : [book], hasShelf, this)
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

  enterInstead({pathname}: Book): void {
    this.pathname = pathname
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
    this.onHand = this.lit = asked
    return new Promise(answer => (this.#answer = answer))
  }

  open(opened: Book): void {
    this.standing = opened
    this.lit = undefined
  }

  get visits(): number {
    return this.#visited.length
  }

  close(): void {
    assert.ok(this.standing, 'only a book that stands open can close')
    this.closing = true
  }

  setLit(pressed: Book, lit: boolean): void {
    this.lit = lit ? pressed : undefined
  }

  putBack(): void {
    this.onHand = this.lit = undefined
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
  givenUp: async room => {
    await reach.pressed(room)
    room.reading.leave()
  },
  takenBack: async room => {
    await reach.pressed(room)
    room.go('/andrew/')
  },
  takenBackForAnother: async room => {
    await reach.takenBack(room)
    void room.reading.press(another)
  },
  open: async room => {
    await reach.pressed(room)
    await room.theatreAnswers(true)
  },
  leaving: async room => {
    await reach.open(room)
    room.reading.leave()
    await answered()
  },
  restingOnItsPage: async () => {},
  pressedOnItsPage: room => reach.pressed(room),
  givenUpOnItsPage: room => reach.givenUp(room),
  openOnItsPage: room => reach.open(room),
  leavingOnItsPage: room => reach.leaving(room)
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
      const room = state.endsWith('OnItsPage') ? new FakeRoom(false, book.pathname) : new FakeRoom(true)
      await reach[state](room)
      await happen[event](room)
      assert.equal(room.reloaded, cell.later === 'the page loads again')
      if (room.reloaded) return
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

test('a press is lost: on the page of a tale, a book that the reader gives up before it opens stays shut, and the next press opens it', async () => {
  const room = new FakeRoom(false, book.pathname)
  await reach.givenUp(room)
  await room.theatreAnswers(true)
  const now = () => ({standing: room.standing, onHand: room.onHand, address: room.pathname})
  assert.deepEqual(now(), {standing: undefined, onHand: undefined, address: book.pathname})
  await reach.open(room)
  assert.deepEqual(now(), {standing: book, onHand: book, address: book.pathname})
})

test('a press is lost: on the page of a tale, a book that the reader gives up twice stays shut', async () => {
  const room = new FakeRoom(false, book.pathname)
  await reach.givenUp(room)
  void room.reading.press(book)
  room.reading.leave()
  await room.theatreAnswers(true)
  assert.equal(room.standing, undefined)
})

test('a press breaks the tale: a second Escape on the shelf, before the theatre is ready, leaves the reader there', async () => {
  const room = new FakeRoom(true)
  await reach.givenUp(room)
  await answered()
  room.reading.leave()
  await room.settle()
  assert.deepEqual({address: room.pathname, standing: room.standing}, {address: '/andrew/', standing: undefined})
})

for (const hasShelf of [true, false])
  test(`a book stays open on the shelf: its cover shuts at Escape, before the theatre is ready, and opens at the next press, ${hasShelf ? 'on the shelf' : 'on the page of the tale'}`, async () => {
    const room = new FakeRoom(hasShelf, hasShelf ? '/andrew/' : book.pathname)
    await reach.pressed(room)
    assert.equal(room.lit, book)
    room.reading.leave()
    assert.equal(room.lit, undefined)
    await answered()
    assert.equal(room.lit, undefined)
    void room.reading.press(book)
    assert.equal(room.lit, book)
  })

test('a book stays open on the shelf: its cover shuts at Back, before the theatre is ready, and opens at Forward', async () => {
  const room = new FakeRoom(true)
  await reach.takenBack(room)
  assert.equal(room.lit, undefined)
  room.go(book.pathname)
  assert.equal(room.lit, book)
})

test('a press is lost: a press on the shelf after the reader gave the book up opens it, though the theatre still gets ready', async () => {
  const room = new FakeRoom(true)
  await reach.givenUp(room)
  await answered()
  await reach.open(room)
  assert.deepEqual({address: room.pathname, standing: room.standing}, {address: book.pathname, standing: book})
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
  assert.deepEqual({closing: room.closing, lit: room.lit}, {closing: false, lit: undefined})
})

test('the address and the book part: two presses on another book after Back leave one step back to the shelf', async () => {
  const room = new FakeRoom(true)
  await reach.takenBackForAnother(room)
  const {visits} = room
  void room.reading.press(another)
  assert.equal(room.visits, visits)
  room.reading.leave()
  await room.settle()
  assert.deepEqual({address: room.pathname, standing: room.standing}, {address: '/andrew/', standing: undefined})
})

test('a press is lost: after a theatre that failed, the next press asks for it again', async () => {
  const room = new FakeRoom(false, book.pathname)
  await reach.pressed(room)
  await room.theatreAnswers(false)
  assert.equal(room.text, true)
  void room.reading.press(book)
  assert.equal(room.onHand, book)
})

test('the address and the book part: Escape leads to the shelf after the reader pressed one book, took it back, pressed another and then the first again', async () => {
  const room = new FakeRoom(true)
  await reach.takenBackForAnother(room)
  void room.reading.press(book)
  room.reading.leave()
  await room.settle()
  assert.deepEqual({address: room.pathname, standing: room.standing}, {address: '/andrew/', standing: undefined})
})

test('the address and the book part: a book pressed after Back, while the first one gets ready, leaves one step back to the shelf', async () => {
  const room = new FakeRoom(true)
  const {visits} = room
  await reach.pressed(room)
  room.goBack()
  await answered()
  void room.reading.press(another)
  assert.deepEqual([room.pathname, room.visits], [another.pathname, visits + 1])
})
