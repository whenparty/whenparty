import type {Shape} from '../emoji/icon.ts'
import type {Phrase} from '../language.ts'
import type {PictureKind} from './progress.ts'

export type Motion = (since: number) => readonly [right: number, down: number, turn: number, squeeze?: number]

export interface Picture {
  readonly name: Phrase
  readonly kind: PictureKind
  readonly isOwn: boolean
  readonly lines: readonly Shape[]
  readonly shapes: readonly Shape[]
  readonly move: Motion
  readonly drawDetails: (since: number) => void
}
