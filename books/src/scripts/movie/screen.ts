// Stryker disable all: it draws, which a person checks
import {flyOutOf, type Frame} from '../flight.ts'
import type {Performance} from '../player.ts'
import type {Voice} from '../theatre/show.ts'
import {Reel} from './reel.ts'

export class Screen implements Performance {
  readonly show: Reel
  readonly picture: HTMLElement
  #placeOnShelf: () => Frame = () => new DOMRect(0, 0, 200, 200)
  #lastFrame = 0

  constructor(picture: HTMLElement, voice: Voice, seconds: number, onChange: () => void, moved: (second: number) => void = () => {}) {
    this.picture = picture
    const putAwayOnceShut = (): void => {
      if (this.show.state === 'shut') picture.hidden = true
      onChange()
    }
    this.show = new Reel(seconds, voice, {changed: putAwayOnceShut, moved})
  }

  open(placeOnShelf: () => Frame, calm: boolean): Promise<void> {
    this.#placeOnShelf = placeOnShelf
    this.picture.hidden = false
    const opened = this.show.open(calm)
    this.#fly()
    this.#lastFrame = performance.now()
    requestAnimationFrame(this.#step)
    return opened
  }

  readonly #step = (now: number): void => {
    if (this.show.state === 'shut') return
    this.show.tick(Math.max(0, now - this.#lastFrame) / 1000)
    this.#lastFrame = now
    this.#fly()
    requestAnimationFrame(this.#step)
  }

  #fly(): void {
    flyOutOf(this.#placeOnShelf(), this.picture, this.show.flight)
  }
}
