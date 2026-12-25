import type {Page} from '@playwright/test'
import {Network} from './network.ts'
import {book, expect, onPage, test as base, watch} from './visitor.ts'

const lostRequest = /^(TypeError: )?Load failed$|\/(assets\/[\w-]+\.js|voice\/[\w.-]+\.mp3(#\d+)?)\.$/
const closedPage = /^Context is stopped$/
const skippedTransition = /^Transition was aborted because of invalid state/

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
export const isSaved = (page: Page) => expect(save(page)).toHaveAccessibleName('Сохранено')

export const startAfterUpdate = async (startApp: () => Promise<Page>): Promise<Page> => {
  let page: Page | undefined
  await expect(async () => {
    await page?.close()
    await new Promise(resolve => setTimeout(resolve, 1000))
    page = await startApp()
    await expect(page.getByText('Fairy tales of the next build')).toBeVisible({timeout: 3000})
  }, 'a start after the update shows the new build').toPass()
  return page!
}

export const installed = (page: Page) =>
  expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state), 'the app has stored the shelf')
    .toBe('activated')
