import type {Point} from '../geometry.ts'
import type {Story} from './stories.ts'
import type {RoadVehicleKind, VehicleKind} from './vehicles.ts'

export interface Goal {
  readonly road: Road
  readonly position: number
  readonly reach?: number
  readonly item?: StoryItem
  readonly isEnd?: boolean
  readonly fire?: number
}

export interface Door {
  readonly position: number
  readonly to: Road
  readonly toPosition: number
  readonly isMiddle: boolean
}

export interface Car {
  kind: VehicleKind
  road: Road | null
  at: Point | null
  position: number
  direction: number
  upright: number
  shownUpright: number
  overturned: number
  speed: number
  restFor: number
  since: number
  isLive: boolean
  readonly isOnTask: boolean
  goal: Goal | null
  leg: Door | null
  turnedAt: number
  idleSince: number
  ateAt: number
  bumpedAt: number
  sprayedFor: number
  passed: readonly Road[]
}

export interface RoadItem {
  readonly position: number
  readonly kind: number
  readonly since: number
  takenAt: number
}

export interface Ring {
  readonly x: number
  readonly y: number
  readonly position: number
  readonly angle: number
}

export interface Road extends Car {
  kind: RoadVehicleKind
  readonly raw: Point[]
  points: Point[]
  length: number
  path: Path2D | null
  items: RoadItem[]
  rings: Ring[]
  isTangled: boolean | null
  isNearMiss: boolean
}

export interface StoryCar extends Car {
  readonly isOnTask: true
  at: Point
  loaded: number
  readonly facing: number
}

export interface StoryItem {
  readonly index: number
  readonly offset: number
  readonly since: number
  readonly x: number
  readonly y: number
  takenAt: number
}

export interface Scene {
  readonly story: Story
  readonly facing: number
  readonly since: number
  readonly x: number
  readonly y: number
  readonly start: Point
  readonly target: Point
  readonly goals: readonly Point[]
  readonly items: readonly StoryItem[]
  readonly car: StoryCar
  help: number
  doneAt: number
  isAsked: boolean
}

export interface Fire {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly since: number
  readonly isStory: boolean
  wet: number
  hopAt: number
  outAt: number
  colour: string
}

export interface Flower {
  readonly x: number
  readonly y: number
  readonly since: number
  readonly colour: string
  readonly size: number
}

export interface Junction {
  readonly road: Road
  readonly position: number
  readonly other: Road
  readonly otherPosition: number
  readonly isMiddle: boolean
}

export interface Crossing {
  readonly x: number
  readonly y: number
  readonly type: 'ring' | 'bridge'
  readonly over: Road
  readonly position: number
  path: Path2D | null
}

export interface Field {
  roads: Road[]
  flowers: Flower[]
  fire: Fire | null
  scene: Scene | null
  junctions: Junction[]
  crossings: Crossing[]
}

const newField = (): Field => ({roads: [], flowers: [], fire: null, scene: null, junctions: [], crossings: []})

export let isFreePlay = false
export let field = newField()
let otherField = newField()

export const resetFields = (): void => {
  isFreePlay = false
  field = newField()
  otherField = newField()
}

export const clearField = (): void => {
  field = newField()
}

export const storyField = (): Field => (isFreePlay ? otherField : field)
export const freeField = (): Field => (isFreePlay ? field : otherField)

export const clearStoryField = (): void => {
  if (isFreePlay) {
    otherField = newField()
  } else {
    field = newField()
  }
}

export const switchField = (): void => {
  isFreePlay = !isFreePlay
  ;[field, otherField] = [otherField, field]
}

export const newCar = <Kind extends VehicleKind>(kind: Kind, since: number) => ({
  kind,
  road: null,
  at: null,
  position: 0,
  direction: 1,
  upright: 0,
  shownUpright: 1,
  overturned: 0,
  speed: 0,
  restFor: 0,
  since,
  isLive: false,
  goal: null,
  leg: null,
  turnedAt: -9,
  idleSince: 0,
  ateAt: -9,
  bumpedAt: -9,
  sprayedFor: 0,
  passed: []
})
