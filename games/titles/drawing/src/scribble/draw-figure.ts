// Stryker disable all: it draws, which a person checks
import {clamp} from '../geometry.ts'
import {translate} from '../language.ts'
import {at, box, fullTurn, oval, polygon, pop, segment, stroke} from '../pen.ts'
import {context, motion, now, unit, width} from '../stage.ts'
import type {Figure} from './figure.ts'
import type {Idea} from './ideas.ts'
import {spell} from './monster-names.ts'
import type {Appear, Outline} from './outline.ts'
import {drawReading} from './read-figure.ts'

const dress = (figure: Figure, body: Path2D, outline: Outline, colour: string): void => {
  const pattern = (figure.traits[10] * 7) | 0
  if (pattern < 1 || pattern > 4) {
    return
  }
  context.save()
  context.clip(body)
  const scale = outline.scale
  const step = 18 * scale
  context.globalAlpha = 0.38
  if (pattern === 1) {
    for (let x = outline.left, i = 0; x < outline.right + step; x += step * 1.5, i++) {
      for (let y = outline.top + (i % 2) * step * 0.8; y < outline.bottom + step; y += step * 1.6) {
        oval(colour, x, y, step * 0.3)
      }
    }
  } else if (pattern === 2) {
    for (let x = outline.left - outline.high; x < outline.right; x += step * 1.7) {
      segment(colour, step * 0.55, x, outline.bottom, x + outline.high, outline.top)
    }
  } else if (pattern === 3) {
    for (let y = outline.top + step; y < outline.bottom; y += step * 1.7) {
      segment(colour, step * 0.55, outline.left, y, outline.right, y)
    }
  } else {
    for (const [x, y, r] of [
      [0.2, 0.25, 0.17],
      [0.78, 0.3, 0.14],
      [0.65, 0.78, 0.2],
      [0.25, 0.8, 0.13]
    ]) {
      oval(colour, outline.left + outline.wide * x, outline.top + outline.high * y, outline.wide * r, outline.high * r)
    }
  }
  context.restore()
}

const onHead = ['octopus', 'cloud', 'monster', 'elephant', 'fish', 'turtle']
const onTip = ['snake', 'dragon']

const hat = (figure: Figure, outline: Outline, appear: Appear, {name}: Idea): void => {
  const isOnHead = onHead.includes(name)
  const chance = figure.traits[11]
  if (!(isOnHead || onTip.includes(name)) || chance < 0.4 || figure.monster) {
    return
  }
  let x
  let y
  let size
  if (isOnHead) {
    if (name === 'monster' && figure.traits[4] * 5 >= 2 && figure.traits[4] * 5 < 3) {
      return
    }
    ;[x, y] = outline.edge(-Math.PI / 2)
    size = outline.scale * 1.05
  } else {
    ;[x, y] = outline.points.at(-1)!
    y -= 15 * outline.lineScale
    size = outline.lineScale * 0.9
  }
  at(x, y + 4 * size, Math.sin(now * 2) * 0.05 * motion + 0.06, size * appear(3), () => {
    const kind = (((chance - 0.4) / 0.6) * 5) | 0
    if (kind === 0) {
      box('#2b2438', -26, -5, 52, 8, 4)
      box('#2b2438', -16, -36, 32, 34, 3)
      box('#e03131', -16, -13, 32, 8, 0)
    } else if (kind === 1) {
      polygon('#ffd23f', -20, 2, -24, -26, -10, -13, 0, -32, 10, -13, 24, -26, 20, 2)
      for (const p of [-24, 0, 24]) {
        oval('#ff4d6d', p, p ? -27 : -33, 4)
      }
    } else if (kind === 2) {
      context.beginPath()
      context.arc(0, 2, 22, Math.PI, fullTurn)
      context.closePath()
      context.fillStyle = '#4dabf7'
      context.fill()
      box('#1c6fc4', 0, -3, 36, 7, 3)
      const p = Math.sin(now * 12) * 20
      segment('#ffd23f', 5, -p, -28, p, -28)
      segment('#ffd23f', 3, 0, -20, 0, -28)
    } else if (kind === 3) {
      polygon('#ff6b81', -17, 2, 17, 2, 3, -44)
      for (const [u, v] of [
        [-7, -6],
        [6, -10],
        [1, -24]
      ]) {
        oval('#ffe066', u, v, 3.4)
      }
      oval('#fff', 3, -46, 7)
    } else {
      for (const p of [-1, 1]) {
        polygon('#ff4d6d', 0, -6, p * 24, -20, p * 24, 6)
      }
      oval('#c9184a', 0, -7, 7)
    }
  })
}

