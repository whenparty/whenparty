import {readFileSync} from 'node:fs'
import {getAllByRole, getByRole, getByText, isInaccessible, queryAllByRole, queryByRole} from '@testing-library/dom'
import {JSDOM, type DOMWindow} from 'jsdom'
import type {GameHandlers, Json, Netcode, Snapshot, SnapshotView} from '@whenparty/netcode'
import {bindDocument} from '../document.ts'
import type {Focused, Target} from '../focus.ts'
import {newGame, type Cell, type Game} from '../tictactoe.ts'

export const pageUrl = 'https://games.when.party/tictactoe/'

const indexHtml = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')

export class FakeClipboard {
  readonly copies: string[] = []
  readonly #pending: {resolve(): void; reject(error: Error): void}[] = []

  writeText(text: string): Promise<void> {
    this.copies.push(text)
    return new Promise<void>((resolve, reject) => this.#pending.push({resolve: () => resolve(), reject}))
  }

  async end(succeeded: boolean): Promise<void> {
    const copy = this.#pending.shift()
    if (copy === undefined) {
      throw new Error('no copy is pending')
    }
    if (succeeded) {
      copy.resolve()
    } else {
      copy.reject(new Error('refused'))
    }
    await new Promise(resolve => setImmediate(resolve))
  }
}

export class FakeVisibility {
  visible = true

  constructor(document: Document) {
    Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => (this.visible ? 'visible' : 'hidden')})
  }
}

export class FakeAddressBar {
  readonly #window: DOMWindow

  constructor(window: DOMWindow) {
    this.#window = window
  }

  change(hash: string): void {
    this.#window.history.pushState(null, '', `#${hash}`)
    this.#window.dispatchEvent(new this.#window.HashChangeEvent('hashchange'))
  }
}

export interface Shown {
  readonly screen: 'lobby' | 'room' | 'both' | 'none'
  readonly formError: string | null
  readonly code: string | null
  readonly hosting: boolean
  readonly status: string
  readonly board: readonly Cell[]
  readonly names: readonly string[]
  readonly winning: readonly number[]
  readonly playable: readonly boolean[]
  readonly nextMatch: boolean
  readonly requests: readonly number[]
  readonly requestTexts: readonly string[]
  readonly copyLabel: string
}

export interface Person {
  open(): void
  startPressed(): void
  submitted(text: string): void
  addressChanged(): void
  leavePressed(): void
  copyPressed(): void
  cellClicked(index: number): void
  startNextPressed(): void
  answered(number: number, letIn: boolean): void
  visibilityChanged(): void
}

export type FocusMove = Target | {readonly to: 'elsewhere'}

export interface PageHarness {
  readonly window: DOMWindow
  readonly person: Person
  readonly copies: readonly string[]
  readonly focusMoves: readonly FocusMove[]
  readonly on: Required<GameHandlers>
  readonly view: Shown
  readonly said: readonly string[]
  readonly html: string
  readonly address: string
  readonly historyLength: number
  readonly opened: boolean
  hash: string
  focused: Focused
  visible: boolean
  copyEnds(succeeded: boolean): Promise<void>
  advance(ms: number): void
  sleep(ms: number): void
}

interface Timer {
  readonly id: number
  readonly due: number
  readonly then: () => void
}

const screenOf = (lobby: boolean, room: boolean): Shown['screen'] => (lobby ? (room ? 'both' : 'lobby') : room ? 'room' : 'none')

