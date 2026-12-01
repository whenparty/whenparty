import type {GameHandlers, Netcode} from '@whenparty/netcode'
import type {Focused, RequestButton, Target} from './focus.ts'
import {TicTacToePage, type View} from './page.ts'

export const bindDocument = (window: Window, createNetcode: (handlers: GameHandlers) => Netcode): void => {
  const {document, location, history, navigator} = window
  const find = <T extends Element>(selector: string): T => {
    const found = document.querySelector<T>(selector)
    if (!found) {
      throw new Error(`missing ${selector}`)
    }
    return found
  }

  const lobby = find<HTMLElement>('#lobby')
  const create = find<HTMLButtonElement>('#create')
  const codeInput = find<HTMLInputElement>('#code')
  const joinError = find<HTMLElement>('#join-error')
  const room = find<HTMLElement>('#game')
  const codeLine = find<HTMLElement>('#code-line')
  const roomCode = find<HTMLElement>('#room-code')
  const copyLink = find<HTMLButtonElement>('#copy-link')
  const statusText = find<HTMLElement>('#status')
  const hostBadge = find<HTMLElement>('#host-badge')
  const nextMatch = find<HTMLButtonElement>('#next-match')
  const requests = find<HTMLElement>('#requests')
  const board = find<HTMLElement>('#board')
  const announcements = find<HTMLElement>('#announcements')

  const announce = (text: string): void => {
    const announcement = document.createElement('p')
    announcement.textContent = text
    announcements.replaceChildren(announcement)
  }

  const page: TicTacToePage = new TicTacToePage({
    createNetcode,
    hash: () => location.hash.slice(1),
    replaceAddress: code => history.replaceState(null, '', code === null ? `${location.pathname}${location.search}` : `#${code}`),
    inviteLink: () => location.href,
    copy: async text => navigator.clipboard.writeText(text),
    after: (ms, then) => {
      const timer = window.setTimeout(then, ms)
      return () => window.clearTimeout(timer)
    },
    render: view => render(view),
    focused: () => focused(),
    focus: target => elementOf(target)?.focus(),
    visible: () => document.visibilityState === 'visible',
    announce
  })

  const cellName = (index: number, mark: string | null): string =>
    `Row ${Math.floor(index / 3) + 1}, column ${(index % 3) + 1}, ${mark ?? 'empty'}`

  const cells = Array.from({length: 9}, (_, index) => {
    const cell = document.createElement('button')
    cell.type = 'button'
    cell.addEventListener('click', () => page.cellClicked(index))
    board.append(cell)
    return cell
  })

  interface RequestRow {
    readonly row: HTMLElement
    readonly buttons: {readonly [B in RequestButton]: HTMLButtonElement}
  }

  const requestRows = new Map<number, RequestRow>()
  const requestRow = (number: number): RequestRow => {
    const row = document.createElement('p')
    row.className = 'request'
    const text = document.createElement('span')
    text.textContent = 'A player wants to join.'
    const letIn = document.createElement('button')
    letIn.type = 'button'
    letIn.textContent = 'Let in'
    letIn.addEventListener('click', () => page.answered(number, true))
    const refuse = document.createElement('button')
    refuse.type = 'button'
    refuse.textContent = 'Refuse'
    refuse.addEventListener('click', () => page.answered(number, false))
    row.append(text, letIn, refuse)
    return {row, buttons: {letIn, refuse}}
  }

  const focused = (): Focused => {
    const active = document.activeElement
    if (active === null || !(lobby.contains(active) || room.contains(active))) {
      return {on: 'none'}
    }
    if (lobby.contains(active)) {
      return {on: 'lobby'}
    }
    if (active === statusText) {
      return {on: 'status'}
    }
    if (active === nextMatch) {
      return {on: 'nextMatch'}
    }
    for (const [number, {buttons}] of requestRows) {
      for (const button of ['letIn', 'refuse'] as const) {
        if (active === buttons[button]) {
          return {on: 'request', number, button}
        }
      }
    }
    return {on: 'room'}
  }

  const elementOf = (target: Target): HTMLElement | undefined => {
    switch (target.to) {
      case 'start':
        return create
      case 'status':
        return statusText
      case 'copy':
        return copyLink
      case 'firstCell':
        return cells[0]
      case 'request':
        return requestRows.get(target.number)?.buttons[target.button]
    }
  }

  const renderRequests = (shown: readonly number[]): void => {
    for (const [number, {row}] of requestRows) {
      if (!shown.includes(number)) {
        row.remove()
        requestRows.delete(number)
      }
    }
    for (const number of shown) {
      if (!requestRows.has(number)) {
        const added = requestRow(number)
        requestRows.set(number, added)
        requests.append(added.row)
      }
    }
  }

  const render = (view: View): void => {
    lobby.hidden = view.screen !== 'lobby'
    room.hidden = view.screen !== 'room'
    joinError.textContent = view.formError ?? ''
    codeLine.hidden = view.code === null
    roomCode.textContent = view.code ?? ''
    copyLink.textContent = view.copyLabel
    hostBadge.hidden = !view.hosting
    if (statusText.textContent !== view.status) {
      statusText.textContent = view.status
    }
    nextMatch.hidden = !view.nextMatch
    cells.forEach((cell, index) => {
      const mark = view.board[index] ?? null
      cell.textContent = mark ?? ''
      cell.ariaLabel = cellName(index, mark)
      cell.ariaDisabled = view.playable[index] === true ? 'false' : 'true'
      cell.classList.toggle('win', view.winning.includes(index))
    })
    renderRequests(view.requests)
  }

  create.addEventListener('click', () => page.startPressed())
  find('#join').addEventListener('submit', event => {
    event.preventDefault()
    page.submitted(codeInput.value)
  })
  copyLink.addEventListener('click', () => page.copyPressed())
  nextMatch.addEventListener('click', () => page.startNextPressed())
  find('#leave').addEventListener('click', () => page.leavePressed())
  window.addEventListener('hashchange', () => page.addressChanged())
  document.addEventListener('visibilitychange', () => page.visibilityChanged())

  page.open()
}
