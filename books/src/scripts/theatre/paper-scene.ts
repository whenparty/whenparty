// Stryker disable all: it draws or sounds, which a person checks
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  type Texture
} from 'three'
import {type Play, poseAt, rehearse, type Role, scrolledAt} from './acting.ts'
import {clamp, smooth} from './maths.ts'
import {pageDepth, pagesColour, pageWidth} from './paper-book.ts'
import {cutOut, paper, standingSheet, standUp} from './paper.ts'
import type {Pictures} from './pictures.ts'
import type {SceneDefinition} from './tale.ts'
import type {SpreadPlan} from './timeline.ts'

const overshoot = (share: number): number => 1 + 2.2 * (share - 1) ** 3 + 1.2 * (share - 1) ** 2
const barelyUp = 0.03
const riseSeconds = 0.65
const figureLift = 0.32
const flakeCount = 70
const snowColumn = 4.7
const pendants = [
  [-2.9, 3.75, 0.62],
  [0.3, 4.1, 0.62],
  [4.1, 2.9, 0.5]
] as const

export type SceneMoment = {second: number; age: number; fold: number; wingsShut: number}
type Rise = (delay: number, seconds?: number) => number
type Part = (moment: SceneMoment, rise: Rise, folding: number) => void

type Figure = {
  role: Role
  group: Group
  sheet: Mesh<PlaneGeometry, MeshLambertMaterial>
  rod: Mesh | undefined
  halo: Mesh<PlaneGeometry, MeshBasicMaterial> | undefined
  depthStep: number
  arrivedAt: number | undefined
  picture: string | undefined
}

const raise = (sheet: Object3D, up: number, width: number, height: number): void => {
  sheet.scale.set(width, Math.max(0.001, height * clamp(up, 0.02, 1.2)), 1)
  sheet.rotation.x = -(1 - Math.min(1, up)) * 1.25
  sheet.visible = up > barelyUp
}

const lyingSheet = (map: Texture, width: number, depth: number): Mesh<PlaneGeometry, MeshLambertMaterial> => {
  const sheet = new Mesh(new PlaneGeometry(width, depth), new MeshLambertMaterial({map}))
  sheet.rotation.x = -Math.PI / 2
  sheet.receiveShadow = true
  return sheet
}

const flakeSeed = (index: number, step: number): number => (index * step) % 1

export class PaperScene {
  readonly group = new Group()
  readonly play: Play
  readonly wide: boolean

  readonly #plan: SpreadPlan
  readonly #pictures: Pictures
  readonly #binding: MeshLambertMaterial
  readonly #parts: Part[] = []
  readonly #figures: Figure[]

  constructor(definition: SceneDefinition, plan: SpreadPlan, pictures: Pictures, binding: MeshLambertMaterial, calm: boolean) {
    this.wide = !!definition.wide
    this.play = rehearse(definition, plan, calm)
    this.#plan = plan
    this.#pictures = pictures
    this.#binding = binding
    this.#addBackdrop(paper.sky(definition.sky), {x: 0, z: -2.45, width: 11, height: 5.26, delay: 0, seconds: 0.8})
    if (definition.sky === 'wood') this.#addFloor()
    else this.#addOutdoors(definition, calm)
    if (this.wide) this.#addWings()
    this.#figures = this.play.roles.map((role, index) => this.#addFigure(role, (index + 1) * 0.004))
  }

