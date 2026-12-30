export type State = 'empty' | 'failed' | 'loading' | 'loadingWithShelf' | 'waitingForShelf' | 'waitingForWorker' | 'saved' | 'asking'
export type Event =
  | 'press'
  | 'partArrives'
  | 'lastPartArrives'
  | 'networkFails'
  | 'siteAnswersWithError'
  | 'twentySecondsPass'
  | 'spaceEnds'
  | 'shelfIsStored'
  | 'shelfFails'
  | 'workerTakesPage'
  | 'close'
  | 'remove'

type Outcome = {
  readonly shows: 'an arrow' | 'a ring at 0 %' | 'a ring at 10 %' | 'a ring at 20 %' | 'a ring at 99 %' | 'a tick'
  readonly does: 'saves' | 'cancels' | 'opens the note'
  readonly says:
    | 'nothing'
    | 'that it saves'
    | 'that it is saved'
    | 'that it is cancelled'
    | 'that it is deleted'
    | 'that it did not work, on the screen'
    | 'that there is no room, on the screen'
  readonly stored: 'nothing' | 'the whole tale'
  readonly note: 'open' | 'shut'
}
type Risk =
  | '«Сохранено» lies, or the reader does not see that the tale is not saved'
  | 'the ring stands still for ever'
  | 'a press on «Сохранить» is lost'
  | 'the app takes a tale without a press, or keeps one that the reader does not want'

export type Cell = {readonly risk: Risk; readonly outcome: Outcome} | {readonly impossible: string}

const lies = '«Сохранено» lies, or the reader does not see that the tale is not saved'
const stuck = 'the ring stands still for ever'
const lost = 'a press on «Сохранить» is lost'
const unwanted = 'the app takes a tale without a press, or keeps one that the reader does not want'

const empty = {shows: 'an arrow', does: 'saves', says: 'nothing', stored: 'nothing', note: 'shut'} as const
const failed = {...empty, says: 'that it did not work, on the screen'} as const
const noRoom = {...empty, says: 'that there is no room, on the screen'} as const
const loading = (percent: 0 | 10 | 20 | 99) =>
  ({...empty, shows: `a ring at ${percent} %`, does: 'cancels', says: 'that it saves'}) as const
const waiting = {...loading(99), stored: 'the whole tale'} as const
const saved = {shows: 'a tick', does: 'opens the note', says: 'that it is saved', stored: 'the whole tale', note: 'shut'} as const

const nothingLoads = {impossible: 'nothing loads'} as const
const allHasCome = {impossible: 'every file has come'} as const
const noNote = {impossible: 'the note is shut'} as const
const shelfIsThere = {impossible: 'the shelf is stored already'} as const
const isTaken = {impossible: 'a worker has taken the page already'} as const
const underNote = {impossible: 'the note covers the page'} as const

const withoutDownload = {
  partArrives: nothingLoads,
  lastPartArrives: nothingLoads,
  networkFails: nothingLoads,
  siteAnswersWithError: nothingLoads,
  twentySecondsPass: nothingLoads,
  spaceEnds: nothingLoads
} as const
const shut = {close: noNote, remove: noNote} as const
const breaks = {
  networkFails: {risk: lies, outcome: failed},
  siteAnswersWithError: {risk: lies, outcome: failed},
  twentySecondsPass: {risk: stuck, outcome: failed},
  spaceEnds: {risk: lies, outcome: noRoom}
} as const
const cancelled = {risk: unwanted, outcome: {...empty, says: 'that it is cancelled'}} as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  empty: {
    press: {risk: lost, outcome: loading(0)},
    ...withoutDownload,
    shelfIsStored: {risk: lies, outcome: empty},
    shelfFails: {risk: lies, outcome: empty},
    workerTakesPage: {risk: lies, outcome: empty},
    ...shut
  },
  failed: {
    press: {risk: lost, outcome: loading(10)},
    ...withoutDownload,
    shelfIsStored: {risk: lies, outcome: failed},
    shelfFails: {risk: lies, outcome: failed},
    workerTakesPage: {risk: lies, outcome: failed},
    ...shut
  },
  loading: {
    press: cancelled,
    partArrives: {risk: stuck, outcome: loading(20)},
    lastPartArrives: {risk: lies, outcome: waiting},
    ...breaks,
    shelfIsStored: {risk: lies, outcome: loading(10)},
    shelfFails: {risk: lies, outcome: loading(10)},
    workerTakesPage: {risk: lies, outcome: loading(10)},
    ...shut
  },
  loadingWithShelf: {
    press: cancelled,
    partArrives: {risk: stuck, outcome: loading(20)},
    lastPartArrives: {risk: stuck, outcome: saved},
    ...breaks,
    shelfIsStored: shelfIsThere,
    shelfFails: shelfIsThere,
    workerTakesPage: isTaken,
    ...shut
  },
  waitingForShelf: {
    press: cancelled,
    partArrives: allHasCome,
    lastPartArrives: allHasCome,
    networkFails: allHasCome,
    siteAnswersWithError: allHasCome,
    twentySecondsPass: {impossible: 'the worker ends its install itself'},
    spaceEnds: allHasCome,
    shelfIsStored: {risk: lies, outcome: waiting},
    shelfFails: {risk: lies, outcome: failed},
    workerTakesPage: {impossible: 'a worker takes the page after it has stored the shelf'},
    ...shut
  },
  waitingForWorker: {
    press: cancelled,
    partArrives: allHasCome,
    lastPartArrives: allHasCome,
    networkFails: allHasCome,
    siteAnswersWithError: allHasCome,
    twentySecondsPass: {risk: stuck, outcome: failed},
    spaceEnds: allHasCome,
    shelfIsStored: shelfIsThere,
    shelfFails: shelfIsThere,
    workerTakesPage: {risk: stuck, outcome: saved},
    ...shut
  },
  saved: {
    press: {risk: lost, outcome: {...saved, note: 'open'}},
    ...withoutDownload,
    shelfIsStored: shelfIsThere,
    shelfFails: shelfIsThere,
    workerTakesPage: isTaken,
    ...shut
  },
  asking: {
    press: underNote,
    ...withoutDownload,
    shelfIsStored: shelfIsThere,
    shelfFails: shelfIsThere,
    workerTakesPage: isTaken,
    close: {risk: unwanted, outcome: saved},
    remove: {risk: unwanted, outcome: {...empty, says: 'that it is deleted'}}
  }
}
