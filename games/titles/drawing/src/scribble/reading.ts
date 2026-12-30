import {
  boundsOf,
  clamp,
  distance,
  evenly,
  gapTo,
  isInside,
  isStraight,
  lengthOf,
  soften,
  weld,
  type Bounds,
  type Point,
  type Welded
} from '../geometry.ts'
import {fullTurn} from '../pen.ts'
import {closeRing, newPiece, weldFrame, type Piece, type Ring} from './ring.ts'

export interface Stroke {
  readonly points: Point[]
  readonly drawnAt: number
}

export type Role =
  | 'area'
  | 'beam'
  | 'brow'
  | 'bush'
  | 'door'
  | 'ear'
  | 'hair'
  | 'limb'
  | 'line'
  | 'main'
  | 'mouth'
  | 'nose'
  | 'other'
  | 'pipe'
  | 'ray'
  | 'roof'
  | 'spot'
  | 'sunny'
  | 'wheel'
  | 'whisker'
  | 'window'

export interface Tip {
  readonly at: Point
  readonly isFoot: boolean
}

export interface Part {
  readonly role: Role
  readonly raw: Point[]
  readonly tidy: Point[]
  readonly isRing: boolean
  readonly since: number
  readonly bounds: Bounds
  readonly joint: readonly [Point, Point] | null
  readonly tips: readonly Tip[]
  settled: Path2D | null
}

export interface Eye {
  readonly x: number
  readonly y: number
  readonly radius: number
  readonly since: number
}

export interface Reading {
  readonly all: Bounds
  readonly body: Bounds
  readonly main: Part | null
  readonly hasCorners: boolean
  readonly parts: Part[]
  readonly eyes: Eye[]
  hasMouth: boolean
  hasRoof: boolean
  isCar: boolean
  isHouse: boolean
  isSun: boolean
}

interface Sketch {
  readonly pieces: readonly Piece[]
  readonly main: Piece | null
  readonly rim: Point[]
  readonly reading: Reading
  inside: Piece[]
  outside: Piece[]
}

const without = (pieces: readonly Piece[], gone: readonly Piece[]): Piece[] => pieces.filter(piece => !gone.includes(piece))

const latest = (pieces: readonly Piece[]): number => Math.max(...pieces.map(piece => piece.since))

const endsOf = (points: readonly Point[]): [Point, Point] => [points[0], points.at(-1)!]

const addPart = (
  {reading}: Sketch,
  piece: Piece,
  role: Role,
  shape: Partial<Pick<Part, 'raw' | 'tidy' | 'isRing' | 'joint' | 'tips'>> = {}
): void => {
  const line = piece.ring ? piece.ring.raw : evenly(piece.points, 40)
  reading.parts.push({
    role,
    raw: line,
    tidy: piece.ring ? piece.ring.tidy : soften(line, role === 'mouth' ? 14 : 34),
    isRing: !!piece.ring,
    since: piece.since,
    bounds: piece.bounds,
    joint: null,
    tips: [],
    settled: null,
    ...shape
  })
}

const addBow = (sketch: Sketch, piece: Piece, role: Role): void => {
  const raw = evenly(piece.points, 48)
  addPart(sketch, piece, role, {raw, tidy: soften(raw, piece.isWelded ? 1 : 8), isRing: true})
}

const mostLinesToJoin = 40

const areaOf = ({bounds}: Piece): number => bounds.wide * bounds.high

const areWheelsOrLenses = (main: Piece, next: Piece, all: Bounds): boolean =>
  next.bounds.diagonal > main.bounds.diagonal * 0.6 &&
  Math.abs(next.bounds.y - main.bounds.y) < main.bounds.diagonal * 0.4 &&
  Math.abs(next.bounds.x - main.bounds.x) > main.bounds.wide * 0.8 &&
  main.bounds.diagonal < all.diagonal * 0.6

