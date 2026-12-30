import {translate} from '../language.ts'
import type {Picture} from './picture.ts'

const picturePath = (page: Document, data: string): SVGPathElement => {
  const path = page.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', data)
  return path
}

const drawingOf = (page: Document, {isOwn, lines, shapes}: Picture, isPainted: boolean): SVGSVGElement => {
  const drawing = page.createElementNS('http://www.w3.org/2000/svg', 'svg')
  drawing.setAttribute('viewBox', isOwn ? '0 0 100 100' : '0 0 32 32')
  drawing.setAttribute('aria-hidden', 'true')
  for (const [data, colour] of shapes) {
    const shape = picturePath(page, data)
    shape.setAttribute('fill', colour)
    drawing.append(shape)
  }
  for (const [data, colour] of isOwn ? lines : []) {
    const line = picturePath(page, data)
    line.setAttribute('class', 'line')
    if (isPainted) {
      line.setAttribute('stroke', colour)
    }
    drawing.append(line)
  }
  return drawing
}

export const albumButton = (page: Document, picture: Picture, isPainted: boolean): HTMLButtonElement => {
  const button = page.createElement('button')
  button.type = 'button'
  button.classList.toggle('blank', !isPainted)
  button.classList.toggle('own', picture.isOwn)
  button.setAttribute('aria-label', translate(picture.name))
  button.append(drawingOf(page, picture, isPainted))
  return button
}
