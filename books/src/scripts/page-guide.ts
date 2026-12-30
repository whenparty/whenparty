import {phrase} from '../translations/phrase.ts'
import type {Guide} from './player.ts'

const element = <Kind extends HTMLElement>(id: string): Kind => document.getElementById(id) as Kind

const bar = element('bar')
const pages = element('pages')
const previous = element<HTMLButtonElement>('previous')
const next = element<HTMLButtonElement>('next')
const where = element('where')
const sentence = element('sentence')
const news = element('news')

type Paged = {
  readonly show: {
    readonly state: string
    readonly spread: {readonly index: number} | null
    readonly spreadCount: number
    turn(step: 1 | -1): boolean
  }
  readonly sentence: string
}

export class PageGuide implements Guide {
  readonly #theatre: Paged
  readonly #presses = new AbortController()
  #lastSentence = ''
  #turnedByReader = false

  constructor(theatre: Paged) {
    this.#theatre = theatre
    const {signal} = this.#presses
    pages.hidden = false
    bar.ariaLabel = phrase('turnAndListen')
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
    where.textContent = phrase('pageOfTale', {page: page + 1, pages: spreadCount})
    next.ariaDisabled = String(!live)
    previous.ariaDisabled = String(!live || page === 0)
    if (!live || !this.#turnedByReader) return
    this.#turnedByReader = false
    news.textContent = phrase('turnedToPage', {page: page + 1, pages: spreadCount})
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
