import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {afterEach, test} from 'node:test'
import {fireEvent, getByRole, queryByRole} from '@testing-library/dom'
import {JSDOM} from 'jsdom'
import type {Theatre} from '../scripts/theatre/theatre.ts'
import {FakeVoice, last, middle, newStage, pageSeconds, readAt, type Stage, stateOf} from './stage.ts'

const markup = readFileSync('src/_includes/theatre.njk', 'utf8').replace(/\{\{.*?\}\}/g, '')
const {window} = new JSDOM(`<!doctype html><html lang="en"><body>${markup}</body></html>`, {pretendToBeVisual: true})
const {document} = window
Object.assign(globalThis, {
  window,
  document,
  HTMLButtonElement: window.HTMLButtonElement,
  requestAnimationFrame: window.requestAnimationFrame.bind(window)
})
const {Player} = await import('../scripts/player.ts')

class FakeTheatre {
  says = 'Мышь вышла.'
  readonly show

  constructor({show}: Stage) {
    this.show = show
  }

  get sentence(): string {
    return this.show.state === 'telling' ? this.says : ''
  }

  pointer = 0

  point(share: number): void {
    this.pointer = share
  }
}

const book = {title: 'Мышонок и птичка в коробке', author: 'Сказку придумал Андрей', credits: 'Текст дописал Claude.'}
const screen = document.body
let left = 0
const voice = new FakeVoice()
const player = new Player(() => left++, voice)
const button = (name: string): HTMLElement => getByRole(screen, 'button', {name})
const sentenceShown = (): boolean => !document.getElementById('sentence')!.hidden
const isOff = (name: string): boolean => button(name).getAttribute('aria-disabled') === 'true'
const isPressed = (name: string): boolean => button(name).getAttribute('aria-pressed') === 'true'
const focused = (): string => document.activeElement!.id
const news = (): string => getByRole(screen, 'status').textContent
const nextFrame = (): Promise<void> => new Promise(resolve => window.requestAnimationFrame(() => resolve()))

const raise = (): Stage & {theatre: FakeTheatre} => {
  const stage = newStage({changed: () => player.refresh()})
  const theatre = new FakeTheatre(stage)
  player.raise(theatre as unknown as Theatre, book)
  return {...stage, theatre}
}

afterEach(() => {
  player.lower()
  for (const pressed of screen.querySelectorAll('#sound[aria-pressed="false"], #words[aria-pressed="true"]')) fireEvent.click(pressed)
  left = 0
})

test('the focus gets lost: it follows the tale from the cover to the end and back to the first page', async () => {
  const stage = raise()
  void stage.show.open(false)
  assert.equal(focused(), 'stage')
  await stage.until('playing')
  assert.equal(focused(), 'pause')
  assert.equal(news(), '')
  await nextFrame()
  assert.equal(document.getElementById('sentence')!.hidden, !isPressed('Текст'))
  await readAt(stage, last)
  assert.equal(focused(), 'pause')
  button('Дальше').focus()
  fireEvent.click(button('Дальше'))
  assert.equal(focused(), 'stage')
  await stage.until('ended')
  assert.equal(focused(), 'again')
  fireEvent.click(button('Ещё раз'))
  assert.equal(focused(), 'stage')
  await stage.until('playing')
  assert.equal(focused(), 'pause')
})

for (const {name, id} of [
  {name: 'На полку', id: 'back'},
  {name: 'Текст', id: 'words'}
])
  test(`the focus gets lost: it stays on «${name}» when the reader went there while the book opens`, async () => {
    const stage = raise()
    void stage.show.open(false)
    button(name).focus()
    await stage.until('playing')
    assert.equal(focused(), id)
  })

for (const name of ['Звук', 'Текст'])
  test(`the focus gets lost: «${name}» goes away with the last page`, async () => {
    const stage = raise()
    await readAt(stage, last)
    button(name).focus()
    stage.show.turn(1)
    assert.equal(focused(), 'stage')
    assert.equal(queryByRole(screen, 'button', {name}), null)
  })

test('the reader cannot turn the voice off: «Звук» turns the sound off and the text on while the tale goes on, and a second press brings the sound back', async () => {
  const stage = raise()
  await readAt(stage, middle)
  fireEvent.click(button('Звук'))
  await nextFrame()
  assert.deepEqual(
    {silent: voice.silent, sound: isPressed('Звук'), text: isPressed('Текст'), sentence: sentenceShown(), tale: stateOf(stage.show)},
    {silent: true, sound: false, text: true, sentence: true, tale: 'playing'}
  )
  fireEvent.click(button('Звук'))
  assert.deepEqual({silent: voice.silent, sound: isPressed('Звук'), text: isPressed('Текст')}, {silent: false, sound: true, text: true})
})

