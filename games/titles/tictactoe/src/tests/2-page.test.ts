import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {JoinRequestAnswer, SnapshotView} from '@whenparty/netcode'
import type {Target} from '../focus.ts'
import type {CopyLabel} from '../page.ts'
import {newGame, type Game, type Mark} from '../tictactoe.ts'
import {copyButton, focus, requestAnnouncement, table} from './2-page.states.ts'
import {pageHarness, pageUrl, view, type FakePage as PageHarness, type Played} from './fake-netcode.ts'

type Table = typeof table
type State = keyof Table
type Event = keyof Table[State]
type Outcome = Extract<Table[State][Event], {readonly outcome: unknown}>['outcome']

type CopyTable = typeof copyButton
type CopyState = keyof CopyTable
type CopyEvent = keyof CopyTable[CopyState]
type CopyOutcome = Extract<CopyTable[CopyState][CopyEvent], {readonly outcome: unknown}>['outcome']

type FocusTable = typeof focus
type FocusState = keyof FocusTable
type FocusEvent = keyof FocusTable[FocusState]
type FocusOutcome = Extract<FocusTable[FocusState][FocusEvent], {readonly outcome: unknown}>['outcome']

type AnnouncementTable = typeof requestAnnouncement
type AnnouncementState = keyof AnnouncementTable
type AnnouncementEvent = keyof AnnouncementTable[AnnouncementState]
type AnnouncementOutcome = Extract<AnnouncementTable[AnnouncementState][AnnouncementEvent], {readonly outcome: unknown}>['outcome']

const code = 'BCDFG'
const won: Game = {
  ...newGame(),
  board: ['X', 'X', 'X', 'O', 'O', null, null, null, null],
  turn: 'O',
  result: {kind: 'win', mark: 'X', cells: [0, 1, 2]}
}
const drawn: Game = {...newGame(), result: {kind: 'draw'}}

const hostRoom = (h: PageHarness): void => {
  h.person.open()
  h.person.startPressed()
  h.on.code(code)
  h.on.snapshot(view({running: false, match: 0, seats: [1, null], game: null}))
}

const enteredRoom = (h: PageHarness): void => {
  h.person.open()
  h.person.submitted(code)
  h.on.entering()
}

const participantRoom = (h: PageHarness): void => {
  enteredRoom(h)
  h.on.snapshot(view({participant: 2, isHost: false}))
}

const hosts = (state: State): boolean => state !== 'entering' && state !== 'participantRoom'

const seatOf = (state: State): Mark => (hosts(state) ? 'X' : 'O')

const told = (asHost: boolean, played: Played = {}): SnapshotView => view(asHost ? played : {participant: 2, isHost: false, ...played})

const ownTurnBoard: Game['board'] = ['O', null, null, null, null, null, null, null, null]

const ownTurnSnapshot = (state: State): SnapshotView =>
  told(hosts(state), {number: 2, game: {...newGame(), board: ownTurnBoard, turn: seatOf(state)}})

const ownTurnBefore = (h: PageHarness, state: State, event: Event): void => {
  if (event === 'canActTold' || event === 'cannotActTold' || event === 'gameEnds' || event === 'moveAnsweredWithProblem') {
    h.on.snapshot(ownTurnSnapshot(state))
  }
  if (event === 'cannotActTold' || event === 'gameEnds' || event === 'moveAnsweredWithProblem') {
    h.on.canAct(true)
  }
}

const withRequest = (h: PageHarness): void => {
  h.on.snapshot(view({number: 2}))
  h.on.joinRequest(request)
}

