import assert from 'node:assert/strict'
import {afterEach, test} from 'node:test'
import {fireEvent, getByRole, queryByRole} from '@testing-library/dom'
import {JSDOM} from 'jsdom'
import {type Key, phrase} from '../translations/phrase.ts'
import type {Reel, ReelState} from '../scripts/movie/reel.ts'
import {type Event, type State, table} from './movie-guide.states.ts'
import {FakeVoice} from './stage.ts'
import {readTemplate} from './template.ts'

const markup = readTemplate('src/_includes/theatre.njk').replace(/\{\{.*?\}\}/g, '')
const {window} = new JSDOM(`<!doctype html><html lang="en"><body>${markup}</body></html>`, {pretendToBeVisual: true})
const {document} = window
Object.assign(globalThis, {
  window,
  addEventListener: window.addEventListener.bind(window),
  document,
  AbortController: window.AbortController,
  HTMLButtonElement: window.HTMLButtonElement,
  requestAnimationFrame: window.requestAnimationFrame.bind(window)
})
const {Player} = await import('../scripts/player.ts')
const {MovieGuide} = await import('../scripts/movie/movie-guide.ts')
const {Reel: RealReel} = await import('../scripts/movie/reel.ts')

const paragraphs = [
  [
    {second: 6, text: 'Hello!'},
    {second: 9, text: 'The mouse came out.'}
  ],
  [{second: 15, text: 'It went home.'}]
]
const book = {title: 'The mouse and the new sun', author: 'Andrew', credits: 'Claude', withText: false}
const screen = document.body
const voice = new FakeVoice()
const player = new Player(() => {}, voice)
const byId = (id: string): HTMLElement => document.getElementById(id)!
const button = (key: Key): HTMLElement => getByRole(screen, 'button', {name: phrase(key)})
const slider = (): HTMLInputElement => getByRole<HTMLInputElement>(screen, 'slider', {name: phrase('placeInTale'), hidden: true})
const spoken = (): string[] => [...document.querySelectorAll('.spoken')].map(({textContent}) => textContent)
const nextFrame = (): Promise<void> => new Promise(resolve => window.requestAnimationFrame(() => resolve()))

const raise = async (state: ReelState = 'telling'): Promise<{reel: Reel; picture: HTMLElement}> => {
  const picture = document.createElement('video')
  const reel = new RealReel(65, voice, {changed: () => player.refresh(), moved: () => {}})
  player.raise({show: reel}, new MovieGuide({show: reel, picture}, paragraphs), book)
  void reel.open(true)
  while (state !== 'opening' && reel.voiceState !== 'sounding') {
    reel.tick(0.05)
    await new Promise(resolve => setImmediate(resolve))
  }
  return {reel, picture}
}

const stand = async (reel: Reel, second: number): Promise<void> => {
  reel.second = second
  await nextFrame()
}

afterEach(() => {
  player.lower()
  for (const pressed of screen.querySelectorAll('#words[aria-pressed="true"]')) fireEvent.click(pressed)
  voice.stop()
})

test('a button promises what it does not do: a movie has a place to move to and no pages', async () => {
  await raise()
  assert.ok(getByRole(screen, 'slider', {name: phrase('placeInTale')}))
  assert.equal(queryByRole(screen, 'button', {name: phrase('next')}), null)
  assert.ok(getByRole(screen, 'group', {name: phrase('windAndListen')}))
  assert.equal(slider().max, '65')
})

test('a button promises what it does not do: the slider is off until the movie tells', async () => {
  const {reel} = await raise('opening')
  assert.equal(slider().disabled, true)
  while (reel.state !== 'telling') {
    reel.tick(0.05)
    await new Promise(resolve => setImmediate(resolve))
  }
  assert.equal(slider().disabled, false)
})

test('a screen reader does not know where it is: the slider says the time of the movie and its length', async () => {
  const {reel} = await raise()
  await stand(reel, 61.7)
  assert.deepEqual(
    [slider().value, slider().ariaValueText, byId('clock').textContent],
    ['61', phrase('timeOfMovie', {now: '1:01', end: '1:05'}), '1:01']
  )
})

