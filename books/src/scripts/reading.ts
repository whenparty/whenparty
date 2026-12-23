export type Shelved = {readonly pathname: string}

export type Room<Book extends Shelved> = {
  readonly pathname: string
  enter(book: Book): void
  goBack(): void
  reload(): void
  getReady(book: Book): Promise<boolean>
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
  #state: 'resting' | 'pressed' | 'open' | 'leaving' = 'resting'
  #book: Book | undefined

  constructor(books: readonly Book[], hasShelf: boolean, room: Room<Book>) {
    this.#books = books
    this.#hasShelf = hasShelf
    this.#room = room
  }

  async press(book: Book): Promise<void> {
    if (this.#state === 'pressed' && this.#room.pathname !== this.#book!.pathname) this.#room.enter(book)
    if (this.#state !== 'resting') return
    this.#state = 'pressed'
    this.#book = book
    if (this.#room.pathname !== book.pathname) this.#room.enter(book)
    const ready = await this.#room.getReady(book)
    if (this.#room.pathname !== book.pathname) {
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
    const wanted = this.#books.find(({pathname}) => pathname === this.#room.pathname)
    if (!wanted && !this.#hasShelf) this.#room.reload()
    else if (this.#state === 'resting' && wanted && this.#hasShelf) void this.press(wanted)
    else if (this.#isOpen && this.#book !== wanted) this.#close()
  }

  leave(): void {
    if (this.#state !== 'open') return
    this.#state = 'leaving'
    if (this.#hasShelf) this.#room.goBack()
    else this.#room.close()
  }

  shut(): void {
    this.#room.welcomeBack(this.#book!)
    this.#rest()
  }

  get #isOpen(): boolean {
    return this.#state === 'open' || this.#state === 'leaving'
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