const setups: {readonly [S in State]: (h: PageHarness, event: Event) => void} = {
  loading: () => {},
  lobby: (h, event) => {
    if (event === 'startPressed') {
      hostRoom(h)
      withRequest(h)
      h.person.leavePressed()
    } else {
      h.person.open()
    }
    if (event === 'addressNotCode') {
      h.person.submitted('K7MX')
    }
  },
  starting: h => {
    h.person.open()
    h.person.startPressed()
  },
  entering: enteredRoom,
  hostRoom: (h, event) => {
    hostRoom(h)
    if (event === 'addressOtherCode') {
      withRequest(h)
    }
    if (event === 'cannotStart') {
      h.on.snapshot(view({running: false, match: 1, seats: [1, 2], game: won, number: 2}))
      h.person.startNextPressed()
    }
    if (event === 'cellClickOther') {
      h.on.snapshot(view({number: 2, game: {...newGame(), turn: 'O'}}))
    }
    ownTurnBefore(h, 'hostRoom', event)
  },
  participantRoom: (h, event) => {
    if (event === 'seatFreedAfterWin') {
      enteredRoom(h)
      h.on.snapshot(view({participant: 3, isHost: false}))
    } else {
      participantRoom(h)
    }
    ownTurnBefore(h, 'participantRoom', event)
  },
  roomOver: h => {
    hostRoom(h)
    h.on.ended({cause: 'room closed'})
  },
  startFailed: h => {
    h.person.open()
    h.person.startPressed()
    h.on.failed({cause: 'offline'})
  }
}

const request: JoinRequestAnswer & {answers: string[]} = {
  number: 3,
  answers: [],
  letIn() {
    this.answers.push('let in')
  },
  refuse() {
    this.answers.push('refuse')
  }
}

const events: {readonly [E in Event]: (h: PageHarness, state: State) => unknown} = {
  opensWithCode: h => {
    h.hash = 'bc-dfg'
    h.person.open()
  },
  opensWithoutCode: h => h.person.open(),
  startPressed: h => h.person.startPressed(),
  formCode: h => h.person.submitted('bc dfg'),
  formNotCode: h => h.person.submitted('K7MX'),
  addressOtherCode: h => {
    h.hash = 'HJKMN'
    h.person.addressChanged()
  },
  addressSameCode: h => {
    h.hash = 'bcdfg'
    h.person.addressChanged()
  },
  addressNotCode: h => {
    h.hash = 'nope'
    h.person.addressChanged()
  },
  leavePressed: h => h.person.leavePressed(),
  startingOrEnteringFails: h => h.on.failed({cause: 'offline'}),
  gameEnds: h => h.on.ended({cause: 'idle'}),
  codeTold: h => h.on.code(code),
  copyPressed: h => h.person.copyPressed(),
  snapshotTaken: (h, state) =>
    h.on.snapshot(told(hosts(state), {game: {...newGame(), board: ['X', null, null, null, 'O', null, null, null, null], turn: 'X'}})),
  snapshotWithOtherRole: (h, state) =>
    h.on.snapshot(told(!hosts(state), {game: {...newGame(), board: ['X', null, null, null, 'O', null, null, null, null], turn: 'X'}})),
  otherRoleFirstMatchReady: (h, state) => h.on.snapshot(told(!hosts(state), {running: false, match: 0, seats: [1, 2], game: null})),
  otherRoleNextMatchReady: (h, state) => h.on.snapshot(told(!hosts(state), {running: false, match: 1, seats: [1, 2], game: drawn})),
  cellClickMoves: (h, state) => {
    h.on.snapshot(ownTurnSnapshot(state))
    h.on.canAct(true)
    h.person.cellClicked(4)
  },
  cellClickOther: (h, state) => {
    if (state === 'hostRoom' || state === 'participantRoom') {
      h.on.canAct(true)
    }
    h.person.cellClicked(4)
  },
  moveRefused: h => h.on.refused?.(1),
  canActTold: h => h.on.canAct(true),
  cannotActTold: h => h.on.canAct(false),
  moveAnsweredWithProblem: h => {
    h.netcode.actAnswer = 'cannot act'
    h.person.cellClicked(4)
  },
  firstMatchReady: (h, state) => h.on.snapshot(told(hosts(state), {running: false, match: 0, seats: [1, 2], game: null})),
  nextMatchReady: (h, state) => h.on.snapshot(told(hosts(state), {running: false, match: 1, seats: [1, 2], game: drawn})),
  seatFreedAfterWin: (h, state) => {
    const watcher = hosts(state) ? {} : {participant: 3}
    h.on.snapshot(told(hosts(state), {...watcher, running: false, match: 1, seats: [1, 2], game: won}))
    h.on.snapshot(told(hosts(state), {...watcher, running: false, match: 1, seats: [1, null], game: won, number: 3}))
  },
  otherRoleMatchWon: (h, state) => h.on.snapshot(told(!hosts(state), {running: false, match: 1, seats: [1, 2], game: won})),
  otherRoleSeatFreeAfterWin: (h, state) => h.on.snapshot(told(!hosts(state), {running: false, match: 1, seats: [1, null], game: won})),
  startNextPressed: (h, state) => {
    h.on.snapshot(told(hosts(state), {running: false, match: 1, seats: [1, 2], game: won}))
    h.person.startNextPressed()
  },
  cannotStart: h => h.on.cannotStart?.(),
  matchWon: (h, state) => h.on.snapshot(told(hosts(state), {running: false, game: won})),
  nextMatchStarts: (h, state) => {
    h.on.snapshot(told(hosts(state), {running: false, game: won}))
    h.on.snapshot(told(hosts(state), {running: true, match: 2, number: 3}))
  },
  joinRequest: h => h.on.joinRequest(request),
  requestAnswered: h => {
    h.on.joinRequest(request)
    h.person.answered(3, true)
  },
  requestEnded: h => {
    h.on.joinRequest(request)
    h.on.requestEnded(3)
  },
  visibilityChanges: h => {
    h.visible = false
    h.person.visibilityChanged()
    h.visible = true
    h.person.visibilityChanged()
  }
}