const findMain = (pieces: Piece[], all: Bounds, isForced: boolean): {pieces: Piece[]; main: Piece | null} => {
  const [main, next] = pieces.filter(piece => piece.ring).sort((a, b) => areaOf(b) - areaOf(a))
  if (main && !(next && areWheelsOrLenses(main, next, all)) && areaOf(main) >= all.wide * all.high * 0.03) {
    return {pieces, main}
  }
  const open = pieces.filter(piece => !piece.ring && piece.bounds.diagonal > all.diagonal * 0.1).sort((a, b) => a.since - b.since)
  for (let count = 2; count <= open.length; count++) {
    const frame = weldFrame(open.slice(0, count), count === open.length && isForced)
    if (frame) {
      return {pieces: [...without(pieces, frame.used), frame.main], main: frame.main}
    }
  }
  return {pieces, main: null}
}

const boxAround = ({left, right, top, bottom}: Bounds): Point[] => [
  [left - 9, top - 9],
  [right + 9, top - 9],
  [right + 9, bottom + 9],
  [left - 9, bottom + 9]
]

const newReading = (all: Bounds, main: Piece | null): Reading => {
  const ring = main?.ring
  const body = ring ? boundsOf(ring.tidy) : all
  return {
    all,
    body,
    main: ring ? {role: 'main', ...ring, isRing: true, since: main.since, bounds: body, joint: null, tips: [], settled: null} : null,
    hasCorners: !!ring?.corners,
    parts: [],
    eyes: [],
    hasMouth: false,
    hasRoof: false,
    isCar: false,
    isHouse: false,
    isSun: false
  }
}

const weldedPiece = ({joined, used}: Welded<Piece>, ring: Ring | null, shareInside: number): Piece => ({
  points: joined,
  bounds: boundsOf(joined),
  since: latest(used),
  ring,
  shareInside,
  isWelded: true
})

const joinLines = ({reading: {body}, rim}: Sketch, pieces: Piece[], isInner: boolean): Piece[] => {
  for (;;) {
    const open = pieces
      .filter(
        piece => !piece.ring && !piece.isWelded && (isStraight(piece.points) || (isInner && piece.bounds.diagonal > body.diagonal * 0.1))
      )
      .slice(0, mostLinesToJoin)
    const welded = open.length > 1 ? weld(open, body.diagonal * (isInner ? 0.09 : 0.19)) : null
    if (!welded || welded.used.length < 2) {
      return pieces
    }
    const ends = endsOf(welded.joined)
    const reach = body.diagonal * (isInner ? 0.13 : 0.21)
    const isFooted = ends.every(end => gapTo(rim, end) < reach) && distance(...ends) > body.diagonal * 0.06
    const canForce = isInner && welded.used.length > 2 && isFooted
    const ring = closeRing(welded.joined) ?? (canForce ? closeRing(welded.joined, true) : null)
    if (!ring && (isInner || !isFooted)) {
      return pieces
    }
    pieces = [...without(pieces, welded.used), weldedPiece(welded, ring, isInner ? 1 : 0)]
  }
}

const findRafters = ({reading: {body}, rim}: Sketch, high: readonly Piece[]): Welded<Piece> | null => {
  const straight = high.filter(piece => !piece.ring && isStraight(piece.points))
  for (const one of straight) {
    for (const another of straight) {
      const welded = one === another ? null : weld([one, another], body.diagonal * 0.19)
      if (!welded || welded.used.length < 2) {
        continue
      }
      const bounds = boundsOf(welded.joined)
      if (
        bounds.wide > body.wide * 0.62 &&
        bounds.high > body.high * 0.15 &&
        endsOf(welded.joined).every(end => gapTo(rim, end) < body.diagonal * 0.21)
      ) {
        return welded
      }
    }
  }
  return null
}

const joinPieces = (sketch: Sketch): void => {
  const {body} = sketch.reading
  sketch.inside = joinLines(sketch, sketch.inside, true)
  const high = sketch.outside.filter(piece => piece.bounds.y < body.top + body.high * 0.2)
  const rafters = findRafters(sketch, high)
  const left = rafters ? without(high, rafters.used) : high
  sketch.outside = [
    ...without(sketch.outside, high),
    ...(rafters ? [weldedPiece(rafters, null, 0)] : []),
    ...joinLines(sketch, left, false)
  ]
}

