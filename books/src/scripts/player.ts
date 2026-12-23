import type {Theatre} from './theatre/theatre.ts'
import type {RecordedVoice} from './theatre/voice.ts'

type Book = {title: string; author: string; credits: string}

const element = <Kind extends HTMLElement>(id: string): Kind => document.getElementById(id) as Kind

const stage = element('stage')
const back = element<HTMLButtonElement>('back')
const sound = element<HTMLButtonElement>('sound')
const words = element<HTMLButtonElement>('words')
const sentence = element('sentence')
const end = element('end')
const bar = element('bar')
const previous = element<HTMLButtonElement>('previous')
const next = element<HTMLButtonElement>('next')
const pause = element<HTMLButtonElement>('pause')
const pauseName = element('pause-name')
const again = element<HTMLButtonElement>('again')
const where = element('where')
const news = element('news')

const barStates = new Set(['telling', 'turning'])

export class Player {
  readonly #onLeave: () => void
  readonly #voice: Pick<RecordedVoice, 'silent'>
  #theatre: Theatre | undefined
  #reading = false
  #lastSentence = ''
  #turnedByReader = false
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
    previous.addEventListener('click', () => this.#turn(-1))
    next.addEventListener('click', () => this.#turn(1))
    again.addEventListener('click', () => void this.#theatre?.show.again())
    stage.addEventListener('keydown', event => this.#onKey(event))
    stage.addEventListener('pointermove', event => this.#theatre?.point(event.clientX / stage.clientWidth - 0.5))
  }

  raise(theatre: Theatre, {title, author, credits}: Book): void {
    this.#setSilent(false)
    this.#theatre = theatre
    theatre.read(this.#reading)
    this.#toldOfSilence = this.#turnedByReader = this.#voiceLost = false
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
    this.#theatre = undefined
  }

  refresh(): void {
    if (!this.#theatre) return
    const {show} = this.#theatre
    const {state, spread, paused} = show
    if (show.isSilent && !this.#toldOfSilence) this.#readWithoutVoice()
    if (spread?.voice === 'sounding') this.#toldOfSilence = false
    this.#voiceLost = show.isSilent || (this.#voiceLost && spread?.voice !== 'sounding')
    const page = spread?.index ?? 0
    const live = state === 'telling'
    pause.classList.toggle('paused', paused)
    pauseName.textContent = !paused ? 'Пауза' : show.isSilent || this.#voice.silent ? 'Продолжить' : 'Слушать'
    where.textContent = `${page + 1} из ${show.spreadCount}`
    pause.ariaDisabled = String(!live)
    next.ariaDisabled = String(!live)
    previous.ariaDisabled = String(!live || page === 0)
    this.#place(state, barStates.has(state))
    if (!live || !this.#turnedByReader) return
    this.#turnedByReader = false
    news.textContent = `Страница ${page + 1} из ${show.spreadCount}`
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
    news.textContent = 'Голос не загрузился. Сказка идёт с текстом на экране.'
  }

  #setSilent(silent: boolean): void {
    this.#voice.silent = silent
    sound.ariaPressed = String(!silent)
    if (silent) this.#setReading(true)
    this.refresh()
  }

  #setReading(reading: boolean): void {
    this.#reading = reading
    this.#theatre?.read(reading)
    words.ariaPressed = String(reading)
  }

  #turn(step: 1 | -1): void {
    if (this.#theatre?.show.turn(step)) this.#turnedByReader = true
  }

  readonly #follow = (): void => {
    if (!this.#theatre) return
    if (this.#theatre.show.state !== 'turning') this.#lastSentence = this.#theatre.sentence
    const text = this.#reading ? this.#lastSentence : ''
    if (sentence.textContent !== text) sentence.textContent = text
    sentence.hidden = text === ''
    requestAnimationFrame(this.#follow)
  }

  #onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const onButton = event.target instanceof HTMLButtonElement
    if (event.key === 'Escape') this.#onLeave()
    else if (event.key === 'ArrowRight') this.#turn(1)
    else if (event.key === 'ArrowLeft') this.#turn(-1)
    else if (event.key === ' ' && !onButton) {
      if (!event.repeat) this.#theatre?.show.togglePause()
    } else return
    event.preventDefault()
  }
}
