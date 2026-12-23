import assert from 'node:assert/strict'
import {test} from 'node:test'

class FakeMediaQuery {
  matches = false
}

const reduced = new FakeMediaQuery()
const asked: string[] = []
Object.assign(globalThis, {
  matchMedia: (query: string) => {
    asked.push(query)
    return reduced
  }
})
const {isCalm} = await import('../scripts/motion.ts')

test('a page moves although the reader asked for less motion: the page follows the wish that the browser holds now', () => {
  assert.deepEqual(asked, ['(prefers-reduced-motion: reduce)'])
  assert.equal(isCalm(), false)
  reduced.matches = true
  assert.equal(isCalm(), true)
  reduced.matches = false
  assert.equal(isCalm(), false)
})
