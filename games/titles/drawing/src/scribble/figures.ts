import {pickOne, random, shuffle} from '../chance.ts'
import {boundsOf, clamp, distance, evenly, gapTo, isInside, isStraight, lengthOf, type Bounds, type Point} from '../geometry.ts'
import {translate} from '../language.ts'
import {curve, palette} from '../pen.ts'
import {blop} from '../sound.ts'
import {after, now, unit} from '../stage.ts'
import {say} from '../voice.ts'
import {newFigure, placeOf, type Figure} from './figure.ts'
import {ideas, type Idea} from './ideas.ts'
import {monsterName, spell} from './monster-names.ts'
import {study, type Outline} from './outline.ts'
import {read, type Reading, type Role, type Stroke} from './reading.ts'
import {closeRing, newPiece, weldFrame} from './ring.ts'
import {askerOf, feed, giveUpWishes, newMonster, speakAgain} from './wishes.ts'

const forever = 1e9
const monsterIdea = ideas.find(idea => idea.name === 'monster')!

export const sheet: {figures: Figure[]} = {figures: []}
let timesUsed = new Map<Idea, number>()
let blobsMade = 0

export const resetFigures = (): void => {
  sheet.figures = []
  timesUsed = new Map()
  blobsMade = 0
}

const timesOf = (idea: Idea): number => timesUsed.get(idea) ?? 0

const deckFor = (outline: Outline): Idea[] =>
  shuffle(ideas.filter(idea => idea.fits(outline)))
    .map(idea => ({idea, rank: timesOf(idea) + (idea === monsterIdea ? -1.4 : 0) + Math.random() * 0.9}))
    .sort((one, other) => one.rank - other.rank)
    .map(({idea}) => idea)

const nameAloud = (figure: Figure, idea: Idea): void => {
  after(0.26, () => {
    const isMonster = figure.idea === idea && idea === monsterIdea
    say(isMonster ? translate('iAm', spell(figure.name)) : translate(idea.name) + '!', figure.pitch, true)
  })
}

const giveIdea = (figure: Figure, outline: Outline, delay = 0): void => {
  if (!figure.deck.length) {
    figure.deck = deckFor(outline)
  }
  let idea = figure.deck.shift()!
  if (idea === figure.idea && figure.deck.length) {
    idea = figure.deck.shift()!
  }
  figure.idea = idea
  figure.colours = pickOne(palette.filter(colours => colours !== figure.colours))
  figure.since = now + delay
  timesUsed.set(idea, timesOf(idea) + 1)
  figure.traits = Array.from({length: 12}, () => Math.random())
  figure.name = monsterName()
  figure.pitch = idea === monsterIdea ? pickOne([0.45, 0.7, 1.5, 1.9]) : random(0.9, 1.5)
  if (!figure.monster && !figure.isExample) {
    nameAloud(figure, idea)
  }
  blop()
  after(0.17, blop)
}

const shouldAsk = (figure: Figure, {isBlob, scale}: Outline): boolean =>
  isBlob && scale > 0.5 && !figure.isExample && ++blobsMade % 3 === 2 && !askerOf(sheet.figures)

const invent = (figure: Figure): void => {
  const outline = study(figure.strokes)
  figure.outline = outline
  figure.paths = figure.strokes.map(stroke => curve(stroke.points))
  figure.body = outline.isBlob ? curve(outline.rim, true) : null
  figure.reading = null
  figure.monster = null
  if (shouldAsk(figure, outline)) {
    figure.monster = newMonster()
    figure.deck = [monsterIdea]
  }
  giveIdea(figure, outline, 0.05)
}

export const comeAlive = (figure: Figure): void => {
  figure.colours ??= pickOne(palette)
  invent(figure)
}

const patienceOf = ({isClean, isLinked, isSharp, isSticks, strokes}: Figure, {eyes, main}: Reading): number => {
  if (strokes.length === 1) {
    return isSharp ? 6 : isSticks ? 2 : isClean ? 2.2 : main ? 0.45 : 0.6
  }
  if (isSticks) {
    return isLinked ? 6 : 2.6
  }
  return main || eyes.length ? forever : 1.2
}

export const settle = (figure: Figure): void => {
  figure.isTold = false
  figure.idea = null
  figure.outline = null
  figure.monster = null
  figure.endedAt = now
  figure.since = now
  figure.colours ??= pickOne(palette)
  const reading = read(figure.strokes, figure.isForced)
  const {points} = figure.strokes[0]
  figure.reading = reading
  figure.isClean = !!reading.main && figure.strokes.length === 1 && lengthOf(points) / boundsOf(points).diagonal <= 3.7
  figure.isSticks = !reading.main && figure.strokes.every(stroke => isStraight(stroke.points))
  figure.isSharp = reading.hasCorners
  figure.patience = patienceOf(figure, reading)
  blop()
}

