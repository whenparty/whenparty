import {expect, type Page} from '@playwright/test'
import {contrastOf} from '../../../../tests/contrast.ts'
import {cellLooksOf, cellOf, codeOf, networkWaitMs, pageUrl, play, test, type CellLook} from './browser-players.ts'

test('2-2 2-25 submitting the empty form tells, also to screen readers, that it is not a room code', async ({newPlayer}) => {
  const page = await newPlayer()
  const added: string[] = []
  await page.exposeFunction('errorAdded', (text: string) => added.push(text))
  await page
    .locator('#join-error')
    .evaluate(error =>
      new MutationObserver(changes =>
        changes.forEach(change =>
          change.addedNodes.forEach(node => (window as unknown as {errorAdded(text: string): void}).errorAdded(node.textContent ?? ''))
        )
      ).observe(error, {childList: true})
    )
  const text = 'That is not a room code. Codes have 5 characters, like K7MXQ.'
  await page.getByRole('button', {name: 'Enter'}).click()
  await expect(page.getByRole('alert')).toHaveText(text)
  await page.getByRole('button', {name: 'Enter'}).click()
  await expect.poll(() => added).toEqual([text, text])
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
  const cells = Array.from({length: 9}, (_, index) => `edge of Row ${Math.floor(index / 3) + 1}, column ${(index % 3) + 1}, empty`)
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

const recordAnnouncements = (page: Page) =>
  page.evaluate(() => {
    const said: string[] = []
    Object.assign(window, {said})
    new MutationObserver(changes => {
      for (const change of changes) {
        change.addedNodes.forEach(node => said.push(node.textContent ?? ''))
      }
    }).observe(document.querySelector('#announcements') as Node, {childList: true})
  })

const announcedOn = (page: Page) => page.evaluate(() => (window as unknown as {said: string[]}).said)

const expectAnnounced = async (page: Page, texts: readonly string[]) => {
  await expect.poll(() => announcedOn(page)).toEqual(texts)
  const region = page.locator('#announcements')
  await expect(region.locator('> *')).toHaveCount(1)
  const box = await region.boundingBox()
  expect(box === null || (box.width <= 1 && box.height <= 1), 'the announcements take no room on screen').toBe(true)
}

const setVisibility = (page: Page, state: 'hidden' | 'visible') =>
  page.evaluate(visibility => {
    Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => visibility})
    Object.defineProperty(document, 'hidden', {configurable: true, get: () => visibility === 'hidden'})
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)

test('2-17 2-18 2-19 2-20 2-21 with the keyboard, the start button leads to the copy button, Tab stops at every cell in order, named, unavailable and showing the focus, and Leave leads to the start button', async ({
  newPlayer
}) => {
  const page = await newPlayer()
  await page.getByRole('button', {name: 'Start a game'}).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', {name: 'Copy invite link'})).toBeFocused({timeout: networkWaitMs})
  const names = Array.from({length: 9}, (_, index) => `Row ${Math.floor(index / 3) + 1}, column ${(index % 3) + 1}, empty`)
  for (const name of names) {
    await page.keyboard.press('Tab')
    const cell = page.getByRole('button', {name, exact: true})
    await expect(cell).toBeFocused()
    await expect(cell).toHaveAttribute('aria-disabled', 'true')
    await expect(cell).not.toHaveAttribute('disabled')
    expect(await cell.evaluate(focused => getComputedStyle(focused).outlineStyle)).not.toBe('none')
    if (name === names[0]) {
      await page.keyboard.press('Enter')
      await page.keyboard.press('Space')
      await expect(cell).toBeFocused()
      await expect(cell).toHaveAccessibleName(name)
    }
  }
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', {name: 'Leave'})).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', {name: 'Start a game'})).toBeFocused()
})