const isSmall = ({bounds, points, ring}: Piece, body: Bounds): boolean =>
  !!ring || bounds.diagonal < body.diagonal * 0.13 || lengthOf(points) > bounds.diagonal * 3

const sizeGap = (one: Piece, another: Piece, body: Bounds): number =>
  Math.abs(Math.log(Math.max(one.bounds.diagonal, body.diagonal * 0.05) / Math.max(another.bounds.diagonal, body.diagonal * 0.05)))

const findWheels = (sketch: Sketch): void => {
  const {main, pieces, reading} = sketch
  const {body} = reading
  if (!main || body.wide / body.high <= 1.05) {
    return
  }
  const isWheel = ({bounds, ring}: Piece) =>
    ring &&
    bounds.x > body.left - body.wide * 0.06 &&
    bounds.x < body.right + body.wide * 0.06 &&
    bounds.y < body.bottom + body.high * 0.4 &&
    bounds.y > body.bottom - body.high * 0.22 &&
    bounds.wide / bounds.high > 0.55 &&
    bounds.wide / bounds.high < 1.8 &&
    bounds.diagonal > body.diagonal * 0.1
  const wheels = pieces.filter(piece => piece !== main && isWheel(piece))
  if (wheels.length < 2 || sizeGap(wheels[0], wheels[1], body) >= 0.7) {
    return
  }
  sketch.inside = without(sketch.inside, wheels)
  sketch.outside = without(sketch.outside, wheels)
  wheels.forEach(wheel => addPart(sketch, wheel, 'wheel'))
  reading.isCar = true
}

const dropPupils = (sketch: Sketch): void => {
  const {body} = sketch.reading
  const {inside} = sketch
  const isWithin = (small: Bounds, {bounds, ring}: Piece) =>
    ring &&
    bounds.diagonal > small.diagonal * 1.15 &&
    bounds.diagonal < body.diagonal * 0.55 &&
    small.x > bounds.left &&
    small.x < bounds.right &&
    small.y > bounds.top &&
    small.y < bounds.bottom
  sketch.inside = inside.filter(piece => !isSmall(piece, body) || !inside.some(other => isWithin(piece.bounds, other)))
}

const hasRoofAbove = ({main, outside, reading: {body}}: Sketch): boolean =>
  !!main &&
  outside.some(
    ({bounds, points, ring}) =>
      bounds.y < body.top + body.high * 0.3 && bounds.wide > body.wide * 0.62 && (ring || lengthOf(points) > bounds.wide * 1.12)
  )

const eyeCandidates = ({inside, reading}: Sketch, isUnderRoof: boolean): Piece[] => {
  const {body, hasCorners} = reading
  return inside.filter(piece => {
    const {bounds, isWelded, ring} = piece
    const isWindow = isUnderRoof && (bounds.diagonal > body.diagonal * 0.2 || isWelded)
    const isDoor = hasCorners && ((!ring && bounds.diagonal > body.diagonal * 0.12) || ring?.corners)
    return (
      !isWindow &&
      !isDoor &&
      bounds.y < body.top + body.high * 0.7 &&
      bounds.diagonal < body.diagonal * (isSmall(piece, body) ? 0.55 : 0.27)
    )
  })
}

const bestPair = (candidates: readonly Piece[], body: Bounds): Piece[] | null => {
  let pair = null
  let bestScore = 1.5
  for (const left of candidates) {
    for (const right of candidates) {
      const between = right.bounds.x - left.bounds.x
      const apart = Math.abs(left.bounds.y - right.bounds.y) / body.high
      if (between <= 0 || apart > 0.24 || between < body.wide * 0.1 || between < (left.bounds.wide + right.bounds.wide) * 0.4) {
        continue
      }
      const score =
        apart * 3 +
        sizeGap(left, right, body) * 0.6 +
        (((left.bounds.y + right.bounds.y) / 2 - body.top) / body.high) * 0.8 +
        (isSmall(left, body) ? 0 : 0.3) +
        (isSmall(right, body) ? 0 : 0.3)
      if (score < bestScore) {
        bestScore = score
        pair = [left, right]
      }
    }
  }
  return pair
}

