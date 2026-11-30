import {expect} from '@playwright/test'
import {codeOf, networkWaitMs, play, test} from './browser-players.ts'

test('3-4 the status is a status message, and a render that keeps its text does not write it again', async ({newPlayer}) => {
  const host = await newPlayer()
  await host.getByRole('button', {name: 'Start a game'}).click()
  await codeOf(host)
  const status = host.getByRole('status')
  await expect(status).toHaveText('Waiting for a second player. Send them the code.', {timeout: networkWaitMs})
  await status.evaluate(element => {
    document.documentElement.dataset['statusWrites'] = '0'
    new MutationObserver(records => {
      document.documentElement.dataset['statusWrites'] = String(Number(document.documentElement.dataset['statusWrites']) + records.length)
    }).observe(element, {childList: true, characterData: true, subtree: true})
  })
  await host.getByRole('button', {name: 'Copy invite link'}).click()
  await expect(host.locator('#copy-link')).not.toHaveText('Copy invite link')
  expect(await host.evaluate(() => document.documentElement.dataset['statusWrites'])).toBe('0')
})

test("3-2 3-4 the opponent's move changes the status without moving the focus", {tag: '@chromium'}, async ({players}) => {
  const leave = players.guest.getByRole('button', {name: 'Leave'})
  await leave.focus()
  await play(players, [2])
  await expect(players.guest.getByRole('status')).toHaveText('X in row 1, column 3. Your turn. You are O.', {timeout: networkWaitMs})
  await expect(leave).toBeFocused()
})
