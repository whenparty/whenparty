import assert from 'node:assert/strict'
import {test} from 'node:test'
import {getByRole} from '@testing-library/dom'
import {newGame, type Cell, type Game, type Mark, type Result} from '../tictactoe.ts'
import type {JoinRequestAnswer} from '@whenparty/netcode'
import {lastMove, rows, rulesErrorNote, serverLostNote} from './3-status.states.ts'
import {pageHarness, view, type FakePage as PageHarness, type Played} from './fake-netcode.ts'

const code = 'BCDFG'

const statusAfter = (played: Played): string => {
  const h = pageHarness(code)
  h.person.open()
  h.on.snapshot(view(played))
  return h.view.status
}

const drawn: Game = {...newGame(), result: {kind: 'draw'}}
const waitingForPlayer = 'Waiting for a second player. Send them the code.'

const hostPage = (): PageHarness => {
  const h = pageHarness()
  h.person.open()
  h.person.startPressed()
  h.on.code(code)
  h.on.snapshot(view({running: false, match: 0, seats: [1, null], game: null}))
  return h
}

const away = (game: Game, mark: Mark, how: 'lost' | 'hidden' = 'lost'): Game => ({
  ...game,
  away: {...game.away, [mark]: how === 'lost' ? {lost: true, hiddenSince: null} : {lost: false, hiddenSince: 7}}
})
const ended = (result: Result): Game => ({...newGame(), result})
const spectator = {participant: 3, isHost: false}
const playerO = {participant: 2, isHost: false}

const snapshotStatuses: readonly (readonly [string, Played, string])[] = [
  [
    'O left and its seat is free',
    {running: false, game: ended({kind: 'left', seat: 'O'}), seats: [1, null]},
    'O left, so the match is over. Send the code to a new player.'
  ],
  [
    'X left and its seat is free',
    {...playerO, running: false, game: ended({kind: 'left', seat: 'X'}), seats: [null, 2]},
    'X left, so the match is over. Send the code to a new player.'
  ],
  [
    'O left and a new player took its seat',
    {running: false, game: ended({kind: 'left', seat: 'O'}), seats: [1, 3]},
    'Ready for the next match.'
  ],
  ['no match has started and a seat is free', {running: false, match: 0, game: null, seats: [1, null]}, waitingForPlayer],
  [
    'X won and a seat is free',
    {...spectator, running: false, game: ended({kind: 'win', mark: 'X', cells: [0, 1, 2]}), seats: [1, null]},
    waitingForPlayer
  ],
  ['a draw and a seat is free', {running: false, game: ended({kind: 'draw'}), seats: [1, null]}, waitingForPlayer],
  [
    'O was away too long and its seat is free',
    {running: false, game: ended({kind: 'hidden', seat: 'O'}), seats: [1, null]},
    waitingForPlayer
  ],
  [
    'X was away too long and a seat is free',
    {running: false, game: ended({kind: 'hidden', seat: 'X'}), seats: [1, null]},
    waitingForPlayer
  ],
  ['O was away too long', {running: false, game: ended({kind: 'hidden', seat: 'O'})}, 'O was away too long, so the match is over.'],
  [
    'O was away too long, told to a new player',
    {...spectator, running: false, game: ended({kind: 'hidden', seat: 'O'}), seats: [1, 3]},
    'O was away too long, so the match is over.'
  ],
  [
    'X was away too long',
    {running: false, game: ended({kind: 'hidden', seat: 'X'}), seats: [1, 3]},
    'X was away too long, so the match is over.'
  ],
  ['X won, told to X', {running: false, game: ended({kind: 'win', mark: 'X', cells: [0, 1, 2]})}, 'X wins in the top row.'],
  ['X won, told to O', {...playerO, running: false, game: ended({kind: 'win', mark: 'X', cells: [0, 1, 2]})}, 'X wins in the top row.'],
  ['a draw', {running: false, game: ended({kind: 'draw'})}, 'Draw.'],
  ['no match has started and both seats have players', {running: false, match: 0, game: null}, 'Ready for the next match.'],
  ['X lost and O hidden', {game: away(away(newGame(), 'X'), 'O', 'hidden')}, 'Paused: both players are away.'],
  ['O lost', {game: away(newGame(), 'O')}, 'Paused: O is away. The match goes on when they are back.'],
  ['X hidden', {game: away(newGame(), 'X', 'hidden')}, 'Paused: X is away. The match goes on when they are back.'],
  ['a spectator, X to move', spectator, 'You are watching. X to move.'],
  ['a spectator, O to move', {...spectator, game: {...newGame(), turn: 'O'}}, 'You are watching. O to move.'],
  ['X, X to move', {}, 'Your turn. You are X.'],
  ['O, O to move', {...playerO, game: {...newGame(), turn: 'O'}}, 'Your turn. You are O.'],
  ['O, X to move', playerO, 'You are O. X to move.'],
  ['X, O to move', {game: {...newGame(), turn: 'O'}}, 'You are X. O to move.']
]

