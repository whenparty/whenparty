import {PerspectiveCamera, Vector3} from 'three'
import {poseAt, valueAt} from './acting.ts'
import {clamp, mix, smooth} from './maths.ts'
import {cornersOf, coverDepth} from './paper-book.ts'
import type {PaperScene} from './paper-scene.ts'
import type {Show} from './show.ts'

const middleHeight = 1.95
const closedCentre = 2.95
const lift = 30
const margin = 12
const textWidth = 240
const narrowestBeside = 560
const highestBeside = 500
const widestPhone = 480
const textRise = 24

export type Frame = {left: number; top: number; width: number; height: number}
type Size = {width: number; height: number}

export const roomForText = ({width, height}: Size): {beside: number; below: number} => ({
  beside: width >= narrowestBeside && height <= highestBeside ? textWidth : 0,
  below: width <= widestPhone && height > width ? textRise : 0
})

const approach = (from: number, to: number, seconds: number, speed: number): number => from + (to - from) * clamp(seconds * speed)

const smoothMax = (one: number, other: number): number => (one ** 12 + other ** 12) ** (1 / 12)

const distanceToSee = (
  points: Vector3[],
  target: Vector3,
  elevation: number,
  reachX: number,
  reachUp: number,
  reachDown: number
): number => {
  const towardsEye = new Vector3(0, Math.sin(elevation), Math.cos(elevation))
  const up = new Vector3(0, Math.cos(elevation), -Math.sin(elevation))
  return Math.max(
    ...points.map(point => {
      const {x} = point.sub(target)
      const height = point.dot(up)
      return point.dot(towardsEye) + Math.max(Math.abs(x) / reachX, height / reachUp, -height / reachDown)
    })
  )
}

export class Eye {
  readonly camera = new PerspectiveCamera(30, 1, 0.5, 260)
  light = 1
  pointer = 0
  reading = false
  #pointerSeen = 0
  #x = 0
  #y = middleHeight
  #zoom = 1
  #beside = 0
  #below = 0

  look(show: Show, scene: PaperScene | undefined, shelfPlace: Frame, screen: Size, seconds: number): void {
    const {width, height} = screen
    const aspect = width / height
    this.#followScene(show, scene, seconds)
    this.#makeRoom(screen, show.calm ? 1 : clamp(seconds * 5))
    const {opened, flight, afterword} = show
    const reach = Math.tan((this.camera.fov * Math.PI) / 360)
    const beside = this.#beside * opened
    const openDistance = Math.max((7 * height) / (width - beside), 4.15) / reach + 1.2
    const shutDistance = (Math.max(4.1 / aspect, 4.5) / reach) * mix(1, 1.55, afterword)
    const shelfDistance = (height * coverDepth) / (2 * reach * shelfPlace.height)
    const openTarget = this.#x
    const openPlace = this.#x + this.#pointerSeen * 1.6 * this.#zoom
    const targetX = mix(closedCentre, openTarget, opened)
    const placeX = mix(closedCentre, openPlace, opened)
    const elevation = mix(Math.PI / 2, mix(1.12, 0.27, opened), flight)
    const target = new Vector3(mix(closedCentre, targetX, flight), mix(0.42, mix(0, this.#y, opened), flight), mix(0.2, 0, flight))
    const shift = lift + this.#below * opened + afterword * height * 0.2
    const wholeBook = distanceToSee(
      cornersOf(opened),
      new Vector3(closedCentre * (1 - opened), target.y, target.z),
      elevation,
      reach * aspect * (1 - (beside + 2 * margin) / width),
      reach * (1 - (2 * (shift + margin)) / height),
      reach * (1 + (2 * (shift - margin)) / height)
    )
    const farDistance = smoothMax(mix(shutDistance, openDistance, opened), wholeBook) * mix(1, this.#zoom, opened)
    const distance = Math.exp(mix(Math.log(shelfDistance), Math.log(farDistance), flight))
    this.camera.aspect = aspect
    this.camera.up.set(0, Math.cos(elevation), -Math.sin(elevation))
    this.camera.position.set(
      target.x + (placeX - targetX) * flight,
      target.y - 0.2 * opened * flight + Math.sin(elevation) * distance,
      target.z + Math.cos(elevation) * distance
    )
    this.camera.lookAt(target)
    const shelfX = shelfPlace.left + shelfPlace.width / 2
    const shelfY = shelfPlace.top + shelfPlace.height / 2
    const right = mix(width / 2 - shelfX, beside / 2, flight)
    const down = mix(height / 2 - shelfY, shift, flight)
    this.camera.setViewOffset(width, height, right, down, width, height)
  }

  #makeRoom(screen: Size, share: number): void {
    const {beside, below} = this.reading ? roomForText(screen) : {beside: 0, below: 0}
    this.#beside = mix(this.#beside, beside, share)
    this.#below = mix(this.#below, below, share)
  }

  #followScene(show: Show, scene: PaperScene | undefined, seconds: number): void {
    let x = 0
    let y = middleHeight
    let zoom = 1
    let light = 1
    if (scene && show.spread) {
      const {second, fold} = show.spread
      const {camera, byId} = scene.play
      const away = smooth(clamp(fold))
      const followed = byId.get('followed')
      const follow = valueAt(camera, 'f', second)
      x = valueAt(camera, 'x', second) + (followed && follow ? poseAt(scene.play, followed, second).x * follow : 0)
      x = mix(x, 0, away)
      y = mix(valueAt(camera, 'y', second), middleHeight, away)
      zoom = mix(valueAt(camera, 'z', second), 1, away)
      light = mix(valueAt(scene.play.light, 'level', second), 1, away)
    }
    this.#pointerSeen = approach(this.#pointerSeen, show.calm ? 0 : this.pointer, seconds, 4)
    this.#x = approach(this.#x, x, seconds, 5)
    this.#y = approach(this.#y, y, seconds, 5)
    this.#zoom = approach(this.#zoom, zoom, seconds, 5)
    this.light = light
  }
}
