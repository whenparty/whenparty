import {clamp, smooth} from '../theatre/maths.ts'
import type {Voice} from '../theatre/show.ts'

const longestStep = 0.05
const tailWithoutVoice = 1
const flightSeconds = 1.1
const flightBackSeconds = 0.9

export type ReelState = 'shut' | 'opening' | 'telling' | 'ended' | 'closing'
export type ReelVoiceState = 'waiting' | 'starting' | 'sounding' | 'silent'

export type ReelListener = {
  changed(): void
  moved(second: number): void
}

type Tween = {elapsed: number; seconds: number; apply: (share: number) => void; finish: () => void}

export class Reel {
  readonly seconds: number
  state: ReelState = 'shut'
  paused = false
  calm = false
  flight = 0
  second = 0

  readonly #voice: Voice
  readonly #listener: ReelListener
  #voiceState: ReelVoiceState = 'waiting'
  #winding = false
  #tween: Tween | undefined
  #starting: Promise<void> | undefined

  constructor(seconds: number, voice: Voice, listener: ReelListener) {
    this.seconds = seconds
    this.#voice = voice
    this.#listener = listener
  }

  get voiceState(): ReelVoiceState {
    return this.#voiceState
  }

  get isSilent(): boolean {
    return this.#voiceState === 'silent'
  }

  get isSounding(): boolean {
    return this.#voiceState === 'sounding'
  }

  async open(calm: boolean): Promise<void> {
    if (this.state !== 'shut') return
    this.calm = calm
    this.paused = this.#winding = false
    this.flight = 0
    this.#rewind(0)
    this.#enter('opening')
    await this.#fly(1, flightSeconds)
    this.#enter('telling')
  }

  close(): void {
    if (this.state === 'shut' || this.state === 'closing') return
    this.paused = this.#winding = false
    this.#stopVoice()
    this.#enter('closing')
    void this.#fly(0, flightBackSeconds).then(() => this.#enter('shut'))
  }

  togglePause(): void {
    if (this.state === 'telling') this.#pause(!this.paused)
  }

  async again(): Promise<void> {
    if (this.state !== 'ended') return
    this.#rewind(0)
    this.#enter('telling')
  }

  wind(second: number): void {
    if (this.state !== 'telling') return
    this.#winding = true
    this.#rewind(second)
    if (this.paused) this.#voice.hold()
    else this.#voice.stop()
    this.#listener.changed()
  }

  letGo(): void {
    this.#winding = false
  }

  tick(elapsed: number): void {
    const seconds = Math.min(longestStep, elapsed)
    this.#moveTween(seconds)
    if (this.state !== 'telling') return
    if (this.paused && this.#voice.calledOn) this.#pause(false)
    if (this.paused || this.#winding) return
    if (this.#voiceState === 'waiting') this.#startVoice()
    else if (this.#voiceState === 'silent') this.#goOnWithoutVoice(seconds)
    else if (this.#voice.failed) this.#loseVoice()
    else if (this.#voiceState === 'sounding') this.#follow()
  }

  #enter(state: ReelState): void {
    this.state = state
    this.#listener.changed()
  }

  #fly(to: 0 | 1, seconds: number): Promise<void> {
    const from = this.flight
    return new Promise(finish => {
      this.#tween = {
        elapsed: 0,
        seconds: this.calm ? 0 : seconds,
        apply: share => (this.flight = from + (to - from) * smooth(share)),
        finish
      }
    })
  }

  #moveTween(seconds: number): void {
    const tween = this.#tween
    if (!tween) return
    tween.elapsed += seconds
    const share = tween.seconds > 0 ? clamp(tween.elapsed / tween.seconds) : 1
    tween.apply(share)
    if (share < 1) return
    this.#tween = undefined
    tween.finish()
  }

  #rewind(second: number): void {
    this.second = clamp(second, 0, this.seconds)
    this.#voiceState = 'waiting'
    this.#starting = undefined
    this.#listener.moved(this.second)
  }

  #startVoice(): void {
    this.#voiceState = 'starting'
    void this.#start(this.#voice.play(this.second))
  }

  #goOnWithoutVoice(seconds: number): void {
    this.second = Math.min(this.seconds, this.second + seconds)
    if (this.second === this.seconds) this.#finish()
  }

  #follow(): void {
    const heard = this.#voice.second
    if (this.#voice.ended && heard < this.seconds - tailWithoutVoice) return this.#loseVoice()
    if (this.#voice.ended || heard >= this.seconds) return this.#finish()
    if (this.#voice.paused) return this.#pause(true)
    this.second = heard
  }

  #pause(paused: boolean): void {
    this.paused = paused
    if (paused) {
      if (this.isSounding) this.#voice.pause()
      else this.#voice.hold()
    } else if (this.isSounding) void this.#start(this.#voice.resume())
    else {
      if (this.#voiceState === 'starting') this.#rewind(this.second)
      this.#stopVoice()
    }
    this.#listener.changed()
  }

  async #start(starting: Promise<void>): Promise<void> {
    this.#starting = starting
    const failure = await starting.then(
      () => undefined,
      (error: Error) => error.name
    )
    if (this.#starting !== starting) return
    const refused = failure === 'AbortError' || failure === 'NotAllowedError'
    if (failure !== undefined && !refused) return this.#loseVoice()
    this.#voiceState = 'sounding'
    if (refused || this.paused) this.#pause(true)
    else this.#listener.changed()
  }

  #stopVoice(): void {
    this.#starting = undefined
    this.#voice.stop()
  }

  #loseVoice(): void {
    this.#voiceState = 'silent'
    this.#stopVoice()
    this.#listener.changed()
  }

  #finish(): void {
    this.second = this.seconds
    this.paused = false
    this.#stopVoice()
    this.#enter('ended')
  }
}