const netcodeCalls: {readonly [C in NonNullable<Outcome['netcode']>]: (h: PageHarness) => readonly string[]} = {
  'start a game': () => ['start a game'],
  'enter the game of the code': h => [`enter ${h.hash === 'HJKMN' ? 'HJKMN' : code}`],
  'leave, then enter the game of the new code': () => ['leave', 'enter HJKMN'],
  leave: () => ['leave'],
  act: () => [`act ${JSON.stringify({cell: 4, board: ownTurnBoard})}`],
  'start a match': () => ['start a match'],
  'answer the request': () => []
}

const entered = (h: PageHarness): string => h.netcode.calls.findLast(call => call.startsWith('enter '))?.slice('enter '.length) ?? ''

const shows: {readonly [S in NonNullable<Outcome['shows']>]: (h: PageHarness) => void} = {
  'the room view with the code and an empty board': h => {
    assert.equal(h.view.screen, 'room')
    assert.equal(h.view.code, entered(h))
    assert.ok(h.view.board.every(cell => cell === null))
  },
  'the lobby': h => assert.equal(h.view.screen, 'lobby'),
  'the lobby with the form error that it showed': h => {
    assert.equal(h.view.screen, 'lobby')
    assert.equal(h.view.formError, 'That is not a room code. Codes have 5 characters, like K7MXQ.')
  },
  'the room view with "you host", an empty board and no request of the game it left': h => {
    assert.equal(h.view.screen, 'room')
    assert.equal(h.view.code, null)
    assert.equal(h.view.hosting, true)
    assert.ok(h.view.board.every(cell => cell === null))
    assert.deepEqual(h.view.requests, [])
  },
  'That is not a room code. Codes have 5 characters, like K7MXQ.': h =>
    assert.equal(h.view.formError, 'That is not a room code. Codes have 5 characters, like K7MXQ.'),
  'the room view with the new code, an empty board and no request of the game it left': h => {
    assert.equal(h.view.code, 'HJKMN')
    assert.equal(h.view.hosting, false)
    assert.ok(h.view.board.every(cell => cell === null))
    assert.deepEqual(h.view.requests, [])
  },
  'the winning cells marked as winning, and no button that starts the next match': h => {
    assert.deepEqual(h.view.winning, [0, 1, 2])
    assert.equal(h.view.nextMatch, false)
  },
  '"you host", the winning cells marked as winning and no button that starts the next match': h => {
    assert.equal(h.view.hosting, true)
    assert.deepEqual(h.view.winning, [0, 1, 2])
    assert.equal(h.view.nextMatch, false)
  },
  'the room view without "you host", the next-match button and requests': h => {
    assert.equal(h.view.screen, 'room')
    assert.equal(h.view.hosting, false)
    assert.equal(h.view.nextMatch, false)
    assert.deepEqual(h.view.requests, [])
  },
  'the code and the copy button': h => assert.equal(h.view.code, code),
  'the invite link is being copied': h => assert.deepEqual(h.copies, [`https://games.when.party/tictactoe/#${code}`]),
  'the board with the marks of that snapshot': h => assert.deepEqual(h.view.board, ['X', null, null, null, 'O', null, null, null, null]),
  '"you host"': h => assert.equal(h.view.hosting, true),
  '"you host", the winning cells marked as winning and the button that starts the next match': h => {
    assert.equal(h.view.hosting, true)
    assert.deepEqual(h.view.winning, [0, 1, 2])
    assert.equal(h.view.nextMatch, true)
  },
  '"you host" and the button that starts the next match': h => {
    assert.equal(h.view.hosting, true)
    assert.equal(h.view.nextMatch, true)
  },
  '"you host" and the board with the marks of that snapshot': h => {
    assert.equal(h.view.hosting, true)
    assert.deepEqual(h.view.board, ['X', null, null, null, 'O', null, null, null, null])
  },
  'the winning cells marked as winning and the button that starts the next match': h => {
    assert.deepEqual(h.view.winning, [0, 1, 2])
    assert.equal(h.view.nextMatch, true)
  },
  'the button that starts the next match': h => assert.equal(h.view.nextMatch, true),
  'no button that starts the next match': h => assert.equal(h.view.nextMatch, false),
  'the winning cells marked as winning': h => assert.deepEqual(h.view.winning, [0, 1, 2]),
  'no cell marked as winning': h => assert.deepEqual(h.view.winning, []),
  'no cell marked as winning, and no button that starts the next match': h => {
    assert.deepEqual(h.view.winning, [])
    assert.equal(h.view.nextMatch, false)
  },
  'A player wants to join., with Let in and Refuse': h => {
    assert.deepEqual(h.view.requests, [3])
    assert.deepEqual(h.view.requestTexts, ['A player wants to join.Let inRefuse'])
  },
  'the request no more': h => assert.deepEqual(h.view.requests, [])
}