test('a button does something else: the slider moves the movie, which waits until the reader lets it go', async () => {
  const {reel} = await raise()
  fireEvent.input(slider(), {target: {value: '30'}})
  reel.tick(0.05)
  assert.deepEqual([reel.second, reel.voiceState, voice.sounding], [30, 'waiting', false])
  fireEvent.change(slider())
  reel.tick(0.05)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual([reel.voiceState, voice.sounding], ['sounding', true])
})

for (const {key, to} of [
  {key: 'ArrowRight', to: 25},
  {key: 'ArrowLeft', to: 15}
])
  test(`a key does something else: ${key} moves the movie by 5 s, also on the slider, which does not move by itself`, async () => {
    const {reel} = await raise()
    await stand(reel, 20)
    const passed = fireEvent.keyDown(slider(), {key})
    assert.deepEqual([reel.second, passed], [to, false])
    reel.tick(0.05)
    assert.equal(reel.voiceState, 'starting')
  })

test('a press is lost: a press on the movie stops it, and the next one lets it go on', async () => {
  const {reel, picture} = await raise()
  fireEvent.click(picture)
  assert.equal(reel.paused, true)
  assert.ok(button('listen'))
  fireEvent.click(picture)
  assert.equal(reel.paused, false)
})

test('the text on the screen differs from the voice: “Text” shows the whole tale and marks the sentence that sounds', async () => {
  const {reel} = await raise()
  const text = byId('text-of-movie')
  assert.equal(text.hidden, true)
  fireEvent.click(button('text'))
  await stand(reel, 0)
  assert.equal(getByRole(screen, 'region', {name: phrase('textOfTale')}), text)
  assert.deepEqual(
    [...text.children].map(({textContent}) => textContent.trim()),
    ['Hello! The mouse came out.', 'It went home.']
  )
  assert.deepEqual(spoken(), ['Hello!'])
  await stand(reel, 8.99)
  assert.deepEqual(spoken(), ['Hello!'])
  await stand(reel, 9)
  assert.deepEqual(spoken(), ['The mouse came out.'])
  fireEvent.click(button('text'))
  await nextFrame()
  assert.equal(text.hidden, true)
})

const placeOfReader = 40
const placeOfVoice = {9: 270, 15: 670}

const layOut = (): HTMLElement => {
  const text = byId('text-of-movie')
  Object.defineProperties(text, {clientHeight: {value: 100, configurable: true}, scrollHeight: {value: 900, configurable: true}})
  const places = [100, 300, 700]
  for (const [index, span] of [...text.querySelectorAll('span')].entries()) Object.defineProperty(span, 'offsetTop', {value: places[index]})
  return text
}

const waysToScroll: Record<string, (text: HTMLElement) => void> = {
  'with the wheel': text => fireEvent.wheel(text),
  'with a finger': text => fireEvent.touchMove(text),
  ...Object.fromEntries(
    ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].map(key => [
      `with ${key}`,
      (text: HTMLElement) => void fireEvent.keyDown(text, {key})
    ])
  )
}

const scroll = (text: HTMLElement): void => {
  text.scrollTop = placeOfReader
  fireEvent.wheel(text)
}

const reach: {readonly [S in State]: (text: HTMLElement) => void} = {follows: () => {}, scrolledByReader: scroll}

const happen: {readonly [E in Event]: (reel: Reel, text: HTMLElement) => Promise<void>} = {
  nextSentence: reel => stand(reel, 15),
  movieStops: async reel => {
    reel.togglePause()
    await stand(reel, 9)
  },
  readerScrolls: async (reel, text) => {
    scroll(text)
    await stand(reel, 15)
  },
  readerDragsScrollbar: async (reel, text) => {
    text.scrollTop = placeOfReader
    fireEvent.pointerDown(text)
    await stand(reel, 15)
  },
  readerPassesWithTab: async (reel, text) => {
    fireEvent.keyDown(text, {key: 'Tab'})
    await stand(reel, 15)
  },
  movieMoves: async reel => {
    fireEvent.keyDown(slider(), {key: 'ArrowLeft'})
    await stand(reel, 9)
  },
  windowChanges: async (reel, text) => {
    const reads = text.scrollTop === placeOfReader
    text.scrollTop = reads ? placeOfReader : 0
    window.dispatchEvent(new window.Event('resize'))
    await stand(reel, 9)
  },
  textShownAgain: async reel => {
    for (let press = 0; press < 2; press++) {
      fireEvent.click(button('text'))
      await nextFrame()
    }
    await stand(reel, 9)
  }
}

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, {risk, textStandsAt}] of Object.entries(row) as [Event, (typeof row)[Event]][])
    test(`${risk}: ${event} when the text ${state}`, async () => {
      const {reel} = await raise()
      const text = layOut()
      fireEvent.click(button('text'))
      await stand(reel, 9)
      reach[state](text)
      await happen[event](reel, text)
      const sentence = Math.floor(reel.second) as keyof typeof placeOfVoice
      assert.equal(text.scrollTop, textStandsAt === 'the place of the reader' ? placeOfReader : placeOfVoice[sentence])
    })

