import assert from 'node:assert/strict'
import {test} from 'node:test'
import {planSpread, secondOfCue, sentenceAt, timeSentences} from '../scripts/theatre/timeline.ts'

const plan = planSpread(['Mice slept. — Who ran?', 'Nobody!'], {from: 10, to: 20, words: [0, 1, 5, 3, 14, 5]}, false)

const cues = [
  {cue: 'Mice', second: 0.9 + 1, why: 'a word with its own second'},
  {cue: 'slept', second: 0.9 + 3, why: 'the next word'},
  {cue: 'ept', second: 0.9 + 3 + (2 * 2) / 9, why: 'a letter between two words'},
  {cue: 'Nobody', second: 0.9 + 5 + (5 * 9) / 16, why: 'a letter after the last known word, up to the end of the page'}
]

for (const {cue, second, why} of cues)
  test(`a figure moves away from its words: ${why}`, () => {
    assert.equal(secondOfCue(plan, cue).toFixed(6), second.toFixed(6))
  })

test('a figure moves away from its words: a cue before the first known word starts with the voice', () => {
  const late = planSpread(['Mice slept.'], {from: 0, to: 5, words: [5, 2]}, true)
  assert.equal(secondOfCue(late, 'Mice'), 1.9)
})

test('a figure moves away from its words: a cue that the text lacks is an error that names it', () => {
  assert.throws(() => secondOfCue(plan, 'Cat'), /no phrase "Cat"/)
})

const sentences = [
  {second: 0, text: 'Mice slept.', why: 'before the first word'},
  {second: 0.9 + 4.99, text: 'Mice slept.', why: 'right before the next sentence'},
  {second: 0.9 + 5, text: '— Who ran?', why: 'at the first word of the next sentence'}
]

for (const {second, text, why} of sentences)
  test(`the text on the screen differs from the voice: ${why}`, () => {
    assert.equal(sentenceAt(plan, second), text)
  })

test('the text on the screen differs from the voice: every word is in a sentence, with several marks, a closing quote and no full stop at the end', () => {
  const text = '«Who ran?!» — he asked. The end'
  const starts = ['«Who', '— he', 'The end'].flatMap((phrase, second) => [text.indexOf(phrase), second])
  const spread = planSpread([text], {from: 0, to: 3, words: starts}, false)
  assert.deepEqual(
    [0.5, 1.5, 2.5].map(second => sentenceAt(spread, spread.lead + second)),
    ['«Who ran?!»', '— he asked.', 'The end']
  )
})

test('the text on the screen differs from the voice: each sentence of a movie has the second of its first word', () => {
  const pages = [['Mice slept. Who I', 'Nobody!'], ['Ended.']]
  const voice = [
    {from: 10, to: 20, words: [0, 1, 5, 2, 12, 4, 16, 5, 18, 6]},
    {from: 20, to: 30, words: [0, 3]}
  ]
  assert.deepEqual(timeSentences(pages, voice), [
    [
      {second: 11, text: 'Mice slept.'},
      {second: 14, text: 'Who I'}
    ],
    [{second: 16, text: 'Nobody!'}],
    [{second: 23, text: 'Ended.'}]
  ])
})

for (const {name, words, second} of [
  {name: 'before the first known word starts with that word', words: [5, 1], second: 8},
  {name: 'of a page without known words waits for the end of the page', words: [], second: 9}
])
  test(`the text on the screen differs from the voice: a sentence ${name}`, () => {
    assert.deepEqual(timeSentences([['Mice slept.']], [{from: 7, to: 9, words}]), [[{second, text: 'Mice slept.'}]])
  })

test('the text on the screen differs from the voice: a sentence whose first word has no second starts with its next known word, and one with no known word after it waits for the end of the page', () => {
  const words = [0, 1, 6, 2, 21, 4]
  assert.deepEqual(timeSentences([['Mice slept. Who ran out? Nobody.']], [{from: 10, to: 20, words}]), [
    [
      {second: 11, text: 'Mice slept.'},
      {second: 14, text: 'Who ran out?'},
      {second: 20, text: 'Nobody.'}
    ]
  ])
})
