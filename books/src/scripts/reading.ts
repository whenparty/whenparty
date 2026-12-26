export type Shelved = {readonly pathname: string}

export type Room<Book extends Shelved> = {
  readonly pathname: string
  enter(book: Book): void
  enterInstead(book: Book): void
  goBack(): void
  reload(): void
  getReady(book: Book, press: AbortSignal): Promise<boolean>
  open(book: Book): void
  close(): void
  putBack(book: Book): void
  showText(book: Book): void
  welcomeBack(book: Book): void
}

export class Reading<Book extends Shelved> {
  readonly #books: readonly Book[]
  readonly #room: Room<Book>
  readonly #hasShelf: boolean
  #state: 'resting' | 'pressed' | 'givenUp' | 'open' | 'leaving' = 'resting'
  #book: Book | undefined
  #press = new AbortController()

  constructor(books: readonly Book[], hasShelf: boolean, room: Room<Book>) {
    this.#books = books
    this.#hasShelf = hasShelf
    this.#room = room
  }

  async press(book: Book): Promise<void> {
    if (this.#state === 'pressed' && book !== this.#book) this.#drop()
    if (this.#state !== 'resting') return
    this.#state = 'pressed'
    this.#book = book
    this.#press = new AbortController()
    const {signal} = this.#press
    if (!this.#wanted) this.#room.enter(book)
    else if (this.#wanted !== book) this.#room.enterInstead(book)
    const ready = await this.#room.getReady(book, signal)
    if (signal.aborted) return
    if (ready) {
      this.#state = 'open'
      this.#room.open(book)
    } else {
      this.#drop()
      this.#room.showText(book)
    }
  }

  followAddress(): void {
    const wanted = this.#wanted
    if (!wanted && !this.#hasShelf) return this.#room.reload()
    if (this.#state === 'givenUp') this.#state = 'resting'
    if (this.#state === 'pressed' && this.#book !== wanted) this.#drop()
    if (this.#state === 'resting' && wanted && this.#hasShelf) void this.press(wanted)
    else if (this.#isOpen && this.#book !== wanted) this.#close()
  }

  leave(): void {
    if (this.#state === 'pressed') return this.#giveUp()
    if (this.#state !== 'open') return
    this.#state = 'leaving'
    if (this.#hasShelf) this.#room.goBack()
    else this.#room.close()
  }

  shut(): void {
    this.#room.welcomeBack(this.#book!)
    this.#state = 'resting'
    this.followAddress()
  }

  get #wanted(): Book | undefined {
    return this.#books.find(({pathname}) => pathname === this.#room.pathname)
  }

  get #isOpen(): boolean {
    return this.#state === 'open' || this.#state === 'leaving'
  }

  #drop(): void {
    this.#press.abort()
    this.#state = 'resting'
    this.#room.putBack(this.#book!)
  }

  #giveUp(): void {
    this.#drop()
    if (!this.#hasShelf) return
    this.#state = 'givenUp'
    this.#room.goBack()
  }

  #close(): void {
    this.#state = 'leaving'
    this.#room.close()
  }
}
