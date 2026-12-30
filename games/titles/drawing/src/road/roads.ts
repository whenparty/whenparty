import {random} from '../chance.ts'
import {boundsOf, clamp, distance, resample, soften, type Point} from '../geometry.ts'
import {curve} from '../pen.ts'
import {now, unit} from '../stage.ts'
import {field, isFreePlay, newCar, type Crossing, type Door, type Road} from './field.ts'
import type {RoadVehicleKind} from './vehicles.ts'

export const pointGap = 7

const kinds: readonly RoadVehicleKind[] = ['trash', 'crane', 'fire']
let roadsWithCars = 0
let crossingsMade = 0

export const newRoad = (raw: Point[]): Road => ({
  ...newCar<RoadVehicleKind>('trash', now),
  isOnTask: false,
  isLive: true,
  raw,
  points: [],
  length: 0,
  path: null,
  items: [],
  rings: [],
  isTangled: null,
  isNearMiss: false
})

export const giveCar = (road: Road): void => {
  road.kind = kinds[roadsWithCars++ % kinds.length]
}

export const bake = (road: Road): void => {
  road.points = soften(resample(road.raw))
  road.length = (road.points.length - 1) * pointGap
  road.path = curve(road.raw)
  road.isTangled = null
}

export const placeItems = (road: Road): void => {
  road.items = []
  if (road.kind === 'fire') {
    return
  }
  for (let position = 170 * unit; position < road.length - 60 * unit; position += random(170, 250) * unit) {
    road.items.push({position, kind: random(3) | 0, since: now + position / 2600, takenAt: 0})
  }
}

export const pointOn = (road: Road, position: number): Point => {
  const index = clamp(position / pointGap, 0, road.points.length - 1)
  const from = road.points[index | 0]
  const to = road.points[Math.min((index | 0) + 1, road.points.length - 1)]
  const share = index % 1
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]
}

export const ringRadius = (): number => 50 * unit

export const spotOn = (road: Road, position: number): Point => {
  for (const ring of road.rings) {
    const offset = position - ring.position
    const radius = ringRadius()
    if (Math.abs(offset) < radius) {
      const bulge = Math.sqrt(radius * radius - offset * offset) * 0.86
      const cos = Math.cos(ring.angle)
      const sin = Math.sin(ring.angle)
      const up = cos >= 0 ? 1 : -1
      return [ring.x + cos * offset + sin * up * bulge, ring.y + sin * offset - cos * up * bulge]
    }
  }
  return pointOn(road, position)
}

export const slopeOn = (road: Road, position: number): number => {
  const behind = spotOn(road, Math.max(0, position - 24 * unit))
  const ahead = spotOn(road, Math.min(road.length, position + 24 * unit))
  return Math.atan2(ahead[1] - behind[1], ahead[0] - behind[0])
}

export const isTangled = (road: Road): boolean => (road.isTangled ??= road.length > boundsOf(road.raw).diagonal * 3.2)

const nearestPlace = (tip: Point, roads: readonly Road[]): {road: Road; index: number} | null => {
  let nearest = 52 * unit
  let place = null
  for (const road of roads) {
    road.points.forEach((point, index) => {
      const gap = distance(point, tip)
      if (gap < nearest) {
        nearest = gap
        place = {road, index}
      }
    })
  }
  return place
}

const joinEnds = (road: Road, others: readonly Road[]): void => {
  const joined = []
  for (const end of [0, 1]) {
    const tip = end ? road.raw.at(-1)! : road.raw[0]
    const place = nearestPlace(tip, others)
    if (place) {
      const point: Point = [...place.road.points[place.index]]
      if (end) {
        road.raw.push(point)
      } else {
        road.raw.unshift(point)
      }
      joined.push({end, other: place.road, otherPosition: place.index * pointGap})
    } else if (end && distance(road.raw[0], tip) < 60 * unit && road.length > 380 * unit) {
      road.raw.push([...road.raw[0]])
      joined.push({end, other: road, otherPosition: 0})
    }
  }
  if (joined.length) {
    bake(road)
  }
  for (const {end, other, otherPosition} of joined) {
    field.junctions.push({road, position: end ? road.length : 0, other, otherPosition, isMiddle: false})
  }
}

