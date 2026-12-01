import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Json} from '@whenparty/netcode'
import {newGame, rules, type Game} from '../tictactoe.ts'

const game = newGame()
const won: Game = {...game, board: ['X', 'X', 'X', 'O', 'O', null, null, null, null], result: {kind: 'win', mark: 'X', cells: [0, 1, 2]}}

const states: readonly (readonly [string, unknown, boolean])[] = [
  ['a new game', game, true],
  ['a won game', won, true],
  [
    'a game paused by a player lost and one hidden',
    {...game, away: {X: {lost: true, hiddenSince: null}, O: {lost: false, hiddenSince: 0}}},
    true
  ],
  ['a draw', {...game, result: {kind: 'draw'}}, true],
  ['a match over because O was hidden too long', {...game, result: {kind: 'hidden', seat: 'O'}}, true],
  ['a match over because X left', {...game, result: {kind: 'left', seat: 'X'}}, true],
  ['nothing', null, false],
  ['a list', [game], false],
  ['a board of 8 cells', {...game, board: game.board.slice(1)}, false],
  ['a board with a cell that holds neither mark', {...game, board: ['Z', ...game.board.slice(1)]}, false],
  ['a turn of no seat', {...game, turn: 'Z'}, false],
  ['away without O', {...game, away: {X: game.away.X}}, false],
  ['away of X that is not a record', {...game, away: {...game.away, X: 'lost'}}, false],
  ['lost that is not true or false', {...game, away: {...game.away, X: {lost: 1, hiddenSince: null}}}, false],
  ['a hidden time below 0', {...game, away: {...game.away, O: {lost: false, hiddenSince: -1}}}, false],
  ['a hidden time that is not a whole number', {...game, away: {...game.away, O: {lost: false, hiddenSince: 1.5}}}, false],
  ['a result of another kind', {...game, result: {kind: 'forfeit'}}, false],
  ['a result that is a text', {...game, result: 'draw'}, false],
  ['a win of no mark', {...won, result: {kind: 'win', mark: 'Z', cells: [0, 1, 2]}}, false],
  ['a win with a cell off the board', {...won, result: {kind: 'win', mark: 'X', cells: [0, 1, 9]}}, false],
  ['a win with a cell below 0', {...won, result: {kind: 'win', mark: 'X', cells: [-1, 1, 2]}}, false],
  ['a win without cells', {...won, result: {kind: 'win', mark: 'X'}}, false],
  ['a seat away too long that is no seat', {...game, result: {kind: 'hidden', seat: 'Z'}}, false],
  ['a seat that left that is no seat', {...game, result: {kind: 'left', seat: null}}, false]
]

for (const [name, state, valid] of states) {
  test(`a state from a record or a snapshot passes "is state" only in the form of a game: ${name}`, () => {
    assert.equal(rules.isState(state as Json), valid)
  })
}
