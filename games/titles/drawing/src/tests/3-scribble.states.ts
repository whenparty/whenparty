type State = 'asking' | 'betweenWishes' | 'content' | 'gaveUp'

type Event = 'twoLinesOfTheWish' | 'lineFarAway' | 'tap' | 'aMinutePasses' | 'windowHidesAPart' | 'clearing'

export type Outcome = {
  readonly says: readonly ('its wish' | 'its name' | 'thanks' | 'the next wish')[]
  readonly newFigures: 0 | 1 | 2
  readonly isGone?: true
}

type Cell = {readonly ids: readonly string[]; readonly outcome: Outcome}

const silent = {says: [], newFigures: 0} as const
const ownFigure = {ids: ['3-6'], outcome: {says: [], newFigures: 1}} as const
const ownFigures = {ids: ['3-6'], outcome: {says: [], newFigures: 2}} as const
const saysName = {ids: ['3-9'], outcome: {says: ['its name'], newFigures: 0}} as const
const gone = {ids: ['3-1'], outcome: {says: [], newFigures: 0, isGone: true}} as const

export const monster: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  asking: {
    twoLinesOfTheWish: {ids: ['3-5'], outcome: {says: ['thanks', 'the next wish'], newFigures: 0}},
    lineFarAway: ownFigure,
    tap: {ids: ['3-9'], outcome: {says: ['its wish'], newFigures: 0}},
    aMinutePasses: {ids: ['3-5'], outcome: {says: ['its wish'], newFigures: 0}},
    windowHidesAPart: {ids: ['3-6'], outcome: silent},
    clearing: gone
  },
  betweenWishes: {
    twoLinesOfTheWish: ownFigures,
    lineFarAway: ownFigure,
    tap: {ids: ['3-5', '3-9'], outcome: {says: ['its name', 'the next wish'], newFigures: 0}},
    aMinutePasses: {ids: ['3-5'], outcome: {says: ['the next wish', 'the next wish'], newFigures: 0}},
    windowHidesAPart: {ids: ['3-6'], outcome: silent},
    clearing: gone
  },
  content: {
    twoLinesOfTheWish: ownFigures,
    lineFarAway: ownFigure,
    tap: saysName,
    aMinutePasses: {ids: ['3-5'], outcome: silent},
    windowHidesAPart: {ids: ['3-6'], outcome: silent},
    clearing: gone
  },
  gaveUp: {
    twoLinesOfTheWish: ownFigures,
    lineFarAway: ownFigure,
    tap: saysName,
    aMinutePasses: {ids: ['3-6'], outcome: silent},
    windowHidesAPart: {ids: ['3-6'], outcome: silent},
    clearing: gone
  }
}

type FigureState = 'waiting' | 'shapeWithDetail' | 'recognised' | 'creature' | 'denseCreature'

type FigureEvent = 'smallLineInside' | 'lineFarAway' | 'tap' | 'tenSecondsPass' | 'clearing'

export type FigureOutcome = {
  readonly is: 'a creature' | 'another creature' | 'a drawing' | 'gone'
  readonly newLines: 0 | 1
  readonly newFigures: 0 | 1
}

const same = {newLines: 0, newFigures: 0} as const
const creature = {is: 'a creature', ...same} as const
const drawing = {is: 'a drawing', ...same} as const
const withLine = {is: 'a drawing', newLines: 1, newFigures: 0} as const
const swept = {ids: ['3-1'], outcome: {is: 'gone', ...same}} as const
const besideCreature = {ids: ['3-2'], outcome: {is: 'a creature', newLines: 0, newFigures: 1}} as const
const besideDrawing = {ids: ['3-2'], outcome: {is: 'a drawing', newLines: 0, newFigures: 1}} as const

export const figure: {
  readonly [S in FigureState]: {readonly [E in FigureEvent]: {readonly ids: readonly string[]; readonly outcome: FigureOutcome}}
} = {
  waiting: {
    smallLineInside: {ids: ['3-2'], outcome: withLine},
    lineFarAway: besideCreature,
    tap: {ids: ['3-4'], outcome: withLine},
    tenSecondsPass: {ids: ['3-2'], outcome: creature},
    clearing: swept
  },
  shapeWithDetail: {
    smallLineInside: {ids: ['3-2'], outcome: withLine},
    lineFarAway: besideDrawing,
    tap: {ids: ['3-4'], outcome: withLine},
    tenSecondsPass: {ids: ['3-2'], outcome: drawing},
    clearing: swept
  },
  recognised: {
    smallLineInside: {ids: ['3-3'], outcome: withLine},
    lineFarAway: {ids: ['3-3'], outcome: besideDrawing.outcome},
    tap: {ids: ['3-4'], outcome: withLine},
    tenSecondsPass: {ids: ['3-3'], outcome: drawing},
    clearing: swept
  },
  creature: {
    smallLineInside: {ids: ['3-7'], outcome: withLine},
    lineFarAway: besideCreature,
    tap: {ids: ['3-4'], outcome: {is: 'another creature', ...same}},
    tenSecondsPass: {ids: ['3-2'], outcome: creature},
    clearing: swept
  },
  denseCreature: {
    smallLineInside: {ids: ['3-7'], outcome: besideCreature.outcome},
    lineFarAway: besideCreature,
    tap: {ids: ['3-4'], outcome: {is: 'another creature', ...same}},
    tenSecondsPass: {ids: ['3-2'], outcome: creature},
    clearing: swept
  }
}
