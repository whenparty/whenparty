// Stryker disable all: it draws, which a person checks
import type {Point} from '../geometry.ts'
import {eye, fullTurn, ink, oval, polygon, pop, segment, stroke, type Colours} from '../pen.ts'
import {context, motion, now, unit} from '../stage.ts'
import type {Monster} from './figure.ts'
import type {Outline} from './outline.ts'

export const drawOwnPartsBehind = (monster: Monster, outline: Outline, colours: Colours): void => {
  const scale = outline.scale
  const isRunning = now - monster.runAt < 3.2
  for (const part of ['legs', 'hair'] as const) {
    monster[part].forEach((line, i) => {
      const root = line.points[0]
      const grown = pop((now - line.since) * 3)
      const tip = line.points.at(-1)!
      const swing = part === 'legs' ? (isRunning ? 0.55 : 0.07) : 0.09
      context.save()
      context.translate(...root)
      context.rotate(Math.sin(now * (isRunning ? 17 : part === 'legs' ? 3 : 2.4) + i * Math.PI) * swing * motion)
      context.scale(grown, grown)
      context.translate(-root[0], -root[1])
      const inner: Point = [root[0] + (outline.centreX - root[0]) * 0.4, root[1] + (outline.centreY - root[1]) * 0.4]
      segment(colours[1], (part === 'legs' ? 9 : 6) * scale, ...root, ...inner)
      stroke(line.path, colours[1], (part === 'legs' ? 9 : 6) * scale)
      if (part === 'legs') {
        oval(colours[1], tip[0] + 5 * scale, tip[1], 11 * scale, 6 * scale)
      }
      context.restore()
    })
  }
  for (const balloon of monster.balloon) {
    const grown = pop((now - balloon.since) * 2.4)
    const x = balloon.x + Math.sin(now * 1.6) * 6 * unit
    const y = balloon.y - (1 - Math.exp(-(now - balloon.since))) * 16 * unit + Math.sin(now * 2) * 4 * unit
    const hand = outline.edge(balloon.x > outline.centreX ? -0.15 : Math.PI + 0.15)
    context.beginPath()
    context.moveTo(...hand)
    context.quadraticCurveTo(x + 14 * unit, (hand[1] + y) / 2 + 20 * unit, x, y + balloon.radius)
    context.strokeStyle = '#fff'
    context.lineWidth = 3 * unit
    context.stroke()
    oval('#ff4d6d', x, y, balloon.radius * grown, balloon.radius * 1.12 * grown)
    oval('#ffffff99', x - balloon.radius * 0.35, y - balloon.radius * 0.4, balloon.radius * 0.2 * grown, balloon.radius * 0.3 * grown, 0.5)
    polygon('#ff4d6d', x - 5 * unit, y + balloon.radius * 1.2, x + 5 * unit, y + balloon.radius * 1.2, x, y + balloon.radius * 1.05)
  }
}

export const drawOwnPartsInFront = (monster: Monster, outline: Outline): void => {
  const scale = outline.scale
  for (const {
    at: [x, y],
    since
  } of monster.eyes) {
    eye(x, y, 13 * scale * pop((now - since) * 3), x * 0.001)
  }
  for (const line of monster.smile) {
    context.globalAlpha = Math.min(1, (now - line.since) * 4)
    stroke(line.path, ink, 6 * scale)
    context.globalAlpha = 1
  }
  const part = monster.wish?.part
  if (!part) {
    return
  }
  const count = monster[part].length
  const breath = 1 + Math.sin(now * 4) * 0.08 * motion
  context.save()
  context.setLineDash([8 * scale, 8 * scale])
  context.lineDashOffset = -now * 16 * motion
  context.lineCap = 'round'
  context.strokeStyle = part === 'eyes' || part === 'smile' ? ink : '#fff'
  context.lineWidth = 4 * scale
  if (part === 'eyes') {
    for (let i = count; i < 2; i++) {
      const side = count === 1 ? (monster.eyes[0].at[0] > outline.centreX ? -1 : 1) : i ? 1 : -1
      context.beginPath()
      context.arc(outline.centreX + side * 18 * scale, outline.centreY - 12 * scale, 13 * scale * breath, 0, fullTurn)
      context.stroke()
    }
  }
  if (part === 'legs') {
    for (let i = count; i < 2; i++) {
      const root = outline.edge(Math.PI / 2 + (i ? -0.35 : 0.35))
      context.beginPath()
      context.moveTo(...root)
      context.lineTo(root[0] + (i ? 6 : -6) * scale, root[1] + 46 * scale * breath)
      context.stroke()
    }
  }
  if (part === 'hair') {
    for (let i = count; i < 3; i++) {
      const root = outline.edge(-Math.PI / 2 + (i - 1) * 0.4)
      context.beginPath()
      context.moveTo(...root)
      context.lineTo(root[0] + (i - 1) * 14 * scale, root[1] - 34 * scale * breath)
      context.stroke()
    }
  }
  if (part === 'smile') {
    context.beginPath()
    context.arc(outline.centreX, outline.centreY + 8 * scale, 20 * scale * breath, 0.15 * Math.PI, 0.85 * Math.PI)
    context.stroke()
  }
  if (part === 'balloon') {
    context.beginPath()
    context.arc(outline.right + 46 * scale, outline.top - 10 * scale, 26 * scale * breath, 0, fullTurn)
    context.stroke()
  }
  context.restore()
}
