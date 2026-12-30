// Stryker disable all: it draws, which a person checks
import {clamp, type Point} from '../geometry.ts'
import {translate} from '../language.ts'
import {curve, flower, ink, oval, pop, stroke, tuft} from '../pen.ts'
import {context, density, height, motion, newLayer, now, unit, width} from '../stage.ts'
import {lineWidth, type Painting} from './painting.ts'
import {showsMissing} from './progress.ts'

const roomAbove = 84
const roomBelow = 40
const paper = '#fff'
const paperEdge = '#f3a9b8'

let scale = 1
let left = 0
let top = 0
let paint: CanvasRenderingContext2D | undefined
let colours: CanvasRenderingContext2D | undefined
let isPaintOld = true

export const onPicture = ([x, y]: Point): Point => [(x - left) / scale, (y - top) / scale]
export const onSheet = ([x, y]: Point): Point => [left + x * scale, top + y * scale]

export const refreshPaint = (): void => {
  isPaintOld = true
}

const fillAndStroke = (on: CanvasRenderingContext2D, path: Path2D, fill: string, edge: string, thickness: number): void => {
  on.fillStyle = fill
  on.fill(path)
  stroke(path, edge, thickness, on)
}

export const putOnEasel = ({lines, picture, shapes}: Painting): void => {
  if (!colours) {
    return
  }
  const pixels = scale * density
  colours.setTransform(pixels, 0, 0, pixels, 0, 0)
  colours.clearRect(0, 0, 100, 100)
  if (picture.kind === 'shapes') {
    for (const [path, colour] of shapes) {
      fillAndStroke(colours, path, colour, colour, 1.6)
    }
  } else {
    for (const [path, colour] of lines) {
      stroke(path, colour, lineWidth, colours)
    }
  }
  refreshPaint()
}

export const resizeEasel = (painting: Painting): void => {
  const room = height - roomAbove - roomBelow
  const size = Math.min(width * 0.94, room * 1.08)
  scale = size / 100
  left = (width - size) / 2
  top = roomAbove + (room - size) / 2
  paint = newLayer(Math.ceil(size * density), Math.ceil(size * density))
  colours = newLayer(Math.ceil(size * density), Math.ceil(size * density))
  putOnEasel(painting)
}

const drawPlants = ({plants}: Painting): void => {
  for (const {colour, size, since, x, y} of plants) {
    const place = onSheet([x, y])
    const grown = pop((now - since) * 3) * size * Math.max(0.6, scale / 6)
    if (colour) {
      flower(...place, grown, colour)
    } else {
      tuft(...place, grown, '#2f9e4f')
    }
  }
}

const drawPaper = ({lines, picture, shapes}: Painting): void => {
  if (picture.kind === 'shapes') {
    for (const [path] of shapes) {
      stroke(path, paperEdge, 4)
    }
    for (const [path] of shapes) {
      fillAndStroke(context, path, paper, paperEdge, picture.isOwn ? 1.4 : 0.9)
    }
  }
  for (const [path] of lines) {
    stroke(path, paperEdge, lineWidth + 2.4)
  }
  for (const [path] of lines) {
    stroke(path, paper, lineWidth)
  }
}

const renewPaint = ({picture, strokes}: Painting, on: CanvasRenderingContext2D, from: CanvasRenderingContext2D): void => {
  const pixels = scale * density
  on.setTransform(pixels, 0, 0, pixels, 0, 0)
  on.globalCompositeOperation = 'source-over'
  on.clearRect(0, 0, 100, 100)
  for (const points of strokes) {
    if (points.length) {
      stroke(curve(points), '#000', picture.kind === 'shapes' ? 13 : 15, on)
    }
  }
  on.setTransform(1, 0, 0, 1, 0, 0)
  on.globalCompositeOperation = 'source-in'
  on.drawImage(from.canvas, 0, 0)
  isPaintOld = false
}

const drawPaint = (painting: Painting): void => {
  if (!paint || !colours) {
    return
  }
  if (isPaintOld) {
    renewPaint(painting, paint, colours)
  }
  context.drawImage(paint.canvas, 0, 0, 100, 100)
}

const drawMissing = ({picture, share, spots}: Painting): void => {
  if (!showsMissing(share)) {
    return
  }
  const each = picture.kind === 'shapes' ? 2 : 3
  spots.forEach(({isPainted, x, y}, i) => {
    if (!isPainted && i % each === 0) {
      oval('#ffb703', x, y, 1.1 + 0.6 * Math.sin(now * 5 + i) * motion)
    }
  })
}

const drawThinnerLines = ({lines, picture}: Painting, since: number, alive: number): void => {
  if (!picture.isOwn && alive >= 1) {
    return
  }
  for (const [path, colour] of lines) {
    context.globalAlpha = Math.min(1, since * 2.5) * (picture.isOwn ? 1 : 1 - alive)
    stroke(path, colour, lineWidth - (lineWidth - 4) * alive)
  }
  context.globalAlpha = 1
}

const drawName = ({picture}: Painting, alive: number): void => {
  const size = 34 * Math.max(unit, 0.7)
  context.globalAlpha = alive
  context.fillStyle = ink
  context.font = `700 ${Math.round(size)}px "Balsamiq Sans",sans-serif`
  context.textAlign = 'center'
  context.fillText(translate(picture.name), width / 2, height - size)
  context.globalAlpha = 1
}

const placePicture = ({picture}: Painting, since: number, alive: number): void => {
  const [right, down, turn, squeeze] = alive ? picture.move(since * motion) : [0, 0, 0]
  context.translate(left, top)
  context.scale(scale, scale)
  context.translate(50 + right * alive, 50 + down * alive)
  context.rotate(turn * alive)
  if (squeeze) {
    context.scale(1 - (1 - squeeze) * alive, 1)
  }
  context.translate(-50, -50)
}

export const drawEasel = (painting: Painting): void => {
  const {doneAt, picture, shapes} = painting
  const since = doneAt ? now - doneAt : 0
  const alive = clamp((since - 0.3) * 1.6, 0, 1)
  drawPlants(painting)
  context.save()
  placePicture(painting, since, alive)
  if (alive) {
    context.globalAlpha = alive
    for (const [path, colour] of shapes) {
      context.fillStyle = colour
      context.fill(path)
    }
    context.globalAlpha = 1
  }
  if (doneAt) {
    drawThinnerLines(painting, since, alive)
  } else {
    drawPaper(painting)
  }
  if (since < 0.45) {
    drawPaint(painting)
  }
  if (!doneAt) {
    drawMissing(painting)
  }
  if (alive) {
    context.globalAlpha = alive
    picture.drawDetails(since)
    context.globalAlpha = 1
  }
  context.restore()
  if (alive) {
    drawName(painting, alive)
  }
}

export const drawFingertip = ([x, y]: Point): void => oval('#ffffff88', x, y, scale * 4)
