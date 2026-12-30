import type {Bounds, Point} from '../geometry.ts'
import type {Colours} from '../pen.ts'
import type {Idea} from './ideas.ts'
import type {MonsterName} from './monster-names.ts'
import type {Outline} from './outline.ts'
import type {Reading, Stroke} from './reading.ts'

export type WishPart = 'eyes' | 'legs' | 'smile' | 'hair' | 'balloon'

export interface OwnEye {
  readonly at: Point
  readonly since: number
}

export interface OwnLine {
  readonly points: Point[]
  readonly path: Path2D
  readonly since: number
}

export interface OwnBalloon {
  readonly x: number
  readonly y: number
  readonly radius: number
  readonly since: number
}

export interface Wish {
  readonly part: WishPart
  readonly count: number
}

export interface Monster {
  readonly eyes: OwnEye[]
  readonly legs: OwnLine[]
  readonly smile: OwnLine[]
  readonly hair: OwnLine[]
  readonly balloon: OwnBalloon[]
  wish: Wish | null
  wishesMet: number
  askAt: number
  isAskedAgain: boolean
  isDone: boolean
  runAt: number
}

export interface Figure {
  strokes: Stroke[]
  readonly isExample: boolean
  readonly isForced: boolean
  readonly isLinked: boolean
  colours: Colours | null
  endedAt: number
  since: number
  patience: number
  isClean: boolean
  isSticks: boolean
  isSharp: boolean
  isTold: boolean
  told: string
  reading: Reading | null
  outline: Outline | null
  paths: Path2D[]
  body: Path2D | null
  idea: Idea | null
  deck: Idea[]
  traits: number[]
  name: MonsterName
  pitch: number
  monster: Monster | null
  joyAt: number
}

export const newFigure = (
  strokes: Stroke[],
  known: Partial<Pick<Figure, 'colours' | 'isExample' | 'isForced' | 'isLinked'>> = {}
): Figure => ({
  strokes,
  isExample: false,
  isForced: false,
  isLinked: false,
  colours: null,
  endedAt: 0,
  since: 0,
  patience: 0,
  isClean: false,
  isSticks: false,
  isSharp: false,
  isTold: false,
  told: '',
  reading: null,
  outline: null,
  paths: [],
  body: null,
  idea: null,
  deck: [],
  traits: [],
  name: [0, 0],
  pitch: 1,
  monster: null,
  joyAt: -9,
  ...known
})

export const placeOf = (figure: Figure): Pick<Bounds, 'left' | 'right' | 'top' | 'bottom'> | null =>
  figure.outline ?? figure.reading?.all ?? null
