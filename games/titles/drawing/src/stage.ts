import {clamp, type Point} from './geometry.ts'

export let context: CanvasRenderingContext2D
export let width = 0
export let height = 0
export let density = 1
export let unit = 1
export let now = 0
export let sinceOpened = 0
export let gaze: Point = [0, 0]
export let motion = 1

interface Task {
  readonly at: number
  readonly run: () => void
}

export interface Clock {
  now: number
  tasks: Task[]
}

export const newClock = (): Clock => ({now: 0, tasks: []})
let clock = newClock()

export const setStage = (on: CanvasRenderingContext2D, isStill: boolean): void => {
  context = on
  motion = isStill ? 0 : 1
  width = height = 0
}

export const resizeStage = (wide: number, high: number, pixelsPerPoint: number): void => {
  width = wide
  height = high
  density = Math.min(2, pixelsPerPoint || 1)
  unit = clamp(Math.min(width, height) / 760, 0.55, 1.25)
  gaze = [width / 2, height / 2]
}

export const goBy = (other: Clock): void => {
  clock = other
  now = clock.now
}

export const after = (seconds: number, run: () => void): void => void clock.tasks.push({at: now + seconds, run})

export const passTime = (seconds: number): void => {
  sinceOpened += seconds
  now = clock.now += seconds
  const due = clock.tasks.filter(({at}) => at <= now)
  clock.tasks = clock.tasks.filter(({at}) => at > now)
  due.forEach(({run}) => run())
}

export const lookAt = (point: Point): void => {
  gaze = point
}

export const newLayer = (wide = width * density, high = height * density): CanvasRenderingContext2D => {
  const layer = context.canvas.ownerDocument.createElement('canvas')
  layer.width = wide
  layer.height = high
  return layer.getContext('2d')!
}