for (const [name, played, text] of snapshotStatuses) {
  test(`3-1 the status of a snapshot: ${name}`, () => assert.equal(statusAfter(played), text))
}

test('3-1 3-2 the lost server and a rules error go, in this order, before the text of the next row and before the last move', () => {
  const h = hostPage()
  h.on.snapshot(view({running: false, match: 0, seats: [1, 2], game: null, number: 2}))
  h.on.serverLost()
  assert.equal(h.view.status, 'New players cannot join right now: the game server is out of reach. Ready for the next match.')
  h.on.rulesError()
  assert.equal(
    h.view.status,
    'New players cannot join right now: the game server is out of reach. This game has an error. Ready for the next match.'
  )
  h.on.snapshot(view({game: gameOn('......X..'), number: 3}))
  h.on.snapshot(view({game: gameOn('..O...X..'), number: 4}))
  assert.equal(
    h.view.status,
    'New players cannot join right now: the game server is out of reach. This game has an error. O in row 1, column 3. Your turn. You are X.'
  )
})

type RowTable = typeof rows
type RowState = keyof RowTable
type Event = keyof RowTable[RowState]
type RowOutcome = Extract<RowTable[RowState][Event], {readonly outcome: unknown}>['outcome']
type NoteTable = typeof serverLostNote
type NoteState = keyof NoteTable
type NoteOutcome = Extract<NoteTable[NoteState][Event], {readonly outcome: unknown}>['outcome']

const otherCode = 'HJKMN'
const lostServer = 'New players cannot join right now: the game server is out of reach.'
const gameError = 'This game has an error.'
const hostAlone = view({running: false, match: 0, seats: [1, null], game: null})
const hostPlaying = view({number: 2})
const participantPlaying = view({participant: 2, isHost: false})
const participantNext = view({participant: 2, isHost: false, number: 2, game: {...newGame(), turn: 'O'}})

const request: JoinRequestAnswer = {number: 3, letIn: () => {}, refuse: () => {}}

type Page = {readonly h: PageHarness; last: string; host: boolean}

const lobby = (): Page => {
  const h = pageHarness()
  h.person.open()
  return {h, last: '', host: false}
}

const creating = (): Page => {
  const page = lobby()
  page.h.person.startPressed()
  return {...page, host: true}
}

const entering = (): Page => {
  const h = pageHarness(code)
  h.person.open()
  h.on.entering()
  return {h, last: '', host: false}
}

const waiting = (host: 'decides' | 'offline') => (): Page => {
  const page = entering()
  page.h.on.waiting(host)
  return page
}

const hostPlays = (): Page => {
  const page = creating()
  page.h.on.code(code)
  page.h.on.snapshot(hostAlone)
  page.last = waitingForPlayer
  return page
}

const hostReady = (): Page => {
  const page = hostPlays()
  page.h.on.snapshot(view({running: false, match: 1, seats: [1, 2], game: drawn, number: 2}))
  page.last = 'Draw.'
  return page
}

const hostPlaysOrReady = (event: Event): Page => (event === 'startNextPressed' ? hostReady() : hostPlays())

const participantPlays = (): Page => {
  const page = entering()
  page.h.on.snapshot(participantPlaying)
  page.last = 'You are O. X to move.'
  return page
}

const hostAway = (): Page => {
  const page = participantPlays()
  page.h.on.hostAway()
  return page
}

const over = (): Page => {
  const page = hostPlays()
  page.h.on.ended({cause: 'room closed'})
  return page
}

const participantOnly = new Set<Event>(['hostAwayTold', 'hostBackTold', 'waitingDecidesTold', 'waitingOfflineTold', 'enteringTold'])

const unopened = (): Page => ({h: pageHarness(code), last: '', host: false})

const needsCode = new Set<Event>(['addressSameCode', 'copyPressed', 'copyEnds', 'copyLimitPasses'])

