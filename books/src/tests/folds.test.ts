import assert from 'node:assert/strict'
import {test} from 'node:test'
import {foldsAt, pageAt, placeAt, risenAt} from '../scripts/accordion/folds.ts'

const turns = [0, 20, 40]
const degree = Math.PI / 180
const nearly = (actual: number, expected: number): void => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`)

for (const {second, page} of [
  {second: 0, page: 0},
  {second: 18.29, page: 0},
  {second: 18.3, page: 1},
  {second: 38.29, page: 1},
  {second: 38.3, page: 2},
  {second: 100, page: 2}
]) {
  test(`the accordion and the voice part: at second ${second} the reader is on page ${page + 1}`, () => {
    assert.equal(pageAt(turns, second), page)
  })

  test(`the camera flies although the reader asked for less motion: at second ${second} it stands at page ${page + 1}`, () => {
    assert.equal(placeAt(turns, second, true), page)
  })
}

for (const {second, place} of [
  {second: 0, place: 0},
  {second: 18.3, place: 0},
  {second: 19, place: 0.103515625},
  {second: 19.7, place: 0.5},
  {second: 21.1, place: 1},
  {second: 39.7, place: 1.5},
  {second: 60, place: 2}
])
  test(`the accordion and the voice part: at second ${second} the camera is at ${place}`, () => {
    nearly(placeAt(turns, second, false), place)
  })

for (const {ahead, degrees} of [
  {ahead: -5, degrees: 80},
  {ahead: -4, degrees: 80},
  {ahead: -3, degrees: 77},
  {ahead: -1, degrees: 60},
  {ahead: -0.5, degrees: 42},
  {ahead: 0, degrees: 24},
  {ahead: 0.5, degrees: 22.25},
  {ahead: 3, degrees: 14.5},
  {ahead: 9, degrees: 8},
  {ahead: 12, degrees: 8}
])
  test(`the open book is cut off: a page ${ahead} pages ahead of the camera leans by ${degrees}°`, () => {
    nearly(foldsAt(-ahead, 1).angles[0]!, degrees * degree)
  })

test('the open book is cut off: the pages stand one behind another, each with its foot where the one after it begins', () => {
  const {feet, ridge} = foldsAt(0, 3)
  const spreads = [24, 20.5, 17.5].map(degrees => 2 * Math.sin(degrees * degree))
  const [first, second, third] = spreads as [number, number, number]
  const expected = [2 * (first + second + third), 2 * (second + third), 2 * third, 0]
  assert.equal(feet.length, expected.length)
  expected.forEach((foot, page) => nearly(feet[page]!, foot))
  nearly(ridge(0), expected[1]! + first)
  nearly(ridge(1), 2 * third + second)
  nearly(ridge(-1), expected[0]! + 0.35)
})

for (const {ahead, risen} of [
  {ahead: -2.7, risen: 0},
  {ahead: -2.69, risen: 1},
  {ahead: 9.5, risen: 1},
  {ahead: 10, risen: 0.5},
  {ahead: 10.5, risen: 0},
  {ahead: 12, risen: 0}
])
  test(`the open book jumps: a page ${ahead} pages ahead of the camera has risen by ${risen}`, () => {
    nearly(risenAt(ahead), risen)
  })