const stateOf = (h: PageHarness): State => {
  if (h.screen === 'room') {
    if (h.view.hosting) {
      return h.view.code === null ? 'starting' : 'hostRoom'
    }
    return h.tookSnapshot ? 'participantRoom' : 'entering'
  }
  if (h.screen === 'roomOver') {
    return h.view.code === null ? 'startFailed' : 'roomOver'
  }
  return h.screen
}

const run = async (state: State, event: Event, outcome: Outcome): Promise<void> => {
  request.answers = []
  const h = pageHarness()
  setups[state](h, event)
  assert.equal(state === 'loading' ? 'loading' : stateOf(h), state)
  const calls = h.netcode.calls.length
  const addressBefore = h.address
  const historyBefore = h.historyLength
  const htmlBefore = state === 'loading' ? '' : h.html
  await events[event](h, state)
  await Promise.resolve()
  assert.equal(stateOf(h), outcome.next)
  const expectedCalls = outcome.netcode === undefined ? [] : netcodeCalls[outcome.netcode](h)
  assert.deepEqual(h.netcode.calls.slice(calls), expectedCalls)
  if (outcome.netcode === 'answer the request') {
    assert.deepEqual(request.answers, ['let in'])
  }
  if (outcome.shows !== undefined) {
    const show = shows[outcome.shows]
    assert.ok(show, `no check of what the page shows: ${outcome.shows}`)
    show(h)
  } else if (event === 'moveRefused' || event === 'cannotStart' || event === 'cellClickOther' || event === 'moveAnsweredWithProblem') {
    assert.equal(h.html, htmlBefore)
  }
  const personMovedAddress = event === 'addressOtherCode' || event === 'addressSameCode' || event === 'addressNotCode'
  assert.equal(h.historyLength, historyBefore + (personMovedAddress ? 1 : 0))
  if (outcome.address === "the code in the netcode's form, replacing the history entry") {
    assert.equal(h.address, `${pageUrl}#${event === 'addressOtherCode' ? 'HJKMN' : code}`)
  } else if (outcome.address === 'no code') {
    assert.equal(h.address, pageUrl)
  } else {
    assert.equal(h.address, personMovedAddress || event === 'opensWithCode' ? `${pageUrl}#${h.hash}` : addressBefore)
  }
  if (outcome.cellsOfOwnTurn !== undefined) {
    if (stateOf(h) === 'entering') {
      h.on.snapshot(ownTurnSnapshot('entering'))
    }
    const moves = outcome.cellsOfOwnTurn === 'the empty ones are available, and a click on one makes the move'
    assert.deepEqual(
      h.view.playable,
      ownTurnBoard.map(cell => moves && cell === null)
    )
    const callsBeforeClick = h.netcode.calls.length
    h.person.cellClicked(4)
    assert.deepEqual(h.netcode.calls.slice(callsBeforeClick), moves ? netcodeCalls.act(h) : [])
  }
}