const chooseEyes = ({inside, main, reading}: Sketch, candidates: readonly Piece[]): Piece[] => {
  const {body, isCar} = reading
  const pair = bestPair(candidates, body)
  if (!pair) {
    const [highest] = candidates.filter(piece => isSmall(piece, body)).sort((a, b) => a.bounds.y - b.bounds.y)
    const isEye = highest && !isCar && highest.bounds.diagonal < body.diagonal * 0.4 && (main || inside.length > 2)
    return isEye ? [highest] : []
  }
  const alike = candidates.filter(
    piece =>
      !pair.includes(piece) &&
      piece.ring &&
      sizeGap(piece, pair[0], body) < 0.35 &&
      Math.abs(piece.bounds.y - pair[0].bounds.y) < body.high * 0.1
  )
  return [...pair, ...alike]
}

const mean = (pieces: readonly Piece[], measure: (bounds: Bounds) => number): number =>
  pieces.reduce((sum, {bounds}) => sum + measure(bounds), 0) / pieces.length

const findFace = (sketch: Sketch, isUnderRoof: boolean): number | null => {
  const {reading} = sketch
  const {body} = reading
  const eyes = chooseEyes(sketch, eyeCandidates(sketch, isUnderRoof))
  if (!eyes.length) {
    return null
  }
  const radius = clamp(mean(eyes, bounds => bounds.diagonal) * 0.42, body.diagonal * 0.055, body.diagonal * 0.15)
  reading.eyes.push(...eyes.map(({bounds: {x, y}, since}) => ({x, y, radius, since})))
  const eyesX = mean(eyes, bounds => bounds.x)
  const eyesY = mean(eyes, bounds => bounds.y)
  sketch.inside = without(sketch.inside, eyes)
  const [mouth] = sketch.inside
    .filter(({bounds}) => bounds.y > eyesY + body.high * 0.08 && bounds.wide > body.wide * 0.15)
    .sort((a, b) => b.bounds.wide - a.bounds.wide)
  if (mouth) {
    addPart(sketch, mouth, 'mouth')
    reading.hasMouth = true
    sketch.inside = without(sketch.inside, [mouth])
  }
  const lowest = mouth ? mouth.bounds.y : body.bottom
  const nose = sketch.inside.find(
    ({bounds}) =>
      bounds.y > eyesY - body.high * 0.05 &&
      bounds.y < lowest &&
      Math.abs(bounds.x - eyesX) < body.wide * 0.22 &&
      bounds.diagonal < body.diagonal * 0.35
  )
  if (nose) {
    addPart(sketch, nose, 'nose')
    sketch.inside = without(sketch.inside, [nose])
  }
  return eyesY
}

const isNearlyClosed = ({points}: Piece): boolean => distance(...endsOf(points)) < lengthOf(points) * 0.6

const closeHouseParts = (sketch: Sketch): void => {
  const {body} = sketch.reading
  for (const piece of sketch.inside) {
    if (!piece.ring && !piece.isWelded && isNearlyClosed(piece) && piece.bounds.diagonal > body.diagonal * 0.1) {
      piece.ring = closeRing(piece.points, true)
    }
  }
  const open = sketch.outside.filter(piece => !piece.ring && piece.bounds.y < body.top)
  const welded = open.length > 2 ? weld(open, body.diagonal * 0.1) : null
  if (welded && welded.used.length > 2) {
    const ring = closeRing(welded.joined) ?? closeRing(welded.joined, true)
    if (ring) {
      sketch.outside = [...without(sketch.outside, welded.used), {...weldedPiece(welded, ring, 0), isWelded: false}]
    }
  }
  for (const piece of sketch.outside) {
    const {bounds, isWelded, ring} = piece
    if (!ring && !isWelded && bounds.y < body.top + body.high * 0.1 && bounds.wide < body.wide * 0.6 && isNearlyClosed(piece)) {
      piece.ring = closeRing(piece.points, true)
    }
  }
}

