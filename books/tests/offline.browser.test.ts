import type {Page} from '@playwright/test'
import {installed, loadedWhole, openBook, test} from './app.ts'
import {book, expect, expectAccessible, movie, sounds, tabTo, tale, words} from './visitor.ts'

const heading = (page: Page) => page.getByRole('heading', {name: 'Andrew’s Books', level: 1})
const text = (page: Page) => page.locator('#text p').first()
const focusOnText = (page: Page) => expect.poll(() => page.evaluate(() => document.activeElement?.tagName), 'the focus').toBe('SUMMARY')

test('a reader opens the app without a network, reads a tale, and hears it when the network is back', async ({startApp, network}) => {
  await test.step('one start with a network stores the shelf and no part of a tale that nobody asked for', async () => {
    const page = await startApp()
    await installed(page)
    const stored = await page.evaluate(async () => {
      const [name] = await caches.keys()
      return (await (await caches.open(name!)).keys()).map(({url}) => new URL(url).pathname)
    })
    expect(stored).toEqual(expect.arrayContaining(['/', '/andrew/', tale.address]))
    expect(stored.filter(path => /voice|pictures-|tale-|share/.test(path))).toEqual([])
    await page.close()
  })

  network.lead('nothing')
  const page = await startApp()

  await test.step('without a network the shelf and the front page open whole', async () => {
    await expect(heading(page)).toBeVisible()
    await loadedWhole(page)
    await page.getByRole('link', {name: 'when party books.'}).click()
    await expect(page.getByRole('heading', {name: 'What is the use of a book'})).toBeVisible()
    await loadedWhole(page)
    await page.getByRole('link', {name: 'Andrew’s Books'}).click()
    await page.waitForURL('/andrew/')
  })

  await test.step('a pressed book leads to its text and says why it has no voice', async () => {
    await tabTo(page, tale.link)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(`${tale.address}#text`)
    await expect(page.getByRole('status')).toHaveText(words.noInternet)
    await expect(page.getByText(words.noInternet)).toBeInViewport({ratio: 0.9})
    await expect(text(page), 'the text itself').toBeInViewport({ratio: 0.9})
    await expect(page.locator('audio')).toBeHidden()
    await focusOnText(page)
    await loadedWhole(page)
    await expectAccessible(page, {'color-contrast': ['#no-internet', 'summary'], 'summary-name': ['summary']})
    await book(page).press('Enter')
    await focusOnText(page)
    expect(await page.evaluate(() => window.focusLosses)).toEqual([])
  })

  await test.step('a cartoon stands on the shelf too, and a press on it leads to its text in the same way', async () => {
    await page.getByRole('link', {name: words.toShelf}).click()
    await movie(page).press('Enter')
    await expect(page).toHaveURL('/andrew/new-sun/#text')
    await expect(page.getByRole('status')).toHaveText(words.noInternet)
    await expect(text(page)).toBeInViewport({ratio: 0.9})
    await focusOnText(page)
  })

  await test.step('when the network is back, the player comes back and the book opens with its voice', async () => {
    network.lead('site')
    await page.evaluate(() => dispatchEvent(new Event('online')))
    await expect(page.locator('audio')).toBeVisible()
    await expect(page.getByRole('status')).toHaveText('')
    await page.getByRole('link', {name: words.toShelf}).click()
    await expect(movie(page)).toBeFocused()
    await openBook(page)
    await sounds(page)
    await page.close()
  })

  await test.step('in a network that does not answer, the shelf and the text of a tale open from the app', async () => {
    network.lead('silence')
    const startedAt = Date.now()
    const start = await startApp()
    await expect(heading(start)).toBeVisible()
    expect(Date.now() - startedAt, 'the store waits 3 s for the network').toBeLessThan(10_000)
    await start.addInitScript(() => addEventListener('DOMContentLoaded', () => (new Image().src = '/late.png')))
    await start.goto(`${tale.address}#text`, {waitUntil: 'commit'})
    await expect(start.getByText(words.noInternet)).toBeVisible()
    await expect(start.locator('audio')).toBeHidden()
    expect(await start.evaluate(() => document.readyState), 'a file still loads').toBe('interactive')
    network.lead('nothing')
    await expect(start.getByText(words.noInternet), 'the page that has loaded shows the sentence and not only the text').toBeInViewport({
      ratio: 0.9
    })
  })
})
