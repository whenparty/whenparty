import assert from 'node:assert/strict'
import {test} from 'node:test'
import en from '../translations/en.json' with {type: 'json'}
import ru from '../translations/ru.json' with {type: 'json'}
import {drawThroughEverything, reachNextStory} from './finished-story.ts'
import {read, type Stroke} from '../scribble/reading.ts'
import {ring} from './drawn-lines.ts'
import {open, seedRandom, type OpenPage, type Point} from './jsdom-page.ts'

seedRandom(2)

test('a browser that has no speech, no audio and refuses storage still plays a story to its end', async () => {
  const page = await open({lacks: ['AudioContext', 'speechSynthesis', 'SpeechSynthesisUtterance'], refusesStorage: true})
  page.press('Road')
  assert.equal(page.story.name, 'fire')
  drawThroughEverything(page)
  page.advanceUntil(() => page.story.name !== 'fire', 90_000)
  assert.equal(page.story.name, 'rubbish')
})

const clear = new RegExp(`^(${en.clear}|${ru.clear})$`)
const below = (limit: number): number => Math.floor(Math.random() * limit)
const anywhere = (): Point => ({x: below(1000), y: below(760)})
const anyLine = (): Point[] => Array.from({length: 1 + below(8)}, anywhere)
const pressAnything = (page: OpenPage): void => {
  const {names} = page
  page.press(names[below(names.length)])
}
const actions: readonly ((page: OpenPage) => void)[] = [
  page => page.draw(anyLine()),
  page => page.draw(anyLine()),
  page => page.draw([anywhere()]),
  pressAnything,
  page => page.hold(clear, 800),
  page => page.resize({width: 320 + below(1000), height: 320 + below(700)}),
  page => page.advance(below(2000)),
  page => {
    const [one, other] = [1, 2].map(pointerId => page.finger(anywhere(), {pointerId}))
    one.move([anywhere()])
    other.move([anywhere()])
    pressAnything(page)
    one.move([anywhere()])
    other.lift()
  }
]

const home = new RegExp(`^(${en.allDrawings}|${ru.allDrawings})$`)
const road = new RegExp(`^(${en.road}|${ru.road})$`)
const freePlay = new RegExp(`(${en.freePlay}|${ru.freePlay})$`)

test('the page goes on working after 80 lines, taps, buttons and turns of the device in any order', async () => {
  const page = await open()
  for (let count = 0; count < 80; count += 1) actions[below(actions.length)](page)
  page.resize({width: 1000, height: 760})
  page.press(home)
  page.press(road)
  if (page.button(freePlay) !== null) page.press(freePlay)
  drawThroughEverything(page)
  assert.ok(reachNextStory(page), 'the next story')
})

test('the page reads a ring filled with 400 short lines without a wait', () => {
  const strokeOf = (points: readonly Point[]): Stroke => ({points: points.map(({x, y}) => [x, y]), drawnAt: 0})
  const short = Array.from({length: 400}, (_, count) => {
    const [x, y] = [360 + (count % 20) * 14, 260 + Math.floor(count / 20) * 14]
    return strokeOf([
      {x, y},
      {x: x + 40, y: y + (count % 3) * 6}
    ])
  })
  const from = performance.now()
  read([strokeOf(ring({x: 500, y: 400}, 250)), ...short], false)
  assert.ok(performance.now() - from < 300)
})
