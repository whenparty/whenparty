import type {Voice} from './show.ts'

const sameSecond = 0.12
const enoughData = 3

type Order = 'stop' | 'getLeave' | 'play' | 'pause' | 'hold'

const plays = new Set<Order>(['getLeave', 'play', 'pause'])

export class RecordedVoice implements Voice {
  readonly #audio: HTMLAudioElement
  #order: Order = 'stop'
  #calledOn = false
  #endedAt: number | undefined
  #silent = false

  constructor(audio: HTMLAudioElement) {
    this.#audio = audio
    audio.addEventListener('play', () => {
      this.#calledOn = this.#order === 'pause' || this.#order === 'hold'
      if (!plays.has(this.#order)) audio.pause()
    })
    audio.addEventListener('ended', () => {
      const calledOn = this.#calledOn
      this.stop()
      this.#endedAt = audio.currentTime
      this.#calledOn = calledOn
    })
  }

  get silent(): boolean {
    return this.#silent
  }

  set silent(silent: boolean) {
    this.#silent = silent
    if (this.#order === 'play' || this.#order === 'pause') this.#audio.muted = silent
  }

  get second(): number {
    return this.#endedAt ?? this.#audio.currentTime
  }

  get sounding(): boolean {
    return !this.#audio.paused && this.#audio.readyState >= enoughData
  }

  get paused(): boolean {
    return this.#audio.paused
  }

  get calledOn(): boolean {
    return this.#calledOn && !(this.#order === 'pause' && this.#audio.paused)
  }

  get ended(): boolean {
    return this.#endedAt !== undefined || this.#audio.ended
  }

  get failed(): boolean {
    return this.#audio.error !== null
  }

  prepare(url: string): void {
    if (this.#audio.getAttribute('src') !== url) this.#audio.src = url
    else this.#audio.currentTime = 0
    this.#audio.muted = true
    this.#give('getLeave')
    this.#endedAt = undefined
    void this.#audio
      .play()
      .catch(() => {})
      .then(() => {
        if (this.#order === 'getLeave') this.stop()
      })
  }

  play(from: number): Promise<void> {
    if (this.failed) this.#audio.load()
    if (from >= this.#audio.duration) return Promise.reject(new RangeError('The recording ends before the page'))
    if (Math.abs(this.#audio.currentTime - from) > sameSecond) this.#audio.currentTime = from
    return this.resume()
  }

  resume(): Promise<void> {
    this.#give('play')
    this.#endedAt = undefined
    this.#audio.muted = this.#silent
    return this.#audio.play()
  }

  pause(): void {
    this.#give('pause')
    this.#audio.pause()
  }

  hold(): void {
    this.#rest('hold')
  }

  stop(): void {
    this.#rest('stop')
  }

  #rest(order: Order): void {
    this.#give(order)
    this.#audio.pause()
    this.#audio.muted = true
  }

  #give(order: Order): void {
    this.#order = order
    this.#calledOn = false
  }
}
