// Stryker disable all: it draws, which a person checks
import type {Phrase} from '../language.ts'
import {context} from '../stage.ts'
import pictures from './pictures.json' with {type: 'json'}

export type Shape = readonly [data: string, colour: string]

export interface EmojiPicture {
  readonly name: Phrase
  readonly move: 'sway' | 'swim' | 'fly' | 'hop' | 'drive' | 'spin'
  readonly kind: 'path' | 'shapes'
  readonly face?: readonly [x: number, y: number, eye: number]
  readonly lines?: readonly Shape[]
  readonly shapes: readonly Shape[]
}

export const emojiPictures = pictures as unknown as readonly EmojiPicture[]

const drawn = new Map<Phrase, [Path2D, string][]>()

const shapesOf = (name: Phrase): [Path2D, string][] => {
  const known = drawn.get(name)
  if (known) {
    return known
  }
  const picture = emojiPictures.find(({name: other}) => other === name)!
  const shapes = picture.shapes.map(([data, colour]): [Path2D, string] => [new Path2D(data), colour])
  drawn.set(name, shapes)
  return shapes
}

export const icon = (name: Phrase, x: number, y: number, size: number, rotation = 0, flip = 1): void => {
  context.save()
  context.translate(x, y)
  context.rotate(rotation)
  context.scale((size / 32) * flip, size / 32)
  context.translate(-16, -30.5)
  for (const [path, colour] of shapesOf(name)) {
    context.fillStyle = colour
    context.fill(path)
  }
  context.restore()
}
