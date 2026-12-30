// Stryker disable all: it draws, which a person checks
import type {Point} from '../geometry.ts'
import {fullTurn, palette} from '../pen.ts'
import {height, width} from '../stage.ts'
import {newFigure} from './figure.ts'
import {comeAlive, resetFigures, settle, sheet} from './figures.ts'
import {ideas} from './ideas.ts'

const wobblyRing = (x: number, y: number, radius: number, stretch: number, turns: number): Point[] => {
  const count = Math.floor(60 * turns) + 1
  return Array.from({length: count}, (_, i) => {
    const angle = (i / 60) * fullTurn - 1
    const away = radius * (1 + 0.13 * Math.sin(angle * 3 + x) + 0.05 * Math.sin(angle * 1.7))
    return [x + Math.cos(angle) * away * stretch, y + Math.sin(angle) * away]
  })
}

const faceWithEars = (x: number, y: number, size: number): Point[][] => {
  const smile = Array.from({length: 20}, (_, i): Point => [
    x + (-0.45 + (0.95 * i) / 19) * size,
    y + (0.3 + Math.sin((i / 19) * Math.PI) * 0.34) * size
  ])
  const ear = (...corners: Point[]) => corners.map(([right, down]): Point => [x + right * size, y + down * size])
  return [
    wobblyRing(x, y, size, 1.1, 1.05),
    wobblyRing(x - size * 0.4, y - size * 0.25, size * 0.17, 1, 1),
    wobblyRing(x + size * 0.42, y - size * 0.2, size * 0.15, 1.1, 1),
    smile,
    ear([-0.8, -0.7], [-0.75, -1.4], [-0.2, -1]),
    ear([0.25, -1], [0.8, -1.42], [0.85, -0.65])
  ]
}

const wave = (): Point[] =>
  Array.from({length: 60}, (_, i) => [width * 0.42 + (i / 59) * width * 0.42, height * 0.76 + Math.sin(i / 5.2) * height * 0.055])

const drawnBefore = (points: Point[]) => ({points, drawnAt: 0})

export const showExamples = (): void => {
  resetFigures()
  const face = newFigure(faceWithEars(width * 0.29, height * 0.42, Math.min(width, height) * 0.15).map(drawnBefore), {
    isExample: true,
    colours: palette[1]
  })
  sheet.figures.push(face)
  settle(face)
  const dragon = newFigure([drawnBefore(wave())], {isExample: true})
  sheet.figures.push(dragon)
  comeAlive(dragon)
  dragon.idea = ideas.find(({name}) => name === 'dragon')!
}
