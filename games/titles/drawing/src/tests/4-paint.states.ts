type State = 'white' | 'partlyPainted' | 'painted'

type Event = 'oneSpot' | 'everySpot' | 'lineBeside' | 'clearing' | 'anotherPictureAndBack' | 'menuAndBack' | 'windowChanges'

export type Outcome = {
  readonly isLeftToPaint: 'everything' | 'the rest' | 'nothing'
  readonly isNameSaid: boolean
}

type Cell = {readonly ids: readonly string[]; readonly outcome: Outcome}

const everything = {isLeftToPaint: 'everything', isNameSaid: false} as const
const rest = {isLeftToPaint: 'the rest', isNameSaid: false} as const
const nothing = {isLeftToPaint: 'nothing', isNameSaid: false} as const
const comesAlive = {ids: ['4-4'], outcome: {isLeftToPaint: 'nothing', isNameSaid: true}} as const
const cleared = {ids: ['4-6'], outcome: everything} as const
const staysWhite = {ids: ['4-5'], outcome: everything} as const
const keepsPaint = {ids: ['4-5'], outcome: rest} as const
const staysPainted = {ids: ['4-5'], outcome: nothing} as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  white: {
    oneSpot: {ids: ['4-2'], outcome: rest},
    everySpot: comesAlive,
    lineBeside: {ids: ['4-2'], outcome: everything},
    clearing: cleared,
    anotherPictureAndBack: staysWhite,
    menuAndBack: staysWhite,
    windowChanges: staysWhite
  },
  partlyPainted: {
    oneSpot: {ids: ['4-2'], outcome: rest},
    everySpot: comesAlive,
    lineBeside: {ids: ['4-2'], outcome: rest},
    clearing: cleared,
    anotherPictureAndBack: keepsPaint,
    menuAndBack: keepsPaint,
    windowChanges: keepsPaint
  },
  painted: {
    oneSpot: {ids: ['4-4'], outcome: nothing},
    everySpot: {ids: ['4-4'], outcome: nothing},
    lineBeside: {ids: ['4-2'], outcome: nothing},
    clearing: cleared,
    anotherPictureAndBack: staysPainted,
    menuAndBack: staysPainted,
    windowChanges: staysPainted
  }
}
