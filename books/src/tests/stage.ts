import assert from 'node:assert/strict'
import {Show, type ShowListener, type Voice} from '../scripts/theatre/show.ts'
import type {SpreadPlan} from '../scripts/theatre/timeline.ts'
import type {State} from './show.states.ts'

export const frame = 0.05
export const pageSeconds = 20
const pages = 4
export const middle = 1
export const last = pages - 1

const planOf = (turn?: number, riseDelay = 0): SpreadPlan[] =>
  Array.from({length: pages}, (_, page) => ({
    from: page * pageSeconds,
    to: (page + 1) * pageSeconds,
    turn: page === middle ? turn : undefined,
    lead: 0.9,
    riseDelay,
    text: '',
    words: [],
    sentences: []
  }))

export class FakeVoice implements Voice {
  second = 0
  sounding = false
  paused = true
  ended = false
  failed = false
  holdsStart = false
  neverLoads = false
  silent = false
  #wanted = false
  #mayGoOn = false
  #start: ((refusal?: string) => void) | undefined

  play(from: number): Promise<void> {
    if (this.neverLoads) return Promise.reject(Object.assign(new Error('no voice'), {name: 'NotSupportedError'}))
    this.failed = false
    this.second = from
    return this.resume()
  }

  async resume(): Promise<void> {
    this.#wanted = true
    if (this.ended) this.second = 0
    this.ended = this.paused = false
    const refusal = this.holdsStart ? await new Promise<string | undefined>(start => (this.#start = start)) : undefined
    if (refusal) {
      this.paused = true
      throw Object.assign(new Error('no voice'), {name: refusal})
    }
    this.sounding = true
  }

  pause(): void {
    this.#wanted = false
    this.#mayGoOn = true
    this.pauseFromOutside()
  }

  stop(): void {
    this.#wanted = this.#mayGoOn = false
    this.pauseFromOutside()
  }

  pauseFromOutside(): void {
    this.sounding = false
    this.paused = true
    this.answer('AbortError')
  }

  playFromOutside(): void {
    if (!this.#wanted && !this.#mayGoOn) return
    this.paused = false
    this.sounding = true
  }

  answer(refusal?: string): void {
    this.holdsStart = false
    this.#start?.(refusal)
    this.#start = undefined
  }

  fail(): void {
    this.failed = true
    this.sounding = false
    this.answer('NotSupportedError')
  }
}

export type Stage = {
  show: Show
  voice: FakeVoice
  rustles: string[]
  raised: number[]
  sparks: string[]
  pass: (seconds: number) => Promise<void>
  until: (state: State) => Promise<void>
}

const answered = (): Promise<void> => new Promise(resolve => setImmediate(resolve))

export const stateOf = ({state, paused, spread}: Show): State => {
  if (state !== 'telling') return state
  if (paused) return 'paused'
  if (spread?.voice === 'silent') return 'silent'
  return spread?.voice === 'sounding' ? 'playing' : 'waiting'
}

type Setting = {turn?: number; riseDelay?: number; changed?: ShowListener['changed']}

export const newStage = ({turn, riseDelay, changed = () => {}}: Setting = {}): Stage => {
  const voice = new FakeVoice()
  const rustles: string[] = []
  const raised: number[] = []
  const sparks: string[] = []
  const show = new Show(planOf(turn, riseDelay), voice, {
    changed,
    spreadRaised: () => void raised.push(show.spread!.index),
    sparked: () => void sparks.push(show.state),
    rustled: kind => void rustles.push(kind)
  })
  const step = async (): Promise<void> => {
    if (voice.sounding) voice.second += frame
    show.tick(frame)
    await answered()
  }
  return {
    show,
    voice,
    rustles,
    raised,
    sparks,
    pass: async seconds => {
      for (let passed = 0; passed < seconds; passed += frame) await step()
    },
    until: async state => {
      for (let frames = 0; stateOf(show) !== state; frames++) {
        assert.ok(frames < 400, `the show stays ${stateOf(show)} and does not become ${state}`)
        await step()
      }
    }
  }
}

export const readAt = async (stage: Stage, page: number, waited = 0): Promise<void> => {
  void stage.show.open(false, waited)
  await stage.until('playing')
  while (stage.show.spread!.index < page) {
    stage.show.turn(1)
    await stage.until('playing')
  }
}
