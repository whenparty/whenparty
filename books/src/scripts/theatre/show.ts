import {clamp, smooth} from './maths.ts'
import type {SpreadPlan} from './timeline.ts'

const longestStep = 0.05
const driftToJump = 0.3
const voiceOverrun = 1
const voiceMovedBack = 0.5
const lastBreath = 0.4
const breath = 0.05
const flightBeforeOpening = 0.8
const shortestFlight = 0.2

export type ShowState = 'shut' | 'opening' | 'telling' | 'turning' | 'finishing' | 'ended' | 'closing'
export type SpreadVoiceState = 'waiting' | 'starting' | 'sounding' | 'silent'

export type Voice = {
  readonly second: number
  readonly sounding: boolean
  readonly paused: boolean
  readonly calledOn: boolean
  readonly ended: boolean
  readonly failed: boolean
  play(from: number): Promise<void>
  resume(): Promise<void>
  pause(): void
  hold(): void
  stop(): void
}

export type ShowListener = {
  changed(): void
  spreadRaised(): void
  sparked(): void
  rustled(kind: 'page' | 'cover'): void
}

export type RaisedSpread = {
  index: number
  second: number
  age: number
  fold: number
  wingsShut: number
  rest: number
  voice: SpreadVoiceState
}

type Tween = {elapsed: number; seconds: number; apply: (share: number) => void; finish: () => void}

const interruptible = new Set<ShowState>(['opening', 'telling', 'ended'])

export class Show {
  state: ShowState = 'shut'
  paused = false
  calm = false
  flight = 0
  opened = 0
  glow = 0
  afterword = 0
  turningSheet: number | null = null
  spread: RaisedSpread | null = null

  readonly #plan: SpreadPlan[]
  readonly #voice: Voice
  readonly #listener: ShowListener
  #tweens: Tween[] = []
  #closeAsked = false
  #starting: Promise<void> | undefined

  constructor(plan: SpreadPlan[], voice: Voice, listener: ShowListener) {
    this.#plan = plan
    this.#voice = voice
    this.#listener = listener
  }

  get spreadCount(): number {
    return this.#plan.length
  }

  get isSilent(): boolean {
    return this.spread?.voice === 'silent'
  }

  get isSounding(): boolean {
    return this.spread?.voice === 'sounding'
  }

  async open(calm: boolean, waited = 0): Promise<void> {
    if (this.state !== 'shut') return
    this.calm = calm
    this.paused = false
    this.#closeAsked = false
    this.flight = this.opened = this.glow = this.afterword = 0
    this.#enter('opening')
    if (calm) {
      this.flight = this.opened = 1
      this.#raise(0)
      this.spread!.age = 4
    } else {
      this.#listener.rustled('page')
      void this.#tween(1.2, share => (this.flight = smooth(share)))
      await this.#tween(Math.max(shortestFlight, flightBeforeOpening - waited))
      this.#listener.rustled('cover')
      await this.#unfold()
    }
    this.#settle('telling')
  }

  close(): void {
    if (this.state === 'shut' || this.state === 'closing') return
    if (interruptible.has(this.state)) return void this.#shut()
    this.#closeAsked = true
    this.#stopVoice()
  }

  togglePause(): void {
    if (this.state !== 'telling') return
    this.#pause(!this.paused)
  }

  turn(step: 1 | -1): boolean {
    if (this.state !== 'telling' || !this.spread) return false
    const next = this.spread.index + step
    if (next < 0) return false
    const turns = next < this.#plan.length
    void (turns ? this.#leaf(next, false) : this.#finish())
    return turns
  }

  async again(): Promise<void> {
    if (this.state !== 'ended') return
    this.paused = false
    this.#enter('opening')
    const from = this.afterword
    const unfolding = this.#unfold()
    if (!this.calm) void this.#tween(1.9, share => (this.afterword = from * (1 - smooth(share))))
    else this.afterword = 0
    await unfolding
    this.#settle('telling')
  }

  tick(elapsed: number): void {
    const seconds = Math.min(longestStep, elapsed)
    this.#tweens = this.#tweens.filter(tween => {
      tween.elapsed += seconds
      const share = tween.seconds > 0 ? clamp(tween.elapsed / tween.seconds) : 1
      tween.apply(share)
      if (share < 1) return true
      tween.finish()
      return false
    })
    if (this.paused && this.#voice.calledOn) this.#pause(false)
    if (!this.spread || this.paused || this.spread.fold > 0) return
    this.#advance(this.spread, seconds)
  }

