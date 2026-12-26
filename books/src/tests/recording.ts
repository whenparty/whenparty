import {RecordedVoice} from '../scripts/theatre/voice.ts'

const enoughData = 4
const named = (name: string): Error => Object.assign(new Error('no sound'), {name})

export class FakeAudio {
  paused = true
  heard = false
  asked = 0
  loaded = 0
  readyState = enoughData
  error: object | null = null
  length = 80
  #src = ''
  #begun = false
  #muted = false
  #second = 0
  #waiting: {start: () => void; break: (error: Error) => void}[] = []
  readonly #listeners = new Map<string, () => void>()

  get src(): string {
    return this.#src
  }

  set src(src: string) {
    this.#src = src
    this.paused = true
    this.load()
  }

  get muted(): boolean {
    return this.#muted
  }

  set muted(muted: boolean) {
    this.#muted = muted
    this.heard ||= this.isHeard
  }

  get isHeard(): boolean {
    return !this.#muted && !this.paused && !this.error && this.readyState === enoughData
  }

  get duration(): number {
    return this.readyState > 0 ? this.length : NaN
  }

  get ended(): boolean {
    return this.#second >= this.duration
  }

  get currentTime(): number {
    return this.#second
  }

  set currentTime(second: number) {
    this.#second = this.readyState > 0 ? Math.min(second, this.length) : second
  }

  addEventListener(event: string, listener: () => void): void {
    this.#listeners.set(event, listener)
  }

  getAttribute(name: string): string | null {
    return name === 'src' && this.src ? this.src : null
  }

  load(): void {
    this.loaded++
    this.error = null
    this.#second = 0
    this.#breakOff('AbortError')
  }

  async play(): Promise<void> {
    this.asked++
    if (this.error) throw named('NotSupportedError')
    if (this.ended) this.#second = 0
    this.paused = false
    this.heard ||= this.isHeard
    setImmediate(() => {
      this.#listeners.get('play')?.()
      if (this.readyState >= enoughData) this.arrive()
    })
    await new Promise<void>((start, reject) => this.#waiting.push({start, break: reject}))
    this.#begun = true
    this.heard ||= !this.muted
  }

  pause(): void {
    if (!this.paused && this.#begun && this.#muted && this.asked === 1) return this.#breakAsSafari()
    this.paused = true
    this.#breakOff('AbortError')
  }

  arrive(): void {
    this.readyState = enoughData
    for (const {start} of this.#waiting.splice(0)) start()
  }

  refuse(): void {
    this.paused = true
    this.#breakOff('NotAllowedError')
  }

  breakDown(): void {
    this.error = {code: 4}
    this.#breakOff('NotSupportedError')
  }

  loseNetwork(): void {
    this.error = {code: 2}
    this.readyState = 2
  }

  sound(seconds: number): void {
    if (this.paused || this.error || this.readyState < enoughData) return
    this.currentTime = this.#second + seconds
    if (!this.ended) return
    this.paused = true
    setImmediate(() => this.#listeners.get('ended')?.())
  }

  #breakAsSafari(): void {
    this.paused = true
    this.length = 0
    this.#second = 0
    setImmediate(() => this.#listeners.get('ended')?.())
  }

  #breakOff(name: string): void {
    for (const waiting of this.#waiting.splice(0)) waiting.break(named(name))
  }
}

export const newVoice = (): {audio: FakeAudio; voice: RecordedVoice} => {
  const audio = new FakeAudio()
  return {audio, voice: new RecordedVoice(audio as unknown as HTMLAudioElement)}
}

export const answered = (): Promise<void> => new Promise(resolve => setImmediate(resolve))
