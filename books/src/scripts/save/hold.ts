import type {Show} from '../theatre/show.ts'

type Told = Pick<Show, 'paused' | 'togglePause'>

export class Hold {
  readonly #show: () => Told
  #holds = false
  #goesOn = false

  constructor(show: () => Told) {
    this.#show = show
  }

  hold(): void {
    this.#holds = true
    this.#goesOn = !this.#show().paused
    this.follow()
  }

  follow(): void {
    if (this.#holds) this.#setPaused(true)
  }

  release(): void {
    this.#holds = false
    if (this.#goesOn) this.#setPaused(false)
    this.#goesOn = false
  }

  #setPaused(paused: boolean): void {
    const show = this.#show()
    if (show.paused !== paused) show.togglePause()
  }
}