  #enter(state: ShowState): void {
    this.state = state
    this.#listener.changed()
  }

  #settle(state: 'telling' | 'ended'): void {
    this.#enter(state)
    if (this.#closeAsked) void this.#shut()
  }

  #tween(seconds: number, apply: (share: number) => void = () => {}): Promise<void> {
    return new Promise(finish => this.#tweens.push({elapsed: 0, seconds: this.calm ? 0 : seconds, apply, finish}))
  }

  #raise(index: number): void {
    this.spread = {index, second: 0, age: 0, fold: 0, wingsShut: 0, rest: 0, voice: 'waiting'}
    this.#listener.spreadRaised()
  }

  async #unfold(): Promise<void> {
    if (!this.calm) this.#listener.sparked()
    this.#raise(0)
    if (this.calm) {
      this.spread!.age = 4
      this.opened = 1
      return
    }
    this.spread!.second = this.spread!.age = -1.15
    await this.#tween(1.9, share => {
      this.opened = smooth(share)
      this.glow = Math.sin(share * Math.PI) ** 0.7
    })
    this.glow = 0
  }

  #pause(paused: boolean): void {
    this.paused = paused
    const spread = this.spread!
    const heardInPart = spread.voice === 'sounding' && spread.rest === 0 && !this.#voice.ended
    if (paused) {
      if (heardInPart) this.#voice.pause()
      else this.#voice.hold()
    } else if (heardInPart) void this.#start(this.#voice.resume())
    else {
      if (spread.voice === 'starting') spread.voice = 'waiting'
      this.#stopVoice()
    }
    this.#listener.changed()
  }

  #startPage(spread: RaisedSpread, plan: SpreadPlan): void {
    spread.voice = 'starting'
    void this.#start(this.#voice.play(plan.from))
  }

  async #start(starting: Promise<void>): Promise<void> {
    const spread = this.spread!
    this.#starting = starting
    const failure = await starting.then(
      () => undefined,
      (error: Error) => error.name
    )
    if (this.#starting !== starting || this.state !== 'telling') return
    const refused = failure === 'AbortError' || failure === 'NotAllowedError'
    if (failure !== undefined && !refused) return this.#loseVoice(spread)
    spread.voice = 'sounding'
    if (refused || this.paused) this.#pause(true)
    else this.#listener.changed()
  }

  #stopVoice(): void {
    this.#starting = undefined
    this.#voice.stop()
  }

  #loseVoice(spread: RaisedSpread): void {
    spread.voice = 'silent'
    this.#stopVoice()
    this.#listener.changed()
  }

  #advance(spread: RaisedSpread, seconds: number): void {
    const plan = this.#plan[spread.index]!
    spread.age += seconds
    if (spread.voice === 'waiting') {
      spread.second = Math.min(plan.lead, spread.second + seconds)
      if (spread.second < plan.lead || this.state !== 'telling') return
      this.#startPage(spread, plan)
    } else if (spread.voice === 'silent') {
      spread.second += seconds
      if (spread.second > plan.lead + plan.to - plan.from) this.#goOn(false)
    } else if (spread.voice === 'sounding') this.#follow(spread, plan, seconds)
    else if (this.#voice.failed) this.#loseVoice(spread)
  }

  #follow(spread: RaisedSpread, plan: SpreadPlan, seconds: number): void {
    const heard = this.#voice.second
    const lastPage = this.#plan.length - 1
    const last = spread.index === lastPage
    const reached = this.#plan.findLastIndex(({from}) => from <= heard)
    const brokenOff = this.#voice.ended && reached < lastPage
    if (spread.rest === 0 && (this.#voice.failed || brokenOff)) return this.#loseVoice(spread)
    if (!last && (this.#voice.ended || heard >= plan.to + voiceOverrun)) return this.#catchUp(reached)
    if (plan.turn !== undefined && heard >= plan.turn) return this.#goOn(true)
    if (last ? this.#voice.ended : heard >= plan.to) {
      if (spread.rest === 0) this.#stopVoice()
      spread.rest += seconds
      spread.second += seconds
      if (spread.rest > (last ? lastBreath : breath)) this.#goOn(false)
      return
    }
    if (this.#voice.paused) return this.#pause(true)
    const comesFrom = this.#plan[spread.index - 1]?.turn ?? plan.from
    if (heard < comesFrom - voiceMovedBack) return this.#startPage(spread, plan)
    if (!this.#voice.sounding) return
    spread.second += seconds
    const drift = plan.lead + heard - plan.from - spread.second
    spread.second += Math.abs(drift) > driftToJump ? drift : drift * 0.2
  }

  #catchUp(reached: number): void {
    this.#raise(reached)
    this.#joinVoice()
    this.spread!.age = 4
    this.#listener.changed()
  }

  #joinVoice(): void {
    const spread = this.spread!
    const plan = this.#plan[spread.index]!
    spread.voice = 'sounding'
    spread.second = plan.lead + this.#voice.second - plan.from
  }

  #goOn(voiceGoesOn: boolean): void {
    if (this.state !== 'telling') return
    const next = this.spread!.index + 1
    if (next >= this.#plan.length) void this.#finish()
    else void this.#leaf(next, voiceGoesOn)
  }

  async #leaf(index: number, voiceGoesOn: boolean): Promise<void> {
    const old = this.spread!
    const forward = index > old.index
    this.paused = false
    if (!voiceGoesOn) this.#stopVoice()
    this.#enter('turning')
    await this.#foldAway(old)
    this.#listener.rustled('page')
    await this.#tween(1.05, share => (this.turningSheet = forward ? smooth(share) : 1 - smooth(share)))
    this.turningSheet = null
    this.#raise(index)
    if (this.calm) this.spread!.age = 4
    if (voiceGoesOn) this.#joinVoice()
    this.#settle('telling')
  }

  async #foldAway(spread: RaisedSpread): Promise<void> {
    await this.#tween(0.6, share => (spread.fold = Math.max(0.001, share)))
    if (this.#plan[spread.index]!.riseDelay > 0) await this.#tween(0.6, share => (spread.wingsShut = smooth(share)))
  }

  async #finish(): Promise<void> {
    this.paused = false
    this.#stopVoice()
    this.#enter('finishing')
    await this.#foldAway(this.spread!)
    this.#listener.rustled('page')
    await this.#tween(1.5, share => {
      this.opened = 1 - smooth(share)
      this.afterword = smooth(share)
    })
    this.spread = null
    this.#settle('ended')
  }

  async #shut(): Promise<void> {
    this.#closeAsked = false
    this.#tweens = []
    this.paused = false
    this.#stopVoice()
    this.#enter('closing')
    const {flight, opened, glow, afterword} = this
    void this.#tween(0.55, share => (this.glow = glow * (1 - share)))
    if (this.spread) {
      const figuresStand = this.spread.age > 0
      const folded = this.#foldAway(this.spread)
      if (figuresStand) await folded
    }
    if (opened > 0) {
      void this.#tween(1.1, share => (this.opened = opened * (1 - smooth(share))))
      await this.#tween(0.55)
    }
    await this.#tween(1.05, share => {
      this.flight = flight * (1 - smooth(share))
      this.afterword = afterword * (1 - share)
    })
    await this.#tween(0.05)
    this.spread = null
    this.#enter('shut')
  }
}
