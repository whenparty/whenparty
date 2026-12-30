import {pickOne, random} from '../chance.ts'
import {clamp, distance, gapTo, type Point} from '../geometry.ts'
import {at, eye, flower, fullTurn, ink, oval, palette, pop, puff, segment, smile} from '../pen.ts'
import {aim, siren} from './driving.ts'
import {field, freeField, type Car, type Fire, type Road} from './field.ts'
import {hills, ridge} from './landscape.ts'
import {isTangled, pointGap, routeTo} from './roads.ts'
import {tada, tone} from '../sound.ts'
import {after, context, height, motion, now, unit, width} from '../stage.ts'

export interface Jet {
  readonly car: Car
  readonly from: Point
}

let firesMade = 0

const roomAround = (place: Point): number => {
  const scene = field.scene
  const gaps = field.roads
    .filter(road => road.points.length)
    .map(road =>
      gapTo(
        road.points.filter((_, i) => i % 4 === 0),
        place
      )
    )
  return Math.min(scene ? Math.min(distance(place, [scene.x, scene.y]) * 0.55, 340 * unit) : 300 * unit, ...gaps)
}

const placeForFire = (): Point => {
  let best: Point = [width / 2, height / 2]
  let most = -1e9
  for (let i = 0; i < 50; i++) {
    const x = random(width * 0.1, width * 0.88)
    const y = clamp(ridge(pickOne(hills), x) + random(-60, 20) * unit, 190 * unit, height - 90 * unit)
    const room = roomAround([x, y])
    if (room > most) {
      most = room
      best = [x, y]
    }
  }
  return best
}

export const ignite = (storyPlace?: Point): void => {
  const [x, y] = storyPlace ?? placeForFire()
  field.fire = {x, y, since: now, id: ++firesMade, isStory: !!storyPlace, wet: 0, hopAt: -9, outAt: 0, colour: ''}
}

const become = (road: Road, kind: Road['kind']): void => {
  if (road.kind !== kind) {
    road.kind = kind
    road.items = []
    road.since = Math.max(road.since, now)
  }
}

const teaseFire = (road: Road, fire: Fire): void => {
  road.isNearMiss = true
  fire.hopAt = now
  ;[700, 880, 700, 980].forEach((note, i) => after(i * 0.08, () => tone(note, 0.09, 0.05, 'triangle')))
}

export const keepFireInWindow = (): void => {
  const free = freeField()
  if (free.fire && (free.fire.x > width || free.fire.y > height)) {
    free.fire = null
  }
}

export const reachFire = (road: Road): void => {
  const fire = field.fire
  if (road.points.length < 2 || !fire || fire.outAt || road.goal || road.since < fire.since - 0.01) {
    return
  }
  const gaps = road.points.map(point => distance(point, [fire.x, fire.y - 24 * unit]))
  const nearest = Math.min(...gaps)
  if (nearest >= 135 * unit) {
    return
  }
  if (Math.max(...gaps) > 200 * unit && !isTangled(road)) {
    const goal = {road, position: gaps.indexOf(nearest) * pointGap, fire: fire.id}
    const crew = road.isLive
      ? []
      : field.roads.filter(other => other !== road && !other.isLive && other.kind === 'fire' && routeTo(other.road ?? other, road))
    become(road, 'fire')
    road.goal = goal
    road.leg = null
    for (const other of crew) {
      other.goal = goal
      aim(other)
    }
    siren()
  } else if (!road.isLive && !road.isNearMiss && nearest < 80 * unit) {
    teaseFire(road, fire)
  }
}

