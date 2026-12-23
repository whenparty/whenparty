export type State = 'missing' | 'coming' | 'here' | 'stopped'
export type Event = 'ask' | 'packArrives' | 'packBreaks' | 'stop'

type Outcome = {readonly requests: number; readonly errors: number; readonly here: boolean; readonly cutOff: boolean}

export type Cell = {readonly risk: 'a figure has no picture'; readonly outcome: Outcome} | {readonly impossible: string}

const nothingAsked = {impossible: 'no pack is on its way'} as const
const leads = (outcome: Outcome) => ({risk: 'a figure has no picture', outcome}) as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  missing: {
    ask: leads({requests: 1, errors: 0, here: false, cutOff: false}),
    packArrives: nothingAsked,
    packBreaks: nothingAsked,
    stop: leads({requests: 0, errors: 0, here: false, cutOff: false})
  },
  coming: {
    ask: leads({requests: 0, errors: 0, here: false, cutOff: false}),
    packArrives: leads({requests: 0, errors: 0, here: true, cutOff: false}),
    packBreaks: leads({requests: 0, errors: 1, here: false, cutOff: false}),
    stop: leads({requests: 0, errors: 0, here: false, cutOff: true})
  },
  here: {
    ask: leads({requests: 0, errors: 0, here: true, cutOff: false}),
    packArrives: nothingAsked,
    packBreaks: nothingAsked,
    stop: leads({requests: 0, errors: 0, here: true, cutOff: false})
  },
  stopped: {
    ask: leads({requests: 0, errors: 0, here: false, cutOff: false}),
    packArrives: nothingAsked,
    packBreaks: nothingAsked,
    stop: leads({requests: 0, errors: 0, here: false, cutOff: false})
  }
}
