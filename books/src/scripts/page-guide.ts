import type {Guide} from './player.ts'
import type {Theatre} from './theatre/theatre.ts'

const element = <Kind extends HTMLElement>(id: string): Kind => document.getElementById(id) as Kind

const bar = element('bar')
const pages = element('pages')
const previous = element<HTMLButtonElement>('previous')
const next = element<HTMLButtonElement>('next')
const where = element('where')
const sentence = element('sentence')
const news = element('news')

export class PageGuide implements Guide {
  readonly #theatre: Pick<Theatre, 'show' | 'sentence'>
  readonly #presses = new AbortController()
  #lastSentence = ''
  #turnedByReader = false

  constructor(theatre: Pick<Theatre, 'show' | 'sentence'>) {
    this.#theatre = theatre
    const {signal} = this.#presses
    pages.hidden = false
    bar.ariaLabel = 'Листать и слушать'
    previous.addEventListener('click', () => this.step(-1), {signal})
    next.addEventListener('click', () => this.step(1), {signal})
  }

  step(direction: 1 | -1): void {
    if (this.#theatre.show.turn(direction)) this.#turnedByReader = true
  }

  refresh(): void {
    const {state, spread, spreadCount} = this.#theatre.show
    const page = spread?.index ?? 0
    const live = state === 'telling'
    where.textContent = `${page + 1} из ${spreadCount}`
    next.ariaDisabled = String(!live)
    previous.ariaDisabled = String(!live || page === 0)
    if (!live || !this.#turnedByReader) return
    this.#turnedByReader = false
    news.textContent = `Страница ${page + 1} из ${spreadCount}`
  }

  follow(reading: boolean): void {
    if (this.#theatre.show.state !== 'turning') this.#lastSentence = this.#theatre.sentence
    const text = reading ? this.#lastSentence : ''
    if (sentence.textContent !== text) sentence.textContent = text
    sentence.hidden = text === ''
  }

  leave(): void {
    this.#presses.abort()
    pages.hidden = sentence.hidden = true
  }
}
