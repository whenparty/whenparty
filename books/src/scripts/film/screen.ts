// Stryker disable all: it draws, which a person checks
import type {Performance} from '../player.ts'
import {mix} from '../theatre/maths.ts'
import type {Voice} from '../theatre/show.ts'
import {Reel} from './reel.ts'

const longestWaitForPicture = 8000
const hasPicture = 2
const appearsBy = 0.15
const roundness = 12

type Frame = Pick<DOMRect, 'x' | 'y' | 'width' | 'height'>

const showsPicture = (video: HTMLVideoElement): Promise<void> =>
  new Promise((resolve, reject) => {
    if (video.readyState >= hasPicture) return resolve()
    video.addEventListener('loadeddata', () => resolve(), {once: true})
    video.addEventListener('error', () => reject(new Error('The film did not load')), {once: true})
    setTimeout(() => reject(new Error('The film did not come in time')), longestWaitForPicture)
  })

export class Screen implements Performance {
  readonly show: Reel
  readonly picture: HTMLVideoElement
  #placeOnShelf: () => Frame = () => new DOMRect(0, 0, 200, 200)
  #lastFrame = 0

  static async open(host: HTMLElement, video: HTMLVideoElement, voice: Voice, seconds: number, onChange: () => void): Promise<Screen> {
    if (!video.isConnected) {
      video.hidden = true
      host.append(video)
    }
    await showsPicture(video)
    return new Screen(video, voice, seconds, onChange)
  }

  private constructor(video: HTMLVideoElement, voice: Voice, seconds: number, onChange: () => void) {
    this.picture = video
    this.show = new Reel(seconds, voice, {changed: onChange, moved: second => (video.currentTime = second)})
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

  dispose(): void {}

  read(): void {}

  point(): void {}

  readonly #step = (now: number): void => {
    this.show.tick(Math.max(0, now - this.#lastFrame) / 1000)
    this.#lastFrame = now
    this.#fly()
    if (this.show.state !== 'shut') requestAnimationFrame(this.#step)
    else this.picture.hidden = true
  }

  #fly(): void {
    const {flight} = this.show
    const {style, clientWidth: width, clientHeight: height, offsetLeft, offsetTop} = this.picture
    if (flight === 1 || width === 0) {
      style.transform = style.clipPath = style.opacity = ''
      return
    }
    const book = this.#placeOnShelf()
    const place = {
      x: mix(book.x, offsetLeft, flight),
      y: mix(book.y, offsetTop, flight),
      width: mix(book.width, width, flight),
      height: mix(book.height, height, flight)
    }
    const scale = Math.max(place.width / width, place.height / height)
    const left = place.x - offsetLeft + (place.width - width * scale) / 2
    const top = place.y - offsetTop + (place.height - height * scale) / 2
    const sides = (width - place.width / scale) / 2
    const ends = (height - place.height / scale) / 2
    style.transform = `translate(${left}px, ${top}px) scale(${scale})`
    style.clipPath = `inset(${ends}px ${sides}px round ${(roundness * (1 - flight)) / scale}px)`
    style.opacity = String(Math.min(1, flight / appearsBy))
  }
}