const findRays = (sketch: Sketch): void => {
  const {body, isHouse} = sketch.reading
  const open = sketch.outside.filter(piece => !piece.ring)
  const sectors = new Set(
    open.map(({bounds}) => Math.floor((Math.atan2(bounds.y - body.y, bounds.x - body.x) + Math.PI) / (fullTurn / 6)) % 6)
  )
  if (!isHouse && open.length > 4 && sectors.size > 4) {
    sketch.reading.isSun = true
    open.forEach(piece => addPart(sketch, piece, 'ray'))
    sketch.outside = without(sketch.outside, open)
  }
}

const findWhiskers = (sketch: Sketch): void => {
  const {body} = sketch.reading
  const whiskers = sketch.outside.filter(
    ({bounds, ring}) =>
      !ring &&
      bounds.wide > bounds.high * 1.3 &&
      Math.abs(bounds.x - body.x) > body.wide * 0.33 &&
      bounds.y > body.top + body.high * 0.3 &&
      bounds.y < body.top + body.high * 0.85 &&
      bounds.diagonal < body.diagonal * 0.7
  )
  const onLeft = whiskers.filter(({bounds}) => bounds.x < body.x).length
  const onRight = whiskers.filter(({bounds}) => bounds.x > body.x).length
  if (onLeft > 1 && onRight > 1) {
    whiskers.forEach(piece => addPart(sketch, piece, 'whisker'))
    sketch.outside = without(sketch.outside, whiskers)
  }
}

const addHousePart = (sketch: Sketch, piece: Piece): void => {
  const {reading, rim} = sketch
  const {body} = reading
  const {bounds, points, ring} = piece
  const isWide = bounds.y < body.top + body.high * 0.3 && bounds.wide > body.wide * 0.62
  const ends = endsOf(points)
  const isFooted = ends.every(end => gapTo(rim, end) < body.diagonal * 0.21) && lengthOf(points) > distance(...ends) * 1.1
  if (isWide && !reading.hasRoof && (ring || isFooted)) {
    ;(ring ? addPart : addBow)(sketch, piece, 'roof')
    reading.hasRoof = true
    return
  }
  if (!ring) {
    addPart(sketch, piece, 'beam')
    return
  }
  const isBeside = bounds.x < body.left - body.wide * 0.12 || bounds.x > body.right + body.wide * 0.12
  const isAbove = bounds.bottom < body.top + body.high * 0.25
  const besideRole = ring.corners ? 'other' : isAbove ? 'sunny' : 'bush'
  addPart(sketch, piece, isBeside ? besideRole : isAbove ? 'pipe' : 'other')
}

const addLimb = (sketch: Sketch, piece: Piece, firstGap: number, lastGap: number): void => {
  const {main, pieces, reading, rim} = sketch
  const {all, body} = reading
  const {bounds, points} = piece
  const [first, last] = endsOf(points)
  const [near, far] = firstGap > lastGap ? [last, first] : [first, last]
  const nearest = Math.min(firstGap, lastGap)
  const isFree = (end: Point) =>
    !pieces.some(other => other !== piece && other !== main && gapTo(other.points, end) < all.diagonal * 0.07) &&
    gapTo(rim, end) > body.diagonal * 0.08 &&
    !isInside(rim, ...end)
  const isFoot = (end: Point) => end[1] > all.bottom - all.high * 0.16 && end[1] - (end === first ? last : first)[1] > bounds.wide * 0.6
  const isJoined = nearest < body.diagonal * 0.24 && !isInside(rim, ...near)
  const isHair = bounds.y < body.top + body.high * 0.12 && bounds.diagonal < body.diagonal * 0.6
  addPart(sketch, piece, isHair ? 'hair' : 'limb', {
    joint: isJoined ? [near, [near[0] + (body.x - near[0]) * 0.35, near[1] + (body.y - near[1]) * 0.35]] : null,
    tips: [first, last]
      .filter(end => (end === far || nearest > body.diagonal * 0.3) && isFree(end))
      .map(end => ({at: end, isFoot: isFoot(end)}))
  })
}

