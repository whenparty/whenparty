export type State = 'empty' | 'prepared' | 'stopped' | 'starting' | 'sounding' | 'paused' | 'playedInPause' | 'held' | 'ended' | 'broken'

export type Event =
  | 'prepare'
  | 'play'
  | 'resume'
  | 'pause'
  | 'hold'
  | 'stop'
  | 'toggleSound'
  | 'recordingArrives'
  | 'browserRefuses'
  | 'recordingFails'
  | 'recordingEnds'
  | 'playedOutside'
  | 'pausedOutside'
  | 'storeChanges'

export const pageStart = 20
export const reached = 25
export const length = 80

type Outcome = {
  readonly plays: boolean
  readonly heardWithSound: boolean
  readonly second: number
  readonly calledOn: boolean
  readonly ended: boolean
  readonly failed: boolean
}
type Risk =
  | 'the voice sounds before the first page'
  | 'the voice sounds when the tale did not ask for it'
  | 'the reader cannot turn the voice off'
  | 'the tale stays silent'
  | 'the voice goes on after the pause'
  | 'the tale gets stuck'
  | 'a press is lost'
  | 'a saved tale loses its voice'

export type Cell = {readonly risk: Risk; readonly outcome: Outcome} | {readonly impossible: string}

const pressFirst = {impossible: 'the press on a book prepares the voice before anything else asks for it'} as const
const nothingAsked = {impossible: 'no recording is asked for'} as const
const noPlayAsked = {impossible: 'no play waits for an answer in this state'} as const
const standsStill = {impossible: 'the recording does not move on in this state'} as const
const alreadyPlays = {impossible: 'the recording is already asked to play'} as const
const shutsFirst = {impossible: 'a book shuts, which stops the voice, before it opens again'} as const
const stopsFirst = {impossible: 'the tale stops the voice of a page before it asks for another'} as const
const onlyAfterPause = {impossible: 'the tale resumes only a voice that it paused'} as const
const onlyInPage = {impossible: 'the tale pauses, and does not hold, a voice in the middle of its page'} as const
const onlyOutsidePage = {impossible: 'the tale holds, and does not pause, a voice that has nothing to go on with'} as const
const onlyOnce = {impossible: 'the tale does not pause a voice again before it goes on'} as const
const alreadyBroken = {impossible: 'the recording has already failed'} as const

const quiet = {plays: false, heardWithSound: false, second: reached, calledOn: false, ended: false, failed: false} as const
const loading = {...quiet, plays: true} as const
const heard = {...quiet, plays: true, heardWithSound: true} as const
const told = {...quiet, second: length, ended: true} as const
const lost = {...quiet, failed: true} as const

