import {expect} from '@playwright/test'
import {cellOf, contrastOf, colorSchemes, expectEdgesVisible, expectTextsReadable, networkWaitMs, test} from './browser-players.ts'

test('2-2 2-5 2-15 2-16 2-19 2-21 2-25 page-lobby: a person who clicks without focus, sends an empty form twice, enters a code with the keyboard, tabs past the status and follows an address without a code', async ({
  newPlayer
}) => {
  const page = await newPlayer()
  const start = page.getByRole('button', {name: 'Start a game'})
  await page.locator('#create').evaluate(button => (button as HTMLButtonElement).click())
  await expect(page.locator('#room-code')).toHaveText(/^\w{5}$/, {timeout: networkWaitMs})
  await page.locator('#leave').evaluate(button => (button as HTMLButtonElement).click())
  await expect(start).toBeVisible()
  expect.soft(await page.evaluate(() => document.activeElement === document.body), 'the focus stays nowhere').toBe(true)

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
  const notACode = 'That is not a room code. Codes have 5 characters, like K7MXQ.'
  await page.getByRole('button', {name: 'Enter'}).click()
  await page.getByRole('button', {name: 'Enter'}).click()
  await expect.poll(() => added).toEqual([notACode, notACode])
  await expect(page.getByRole('alert')).toHaveText(notACode)

  await expectTextsReadable(page, ['h1', '#create', 'label', 'button[type="submit"]', '#join-error'])
  const field = page.getByLabel('Or enter one with its code')
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({colorScheme})
    const [hint, background] = await field.evaluate(input => [
      // look rule: 2-15
      getComputedStyle(input, '::placeholder').color,
      // look rule: 2-15
      getComputedStyle(input).backgroundColor
    ])
    expect.soft(contrastOf(hint ?? '', background ?? ''), `${colorScheme} example in the empty code field`).toBeGreaterThanOrEqual(4.5)
  }
  await expectEdgesVisible(page, page.locator('#lobby button, #code'))

  await field.fill('k7mxq')
  await page.keyboard.press('Enter')
  await expect(page.locator('#status')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(cellOf(page, 0)).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', {name: 'Copy invite link'})).toBeFocused()

  await page.evaluate(() => (location.hash = 'not-a-code'))
  await expect(start).toBeFocused()
})