export const drawFire = (): void => {
  const fire = field.fire
  if (!fire) {
    return
  }
  if (!fire.isStory && !fire.outAt) {
    const ripple = (now * 0.8) % 1
    oval('#fff', fire.x, fire.y, 25 * unit)
    oval('#e03131', fire.x, fire.y, 18 * unit)
    context.globalAlpha = 1 - ripple
    context.beginPath()
    context.arc(fire.x, fire.y, (26 + ripple * 28) * unit, 0, fullTurn)
    context.strokeStyle = '#fff'
    context.lineWidth = 6 * unit
    context.stroke()
    context.globalAlpha = 1
  }
  if (fire.outAt) {
    const since = now - fire.outAt
    if (fire.isStory) {
      return
    }
    if (since < 0.7) {
      at(fire.x, fire.y, 0, unit * (1 - since / 0.7), () => oval('#fff', 0, -20, 26))
    }
    flower(fire.x, fire.y, pop(since * 1.6) * unit * 1.9, fire.colour)
    if (since > 2.6) {
      field.flowers.push({x: fire.x, y: fire.y, since: now - 9, colour: fire.colour, size: 1.9})
      field.fire = null
    }
    return
  }
  const hop = Math.max(0, 1 - (now - fire.hopAt) * 1.3)
  const size = pop((now - fire.since) * 2) * unit * 1.45 * (1 - fire.wet * 0.55)
  const jump = Math.abs(Math.sin(hop * Math.PI * 3)) * 34 * hop + Math.max(0, Math.sin(now * 1.1) - 0.86) * 110 * motion
  at(fire.x, fire.y, 0, size, () => {
    segment('#7a4413', 9, -26, 0, 24, -9)
    segment('#95561c', 9, -24, -9, 26, 0)
    context.translate(0, -jump - 4)
    context.rotate(Math.sin(now * 3) * 0.06 * motion + Math.sin(hop * 40) * 0.15 * hop)
    const stretch = 1 + Math.sin(now * 9) * 0.07 * motion
    context.scale(1 / stretch, stretch)
    const flame = (colour: string, wide: number, tall: number) => {
      context.beginPath()
      context.moveTo(Math.sin(now * 7) * 4, -tall)
      context.bezierCurveTo(wide * 1.15, -tall * 0.5, wide, 0, 0, 0)
      context.bezierCurveTo(-wide, 0, -wide * 1.1, -tall * 0.42, -wide * 0.52, -tall * 0.66)
      context.quadraticCurveTo(-wide * 0.2, -tall * 0.55, Math.sin(now * 7) * 4, -tall)
      context.fillStyle = colour
      context.fill()
    }
    flame('#e03131', 36, 92)
    flame('#ff922b', 27, 66)
    flame('#ffe066', 18, 40)
    eye(-9, -30, 8)
    eye(10, -30, 8)
    if (fire.wet > 0.05) {
      context.beginPath()
      context.ellipse(0, -13, 5, 6, 0, 0, fullTurn)
      context.fillStyle = ink
      context.fill()
    } else {
      smile(0, -20, 8)
    }
  })
}

export const spray = ({car, from}: Jet, seconds: number): void => {
  const fire = field.fire
  if (!fire || fire.outAt) {
    return
  }
  fire.wet += seconds / 1.7
  const x = from[0]
  const y = from[1] - 62 * unit
  for (let i = 0; i < 14; i++) {
    const share = (now * 1.7 + i / 14) % 1
    oval(
      i % 3 ? '#74c0fc' : '#e7f5ff',
      x + (fire.x - x) * share,
      y + (fire.y - 34 * unit - y) * share - Math.sin(share * Math.PI) * 56 * unit,
      (5 + share * 5) * unit
    )
  }
  if (Math.random() < seconds * 9) {
    puff(fire.x + random(-20, 20) * unit, fire.y - 50 * unit, '#ffffffcc', 2)
  }
  car.sprayedFor += seconds
  if (car.sprayedFor > 0.16) {
    car.sprayedFor = 0
    tone(random(900, 1500), 0.07, 0.018, 'triangle')
  }
  if (fire.wet >= 1) {
    fire.outAt = now
    fire.colour = pickOne(palette)[0]
    tada()
    puff(fire.x, fire.y - 40 * unit, '#fff', 12)
    puff(fire.x, fire.y - 40 * unit, '#ffd23f', 8)
    for (const other of field.roads) {
      if (other.goal?.fire === fire.id) {
        other.goal = null
        other.leg = null
      }
    }
  }
}
