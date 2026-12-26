import {clamp, mix} from '../theatre/maths.ts'

export const pageWidth = 3
export const pageHeight = 2

const cameraLeadsVoiceBy = 1.7
export const flightSeconds = 2.8
const pagesInSight = 10.5
const pagesBehind = 2.7
const degree = Math.PI / 180

const slopes: readonly (readonly [pagesAhead: number, degrees: number])[] = [
  [-4, 80],
  [-2, 74],
  [-1, 60],
  [0, 24],
  [1, 20.5],
  [2, 17.5],
  [3, 14.5],
  [5, 11],
  [9, 8]
]

export type Folds = {
  readonly angles: readonly number[]
  readonly feet: readonly number[]
  ridge(page: number): number
}

export const ease = (share: number): number => share ** 3 * (share * (6 * share - 15) + 10)

export const startOf = (turns: readonly number[], page: number): number => (page === 0 ? 0 : turns[page]! - cameraLeadsVoiceBy)

export const pageAt = (turns: readonly number[], second: number): number => turns.findLastIndex((_, page) => startOf(turns, page) <= second)

export const placeAt = (turns: readonly number[], second: number, calm: boolean): number => {
  if (calm) return pageAt(turns, second)
  return turns.reduce((place, _, page) => (page === 0 ? place : place + ease(clamp((second - startOf(turns, page)) / flightSeconds))), 0)
}

const angleOf = (pagesAhead: number): number => {
  const next = slopes.findIndex(([ahead]) => pagesAhead <= ahead)
  if (next === 0) return slopes[0]![1] * degree
  if (next < 0) return slopes.at(-1)![1] * degree
  const [before, steeper] = slopes[next - 1]!
  const [after, flatter] = slopes[next]!
  return mix(steeper, flatter, (pagesAhead - before) / (after - before)) * degree
}

export const foldsAt = (place: number, count: number): Folds => {
  const angles = Array.from({length: count}, (_, page) => angleOf(page - place))
  const feet = Array.from({length: count + 1}, () => 0)
  for (let page = count - 1; page >= 0; page--) feet[page] = feet[page + 1]! + 2 * pageHeight * Math.sin(angles[page]!)
  return {
    angles,
    feet,
    ridge: page => (page < 0 ? feet[0]! + 0.35 : feet[page]! - pageHeight * Math.sin(angles[page]!))
  }
}

export const risenAt = (pagesAhead: number): number => (pagesAhead <= -pagesBehind ? 0 : ease(clamp(pagesInSight - pagesAhead)))