const leads = (risk: Risk, outcome: Outcome) => ({risk, outcome}) as const
const unasked = (outcome: Outcome) => leads('the voice sounds when the tale did not ask for it', outcome)
const pauses = (outcome: Outcome) => leads('the voice goes on after the pause', outcome)
const early = (outcome: Outcome) => leads('the voice sounds before the first page', outcome)
const speaks = (outcome: Outcome) => leads('the tale stays silent', outcome)
const toggles = (outcome: Outcome) => leads('the reader cannot turn the voice off', outcome)
const keeps = (outcome: Outcome) => leads('a saved tale loses its voice', outcome)

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  empty: {
    prepare: early({...quiet, second: 0}),
    play: pressFirst,
    resume: pressFirst,
    pause: pressFirst,
    hold: pressFirst,
    stop: pressFirst,
    toggleSound: pressFirst,
    recordingArrives: nothingAsked,
    browserRefuses: nothingAsked,
    recordingFails: nothingAsked,
    recordingEnds: nothingAsked,
    playedOutside: unasked({...quiet, second: 0}),
    pausedOutside: unasked({...quiet, second: 0}),
    storeChanges: keeps({...quiet, second: 0})
  },
  prepared: {
    prepare: early({...quiet, second: 0}),
    play: speaks({...loading, second: pageStart}),
    resume: onlyAfterPause,
    pause: onlyOutsidePage,
    hold: pauses({...quiet, second: 0}),
    stop: unasked({...quiet, second: 0}),
    toggleSound: early({...quiet, second: 0}),
    recordingArrives: early({...quiet, second: 0}),
    browserRefuses: noPlayAsked,
    recordingFails: early({...lost, second: 0}),
    recordingEnds: standsStill,
    playedOutside: early({...quiet, second: 0}),
    pausedOutside: early({...quiet, second: 0}),
    storeChanges: keeps({...quiet, second: 0})
  },
  stopped: {
    prepare: early({...quiet, second: 0}),
    play: speaks({...heard, second: pageStart}),
    resume: onlyAfterPause,
    pause: onlyOutsidePage,
    hold: pauses(quiet),
    stop: unasked(quiet),
    toggleSound: toggles(quiet),
    recordingArrives: noPlayAsked,
    browserRefuses: noPlayAsked,
    recordingFails: unasked(lost),
    recordingEnds: standsStill,
    playedOutside: unasked(quiet),
    pausedOutside: unasked(quiet),
    storeChanges: keeps(quiet)
  },
  starting: {
    prepare: shutsFirst,
    play: stopsFirst,
    resume: onlyAfterPause,
    pause: pauses({...quiet, second: pageStart}),
    hold: pauses({...quiet, second: pageStart}),
    stop: unasked({...quiet, second: pageStart}),
    toggleSound: toggles({...loading, second: pageStart}),
    recordingArrives: speaks({...heard, second: pageStart}),
    browserRefuses: speaks({...quiet, second: pageStart}),
    recordingFails: speaks({...lost, plays: true, second: pageStart}),
    recordingEnds: standsStill,
    playedOutside: alreadyPlays,
    pausedOutside: pauses({...quiet, second: pageStart}),
    storeChanges: keeps({...loading, second: pageStart})
  },
  sounding: {
    prepare: shutsFirst,
    play: stopsFirst,
    resume: onlyAfterPause,
    pause: pauses(quiet),
    hold: onlyInPage,
    stop: unasked(quiet),
    toggleSound: toggles(heard),
    recordingArrives: noPlayAsked,
    browserRefuses: noPlayAsked,
    recordingFails: speaks({...lost, plays: true}),
    recordingEnds: leads('the tale gets stuck', told),
    playedOutside: alreadyPlays,
    pausedOutside: pauses(quiet),
    storeChanges: keeps(heard)
  },
  paused: {
    prepare: shutsFirst,
    play: stopsFirst,
    resume: speaks(heard),
    pause: pauses(quiet),
    hold: onlyInPage,
    stop: unasked(quiet),
    toggleSound: toggles(quiet),
    recordingArrives: noPlayAsked,
    browserRefuses: noPlayAsked,
    recordingFails: speaks(lost),
    recordingEnds: standsStill,
    playedOutside: leads('a press is lost', {...heard, calledOn: true}),
    pausedOutside: pauses(quiet),
    storeChanges: keeps(quiet)
  },
  playedInPause: {
    prepare: shutsFirst,
    play: stopsFirst,
    resume: speaks(heard),
    pause: onlyOnce,
    hold: onlyInPage,
    stop: unasked(quiet),
    toggleSound: toggles({...heard, calledOn: true}),
    recordingArrives: noPlayAsked,
    browserRefuses: noPlayAsked,
    recordingFails: speaks({...lost, plays: true, calledOn: true}),
    recordingEnds: leads('the tale gets stuck', {...told, calledOn: true}),
    playedOutside: alreadyPlays,
    pausedOutside: pauses(quiet),
    storeChanges: keeps({...heard, calledOn: true})
  },
  held: {
    prepare: shutsFirst,
    play: stopsFirst,
    resume: onlyAfterPause,
    pause: pauses(quiet),
    hold: pauses(quiet),
    stop: unasked(quiet),
    toggleSound: toggles(quiet),
    recordingArrives: noPlayAsked,
    browserRefuses: noPlayAsked,
    recordingFails: speaks(lost),
    recordingEnds: standsStill,
    playedOutside: unasked({...quiet, calledOn: true}),
    pausedOutside: pauses(quiet),
    storeChanges: keeps(quiet)
  },
  ended: {
    prepare: early({...quiet, second: 0}),
    play: speaks({...heard, second: pageStart}),
    resume: onlyAfterPause,
    pause: onlyOutsidePage,
    hold: pauses(told),
    stop: unasked(told),
    toggleSound: toggles(told),
    recordingArrives: noPlayAsked,
    browserRefuses: noPlayAsked,
    recordingFails: speaks({...told, failed: true}),
    recordingEnds: standsStill,
    playedOutside: unasked(told),
    pausedOutside: unasked(told),
    storeChanges: keeps(told)
  },
  broken: {
    prepare: early({...quiet, second: 0}),
    play: speaks({...heard, second: pageStart}),
    resume: onlyAfterPause,
    pause: onlyOutsidePage,
    hold: pauses(lost),
    stop: unasked(lost),
    toggleSound: toggles(lost),
    recordingArrives: noPlayAsked,
    browserRefuses: noPlayAsked,
    recordingFails: alreadyBroken,
    recordingEnds: standsStill,
    playedOutside: unasked(lost),
    pausedOutside: unasked(lost),
    storeChanges: keeps(quiet)
  }
}
