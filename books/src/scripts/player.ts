import {phrase} from '../translations/phrase.ts'
import type {RecordedVoice} from './theatre/voice.ts'

type Book = {title: string; author: string; credits: string; withText: boolean}

export type Performance = {
  readonly show: {
    readonly state: string
    readonly paused: boolean
    readonly isSilent: boolean
    readonly isSounding: boolean
    togglePause(): void
    again(): Promise<void>
  }
  read?(reading: boolean): void
  point?(share: number): void
}

export type Guide = {
  step(direction: 1 | -1): void
  refresh(): void
  follow(reading: boolean): void
  leave(): void
}

const element = <Kind extends HTMLElement>(id: string): Kind => document.getElementById(id) as Kind

const stage = element('stage')
const back = element<HTMLButtonElement>('back')
const sound = element<HTMLButtonElement>('sound')
const words = element<HTMLButtonElement>('words')
const end = element('end')
const bar = element('bar')
const pause = element<HTMLButtonElement>('pause')
const pauseName = element('pause-name')
const again = element<HTMLButtonElement>('again')
const news = element('news')

const barStates = new Set(['telling', 'turning'])

export class Player {
  readonly #onLeave: () => void
  readonly #voice: Pick<RecordedVoice, 'silent'>
  #theatre: Performance | undefined
  #guide: Guide | undefined
  #reading = false
  #readsOtherBooks: boolean | undefined
  #toldOfSilence = false
  #voiceLost = false

  constructor(onLeave: () => void, voice: Pick<RecordedVoice, 'silent'>) {
    this.#onLeave = onLeave
    this.#voice = voice
    stage.addEventListener('click', event => this.#holdFocus(event.target as Element), true)
    back.addEventListener('click', onLeave)
    sound.addEventListener('click', () => this.#setSilent(!voice.silent))
    words.addEventListener('click', () => this.#setReading(!this.#reading))
    pause.addEventListener('click', () => this.#theatre?.show.togglePause())
    again.addEventListener('click', () => void this.#theatre?.show.again())
    stage.addEventListener('keydown', event => this.#onKey(event))
    stage.addEventListener('pointermove', event => this.#theatre?.point?.(event.clientX / stage.clientWidth - 0.5))
  }

  raise(theatre: Performance, guide: Guide, {title, author, credits, withText}: Book): void {
    this.#setSilent(false)
    this.#theatre = theatre
    this.#guide = guide
    this.#readsOtherBooks = withText ? this.#reading : undefined
    this.#setReading(withText || this.#reading)
    this.#toldOfSilence = this.#voiceLost = false
    stage.setAttribute('aria-label', title)
    news.textContent = ''
    end.querySelector('.author')!.textContent = author
    end.querySelector('.credits')!.textContent = credits
    stage.hidden = false
    stage.focus()
    this.#follow()
  }

  lower(): void {
    stage.hidden = true
    this.#guide?.leave()
    this.#theatre = this.#guide = undefined
    this.#setReading(this.#readsOtherBooks ?? this.#reading)
  }

  refresh(): void {
    if (!this.#theatre) return
    const {show} = this.#theatre
    const {state, paused} = show
    if (show.isSilent && !this.#toldOfSilence) this.#readWithoutVoice()
    if (show.isSounding) this.#toldOfSilence = false
    this.#voiceLost = show.isSilent || (this.#voiceLost && !show.isSounding)
    pause.classList.toggle('paused', paused)
    pauseName.textContent = !paused ? phrase('pause') : show.isSilent || this.#voice.silent ? phrase('goOn') : phrase('listen')
    pause.ariaDisabled = String(state !== 'telling')
    this.#guide!.refresh()
    this.#place(state, barStates.has(state))
  }

  #holdFocus(target: Element): void {
    const pressed = target.closest('button')
    if (pressed && pressed !== document.activeElement) pressed.focus({focusVisible: false})
  }

  #place(state: string, barShown: boolean): void {
    const ended = state === 'ended'
    const wordsShown = !ended && state !== 'finishing'
    const soundShown = wordsShown && !this.#voiceLost
    const leaving = [barShown ? [] : bar, ended ? [] : end, wordsShown ? [] : words, soundShown ? [] : sound].flat()
    if (leaving.some(part => part.contains(document.activeElement))) stage.focus()
    bar.classList.toggle('on', barShown)
    end.hidden = !ended
    words.hidden = !wordsShown
    sound.hidden = !soundShown
    if (document.activeElement !== stage) return
    if (state === 'telling') pause.focus()
    if (ended) again.focus()
  }

  #readWithoutVoice(): void {
    this.#toldOfSilence = true
    this.#setReading(true)
    news.textContent = phrase('noVoice')
  }

  #setSilent(silent: boolean): void {
    this.#voice.silent = silent
    sound.ariaPressed = String(!silent)
    if (silent) this.#setReading(true)
    this.refresh()
  }

  #setReading(reading: boolean): void {
    this.#reading = reading
    this.#theatre?.read?.(reading)
    words.ariaPressed = String(reading)
  }

  readonly #follow = (): void => {
    if (!this.#guide) return
    this.#guide.follow(this.#reading)
    requestAnimationFrame(this.#follow)
  }

  #onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const onButton = event.target instanceof HTMLButtonElement
    if (event.key === 'Escape') this.#onLeave()
    else if (event.key === 'ArrowRight') this.#guide?.step(1)
    else if (event.key === 'ArrowLeft') this.#guide?.step(-1)
    else if (event.key === ' ' && !onButton) {
      if (!event.repeat) this.#theatre?.show.togglePause()
    } else return
    event.preventDefault()
  }
}
