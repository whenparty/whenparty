import {Reel, type ReelListener} from '../movie/reel.ts'
import type {Voice} from '../theatre/show.ts'
import {pageAt} from './folds.ts'

const beforeWords = 0.1

export class AccordionShow extends Reel {
  readonly #turns: readonly number[]
  readonly #changed: () => void

  constructor(turns: readonly number[], seconds: number, voice: Voice, listener: ReelListener) {
    super(seconds, voice, listener)
    this.#turns = turns
    this.#changed = () => listener.changed()
  }

  get spreadCount(): number {
    return this.#turns.length
  }

  get spread(): {index: number} {
    return {index: pageAt(this.#turns, this.second)}
  }

  override tick(elapsed: number): void {
    const {index} = this.spread
    super.tick(elapsed)
    if (this.spread.index !== index) this.#changed()
  }

  turn(step: 1 | -1): boolean {
    if (this.state !== 'telling') return false
    const next = this.spread.index + step
    if (next < 0) return false
    const turns = next < this.spreadCount
    this.wind(turns ? this.#turns[next]! - beforeWords : this.seconds)
    this.letGo()
    if (this.paused) this.togglePause()
    return turns
  }
}