const describe = ({eyes, hasMouth, hasRoof, isCar, isHouse, isSun, parts}: Reading): string => {
  const count = (role: Role) => parts.filter(part => part.role === role).length
  if (isHouse && hasRoof) {
    return [
      translate('drawnHouse'),
      ...(count('pipe') ? [translate('withChimney')] : []),
      ...(count('beam') > 2 ? [translate('withFence')] : []),
      ...(count('sunny') ? [translate('andSun')] : [])
    ].join(' ')
  }
  if (isSun) {
    return translate('drawnSun')
  }
  if (isCar) {
    return translate('drawnCar')
  }
  if (eyes.length < 2) {
    return ''
  }
  if (count('whisker') || count('ear') > 1) {
    return translate('drawnEars')
  }
  return count('limb') > 2 ? translate('drawnPerson') : hasMouth ? translate('drawnFace') : ''
}

export const tellWhatIsDrawn = (figure: Figure, reading: Reading): void => {
  const text = describe(reading)
  if (text && figure.told !== text) {
    figure.told = text
    say(text + '!', 1.3)
  }
}

export const wakeUp = (figure: Figure): void => {
  if (figure.strokes.length < 2 || figure.reading?.main) {
    invent(figure)
    return
  }
  const woken: Figure[] = []
  let left = figure.strokes.map(stroke => ({stroke, ...newPiece(stroke.points, stroke.drawnAt)}))
  while (left.length > 2) {
    let frame = null
    for (let count = 3; count <= left.length && !frame; count++) {
      frame = weldFrame(left.slice(0, count), true)
    }
    if (!frame) {
      break
    }
    const {used} = frame
    const framed = newFigure(
      left.filter(piece => used.includes(piece)).map(({stroke}) => stroke),
      {isForced: true}
    )
    left = left.filter(piece => !used.includes(piece))
    settle(framed)
    framed.patience = forever
    woken.push(framed)
  }
  for (const {stroke} of left) {
    const alone = newFigure([stroke])
    comeAlive(alone)
    alone.since += woken.length * 0.12
    woken.push(alone)
  }
  sheet.figures.splice(sheet.figures.indexOf(figure), 1, ...woken)
}

const endsOf = (points: readonly Point[]): [Point, Point] => [points[0], points.at(-1)!]

const directionOf = (points: readonly Point[]): Point => {
  const [first, last] = endsOf(points)
  return [last[0] - first[0], last[1] - first[1]]
}

const isTouching = (points: readonly Point[], other: readonly Point[], reach: number): boolean => {
  const [first, last] = endsOf(points)
  const [otherFirst, otherLast] = endsOf(other)
  return gapTo(other, first) < reach || gapTo(other, last) < reach || gapTo(points, otherFirst) < reach || gapTo(points, otherLast) < reach
}

const isParallel = (points: Point[], other: Point[]): boolean => {
  const length = lengthOf(points)
  const otherLength = lengthOf(other)
  const direction = directionOf(points)
  const otherDirection = directionOf(other)
  const alignment = Math.abs(direction[0] * otherDirection[0] + direction[1] * otherDirection[1]) / length / otherLength
  const bounds = boundsOf(points)
  const otherBounds = boundsOf(other)
  return (
    alignment > 0.93 &&
    otherLength / length < 1.8 &&
    length / otherLength < 1.8 &&
    distance([bounds.x, bounds.y], [otherBounds.x, otherBounds.y]) < Math.max(otherLength, length) * 1.9
  )
}

const neighboursOf = (points: Point[]): {readonly near: Figure[]; readonly isLinked: boolean} => {
  const reach = clamp(lengthOf(points) * 0.22, 26 * unit, 60 * unit)
  let isLinked = false
  const near = sheet.figures.filter(({endedAt, isSticks, outline, reading, strokes}) => {
    const [first] = strokes
    const isLoneStick = outline && strokes.length === 1 && isStraight(first.points) && now - first.drawnAt < 14
    if (!(isSticks && reading) && !isLoneStick) {
      return false
    }
    if (strokes.some(stroke => isTouching(points, stroke.points, reach))) {
      isLinked = true
      return true
    }
    return !!reading && strokes.length === 1 && now - endedAt < 4 && isParallel(points, first.points)
  })
  return {near, isLinked}
}