for (const [way, scrolls] of Object.entries(waysToScroll))
  test(`the text moves away from the reader: a text scrolled ${way} stays`, async () => {
    const {reel} = await raise()
    const text = layOut()
    fireEvent.click(button('text'))
    await stand(reel, 9)
    text.scrollTop = placeOfReader
    scrolls(text)
    await stand(reel, 15)
    assert.equal(text.scrollTop, placeOfReader)
  })

test('the text on the screen differs from the voice: a press on a sentence is no scrolling', async () => {
  const {reel} = await raise()
  const text = layOut()
  fireEvent.click(button('text'))
  await stand(reel, 9)
  fireEvent.pointerDown(text.querySelector('span')!)
  await stand(reel, 15)
  assert.equal(text.scrollTop, placeOfVoice[15])
})

test('the text on the screen differs from the voice: the text stands beside the movie while it opens', async () => {
  await raise('opening')
  fireEvent.click(button('text'))
  await nextFrame()
  assert.equal(byId('text-of-movie').hidden, false)
})

for (const event of ['pointerUp', 'pointerCancel', 'blur'] as const)
  test(`the movie gets stuck: it goes on after ${event} on the slider, though the slider has not changed`, async () => {
    const {reel} = await raise()
    fireEvent.input(slider(), {target: {value: '30'}})
    fireEvent[event](slider())
    reel.tick(0.05)
    assert.equal(reel.voiceState, 'starting')
  })

test('a press breaks the movie: the slider and the picture of a shut movie move nothing', async () => {
  const {reel, picture} = await raise()
  player.lower()
  const {second, paused} = reel
  fireEvent.input(slider(), {target: {value: '30'}})
  fireEvent.click(picture)
  assert.deepEqual([reel.second, reel.paused], [second, paused])
})

test('the focus gets lost: a press on “Text” leaves it on the button', async () => {
  await raise()
  const words = button('text')
  words.focus()
  for (const press of ['shows', 'hides']) {
    fireEvent.click(words)
    await nextFrame()
    assert.equal(document.activeElement, words, `the press that ${press} the text`)
  }
})

test('a press breaks the movie: a pointer that passes over the movie breaks nothing, though only a paper theatre follows it', async () => {
  await raise()
  const errors: string[] = []
  const note = (event: ErrorEvent): void => {
    event.preventDefault()
    errors.push(event.message)
  }
  window.addEventListener('error', note)
  fireEvent.pointerMove(byId('stage'), {clientX: 10})
  window.removeEventListener('error', note)
  assert.deepEqual(errors, [])
})

for (const [name, part] of [
  ['the slider', slider],
  ['the text', () => byId('text-of-movie')]
] as const)
  test(`the focus gets lost: it goes from ${name} to “Play again” at the end, where the text is gone`, async () => {
    const {reel} = await raise()
    fireEvent.click(button('text'))
    await nextFrame()
    part().focus()
    assert.equal(document.activeElement, part())
    voice.second = 65
    reel.tick(0.05)
    assert.equal(document.activeElement!.id, 'again')
    assert.equal(byId('text-of-movie').hidden, true)
  })

test('a book stays open on the shelf: the shut movie leaves no text, no slider and no presses behind', async () => {
  const {reel, picture} = await raise()
  fireEvent.click(button('text'))
  await stand(reel, 9)
  player.lower()
  assert.equal(byId('text-of-movie').childElementCount, 0)
  assert.deepEqual([byId('text-of-movie').hidden, byId('reel').hidden, byId('stage').className], [true, true, ''])
  fireEvent.click(picture)
  assert.equal(reel.paused, false)
})
