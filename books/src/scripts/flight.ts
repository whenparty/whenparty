// Stryker disable all: it draws, which a person checks
import {mix} from './theatre/maths.ts'

const appearsBy = 0.15
const roundness = 12

export type Frame = Pick<DOMRect, 'x' | 'y' | 'width' | 'height'>

export const flyOutOf = (book: Frame, picture: HTMLElement, flight: number): void => {
  const {style, clientWidth: width, clientHeight: height, offsetLeft, offsetTop} = picture
  if (flight === 1 || width === 0) {
    style.transform = style.clipPath = style.opacity = ''
    return
  }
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
