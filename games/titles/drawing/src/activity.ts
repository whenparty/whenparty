import type {Point} from './geometry.ts'
import type {Phrase} from './language.ts'

export interface Finger {
  readonly points: Point[]
  readonly since: number
  isLine: boolean
  isPalm: boolean
}

export interface Touch {
  readonly begin?: () => void
  readonly move?: (point: Point) => void
  readonly lift: () => void
}

export interface Activity {
  readonly name: Extract<Phrase, 'road' | 'scribble' | 'paint'>
  readonly background: string
  readonly drawTile: () => void
  readonly open: () => void
  readonly close: () => void
  readonly resize: () => void
  readonly draw: (seconds: number) => void
  readonly clear: () => void
  readonly press: (finger: Finger) => Touch
}

export interface Shell {
  readonly page: Document
  readonly element: <Kind extends HTMLElement = HTMLButtonElement>(id: string) => Kind
  readonly endLines: () => void
}