const rowSetups: {readonly [S in RowState]: (event: Event) => Page} = {
  none: event => (event === 'opensWithCode' ? unopened() : lobby()),
  creating: event => {
    const page = creating()
    if (needsCode.has(event)) {
      page.h.on.code(code)
    }
    return page
  },
  waitingDecides: waiting('decides'),
  waitingOffline: waiting('offline'),
  entering,
  playing: event => (participantOnly.has(event) ? participantPlays() : hostPlaysOrReady(event)),
  hostAway,
  over
}

const fire: {readonly [E in Event]: (page: Page) => unknown} = {
  startPressed: ({h}) => h.person.startPressed(),
  opensWithCode: ({h}) => {
    h.person.open()
    h.on.entering()
  },
  formCode: ({h}) => {
    h.person.submitted(code)
    h.on.entering()
  },
  addressOtherCode: ({h}) => {
    h.hash = otherCode
    h.person.addressChanged()
    h.on.entering()
  },
  addressSameCode: ({h}) => {
    h.hash = code
    h.person.addressChanged()
  },
  leavePressed: ({h}) => h.person.leavePressed(),
  addressNotCode: ({h}) => {
    h.hash = ''
    h.person.addressChanged()
  },
  copyPressed: ({h}) => h.person.copyPressed(),
  copyEnds: async ({h}) => {
    h.person.copyPressed()
    await h.copyEnds(true)
  },
  copyLimitPasses: async ({h}) => {
    h.person.copyPressed()
    await h.copyEnds(true)
    h.advance(2000)
  },
  cellClicked: ({h}) => h.person.cellClicked(4),
  startNextPressed: ({h}) => h.person.startNextPressed(),
  requestAnswered: ({h}) => {
    h.on.joinRequest(request)
    h.person.answered(request.number, true)
  },
  codeTold: ({h}) => h.on.code(code),
  waitingDecidesTold: ({h}) => h.on.waiting('decides'),
  waitingOfflineTold: ({h}) => h.on.waiting('offline'),
  enteringTold: ({h}) => h.on.entering(),
  snapshotTaken: page => {
    if (page.host) {
      page.h.on.snapshot(hostPlaying)
      page.last = 'Your turn. You are X.'
    } else {
      page.h.on.snapshot(participantNext)
      page.last = 'Your turn. You are O.'
    }
  },
  hostAwayTold: ({h}) => h.on.hostAway(),
  hostBackTold: ({h}) => h.on.hostBack(),
  serverLostTold: ({h}) => h.on.serverLost(),
  serverBackTold: ({h}) => {
    h.on.serverLost()
    h.on.serverBack()
  },
  rulesErrorTold: ({h}) => h.on.rulesError(),
  canActTold: ({h}) => h.on.canAct(true),
  moveRefused: ({h}) => h.on.refused?.(1),
  joinRequestTold: ({h}) => h.on.joinRequest(request),
  requestEndedTold: ({h}) => h.on.requestEnded(request.number),
  cannotStartTold: ({h}) => h.on.cannotStart?.(),
  failsOrEnds: page => {
    if (page.last === '') {
      page.h.on.failed({cause: 'offline'})
    } else {
      page.h.on.ended({cause: 'room closed'})
    }
  }
}

const endText = (page: Page): string =>
  page.last === '' ? 'Cannot reach the game server. Check your internet connection.' : 'The room is closed, so the game is over.'

const rowText = (page: Page, outcome: RowOutcome, before: Page): string => {
  const shownCode = page.h.view.code ?? code
  switch (outcome.row) {
    case 'that the page creates a room':
      return 'Creating a room…'
    case 'the room code, and that the page waits for its host to let the person in':
      return `Waiting for the host of ${shownCode} to let you in…`
    case 'the room code, and that the page waits for its host to come back':
      return `Waiting for the host of ${shownCode} to come back…`
    case 'the room code, and that the page looks for that room':
      return `Looking for room ${shownCode}…`
    case 'that the connection to the host is lost, and that the game goes on when it is back':
      return 'The connection to the host is lost. The game goes on when it is back.'
    case 'the status of the last snapshot that the page took':
      return page.last
    case 'the text of 4-1':
      return endText(before)
  }
}

for (const [state, cells] of Object.entries(rows)) {
  for (const [event, cell] of Object.entries(cells)) {
    if (!('ids' in cell)) {
      continue
    }
    test(`${cell.ids.join(' ')} status row ${state}, ${event}`, async () => {
      const page = rowSetups[state as RowState](event as Event)
      const before = {...page}
      await fire[event as Event](page)
      const {status} = page.h.view
      assert.ok(status.endsWith(rowText(page, cell.outcome, before)), `${status} ends with ${rowText(page, cell.outcome, before)}`)
    })
  }
}

