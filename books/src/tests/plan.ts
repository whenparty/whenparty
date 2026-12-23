import type {SpreadPlan} from '../scripts/theatre/timeline.ts'

export const frame = 0.05
export const pageSeconds = 20
const pages = 4
export const middle = 1
export const last = pages - 1

export const planOf = (turn?: number, riseDelay = 0): SpreadPlan[] =>
  Array.from({length: pages}, (_, page) => ({
    from: page * pageSeconds,
    to: (page + 1) * pageSeconds,
    turn: page === middle ? turn : undefined,
    lead: 0.9,
    riseDelay,
    text: '',
    words: [],
    sentences: []
  }))
