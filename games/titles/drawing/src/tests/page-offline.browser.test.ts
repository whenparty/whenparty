import {once} from 'node:events'
import {createServer} from 'node:http'
import type {AddressInfo} from 'node:net'
import {expect, type Page} from '@playwright/test'
import {test} from '../../../../tests/csp.ts'
import {activities, button, english, nameOfRussian, pageUrl, russian, type Phrases} from './browser-page.ts'

const filesStored = (page: Page): Promise<void> =>
  expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state), 'the worker with the files')
    .toBe('activated')

const fontFilesWithLettersOf = (page: Page, word: string): Promise<number> =>
  page.evaluate(async letters => (await document.fonts.load('700 20px "Balsamiq Sans"', letters)).length, word)

const expectWorks = async (page: Page, phrases: Phrases): Promise<void> => {
  await expect(page).toHaveTitle(phrases.title)
  for (const activity of activities) {
    await button(page, phrases[activity]).click()
    await expect(page.locator('#hint'), `the hint of ${activity}`).toHaveText(/\S/)
    await button(page, phrases.allDrawings).click()
  }
  expect(await fontFilesWithLettersOf(page, phrases.road)).toBe(1)
}

test('1-13 page-offline: a person opens the page, loses the network and opens it again, in both languages', async ({page, context}) => {
  await page.goto(pageUrl)
  await filesStored(page)
  await page.reload()
  await expectWorks(page, english)

  await context.setOffline(true)
  await page.reload()
  await expectWorks(page, english)

  await page.getByRole('button', {name: nameOfRussian}).click()
  await expectWorks(page, russian)

  await page.reload()
  await expectWorks(page, russian)
})

const serveReleases = async (): Promise<{url: string; release: () => void; close: () => void}> => {
  let isReleased = false
  const server = createServer(async (request, response) => {
    const answer = await fetch(new URL(request.url ?? '', pageUrl))
    const body = Buffer.from(await answer.arrayBuffer())
    const isNewWorker = isReleased && request.url === '/drawing/worker.js'
    response.writeHead(answer.status, {'content-type': answer.headers.get('content-type') ?? ''})
    response.end(isNewWorker ? `${body}\nconst release = 2` : body)
  })
  await once(server.listen(0), 'listening')
  const {port} = server.address() as AddressInfo
  return {url: `http://localhost:${port}/drawing/`, release: () => (isReleased = true), close: () => server.close()}
}

test('1-13 page-offline: the browser stores a newer version at the first opening after its release', async ({page}) => {
  test.skip(!!process.env.GAMES_E2E, 'the test releases a version of its own')
  const site = await serveReleases()
  await page.goto(site.url)
  await filesStored(page)
  await page.reload()
  site.release()
  await page.reload()
  await page.evaluate(() => {
    navigator.serviceWorker.addEventListener('controllerchange', () => (document.body.dataset.version = 'newer'))
  })
  await expect(page.locator('body')).toHaveAttribute('data-version', 'newer')
  await expectWorks(page, english)
  site.close()
})
