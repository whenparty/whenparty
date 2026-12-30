import {emojiPictures, type EmojiPicture} from '../emoji/icon.ts'
import {eye, smile} from '../pen.ts'
import {context} from '../stage.ts'
import {effects, motions} from './motions.ts'
import {ownPictures} from './own-pictures.ts'
import type {Picture} from './picture.ts'

export const emojiMargin = 5
export const emojiScale = 90 / 32

const drawEmojiFace = ([x, y, radius]: NonNullable<EmojiPicture['face']>): void => {
  const onSheet = (place: number) => emojiMargin + place * 0.9
  eye(onSheet(x) - radius * 1.25, onSheet(y), radius)
  eye(onSheet(x) + radius * 1.25, onSheet(y), radius)
  smile(onSheet(x), onSheet(y) + radius * 0.95, radius * 0.85)
}

const fromEmoji = ({face, kind, lines = [], move, name, shapes}: EmojiPicture): Picture => ({
  name,
  kind,
  isOwn: false,
  lines,
  shapes,
  move: motions[move],
  drawDetails: since => {
    if (face) {
      drawEmojiFace(face)
    }
    const alpha = context.globalAlpha
    effects[move]?.(since)
    context.globalAlpha = alpha
  }
})

export const pictures: readonly Picture[] = [...ownPictures, ...emojiPictures.map(fromEmoji)]
