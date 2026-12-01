import {expect, type Page} from '@playwright/test'
import {announcedOn, cellOf, expectAnnounced, networkWaitMs, pageUrl, recordAnnouncements, test} from './browser-players.ts'

const FakeHiddenTab = (page: Page, state: 'hidden' | 'visible'): Promise<void> =>
  page.evaluate(visibility => {
    Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => visibility})
    Object.defineProperty(document, 'hidden', {configurable: true, get: () => visibility === 'hidden'})
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)

test(
  '2-10 2-21 2-22 2-24 page-requests: a host hears a join request, keeps the focus on its Refuse while another comes when the page is hidden, hears it on return, and refuses both',
  {tag: '@chromium'},
  async ({players, newPlayer}) => {
    const {host} = players
    await expect(cellOf(host, 4)).toHaveAttribute('aria-disabled', 'false', {timeout: networkWaitMs})
    await recordAnnouncements(host)
    const first = await newPlayer(`${pageUrl}#${players.code}`)
    const refuse = host.getByRole('button', {name: 'Refuse'})
    await expect(refuse).toHaveCount(1, {timeout: networkWaitMs})
    await expectAnnounced(host, ['A player wants to join.'])
    await refuse.focus()
    await FakeHiddenTab(host, 'hidden')
    await newPlayer(`${pageUrl}#${players.code}`)
    await expect(refuse).toHaveCount(2, {timeout: networkWaitMs})
    await expect(refuse.first()).toBeFocused()
    expect.soft(await announcedOn(host)).toEqual(['A player wants to join.'])
    await FakeHiddenTab(host, 'visible')
    await expectAnnounced(host, ['A player wants to join.', 'A player wants to join.'])
    await host.keyboard.press('Enter')
    await expect(refuse).toHaveCount(1)
    await expect(refuse).toBeFocused()
    await host.keyboard.press('Enter')
    await expect(refuse).toHaveCount(0)
    await expect(first.getByRole('status')).toHaveText(
      `The host of ${players.code} did not let you in or did not answer within a minute.`,
      {timeout: networkWaitMs}
    )
  }
)
