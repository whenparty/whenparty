import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mock} from 'node:test'
import {getAllByRole, queryAllByRole, queryByRole} from '@testing-library/dom'
import {JSDOM, type DOMWindow} from 'jsdom'
import type {DeviceVoice} from '../voice.ts'
import {FakeCanvasContext, FakeDOMMatrix, FakePath2D, type Point} from './fake-canvas.ts'
import {freshModules} from './fresh-modules.ts'

export type {Point} from './fake-canvas.ts'

type Page = typeof import('../page.ts')
type Field = typeof import('../road/field.ts')
type Sheet = typeof import('../scribble/figures.ts')
type Easel = typeof import('../paint/easel.ts')

export interface Size {
  readonly width: number
  readonly height: number
}

interface FreePlay {
  readonly vehicles: readonly {readonly kind: string; readonly at: Point; readonly things: number}[]
  readonly fire: Point | null
  readonly isFireOut: boolean
}

interface Story {
  readonly name: string
  readonly start: Point
  readonly vehicle: Point
  readonly items: readonly (Point & {readonly isTaken: boolean})[]
  readonly target: Point
}

interface Figure extends Point {
  readonly name: string | null
  readonly isMonster: boolean
  readonly lines: number
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
}

const pageUrl = 'https://games.when.party/drawing/'
const urlWhoseStorageIsRefused = 'about:blank'
const indexHtml = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
const frameMs = 50
const stepOfFinger = 10
const movesPerFrame = 4
const widthOfFinger = 40
const heightOfFlames = 24
const onSheet = 1
const onButton = 9
const activating = ['pointerup', 'click']

export const sizeOfSheet: Size = {width: 1000, height: 760}

export const voicesOfTheDevice: readonly DeviceVoice[] = [
  {name: 'Samantha', lang: 'en-US', default: true},
  {name: 'Milena', lang: 'ru-RU', default: false}
]

class FrameClock {
  now = 0
  #callbacks = new Map<number, FrameRequestCallback>()
  #next = 1

  readonly request = (callback: FrameRequestCallback): number => {
    this.#callbacks.set(this.#next, callback)
    return this.#next++
  }

  readonly cancel = (id: number): void => {
    this.#callbacks.delete(id)
  }

  tick(ms: number): void {
    this.now += ms
    mock.timers.tick(ms)
    const callbacks = this.#callbacks
    this.#callbacks = new Map()
    callbacks.forEach(callback => callback(this.now))
  }
}

export class FakeSpeechSynthesisUtterance {
  readonly text: string
  voice: DeviceVoice | null = null
  lang = ''
  volume = 1
  pitch = 1

  constructor(text: string) {
    this.text = text
  }
}

export interface Heard {
  readonly text: string
  readonly voice: string | null
  readonly at: number
}

export class FakeSpeechSynthesis extends EventTarget {
  readonly heard: Heard[] = []
  readonly #clock: FrameClock
  readonly #isTouched: () => boolean
  readonly #msPerLetter: number
  #voices: readonly DeviceVoice[]
  #queue: FakeSpeechSynthesisUtterance[] = []
  #isUnlocked = false

  constructor(voices: readonly DeviceVoice[], msPerLetter: number, clock: FrameClock, isTouched: () => boolean) {
    super()
    this.#voices = voices
    this.#msPerLetter = msPerLetter
    this.#clock = clock
    this.#isTouched = isTouched
  }

  get saying(): string | null {
    return this.#queue[0]?.text ?? null
  }

