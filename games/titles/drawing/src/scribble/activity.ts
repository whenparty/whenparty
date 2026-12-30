import type {Activity, Finger} from '../activity.ts'
import {showHint} from '../hint.ts'
import {translate} from '../language.ts'
import {curve, eye, fullTurn, oval, segment, smile, stroke} from '../pen.ts'
import {context, height, motion, now, unit, width} from '../stage.ts'
import {drawFigure} from './draw-figure.ts'
import {showExamples} from './examples.ts'
import {sheet, take, tap, tellWhatIsDrawn, wakeUp} from './figures.ts'
import {askForWish, askerOf, giveUpWishes} from './wishes.ts'

const background = '#0d5257'
const fingers = new Set<Finger>()

const drawBoard = (): void => {
  context.fillStyle = background
  context.fillRect(0, 0, width, height)
  context.fillStyle = '#0a464b'
  for (let i = 0; i < 9; i++) {
    context.beginPath()
    context.arc(((i * 0.37) % 1) * width, ((i * 0.61) % 1) * height, (60 + ((i * 23) % 90)) * unit, 0, fullTurn)
    context.fill()
  }
}

const holdLastFigure = (): void => {
  const last = sheet.figures.at(-1)
  if (!last?.reading) {
    return
  }
  const {isClean, isSharp, isSticks, patience, reading} = last
  if (isClean || isSharp || isSticks || reading.all.diagonal < 46 * unit) {
    last.endedAt = Math.max(last.endedAt, now - patience * 0.6)
  }
}

const drawFigures = (): void => {
  const isDrawing = [...fingers].some(({since}) => now - since < 2)
  if (isDrawing) {
    holdLastFigure()
  }
  for (const figure of [...sheet.figures]) {
    if (figure.reading && now - figure.endedAt >= figure.patience) {
      wakeUp(figure)
    }
  }
  for (const figure of sheet.figures) {
    const {endedAt, isTold, reading, strokes} = figure
    if (reading?.main && strokes.length > 1 && !isDrawing && !isTold && now - endedAt > 1.7) {
      figure.isTold = true
      tellWhatIsDrawn(figure, reading)
    }
    drawFigure(figure)
  }
}

const hushHiddenMonster = (): void => {
  const outline = askerOf(sheet.figures)?.outline
  if (outline && (outline.right > width || outline.bottom > height)) {
    giveUpWishes(sheet.figures)
  }
}

const drawTile = (): void => {
  const jump = Math.abs(Math.sin(now * 3)) * 3 * motion
  context.save()
  context.translate(0, -jump)
  for (const x of [40, 60]) {
    segment('#ff9f1c', 5, x, 72, x, 86 + jump)
  }
  const scribble = new Path2D('M50 20C22 18 16 48 30 66s54 14 54-18S50 24 38 42s8 34 26 24')
  context.fillStyle = '#ff8fb3'
  context.fill(scribble)
  stroke(scribble, '#d6336c', 5)
  eye(40, 44, 8)
  eye(61, 44, 8, 0.05)
  smile(50, 55, 6)
  context.restore()
}

export const newScribble = (): Activity => {
  let wasOpened = false
  fingers.clear()
  return {
    name: 'scribble',
    background,
    drawTile,
    open() {
      wasOpened = true
      showHint(translate('hintScribble'), '#fff')
    },
    close: () => undefined,
    resize() {
      if (!wasOpened) {
        showExamples()
      }
      hushHiddenMonster()
    },
    draw() {
      drawBoard()
      drawFigures()
      askForWish(sheet.figures)
      for (const {isLine, points} of fingers) {
        if (isLine) {
          stroke(curve(points), '#fff', 8 * unit)
        } else {
          oval('#fff', ...points.at(-1)!, 5 * unit)
        }
      }
    },
    clear() {
      sheet.figures = []
    },
    press(finger) {
      fingers.add(finger)
      return {
        lift() {
          fingers.delete(finger)
          if (finger.isLine) {
            take(finger.points)
          } else if (!finger.isPalm) {
            tap(finger.points.at(-1)!)
          }
        }
      }
    }
  }
}
