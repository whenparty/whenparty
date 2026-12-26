import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readBook, readBooks} from '../../build/books.ts'
import type {Tale} from '../scripts/theatre/tale.ts'
import {planTale} from '../scripts/theatre/timeline.ts'

const testBook = readBook('tests/test-book').tale
const published = readBooks('src/andrew').filter(({movie}) => !movie)

const kindsOfDrawing = ({scenes}: Tale): Set<string> =>
  new Set(
    scenes.flatMap(({sky, items, cam = [], cam0 = {}, ...scene}) => [
      `${sky} sky`,
      ...Object.keys(scene).map(field => `${field} of a scene`),
      ...[cam0, ...cam.map(([, changes]) => changes)].flatMap(Object.keys).map(field => `${field} of the camera`),
      ...items.flatMap(Object.keys).map(field => `${field} of a figure`),
      ...items
        .flatMap(({k: moves = []}) => moves)
        .flatMap(([, changes, , delay]) => [...Object.keys(changes), ...(delay ? ['delay'] : [])])
        .map(field => `${field} of a movement`)
    ])
  )

const russianLettersAreWiderBy = 1.2
const lengthsOfSentences = (tale: Tale): number[] => planTale(tale).flatMap(({sentences}) => sentences.map(({text}) => text.length))

for (const {slug, tale} of published.filter(({accordion}) => !accordion))
  test(`the book is drawn with errors that no test in a browser sees: the test book has every kind of drawing of ${slug}`, () => {
    const tested = kindsOfDrawing(testBook)
    assert.deepEqual(
      [...kindsOfDrawing(tale)].filter(kind => !tested.has(kind)),
      []
    )
  })

for (const {slug, tale} of published)
  test(`the text covers the open book, and no test in a browser sees it: no sentence of ${slug} takes more room than the first one of the test book`, () => {
    const [first] = lengthsOfSentences(testBook)
    assert.ok(Math.max(...lengthsOfSentences(tale)) * russianLettersAreWiderBy <= first!)
  })