const noteSetups = (note: 'serverLost' | 'rulesError') => {
  const cause = (page: Page): Page => {
    if (note === 'serverLost') {
      page.h.on.serverLost()
    } else {
      page.h.on.rulesError()
    }
    return page
  }
  const noCause = (event: Event): Page => {
    switch (event) {
      case 'startPressed':
      case 'formCode':
        return lobby()
      case 'opensWithCode':
        return unopened()
      case 'codeTold':
        return creating()
      case 'waitingDecidesTold':
      case 'waitingOfflineTold':
      case 'enteringTold':
        return entering()
      case 'hostAwayTold':
        return participantPlays()
      case 'hostBackTold':
        return hostAway()
      default:
        return hostPlaysOrReady(event)
    }
  }
  return {noCause, causeHolds: (event: Event) => cause(hostPlaysOrReady(event))}
}

const noteTests = (name: string, table: NoteTable, note: 'serverLost' | 'rulesError', text: string): void => {
  const setups = noteSetups(note)
  for (const [state, cells] of Object.entries(table)) {
    for (const [event, cell] of Object.entries(cells)) {
      if (!('ids' in cell)) {
        continue
      }
      test(`${cell.ids.join(' ')} ${name} ${state}, ${event}`, async () => {
        const page = state === 'noCause' ? setups.noCause(event as Event) : setups.causeHolds(event as Event)
        await fire[event as Event](page)
        if (event === 'leavePressed' || event === 'addressNotCode') {
          page.h.person.startPressed()
          page.h.on.code(code)
          page.h.on.snapshot(hostAlone)
        }
        assert.equal(page.h.view.status.includes(text), (cell.outcome as NoteOutcome).next === 'causeHolds')
      })
    }
  }
}

noteTests('lost-server note', serverLostNote, 'serverLost', lostServer)
noteTests('rules-error note', rulesErrorNote, 'rulesError', gameError)

test('3-1 a page that entered shows that it looks for the room until its first snapshot, also when the host returns by record and a rules error comes first', () => {
  const h = pageHarness(code)
  h.person.open()
  assert.equal(h.view.status, `Looking for room ${code}…`)
  h.on.entering()
  h.on.rulesError()
  assert.equal(h.view.status, `${gameError} Looking for room ${code}…`)
  h.on.snapshot(hostAlone)
  assert.equal(h.view.status, `${gameError} ${waitingForPlayer}`)
})

const gameOn = (cells: string, result: Result | null = null): Game => {
  const board = [...cells].map((cell): Cell => (cell === 'X' || cell === 'O' ? cell : null))
  const count = (mark: Mark): number => board.filter(cell => cell === mark).length
  return {...newGame(), board, turn: count('X') > count('O') ? 'O' : 'X', result}
}

type Role = 'X' | 'O' | 'spectator'

const seatsOf: {readonly [R in Role]: {readonly participant: number; readonly isHost: boolean}} = {
  X: {participant: 1, isHost: true},
  O: {participant: 2, isHost: false},
  spectator: {participant: 3, isHost: false}
}

type Taken = Omit<Played, 'game'> & {readonly cells: string; readonly result?: Result | null; readonly away?: Mark}

const statusAfterAll = (role: Role, ...taken: readonly Taken[]): string => {
  const h = pageHarness(code)
  h.person.open()
  for (const [index, {cells, result = null, away: awayMark, ...rest}] of taken.entries()) {
    const game = gameOn(cells, result)
    h.on.snapshot(view({...seatsOf[role], number: index + 1, ...rest, game: awayMark === undefined ? game : away(game, awayMark)}))
  }
  return h.view.status
}

const xAt6 = {cells: '......X..'}
const oAt2 = {cells: '..O...X..'}

test('3-1 3-2 the status of a spectator tells first the last move', () => {
  assert.equal(statusAfterAll('spectator', xAt6, oAt2), 'O in row 1, column 3. You are watching. X to move.')
})

test('3-2 the status tells the row and the column of the cell of the last move, counted from the top and from the left', () => {
  const words = [
    'row 1, column 1',
    'row 1, column 2',
    'row 1, column 3',
    'row 2, column 1',
    'row 2, column 2',
    'row 2, column 3',
    'row 3, column 1',
    'row 3, column 2',
    'row 3, column 3'
  ]
  for (const [cell, place] of words.entries()) {
    const cells = '.........'.slice(0, cell) + 'X' + '.........'.slice(cell + 1)
    assert.equal(statusAfterAll('O', {cells: '.........'}, {cells}), `X in ${place}. Your turn. You are O.`)
  }
})

