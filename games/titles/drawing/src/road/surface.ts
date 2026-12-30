// Stryker disable all: it draws, which a person checks
import {fullTurn, stroke} from '../pen.ts'
import {field, isFreePlay, type Crossing, type Road} from './field.ts'
import {pointOn, ringRadius} from './roads.ts'
import {context, density, height, newLayer, unit, width} from '../stage.ts'

let roadsLayer: CanvasRenderingContext2D | undefined

type Look = readonly [edge: string, fill: string, dashes: string, pattern: readonly number[], size: number]

const surfaces = {
  road: ['#d9a07c', '#4a4260', '#ffe08a', [14, 18], 30],
  water: ['#ffe3b3', '#4dabf7', '#d0ebff', [10, 16], 38],
  rail: ['#c98a62', '#8a5a2b', '#f1f3f5', [6, 15], 30],
  sky: ['#ffffff66', '#ffffff', '#a5d8ff', [2, 16], 30],
  space: ['#5f3dc466', '#3b2a78', '#ffd23f', [1, 18], 30],
  sand: ['#e0a868', '#ffd98a', '#b5762f', [9, 15], 30],
  grass: ['#3f9b50', '#7ccf6a', '#ffffff', [1, 20], 32]
} satisfies Record<string, Look>

export type Surface = keyof typeof surfaces

const surface = (): Look => surfaces[(!isFreePlay && field.scene?.story.surface) || 'road']

export const pave = (road: Road, on: CanvasRenderingContext2D): void => {
  if (!road.path) {
    return
  }
  const [edge, fill, dashes, pattern, size] = surface()
  const thickness = size * unit
  stroke(road.path, edge, thickness + 10 * unit, on)
  stroke(road.path, fill, thickness, on)
  on.setLineDash(pattern.map(dash => dash * unit))
  stroke(road.path, dashes, (pattern[0] < 3 ? 7 : 4) * unit, on)
  on.setLineDash([])
}

export const resizeRoads = (): void => {
  roadsLayer = newLayer()
}

export const drawRoads = (): void => {
  if (roadsLayer) {
    context.drawImage(roadsLayer.canvas, 0, 0, width, height)
  }
}

export const repave = (): void => {
  if (!roadsLayer) {
    return
  }
  roadsLayer.setTransform(density, 0, 0, density, 0, 0)
  roadsLayer.clearRect(0, 0, width, height)
  for (const road of field.roads) {
    if (!road.isLive) {
      pave(road, roadsLayer)
    }
  }
  drawJunctions(roadsLayer)
}

export const flyover = ({path}: Crossing): void => {
  if (!path) {
    return
  }
  const thickness = 30 * unit
  context.save()
  context.lineCap = 'butt'
  const band = (colour: string, wide: number) => {
    context.strokeStyle = colour
    context.lineWidth = wide
    context.lineCap = 'butt'
    context.lineJoin = 'round'
    context.stroke(path)
  }
  context.translate(0, 7 * unit)
  band('#2a1b3d40', thickness + 20 * unit)
  context.translate(0, -7 * unit)
  band('#e03131', thickness + 18 * unit)
  band('#fff', thickness + 8 * unit)
  band('#5b5178', thickness)
  context.setLineDash([14 * unit, 18 * unit])
  band('#ffe08a', 4 * unit)
  context.setLineDash([])
  context.restore()
}

const drawJunctions = (on: CanvasRenderingContext2D): void => {
  for (const junction of field.junctions) {
    if (!junction.isMiddle) {
      const place = pointOn(junction.other, junction.otherPosition)
      const [, fill, mark] = surface()
      on.fillStyle = fill
      on.beginPath()
      on.arc(place[0], place[1], 19 * unit, 0, fullTurn)
      on.fill()
      on.strokeStyle = mark
      on.lineWidth = 3 * unit
      on.beginPath()
      on.arc(place[0], place[1], 9 * unit, 0, fullTurn)
      on.stroke()
    }
  }
  for (const crossing of field.crossings) {
    if (crossing.type === 'ring') {
      const radius = ringRadius()
      on.beginPath()
      on.arc(crossing.x, crossing.y, radius + 20 * unit, 0, fullTurn)
      on.fillStyle = '#d9a07c'
      on.fill()
      on.beginPath()
      on.arc(crossing.x, crossing.y, radius + 15 * unit, 0, fullTurn)
      on.fillStyle = '#4a4260'
      on.fill()
      on.setLineDash([12 * unit, 14 * unit])
      on.beginPath()
      on.arc(crossing.x, crossing.y, radius, 0, fullTurn)
      on.strokeStyle = '#ffe08a'
      on.lineWidth = 4 * unit
      on.stroke()
      on.setLineDash([])
      on.beginPath()
      on.arc(crossing.x, crossing.y, radius - 15 * unit, 0, fullTurn)
      on.fillStyle = '#5ccf74'
      on.fill()
      on.fillStyle = '#fff'
      for (let i = 0; i < 6; i++) {
        on.beginPath()
        on.arc(
          crossing.x + Math.cos((i * fullTurn) / 6) * 8 * unit,
          crossing.y + Math.sin((i * fullTurn) / 6) * 8 * unit,
          6 * unit,
          0,
          fullTurn
        )
        on.fill()
      }
      on.fillStyle = '#ffd23f'
      on.beginPath()
      on.arc(crossing.x, crossing.y, 6 * unit, 0, fullTurn)
      on.fill()
    }
  }
}
