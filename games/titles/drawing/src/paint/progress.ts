import {shuffle} from '../chance.ts'

export type PictureKind = 'path' | 'shapes'

export interface Spot {
  readonly path: number
  isPainted: boolean
}

const longestGap = 2

export const paintedShare = (spots: readonly Spot[]): number => spots.filter(spot => spot.isPainted).length / spots.length

export const showsMissing = (share: number): boolean => share > 0.6

const hasLongGap = (spots: readonly Spot[]): boolean => {
  let gap = 0
  return spots.some(({isPainted, path}, i) => {
    gap = isPainted ? 0 : path === spots[i - 1]?.path ? gap + 1 : 1
    return gap > longestGap
  })
}

export const isPictureDone = (kind: PictureKind, spots: readonly Spot[]): boolean =>
  kind === 'shapes' ? paintedShare(spots) > 0.93 : paintedShare(spots) > 0.94 && !hasLongGap(spots)

const alternate = <Item>(one: Item[], other: Item[], isOtherFirst: boolean): Item[] => {
  const mixed: Item[] = []
  let isOthersTurn = isOtherFirst
  while (one.length || other.length) {
    const deck = (isOthersTurn && other.length) || !one.length ? other : one
    mixed.push(deck.pop()!)
    isOthersTurn = !isOthersTurn
  }
  return mixed
}

export const orderPictures = (
  pictures: readonly {readonly name: string; readonly kind: PictureKind}[],
  painted: readonly string[]
): number[] => {
  const shuffled = shuffle(pictures.map((_, index) => index))
  const isPainted = (index: number) => painted.includes(pictures[index].name)
  const mix = (indexes: number[]) => {
    const isPath = (index: number) => pictures[index].kind === 'path'
    return alternate(
      indexes.filter(isPath),
      indexes.filter(index => !isPath(index)),
      Math.random() < 0.5
    )
  }
  return [...mix(shuffled.filter(index => !isPainted(index))), ...mix(shuffled.filter(isPainted))]
}

export const rememberPainted = (painted: readonly string[], name: string, count: number): string[] => {
  const all = [...painted.filter(other => other !== name), name]
  return all.length >= count - 4 ? all.slice(-12) : all
}
