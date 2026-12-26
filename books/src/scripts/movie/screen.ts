// Stryker disable all: it draws, which a person checks
import {flyOutOf, type Frame} from '../flight.ts'
import type {Performance} from '../player.ts'
import type {Voice} from '../theatre/show.ts'
import {Reel} from './reel.ts'

export class Screen implements Performance {
  readonly show: Reel
  readonly picture: HTMLVideoElement
  #placeOnShelf: () => Frame = () => new DOMRect(0, 0, 200, 200)
  #lastFrame = 0

  constructor(video: HTMLVideoElement, voice: Voice, seconds: number, onChange: () => void) {
    this.picture = video
    const putAwayOnceShut = (): void => {
      if (this.show.state === 'shut') video.hidden = true
      onChange()
    }
    this.show = new Reel(seconds, voice, {changed: putAwayOnceShut, moved: second => (video.currentTime = second)})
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
