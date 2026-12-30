import {phrase} from '../../translations/phrase.ts'
import type {Guide} from '../player.ts'
import {clamp} from '../theatre/maths.ts'
import type {TimedSentence} from '../theatre/timeline.ts'
import type {Reel} from './reel.ts'

const secondsForStep = 5
const placeOfSentence = 0.3
const keysThatScroll = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'])

const element = <Kind extends HTMLElement>(id: string): Kind => document.getElementById(id) as Kind

const stage = element('stage')
const bar = element('bar')
const reelBox = element('reel')
const seek = element<HTMLInputElement>('seek')
const clock = element('clock')
const text = element('text-of-movie')

const timeOf = (second: number): string => `${Math.floor(second / 60)}:${String(Math.floor(second % 60)).padStart(2, '0')}`

type Screen = {readonly show: Reel; readonly picture: HTMLElement}

export class MovieGuide implements Guide {
  readonly #show: Reel
  readonly #presses = new AbortController()
  readonly #sentences: {second: number; span: HTMLElement}[] = []
  #shown = -1
  #spoken: HTMLElement | undefined
  #scrolledByReader = false

  constructor({show, picture}: Screen, paragraphs: TimedSentence[][]) {
    this.#show = show
    const {signal} = this.#presses
    reelBox.hidden = false
    bar.ariaLabel = phrase('windAndListen')
    stage.classList.add('movie')
    seek.max = String(Math.floor(show.seconds))
    text.replaceChildren(...paragraphs.map(sentences => this.#write(sentences)))
    text.scrollTop = 0
    picture.addEventListener('click', () => show.togglePause(), {signal})
    seek.addEventListener('input', () => this.#wind(Number(seek.value)), {signal})
    for (const event of ['change', 'pointerup', 'pointercancel', 'blur']) seek.addEventListener(event, () => show.letGo(), {signal})
    const scrolled = (): void => void (this.#scrolledByReader = true)
    for (const event of ['wheel', 'touchmove']) text.addEventListener(event, scrolled, {signal, passive: true})
    text.addEventListener('pointerdown', ({target}) => target === text && scrolled(), {signal})
    text.addEventListener('keydown', ({key}) => keysThatScroll.has(key) && scrolled(), {signal})
    addEventListener('resize', () => (this.#spoken = undefined), {signal})
  }

  step(direction: 1 | -1): void {
    this.#wind(this.#show.second + direction * secondsForStep)
    this.#show.letGo()
  }

  refresh(): void {
    seek.disabled = this.#show.state !== 'telling'
    if (!text.hidden && !this.#tells) this.#showText(false)
  }

  follow(reading: boolean): void {
    const {second} = this.#show
    const reads = reading && this.#tells
    if (text.hidden === reads) this.#showText(reads)
    const whole = Math.floor(second)
    if (whole !== this.#shown) this.#showTime(whole)
    if (reads) this.#markSpoken(second)
  }

  leave(): void {
    this.#presses.abort()
    stage.classList.remove('movie', 'reads')
    reelBox.hidden = text.hidden = true
    text.replaceChildren()
  }

  get #tells(): boolean {
    return this.#show.state === 'opening' || this.#show.state === 'telling'
  }

  #write(sentences: TimedSentence[]): HTMLElement {
    const paragraph = document.createElement('p')
    for (const {second, text} of sentences) {
      const span = document.createElement('span')
      span.textContent = text
      this.#sentences.push({second, span})
      paragraph.append(span, ' ')
    }
    return paragraph
  }

  #wind(second: number): void {
    this.#spoken = undefined
    this.#scrolledByReader = false
    this.#show.wind(second)
  }

  #showText(shown: boolean): void {
    if (text.contains(document.activeElement)) stage.focus()
    text.hidden = !shown
    stage.classList.toggle('reads', shown)
    this.#spoken = undefined
    this.#scrolledByReader = false
  }

  #showTime(second: number): void {
    this.#shown = second
    seek.value = String(second)
    clock.textContent = timeOf(second)
    seek.ariaValueText = phrase('timeOfMovie', {now: timeOf(second), end: timeOf(this.#show.seconds)})
  }

  #markSpoken(second: number): void {
    const spoken = (this.#sentences.findLast(sentence => sentence.second <= second) ?? this.#sentences[0])?.span
    if (spoken === this.#spoken || !spoken) return
    for (const marked of text.querySelectorAll('.spoken')) marked.classList.remove('spoken')
    spoken.classList.add('spoken')
    this.#spoken = spoken
    if (!this.#scrolledByReader) text.scrollTop = clamp(spoken.offsetTop - text.clientHeight * placeOfSentence, 0, text.scrollHeight)
  }
}
