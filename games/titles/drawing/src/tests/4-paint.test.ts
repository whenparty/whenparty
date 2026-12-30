import assert from 'node:assert/strict'
import {test} from 'node:test'
import {ownPictures} from '../paint/own-pictures.ts'
import {isPictureDone, orderPictures, paintedShare, rememberPainted, showsMissing, type PictureKind, type Spot} from '../paint/progress.ts'
import {table, type Outcome} from './4-paint.states.ts'
import {isAnythingNewAlong} from './drawn-lines.ts'
import {dense, open, seedRandom, type OpenPage} from './jsdom-page.ts'

seedRandom(5)

const pathOf = (...runs: readonly number[]): Spot[] =>
  runs.flatMap((length, run) => Array.from({length}, () => ({path: 0, isPainted: run % 2 === 0})))

const shapesOf = (painted: number, count: number): Spot[] =>
  Array.from({length: count}, (_, index) => ({path: 0, isPainted: index < painted}))

const pathWithSingleGaps = (gaps: number, count: number): Spot[] =>
  Array.from({length: count}, (_, index) => ({path: 0, isPainted: index % 10 !== 5 || index >= gaps * 10}))

const onSecondPath = (spots: readonly Spot[]): Spot[] => spots.map(spot => ({...spot, path: 1}))

test('4-3 a picture is painted when enough of it has paint and, in a path, no gap is too long', () => {
  const examples: readonly (readonly [string, PictureKind, readonly Spot[], boolean])[] = [
    ['shapes with 93% of the paint', 'shapes', shapesOf(930, 1000), false],
    ['shapes with 93.1% of the paint', 'shapes', shapesOf(931, 1000), true],
    ['shapes with one large hole', 'shapes', [...shapesOf(500, 550), ...shapesOf(500, 500)], true],
    ['a path with 94% of the paint', 'path', pathWithSingleGaps(60, 1000), false],
    ['a path with 94.1% of the paint', 'path', pathWithSingleGaps(59, 1000), true],
    ['a path with two spots missing in a row', 'path', pathOf(100, 2, 100), true],
    ['a path with three spots missing in a row', 'path', pathOf(100, 3, 100), false],
    ['a gap at the start of a path', 'path', pathOf(0, 3, 200), false],
    ['a gap at the end of a path', 'path', pathOf(200, 3), false],
    [
      'two short gaps that meet where one path ends and the next starts',
      'path',
      [...pathOf(100, 2), ...onSecondPath(pathOf(0, 2, 100))],
      true
    ],
    ['shapes without spots', 'shapes', [], false],
    ['a path without spots', 'path', [], false]
  ]
  assert.deepEqual(
    examples.map(([example, kind, spots]) => [example, isPictureDone(kind, spots)]),
    examples.map(([example, , , isDone]) => [example, isDone])
  )
})

const pictures = Array.from({length: 80}, (_, index) => ({
  name: `picture ${index}`,
  kind: (index % 3 === 0 ? 'path' : 'shapes') as PictureKind
}))
const namesOf = (count: number): string[] => pictures.slice(0, count).map(({name}) => name)

test('4-3 dots show what is missing once more than 60 percent of a picture has paint', () => {
  assert.deepEqual(
    [60, 61].map(painted => showsMissing(paintedShare(shapesOf(painted, 100)))),
    [false, true]
  )
})

test('4-7 every opening of the page has an order of its own, with the pictures painted before at its end', () => {
  const painted = ['picture 7', 'picture 40', 'picture 0', 'a picture that is no more']
  const [first, second] = [orderPictures(pictures, painted), orderPictures(pictures, painted)]
  for (const order of [first, second]) {
    assert.deepEqual(
      order.toSorted((one, other) => one - other),
      pictures.map((_, index) => index)
    )
    assert.deepEqual(
      order.slice(-3).toSorted((one, other) => one - other),
      [0, 7, 40]
    )
  }
  const pathsOf = (order: readonly number[]): number[] => order.filter(index => pictures[index].kind === 'path')
  assert.notDeepEqual(pathsOf(first), pathsOf(second))
})

test('4-7 once all but 4 of the pictures have been painted, only the last 12 count as painted', () => {
  const examples: readonly (readonly [string, readonly string[], string, readonly string[]])[] = [
    ['the first', [], 'picture 0', ['picture 0']],
    ['all but 5', namesOf(74), 'picture 74', namesOf(75)],
    ['all but 4', namesOf(75), 'picture 75', namesOf(76).slice(-12)]
  ]
  assert.deepEqual(
    examples.map(([example, painted, name]) => [example, rememberPainted(painted, name, 80)]),
    examples.map(([example, , , remembered]) => [example, remembered])
  )
  const again = rememberPainted(namesOf(75), 'picture 3', 80)
  assert.deepEqual(again.toSorted(), namesOf(75).toSorted(), 'a picture painted again')
})

test('4-7 a picture painted in one tab stays painted when another tab remembers its own', async () => {
  const page = await open()
  page.press('Paint')
  page.document.defaultView?.localStorage.setItem('drawing:painted', '["snail"]')
  show(page, 'rocket')
  touch(page, 0)
  assert.deepEqual(JSON.parse(page.stored['drawing:painted']), ['snail', 'rocket'])
})