test('the text on the screen differs from the voice: the last sentence stays while a page turns, until the next page speaks, and goes with the end', async () => {
  const shown = async (): Promise<string | null> => {
    await nextFrame()
    return sentenceShown() ? document.getElementById('sentence')!.textContent : null
  }
  const stage = raise()
  await readAt(stage, middle)
  await nextFrame()
  fireEvent.click(button('Дальше'))
  assert.equal(await shown(), null)
  fireEvent.click(button('Текст'))
  assert.equal(await shown(), 'Мышь вышла.')
  stage.theatre.says = 'Птичка молчит.'
  assert.equal(await shown(), 'Мышь вышла.')
  await stage.until('playing')
  assert.equal(await shown(), 'Птичка молчит.')
  await readAt(stage, last)
  fireEvent.click(button('Дальше'))
  assert.equal(await shown(), null)
  await stage.until('ended')
  fireEvent.click(button('Ещё раз'))
  assert.equal(await shown(), null)
})

test('the reader cannot turn the voice off: a book that is opened again starts with the sound on', async () => {
  const stage = raise()
  await readAt(stage, middle)
  fireEvent.click(button('Звук'))
  player.lower()
  const again = raise()
  await readAt(again, 0)
  await nextFrame()
  assert.deepEqual(
    {silent: voice.silent, sound: isPressed('Звук'), sentence: sentenceShown()},
    {silent: false, sound: true, sentence: true}
  )
})

test('a button does something else: «Звук» that brings the sound back leaves the text as the reader set it', async () => {
  const stage = raise()
  await readAt(stage, middle)
  fireEvent.click(button('Звук'))
  fireEvent.click(button('Текст'))
  fireEvent.click(button('Звук'))
  assert.deepEqual({sound: isPressed('Звук'), text: isPressed('Текст')}, {sound: true, text: false})
})

test('a tale without a voice stops: a tale that lost its voice on the last page comes to its end', async () => {
  const stage = raise()
  await readAt(stage, last)
  stage.voice.fail()
  await stage.until('silent')
  fireEvent.click(button('Дальше'))
  await stage.until('ended')
  assert.equal(focused(), 'again')
})

test('a screen reader does not know where it is: the dialog has the name of the tale, and its page number is on the screen', async () => {
  const stage = raise()
  await readAt(stage, middle)
  const dialog = getByRole(screen, 'dialog')
  assert.equal(dialog.getAttribute('aria-label'), book.title)
  assert.ok(dialog.contains(getByRole(screen, 'status')), 'what is announced is inside the dialog')
  assert.equal(document.getElementById('where')!.textContent, '2 из 4')
})

test('a screen reader does not know where it is: a page that the reader turns is announced, a page that the tale turns is not', async () => {
  const stage = raise()
  void stage.show.open(false)
  await stage.until('playing')
  assert.equal(news(), '')
  fireEvent.click(button('Дальше'))
  await stage.until('playing')
  assert.equal(news(), 'Страница 2 из 4')
  stage.voice.second = 40
  await stage.until('turning')
  await stage.until('playing')
  assert.equal(document.getElementById('where')!.textContent, '3 из 4')
  assert.equal(news(), 'Страница 2 из 4')
})

test('a screen reader does not know where it is: a turn back on the first page announces nothing', async () => {
  const stage = raise()
  void stage.show.open(false)
  await stage.until('playing')
  fireEvent.keyDown(getByRole(screen, 'dialog'), {key: 'ArrowLeft'})
  fireEvent.click(button('Пауза'))
  assert.equal(news(), '')
})

test('a screen reader does not know where it is: a second press while a page turns leaves its announcement, and a book closed while it turns announces no page when it opens again', async () => {
  const stage = raise()
  await readAt(stage, middle)
  fireEvent.click(button('Дальше'))
  fireEvent.keyDown(getByRole(screen, 'dialog'), {key: 'ArrowRight'})
  await stage.until('playing')
  assert.equal(news(), `Страница ${middle + 2} из ${last + 1}`)
  fireEvent.click(button('Дальше'))
  player.lower()
  const again = raise()
  void again.show.open(false)
  await again.until('playing')
  assert.equal(news(), '')
})

test('a screen reader does not know where it is: a tale that is told again announces no page', async () => {
  const stage = raise()
  await readAt(stage, last)
  fireEvent.click(button('Дальше'))
  await stage.until('ended')
  fireEvent.click(button('Ещё раз'))
  await stage.until('playing')
  assert.equal(news(), '')
})