test('2-19 2-21 after a code is entered with the keyboard, the focus is on the status, which Tab and Shift+Tab pass over, and an address without a code leads to the start button', async ({
  newPlayer
}) => {
  const page = await newPlayer()
  await page.getByLabel('Or enter one with its code').fill('K7MXQ')
  await page.keyboard.press('Enter')
  await expect(page.locator('#status')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(cellOf(page, 0)).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', {name: 'Copy invite link'})).toBeFocused()
  await page.evaluate(() => (location.hash = 'not-a-code'))
  await expect(page.getByRole('button', {name: 'Start a game'})).toBeFocused()
})

test('2-23 2-24 the end of each copy is told to screen readers, without moving the focus, from a region that takes no room on screen and holds only the last', async ({
  newPlayer
}) => {
  const page = await newPlayer()
  await page.addInitScript(() => {
    const refusing = {value: false}
    Object.assign(window, {refusing})
    Object.defineProperty(navigator, 'clipboard', {
      value: {writeText: () => (refusing.value ? Promise.reject(new DOMException('refused', 'NotAllowedError')) : Promise.resolve())}
    })
  })
  await page.reload()
  await page.getByRole('button', {name: 'Start a game'}).click()
  await codeOf(page)
  const copy = page.locator('#copy-link')
  await recordAnnouncements(page)
  await copy.focus()
  await page.keyboard.press('Enter')
  await expectAnnounced(page, ['Invite link copied.'])
  await page.keyboard.press('Enter')
  await expectAnnounced(page, ['Invite link copied.', 'Invite link copied.'])
  await page.evaluate(() => ((window as unknown as {refusing: {value: boolean}}).refusing.value = true))
  await page.keyboard.press('Enter')
  await expectAnnounced(page, ['Invite link copied.', 'Invite link copied.', 'Could not copy the invite link.'])
  await expect(copy).toBeFocused()
})

test(
  '2-17 2-18 after a move made with the keyboard, the focus stays on the cell, which names the mark on both pages, X and O',
  {tag: '@chromium'},
  async ({players}) => {
    const center = cellOf(players.host, 4)
    await expect(center).toHaveAttribute('aria-disabled', 'false', {timeout: networkWaitMs})
    await center.focus()
    await players.host.keyboard.press('Enter')
    await expect(players.guest.getByRole('button', {name: 'Row 2, column 2, X', exact: true})).toBeVisible({timeout: networkWaitMs})
    await expect(players.host.getByRole('button', {name: 'Row 2, column 2, X', exact: true})).toBeFocused()
    await expect(center).toHaveAttribute('aria-disabled', 'true')
    await players.host.keyboard.press('Tab')
    await expect(cellOf(players.host, 5)).toBeFocused()
    await play(players, [0], 1)
    await expect(players.host.getByRole('button', {name: 'Row 1, column 1, O', exact: true})).toBeVisible()
    await expect(cellOf(players.host, 5)).toHaveAttribute('aria-disabled', 'false')
  }
)

test(
  '2-20 2-21 a winning cell with the keyboard focus shows the focus ring, and after the next match starts the focus goes from its button to the first cell',
  {tag: '@chromium'},
  async ({players}) => {
    await play(players, [0, 3, 1, 4, 2])
    await cellOf(players.guest, 1).focus()
    await players.guest.keyboard.press('Shift+Tab')
    const winning = cellOf(players.guest, 0)
    await expect(winning).toBeFocused()
    const ring = await winning.evaluate(cell => getComputedStyle(cell))
    expect(ring.outlineStyle).not.toBe('none')
    expect(parseFloat(ring.outlineWidth)).toBeGreaterThan(0)
    const nextMatch = players.host.getByRole('button', {name: 'Start the next match'})
    await expect(nextMatch).toBeVisible({timeout: networkWaitMs})
    await nextMatch.focus()
    await players.host.keyboard.press('Enter')
    await expect(cellOf(players.host, 0)).toBeFocused({timeout: networkWaitMs})
  }
)

test(
  '2-10 2-21 2-22 each join request is told to screen readers once, also one that came while the page was hidden, its buttons keep the focus while others come, and answering moves the focus to the same button of the next request, then from Let in to the first cell',
  {tag: '@chromium'},
  async ({players, newPlayer}) => {
    const {host} = players
    await expect(cellOf(host, 4)).toHaveAttribute('aria-disabled', 'false', {timeout: networkWaitMs})
    await recordAnnouncements(host)
    await newPlayer(`${pageUrl}#${players.code}`)
    const refuse = host.getByRole('button', {name: 'Refuse'})
    await expect(refuse).toHaveCount(1, {timeout: networkWaitMs})
    await expectAnnounced(host, ['A player wants to join.'])
    await refuse.focus()
    await setVisibility(host, 'hidden')
    await newPlayer(`${pageUrl}#${players.code}`)
    await expect(refuse).toHaveCount(2, {timeout: networkWaitMs})
    await expect(refuse.first()).toBeFocused()
    expect(await announcedOn(host)).toEqual(['A player wants to join.'])
    await setVisibility(host, 'visible')
    await expectAnnounced(host, ['A player wants to join.', 'A player wants to join.'])
    await host.keyboard.press('Enter')
    await expect(refuse).toHaveCount(1)
    await expect(refuse).toBeFocused()
    await host.keyboard.press('Shift+Tab')
    await expect(host.getByRole('button', {name: 'Let in'})).toBeFocused()
    await host.keyboard.press('Enter')
    await expect(refuse).toHaveCount(0)
    await expect(cellOf(host, 0)).toBeFocused()
    expect(await announcedOn(host)).toEqual(['A player wants to join.', 'A player wants to join.'])
  }
)

test('2-21 when no element of the page has the focus, the page moves it nowhere', async ({newPlayer}) => {
  const page = await newPlayer()
  await page.locator('#create').evaluate(button => (button as HTMLButtonElement).click())
  await codeOf(page)
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
  await page.locator('#leave').evaluate(button => (button as HTMLButtonElement).click())
  await expect(page.getByRole('button', {name: 'Start a game'})).toBeVisible()
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
})
