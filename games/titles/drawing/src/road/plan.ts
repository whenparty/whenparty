import {distance, type Point} from '../geometry.ts'
import {unit} from '../stage.ts'
import {aim} from './driving.ts'
import {field, type Goal, type Road} from './field.ts'
import {pointGap, routeTo} from './roads.ts'

interface Way {
  readonly cost: number
  readonly goal: Goal
}

const farAway = 3000

const nearestWay = (from: Road, position: number, to: Point, reach: number): Way | null => {
  let best: Way | null = null
  for (const road of field.roads) {
    if (road.isLive || !road.points.length || !routeTo(from, road)) {
      continue
    }
    let index = -1
    let nearest = reach
    road.points.forEach((point, i) => {
      const gap = distance(point, to)
      if (gap < nearest) {
        nearest = gap
        index = i
      }
    })
    if (index >= 0) {
      const cost = (road === from ? Math.abs(index * pointGap - position) : farAway) + nearest
      if (!best || cost < best.cost) {
        best = {cost, goal: {road, position: index * pointGap}}
      }
    }
  }
  return best
}

export const plan = (): void => {
  const scene = field.scene
  if (!scene || scene.doneAt || !scene.car.road || scene.car.road.isLive) {
    return
  }
  const {car} = scene
  const {road, position} = car as {road: Road; position: number}
  const left = scene.items.filter(item => !item.takenAt)
  const places = left.length
    ? left.map(item => ({to: [item.x, item.y - 16 * unit] as Point, reach: 84, extra: {reach: 20, item}}))
    : scene.goals.map(to => ({to, reach: 125, extra: {reach: scene.story.hasFire ? 118 : 92, isEnd: true}}))
  let best: Way | null = null
  for (const {to, reach, extra} of places) {
    const way = nearestWay(road, position, to, reach * unit)
    if (way && (!best || way.cost < best.cost)) {
      best = {cost: way.cost, goal: {...way.goal, ...extra}}
    }
  }
  car.goal = best?.goal ?? null
  car.leg = null
  if (car.goal) {
    car.idleSince = 0
    car.restFor = 0
    aim(car)
  }
}