for (const {press, state} of [
  {press: 'back from the first page', state: 'playing'},
  {press: 'while a page turns', state: 'turning'}
] as const)
  test(`a screen reader does not know where it is: a press that turns nothing announces nothing, ${press}`, async () => {
    const stage = raise()
    await readAt(stage, 0)
    if (state === 'turning') stage.voice.second = pageSeconds
    await stage.until(state)
    fireEvent.keyDown(button('На полку'), {key: 'ArrowLeft'})
    stage.voice.second = pageSeconds
    await stage.until('turning')
    await stage.until('playing')
    assert.equal(document.getElementById('where')!.textContent, '2 из 4')
    assert.equal(news(), '')
  })

test('a button promises what it does not do: buttons are off while they do nothing', async () => {
  const stage = raise()
  void stage.show.open(false)
  await stage.until('playing')
  assert.deepEqual([isOff('Назад'), isOff('Дальше'), isOff('Пауза')], [true, false, false])
  fireEvent.click(button('Дальше'))
  assert.deepEqual([isOff('Назад'), isOff('Дальше'), isOff('Пауза')], [true, true, true])
  await stage.until('playing')
  assert.deepEqual([isOff('Назад'), isOff('Дальше'), isOff('Пауза')], [false, false, false])
})

test('a button promises what it does not do: the pause says what the next press does', async () => {
  const stage = raise()
  await readAt(stage, middle)
  fireEvent.click(button('Пауза'))
  assert.equal(stage.voice.sounding, false)
  fireEvent.click(button('Слушать'))
  await stage.until('playing')
  assert.equal(stage.voice.sounding, true)
  stage.voice.pauseFromOutside()
  await stage.until('paused')
  assert.ok(button('Слушать'))
  stage.voice.playFromOutside()
  await stage.until('playing')
  assert.ok(button('Пауза'))
  stage.voice.fail()
  await stage.until('silent')
  fireEvent.click(button('Пауза'))
  assert.ok(button('Продолжить'))
})

test('a button promises what it does not do: a paused tale without sound says «Продолжить», and «Слушать» when the sound comes back', async () => {
  const stage = raise()
  await readAt(stage, middle)
  fireEvent.click(button('Звук'))
  fireEvent.click(button('Пауза'))
  assert.ok(button('Продолжить'))
  fireEvent.click(button('Звук'))
  assert.ok(button('Слушать'))
})

test('a button promises what it does not do: a tale whose recording did not load has no «Звук» until a page plays the recording, also with the sound off', async () => {
  const stage = raise()
  await readAt(stage, 0)
  fireEvent.click(button('Звук'))
  button('Звук').focus()
  stage.voice.fail()
  await stage.until('silent')
  assert.equal(queryByRole(screen, 'button', {name: 'Звук'}), null)
  assert.equal(focused(), 'pause')
  fireEvent.click(button('Дальше'))
  await stage.until('waiting')
  assert.equal(queryByRole(screen, 'button', {name: 'Звук'}), null)
  await stage.until('playing')
  assert.equal(isPressed('Звук'), false)
})

test('a tale without a voice says nothing: its text comes on by itself, once', async () => {
  const stage = raise()
  await readAt(stage, middle)
  await nextFrame()
  assert.equal(document.getElementById('sentence')!.hidden, true)
  stage.voice.fail()
  await stage.until('silent')
  await nextFrame()
  assert.equal(news(), 'Голос не загрузился. Сказка идёт с текстом на экране.')
  assert.equal(document.getElementById('sentence')!.textContent, 'Мышь вышла.')
  assert.equal(document.getElementById('sentence')!.hidden, false)
  fireEvent.click(button('Текст'))
  stage.show.togglePause()
  await nextFrame()
  assert.equal(button('Текст').getAttribute('aria-pressed'), 'false')
  assert.equal(document.getElementById('sentence')!.hidden, true)
})

test('the credits are wrong: the end names who made the tale', async () => {
  const stage = raise()
  await readAt(stage, last)
  assert.equal(document.getElementById('end')!.hidden, true)
  stage.show.turn(1)
  await stage.until('ended')
  const end = document.getElementById('end')!
  assert.equal(end.hidden, false)
  assert.equal(getByRole(end, 'heading').textContent, 'Конец')
  assert.equal(end.querySelector('.author')!.textContent, book.author)
  assert.equal(end.querySelector('.credits')!.textContent, book.credits)
})

