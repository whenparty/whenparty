// Stryker disable all: it draws, which a person checks
import {random} from './chance.ts'
import type {Point} from './geometry.ts'
import {context, density, gaze, now, unit} from './stage.ts'

export const fullTurn = Math.PI * 2
export const ink = '#2a1b3d'

export const pop = (time: number) => (time <= 0 ? 0 : time >= 1 ? 1 : 1 + 2.7 * (time - 1) ** 3 + 1.7 * (time - 1) ** 2)

export const curve = (points: Point[], isClosed = false) => {
  const path = new Path2D()
  path.moveTo(...points[0])
  if (points.length < 3) {
    path.lineTo(...(points[1] || [points[0][0] + 0.1, points[0][1]]))
    return path
  }
  for (let i = 1; i < points.length - 1; i++) {
    path.quadraticCurveTo(...points[i], (points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2)
  }
  path.lineTo(...points[points.length - 1])
  if (isClosed) {
    path.closePath()
  }
  return path
}

export const stroke = (path: Path2D, colour: string, thickness: number, on = context) => {
  on.strokeStyle = colour
  on.lineWidth = thickness
  on.lineCap = on.lineJoin = 'round'
  on.stroke(path)
}

export const segment = (colour: string, thickness: number, ...ends: number[]) => {
  context.beginPath()
  context.moveTo(ends[0], ends[1])
  for (let i = 2; i < ends.length; i += 2) {
    context.lineTo(ends[i], ends[i + 1])
  }
  context.strokeStyle = colour
  context.lineWidth = thickness
  context.lineCap = context.lineJoin = 'round'
  context.stroke()
}

export const polygon = (colour: string, ...corners: number[]) => {
  context.beginPath()
  context.moveTo(corners[0], corners[1])
  for (let i = 2; i < corners.length; i += 2) {
    context.lineTo(corners[i], corners[i + 1])
  }
  context.closePath()
  context.fillStyle = colour
  context.fill()
  context.strokeStyle = colour
  context.lineWidth = 4
  context.lineJoin = 'round'
  context.stroke()
}

export const oval = (colour: string, x: number, y: number, radiusX: number, radiusY = radiusX, rotation = 0) => {
  context.beginPath()
  context.ellipse(x, y, Math.abs(radiusX), Math.abs(radiusY), rotation, 0, fullTurn)
  context.fillStyle = colour
  context.fill()
}

export const box = (colour: string, x: number, y: number, wide: number, high: number, corner = 6) => {
  context.beginPath()
  context.roundRect(x, y, wide, high, corner)
  context.fillStyle = colour
  context.fill()
}

export const at = (x: number, y: number, rotation: number, scale: number, draw: () => void) => {
  if (scale <= 0) {
    return
  }
  context.save()
  context.translate(x, y)
  context.rotate(rotation)
  context.scale(scale, scale)
  draw()
  context.restore()
}

export const eye = (x: number, y: number, radius: number, phase = 0) => {
  const openness = (now + phase) % 3.7 < 0.13 ? 0.12 : 1
  oval('#2a1b3d59', x, y, radius * 1.13, radius * openness * 1.13)
  oval('#fff', x, y, radius, radius * openness)
  if (openness === 1) {
    const matrix = context.getTransform()
    const screenX = (matrix.a * x + matrix.c * y + matrix.e) / density
    const screenY = (matrix.b * x + matrix.d * y + matrix.f) / density
    const angle = Math.atan2(gaze[1] - screenY, gaze[0] - screenX) - Math.atan2(matrix.b, matrix.a)
    const mirror = matrix.a * matrix.d - matrix.b * matrix.c < 0 ? -1 : 1
    oval(ink, x + Math.cos(angle) * radius * 0.38 * mirror, y + Math.sin(angle) * radius * 0.38, radius * 0.52)
  }
}

export const smile = (x: number, y: number, size: number, colour = ink) => {
  context.beginPath()
  context.arc(x, y, size, 0.2 * Math.PI, 0.8 * Math.PI)
  context.strokeStyle = colour
  context.lineWidth = size * 0.34
  context.lineCap = 'round'
  context.stroke()
}

export const face = (x: number, y: number, radius: number, gap = 1.25) => {
  eye(x - radius * gap, y, radius)
  eye(x + radius * gap, y, radius)
  smile(x, y + radius * 0.9, radius * 0.8)
}

export const flower = (x: number, y: number, size: number, colour: string) =>
  at(x, y, 0, size, () => {
    segment('#2f8f46', 4, 0, 0, 0, -22)
    oval('#4bb35f', 7, -9, 7, 3.5, -0.5)
    for (let i = 0; i < 5; i++) {
      oval(colour, Math.cos((i * fullTurn) / 5) * 7, -26 + Math.sin((i * fullTurn) / 5) * 7, 6)
    }
    oval('#ffd23f', 0, -26, 5)
  })

export const tuft = (x: number, y: number, size: number, colour: string) =>
  at(x, y, 0, size, () => {
    segment(colour, 4, -7, -13, 0, 0, 0, -18)
    segment(colour, 4, 0, 0, 8, -12)
  })

interface Puff {
  x: number
  y: number
  readonly vx: number
  readonly vy: number
  readonly colour: string
  readonly radius: number
  age: number
}

export const puffs: Puff[] = []

export const puff = (x: number, y: number, colour: string, count = 8) => {
  for (let i = 0; i < count; i++) {
    const angle = random(fullTurn)
    const speed = random(40, 150) * unit
    puffs.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      colour,
      age: 0,
      radius: random(4, 9) * unit
    })
  }
}

export type Colours = readonly [light: string, dark: string]

export const palette: readonly Colours[] = [
  ['#ff6b81', '#c92a4b'],
  ['#ffd23f', '#e8890c'],
  ['#5ce1a5', '#12845a'],
  ['#74c0fc', '#1c6fc4'],
  ['#ff9f43', '#d9480f'],
  ['#f8a5d8', '#b8327f'],
  ['#c3f05e', '#5c8f0a'],
  ['#ffe3b3', '#c77a2b']
]

export const drawPuffs = (seconds: number): void => {
  for (let i = puffs.length; i--;) {
    const cloud = puffs[i]
    cloud.age += seconds * 1.6
    if (cloud.age > 1) {
      puffs.splice(i, 1)
      continue
    }
    cloud.x += cloud.vx * seconds
    cloud.y += cloud.vy * seconds
    context.globalAlpha = 1 - cloud.age
    oval(cloud.colour, cloud.x, cloud.y, cloud.radius)
    context.globalAlpha = 1
  }
}
