import {boundsOf, distance, evenly, hull, lengthOf, roundOff, softenRing, weld, type Bounds, type Point} from '../geometry.ts'
import {unit} from '../stage.ts'

export interface Ring {
  readonly raw: Point[]
  readonly tidy: Point[]
  readonly corners: number
}

export interface Piece {
  readonly points: Point[]
  readonly bounds: Bounds
  readonly since: number
  ring: Ring | null
  shareInside: number
  readonly isWelded: boolean
}

const count = 96
const sharpBend = 0.8

const nearestEnds = (points: readonly Point[], diagonal: number): {gap: number; from: number; to: number} => {
  const last = points.length - 1
  let gap = 1e9
  let from = 0
  let to = last
  for (let i = 0; i < 26; i++) {
    for (let j = last; j > i + 44; j--) {
      const cost = distance(points[i], points[j]) + (i + last - j) * diagonal * 0.002
      if (cost < gap) {
        gap = cost
        from = i
        to = j
      }
    }
  }
  return {gap, from, to}
}

const bendsOf = (ring: readonly Point[]): number[] =>
  ring.map((point, i) => {
    const before = ring[(i + count - 5) % count]
    const after = ring[(i + 5) % count]
    const turn = Math.atan2(after[1] - point[1], after[0] - point[0]) - Math.atan2(point[1] - before[1], point[0] - before[0])
    return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))
  })

const cornersOf = (ring: readonly Point[]): number[] => {
  const bends = bendsOf(ring)
  const isCorner = (bend: number, i: number) =>
    bend > sharpBend &&
    bends.every((other, j) => {
      const apart = Math.min(Math.abs(i - j), count - Math.abs(i - j))
      return apart > 6 || other < bend || (other === bend && j >= i)
    })
  return bends.flatMap((bend, i) => (isCorner(bend, i) ? [i] : []))
}

const straightenSides = (ring: readonly Point[], corners: readonly number[]): Point[] => {
  const straightened = [...ring]
  corners.forEach((start, n) => {
    const end = corners[(n + 1) % corners.length] + (n === corners.length - 1 ? count : 0)
    const from = ring[start]
    const to = ring[end % count]
    const side = distance(from, to) || 1
    let deviation = 0
    for (let i = start + 1; i < end; i++) {
      const [x, y] = ring[i % count]
      deviation = Math.max(deviation, Math.abs((x - from[0]) * (to[1] - from[1]) - (y - from[1]) * (to[0] - from[0])) / side)
    }
    if (deviation >= side * 0.16) {
      return
    }
    for (let i = start + 1; i < end; i++) {
      const share = (i - start) / (end - start)
      const [x, y] = ring[i % count]
      straightened[i % count] = [
        x * 0.12 + (from[0] + (to[0] - from[0]) * share) * 0.88,
        y * 0.12 + (from[1] + (to[1] - from[1]) * share) * 0.88
      ]
    }
  })
  return softenRing(straightened, 1)
}

const pullToEllipse = (ring: Point[]): Point[] => {
  const bounds = boundsOf(ring)
  let deviation = 0
  const ellipse = ring.map(([x, y]): Point => {
    const fromX = x - bounds.x
    const fromY = y - bounds.y
    const radius = Math.hypot(fromX, fromY) || 1
    const rim = 1 / Math.hypot(fromX / radius / (bounds.wide / 2), fromY / radius / (bounds.high / 2))
    deviation += Math.abs(radius - rim) / rim / count
    return [bounds.x + (fromX / radius) * rim, bounds.y + (fromY / radius) * rim]
  })
  return deviation < 0.17 ? ring.map(([x, y], i): Point => [(x + ellipse[i][0]) / 2, (y + ellipse[i][1]) / 2]) : ring
}

export const closeRing = (points: Point[], isForced = false): Ring | null => {
  const {diagonal} = boundsOf(points)
  const length = lengthOf(points)
  if (points.length < 4 || length < diagonal * 1.55) {
    return null
  }
  const spaced = evenly(points, 80)
  const ends = nearestEnds(spaced, diagonal)
  if (!isForced && distance(points[0], points.at(-1)!) > diagonal * 0.34 && ends.gap > diagonal * 0.12) {
    return null
  }
  if (length > diagonal * 3.7) {
    const raw = evenly(roundOff(hull(points)), count)
    return {raw, tidy: raw, corners: 0}
  }
  const loop = isForced ? spaced : spaced.slice(ends.from, ends.to + 1)
  const raw = evenly([...loop, loop[0]], count + 1).slice(0, count)
  const smooth = softenRing(raw, 3)
  const corners = cornersOf(smooth)
  return corners.length > 2
    ? {raw, tidy: straightenSides(smooth, corners), corners: corners.length}
    : {raw, tidy: pullToEllipse(softenRing(raw, 9)), corners: 0}
}

export const newPiece = (points: Point[], since: number): Piece => ({
  points,
  bounds: boundsOf(points),
  since,
  ring: closeRing(points),
  shareInside: 0,
  isWelded: false
})

export const weldFrame = (pieces: Piece[], isForced: boolean): {readonly used: Piece[]; readonly main: Piece} | null => {
  const mean = pieces.reduce((sum, piece) => sum + piece.bounds.diagonal, 0) / pieces.length
  const welded = weld(pieces, Math.max(mean * 0.27, 30 * unit))
  if (!welded || welded.used.length < 2) {
    return null
  }
  const {joined, used} = welded
  const bounds = boundsOf(joined)
  const canForce = isForced && used.length > 2 && distance(joined[0], joined.at(-1)!) < bounds.diagonal * 0.85
  const ring = closeRing(joined) ?? (canForce ? closeRing(joined, true) : null)
  const since = Math.max(...used.map(piece => piece.since))
  return ring && {used, main: {points: joined, bounds, since, ring, shareInside: 0, isWelded: false}}
}