interface Line {
  readonly points: Point[]
  readonly bounds: Bounds
  readonly length: number
  readonly ends: readonly [Point, Point]
  readonly spaced: Point[]
}

const lineOf = (points: Point[]): Line => ({
  points,
  bounds: boundsOf(points),
  length: lengthOf(points),
  ends: endsOf(points),
  spaced: evenly(points, 16)
})

const isDetailOf = ({endedAt, strokes}: Figure, {hasCorners, isHouse, main}: Reading, line: Line): boolean => {
  if (!main || (strokes.length < 2 && !hasCorners)) {
    return false
  }
  const {bounds, length, points, spaced} = line
  const age = now - endedAt
  const size = main.bounds.diagonal
  const all = strokes.flatMap(stroke => stroke.points)
  const margin = Math.max(size * (isHouse ? 0.36 : 0.2), 52 * unit)
  const gap = Math.min(...spaced.map(point => gapTo(all, point)))
  const isTidy = length < bounds.diagonal * 3.4
  const isSun = isHouse && isTidy && bounds.y < main.bounds.top && gap < size * 0.8 && !!closeRing(points)
  const isNear = gap < margin && !(isHouse && length > bounds.diagonal * 3.6 && gap > 18 * unit)
  return (isNear || isSun) && age < (isHouse ? 120 : 14) && bounds.diagonal < size * 1.6 && (isHouse || isTidy)
}

const isDetailOfCreature = (figure: Figure, outline: Outline, {bounds, ends, length, spaced}: Line): boolean => {
  const {endedAt, isSharp, strokes} = figure
  const age = now - endedAt
  if (outline.isDense) {
    return false
  }
  if (!outline.isBlob) {
    return (
      strokes.length === 1 &&
      age < 4 &&
      ends.every(end => gapTo(endsOf(strokes[0].points), end) < 30 * unit) &&
      distance(...ends) > 30 * unit &&
      length < bounds.diagonal * 2.6
    )
  }
  const isAtRim =
    strokes.length === 1 &&
    age < (isSharp ? 14 : 6) &&
    bounds.diagonal < outline.diagonal * (isSharp ? 1.2 : 0.6) &&
    length < bounds.diagonal * 3.4 &&
    Math.min(...ends.map(end => gapTo(outline.rim, end))) < outline.diagonal * 0.15
  return isAtRim || (bounds.diagonal < outline.diagonal * 0.42 && spaced.filter(point => isInside(outline.rim, ...point)).length > 12)
}

const isNextOpenLine = ({endedAt, isSticks, strokes}: Figure, {bounds, ends, length, points}: Line): boolean => {
  if ((isSticks && isStraight(points)) || strokes.length > 5 || now - endedAt > 3) {
    return false
  }
  const open = strokes.flatMap(stroke => endsOf(stroke.points))
  const first = strokes[0].points
  const isLineOnLine =
    strokes.length === 1 &&
    ends.some(end => gapTo(open, end) < 16 * unit) &&
    length < bounds.diagonal * 1.15 &&
    lengthOf(first) < boundsOf(first).diagonal * 1.15
  return isLineOnLine || (ends.every(end => gapTo(open, end) < 30 * unit) && length < bounds.diagonal * 2.6)
}

const isPartOfShape = (figure: Figure, {all, hasCorners, main}: Reading, line: Line): boolean => {
  const {endedAt, isClean, strokes} = figure
  const {bounds, ends, length, points, spaced} = line
  if (!main || (strokes.length === 1 && !isClean)) {
    return false
  }
  const size = main.bounds.diagonal
  if (spaced.filter(point => isInside(main.tidy, ...point)).length > 11) {
    return bounds.diagonal < size * 0.72 && length < size * 2.2
  }
  const isRoof = hasCorners && bounds.y < main.bounds.top + main.bounds.high * 0.2
  if (
    now - endedAt > 25 ||
    length > size * (closeRing(points) ? 3 : 2) ||
    bounds.diagonal > size * (strokes.length > 1 || isRoof ? 1.35 : 0.8)
  ) {
    return false
  }
  if (Math.min(...ends.map(end => gapTo(main.tidy, end))) < size * 0.17) {
    return true
  }
  const margin = clamp(all.diagonal * 0.12, 16 * unit, 50 * unit)
  return (
    strokes.length > 1 &&
    ends.some(([x, y]) => x > all.left - margin && x < all.right + margin && y > all.top - margin && y < all.bottom + margin)
  )
}