const labelOf = ({idea, monster, name}: Figure): string => {
  if (monster?.wish) {
    return translate(`wish.${monster.wish.part}.ask`)
  }
  return idea!.name === 'monster' ? spell(name) : translate(idea!.name)
}

const drawLabel = (figure: Figure, outline: Outline, since: number): void => {
  const isAsking = !!figure.monster?.wish
  if (since >= 2.6 && !isAsking) {
    return
  }
  const y = outline.top - 52 * outline.scale
  context.globalAlpha = isAsking ? Math.min(1, since * 3) : clamp(Math.min(since * 3, (2.6 - since) * 2), 0, 1)
  context.fillStyle = '#fff'
  context.font = `700 ${Math.round(24 * Math.max(unit, 0.75))}px "Balsamiq Sans",sans-serif`
  context.textAlign = 'center'
  context.fillText(labelOf(figure), outline.centreX, y < 104 ? outline.bottom + 70 * outline.scale : y)
  context.globalAlpha = 1
}

const moveCreature = (figure: Figure, outline: Outline, since: number): void => {
  const bounce = Math.max(0, 1 - since * 2.2)
  const joy = Math.max(0, 1 - (now - figure.joyAt) * 0.8)
  const sinceRun = now - (figure.monster?.runAt ?? -9)
  const isAsking = !!figure.monster?.wish
  context.translate(
    outline.centreX,
    outline.centreY +
      Math.sin(now * 1.6 + outline.centreX) * 3 * motion -
      Math.sin(bounce * Math.PI) * 16 * unit -
      Math.abs(Math.sin(joy * Math.PI * 3)) * 42 * unit * joy
  )
  if (sinceRun < 3.2) {
    context.translate(Math.sin((sinceRun / 3.2) * fullTurn) * Math.min(190 * unit, width * 0.18), -Math.abs(Math.sin(now * 11)) * 13 * unit)
  }
  context.rotate(Math.sin(now * (isAsking ? 3 : 1.3) + outline.centreY) * (isAsking ? 0.06 : 0.025) * motion)
  context.scale(1 + bounce * 0.05, 1 + bounce * 0.05)
  context.translate(-outline.centreX, -outline.centreY)
}

export const drawFigure = (figure: Figure): void => {
  const {body, idea, outline, paths, reading} = figure
  if (reading) {
    drawReading(figure, reading)
    return
  }
  if (!outline || !idea) {
    return
  }
  const colours = figure.colours!
  const since = now - figure.since
  const appear = (step: number) => pop((since - step * 0.14) * 3)
  context.save()
  moveCreature(figure, outline, since)
  idea.drawBehind(outline, appear, colours, figure)
  if (body && !idea.isLine) {
    context.fillStyle = colours[0]
    context.fill(body)
    stroke(body, colours[0], 6 * unit)
    dress(figure, body, outline, colours[1])
  }
  for (const path of paths) {
    stroke(path, outline.isDense ? '#ffffff8c' : '#fff', (idea.isLine ? 3 : outline.isDense ? 6 : 8) * unit)
  }
  idea.drawInFront(outline, appear, colours, figure)
  hat(figure, outline, appear, idea)
  drawLabel(figure, outline, since)
  context.restore()
}
