import {pickOne, random} from '../chance.ts'
import {distance, type Point} from '../geometry.ts'
import {notes, tone} from '../sound.ts'
import {now} from '../stage.ts'
import type {Picture} from './picture.ts'
import {emojiMargin, emojiScale} from './pictures.ts'
import {isPictureDone, paintedShare, type Spot} from './progress.ts'

export interface PaintSpot extends Spot {
  readonly x: number
  readonly y: number
}

interface Plant {
  readonly x: number
  readonly y: number
  readonly since: number
  readonly colour: string
  readonly size: number
}

type ColouredPath = readonly [path: Path2D, colour: string]

export interface Painting {
  readonly picture: Picture
  readonly lines: readonly ColouredPath[]
  readonly shapes: readonly ColouredPath[]
  readonly spots: readonly PaintSpot[]
  strokes: Point[][]
  plants: Plant[]
  share: number
  doneAt: number
}

export const lineWidth = 9.5
const spotGapOnLine = 1.6
const spotGapInShape = 3.6
const mostPlants = 260
const flowerColours = ['#ff6b81', '#fff', '#ffd23f', '#b197fc', '#ff922b']

const spotsOnLines = ({lines}: Picture, page: Document): PaintSpot[] => {
  const line = page.createElementNS('http://www.w3.org/2000/svg', 'path')
  return lines.flatMap(([data], path) => {
    line.setAttribute('d', data)
    const spots: PaintSpot[] = []
    for (let away = 0; away <= line.getTotalLength(); away += spotGapOnLine) {
      const {x, y} = line.getPointAtLength(away)
      spots.push({x, y, path, isPainted: false})
    }
    return spots
  })
}

const spotsInShapes = (shapes: readonly ColouredPath[], page: Document): PaintSpot[] => {
  const probe = page.createElement('canvas').getContext('2d')!
  const spots: PaintSpot[] = []
  for (let x = 2; x < 100; x += spotGapInShape) {
    for (let y = 2; y < 100; y += spotGapInShape) {
      if (shapes.some(([path]) => probe.isPointInPath(path, x, y))) {
        spots.push({x, y, path: 0, isPainted: false})
      }
    }
  }
  return spots
}

const shapePath = (data: string, isOwn: boolean): Path2D => {
  const path = new Path2D(data)
  if (isOwn) {
    return path
  }
  const placed = new Path2D()
  placed.addPath(path, new DOMMatrix([emojiScale, 0, 0, emojiScale, emojiMargin, emojiMargin]))
  return placed
}

export const newPainting = (picture: Picture, page: Document): Painting => {
  const shapes = picture.shapes.map(([data, colour]): ColouredPath => [shapePath(data, picture.isOwn), colour])
  return {
    picture,
    lines: picture.lines.map(([data, colour]): ColouredPath => [new Path2D(data), colour]),
    shapes,
    spots: picture.kind === 'path' ? spotsOnLines(picture, page) : spotsInShapes(shapes, page),
    strokes: [],
    plants: [],
    share: 0,
    doneAt: 0
  }
}

export const wash = (painting: Painting): void => {
  painting.strokes = []
  painting.plants = []
  painting.share = 0
  painting.doneAt = 0
  for (const spot of painting.spots) {
    spot.isPainted = false
  }
}

const growPlant = ({plants}: Painting, [x, y]: Point): void => {
  plants.push({x, y: y + 3, since: now, colour: random(1) < 0.45 ? pickOne(flowerColours) : '', size: random(0.75, 1.25)})
  tone(pickOne(notes) * 1.5, 0.12, 0.03)
}

const dab = (painting: Painting, point: Point): void => {
  const isShapes = painting.picture.kind === 'shapes'
  const reach = isShapes ? 6.6 : 5.6
  let nearest = Infinity
  for (const spot of painting.spots) {
    const gap = distance([spot.x, spot.y], point)
    nearest = Math.min(nearest, gap)
    if (gap < reach) {
      spot.isPainted = true
    }
  }
  const isOutside = nearest > (isShapes ? 7 : lineWidth * 0.95)
  if (isOutside && painting.plants.length < mostPlants && !painting.plants.some(({x, y}) => distance([x, y], point) < 6)) {
    growPlant(painting, point)
  }
}

export const paintTo = (painting: Painting, stroke: Point[], [x, y]: Point): void => {
  const last = stroke.at(-1)
  const steps = last ? Math.max(1, Math.ceil(distance(last, [x, y]) / 2.2)) : 1
  for (let step = 1; step <= steps; step++) {
    const share = step / steps
    const point: Point = last ? [last[0] + (x - last[0]) * share, last[1] + (y - last[1]) * share] : [x, y]
    stroke.push(point)
    dab(painting, point)
  }
  painting.share = paintedShare(painting.spots)
}

export const isJustDone = ({doneAt, picture, spots}: Painting): boolean => !doneAt && isPictureDone(picture.kind, spots)