  place(moment: SceneMoment): void {
    const folding = 1 - smooth(clamp(moment.fold))
    const rise: Rise = (delay, seconds = riseSeconds) => overshoot(clamp((moment.age - this.#plan.riseDelay - delay) / seconds)) * folding
    this.group.visible = moment.fold < 1 || (this.wide && moment.wingsShut < 1)
    for (const part of this.#parts) part(moment, rise, folding)
    for (const figure of this.#figures) this.#placeFigure(figure, moment, rise, folding)
  }

  dispose(): void {
    this.group.traverse(object => {
      if (!(object instanceof Mesh || object instanceof Points)) return
      if (object.geometry !== standingSheet) object.geometry.dispose()
      if (object.material !== this.#binding) (object.material as MeshLambertMaterial).dispose()
    })
  }

  #addBackdrop(
    map: Texture,
    {x, z, width, height, delay, seconds}: {x: number; z: number; width: number; height: number; delay: number; seconds?: number}
  ): Mesh {
    const sheet = standUp(map, width, height)
    sheet.position.set(x, 0, z)
    this.group.add(sheet)
    this.#parts.push((_, rise) => raise(sheet, rise(delay, seconds), width, height))
    return sheet
  }

  #addFloor(): void {
    const floor = lyingSheet(paper.floor(), 10.9, 5.3)
    floor.position.set(0, 0.015, 0.2)
    this.group.add(floor)
    this.#parts.push((_, __, folding) => (floor.visible = folding > 0.5))
  }

  #addOutdoors(definition: SceneDefinition, calm: boolean): void {
    this.#addBackdrop(paper.farHill(), {x: 0, z: -2.05, width: 10.9, height: 1.75, delay: 0.15})
    this.#addBackdrop(paper.middleHill(), {x: 0, z: -1.3, width: 10.9, height: 0.75, delay: 0.25})
    this.#addBackdrop(paper.nearHill(), {x: 0, z: 2.75, width: 11, height: 0.5, delay: 0.5})
    pendants.forEach(([x, y, size], index) => this.#addPendant(x, y, size, index, calm))
    this.#addOrb(definition.sky === 'night')
    if (!calm) this.#addSnow(definition.items.some(actor => actor.frame))
  }

  #addPendant(x: number, y: number, size: number, index: number, calm: boolean): void {
    const pendant = new Group()
    const flake = standUp(paper.snowflake(), size, size)
    flake.position.y = -size
    const threadLength = 5.05 - y
    const thread = new Mesh(new BoxGeometry(0.018, threadLength, 0.018), new MeshLambertMaterial({color: '#fff'}))
    thread.position.y = threadLength / 2
    pendant.add(flake, thread)
    pendant.position.set(x, y, -1.75)
    this.group.add(pendant)
    this.#parts.push(({second}, rise) => {
      const up = rise(0.6 + index * 0.1)
      pendant.scale.setScalar(Math.max(0.001, up))
      pendant.visible = up > barelyUp
      pendant.rotation.z = calm ? 0 : Math.sin(second * 1.1 + index * 2) * 0.05
    })
  }

  #addOrb(night: boolean): void {
    const size = 1.05
    const orb = standUp(night ? paper.moon() : paper.sun(), size, size)
    orb.position.set(night ? 3.3 : -3.9, 3.35, -2.3)
    this.group.add(orb)
    this.#parts.push((_, rise) => {
      const up = rise(0.7)
      orb.scale.set(size * up + 0.001, size * up + 0.001, 1)
      orb.visible = up > barelyUp
    })
  }

  #addSnow(behindGlass: boolean): void {
    const positions = new BufferAttribute(new Float32Array(flakeCount * 3), 3)
    for (let flake = 0; flake < flakeCount; flake++) {
      const depth = flakeSeed(flake, 0.283)
      positions.setZ(flake, behindGlass ? -1.9 + depth * 0.8 : depth * 4 - 1.8)
    }
    const snow = new Points(
      new BufferGeometry().setAttribute('position', positions),
      new PointsMaterial({map: paper.dot(), size: 0.085, alphaTest: 0.5, color: '#fff'})
    )
    snow.frustumCulled = false
    this.group.add(snow)
    this.#parts.push(({second, age}, _, folding) => {
      snow.visible = folding > 0.9 && age > 0.6
      if (!snow.visible) return
      for (let flake = 0; flake < flakeCount; flake++) {
        const speed = 0.35 + (flake % 7) * 0.05
        positions.setX(flake, (flakeSeed(flake, 0.731) - 0.5) * 8.6 + Math.sin(second * 0.8 + flake) * 0.18)
        positions.setY(flake, snowColumn - ((flake * 1.37 + second * speed) % snowColumn))
      }
      positions.needsUpdate = true
    })
  }

  #addWings(): void {
    for (const side of [-1, 1]) {
      const wing = new Group()
      wing.position.set(side * pageWidth, -0.02, 0)
      const page = new Mesh(new BoxGeometry(pageWidth, 0.09, pageDepth - 0.1), new MeshLambertMaterial({color: pagesColour}))
      page.position.set((side * pageWidth) / 2, -0.03, 0.2)
      const board = new Mesh(new BoxGeometry(pageWidth + 0.12, 0.06, pageDepth + 0.25), this.#binding)
      board.position.set((side * pageWidth) / 2, -0.11, 0.2)
      page.receiveShadow = board.receiveShadow = page.castShadow = true
      wing.add(page, board)
      this.group.add(wing)
      this.#parts.push(({age, wingsShut}) => {
        const unfolded = smooth(clamp(age / 0.95)) * (1 - wingsShut)
        wing.rotation.z = side * Math.PI * (1 - unfolded) * 0.998
      })
      this.#addBackdrop(paper.wing(), {x: side * 8.45, z: -2.3, width: 5.75, height: 4.5, delay: 0.1, seconds: 0.8}).rotation.y =
        -side * 0.12
      this.#addBackdrop(paper.middleHill(), {x: side * 8.5, z: -1.35, width: 5.7, height: 0.75, delay: 0.3})
    }
    this.#addRoad()
  }

  #addRoad(): void {
    const map = paper.road()
    const road = lyingSheet(map, 22.4, 1.7)
    road.position.set(0, 0.045, 0.75)
    map.repeat.set(3.2, 1)
    this.group.add(road)
    this.#parts.push(({second, age}, _, folding) => {
      road.visible = folding > 0.5 && age > this.#plan.riseDelay
      map.offset.x = scrolledAt(this.play, second) * 0.17
    })
  }

  #addFigure(role: Role, depthStep: number): Figure {
    const {actor} = role
    const group = new Group()
    const sheet = new Mesh(standingSheet, cutOut(actor.frame ? paper.cab() : null))
    sheet.castShadow = sheet.receiveShadow = true
    group.add(sheet)
    this.group.add(group)
    const glows = !!actor.glow || actor.k?.some(([, changes]) => changes.glow)
    return {
      role,
      group,
      sheet,
      rod: actor.stick && !actor.p ? this.#addStick(role) : undefined,
      halo: glows ? this.#addHalo(group) : undefined,
      depthStep,
      arrivedAt: actor.frame ? 0 : undefined,
      picture: undefined
    }
  }

  #addStick({actor}: Role): Mesh {
    const rod = new Mesh(new CylinderGeometry(0.045, 0.045, 1, 8).translate(0, 0.5, 0), new MeshLambertMaterial({color: '#e0ad6d'}))
    rod.castShadow = true
    const stops = [actor.x, ...(actor.k ?? []).flatMap(([, {x}]) => (x === undefined ? [] : [x]))].map(x => clamp(x, -5, 5))
    const start = Math.min(...stops) - 0.2
    const end = Math.max(...stops) + 0.2
    const slot = new Mesh(new BoxGeometry(end - start, 0.012, 0.09), new MeshLambertMaterial({color: '#8d86b8'}))
    slot.position.set((start + end) / 2, 0.012, actor.z)
    this.group.add(rod, slot)
    this.#parts.push(({age}, _, folding) => (slot.visible = folding > 0.3 && age > 0.2))
    return rod
  }

  #addHalo(group: Group): Mesh<PlaneGeometry, MeshBasicMaterial> {
    const halo = new Mesh(
      standingSheet,
      new MeshBasicMaterial({map: paper.halo(), transparent: true, depthWrite: false, blending: AdditiveBlending})
    )
    halo.position.z = -0.06
    group.add(halo)
    return halo
  }

  #placeFigure(figure: Figure, {second, age}: SceneMoment, rise: Rise, folding: number): void {
    const {role, group, sheet, rod, halo} = figure
    const {actor} = role
    const pose = poseAt(this.play, role, second)
    if (pose.picture !== undefined && pose.picture !== figure.picture) this.#changePicture(figure, pose.picture, age)
    const picture = figure.picture === undefined ? undefined : this.#pictures.get(figure.picture)
    const aspect = actor.w ? actor.w / actor.h : (picture?.aspect ?? 1)
    const late = Math.max(0.3 + (pose.z + 2) * 0.12, (figure.arrivedAt ?? Infinity) - this.#plan.riseDelay)
    const up = figure.arrivedAt === undefined ? 0 : rise(late) * pose.v
    const lift = pose.stick ? figureLift : 0
    const pivot = role.spins ? 0.5 : 0
    group.visible = up > (actor.roll ? 0.3 : barelyUp)
    group.position.set(
      pose.x - pivot * pose.h * Math.sin(pose.r),
      pose.y + lift + pivot * pose.h * (1 - Math.cos(pose.r)),
      pose.z + figure.depthStep
    )
    group.rotation.set(-(1 - clamp(up)) * 1.2, 0, -pose.r)
    const facing = Math.abs(pose.fx) < 0.08 ? 0.08 : pose.fx
    sheet.scale.set(pose.h * aspect * facing * pose.flip * clamp(up * 1.4), pose.h * Math.max(0.02, up), 1)
    if (rod) {
      rod.visible = pose.stick && group.visible
      rod.position.set(pose.x, -0.05, pose.z - 0.05)
      rod.scale.y = Math.max(0.05, (pose.y + lift + pose.h * 0.22) * clamp(up))
    }
    if (halo) {
      halo.visible = pose.glow > 0.02 && folding > 0.9
      halo.scale.set(pose.h * 1.3, pose.h * 1.25, 1)
      halo.position.y = -pose.h * 0.1
      halo.material.opacity = pose.glow * (0.3 + (this.play.calm ? 0 : 0.1 * Math.sin(second * 3)))
    }
  }

  #changePicture(figure: Figure, name: string, age: number): void {
    const picture = this.#pictures.get(name)
    if (!picture) return
    figure.picture = name
    figure.arrivedAt ??= age > this.#plan.riseDelay + 0.3 ? age : 0
    const {material} = figure.sheet
    if (!material.map) material.needsUpdate = true
    material.map = picture.texture
  }
}