test('3-2 after a recovery of the host, which changes its term, the status tells no move for one new mark, and tells the next move', () => {
  assert.equal(statusAfterAll('X', xAt6, {...oAt2, term: 2}), 'Your turn. You are X.')
  assert.equal(statusAfterAll('O', xAt6, oAt2, {...xAt6, term: 2}), 'Your turn. You are O.')
  assert.equal(
    statusAfterAll('O', xAt6, oAt2, {...xAt6, term: 2}, {cells: '......X.X', term: 2}),
    'X in row 3, column 3. Your turn. You are O.'
  )
})

test('3-2 the first move of another match is told', () => {
  assert.equal(
    statusAfterAll('O', xAt6, {cells: '.........', match: 2}, {...xAt6, match: 2}),
    'X in row 3, column 1. Your turn. You are O.'
  )
})

test('3-1 3-2 a paused match, a draw and the end of a match tell no move, and the move comes back after a pause', () => {
  assert.equal(statusAfterAll('X', xAt6, {...oAt2, away: 'O'}), 'Paused: O is away. The match goes on when they are back.')
  assert.equal(statusAfterAll('X', xAt6, {...oAt2, away: 'O'}, oAt2), 'O in row 1, column 3. Your turn. You are X.')
  assert.equal(statusAfterAll('X', {cells: 'XOXXOOOX.'}, {cells: 'XOXXOOOXX', running: false, result: {kind: 'draw'}}), 'Draw.')
  assert.equal(
    statusAfterAll('X', xAt6, {...oAt2, running: false, result: {kind: 'hidden', seat: 'X'}}),
    'X was away too long, so the match is over.'
  )
  assert.equal(
    statusAfterAll('X', {cells: 'XX.OO....'}, {cells: 'XXXOO....', running: false, result: {kind: 'win', mark: 'X', cells: [0, 1, 2]}}),
    'X wins in the top row.'
  )
})

const winBy = (mark: Mark, cells: readonly number[]): string =>
  statusAfterAll('X', {cells: '.........', running: false, result: {kind: 'win', mark, cells}})

const winningLines: readonly (readonly [Mark, readonly number[], string])[] = [
  ['X', [0, 1, 2], 'X wins in the top row.'],
  ['X', [3, 4, 5], 'X wins in the middle row.'],
  ['X', [6, 7, 8], 'X wins in the bottom row.'],
  ['O', [0, 3, 6], 'O wins in the left column.'],
  ['O', [1, 4, 7], 'O wins in the middle column.'],
  ['O', [2, 5, 8], 'O wins in the right column.'],
  ['X', [0, 4, 8], 'X wins in the diagonal from top left to bottom right.'],
  ['X', [2, 4, 6], 'X wins in the diagonal from top right to bottom left.'],
  ['X', [0, 1, 2, 3, 6], 'X wins in the top row and the left column.'],
  ['X', [0, 1, 2, 4, 8], 'X wins in the top row and the diagonal from top left to bottom right.'],
  ['X', [0, 3, 4, 6, 8], 'X wins in the left column and the diagonal from top left to bottom right.'],
  ['X', [0, 2, 4, 6, 8], 'X wins in the diagonal from top left to bottom right and the diagonal from top right to bottom left.'],
  ['X', [0, 4], 'X wins.'],
  ['X', [], 'X wins.']
]

for (const [mark, cells, text] of winningLines) {
  test(`3-3 the winning lines of the cells ${cells.join(', ') || 'none'}`, () => assert.equal(winBy(mark, cells), text))
}

type MoveTable = typeof lastMove
type MoveState = keyof MoveTable
type MoveEvent = keyof MoveTable[MoveState]
type MoveOutcome = Extract<MoveTable[MoveState][MoveEvent], {readonly outcome: unknown}>['outcome']

type MovePage = Page & {cells: string; match: number; term: number; number: number}

const marked = (cells: string, count: number): string => {
  let next = cells
  for (let added = 0; added < count; added += 1) {
    const marks = [...next].filter(cell => cell !== '.').length
    const free = [8, 0, 4, 1, 5, 3, 7, 2, 6].find(cell => next[cell] === '.') ?? 0
    next = next.slice(0, free) + (marks % 2 === 0 ? 'X' : 'O') + next.slice(free + 1)
  }
  return next
}

