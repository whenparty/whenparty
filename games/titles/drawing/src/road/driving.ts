import {clamp} from '../geometry.ts'
import {field, type Car, type Door, type Road} from './field.ts'
import {doorsOf, placeItems, routeTo, slopeOn} from './roads.ts'
import {tone} from '../sound.ts'
import {after, now, unit} from '../stage.ts'

export const aim = (car: Car): void => {
  if (!car.goal || !car.road) {
    return
  }
  const way = routeTo(car.road, car.goal.road)
  if (!way) {
    car.goal = null
    return
  }
  car.leg = way === 'here' ? null : way
}

export const siren = (): void => {
  tone(660, 0.16, 0.05, 'square')
  after(0.17, () => tone(520, 0.16, 0.05, 'square'))
  after(0.34, () => tone(660, 0.16, 0.05, 'square'))
}

export const hopTo = (car: Car, door: Door): void => {
  car.road = door.to
  car.position = clamp(door.toPosition, 0, door.to.length)
  car.turnedAt = now
  const length = door.to.length
  car.direction = door.toPosition < 8 ? 1 : door.toPosition > length - 8 ? -1 : Math.random() < 0.5 ? 1 : -1
  const angle = slopeOn(door.to, clamp(car.position + car.direction * 30 * unit, 0, length))
  car.upright = Math.cos(angle) >= 0 ? 1 : -1
  car.shownUpright = car.upright
  car.overturned = 0
  aim(car)
}

const isOwnRoad = (road: Road, car: Car): boolean => road === car

export const drive = (car: Car, road: Road, seconds: number): boolean => {
  const length = road.length
  const goal = car.goal
  const isThere = goal && !car.isLive && road === goal.road && Math.abs(car.position - goal.position) < (goal.reach || 82) * unit
  const target = goal && (road === goal.road ? goal.position : car.leg?.position)
  if (target != null && !isThere && !car.isLive && !car.restFor) {
    car.direction = target > car.position ? 1 : -1
  }
  const angle = slopeOn(road, car.position)
  if (!car.upright) {
    car.upright = car.shownUpright = Math.cos(angle) >= 0 ? 1 : -1
  }
  if (isThere) {
    car.speed = 0
    return true
  }
  if (car.restFor > 0) {
    car.restFor -= seconds
    if (car.restFor <= 0) {
      car.direction *= -1
      if (car.direction > 0 && isOwnRoad(road, car)) {
        placeItems(road)
      }
    }
    return false
  }
  const fall = Math.sin(angle) * car.direction
  car.speed += ((190 + 170 * fall) * unit - car.speed) * Math.min(1, seconds * 3)
  const step = Math.max(70 * unit, car.speed) * seconds * (goal ? 1.5 : 1) * ((car.isOnTask && field.scene?.story.haste) || 1)
  const before = car.position
  car.position += step * car.direction
  car.overturned = Math.cos(angle) * car.upright < -0.3 ? car.overturned + step : 0
  if (car.overturned > 300 * unit) {
    car.upright *= -1
    car.overturned = 0
    tone(420, 0.2, 0.05, 'sine', 700)
  }
  if (car.isLive) {
    car.position = Math.min(car.position, length)
    return false
  }
  if (goal && car.leg && road !== goal.road && (before - car.leg.position) * (car.position - car.leg.position) <= 0) {
    hopTo(car, car.leg)
    return false
  }
  const end = car.position >= length ? 1 : car.position <= 0 ? -1 : 0
  if (!goal && !car.isOnTask && now - car.turnedAt > 0.7) {
    for (const door of doorsOf(road)) {
      const isTip = door.position < 8 || door.position > length - 8
      if (
        isTip
          ? end && end > 0 === door.position > 8
          : (before - door.position) * (car.position - door.position) <= 0 && Math.random() < (door.isMiddle ? 0.4 : 0.5)
      ) {
        hopTo(car, door)
        return false
      }
    }
  }
  if (end) {
    car.position = end > 0 ? length : 0
    const door = doorsOf(road).find(door => Math.abs(door.position - car.position) < 8 && !car.passed.includes(door.to))
    if (door) {
      car.passed = [...car.passed, road]
      hopTo(car, door)
    } else if (car.isOnTask) {
      car.speed = 0
      if (!car.idleSince) {
        car.idleSince = now
        tone(330, 0.12, 0.04, 'square')
        after(0.16, () => tone(392, 0.18, 0.04, 'square'))
      }
    } else {
      car.restFor = end > 0 ? 0.7 : 0.5
      car.speed = 0
      if (end > 0) {
        tone(330, 0.12, 0.04, 'square')
        after(0.16, () => tone(330, 0.18, 0.04, 'square'))
      }
    }
  }
  return false
}