for (const [state, cells] of Object.entries(table)) {
  for (const [event, cell] of Object.entries(cells)) {
    if ('ids' in cell) {
      test(`${cell.ids.join(' ')} ${state}, ${event}`, () => run(state as State, event as Event, cell.outcome as Outcome))
    }
  }
}

const labels: {readonly [S in CopyState]: CopyLabel} = {copyInviteLink: 'Copy invite link', copied: 'Copied', copyFailed: 'Copy failed'}

const copySetups: {readonly [S in CopyState]: (h: PageHarness) => Promise<void>} = {
  copyInviteLink: async h => hostRoom(h),
  copied: async h => {
    hostRoom(h)
    h.person.copyPressed()
    await h.copyEnds(true)
  },
  copyFailed: async h => {
    hostRoom(h)
    h.person.copyPressed()
    await h.copyEnds(false)
  }
}

const copyEvents: {readonly [E in CopyEvent]: (h: PageHarness) => unknown} = {
  pressed: h => h.person.copyPressed(),
  copySucceeds: async h => {
    h.advance(1000)
    h.person.copyPressed()
    await h.copyEnds(true)
  },
  copyRefused: async h => {
    h.advance(1000)
    h.person.copyPressed()
    await h.copyEnds(false)
  },
  limitPasses: h => h.advance(2000),
  pageRunsAgainAfterLimit: h => {
    h.sleep(60_000)
    h.advance(0)
  },
  snapshotTaken: h => h.on.snapshot(view({number: 5})),
  gameEnds: h => h.on.ended({cause: 'idle'}),
  otherGameOrLobby: h => {
    h.person.leavePressed()
    h.hash = 'HJKMN'
    h.person.addressChanged()
  }
}

const runCopy = async (state: CopyState, event: CopyEvent, outcome: CopyOutcome): Promise<void> => {
  const h = pageHarness()
  await copySetups[state](h)
  assert.equal(h.view.copyLabel, labels[state])
  const said = h.said.length
  await copyEvents[event](h)
  assert.equal(h.view.copyLabel, labels[outcome.next])
  const copyTexts = {'the link was copied': ['Invite link copied.'], 'the link was not copied': ['Could not copy the invite link.']}
  assert.deepEqual(h.said.slice(said), outcome.says === undefined ? [] : copyTexts[outcome.says])
  if (outcome.limit === '2 seconds from this end') {
    h.advance(1999)
    assert.equal(h.view.copyLabel, labels[outcome.next])
    h.advance(1)
    assert.equal(h.view.copyLabel, 'Copy invite link')
  }
}

for (const [state, cells] of Object.entries(copyButton)) {
  for (const [event, cell] of Object.entries(cells)) {
    if ('ids' in cell) {
      test(`${cell.ids.join(' ')} copy button ${state}, ${event}`, () =>
        runCopy(state as CopyState, event as CopyEvent, cell.outcome as CopyOutcome))
    }
  }
}

test('2-1 2-4 the page reads the part of the address after # percent-decoded, or as it is when it does not decode', () => {
  const encoded = pageHarness('bc%20dfg')
  encoded.person.open()
  assert.deepEqual(encoded.netcode.calls, [`enter ${code}`])
  for (const hash of ['%', '%E0']) {
    const h = pageHarness(hash)
    h.person.open()
    assert.equal(h.view.screen, 'lobby')
  }
})

