import {expect, type Page} from '@playwright/test'
import {contrastOf} from '../../../../tests/contrast.ts'
import {cellLooksOf, codeOf, networkWaitMs, pageUrl, play, test, type CellLook} from './browser-players.ts'

test('2-2 submitting the empty form tells that it is not a room code', async ({newPlayer}) => {
  const page = await newPlayer()
  await page.getByRole('button', {name: 'Enter'}).click()
  await expect(page.getByRole('alert')).toHaveText('That is not a room code. Codes have 5 characters, like K7MXQ.')
})

test('2-6 2-14 the page puts the code into its address without a new history entry, and removes it when it leaves', async ({newPlayer}) => {
  const host = await newPlayer()
  const entries = await host.evaluate(() => history.length)
  await host.getByRole('button', {name: 'Start a game'}).click()
  const code = await codeOf(host)
  await expect(host).toHaveURL(`${pageUrl}#${code}`)
  expect(await host.evaluate(() => history.length)).toBe(entries)
  await host.getByRole('button', {name: 'Leave'}).click()
  await expect(host).toHaveURL(pageUrl)
})

test('2-3 2-14 the copy button copies the invite link, the address of the page with the code', {tag: '@chromium'}, async ({newPlayer}) => {
  const host = await newPlayer()
  await host.getByRole('button', {name: 'Start a game'}).click()
  const code = await codeOf(host)
  await host.getByRole('button', {name: 'Copy invite link'}).click()
  await expect.poll(() => host.evaluate(() => navigator.clipboard.readText())).toBe(`${pageUrl}#${code}`)
})

test('2-5 when the address changes to text that is not a room code, the page shows the lobby', async ({newPlayer}) => {
  const host = await newPlayer()
  await host.getByRole('button', {name: 'Start a game'}).click()
  await codeOf(host)
  await host.evaluate(() => (location.hash = 'not-a-code'))
  await expect(host.getByRole('button', {name: 'Start a game'})).toBeVisible()
})

const colorSchemes = ['light', 'dark'] as const
const minTextContrast = 4.5
const minEdgeContrast = 3

const frameColorOf = (look: CellLook) => (look.frame.includes('inset') ? look.frame.match(/rgba?\([^)]*\)/)?.[0] : undefined)

const winShown = (looks: readonly CellLook[], winning: readonly number[]) => {
  const winningColors = new Set(winning.map(index => looks[index]?.background))
  const others = looks.filter((_, index) => !winning.includes(index))
  return (
    winningColors.size === 1 &&
    others.every(look => !winningColors.has(look.background) && look.frame === 'none') &&
    winning.every(index => {
      const look = looks[index]
      const frame = look && frameColorOf(look)
      return !!look && !!frame && contrastOf(frame, look.background) >= minEdgeContrast
    })
  )
}

test(
  '2-7 the winning cells differ from the other cells, in the light and the dark scheme by a colour and a frame of at least 3:1 to it, in forced colours by a sign, until the next match starts',
  {tag: '@chromium'},
  async ({players}) => {
    await play(players, [0, 3, 1, 4, 2])
    for (const colorScheme of colorSchemes) {
      await players.guest.emulateMedia({colorScheme})
      await expect.poll(async () => winShown(await cellLooksOf(players.guest), [0, 1, 2]), {message: colorScheme}).toBe(true)
    }
    await players.guest.emulateMedia({forcedColors: 'active'})
    const edges = await cellLooksOf(players.guest)
    const winningEdge = Math.min(...edges.slice(0, 3).map(look => parseFloat(look.edge)))
    expect(
      edges.slice(3).every(look => parseFloat(look.edge) < winningEdge),
      'forced colours'
    ).toBe(true)
    await players.guest.emulateMedia({forcedColors: 'none'})
    await players.host.getByRole('button', {name: 'Start the next match'}).click()
    await expect
      .poll(
        async () => {
          const looks = await cellLooksOf(players.guest)
          return new Set(looks.map(look => look.background)).size === 1 && looks.every(look => look.frame === 'none')
        },
        {timeout: networkWaitMs}
      )
      .toBe(true)
  }
)

