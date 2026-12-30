import {boundsOf, clamp, distance, evenly, gapTo, isInside, lengthOf, soften, type Point} from '../geometry.ts'
import {translate, type Phrase} from '../language.ts'
import {curve, puff} from '../pen.ts'
import {notes, tada, tone} from '../sound.ts'
import {after, now, unit} from '../stage.ts'
import {say} from '../voice.ts'
import type {Figure, Monster, OwnLine, Wish} from './figure.ts'
import {spell} from './monster-names.ts'
import type {Outline} from './outline.ts'

interface Asker {
  readonly figure: Figure
  readonly monster: Monster
  readonly outline: Outline
}

export const wishes: readonly Wish[] = [
  {part: 'eyes', count: 2},
  {part: 'legs', count: 2},
  {part: 'smile', count: 1},
  {part: 'hair', count: 3},
  {part: 'balloon', count: 1}
]

export const newMonster = (): Monster => ({
  eyes: [],
  legs: [],
  smile: [],
  hair: [],
  balloon: [],
  wish: null,
  wishesMet: 0,
  askAt: now + 0.7,
  isAskedAgain: false,
  isDone: false,
  runAt: -9
})

const ask = ({part}: Wish): Phrase => `wish.${part}.ask`

export const askerOf = (figures: readonly Figure[]): Asker | null => {
  const figure = figures.find(({monster}) => monster && !monster.isDone)
  return figure?.monster && figure.outline ? {figure, monster: figure.monster, outline: figure.outline} : null
}

export const speakAgain = ({name, pitch}: Figure, {wish}: Monster): void =>
  say(wish ? translate(ask(wish)) : translate('iAm', spell(name)), pitch)

export const askForWish = (figures: readonly Figure[]): void => {
  const asker = askerOf(figures)
  if (!asker || now < asker.monster.askAt) {
    return
  }
  const {figure, monster} = asker
  if (monster.wish) {
    if (now > monster.askAt + 13 && !monster.isAskedAgain) {
      monster.isAskedAgain = true
      say(translate(ask(monster.wish)), figure.pitch)
    }
    return
  }
  const wish = wishes[monster.wishesMet]
  if (!wish) {
    monster.isDone = true
    figure.joyAt = now
    say(translate('mostBeautiful', spell(figure.name)), figure.pitch)
    tada()
    return
  }
  monster.wish = wish
  monster.isAskedAgain = false
  monster.askAt = now
  say((monster.wishesMet ? '' : translate('iAm', spell(figure.name)) + ' ') + translate(ask(wish)), figure.pitch)
}

const meetWish = ({figure, monster, outline}: Asker, {part}: Wish): void => {
  monster.wish = null
  monster.wishesMet++
  figure.joyAt = now
  monster.askAt = now + 3
  if (part === 'legs') {
    monster.runAt = now
  }
  after(0.2, () => say(translate(`wish.${part}.thanks`), figure.pitch))
  after(0.12, tada)
  puff(outline.centreX, outline.centreY, '#fff', 9)
  puff(outline.centreX, outline.centreY, figure.colours![0], 9)
}

const giveEye = ({monster, outline}: Asker, points: Point[]): boolean => {
  const bounds = boundsOf(points)
  if (bounds.diagonal > 95 * unit || lengthOf(points) > bounds.diagonal * 6) {
    return false
  }
  const [first] = monster.eyes
  const least = 20 * outline.scale
  const isTooClose = first && distance(first.at, [bounds.x, bounds.y]) < least
  const x = isTooClose ? first.at[0] + (first.at[0] > outline.centreX ? -least : least) * 1.2 : bounds.x
  monster.eyes.push({at: [x, bounds.y], since: now})
  return true
}

const giveBalloon = ({monster, outline}: Asker, points: Point[]): boolean => {
  const {diagonal, x, y} = boundsOf(points)
  if (diagonal < 24 * unit || diagonal > outline.diagonal * 1.4 || lengthOf(points) < diagonal * 1.5) {
    return false
  }
  monster.balloon.push({x, y, radius: clamp(diagonal * 0.36, 16 * unit, 60 * unit), since: now})
  return true
}

const giveLine = ({monster, outline}: Asker, points: Point[], part: 'legs' | 'smile' | 'hair'): boolean => {
  const {diagonal} = boundsOf(points)
  const length = lengthOf(points)
  if ((length > diagonal * 3.2 && part !== 'hair') || diagonal > outline.diagonal * 1.15 || diagonal < 12 * unit) {
    return false
  }
  const line = soften(evenly(points, 24), 6)
  const centre: Point = [outline.centreX, outline.centreY]
  if (part !== 'smile' && distance(line[0], centre) > distance(line.at(-1)!, centre)) {
    line.reverse()
  }
  const own: OwnLine = {points: line, path: curve(line), since: now}
  monster[part].push(...(part === 'hair' && length > diagonal * 2.2 ? [own, own, own] : [own]))
  return true
}

export const feed = (figures: readonly Figure[], points: Point[]): boolean => {
  const asker = askerOf(figures)
  const wish = asker?.monster.wish
  if (!asker || !wish) {
    return false
  }
  const {rim} = asker.outline
  const gap = Math.min(...evenly(points, 14).map(point => (isInside(rim, ...point) ? 0 : gapTo(rim, point))))
  if (gap > (wish.part === 'balloon' ? 230 : 75) * unit) {
    return false
  }
  const isGiven =
    wish.part === 'eyes'
      ? giveEye(asker, points)
      : wish.part === 'balloon'
        ? giveBalloon(asker, points)
        : giveLine(asker, points, wish.part)
  if (!isGiven) {
    return false
  }
  const given = asker.monster[wish.part].length
  tone(notes[4 + given], 0.25, 0.08, 'triangle')
  if (given >= wish.count) {
    meetWish(asker, wish)
  }
  return true
}

export const giveUpWishes = (figures: readonly Figure[]): void => {
  const asker = askerOf(figures)
  if (asker) {
    asker.monster.isDone = true
    asker.monster.wish = null
  }
}
