export type Shelved = {readonly pathname: string}

export type Room<Book extends Shelved> = {
  readonly pathname: string
  enter(book: Book): void
  enterInstead(book: Book): void
  goBack(): void
  reload(): void
  getReady(book: Book): Promise<boolean>
  setLit(book: Book, lit: boolean): void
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

  constructor(books: readonly Book[], hasShelf: boolean, room: Room<Book>) {
    this.#books = books
    this.#hasShelf = hasShelf
    this.#room = room
  }

  async press(book: Book): Promise<void> {
    if (this.#state === 'givenUp' && !this.#hasShelf) this.#state = 'pressed'
    if (this.#state === 'pressed') {
      if (!this.#wanted) this.#room.enter(book)
      else if (![this.#book, book].includes(this.#wanted)) this.#room.enterInstead(book)
      this.#lightPressed()
    }
    if (this.#state !== 'resting') return
    this.#state = 'pressed'
    this.#book = book
    if (this.#room.pathname !== book.pathname) this.#room.enter(book)
    const ready = await this.#room.getReady(book)
    if (this.#isGivenUp) {
      this.#room.putBack(book)
      this.#state = 'resting'
    } else if (this.#room.pathname !== book.pathname) {
      this.#room.putBack(book)
      this.#rest()
    } else if (ready) {
      this.#state = 'open'
      this.#room.open(book)
    } else {
      this.#state = 'resting'
      this.#room.showText(book)
    }
  }

  followAddress(): void {
    const wanted = this.#wanted
    if (!wanted && !this.#hasShelf) this.#room.reload()
    else if (this.#isGivenUp && this.#hasShelf) this.#state = 'pressed'
    else if (this.#state === 'resting' && wanted && this.#hasShelf) void this.press(wanted)
    else if (this.#isOpen && this.#book !== wanted) this.#close()
    if (this.#state === 'pressed') this.#lightPressed()
  }

  leave(): void {
    if (this.#state === 'pressed' && this.#wanted) return this.#giveUp()
    if (this.#state !== 'open') return
    this.#state = 'leaving'
    if (this.#hasShelf) this.#room.goBack()
    else this.#room.close()
  }

  shut(): void {
    this.#room.welcomeBack(this.#book!)
    this.#rest()
  }

  get #wanted(): Book | undefined {
    return this.#books.find(({pathname}) => pathname === this.#room.pathname)
  }

  get #isOpen(): boolean {
    return this.#state === 'open' || this.#state === 'leaving'
  }

  get #isGivenUp(): boolean {
    return this.#state === 'givenUp'
  }

  #giveUp(): void {
    this.#state = 'givenUp'
    this.#room.setLit(this.#book!, false)
    if (this.#hasShelf) this.#room.goBack()
  }

  #lightPressed(): void {
    this.#room.setLit(this.#book!, this.#book === this.#wanted)
  }

  #close(): void {
    this.#state = 'leaving'
    this.#room.close()
  }

  #rest(): void {
    this.#state = 'resting'
    this.followAddress()
  }
}