test('2-5 when the address changes to text that does not decode, the page leaves its game and shows the lobby', () => {
  const h = pageHarness()
  hostRoom(h)
  h.hash = '%E0'
  h.person.addressChanged()
  assert.equal(h.view.screen, 'lobby')
  assert.deepEqual(h.netcode.calls, ['start a game', 'leave'])
})

test('2-2 the lobby shows no form error from before a game that the page entered and left', () => {
  const h = pageHarness()
  h.person.open()
  h.person.submitted('K7MX')
  h.hash = code
  h.person.addressChanged()
  h.person.leavePressed()
  assert.equal(h.view.screen, 'lobby')
  assert.equal(h.view.formError, null)
})

test('2-2 the form tells that empty text is not a room code', () => {
  const h = pageHarness()
  h.person.open()
  h.person.submitted('')
  assert.equal(h.view.formError, 'That is not a room code. Codes have 5 characters, like K7MXQ.')
})

test('2-8 a click makes no move while the match is paused or on a taken cell, and a move names the board of the last snapshot', () => {
  const h = pageHarness()
  participantRoom(h)
  const xAt0: Game['board'] = ['X', null, null, null, null, null, null, null, null]
  const oToMove = (number: number, game: Partial<Game>): unknown =>
    h.on.snapshot(view({participant: 2, isHost: false, number, game: {...newGame(), board: xAt0, turn: 'O', ...game}}))
  h.on.canAct(true)
  oToMove(2, {away: {X: {lost: true, hiddenSince: null}, O: {lost: false, hiddenSince: null}}})
  h.person.cellClicked(1)
  oToMove(3, {})
  h.person.cellClicked(0)
  assert.deepEqual(h.netcode.calls, [`enter ${code}`])
  h.person.cellClicked(1)
  assert.deepEqual(h.netcode.calls, [`enter ${code}`, `act ${JSON.stringify({cell: 1, board: xAt0})}`])
})

test('2-9 the host page starts no match and shows no next-match button while no match has started and a seat is free', () => {
  const h = pageHarness()
  hostRoom(h)
  assert.equal(h.view.nextMatch, false)
  assert.deepEqual(h.netcode.calls, ['start a game'])
})

test('2-9 after "cannot start", the host page starts the first match at the next snapshot in which no match has started and both seats have players', () => {
  const h = pageHarness()
  hostRoom(h)
  h.on.snapshot(view({running: false, match: 0, seats: [1, 2], game: null, number: 2}))
  h.on.cannotStart?.()
  h.on.snapshot(view({running: false, match: 0, seats: [1, 2], game: null, number: 3}))
  assert.deepEqual(h.netcode.calls, ['start a game', 'start a match', 'start a match'])
})

test('2-10 the Refuse button refuses the join request', () => {
  const h = pageHarness()
  hostRoom(h)
  request.answers = []
  h.on.joinRequest(request)
  h.person.answered(3, false)
  assert.deepEqual(request.answers, ['refuse'])
  assert.deepEqual(h.view.requests, [])
})

test('2-9 2-10 after the end the requests and the next-match button are gone', () => {
  const h = pageHarness()
  hostRoom(h)
  h.on.snapshot(view({running: false, match: 1, game: won}))
  h.on.joinRequest(request)
  h.on.ended({cause: 'room closed'})
  assert.equal(h.view.nextMatch, false)
  assert.deepEqual(h.view.requests, [])
})

const requestOf = (number: number): JoinRequestAnswer => ({number, letIn() {}, refuse() {}})

test('2-10 a join request in a new game shows when a request of the game before had its number', () => {
  const h = pageHarness()
  hostRoom(h)
  h.on.joinRequest(requestOf(2))
  h.person.leavePressed()
  h.person.startPressed()
  h.on.code(code)
  h.on.snapshot(view({running: false, match: 0, seats: [1, null], game: null}))
  h.on.joinRequest(requestOf(2))
  assert.deepEqual(h.view.requests, [2])
})

const busyHostRoom = (h: PageHarness, requests: readonly number[] = [7, 5, 3]): void => {
  hostRoom(h)
  h.on.snapshot(view({running: false, match: 1, seats: [1, 2], game: won, number: 2}))
  for (const number of requests) {
    h.on.joinRequest(requestOf(number))
  }
  assert.equal(h.view.nextMatch, true)
}

