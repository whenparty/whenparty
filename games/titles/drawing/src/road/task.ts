import {pickOne} from '../chance.ts'
import {icon} from '../emoji/icon.ts'
import {distance, gapTo, type Point} from '../geometry.ts'
import type {Phrase} from '../language.ts'
import {translate} from '../language.ts'
import {at, fullTurn, oval, palette, pop, puff, segment} from '../pen.ts'
import {blop, notes, tada, tone} from '../sound.ts'
import {after, context, motion, now, unit, width} from '../stage.ts'
import {say} from '../voice.ts'
import {drive, siren} from './driving.ts'
import {field, type Road, type Scene} from './field.ts'
import type {Jet} from './fire.ts'
import {plan} from './plan.ts'
import {bake, isTangled, link, slopeOn, spotOn} from './roads.ts'
import {nextStory} from './scene.ts'
import {youngAnimals} from './stories.ts'
import {repave} from './surface.ts'
import {roadItems, vehicles, type VehicleKind} from './vehicles.ts'

const headingTo = (from: Point, to: Point): number => Math.atan2(to[1] - from[1], to[0] - from[0])

const aheadOf = (from: Point, to: Point): Point => {
  const heading = headingTo(from, to)
  return [from[0] + Math.cos(heading) * 96 * unit, from[1] + Math.sin(heading) * 70 * unit]
}

const drawTrail = (scene: Scene): void => {
  const stops: Point[] = [...scene.items.map((item): Point => [item.x, item.y - 8 * unit]), scene.target]
  stops.unshift(aheadOf(scene.start, stops[0]))
  context.globalAlpha = 0.6 * Math.min(1, now - scene.since)
  context.setLineDash([3 * unit, 20 * unit])
  context.lineDashOffset = -now * 22 * motion
  for (let i = 1; i < stops.length; i++) {
    segment('#fff', 8 * unit, ...stops[i - 1], ...stops[i])
  }
  context.setLineDash([])
  context.globalAlpha = 1
}

const drawGoal = (scene: Scene, since: number): void => {
  const grown = pop((now - scene.since) * 2)
  context.save()
  context.translate(scene.x, scene.y)
  context.scale(grown, grown)
  context.translate(-scene.x, -scene.y)
  scene.story.draw(scene, scene.x, scene.y, since)
  context.restore()
}

const drawItems = (scene: Scene): void => {
  for (const item of scene.items) {
    const left = item.takenAt ? 1 - (now - item.takenAt) * 3 : 1
    if (left > 0) {
      scene.story.drawItem?.(item, Math.max(0.01, pop((now - item.since) * 2.5) * left) * unit)
    }
  }
}

const driveStoryCar = ({car}: Scene, seconds: number): boolean => {
  const road = car.road
  if (!road) {
    return false
  }
  car.isLive = road.isLive
  if (!road.length) {
    return false
  }
  const isThere = drive(car, road, seconds)
  car.at = spotOn(car.road!, car.position)
  return isThere
}

const takeItems = ({car, items, story}: Scene): void => {
  for (const item of items) {
    if (item.takenAt || distance([item.x, item.y - 16 * unit], car.at) >= 92 * unit || !car.road) {
      continue
    }
    item.takenAt = now
    car.ateAt = now
    car.loaded++
    blop()
    tone(notes[3 + car.loaded], 0.3, 0.07, 'triangle')
    if (story.isEaten) {
      tone(170, 0.3, 0.09, 'sawtooth', 80)
    }
    puff(item.x, item.y - 20 * unit, '#ffd23f', 9)
    if (car.goal?.item === item) {
      car.goal = null
    }
    plan()
  }
}

const finishStory = (scene: Scene): void => {
  scene.doneAt = now
  after(0.5, tada)
  after(0.7, () => say(translate(`story.${scene.story.name}.thanks`), 1.45))
}

const helpFriend = (scene: Scene, isThere: boolean, seconds: number): Jet[] => {
  const {car, story} = scene
  const jets: Jet[] = []
  if (isThere && car.goal?.isEnd) {
    scene.help = Math.min(1, scene.help + seconds / story.seconds)
    if (story.hasFire && field.fire && !field.fire.outAt) {
      jets.push({car, from: car.at})
    } else if (scene.help >= 1 && !scene.doneAt) {
      tada()
      finishStory(scene)
      puff(scene.x, scene.y - 80 * unit, '#ffd23f', 14)
      puff(scene.x, scene.y - 80 * unit, '#fff', 10)
    }
  }
  if (story.hasFire && field.fire?.outAt && !scene.doneAt) {
    scene.help = 1
    finishStory(scene)
  }
  return jets
}