test('4-1 4-7 paint has 80 pictures and buttons for the next one and for all, whatever the browser gives back', async () => {
  const found = []
  const openings = [
    {},
    {refusesStorage: true},
    ...['no JSON', '{"cat": true}', '["no picture"]', 'null'].map(kept => ({stored: {'drawing:painted': kept}}))
  ]
  for (const opening of openings) {
    const page = await open(opening)
    page.press('Paint')
    const controls = page.names.length
    const hasNext = page.button('Next picture') !== null
    page.press('All pictures')
    found.push({
      hasNext,
      pictures: page.names.filter(name => !['All drawings', 'Sound', 'Clean sheet, press and hold'].includes(name)).length,
      controls: controls > 0
    })
  }
  assert.deepEqual(
    found,
    openings.map(() => ({hasNext: true, pictures: 80, controls: true}))
  )
})

const clear = 'Clean sheet, press and hold'
const grass = [
  {x: 25, y: 300},
  {x: 25, y: 600}
]
const show = (page: OpenPage, picture: string): void => {
  page.press('All pictures')
  page.press(picture)
  page.advance(500)
}

test('4-5 4-6 clearing removes what a person drew at the picture that shows, and what they drew at another stays', async () => {
  const page = await open()
  page.press('Paint')
  const untouched = new Map<string, number[]>()
  for (const picture of ['fish', 'car']) {
    show(page, picture)
    untouched.set(picture, page.canvas.marksAlong(dense(grass)))
    page.draw(grass)
  }
  const hasGrass = (picture: string): boolean => isAnythingNewAlong(page, grass, untouched.get(picture) ?? [])
  page.advance(1000)
  assert.equal(hasGrass('car'), true)
  page.hold(clear, 800)
  page.advance(500)
  assert.equal(hasGrass('car'), false)
  show(page, 'fish')
  assert.equal(hasGrass('fish'), true)
})

test('4-5 the list of pictures has no button that clears, and a picture chosen there has it again', async () => {
  const page = await open()
  page.press('Paint')
  page.press('All pictures')
  assert.equal(page.button(clear), null)
  page.press('fish')
  assert.deepEqual([page.button(clear) !== null, page.button('car')], [true, null])
  page.press('All pictures')
  page.press('All drawings')
  page.press('Paint')
  assert.equal(page.button('fish') === null, page.button(clear) !== null)
})

const rocket = ownPictures.find(({name}) => name === 'rocket')?.lines.map(([path]) => path) ?? []
const isPainted = (page: OpenPage): boolean => page.button('Next picture')?.classList.contains('big') ?? false
const touch = (page: OpenPage, from: number, to?: number): void => page.startsOf(rocket.slice(from, to)).forEach(spot => page.draw([spot]))

test('4-2 a finger that rests on one place paints it before it lifts', async () => {
  const page = await open()
  page.press('Paint')
  show(page, 'rocket')
  touch(page, 1)
  assert.equal(isPainted(page), false)
  page.finger(page.startsOf(rocket)[0])
  page.advance(200)
  assert.equal(isPainted(page), true)
})

test('4-4 the button that shows the next picture stands out only while a painted picture shows', async () => {
  const page = await open()
  page.press('Paint')
  show(page, 'rocket')
  const met = [isPainted(page)]
  touch(page, 0)
  met.push(isPainted(page))
  page.press('Next picture')
  met.push(isPainted(page))
  assert.deepEqual(met, [false, true, false])
})

const enter: Record<keyof typeof table, (page: OpenPage) => void> = {
  white: () => {},
  partlyPainted: page => touch(page, 0, 1),
  painted: page => {
    touch(page, 0)
    page.advance(2000)
  }
}
const happen: Record<keyof (typeof table)['white'], (page: OpenPage) => void> = {
  oneSpot: page => touch(page, 0, 1),
  everySpot: page => touch(page, 0),
  lineBeside: page => page.draw(grass),
  clearing: page => page.hold(clear, 800),
  anotherPictureAndBack: page => {
    page.press('Next picture')
    show(page, 'rocket')
  },
  menuAndBack: page => {
    page.press('All drawings')
    page.press('Paint')
  },
  windowChanges: page => page.resize({width: 760, height: 1000})
}
const whatIsLeft = (page: OpenPage): Outcome['isLeftToPaint'] => {
  if (isPainted(page)) return 'nothing'
  touch(page, 1)
  return isPainted(page) ? 'the rest' : 'everything'
}

for (const [state, events] of Object.entries(table) as [keyof typeof table, (typeof table)['white']][]) {
  for (const [event, {ids, outcome}] of Object.entries(events) as [keyof typeof happen, (typeof table)['white']['clearing']][]) {
    test(`${ids.join(' ')} a picture, ${state}, ${event}: ${outcome.isLeftToPaint} is left to paint, and it can be painted`, async () => {
      const page = await open()
      page.press('Paint')
      show(page, 'rocket')
      enter[state](page)
      const {length} = page.heard
      happen[event](page)
      page.advance(2000)
      const isNameSaid = page.heard.slice(length).includes('rocket!')
      assert.deepEqual({isLeftToPaint: whatIsLeft(page), isNameSaid}, outcome)
      touch(page, 0)
      assert.ok(isPainted(page), 'painted')
    })
  }
}