const take = (
  page: MovePage,
  cells: string,
  change: {readonly match?: number; readonly term?: number; readonly running?: boolean} = {}
): void => {
  page.cells = cells
  page.match = change.match ?? page.match
  page.term = change.term ?? page.term
  page.number += 1
  page.h.on.snapshot(
    view({
      game: gameOn(cells),
      running: change.running ?? true,
      match: page.match,
      term: page.term,
      number: page.number,
      ...(page.host ? seatsOf.X : seatsOf.O)
    })
  )
}

const asMovePage = (page: Page, last: string): MovePage => ({...page, last, cells: xAt6.cells, match: 1, term: 1, number: 0})

const moveSetups: {readonly [S in MoveState]: (event: MoveEvent) => MovePage} = {
  noSnapshot: event => {
    switch (event) {
      case 'startPressed':
      case 'formCode':
        return asMovePage(lobby(), '')
      case 'opensWithCode':
        return asMovePage(unopened(), '')
      case 'codeTold':
        return asMovePage(creating(), '')
      default:
        return asMovePage(entering(), '')
    }
  },
  noMove: event => {
    const playing = participantOnly.has(event as Event) ? entering() : creating()
    if (playing.host) {
      playing.h.on.code(code)
    }
    const page = asMovePage(playing, 'playing')
    take(page, xAt6.cells)
    if (event === 'startNextPressed') {
      take(page, xAt6.cells, {running: false})
    }
    return page
  },
  moveKnown: event => {
    const page = moveSetups.noMove(event === 'startNextPressed' ? 'cellClicked' : event)
    take(page, oAt2.cells)
    if (event === 'startNextPressed') {
      take(page, oAt2.cells, {running: false})
    }
    return page
  },
  over: event => {
    const page = moveSetups.moveKnown(event)
    page.h.on.ended({cause: 'room closed'})
    return page
  }
}

const fireMove: {readonly [E in MoveEvent]: (page: MovePage) => unknown} = {
  ...fire,
  firstSnapshotTaken: page => take(page, page.cells),
  otherHostTermTaken: page => take(page, page.cells, {term: page.term + 1}),
  otherMatchTaken: page => take(page, marked(page.cells, 1), {match: page.match + 1}),
  sameBoardTaken: page => take(page, page.cells),
  oneNewMarkTaken: page => take(page, marked(page.cells, 1)),
  otherBoardTaken: page => take(page, marked(page.cells, 2))
}

const namesAMove = (page: MovePage, probe: 'sameBoard' | 'oneNewMark'): boolean => {
  const {h} = page
  if (h.screen === 'roomOver') {
    h.person.leavePressed()
  }
  if (h.screen === 'lobby') {
    h.person.startPressed()
    h.on.code(code)
    page.host = true
  }
  take(page, probe === 'sameBoard' ? page.cells : marked(page.cells, 1))
  if (h.view.status.startsWith('The connection to the host is lost.')) {
    h.on.hostBack()
  }
  return /[XO] in row [1-3], column [1-3]\./.test(h.view.status)
}

const stateAfter = async (state: MoveState, event: MoveEvent): Promise<MoveState> => {
  const run = async (): Promise<MovePage> => {
    const page = moveSetups[state](event)
    await fireMove[event](page)
    return page
  }
  if ((await run()).h.screen === 'roomOver') {
    return 'over'
  }
  if (namesAMove(await run(), 'sameBoard')) {
    return 'moveKnown'
  }
  return namesAMove(await run(), 'oneNewMark') ? 'noMove' : 'noSnapshot'
}

for (const [state, cells] of Object.entries(lastMove)) {
  for (const [event, cell] of Object.entries(cells)) {
    if (!('ids' in cell)) {
      continue
    }
    test(`${cell.ids.join(' ')} last move ${state}, ${event}`, async () => {
      assert.equal(await stateAfter(state as MoveState, event as MoveEvent), (cell.outcome as MoveOutcome).next)
    })
  }
}

test('3-4 the status is a status message, and a render that keeps its text does not write it again', async () => {
  const h = hostPage()
  const status = getByRole(h.window.document.body, 'status')
  let writes = 0
  new h.window.MutationObserver(records => (writes += records.length)).observe(status, {
    childList: true,
    characterData: true,
    subtree: true
  })
  h.person.copyPressed()
  await h.copyEnds(true)
  assert.equal(h.view.copyLabel, 'Copied')
  assert.equal(status.textContent, waitingForPlayer)
  assert.equal(writes, 0)
})