const onRoof =
  (name: Phrase) =>
  (index: number): void =>
    icon(name, -36 + index * 22, -98 - (index % 2) * 7, 34, index % 2 ? 0.15 : -0.15)

const cargo: Partial<Record<VehicleKind, (index: number) => void>> = {
  hedgehog: onRoof('mushroom'),
  train: onRoof('present'),
  boat: onRoof('star'),
  ufo: onRoof('star'),
  crane: index => at(-52 + index * 24, -46, 0, 0.75, () => roadItems.crane[index % 3]()),
  tractor: index => at(-52 + index * 24, -84, 0.7, 1, () => icon('carrot', 0, 0, 34))
}

const drawStoryCar = ({car, help}: Scene, hop: number, bite: number): void => {
  const isOnRoad = car.road !== null
  const angle = car.road?.length ? slopeOn(car.road, car.position) : 0
  const grown = pop((now - car.since) * 2)
  const size = unit * 1.12 * grown
  context.save()
  context.translate(...car.at)
  context.rotate(angle)
  context.scale(size, size * (isOnRoad ? car.shownUpright : 1))
  if (!isOnRoad) {
    oval('#2a1b3d30', 0, 0, 72, 9)
  }
  context.translate(0, -(isOnRoad ? 9 : 0) - hop - (isOnRoad ? (1 - Math.abs(car.shownUpright)) * 50 : 0))
  context.scale((isOnRoad ? car.direction : car.facing) * (1 + bite * 0.06), 1 - bite * 0.06)
  vehicles[car.kind](isOnRoad ? (car.position / unit / 13) * car.direction : 0, bite)
  const drawLoad = help ? undefined : cargo[car.kind]
  for (let i = 0; drawLoad && i < car.loaded; i++) {
    drawLoad(i)
  }
  context.restore()
}

const drawPassengers = ({car, items}: Scene): void =>
  items
    .filter(item => item.takenAt)
    .forEach((item, i) =>
      icon(
        youngAnimals[(item.index + item.offset) % 6],
        car.at[0] + (i - 1.5) * 28 * unit,
        car.at[1] - (104 + Math.abs(Math.sin(now * 5 + i)) * 8) * unit,
        40 * unit
      )
    )

const drawRipple = ([x, y]: Point, share: number, radius: number, thickness: number): void => {
  context.globalAlpha = 1 - share
  context.beginPath()
  context.arc(x, y, radius * unit, 0, fullTurn)
  context.strokeStyle = '#fff'
  context.lineWidth = thickness * unit
  context.stroke()
  context.globalAlpha = 1
}

const drawTarget = ({items, target}: Scene): void => {
  const isReady = items.every(item => item.takenAt)
  const share = (now * 0.8) % 1
  context.globalAlpha = isReady ? 1 : 0.45
  oval('#fff', ...target, 25 * unit)
  oval('#e03131', ...target, 18 * unit)
  oval('#fff', ...target, 11 * unit)
  oval('#e03131', ...target, 5 * unit)
  if (isReady) {
    drawRipple(target, share, 26 + share * 26, 6)
  }
  context.globalAlpha = 1
}

const drawNudge = ({car, items, target}: Scene): void => {
  const share = (now * 0.9) % 1
  const next = items.find(item => !item.takenAt)
  const place = aheadOf([car.at[0], car.at[1] - 6 * unit], next ? [next.x, next.y - 8 * unit] : target)
  drawRipple(place, share, 8 + share * 22, 5)
  oval('#fff', ...place, 8 * unit)
}

