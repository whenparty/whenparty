import {expect} from '@playwright/test'
import {
  expectAnnounced,
  expectEdgesVisible,
  expectFocusRing,
  expectTextsReadable,
  networkWaitMs,
  pageUrl,
  recordAnnouncements,
  test
} from './browser-players.ts'

const FakeRefusingClipboard = (): void => {
  const refusing = {value: false}
  Object.assign(window, {refusing})
  Object.defineProperty(navigator, 'clipboard', {
    value: {writeText: () => (refusing.value ? Promise.reject(new DOMException('refused', 'NotAllowedError')) : Promise.resolve())}
  })
}

test('2-3 2-6 2-14 2-15 2-16 2-18 2-19 2-20 2-21 2-23 2-24 page-host: a person starts a game with the keyboard, copies the invite link twice, tabs through every cell and leaves', async ({
  newPlayer
}) => {
  const page = await newPlayer()
  await page.addInitScript(FakeRefusingClipboard)
  await page.reload()
  const entries = await page.evaluate(() => history.length)
  await page.getByRole('button', {name: 'Start a game'}).focus()
  await page.keyboard.press('Enter')
  const copy = page.getByRole('button', {name: 'Copy invite link'})
  await expect(copy).toBeFocused({timeout: networkWaitMs})
  const code = (await page.locator('#room-code').textContent()) ?? ''
  await expect.soft(page).toHaveURL(`${pageUrl}#${code}`)
  expect.soft(await page.evaluate(() => history.length)).toBe(entries)

  await expect(page.getByRole('status')).toHaveText('Waiting for a second player. Send them the code.', {timeout: networkWaitMs})
  await expectTextsReadable(page, ['#room-code', '#copy-link', '#host-badge', '#status', '#leave'])
  await expectEdgesVisible(page, page.locator('#game button'))

  await recordAnnouncements(page)
  await page.keyboard.press('Enter')
  await expectAnnounced(page, ['Invite link copied.'])
  await page.evaluate(() => ((window as unknown as {refusing: {value: boolean}}).refusing.value = true))
  await page.keyboard.press('Enter')
  await expectAnnounced(page, ['Invite link copied.', 'Could not copy the invite link.'])
  await expect(page.locator('#copy-link')).toBeFocused()

  for (let index = 0; index < 9; index += 1) {
    await page.keyboard.press('Tab')
    const cell = page.locator('#board button').nth(index)
    await expectFocusRing(cell)
    await expect.soft(cell).toHaveAttribute('aria-disabled', 'true')
  }
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', {name: 'Leave'})).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', {name: 'Start a game'})).toBeFocused()
  await expect(page).toHaveURL(pageUrl)
})
