// Stryker disable all: it draws, which a person checks
import {PerspectiveCamera, Vector3} from 'three'
import {clamp, mix} from '../theatre/maths.ts'
import type {Folds} from './folds.ts'
import {type Room, roomForEnd, roomToRead, type Size, viewFor} from './room.ts'

const distance = 7.6
const degree = Math.PI / 180
const elevation = 27 * degree

export class Gaze {
  readonly camera = new PerspectiveCamera(31, 1, 0.3, 80)
  readonly target = new Vector3()
  reading = false
  ended = false
  focus = distance
  #room: Room = roomToRead({width: 0, height: 0}, false)

  makeRoom(screen: Size, share: number, end = 0): void {
    const {beside, zoom, lift} = this.ended ? roomForEnd(screen, end) : roomToRead(screen, this.reading)
    this.#room = {
      beside: mix(this.#room.beside, beside, share),
      zoom: mix(this.#room.zoom, zoom, share),
      lift: mix(this.#room.lift, lift, share)
    }
  }

  look(place: number, folds: Folds, pages: number, second: number, sways: boolean, {width, height}: Size): number {
    const page = Math.floor(place)
    const share = place - page
    const ridge = mix(folds.ridge(page), folds.ridge(Math.min(page + 1, pages - 1)), share)
    const middle = Math.sin(Math.PI * share)
    const before = clamp(-place)
    const sway = sways ? 1 : 0
    const turned = (-6 + sway * 2.6 * Math.sin(second * 0.21 + 0.4) + 5 * middle * (page % 2 ? 1 : -1)) * degree
    const raised = elevation + 0.05 * middle + 0.03 * before
    const away = distance + 0.35 * middle + 0.2 * before - sway * 0.22 * Math.sin(second * 0.33)
    this.target.set(0, 0.9 - 0.3 * before + 0.12 * middle, ridge)
    const {camera} = this
    camera.position
      .set(Math.sin(turned) * Math.cos(raised), Math.sin(raised), Math.cos(turned) * Math.cos(raised))
      .multiplyScalar(away)
      .add(this.target)
    camera.lookAt(this.target)
    camera.aspect = width / height
    const {beside, zoom, lift} = this.#room
    camera.fov = viewFor((width - beside) / height)
    camera.zoom = zoom
    camera.setViewOffset(width, height, beside / 2, lift, width, height)
    camera.updateMatrixWorld()
    const sharp = new Vector3(0, 1, mix(ridge, folds.ridge(0), before) + 0.36).sub(camera.position)
    this.focus = sharp.dot(camera.getWorldDirection(new Vector3()))
    return ridge
  }
}