const requestsFor = (event: FocusEvent): readonly number[] =>
  event === 'focusedRequestGoneOnlyEarlierShown' ? [9, 7, 3, 5] : event === 'focusedRequestGoneNoneShown' ? [5] : [7, 5, 3]

const focusSetups: {readonly [S in FocusState]: (h: PageHarness, event: FocusEvent) => void} = {
  lobbyControl: h => {
    h.person.open()
    h.focused = {on: 'lobby'}
  },
  status: (h, event) => {
    if (event === 'codeAppears') {
      h.person.open()
      h.focused = {on: 'lobby'}
      h.person.startPressed()
      assert.deepEqual(h.focused, {on: 'status'})
    } else {
      busyHostRoom(h)
      h.focused = {on: 'status'}
    }
  },
  roomControl: (h, event) => {
    if (event === 'codeAppears') {
      h.person.open()
      h.focused = {on: 'lobby'}
      h.person.startPressed()
    } else {
      busyHostRoom(h)
    }
    h.focused = {on: 'room'}
  },
  requestButton: (h, event) => {
    busyHostRoom(h, requestsFor(event))
    h.focused = {on: 'request', number: 5, button: 'refuse'}
  },
  nextMatchButton: h => {
    busyHostRoom(h)
    h.focused = {on: 'nextMatch'}
  },
  none: (h, event) => {
    if (event === 'roomReplacesLobby') {
      h.person.open()
    } else if (event === 'codeAppears') {
      h.person.open()
      h.person.startPressed()
    } else {
      busyHostRoom(h)
    }
    h.focused = {on: 'none'}
  }
}

const focusEvents: {readonly [E in FocusEvent]: (h: PageHarness) => void} = {
  roomReplacesLobby: h => h.person.startPressed(),
  codeAppears: h => h.on.code(code),
  lobbyReplacesRoom: h => h.person.leavePressed(),
  focusedRequestGoneLaterShown: h => h.person.answered(5, false),
  focusedRequestGoneOnlyEarlierShown: h => h.on.requestEnded(5),
  focusedRequestGoneNoneShown: h => h.person.answered(5, true),
  otherRequestGone: h => h.on.requestEnded(7),
  nextMatchButtonGone: h => h.on.snapshot(view({running: true, match: 2, number: 3})),
  otherChange: h => (h.view.screen === 'lobby' ? h.person.submitted('K7MX') : h.on.serverLost())
}

const targets: {readonly [F in FocusOutcome['focus']]: Target | null} = {
  stays: null,
  'the status': {to: 'status'},
  'the copy button': {to: 'copy'},
  'the button that starts a game': {to: 'start'},
  'the button of the same kind of the first later request': {to: 'request', number: 3, button: 'refuse'},
  'the button of the same kind of the last earlier request': {to: 'request', number: 3, button: 'refuse'},
  'the cell in row 1, column 1': {to: 'firstCell'}
}

for (const [state, cells] of Object.entries(focus)) {
  for (const [event, cell] of Object.entries(cells)) {
    if ('ids' in cell) {
      test(`${cell.ids.join(' ')} focus ${state}, ${event}`, () => {
        const h = pageHarness()
        focusSetups[state as FocusState](h, event as FocusEvent)
        const moves = h.focusMoves.length
        focusEvents[event as FocusEvent](h)
        const target = targets[(cell.outcome as FocusOutcome).focus]
        assert.deepEqual(h.focusMoves.slice(moves), target === null ? [] : [target])
      })
    }
  }
}

test('2-21 the focus goes to the first request that came after the gone one, keeps the kind of its button, and follows the order in which the netcode told the requests', () => {
  const h = pageHarness()
  busyHostRoom(h, [9, 5, 3, 1])
  h.focused = {on: 'request', number: 5, button: 'letIn'}
  h.person.answered(5, true)
  assert.deepEqual(h.focusMoves.at(-1), {to: 'request', number: 3, button: 'letIn'})
})

test('2-21 a code submitted in the lobby shows the room view with its code and moves the focus once, to the status', () => {
  const h = pageHarness()
  h.person.open()
  h.focused = {on: 'lobby'}
  const moves = h.focusMoves.length
  h.person.submitted(code)
  assert.deepEqual(h.focusMoves.slice(moves), [{to: 'status'}])
})

