import type {Voice} from './show.ts'

const sameSecond = 0.12
const enoughData = 3

export class RecordedVoice implements Voice {
  readonly #audio: HTMLAudioElement
  #wanted = false
  #mayGoOn = false
  #gettingLeave = false
  #silent = false

  constructor(audio: HTMLAudioElement) {
    this.#audio = audio
    audio.addEventListener('play', () => {
      if (!this.#wanted && !this.#mayGoOn && !this.#gettingLeave) audio.pause()
    })
  }

  get silent(): boolean {
    return this.#silent
  }

  set silent(silent: boolean) {
    this.#silent = silent
    if (this.#wanted || this.#mayGoOn) this.#audio.muted = silent
  }

  get second(): number {
    return this.#audio.currentTime
  }

  get sounding(): boolean {
    return !this.#audio.paused && this.#audio.readyState >= enoughData
  }

  get paused(): boolean {
    return this.#audio.paused
  }

  get ended(): boolean {
    return this.#audio.ended
  }

  get failed(): boolean {
    return this.#audio.error !== null
  }

  prepare(url: string): void {
    if (this.#audio.getAttribute('src') !== url) this.#audio.src = url
    else this.#audio.currentTime = 0
    this.#audio.muted = true
    this.#gettingLeave = true
    void this.#audio
      .play()
      .catch(() => {})
      .then(() => {
        this.#gettingLeave = false
        if (!this.#wanted) this.#audio.pause()
      })
  }

  play(from: number): Promise<void> {
    if (this.failed) this.#audio.load()
    if (Math.abs(this.#audio.currentTime - from) > sameSecond) this.#audio.currentTime = from
    return this.resume()
  }

  resume(): Promise<void> {
    this.#wanted = true
    this.#audio.muted = this.#silent
    return this.#audio.play()
  }

  pause(): void {
    this.#mayGoOn = true
    this.#rest()
  }

  stop(): void {
    this.#mayGoOn = false
    this.#rest()
  }

  #rest(): void {
    this.#wanted = false
    this.#audio.pause()
  }
}
