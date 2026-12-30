import {boundsOf, clamp, distance, hull, resample, roundOff, soften, type Point} from '../geometry.ts'
import {at, curve, fullTurn, segment} from '../pen.ts'
import {motion, now, unit} from '../stage.ts'
import type {Stroke} from './reading.ts'

export interface Outline {
  readonly points: Point[]
  readonly path: Path2D
  readonly rim: Point[]
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
  readonly wide: number
  readonly high: number
  readonly diagonal: number
  readonly centreX: number
  readonly centreY: number
  readonly aspect: number
  readonly spin: number
  readonly length: number
  readonly scale: number
  readonly lineScale: number
  readonly isBlob: boolean
  readonly isDense: boolean
  readonly isWavy: boolean
  readonly isCup: boolean
  readonly isArch: boolean
  readonly edge: (angle: number) => Point
}

export type Appear = (step: number) => number

const bendsOf = (points: readonly Point[]): {spin: number; isWavy: boolean} => {
  let turning = 0
  let bending = 0
  for (let i = 2; i < points.length; i++) {
    const turn =
      Math.atan2(points[i][1] - points[i - 1][1], points[i][0] - points[i - 1][0]) -
      Math.atan2(points[i - 1][1] - points[i - 2][1], points[i - 1][0] - points[i - 2][0])
    const bend = Math.atan2(Math.sin(turn), Math.cos(turn))
    turning += bend
    bending += Math.abs(bend)
  }
  return {spin: Math.abs(turning) / fullTurn, isWavy: bending > 7}
}

const centroidOf = (rim: readonly Point[]): {area: number; x: number; y: number} => {
  let area = 0
  let x = 0
  let y = 0
  rim.forEach((from, i) => {
    const to = rim[(i + 1) % rim.length]
    const cross = from[0] * to[1] - to[0] * from[1]
    area += cross
    x += (from[0] + to[0]) * cross
    y += (from[1] + to[1]) * cross
  })
  return {area, x: x / (3 * area), y: y / (3 * area)}
}

const farthestCrossing = (rim: readonly Point[], [x, y]: Point, [dx, dy]: Point): number => {
  let farthest = 0
  rim.forEach((from, i) => {
    const to = rim[(i + 1) % rim.length]
    const ex = to[0] - from[0]
    const ey = to[1] - from[1]
    const cross = dx * ey - dy * ex
    if (Math.abs(cross) < 1e-6) {
      return
    }
    const along = ((from[0] - x) * ey - (from[1] - y) * ex) / cross
    const share = ((from[0] - x) * dy - (from[1] - y) * dx) / cross
    if (share >= 0 && share <= 1 && along > farthest) {
      farthest = along
    }
  })
  return farthest
}

export const study = (strokes: readonly Stroke[]): Outline => {
  const all = strokes.flatMap(stroke => stroke.points)
  const longest = strokes.map(stroke => stroke.points).reduce((one, other) => (other.length > one.length ? other : one))
  const points = soften(resample(longest, 5), 3)
  const {left, right, top, bottom} = boundsOf(all)
  const wide = Math.max(right - left, 1)
  const high = Math.max(bottom - top, 1)
  const diagonal = Math.hypot(wide, high)
  const length = points.slice(1).reduce((sum, point, i) => sum + distance(point, points[i]), 0)
  const first = points[0]
  const last = points.at(-1)!
  const middle = points[points.length >> 1]
  const gap = distance(first, last)
  const {spin, isWavy} = bendsOf(points)
  const isDense = length / diagonal > 3.1 || (strokes.length > 1 && gap > diagonal * 0.35)
  const isBlob = isDense || gap < diagonal * 0.34 || spin > 1.15
  const rim = isDense ? roundOff(hull(all)) : points
  const centroid = centroidOf(rim)
  const isFull = isBlob && Math.abs(centroid.area) > wide * high * 0.3
  const centreX = clamp(isFull ? centroid.x : (left + right) / 2, left + wide * 0.25, right - wide * 0.25)
  const centreY = clamp(isFull ? centroid.y : (top + bottom) / 2, top + high * 0.25, bottom - high * 0.25)
  const endsY = (first[1] + last[1]) / 2
  const isOpenAndWide = !isBlob && wide > high * 0.7
  return {
    points,
    path: curve(points),
    rim,
    left,
    right,
    top,
    bottom,
    wide,
    high,
    diagonal,
    centreX,
    centreY,
    aspect: wide / high,
    spin,
    length,
    scale: clamp(Math.sqrt(wide * high) / 100, 0.42, 2.6),
    lineScale: clamp(length / 420, 0.5, 1.35) * Math.max(unit, 0.75),
    isBlob,
    isDense,
    isWavy,
    isCup: isOpenAndWide && middle[1] - endsY > high * 0.55,
    isArch: isOpenAndWide && endsY - middle[1] > high * 0.55,
    edge: angle => {
      const dx = Math.cos(angle)
      const dy = Math.sin(angle)
      const away = farthestCrossing(rim, [centreX, centreY], [dx, dy]) || 1 / Math.hypot((dx / wide) * 2, (dy / high) * 2)
      return [centreX + dx * away, centreY + dy * away]
    }
  }
}

export const legs = (outline: Outline, appear: Appear, count: number, colour: string, length = 20, spread = 0.9): void => {
  for (let i = 0; i < count; i++) {
    const share = count > 1 ? i / (count - 1) : 0.5
    const hip = outline.edge(Math.PI / 2 + (0.5 - share) * spread * 2)
    at(hip[0], hip[1] - 3, Math.sin(now * 4 + i * 2) * 0.13 * motion, outline.scale * appear(i % 3), () => {
      segment(colour, 7, 0, 0, 0, length)
      segment(colour, 7, 0, length, 8, length)
    })
  }
}

export interface PlaceOnLine {
  readonly x: number
  readonly y: number
  readonly angle: number
  readonly facing: 1 | -1
}

export const pointAlong = ({length, points}: Outline, position: number, canFlip = false): PlaceOnLine => {
  const last = points.length - 1
  const index = clamp((position / length) * last, 0, last)
  const whole = index | 0
  const share = index % 1
  const from = points[whole]
  const to = points[Math.min(whole + 1, last)]
  const behind = points[clamp(whole - 4, 0, last)]
  const ahead = points[clamp(whole + 4, 0, last)]
  const angle = Math.atan2(ahead[1] - behind[1], ahead[0] - behind[0])
  const facing = Math.cos(angle) >= 0 ? 1 : -1
  return {
    x: from[0] + (to[0] - from[0]) * share,
    y: from[1] + (to[1] - from[1]) * share,
    angle: canFlip || facing > 0 ? angle : angle + Math.PI,
    facing
  }
}
