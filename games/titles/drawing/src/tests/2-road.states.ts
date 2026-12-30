type State = 'withoutRoad' | 'driving' | 'waiting' | 'helping' | 'thanking'

type Event =
  | 'lineFromVehicle'
  | 'lineFarFromEverything'
  | 'tenSecondsPass'
  | 'clearing'
  | 'windowStillHoldsStory'
  | 'windowNoLongerHoldsStory'
  | 'freePlayAndBack'

export type Outcome = {
  readonly story: 'goes on' | 'starts anew' | 'gives way to the next one'
  readonly vehicle?: 'drives' | 'stays' | 'is at its start'
}

type Cell = {readonly ids: readonly string[]; readonly outcome: Outcome}

const anew = {story: 'starts anew', vehicle: 'is at its start'} as const
const drives = {story: 'goes on', vehicle: 'drives'} as const
const stays = {story: 'goes on', vehicle: 'stays'} as const
const cleared = {ids: ['2-13'], outcome: anew} as const
const outgrown = {ids: ['2-7'], outcome: anew} as const

export const story: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  withoutRoad: {
    lineFromVehicle: {ids: ['2-4'], outcome: drives},
    lineFarFromEverything: {ids: ['2-11'], outcome: stays},
    tenSecondsPass: {ids: ['2-7'], outcome: stays},
    clearing: cleared,
    windowStillHoldsStory: {ids: ['2-7'], outcome: stays},
    windowNoLongerHoldsStory: outgrown,
    freePlayAndBack: {ids: ['2-1'], outcome: stays}
  },
  driving: {
    lineFromVehicle: {ids: ['2-4'], outcome: drives},
    lineFarFromEverything: {ids: ['2-11'], outcome: drives},
    tenSecondsPass: {ids: ['2-7'], outcome: stays},
    clearing: cleared,
    windowStillHoldsStory: {ids: ['2-7'], outcome: drives},
    windowNoLongerHoldsStory: outgrown,
    freePlayAndBack: {ids: ['2-1'], outcome: drives}
  },
  waiting: {
    lineFromVehicle: {ids: ['2-4', '2-7'], outcome: drives},
    lineFarFromEverything: {ids: ['2-11'], outcome: stays},
    tenSecondsPass: {ids: ['2-7'], outcome: stays},
    clearing: cleared,
    windowStillHoldsStory: {ids: ['2-7'], outcome: stays},
    windowNoLongerHoldsStory: outgrown,
    freePlayAndBack: {ids: ['2-1'], outcome: stays}
  },
  helping: {
    lineFromVehicle: {ids: ['2-6'], outcome: stays},
    lineFarFromEverything: {ids: ['2-11'], outcome: stays},
    tenSecondsPass: {ids: ['2-6'], outcome: {story: 'gives way to the next one', vehicle: 'is at its start'}},
    clearing: cleared,
    windowStillHoldsStory: {ids: ['2-7'], outcome: stays},
    windowNoLongerHoldsStory: outgrown,
    freePlayAndBack: {ids: ['2-1'], outcome: stays}
  },
  thanking: {
    lineFromVehicle: {ids: ['2-6'], outcome: stays},
    lineFarFromEverything: {ids: ['2-6'], outcome: stays},
    tenSecondsPass: {ids: ['2-6'], outcome: {story: 'gives way to the next one', vehicle: 'is at its start'}},
    clearing: cleared,
    windowStillHoldsStory: {ids: ['2-7'], outcome: stays},
    windowNoLongerHoldsStory: {ids: ['2-7'], outcome: {story: 'goes on'}},
    freePlayAndBack: {ids: ['2-1'], outcome: stays}
  }
}

type FireState = 'burning' | 'awaitingVehicle' | 'putOut'

type FireEvent =
  'lineToFire' | 'lineFarAway' | 'aMinutePasses' | 'clearing' | 'windowStillHoldsFire' | 'windowNoLongerHoldsFire' | 'storiesAndBack'

export type FireOutcome = 'burns on' | 'gives way to another in a while' | 'gives way to another at once'

type FireCell = {readonly ids: readonly string[]; readonly outcome: FireOutcome}

const burnsOn = {ids: ['2-9'], outcome: 'burns on'} as const
const isPutOut = {ids: ['2-9'], outcome: 'gives way to another in a while'} as const
const clearedAway = {ids: ['2-13'], outcome: 'gives way to another at once'} as const
const outside = {ids: ['2-9'], outcome: 'gives way to another at once'} as const

export const fire: {readonly [S in FireState]: {readonly [E in FireEvent]: FireCell}} = {
  burning: {
    lineToFire: isPutOut,
    lineFarAway: burnsOn,
    aMinutePasses: burnsOn,
    clearing: clearedAway,
    windowStillHoldsFire: burnsOn,
    windowNoLongerHoldsFire: outside,
    storiesAndBack: {ids: ['2-1'], outcome: 'burns on'}
  },
  awaitingVehicle: {
    lineToFire: isPutOut,
    lineFarAway: isPutOut,
    aMinutePasses: isPutOut,
    clearing: clearedAway,
    windowStillHoldsFire: isPutOut,
    windowNoLongerHoldsFire: outside,
    storiesAndBack: {ids: ['2-1'], outcome: isPutOut.outcome}
  },
  putOut: {
    lineToFire: isPutOut,
    lineFarAway: isPutOut,
    aMinutePasses: isPutOut,
    clearing: clearedAway,
    windowStillHoldsFire: isPutOut,
    windowNoLongerHoldsFire: outside,
    storiesAndBack: {ids: ['2-1'], outcome: isPutOut.outcome}
  }
}
