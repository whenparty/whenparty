import {distance} from '../geometry.ts'
import {at as atPlace, pop, puff} from '../pen.ts'
import {drive} from './driving.ts'
import {field, type Road} from './field.ts'
import {reachFire, type Jet} from './fire.ts'
import {bake, isTangled, pointOn, slopeOn, spotOn} from './roads.ts'
import {roadItems, vehicles} from './vehicles.ts'
import {blop, tone} from '../sound.ts'
import {after, context, motion, now, unit} from '../stage.ts'

export const drawFreeCar = (car: Road, seconds: number): Jet | null => {
  if (car.isLive || !car.points.length) {
    bake(car)
  }
  car.road ??= car
  if (car.isLive) {
    reachFire(car)
  }
  const road = car.road
  if (road.length < 90 * unit) {
    return null
  }
  const isThere = drive(car, road, seconds)
  const roadNow = car.road
  car.shownUpright += (car.upright - car.shownUpright) * Math.min(1, seconds * 9)
  for (const item of car.items) {
    const grown = pop((now - item.since) * 3)
    if (grown <= 0) {
      continue
    }
    const itemPlace = pointOn(car, item.position)
    const tilt = slopeOn(car, item.position)
    const upright = Math.cos(tilt) >= 0 ? 1 : -1
    if (!item.takenAt && roadNow === car && Math.abs(item.position - car.position) < 44 * unit && !car.isLive) {
      item.takenAt = now
      blop()
      car.ateAt = now
      puff(itemPlace[0] + Math.sin(tilt) * upright * 30 * unit, itemPlace[1] - Math.cos(tilt) * upright * 30 * unit, '#ffd23f', 7)
    }
    const left = item.takenAt ? 1 - (now - item.takenAt) * 4 : 1
    if (left > 0) {
      atPlace(itemPlace[0], itemPlace[1], tilt + (upright < 0 ? Math.PI : 0), grown * left * unit * 1.05, () => {
        context.translate(0, -10 - (1 - left) * 60)
        roadItems[car.kind][item.kind]()
      })
    }
  }
  const place = spotOn(roadNow, car.position)
  car.at = place
  const angle = slopeOn(roadNow, car.position)
  const bite = Math.max(0, 1 - (now - car.ateAt) * 2.6)
  const jump = Math.max(0, 1 - (now - car.bumpedAt) * 1.6)
  context.save()
  context.translate(place[0], place[1] - Math.sin(jump * Math.PI) * 64 * unit)
  context.rotate(angle)
  context.scale(unit, unit * car.shownUpright)
  context.translate(0, -9 - Math.abs(Math.sin(car.position / 19)) * 1.6 * motion - (1 - Math.abs(car.shownUpright)) * 50)
  context.scale(car.direction * (1 + bite * 0.06), 1 - bite * 0.06)
  const grown = pop((now - car.since) * 2.5)
  context.scale(grown, grown)
  vehicles[car.kind]((car.position / unit / 13) * car.direction, bite)
  context.restore()
  return isThere ? {car, from: place} : null
}

export const meet = (): void => {
  const cars = field.roads.flatMap(car => (car.at && !car.isLive && !isTangled(car.road ?? car) ? [{car, at: car.at}] : []))
  if (cars.length > 24) {
    return
  }
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const {car: one, at} = cars[i]
      const {car: another, at: otherAt} = cars[j]
      if (distance(at, otherAt) < 70 * unit && now - one.bumpedAt > 2.5 && now - another.bumpedAt > 2.5 && !(one.goal && another.goal)) {
        one.bumpedAt = now
        another.bumpedAt = now - 1.2
        tone(420, 0.12, 0.05, 'square')
        after(0.13, () => tone(560, 0.14, 0.05, 'square'))
      }
    }
  }
}
