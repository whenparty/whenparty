import {unit} from './stage.ts'

export type Point = [number, number]

export interface Bounds {
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
  readonly wide: number
  readonly high: number
  readonly x: number
  readonly y: number
  readonly diagonal: number
}

export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

export const distance = (from: Point, to: Point): number => Math.hypot(from[0] - to[0], from[1] - to[1])

export const resample = (points: Point[], step = 7): Point[] => {
  const spaced = [points[0]]
  let travelled = 0
  for (let i = 1; i < points.length; i++) {
    let from = points[i - 1]
    let length = distance(from, points[i])
    while (travelled + length >= step) {
      const share = (step - travelled) / length
      from = [from[0] + (points[i][0] - from[0]) * share, from[1] + (points[i][1] - from[1]) * share]
      spaced.push(from)
      length = distance(from, points[i])
      travelled = 0
    }
    travelled += length
  }
  return spaced
}

export const soften = (points: Point[], rounds = 5): Point[] => {
  for (; rounds--;) {
    points = points.map((point, i) =>
      i && i < points.length - 1
        ? [(points[i - 1][0] + point[0] * 2 + points[i + 1][0]) / 4, (points[i - 1][1] + point[1] * 2 + points[i + 1][1]) / 4]
        : point
    )
  }
  return points
}

export const hull = (points: Point[]): Point[] => {
  points = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (side: Point[]) => {
    const kept: Point[] = []
    for (const a of side) {
      while (
        kept.length > 1 &&
        (kept.at(-1)![0] - kept.at(-2)![0]) * (a[1] - kept.at(-2)![1]) - (kept.at(-1)![1] - kept.at(-2)![1]) * (a[0] - kept.at(-2)![0]) <= 0
      ) {
        kept.pop()
      }
      kept.push(a)
    }
    kept.pop()
    return kept
  }
  return [...half(points), ...half(points.reverse())]
}

export const roundOff = (
  points: Point[],
  centreX = points.reduce((sum, point) => sum + point[0], 0) / points.length,
  centreY = points.reduce((sum, point) => sum + point[1], 0) / points.length
): Point[] => {
  points = points.map(point => [centreX + (point[0] - centreX) * 1.07, centreY + (point[1] - centreY) * 1.07])
  for (let rounds = 3; rounds--;) {
    points = points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length]
      return [
        [a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25],
        [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]
      ]
    })
  }
  return points
}

export const boundsOf = (points: Point[]): Bounds => {
  const xs = points.map(point => point[0])
  const ys = points.map(point => point[1])
  const left = Math.min(...xs)
  const right = Math.max(...xs)
  const top = Math.min(...ys)
  const bottom = Math.max(...ys)
  return {
    left,
    right,
    top,
    bottom,
    wide: right - left + 1,
    high: bottom - top + 1,
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    diagonal: Math.hypot(right - left + 1, bottom - top + 1)
  }
}

export const isInside = (corners: Point[], x: number, y: number) => {
  let isIn = false
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const a = corners[i]
    const b = corners[j]
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
      isIn = !isIn
    }
  }
  return isIn
}

export const lengthOf = (points: Point[]) => {
  let length = 0
  for (let i = 1; i < points.length; i++) {
    length += distance(points[i], points[i - 1])
  }
  return length
}

export const evenly = (points: Point[], count: number): Point[] => {
  const total = lengthOf(points) || 1
  const spaced = [points[0]]
  let i = 1
  let travelled = 0
  for (let step = 1; step < count; step++) {
    const wanted = (total * step) / (count - 1)
    while (i < points.length - 1 && travelled + distance(points[i], points[i - 1]) < wanted) {
      travelled += distance(points[i], points[i - 1])
      i++
    }
    const gap = distance(points[i] || points[0], points[i - 1]) || 1
    const share = clamp((wanted - travelled) / gap, 0, 1)
    const to = points[i] || points[0]
    spaced.push([points[i - 1][0] + (to[0] - points[i - 1][0]) * share, points[i - 1][1] + (to[1] - points[i - 1][1]) * share])
  }
  return spaced
}

export const softenRing = (points: Point[], rounds: number): Point[] => {
  const count = points.length
  for (; rounds--;) {
    points = points.map((point, i) => {
      const before = points[(i + count - 1) % count]
      const after = points[(i + 1) % count]
      return [(before[0] + point[0] * 2 + after[0]) / 4, (before[1] + point[1] * 2 + after[1]) / 4]
    })
  }
  return points
}

export const isStraight = (points: Point[]) => distance(points[0], points.at(-1)!) > Math.max(34 * unit, lengthOf(points) * 0.93)

export interface Welded<Piece> {
  readonly joined: Point[]
  readonly used: Piece[]
}

export const weld = <Piece extends {readonly points: Point[]}>(pieces: Piece[], limit: number): Welded<Piece> | null => {
  let best: Welded<Piece> | null = null
  for (const first of pieces) {
    let joined = [...first.points]
    const used = [first]
    let isGrowing = true
    while (isGrowing) {
      isGrowing = false
      for (const piece of pieces) {
        if (used.includes(piece)) {
          continue
        }
        const first = piece.points[0]
        const last = piece.points.at(-1)!
        const start = joined[0]
        const end = joined.at(-1)!
        const gaps = [distance(end, first), distance(end, last), distance(start, last), distance(start, first)]
        const nearest = Math.min(...gaps)
        if (nearest > limit) {
          continue
        }
        const side = gaps.indexOf(nearest)
        const reversed = [...piece.points].reverse()
        joined =
          side === 0
            ? [...joined, ...piece.points]
            : side === 1
              ? [...joined, ...reversed]
              : side === 2
                ? [...piece.points, ...joined]
                : [...reversed, ...joined]
        used.push(piece)
        isGrowing = true
        break
      }
    }
    if (!best || used.length > best.used.length) {
      best = {
        joined,
        used
      }
    }
  }
  return best
}

export const gapTo = (points: readonly Point[], point: Point) => {
  let nearest = 1e9
  for (const other of points) {
    const gap = distance(other, point)
    if (gap < nearest) {
      nearest = gap
    }
  }
  return nearest
}