const announcementSetups: {readonly [S in AnnouncementState]: (h: PageHarness) => void} = {
  visible: h => hostRoom(h),
  hidden: h => {
    hostRoom(h)
    h.on.joinRequest(requestOf(9))
    h.visible = false
    h.person.visibilityChanged()
  },
  hiddenWithUntold: h => {
    hostRoom(h)
    h.visible = false
    h.person.visibilityChanged()
    h.on.joinRequest(requestOf(5))
    h.on.joinRequest(requestOf(3))
  }
}

const announcementEvents: {readonly [E in AnnouncementEvent]: (h: PageHarness) => void} = {
  requestTold: h => h.on.joinRequest(requestOf(7)),
  untoldRequestEndsOthersLeft: h => h.on.requestEnded(5),
  lastUntoldRequestEnds: h => {
    h.on.requestEnded(5)
    h.person.answered(3, false)
  },
  gameEnds: h => h.on.ended({cause: 'room closed'}),
  becomesHidden: h => {
    h.visible = false
    h.person.visibilityChanged()
  },
  becomesVisible: h => {
    h.visible = true
    h.person.visibilityChanged()
  }
}

const sayings: {readonly [S in AnnouncementOutcome['says']]: readonly string[]} = {
  nothing: [],
  'a player wants to join': ['A player wants to join.'],
  'how many of the untold requests it shows': ['2 players want to join.']
}

const announcementStateOf = (h: PageHarness): AnnouncementState | 'visibleWithUntold' => {
  const said = h.said.length
  const visible = h.visible
  if (visible) {
    h.visible = false
    h.person.visibilityChanged()
  }
  h.visible = true
  h.person.visibilityChanged()
  const untold = h.said.length > said
  if (!visible) {
    return untold ? 'hiddenWithUntold' : 'hidden'
  }
  return untold ? 'visibleWithUntold' : 'visible'
}

for (const [state, cells] of Object.entries(requestAnnouncement)) {
  for (const [event, cell] of Object.entries(cells)) {
    if ('ids' in cell) {
      test(`${cell.ids.join(' ')} request announcement ${state}, ${event}`, () => {
        const h = pageHarness()
        announcementSetups[state as AnnouncementState](h)
        const said = h.said.length
        announcementEvents[event as AnnouncementEvent](h)
        const outcome = cell.outcome as AnnouncementOutcome
        assert.deepEqual(h.said.slice(said), sayings[outcome.says])
        assert.equal(announcementStateOf(h), outcome.next)
      })
    }
  }
}

test('2-22 one request told while the page was hidden is said as one player who wants to join', () => {
  const h = pageHarness()
  hostRoom(h)
  h.visible = false
  h.person.visibilityChanged()
  h.on.joinRequest(requestOf(5))
  h.visible = true
  h.person.visibilityChanged()
  assert.deepEqual(h.said, ['A player wants to join.'])
})

test('2-17 each cell is named by its row and its column, counted from 1 at the top left, and the mark in it or that it is empty', () => {
  const h = pageHarness()
  participantRoom(h)
  h.on.snapshot(
    view({participant: 2, isHost: false, number: 2, game: {...newGame(), board: [null, null, 'O', null, 'X', null, null, null, null]}})
  )
  assert.deepEqual(h.view.names, [
    'Row 1, column 1, empty',
    'Row 1, column 2, empty',
    'Row 1, column 3, O',
    'Row 2, column 1, empty',
    'Row 2, column 2, X',
    'Row 2, column 3, empty',
    'Row 3, column 1, empty',
    'Row 3, column 2, empty',
    'Row 3, column 3, empty'
  ])
})

test('2-24 the region of announcements holds only the last of them', async () => {
  const h = pageHarness()
  hostRoom(h)
  h.person.copyPressed()
  await h.copyEnds(true)
  h.on.joinRequest(requestOf(5))
  assert.deepEqual(h.said, ['Invite link copied.', 'A player wants to join.'])
  assert.deepEqual(
    [...h.window.document.querySelector('[aria-live]')!.children].map(each => each.textContent),
    ['A player wants to join.']
  )
})