export const drawTask = (scene: Scene, seconds: number): Jet[] => {
  const {car, story} = scene
  const since = scene.doneAt ? now - scene.doneAt : 0
  if (story.count && !scene.doneAt) {
    drawTrail(scene)
  }
  if (!story.isInFront) {
    drawGoal(scene, since)
  }
  drawItems(scene)
  const isThere = driveStoryCar(scene, seconds)
  car.shownUpright += (car.upright - car.shownUpright) * Math.min(1, seconds * 9)
  const bite = Math.max(0, 1 - (now - car.ateAt) * 2.4)
  const isWaiting = !car.road || car.idleSince > 0
  const dance = scene.doneAt ? Math.abs(Math.sin(since * 6)) * 26 * Math.max(0, 1 - since * 0.4) : 0
  const hop = isWaiting && !scene.doneAt ? Math.max(0, Math.sin(now * 2.4) - 0.75) * 46 * motion : dance
  takeItems(scene)
  const jets = helpFriend(scene, isThere, seconds)
  drawStoryCar(scene, hop, bite)
  if (story.hasPassengers && !scene.help) {
    drawPassengers(scene)
  }
  if (story.isInFront) {
    drawGoal(scene, since)
  }
  if (!scene.doneAt && !isThere) {
    drawTarget(scene)
  }
  if (isWaiting && !scene.doneAt) {
    drawNudge(scene)
  }
  if (scene.doneAt && since > 4.2) {
    nextStory()
  }
  return jets
}

export const attach = (road: Road, {car}: Scene): void => {
  road.raw.unshift([...car.at])
  if (!car.road) {
    car.since = now - 9
  }
  car.road = road
  car.position = 0
  car.direction = 1
  car.upright = 0
  car.idleSince = 0
  car.goal = null
  car.leg = null
  car.turnedAt = now
  if (car.kind === 'fire' || car.kind === 'ambulance') {
    siren()
  } else {
    tone(330, 0.2, 0.05, 'square')
  }
}

const isUseful = (raw: readonly Point[], scene: Scene): boolean =>
  scene.goals.some(goal => gapTo(raw, goal) < 125 * unit) ||
  scene.items.some(item => !item.takenAt && gapTo(raw, [item.x, item.y - 16 * unit]) < 84 * unit)

const attachIfNear = (road: Road, scene: Scene): void => {
  const {car} = scene
  const {raw} = road
  if (car.road === road || scene.doneAt || (car.road && !car.idleSince)) {
    return
  }
  const fromStart = distance(raw[0], car.at)
  const fromEnd = distance(raw.at(-1)!, car.at)
  if (Math.min(fromStart, fromEnd) >= (car.road || !isUseful(raw, scene) ? 130 * unit : width * 0.4)) {
    return
  }
  if (fromEnd < fromStart) {
    raw.reverse()
  }
  attach(road, scene)
}

const turnToFlowers = (road: Road): void => {
  field.roads.splice(field.roads.indexOf(road), 1)
  for (let i = 0; i < 5; i++) {
    const [x, y] = pickOne(road.raw)
    field.flowers.push({x, y: y + 20 * unit, since: now + i * 0.08, colour: pickOne(palette)[0], size: 1.3})
  }
  blop()
}

const missedPlace = (road: Road, scene: Scene): Point | null => {
  const tip = road.raw.at(-1)!
  const isReached = (place: Point) =>
    gapTo(road.points, place) < 84 * unit || (place === scene.target && scene.goals.some(goal => gapTo(road.points, goal) < 110 * unit))
  const places = scene.items.filter(item => !item.takenAt).map((item): Point => [item.x, item.y - 10 * unit])
  let missed = null
  let nearest = 215 * unit
  for (const place of [...places, scene.target]) {
    const gap = distance(tip, place)
    if (gap < nearest && !isReached(place)) {
      nearest = gap
      missed = place
    }
  }
  return missed
}

const extendTo = (road: Road, place: Point): void => {
  const tip = road.raw.at(-1)!
  for (let i = 1; i <= 8; i++) {
    road.raw.push([tip[0] + ((place[0] - tip[0]) * i) / 8, tip[1] + ((place[1] - tip[1]) * i) / 8])
  }
  bake(road)
}

export const finishRoad = (road: Road, scene: Scene): void => {
  attachIfNear(road, scene)
  bake(road)
  if (scene.car.road !== road && (road.length < 90 * unit || isTangled(road))) {
    turnToFlowers(road)
    return
  }
  const missed = scene.doneAt || isTangled(road) ? null : missedPlace(road, scene)
  if (missed) {
    extendTo(road, missed)
  }
  link(road)
  repave()
  plan()
}
