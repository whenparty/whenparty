// Stryker disable all: it draws, which a person checks
import {clamp, type Point} from '../geometry.ts'
import {at, curve, eye, fullTurn, ink, oval, pop, segment, stroke, type Colours} from '../pen.ts'
import {wheel} from '../road/vehicles.ts'
import {context, motion, now, unit} from '../stage.ts'
import type {Figure} from './figure.ts'
import type {Part, Reading, Role} from './reading.ts'

const shapeOf = (part: Part): Path2D => {
  const share = clamp((now - part.since) / 0.45, 0, 1)
  const eased = share * share * (3 - 2 * share)
  if (part.settled) {
    return part.settled
  }
  const path = curve(
    part.raw.map((point, i): Point => [point[0] + (part.tidy[i][0] - point[0]) * eased, point[1] + (part.tidy[i][1] - point[1]) * eased]),
    part.isRing
  )
  if (share === 1) {
    part.settled = path
  }
  return path
}

export const drawReading = (figure: Figure, reading: Reading): void => {
  const body = reading.body
  const colours: Colours = reading.isSun ? ['#ffd23f', '#ff922b'] : figure.colours!
  const thickness = clamp(body.diagonal * 0.032, 3.5 * unit, 9 * unit)
  const partsOf = (role: Role) => reading.parts.filter(part => part.role === role)
  const jolt = Math.max(0, 1 - (now - figure.since) * 2.4)
  const grown = (since: number) => pop((now - since) * 3)
  context.save()
  context.translate(body.x, body.bottom + Math.sin(now * 1.6 + body.x) * 3 * motion * unit)
  context.rotate(Math.sin(now * 1.3 + body.y) * 0.02 * motion)
  context.scale(1 + Math.sin(jolt * Math.PI) * 0.05, 1 - Math.sin(jolt * Math.PI) * 0.05)
  context.translate(-body.x, -body.bottom)
  const jig = (part: Part, swing: number, draw: () => void) => {
    const [x, y] = part.joint ? part.joint[0] : [part.bounds.x, part.bounds.y]
    context.save()
    context.translate(x, y)
    context.rotate(Math.sin(now * 3 + part.bounds.x * 0.05 + part.bounds.y * 0.03) * swing * motion)
    context.translate(-x, -y)
    draw()
    context.restore()
  }
  for (const part of partsOf('ray')) {
    jig(part, 0.07, () => stroke(shapeOf(part), colours[1], thickness * 2.1))
  }
  for (const part of partsOf('beam')) {
    stroke(shapeOf(part), '#7a4a1e', thickness * 2.1)
    stroke(shapeOf(part), '#d9974f', thickness * 1.2)
  }
  for (const part of partsOf('pipe')) {
    for (let i = 0; i < 4; i++) {
      const share = (now * 0.35 + i / 4) % 1
      context.globalAlpha = (1 - share) * 0.85
      oval(
        '#fff',
        part.bounds.x + Math.sin(share * 5 + i) * part.bounds.wide * 0.3,
        part.bounds.top - share * 70 * unit,
        (8 + share * 15) * unit
      )
      context.globalAlpha = 1
    }
    const path = shapeOf(part)
    context.fillStyle = '#c4573a'
    context.fill(path)
    stroke(path, '#8c3520', thickness)
  }
  for (const [role, fill, edge] of [
    ['sunny', '#ffd23f', '#ff922b'],
    ['bush', '#5ccf74', '#2f9e4f'],
    ['other', '#ffe3b3', '#a9672a']
  ] as const) {
    for (const part of partsOf(role)) {
      const path = shapeOf(part)
      context.fillStyle = fill
      context.fill(path)
      stroke(path, edge, thickness)
    }
  }
  for (const part of partsOf('area')) {
    const path = shapeOf(part)
    context.fillStyle = colours[1]
    context.fill(path)
    stroke(path, colours[1], thickness * 1.2)
  }
  for (const part of partsOf('limb')) {
    jig(part, 0.05, () => {
      const path = shapeOf(part)
      if (part.joint) {
        segment(colours[1], thickness * 1.9, ...part.joint[0], ...part.joint[1])
      }
      stroke(path, colours[1], thickness * 1.9)
      for (const {
        at: [x, y],
        isFoot
      } of part.tips) {
        if (isFoot) {
          oval('#fff', x + thickness * 0.9, y, thickness * 2.3, thickness * 1.35)
        } else {
          oval(reading.main ? colours[0] : '#fff', x, y, thickness * 1.7)
        }
      }
    })
  }
  for (const part of partsOf('hair')) {
    jig(part, 0.08, () => {
      if (part.joint) {
        segment(colours[1], thickness * 1.5, ...part.joint[0], ...part.joint[1])
      }
      stroke(shapeOf(part), colours[1], thickness * 1.5)
    })
  }
  for (const part of partsOf('ear')) {
    jig(part, 0.05, () => {
      const path = shapeOf(part)
      context.fillStyle = colours[0]
      context.fill(path)
      stroke(path, colours[1], thickness)
      const x = part.bounds.x + (body.x - part.bounds.x) * 0.12
      const y = part.bounds.y + (body.y - part.bounds.y) * 0.1
      context.save()
      context.translate(x, y)
      context.scale(0.5, 0.5)
      context.translate(-part.bounds.x, -part.bounds.y)
      context.fillStyle = '#ffd0dc'
      context.fill(path)
      context.restore()
    })
  }
  if (reading.main) {
    const path = shapeOf(reading.main)
    context.fillStyle = colours[0]
    context.fill(path)
    context.save()
    context.clip(path)
    context.globalAlpha = 0.2
    context.fillStyle = colours[1]
    context.beginPath()
    context.rect(body.left - body.wide, body.top - body.high, body.wide * 3, body.high * 3)
    context.ellipse(body.x - body.wide * 0.09, body.y - body.high * 0.11, body.wide * 0.53, body.high * 0.53, 0, 0, fullTurn)
    context.fill('evenodd')
    context.globalAlpha = 0.5
    oval('#fff', body.x - body.wide * 0.27, body.top + body.high * 0.17, body.wide * 0.1, body.high * 0.045, -0.5)
    context.globalAlpha = 1
    context.restore()
    stroke(path, colours[1], thickness)
  }
  for (const part of partsOf('roof')) {
    const path = shapeOf(part)
    context.fillStyle = colours[1]
    context.fill(path)
    stroke(path, colours[1], thickness * 1.5)
  }
  for (const part of partsOf('door')) {
    const path = shapeOf(part)
    context.fillStyle = '#a9672a'
    context.fill(path)
    stroke(path, '#7a4413', thickness)
    oval('#ffd23f', part.bounds.right - part.bounds.wide * 0.24, part.bounds.y + part.bounds.high * 0.05, thickness * 0.7)
  }
  for (const part of partsOf('window')) {
    const path = shapeOf(part)
    context.fillStyle = '#fff3a3'
    context.fill(path)
    stroke(path, colours[1], thickness)
  }
  for (const part of partsOf('spot')) {
    const path = shapeOf(part)
    context.fillStyle = colours[1]
    context.fill(path)
    stroke(path, colours[1], thickness * 0.6)
  }
  for (const part of partsOf('line')) {
    stroke(shapeOf(part), reading.main ? colours[1] : '#fff', thickness * (reading.main ? 1 : 1.5))
  }
  if (reading.eyes.length > 1 && reading.hasMouth) {
    const y = reading.eyes[0].y + reading.eyes[0].radius * 1.9
    const xs = reading.eyes.map(({x}) => x)
    const radius = reading.eyes[0].radius
    context.globalAlpha = 0.55
    oval('#ff8fa3', Math.min(...xs) - radius * 0.7, y, radius * 0.75, radius * 0.5)
    oval('#ff8fa3', Math.max(...xs) + radius * 0.7, y, radius * 0.75, radius * 0.5)
    context.globalAlpha = 1
  }
  for (const part of partsOf('nose')) {
    const path = shapeOf(part)
    if (part.isRing) {
      context.fillStyle = ink
      context.fill(path)
      stroke(path, ink, thickness * 0.6)
      oval('#ffffffcc', part.bounds.x - part.bounds.wide * 0.15, part.bounds.y - part.bounds.high * 0.2, part.bounds.wide * 0.12 + 1)
    } else {
      stroke(path, ink, thickness * 0.9)
    }
  }
  for (const part of partsOf('mouth')) {
    const path = shapeOf(part)
    if (part.isRing) {
      context.fillStyle = '#8c1c3a'
      context.fill(path)
      context.save()
      context.clip(path)
      oval('#ff7b93', part.bounds.x, part.bounds.bottom, part.bounds.wide * 0.33, part.bounds.high * 0.4)
      context.restore()
      stroke(path, ink, thickness * 0.7)
    } else {
      stroke(path, reading.main ? ink : '#fff', thickness * 1.15)
    }
  }
  for (const part of partsOf('brow')) {
    stroke(shapeOf(part), reading.main ? ink : '#fff', thickness)
  }
  for (const part of partsOf('whisker')) {
    jig(part, 0.04, () => stroke(shapeOf(part), '#fff', thickness * 0.6))
  }
  for (const part of partsOf('wheel')) {
    at(part.bounds.x, part.bounds.y, 0, grown(part.since), () => wheel(0, 0, (part.bounds.wide + part.bounds.high) / 4, now * 4 * motion))
  }
  for (const {x, y, radius, since} of reading.eyes) {
    const size = grown(since)
    if (size > 0) {
      eye(x, y, radius * size, x * 0.001)
    }
  }
  context.restore()
}
