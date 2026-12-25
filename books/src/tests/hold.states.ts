export type State = 'told' | 'pausedByReader' | 'held' | 'heldInPause' | 'heldWhileTurning'
export type Event = 'dialogOpens' | 'dialogCloses' | 'pageComes' | 'playFromOutside' | 'bookShuts'
type Risk = 'the voice sounds under the dialog' | 'a press breaks the tale'

export type Cell = {readonly risk: Risk; readonly outcome: 'goes on' | 'stands' | 'turns' | 'shuts'} | {readonly impossible: string}

const sounds = 'the voice sounds under the dialog'
const breaks = 'a press breaks the tale'
const isShut = {impossible: 'the dialog is shut'} as const
const isOpen = {impossible: 'the dialog is open'} as const
const standsStill = {impossible: 'a paused tale turns no page'} as const
const shuts = {risk: breaks, outcome: 'shuts'} as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  told: {
    dialogOpens: {risk: sounds, outcome: 'stands'},
    dialogCloses: isShut,
    pageComes: {risk: breaks, outcome: 'goes on'},
    playFromOutside: {risk: breaks, outcome: 'goes on'},
    bookShuts: shuts
  },
  pausedByReader: {
    dialogOpens: {risk: sounds, outcome: 'stands'},
    dialogCloses: isShut,
    pageComes: standsStill,
    playFromOutside: {risk: breaks, outcome: 'goes on'},
    bookShuts: shuts
  },
  held: {
    dialogOpens: isOpen,
    dialogCloses: {risk: breaks, outcome: 'goes on'},
    pageComes: standsStill,
    playFromOutside: {risk: sounds, outcome: 'stands'},
    bookShuts: shuts
  },
  heldInPause: {
    dialogOpens: isOpen,
    dialogCloses: {risk: breaks, outcome: 'stands'},
    pageComes: standsStill,
    playFromOutside: {risk: sounds, outcome: 'stands'},
    bookShuts: shuts
  },
  heldWhileTurning: {
    dialogOpens: isOpen,
    dialogCloses: {risk: breaks, outcome: 'turns'},
    pageComes: {risk: sounds, outcome: 'stands'},
    playFromOutside: {risk: sounds, outcome: 'turns'},
    bookShuts: shuts
  }
}
