export type State = 'untried' | 'simple' | 'whole'
export type Event = 'openedOnQuickDevice' | 'openedOnSlowDevice' | 'quickFrames' | 'slowFrames'
type Risk = 'the buttons do not answer while a frame is drawn' | 'the picture stays simple on a quick device' | 'the book jerks'
type Outcome = 'simple' | 'whole' | 'whole with more samples' | 'whole with fewer samples'

export type Cell = {readonly risk: Risk; readonly outcome: Outcome} | {readonly impossible: string}

const freezes = 'the buttons do not answer while a frame is drawn'
const staysSimple = 'the picture stays simple on a quick device'
const jerks = 'the book jerks'
const isShut = {impossible: 'a book that was never opened draws no frame'} as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  untried: {
    openedOnQuickDevice: {risk: staysSimple, outcome: 'whole'},
    openedOnSlowDevice: {risk: freezes, outcome: 'simple'},
    quickFrames: isShut,
    slowFrames: isShut
  },
  simple: {
    openedOnQuickDevice: {risk: staysSimple, outcome: 'whole'},
    openedOnSlowDevice: {risk: freezes, outcome: 'simple'},
    quickFrames: {risk: freezes, outcome: 'simple'},
    slowFrames: {risk: freezes, outcome: 'simple'}
  },
  whole: {
    openedOnQuickDevice: {risk: staysSimple, outcome: 'whole'},
    openedOnSlowDevice: {risk: staysSimple, outcome: 'whole'},
    quickFrames: {risk: jerks, outcome: 'whole with more samples'},
    slowFrames: {risk: jerks, outcome: 'whole with fewer samples'}
  }
}