const addBodyPart = (sketch: Sketch, piece: Piece): void => {
  const {reading, rim} = sketch
  const {body} = reading
  const {bounds, isWelded, points, ring} = piece
  const [first, last] = endsOf(points)
  const firstGap = gapTo(rim, first)
  const lastGap = gapTo(rim, last)
  const reach = body.diagonal * (isWelded ? 0.21 : 0.14)
  const isBow =
    !ring &&
    firstGap < reach &&
    lastGap < reach &&
    lengthOf(points) > distance(first, last) * (isWelded ? 1.1 : 1.35) &&
    bounds.diagonal > body.diagonal * 0.12
  if (!ring && !isBow) {
    addLimb(sketch, piece, firstGap, lastGap)
    return
  }
  const isHigh = bounds.y < body.top + body.high * 0.3
  if (isHigh && bounds.wide > body.wide * 0.62) {
    ;(isBow ? addBow : addPart)(sketch, piece, 'roof')
    reading.hasRoof = true
  } else if (isBow) {
    addBow(sketch, piece, isHigh ? 'ear' : 'area')
  } else {
    addPart(sketch, piece, isHigh && bounds.diagonal < body.diagonal * 0.75 ? 'ear' : 'area')
  }
}

const innerRole = ({bounds, ring}: Piece, {body, hasCorners, hasRoof, isHouse}: Reading, eyesY: number | null): Role => {
  if (!ring) {
    return eyesY && bounds.y < eyesY ? 'brow' : 'line'
  }
  if (isHouse && bounds.bottom > body.bottom - body.high * 0.14 && bounds.high > body.high * 0.3) {
    return 'door'
  }
  return hasRoof || (hasCorners && !eyesY) ? 'window' : 'spot'
}

const newSketch = (strokes: readonly Stroke[], isForced: boolean): Sketch => {
  const all = boundsOf(strokes.flatMap(stroke => stroke.points))
  const {pieces, main} = findMain(
    strokes.map(stroke => newPiece(stroke.points, stroke.drawnAt)),
    all,
    isForced
  )
  const reading = newReading(all, main)
  const rim = main?.ring?.tidy ?? boxAround(all)
  const rest = pieces.filter(piece => piece !== main)
  for (const piece of rest) {
    piece.shareInside = evenly(piece.points, 24).filter(point => isInside(rim, ...point)).length / 24
  }
  return {
    pieces,
    main,
    rim,
    reading,
    inside: rest.filter(piece => piece.shareInside > 0.6),
    outside: rest.filter(piece => piece.shareInside <= 0.6)
  }
}

export const read = (strokes: readonly Stroke[], isForced: boolean): Reading => {
  const sketch = newSketch(strokes, isForced)
  const {main, reading} = sketch
  if (main) {
    joinPieces(sketch)
  }
  findWheels(sketch)
  dropPupils(sketch)
  const isUnderRoof = hasRoofAbove(sketch)
  const eyesY = findFace(sketch, isUnderRoof)
  reading.isHouse = !!main && eyesY === null && !reading.isCar && (reading.hasCorners || isUnderRoof)
  if (reading.isHouse) {
    closeHouseParts(sketch)
  }
  if (main) {
    findRays(sketch)
    if (eyesY !== null) {
      findWhiskers(sketch)
    }
  }
  const addOuterPart = reading.isHouse ? addHousePart : addBodyPart
  sketch.outside.forEach(piece => (main ? addOuterPart(sketch, piece) : addPart(sketch, piece, 'line')))
  sketch.inside.forEach(piece => addPart(sketch, piece, innerRole(piece, reading, eyesY)))
  return reading
}