export const jsdomPage = (hash: string, createNetcode: (handlers: GameHandlers, page: PageHarness) => Netcode): PageHarness => {
  const {window} = new JSDOM(indexHtml, {url: hash === '' ? pageUrl : `${pageUrl}#${hash}`, runScripts: 'outside-only'})
  const {document} = window
  const clipboard = new FakeClipboard()
  const visibility = new FakeVisibility(document)
  const addressBar = new FakeAddressBar(window)
  const focusMoves: FocusMove[] = []
  const said: string[] = []
  const timers: Timer[] = []
  const requestNumbers = new WeakMap<Element, number>()
  let nextTimer = 1
  let now = 0
  let handlers: GameHandlers = {}
  let opened = false

  const main = getByRole(document.body, 'main')
  const button = (name: string | RegExp): HTMLElement => getByRole(main, 'button', {name, hidden: true})
  const startButton = (): HTMLElement => button('Start a game')
  const copyButton = (): HTMLElement => button(/^(Copy invite link|Copied|Copy failed)$/)
  const statusText = (): HTMLElement => getByRole(main, 'status', {hidden: true})
  const lobbyControls = (): HTMLElement[] => [startButton(), getByRole(main, 'textbox', {hidden: true}), button('Enter')]
  const shown = (each: Element): boolean => !isInaccessible(each)
  const cells = (): HTMLElement[] => getAllByRole(main, 'button', {name: /^Row \d, column \d, /, hidden: true})
  const requestRows = (): HTMLElement[] =>
    queryAllByRole(main, 'button', {name: 'Let in', hidden: true}).map(letIn => letIn.parentElement as HTMLElement)
  const requestRow = (number: number): HTMLElement | undefined => requestRows().find(row => requestNumbers.get(row) === number)
  const press = (name: string | RegExp): void => getByRole(main, 'button', {name}).click()
  const requestButton = (row: HTMLElement, button: 'letIn' | 'refuse'): HTMLElement =>
    getByRole(row, 'button', {name: button === 'letIn' ? 'Let in' : 'Refuse'})

  const targetOf = (focused: Element): Target | null => {
    if (focused === startButton()) {
      return {to: 'start'}
    }
    if (focused === statusText()) {
      return {to: 'status'}
    }
    if (focused === copyButton()) {
      return {to: 'copy'}
    }
    if (focused === cells()[0]) {
      return {to: 'firstCell'}
    }
    const row = requestRows().find(each => each.contains(focused))
    const number = row === undefined ? undefined : requestNumbers.get(row)
    return number === undefined ? null : {to: 'request', number, button: focused.textContent === 'Let in' ? 'letIn' : 'refuse'}
  }

  document.addEventListener('focusin', event => focusMoves.push(targetOf(event.target as Element) ?? {to: 'elsewhere'}))

  const takeAnnouncements = (records: readonly MutationRecord[]): void =>
    records.forEach(record => record.addedNodes.forEach(node => said.push(node.textContent ?? '')))
  const announcements = new window.MutationObserver(takeAnnouncements)
  announcements.observe(main.querySelector('[aria-live]') as Element, {childList: true})

  Object.defineProperty(window.navigator, 'clipboard', {configurable: true, value: clipboard})
  Object.assign(window, {
    setTimeout: (then: () => void, ms: number) => {
      const id = nextTimer++
      timers.push({id, due: now + ms, then})
      return id
    },
    clearTimeout: (id: number) => {
      const index = timers.findIndex(timer => timer.id === id)
      if (index >= 0) {
        timers.splice(index, 1)
      }
    }
  })

  const person: Person = {
    open() {
      opened = true
      window.history.replaceState(null, '', harness.hash === '' ? pageUrl : `#${harness.hash}`)
      bindDocument(window as unknown as Window, given => {
        handlers = {
          ...given,
          joinRequest: request => {
            const result = given.joinRequest?.(request)
            for (const row of requestRows()) {
              if (!requestNumbers.has(row)) {
                requestNumbers.set(row, request.number)
              }
            }
            return result
          }
        }
        return createNetcode(handlers, harness as PageHarness)
      })
    },
    startPressed: () => press('Start a game'),
    submitted(text) {
      const field = getByRole(main, 'textbox', {name: 'Or enter one with its code'}) as HTMLInputElement
      field.value = text
      press('Enter')
    },
    addressChanged: () => addressBar.change(harness.hash),
    leavePressed: () => press('Leave'),
    copyPressed: () => press(/^(Copy invite link|Copied|Copy failed)$/),
    cellClicked(index) {
      const cell = cells()[index]
      if (cell === undefined || !shown(cell)) {
        throw new Error(`no cell ${index} on screen`)
      }
      cell.click()
    },
    startNextPressed: () => press('Start the next match'),
    answered(number, letIn) {
      const row = requestRow(number)
      if (row === undefined || !shown(row)) {
        throw new Error(`no request ${number} on screen`)
      }
      requestButton(row, letIn ? 'letIn' : 'refuse').click()
    },
    visibilityChanged: () => document.dispatchEvent(new window.Event('visibilitychange'))
  }

  const harness = {
    window,
    person,
    copies: clipboard.copies,
    focusMoves,
    hash,
    get opened() {
      return opened
    },
    get visible() {
      return visibility.visible
    },
    set visible(value: boolean) {
      visibility.visible = value
    },
    get said() {
      takeAnnouncements(announcements.takeRecords())
      return said
    },
    get html() {
      return main.innerHTML
    },
    get address() {
      return window.location.href
    },
    get historyLength() {
      return window.history.length
    },
    get focused(): Focused {
      const active = document.activeElement
      if (active === null || active === document.body) {
        return {on: 'none'}
      }
      if (lobbyControls().includes(active as HTMLElement)) {
        return {on: 'lobby'}
      }
      const target = targetOf(active)
      if (target?.to === 'status') {
        return {on: 'status'}
      }
      if (target?.to === 'request') {
        return {on: 'request', number: target.number, button: target.button}
      }
      return active === button('Start the next match') ? {on: 'nextMatch'} : {on: 'room'}
    },
    set focused(focused: Focused) {
      if (focused.on === 'none') {
        ;(document.activeElement as HTMLElement | null)?.blur()
      } else if (focused.on === 'request') {
        const row = requestRow(focused.number)
        if (row === undefined) {
          throw new Error(`no request ${focused.number} on screen`)
        }
        requestButton(row, focused.button).focus()
      } else {
        ;({lobby: startButton, status: statusText, nextMatch: () => button('Start the next match'), room: () => button('Leave')})
          [focused.on]()
          .focus()
      }
    },
    copyEnds: (succeeded: boolean) => clipboard.end(succeeded),
    advance(ms: number) {
      const until = now + ms
      for (;;) {
        const [next] = timers.filter(timer => timer.due <= until).sort((a, b) => a.due - b.due || a.id - b.id)
        if (next === undefined) {
          break
        }
        timers.splice(timers.indexOf(next), 1)
        now = next.due
        next.then()
      }
      now = until
    },
    sleep(ms: number) {
      now += ms
    },
    get on() {
      return handlers as Required<GameHandlers>
    },
    get view(): Shown {
      if (!opened) {
        throw new Error('the page has not opened')
      }
      const boardCells = cells()
      const error = getByRole(main, 'alert', {hidden: true}).textContent
      const code = getByRole(main, 'strong', {hidden: true})
      return {
        screen: screenOf(shown(startButton()), shown(button('Leave'))),
        formError: error === '' ? null : error,
        code: shown(code) ? code.textContent : null,
        hosting: shown(getByText(main, 'you host')),
        status: statusText().textContent,
        board: boardCells.map(cell => (cell.textContent === '' ? null : (cell.textContent as Cell))),
        names: boardCells.map(cell => cell.getAttribute('aria-label') ?? ''),
        winning: boardCells.flatMap((cell, index) => (cell.classList.contains('win') ? [index] : [])),
        playable: boardCells.map(cell => cell.getAttribute('aria-disabled') === 'false'),
        nextMatch: queryByRole(main, 'button', {name: 'Start the next match'}) !== null,
        requests: requestRows()
          .filter(shown)
          .map(row => requestNumbers.get(row) ?? -1),
        requestTexts: requestRows()
          .filter(shown)
          .map(row => row.textContent),
        copyLabel: copyButton().textContent
      }
    }
  }
  return harness as PageHarness
}

export interface Played {
  readonly game?: Game | null
  readonly running?: boolean
  readonly match?: number
  readonly seats?: readonly (number | null)[]
  readonly number?: number
  readonly participant?: number
  readonly isHost?: boolean
  readonly term?: number
}

export const view = ({
  game = newGame(),
  running = true,
  match = 1,
  seats = [1, 2],
  number = 1,
  participant = 1,
  isHost = true,
  term = 1
}: Played = {}): SnapshotView => {
  const snapshot: Snapshot = {
    versions: [1, 1],
    state: game as unknown as Json,
    running,
    match: {term: 1, number: match},
    seats,
    queue: [],
    accepted: [],
    roomTime: 0,
    term,
    number
  }
  const index = seats.indexOf(participant)
  return {snapshot, participant, seat: index < 0 ? null : (['X', 'O'][index] ?? null), isHost}
}