const keys: {key: string; on: string; state: string; page: number; leaves: number; with?: object}[] = [
  {key: 'ArrowRight', on: 'pause', state: 'turning', page: 2, leaves: 0},
  {key: 'ArrowLeft', on: 'pause', state: 'turning', page: 0, leaves: 0},
  {key: ' ', on: 'stage', state: 'paused', page: 1, leaves: 0},
  {key: ' ', on: 'pause', state: 'playing', page: 1, leaves: 0},
  {key: 'Escape', on: 'pause', state: 'playing', page: 1, leaves: 1},
  {key: 'a', on: 'stage', state: 'playing', page: 1, leaves: 0},
  {key: 'ArrowLeft', on: 'stage', state: 'playing', page: 1, leaves: 0, with: {altKey: true}},
  {key: 'ArrowRight', on: 'stage', state: 'playing', page: 1, leaves: 0, with: {metaKey: true}},
  {key: 'ArrowRight', on: 'stage', state: 'playing', page: 1, leaves: 0, with: {ctrlKey: true}}
]

for (const {key, on, state, page, leaves, with: modifiers = {}} of keys)
  test(`a key does something else: "${key}" ${JSON.stringify(modifiers)} on #${on}`, async () => {
    const stage = raise()
    await readAt(stage, middle)
    const passed = fireEvent.keyDown(document.getElementById(on)!, {key, ...modifiers})
    const now = stage.show.state === 'telling' ? (stage.show.paused ? 'paused' : 'playing') : stage.show.state
    assert.deepEqual({state: now, leaves: left}, {state, leaves})
    assert.equal(passed, state === 'playing' && leaves === 0, 'the browser gets the keys that the book does not use')
    if (state === 'turning') await stage.until('playing')
    assert.equal(stage.show.spread!.index, page)
  })

test('a key does something else: a Space that is held down pauses once, and the page behind does not scroll', async () => {
  const stage = raise()
  await readAt(stage, middle)
  const dialog = getByRole(screen, 'dialog')
  fireEvent.keyDown(dialog, {key: ' '})
  const passed = [1, 2, 3].map(() => fireEvent.keyDown(dialog, {key: ' ', repeat: true}))
  assert.deepEqual({paused: stage.show.paused, passed}, {paused: true, passed: [false, false, false]})
})

test('a button does something else: «Назад» turns a page back, «На полку» leaves the tale', async () => {
  const stage = raise()
  await readAt(stage, middle)
  fireEvent.click(button('Назад'))
  await stage.until('playing')
  assert.equal(stage.show.spread!.index, middle - 1)
  fireEvent.click(button('На полку'))
  assert.equal(left, 1)
})

test('the buttons of the page are on the screen while the book flies: they come with the first page and go with the last', async () => {
  const stage = raise()
  const shown = (): boolean => document.getElementById('bar')!.classList.contains('on')
  void stage.show.open(false)
  assert.equal(shown(), false)
  await stage.until('playing')
  assert.equal(shown(), true)
  stage.show.turn(1)
  assert.equal(shown(), true)
  await stage.until('playing')
  stage.show.close()
  assert.equal(shown(), false)
})

test('the picture does not follow the pointer: the theatre gets its place from the middle of the screen', () => {
  const {theatre} = raise()
  const dialog = getByRole(screen, 'dialog')
  Object.defineProperty(dialog, 'clientWidth', {value: 800, configurable: true})
  fireEvent(dialog, new window.MouseEvent('pointermove', {clientX: 600}))
  assert.equal(theatre.pointer, 0.25)
})

test('a tale without a voice says nothing: its text comes on when the voice cannot start', async () => {
  const stage = raise()
  stage.voice.holdsStart = true
  void stage.show.open(false)
  await stage.until('waiting')
  await stage.pass(1)
  stage.voice.answer('NotSupportedError')
  await stage.until('silent')
  assert.equal(news(), 'Голос не загрузился. Сказка идёт с текстом на экране.')
  assert.equal(button('Текст').getAttribute('aria-pressed'), 'true')
})

test('a screen reader does not know where it is: the page number follows a voice that went on in a hidden tab', async () => {
  const stage = raise()
  await readAt(stage, middle)
  stage.voice.second = 45
  await stage.pass(0.1)
  assert.equal(document.getElementById('where')!.textContent, '3 из 4')
})

test('the focus gets lost: a tale that has closed leaves nothing of its dialog', () => {
  raise()
  assert.ok(getByRole(screen, 'dialog'))
  player.lower()
  assert.equal(queryByRole(screen, 'dialog'), null)
})

test('the focus gets lost: it stays on the button that was pressed, also in a browser that gives a button no focus at a click', async () => {
  const stage = raise()
  await readAt(stage, middle)
  for (const name of ['Дальше', 'Назад']) {
    document.getElementById('stage')!.focus()
    fireEvent.click(button(name))
    await stage.until('playing')
    assert.equal(focused(), name === 'Дальше' ? 'next' : 'previous')
  }
})
