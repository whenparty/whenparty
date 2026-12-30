// Stryker disable all: it draws, which a person checks
import {fullTurn} from '../pen.ts'
import {context, density, height, newLayer, unit, width} from '../stage.ts'

type Hill = readonly [colour: string, base: number, rise: number, waves: number, phase: number]

export const hills: readonly Hill[] = [
  ['#ffc27d', 0.56, 0.05, 1.4, 0.4],
  ['#f79a6b', 0.68, 0.06, 1.1, 2.1],
  ['#e9785f', 0.81, 0.05, 1.7, 4]
]

export const ridge = ([, base, rise, waves, phase]: Hill, x: number): number =>
  height *
  (base + Math.sin((x / width) * fullTurn * waves + phase) * rise + Math.sin((x / width) * fullTurn * waves * 2.3 + phase) * rise * 0.3)

let landscape: CanvasRenderingContext2D | undefined

export const drawLandscape = (): void => {
  if (landscape) {
    context.drawImage(landscape.canvas, 0, 0, width, height)
  }
}

export const paintLandscape = (): void => {
  landscape = newLayer()
  const on = landscape
  on.scale(density, density)
  const sky = on.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, '#ff9f68')
  sky.addColorStop(1, '#ffd98a')
  on.fillStyle = sky
  on.fillRect(0, 0, width, height)
  on.fillStyle = '#fff1b8'
  on.beginPath()
  on.arc(width * 0.78, height * 0.3, Math.min(width, height) * 0.13, 0, fullTurn)
  on.fill()
  hills.forEach(hill => {
    on.fillStyle = hill[0]
    on.beginPath()
    on.moveTo(0, height)
    for (let x = 0; x <= width + 8; x += 8) {
      on.lineTo(x, ridge(hill, x))
    }
    on.lineTo(width, height)
    on.fill()
  })
  on.fillStyle = '#ffe9c2'
  ;[
    [0.16, 0.24, 1],
    [0.5, 0.18, 0.7]
  ].forEach(([x, y, size]) => {
    for (const [offsetX, offsetY, radius] of [
      [-34, 4, 20],
      [0, -6, 30],
      [34, 4, 22],
      [0, 10, 24]
    ]) {
      on.beginPath()
      on.arc(width * x + offsetX * size * unit, height * y + offsetY * size * unit, radius * size * unit, 0, fullTurn)
      on.fill()
    }
  })
}
