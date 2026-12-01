import AxeBuilder from '@axe-core/playwright'
import {expect, test as base, type Locator, type Page, type WebSocket} from '@playwright/test'
import Color from 'colorjs.io'
import {expectNoCspViolation, watchCsp} from '../../../../tests/csp.ts'

const onImages = !!process.env.GAMES_E2E
export const pageUrl = onImages ? 'https://games.when.party/tictactoe/' : 'http://localhost:5174/tictactoe/'
export const networkWaitMs = 10_000
const signalingUrl = onImages ? 'wss://signaling.when.party/platform' : 'ws://localhost:8080/platform'

export interface Players {
  readonly host: Page
  readonly guest: Page
  readonly code: string
}

interface Player {
  readonly page: Page
  readonly signaling: WebSocket[]
}

const leaveRoom = async ({page, signaling}: Player): Promise<void> => {
  const leave = page.getByRole('button', {name: 'Leave'})
  if (await leave.isVisible()) {
    await leave.click()
  }
  await expect.poll(() => signaling.every(socket => socket.isClosed()), {timeout: networkWaitMs}).toBe(true)
}

export const test = base.extend<{newPlayer: (url?: string) => Promise<Page>; players: Players}>({
  newPlayer: async ({browser, browserName}, use) => {
    const players: Player[] = []
    await use(async (url = pageUrl) => {
      const context = await watchCsp(
        await browser.newContext({
          permissions: browserName === 'chromium' ? ['clipboard-read', 'clipboard-write'] : []
        })
      )
      const page = await context.newPage()
      const player: Player = {page, signaling: []}
      page.on('websocket', socket => socket.url() === signalingUrl && player.signaling.push(socket))
      players.push(player)
      await page.goto(url)
      return page
    })
    for (const player of players) {
      await leaveRoom(player)
      expectNoCspViolation(player.page.context())
    }
    await Promise.all(players.map(({page}) => page.context().close()))
  },
  players: async ({newPlayer}, use) => {
    const host = await newPlayer()
    await host.getByRole('button', {name: 'Start a game'}).click()
    const code = await codeOf(host)
    const guest = await newPlayer(`${pageUrl}#${code}`)
    await expect(statusOf(guest)).toHaveText('You are O. X to move.', {timeout: networkWaitMs})
    await use({host, guest, code})
  }
})

const statusOf = (page: Page): Locator => page.locator('#status')

export const codeOf = async (page: Page): Promise<string> => {
  const code = page.locator('#room-code')
  await expect(code).toHaveText(/^\w{5}$/, {timeout: networkWaitMs})
  return (await code.textContent()) ?? ''
}

export const cellOf = (page: Page, index: number): Locator =>
  page.getByRole('button', {name: new RegExp(`^Row ${Math.floor(index / 3) + 1}, column ${(index % 3) + 1}, `)})

export const play = async (players: Players, cells: readonly number[], movesBefore = 0): Promise<void> => {
  for (const [offset, index] of cells.entries()) {
    const move = movesBefore + offset
    const [mover, other] = move % 2 === 0 ? [players.host, players.guest] : [players.guest, players.host]
    const mark = move % 2 === 0 ? 'X' : 'O'
    await expect(cellOf(mover, index)).toHaveAttribute('aria-disabled', 'false', {timeout: networkWaitMs})
    await cellOf(mover, index).click()
    await expect(cellOf(other, index)).toHaveText(mark, {timeout: networkWaitMs})
  }
}

export const colorSchemes = ['light', 'dark'] as const

export const contrastOf = (first: string, second: string): number => new Color(first).contrast(new Color(second), 'WCAG21')

export const expectTextsReadable = async (page: Page, mustCheck: readonly string[]): Promise<void> => {
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({colorScheme})
    const results = await new AxeBuilder({page}).include('main').withRules(['color-contrast']).analyze()
    expect(
      [...results.violations, ...results.incomplete].flatMap(result => result.nodes.map(node => node.html)),
      colorScheme
    ).toEqual([])
    const checked = (results.passes.find(result => result.id === 'color-contrast')?.nodes ?? []).map(node => node.target.join(' '))
    expect(checked, colorScheme).toEqual(expect.arrayContaining([...mustCheck]))
  }
}

export const expectEdgesVisible = async (page: Page, edges: Locator): Promise<void> => {
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({colorScheme})
    // look rule: 2-16
    const background = await page.locator('body').evaluate(body => getComputedStyle(body).backgroundColor)
    for (const edge of await edges.all()) {
      // look rule: 2-16
      const color = await edge.evaluate(element => getComputedStyle(element).borderTopColor)
      expect
        .soft(contrastOf(color, background), `${colorScheme} edge of ${(await edge.getAttribute('id')) ?? (await edge.textContent())}`)
        .toBeGreaterThanOrEqual(3)
    }
  }
}

export interface CellLook {
  readonly background: string
  readonly frame: string
  readonly edge: string
}

export const cellLooksOf = (page: Page): Promise<CellLook[]> =>
  page.locator('#board button').evaluateAll(cells =>
    cells.map(cell => {
      // look rule: 2-7
      const style = getComputedStyle(cell)
      return {background: style.backgroundColor, frame: style.boxShadow, edge: style.borderTopWidth}
    })
  )

export const recordAnnouncements = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const said: string[] = []
    Object.assign(window, {said})
    new MutationObserver(changes => {
      for (const change of changes) {
        change.addedNodes.forEach(node => said.push(node.textContent ?? ''))
      }
    }).observe(document.querySelector('#announcements') as Node, {childList: true})
  })

export const announcedOn = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as {said: string[]}).said)

export const expectAnnounced = async (page: Page, texts: readonly string[]): Promise<void> => {
  await expect.poll(() => announcedOn(page)).toEqual(texts)
  const region = page.locator('#announcements')
  await expect(region.locator('> *')).toHaveCount(1)
  const box = await region.boundingBox()
  expect(box === null || (box.width <= 1 && box.height <= 1), 'the announcements take no room on screen').toBe(true)
}

export const expectFocusRing = async (cell: Locator): Promise<void> => {
  await expect(cell).toBeFocused()
  const ring = await cell.evaluate(focused => {
    // look rule: 2-20
    const style = getComputedStyle(focused)
    return {style: style.outlineStyle, width: parseFloat(style.outlineWidth)}
  })
  expect.soft(ring.style).not.toBe('none')
  expect.soft(ring.width).toBeGreaterThan(0)
}
