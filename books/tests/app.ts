import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import type {Page} from '@playwright/test'
import {Network} from './network.ts'
import {book, expect, onPage, test as base, titleOfMovie, watch, words} from './visitor.ts'

const lostRequest = /^(TypeError: )?Load failed$|\/(assets\/[\w-]+\.js|voice\/[\w.-]+\.mp3(#\d+)?)\.$/
const closedPage = /^Context is stopped$/
const skippedTransition = /^Transition was aborted because of invalid state/
const russianLetters = titleOfMovie.replaceAll(' ', '')

const beInApp = (): void => {
  const inBrowser = window.matchMedia
  window.matchMedia = query =>
    query.startsWith('(display-mode:')
      ? (Object.assign(new EventTarget(), {matches: query === '(display-mode: standalone)', media: query}) as MediaQueryList)
      : inBrowser(query)
}

export const test = base.extend<{httpCache: boolean; network: Network; startApp: (path?: string) => Promise<Page>}>({
  httpCache: [true, {option: true}],
  network: async ({httpCache}, use) => {
    const network = new Network({httpCache})
    await use(network)
    network.stop()
  },
  proxy: async ({network}, use) => use({server: await network.start()}),
  startApp: async ({context, problems, drawsBook}, use) => {
    await context.addInitScript(beInApp)
    await use(async (path = '/andrew/') => {
      const isExpected = (message: string): boolean => [lostRequest, closedPage, skippedTransition].some(known => known.test(message))
      const page = await watch(await context.newPage(), {problems, drawsBook, isExpected})
      await page.emulateMedia({reducedMotion: 'reduce'})
      await page.goto(path)
      return page
    })
  }
})

export const openBook = async (page: Page): Promise<void> => {
  await book(page).click()
  await onPage(page, 1)
}

export const save = (page: Page) => page.locator('#save')
export const isSaved = (page: Page) => expect(save(page)).toHaveAccessibleName(words.saved)

export const startAfterUpdate = async (startApp: () => Promise<Page>): Promise<Page> => {
  let page: Page | undefined
  await expect(async () => {
    await page?.close()
    await new Promise(resolve => setTimeout(resolve, 1000))
    page = await startApp()
    await expect(nextBuild(page)).toBeVisible({timeout: 3000})
  }, 'a start after the update shows the new build').toPass()
  return page!
}

export const installed = (page: Page) =>
  expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state), 'the app has stored the shelf')
    .toBe('activated')

export const nextBuild = (page: Page) => page.getByText('Fairy tales of the next build')

export const loadedWhole = async (page: Page): Promise<void> => {
  await expect
    .poll(
      () => page.evaluate(() => [...document.images].filter(({complete, naturalWidth}) => !complete || !naturalWidth).length),
      'pictures that have not loaded'
    )
    .toBe(0)
  expect(await page.evaluate(letters => document.fonts.load('40px Alice', letters).then(fonts => fonts.length), russianLetters)).toBe(1)
  expect(await page.evaluate(() => [...document.styleSheets].reduce((rules, sheet) => rules + sheet.cssRules.length, 0))).toBeGreaterThan(0)
}

export const filesOfTale = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const name = '/tale/test-book'
    if (!(await caches.has(name))) return []
    return (await (await caches.open(name)).keys())
      .map(({url}) => new URL(url).pathname.replace(/^(\/assets\/.+)-[\w-]{8}\./, '$1.'))
      .sort()
  })

export const playsAfterSeek = async (page: Page): Promise<void> => {
  const second = 200
  await expect.poll(() => page.evaluate(() => window.voice!.readyState), 'the voice has loaded').toBeGreaterThan(0)
  await page.evaluate(to => (window.voice!.currentTime = to), second)
  await expect
    .poll(() => page.evaluate(() => !window.voice!.paused && window.voice!.currentTime), 'the voice after a seek')
    .toBeGreaterThan(second + 0.5)
}

export const testOfSavedTale = test.extend({
  httpCache: false,
  context: async ({playwright, browserName, launchOptions, baseURL, proxy, viewport, extraHTTPHeaders, ignoreHTTPSErrors}, use) => {
    const profile = mkdtempSync(path.join(tmpdir(), 'app-'))
    const options = {...launchOptions, baseURL, proxy, viewport, extraHTTPHeaders, ignoreHTTPSErrors}
    const context = await playwright[browserName].launchPersistentContext(profile, options)
    await use(context)
    await context.close()
    rmSync(profile, {recursive: true, force: true})
  }
})