const bridgeOver = (road: Road, position: number): Path2D =>
  curve(
    road.points.slice(
      clamp(((position - 66 * unit) / pointGap) | 0, 0, road.points.length - 3),
      (((position + 66 * unit) / pointGap) | 0) + 1
    )
  )

const addCrossing = (road: Road, position: number, other: Road, otherPosition: number, x: number, y: number): void => {
  const type = crossingsMade++ % 2 ? 'ring' : 'bridge'
  const crossing: Crossing = {x, y, type, over: road, position, path: type === 'bridge' ? bridgeOver(road, position) : null}
  field.crossings.push(crossing)
  if (type === 'ring') {
    road.rings.push({x, y, position, angle: slopeOn(road, position)})
    other.rings.push({x, y, position: otherPosition, angle: slopeOn(other, otherPosition)})
    field.junctions.push({road, position, other, otherPosition, isMiddle: true})
  }
}

const isInMiddle = (road: Road, position: number): boolean => position >= 85 * unit && position <= road.length - 85 * unit

const crossRoads = (road: Road, others: readonly Road[]): void => {
  const step = 4
  let made = 0
  for (const other of others) {
    const mine = road.points
    const theirs = other.points
    for (let i = 0; i + step < mine.length && made < 6 && field.crossings.length < 40; i += step) {
      for (let j = 0; j + step < theirs.length; j += step) {
        const from = mine[i]
        const otherFrom = theirs[j]
        const ux = mine[i + step][0] - from[0]
        const uy = mine[i + step][1] - from[1]
        const vx = theirs[j + step][0] - otherFrom[0]
        const vy = theirs[j + step][1] - otherFrom[1]
        const cross = ux * vy - uy * vx
        if (Math.abs(cross) < 0.42 * Math.hypot(ux, uy) * Math.hypot(vx, vy) || !cross) {
          continue
        }
        const share = ((otherFrom[0] - from[0]) * vy - (otherFrom[1] - from[1]) * vx) / cross
        const otherShare = ((otherFrom[0] - from[0]) * uy - (otherFrom[1] - from[1]) * ux) / cross
        if (share < 0 || share > 1 || otherShare < 0 || otherShare > 1) {
          continue
        }
        const x = from[0] + ux * share
        const y = from[1] + uy * share
        const position = (i + share * step) * pointGap
        const otherPosition = (j + otherShare * step) * pointGap
        const isCrowded = field.crossings.some(crossing => distance([crossing.x, crossing.y], [x, y]) < 125 * unit)
        if (isInMiddle(road, position) && isInMiddle(other, otherPosition) && !isCrowded) {
          made++
          addCrossing(road, position, other, otherPosition, x, y)
        }
      }
    }
  }
}

export const link = (road: Road): void => {
  if (isTangled(road) || road.length < 120 * unit) {
    return
  }
  road.rings = []
  const others = field.roads.filter(
    other => other !== road && !other.isLive && other.points.length && !isTangled(other) && other.length >= 120 * unit
  )
  joinEnds(road, others)
  if (isFreePlay || !field.scene?.story.surface) {
    crossRoads(road, others)
  }
}

export const doorsOf = (road: Road): Door[] =>
  field.junctions.flatMap(({road: first, position, other, otherPosition, isMiddle}) => [
    ...(first === road ? [{position, to: other, toPosition: otherPosition, isMiddle}] : []),
    ...(other === road ? [{position: otherPosition, to: first, toPosition: position, isMiddle}] : [])
  ])

export const routeTo = (from: Road, to: Road): Door | 'here' | null => {
  if (from === to) {
    return 'here'
  }
  const seen = new Set([from])
  let queue = doorsOf(from).map(door => ({door, at: door.to}))
  while (queue.length) {
    const next = []
    for (const step of queue) {
      if (seen.has(step.at)) {
        continue
      }
      if (step.at === to) {
        return step.door
      }
      seen.add(step.at)
      for (const door of doorsOf(step.at)) {
        next.push({door: step.door, at: door.to})
      }
    }
    queue = next
  }
  return null
}