  getVoices(): DeviceVoice[] {
    return [...this.#voices]
  }

  give(voices: readonly DeviceVoice[], isTold = true): void {
    this.#voices = voices
    if (!isTold) return
    this.dispatchEvent(new Event('voiceschanged'))
  }

  speak(utterance: FakeSpeechSynthesisUtterance): void {
    this.#isUnlocked ||= this.#isTouched()
    if (!this.#isUnlocked) return
    this.#queue.push(utterance)
    if (this.#queue.length === 1) this.#say(utterance)
  }

  cancel(): void {
    this.#queue = []
  }

  #say(utterance: FakeSpeechSynthesisUtterance): void {
    const {text, voice, volume} = utterance
    if (volume > 0) this.heard.push({text, voice: voice?.name ?? null, at: this.#clock.now})
    setTimeout(() => {
      if (this.#queue[0] !== utterance) return
      this.#queue.shift()
      const [next] = this.#queue
      if (next !== undefined) this.#say(next)
    }, text.length * this.#msPerLetter)
  }
}

class FakeAudioParam {
  setValueAtTime(): void {}
  exponentialRampToValueAtTime(): void {}
}

interface Tone {
  readonly from: number
  to: number
}

const audioContextOf = (clock: FrameClock, tones: Tone[]) => {
  class FakeAudioNode {
    readonly gain = new FakeAudioParam()
    readonly frequency = new FakeAudioParam()
    type = ''
    #tone: Tone | null = null
    readonly #context: FakeAudioContext

    constructor(context: FakeAudioContext) {
      this.#context = context
    }

    connect<Next>(next: Next): Next {
      return next
    }

    start(from = 0): void {
      this.#tone = {from: Math.max(from, this.#context.currentTime), to: Infinity}
      if (this.#context.state === 'running') tones.push(this.#tone)
    }

    stop(to = 0): void {
      if (this.#tone !== null) this.#tone.to = Math.max(to, this.#context.currentTime)
    }
  }

  class FakeAudioContext {
    state = 'running'
    readonly destination = {}

    get currentTime(): number {
      return clock.now / 1000
    }

    createOscillator(): FakeAudioNode {
      return new FakeAudioNode(this)
    }

    createGain(): FakeAudioNode {
      return new FakeAudioNode(this)
    }

    async resume(): Promise<void> {
      this.state = 'running'
    }
  }

  return FakeAudioContext
}

const FakeLayout = (window: DOMWindow, {width, height}: Size): void => {
  Object.assign(window, {innerWidth: width, innerHeight: height})
  const sizes = {clientWidth: {configurable: true, value: width}, clientHeight: {configurable: true, value: height}}
  Object.defineProperties(window.document.querySelector('#sheet') as Element, sizes)
}

const resizeObserverOf = (watchers: Set<() => void>) => {
  class FakeResizeObserver {
    readonly #tell: () => void

    constructor(tell: () => void) {
      this.#tell = tell
    }

    observe(): void {
      watchers.add(this.#tell)
      setTimeout(this.#tell, 0)
    }

    unobserve(): void {
      watchers.delete(this.#tell)
    }

    disconnect(): void {
      watchers.delete(this.#tell)
    }
  }

  return FakeResizeObserver
}

const FakeMatchMedia =
  (isMotionReduced: boolean) =>
  (query: string): object =>
    Object.assign(new EventTarget(), {
      media: query,
      matches: isMotionReduced && /prefers-reduced-motion\s*:\s*reduce/.test(query),
      addListener() {}
    })

const FakeLanguages = (window: DOMWindow, languages: readonly string[]): void => {
  Object.defineProperty(window.navigator, 'languages', {value: languages})
  Object.defineProperty(window.navigator, 'language', {value: languages[0]})
}

const startOfPath = (data: string): Point => {
  const [x, y] = data.match(/-?[\d.]+/g) ?? []
  return {x: Number(x), y: Number(y)}
}

const FakeSvgGeometry = (window: DOMWindow): void => {
  Object.assign(window.SVGElement.prototype, {
    getTotalLength: () => 0,
    getPointAtLength(this: SVGElement): Point {
      return startOfPath(this.getAttribute('d') ?? '')
    }
  })
}

const seededRandom = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0
  let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
}

const pointOf = ([x, y]: readonly [number, number]): Point => ({x, y})

export const distance = (from: Point, to: Point): number => Math.hypot(to.x - from.x, to.y - from.y)

export const towards = (from: Point, to: Point, length: number): Point => {
  const share = length / distance(from, to)
  return {x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share}
}

export const dense = (corners: readonly Point[]): Point[] =>
  corners.flatMap((corner, index) => {
    const from = corners[index - 1]
    if (from === undefined) return [corner]
    const count = Math.max(1, Math.ceil(distance(from, corner) / stepOfFinger))
    return Array.from({length: count}, (_, step) => {
      const share = (step + 1) / count
      return {x: from.x + (corner.x - from.x) * share, y: from.y + (corner.y - from.y) * share}
    })
  })

interface Modules {
  readonly page: Page
  readonly field: Field
  readonly figures: Sheet
  readonly easel: Easel
}

type Lacking = 'AudioContext' | 'speechSynthesis' | 'SpeechSynthesisUtterance'

export interface Opening {
  readonly languages?: readonly string[]
  readonly stored?: Readonly<Record<string, string>>
  readonly refusesStorage?: boolean
  readonly voices?: readonly DeviceVoice[]
  readonly msPerLetter?: number
  readonly reducedMotion?: boolean
  readonly lacks?: readonly Lacking[]
}

interface Touch {
  readonly pointerId: number
  readonly width?: number
}

export interface Finger {
  move(corners: readonly Point[]): void
  lift(waitMs?: number): void
}

export class OpenPage {
  readonly #opening: Opening
  readonly #window: DOMWindow
  readonly #clock = new FrameClock()
  readonly #contexts = new WeakMap<HTMLCanvasElement, FakeCanvasContext>()
  readonly #sheetElement: HTMLCanvasElement
  readonly #modules: Modules
  readonly #watchersOfSize = new Set<() => void>()
  readonly #errors: unknown[] = []
  #isTouched = false
  readonly speech: FakeSpeechSynthesis
  readonly tones: Tone[] = []

  constructor(opening: Opening, modules: Modules) {
    const {
      languages = ['en-US'],
      stored = {},
      refusesStorage = false,
      voices = voicesOfTheDevice,
      msPerLetter = 50,
      reducedMotion = false,
      lacks = []
    } = opening
    this.#opening = opening
    this.#modules = modules
    const {window} = new JSDOM(indexHtml, {url: refusesStorage ? urlWhoseStorageIsRefused : pageUrl, runScripts: 'outside-only'})
    this.#window = window
    window.addEventListener('error', ({error}) => this.#errors.push(error))
    this.#sheetElement = window.document.querySelector('#sheet') as HTMLCanvasElement
    this.speech = new FakeSpeechSynthesis(voices, msPerLetter, this.#clock, () => this.#isTouched)
    if (!refusesStorage) Object.entries(stored).forEach(([key, value]) => window.localStorage.setItem(key, value))
    FakeLayout(window, sizeOfSheet)
    FakeLanguages(window, languages)
    FakeSvgGeometry(window)
    window.HTMLCanvasElement.prototype.getContext = this.#contextGetter() as never
    const offered = {
      matchMedia: FakeMatchMedia(reducedMotion),
      requestAnimationFrame: this.#clock.request,
      cancelAnimationFrame: this.#clock.cancel,
      ResizeObserver: resizeObserverOf(this.#watchersOfSize),
      AudioContext: audioContextOf(this.#clock, this.tones),
      speechSynthesis: this.speech,
      SpeechSynthesisUtterance: FakeSpeechSynthesisUtterance
    }
    Object.assign(window, Object.fromEntries(Object.entries(offered).filter(([name]) => !lacks.includes(name as Lacking))))
    mock.timers.reset()
    mock.timers.enable({apis: ['setTimeout']})
    modules.page.openPage(window as unknown as Parameters<Page['openPage']>[0])
    this.advance(100)
  }

  #contextOf(canvas: HTMLCanvasElement): FakeCanvasContext {
    const context = this.#contexts.get(canvas) ?? new FakeCanvasContext(canvas, other => this.#contextOf(other))
    this.#contexts.set(canvas, context)
    return context
  }

  #contextGetter(): (this: HTMLCanvasElement) => FakeCanvasContext {
    const contextOf = (canvas: HTMLCanvasElement): FakeCanvasContext => this.#contextOf(canvas)
    return function () {
      return contextOf(this)
    }
  }

  get document(): Document {
    return this.#window.document
  }

  get #body(): HTMLElement {
    return this.document.body
  }

  get canvas(): FakeCanvasContext {
    return this.#contextOf(this.#sheetElement)
  }

  get now(): number {
    return this.#clock.now
  }

  get size(): Size {
    return {width: this.#window.innerWidth, height: this.#window.innerHeight}
  }

  get story(): Story {
    const {scene} = this.#modules.field.storyField()
    assert.ok(scene, 'a story')
    const {car, items, start, story, target} = scene
    return {
      name: story.name,
      start: pointOf(start),
      vehicle: pointOf(car.at),
      items: items.map(({x, y, takenAt}) => ({x, y, isTaken: takenAt > 0})),
      target: pointOf(target)
    }
  }

  get freePlay(): FreePlay {
    const {fire, roads} = this.#modules.field.freeField()
    const vehicles = roads.flatMap(({at, items, kind}) =>
      at ? [{kind, at: pointOf(at), things: items.filter(({takenAt}) => !takenAt).length}] : []
    )
    return {vehicles, fire: fire && {x: fire.x, y: fire.y - heightOfFlames}, isFireOut: !!fire?.outAt}
  }

  get figures(): Figure[] {
    return this.#modules.figures.sheet.figures.map(({idea, monster, outline, reading, strokes}) => {
      const bounds = outline ?? reading?.all
      assert.ok(bounds, 'the place of a figure')
      const {left, right, top, bottom} = bounds
      const middle = {x: (left + right) / 2, y: (top + bottom) / 2}
      return {...middle, name: idea?.name ?? null, isMonster: monster !== null, lines: strokes.length, left, right, top, bottom}
    })
  }

  startsOf(paths: readonly string[]): Point[] {
    return paths.map(startOfPath).map(({x, y}) => pointOf(this.#modules.easel.onSheet([x, y])))
  }

  get hint(): string | null {
    const hint = this.document.querySelector('#hint') as HTMLElement
    return hint.hidden ? null : hint.textContent
  }

  get heard(): string[] {
    return this.speech.heard.map(({text}) => text)
  }

  get stored(): Record<string, string> {
    return this.#opening.refusesStorage ? {} : {...this.#window.localStorage}
  }

  get picture(): string {
    return JSON.stringify(this.canvas.marks, (_, value) => (typeof value === 'number' ? Math.round(value * 100) / 100 : value))
  }

  get names(): string[] {
    return queryAllByRole(this.#body, 'button').map(button => button.getAttribute('aria-label') ?? button.textContent.trim())
  }

  get texts(): string[] {
    const shown = [...this.document.querySelectorAll('button, p')].filter(element => element.closest('[hidden]') === null)
    return [...new Set([...shown.map(element => element.textContent.replace(/\s+/g, ' ').trim()), ...this.canvas.texts])].filter(Boolean)
  }

  button(name: string | RegExp): HTMLElement | null {
    return queryByRole(this.#body, 'button', {name})
  }

  get sheetName(): string | null {
    return getAllByRole(this.#body, 'img')[0].getAttribute('aria-label')
  }

  advance(ms: number): void {
    for (let left = ms; left > 0; left -= frameMs) {
      this.canvas.marks = []
      this.#clock.tick(Math.min(left, frameMs))
      if (this.#errors.length > 0) throw this.#errors[0]
    }
  }

  advanceUntil(isReached: () => boolean, limitMs: number): boolean {
    for (let waited = 0; waited < limitMs && !isReached(); waited += frameMs) this.advance(frameMs)
    return isReached()
  }

  #point(target: Element, type: string, {x, y}: Point, {pointerId, width = widthOfFinger}: Touch): void {
    this.#isTouched = activating.includes(type)
    const event = new this.#window.PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId,
      pointerType: 'touch',
      isPrimary: pointerId === onSheet,
      width,
      detail: type === 'click' ? 1 : 0
    })
    event.getCoalescedEvents = () => [event]
    target.dispatchEvent(event)
    this.#isTouched = false
  }

  press(name: string | RegExp): void {
    this.hold(name, 0)
  }

  hold(name: string | RegExp, ms: number, ending: 'pointerup' | 'pointercancel' | 'none' = 'pointerup'): void {
    const button = this.button(name)
    if (button === null) return
    const send = (type: string): void => this.#point(button, type, {x: 0, y: 0}, {pointerId: onButton})
    send('pointerdown')
    this.advance(ms)
    if (ending === 'none') return
    send(ending)
    if (ending === 'pointerup') send('click')
    this.advance(100)
  }

  pressByKeyboard(name: string): void {
    this.#isTouched = true
    this.button(name)?.click()
    this.#isTouched = false
    this.advance(100)
  }

  finger(from: Point, touch: Touch = {pointerId: onSheet}): Finger {
    let at = from
    const send = (type: string, point: Point): void => {
      at = point
      this.#point(this.#sheetElement, type, point, touch)
    }
    send('pointerdown', from)
    return {
      move: corners =>
        dense([at, ...corners])
          .slice(1)
          .forEach((point, index) => {
            send('pointermove', point)
            if (index % movesPerFrame === 0) this.advance(frameMs)
          }),
      lift: (waitMs = 100) => {
        send('pointerup', at)
        this.advance(waitMs)
      }
    }
  }

  draw([from, ...corners]: readonly Point[], touch?: Touch): void {
    const finger = this.finger(from, touch)
    finger.move(corners)
    finger.lift()
  }

  resize(size: Size): void {
    FakeLayout(this.#window, size)
    this.#window.dispatchEvent(new this.#window.Event('resize'))
    this.#watchersOfSize.forEach(tell => tell())
    this.advance(100)
  }

  reload(changed: Opening = {}): Promise<OpenPage> {
    return open({...this.#opening, stored: this.stored, ...changed})
  }
}

export const open = async (opening: Opening = {}): Promise<OpenPage> => {
  Object.assign(globalThis, {Path2D: FakePath2D, DOMMatrix: FakeDOMMatrix})
  const load = freshModules()
  const [page, field, figures, easel] = await Promise.all(['page.ts', 'road/field.ts', 'scribble/figures.ts', 'paint/easel.ts'].map(load))
  return new OpenPage(opening, {page, field, figures, easel} as Modules)
}

export const seedRandom = (seed: number): void => {
  Math.random = seededRandom(seed)
}