const isAnotherShape = ({eyes, hasRoof, isCar, isHouse, main}: Reading, {bounds, points}: Line): boolean => {
  const hasEyes = eyes.length > 1
  if (!main || !(hasEyes || isCar || (isHouse && hasRoof)) || bounds.diagonal <= main.bounds.diagonal * 0.6 || !closeRing(points)) {
    return false
  }
  const isBeside =
    Math.abs(bounds.x - main.bounds.x) > main.bounds.wide * 0.8 && Math.abs(bounds.y - main.bounds.y) < main.bounds.diagonal * 0.4
  return isBeside || (hasEyes && bounds.y > main.bounds.bottom)
}

const belongsTo = (figure: Figure, line: Line): boolean => {
  const {monster, outline, reading} = figure
  if (outline) {
    return !monster && isDetailOfCreature(figure, outline, line)
  }
  if (!reading || isAnotherShape(reading, line)) {
    return false
  }
  return isDetailOf(figure, reading, line) || (reading.main ? isPartOfShape(figure, reading, line) : isNextOpenLine(figure, line))
}

const isWithin = (inner: Bounds, outer: Bounds): boolean =>
  inner.diagonal < outer.diagonal * 0.62 &&
  inner.left > outer.left &&
  inner.right < outer.right &&
  inner.top > outer.top &&
  inner.bottom < outer.bottom

const surroundedBy = ({bounds, length, points}: Line): Figure[] => {
  if (length >= bounds.diagonal * 3.4 || !closeRing(points)) {
    return []
  }
  return sheet.figures.filter(
    ({endedAt, reading, strokes}) => reading && !(reading.main && strokes.length > 4) && now - endedAt <= 9 && isWithin(reading.all, bounds)
  )
}

const joinFigures = (parts: readonly Figure[], stroke: Stroke, isLinked = false): void => {
  const joined = newFigure([...parts.flatMap(figure => figure.strokes), stroke], {colours: parts[0].colours, isLinked})
  sheet.figures = [...sheet.figures.filter(figure => !parts.includes(figure)), joined]
  settle(joined)
}

const addFigure = (stroke: Stroke, {bounds}: Line): void => {
  const isTiny = bounds.diagonal < 46 * unit
  if (!isTiny) {
    for (const other of sheet.figures) {
      if (other.reading && !other.isSticks && !other.isSharp && other.strokes.length === 1 && other.reading.all.diagonal > 46 * unit) {
        other.patience = 0
      }
    }
  }
  const figure = newFigure([stroke])
  sheet.figures.push(figure)
  settle(figure)
  if (isTiny) {
    figure.patience = 2.6
  }
}

export const take = (points: Point[]): void => {
  if (feed(sheet.figures, points)) {
    return
  }
  giveUpWishes(sheet.figures)
  sheet.figures = sheet.figures.filter(figure => !figure.isExample)
  const stroke = {points, drawnAt: now}
  const line = lineOf(points)
  const surrounded = surroundedBy(line)
  if (surrounded.length) {
    joinFigures(surrounded, stroke)
    return
  }
  const owner = sheet.figures.findLast(figure => belongsTo(figure, line))
  if (owner) {
    owner.strokes.push(stroke)
    settle(owner)
    return
  }
  const {near, isLinked} = isStraight(points) ? neighboursOf(points) : {near: [], isLinked: false}
  if (near.length) {
    joinFigures(near, stroke, isLinked || near.some(figure => figure.isLinked))
    return
  }
  addFigure(stroke, line)
}

const dotAt = ([x, y]: Point): Point[] => Array.from({length: 7}, (_, i): Point => [x + Math.cos(i) * 5 * unit, y + Math.sin(i) * 5 * unit])

const isAt = (figure: Figure, [x, y]: Point): boolean => {
  const place = placeOf(figure)
  return !!place && x > place.left - 24 && x < place.right + 24 && y > place.top - 24 && y < place.bottom + 24
}

export const tap = (point: Point): void => {
  const dot = dotAt(point)
  if (askerOf(sheet.figures)?.monster.wish?.part === 'eyes' && feed(sheet.figures, dot)) {
    return
  }
  const figure = sheet.figures.findLast(figure => isAt(figure, point))
  if (!figure) {
    take(dot)
    return
  }
  const {monster, outline, reading} = figure
  if (reading?.main && isInside(reading.main.tidy, ...point) && !(reading.eyes.length > 1 && reading.hasMouth)) {
    figure.strokes.push({points: dot, drawnAt: now})
    settle(figure)
  } else if (monster) {
    figure.joyAt = now
    speakAgain(figure, monster)
  } else if (outline) {
    giveIdea(figure, outline)
  } else {
    figure.colours = pickOne(palette.filter(colours => colours !== figure.colours))
    figure.since = now
    blop()
  }
}