interface Pair {
  readonly what: string
  readonly color: string
  readonly background: string
}

const contrastsOf = (page: Page) =>
  page.locator('body').evaluate(body => {
    const opaque = (color: string) => color !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(color)
    const backgroundOf = (element: Element) => {
      for (let each: Element | null = element; each; each = each.parentElement) {
        const color = getComputedStyle(each).backgroundColor
        if (opaque(color)) {
          return color
        }
      }
      return 'rgb(255, 255, 255)'
    }
    const visible = [...body.querySelectorAll('main *')].filter(element => element.checkVisibility())
    const texts = visible
      .filter(element => [...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()))
      .map(element => ({
        what: element.textContent?.trim() ?? '',
        color: getComputedStyle(element).color,
        background: backgroundOf(element)
      }))
    const placeholders = visible
      .filter((element): element is HTMLInputElement => element instanceof HTMLInputElement && !element.value && !!element.placeholder)
      .map(input => ({what: input.placeholder, color: getComputedStyle(input, '::placeholder').color, background: backgroundOf(input)}))
    const page = getComputedStyle(body).backgroundColor
    const edges = visible
      .filter(element => element instanceof HTMLButtonElement || element instanceof HTMLInputElement)
      .map(element => ({
        what: `edge of ${element.textContent?.trim() || element.getAttribute('aria-label') || element.id}`,
        color: getComputedStyle(element).borderTopColor,
        background: page
      }))
    return {texts: [...texts, ...placeholders], edges}
  })

const belowMinimum = async (page: Page) => {
  const {texts, edges} = await contrastsOf(page)
  const below = (pairs: readonly Pair[], minimum: number) =>
    pairs.filter(pair => contrastOf(pair.color, pair.background) < minimum).map(pair => pair.what)
  return {below: [...below(texts, minTextContrast), ...below(edges, minEdgeContrast)], checked: [...texts, ...edges].map(pair => pair.what)}
}

const expectReadable = async (page: Page, mustCheck: readonly string[]) => {
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({colorScheme})
    const {below, checked} = await belowMinimum(page)
    expect(below, colorScheme).toEqual([])
    expect(checked, colorScheme).toEqual(expect.arrayContaining([...mustCheck]))
  }
}

test('2-15 2-16 in the light and the dark colour scheme, every text has a contrast of at least 4.5:1 to its background, and the edges of the buttons, the code field and the cells at least 3:1 to the page', async ({
  newPlayer
}) => {
  const page = await newPlayer()
  await page.getByRole('button', {name: 'Enter'}).click()
  await expect(page.getByRole('alert')).not.toBeEmpty()
  await expectReadable(page, ['Start a game', 'K7MXQ', 'Enter', 'edge of Start a game', 'edge of code', 'edge of Enter'])
  await page.getByRole('button', {name: 'Start a game'}).click()
  await codeOf(page)
  await expect(page.locator('#host-badge')).toBeVisible()
  const cells = Array.from({length: 9}, (_, index) => `edge of Cell ${index + 1}`)
  await expectReadable(page, ['you host', 'Copy invite link', 'Leave', 'edge of Copy invite link', 'edge of Leave', ...cells])
})

test(
  '2-15 2-16 after a win, the marks on the winning cells and the button that starts the next match keep their contrasts in both colour schemes',
  {tag: '@chromium'},
  async ({players}) => {
    await play(players, [0, 3, 1, 4, 2])
    const nextMatch = players.host.getByRole('button', {name: 'Start the next match'})
    await expect(nextMatch).toBeVisible({timeout: networkWaitMs})
    await expectReadable(players.host, ['X', 'O', 'Start the next match', 'edge of Start the next match'])
  }
)
