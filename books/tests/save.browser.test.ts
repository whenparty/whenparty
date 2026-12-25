import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import type {Page} from '@playwright/test'
import {installed, isSaved, openBook, save, startAfterUpdate, test as appTest} from './app.ts'
import {book, expect, expectAccessible, onPage, overlap, sounds, tabTo} from './visitor.ts'

const notWorked = 'Сохранить не получилось. Проверьте интернет и нажмите ещё раз.'
const noRoom = 'На устройстве не хватает места. Освободите его и нажмите ещё раз.'

const test = appTest.extend({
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

const leaveWorkerToThePress = (): void => addEventListener('load', event => event.stopImmediatePropagation())

const note = (page: Page) => page.getByRole('dialog', {name: 'Сказка на этом устройстве'})
const filesOfTale = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const name = '/tale/mouse-and-bird'
    if (!(await caches.has(name))) return []
    return (await (await caches.open(name)).keys())
      .map(({url}) => new URL(url).pathname.replace(/^(\/assets\/.+)-[\w-]{8}\./, '$1.'))
      .sort()
  })

const voicePath = (page: Page): Promise<string> => page.evaluate(() => new URL(window.voice!.src).pathname)
const playsAfterSeek = async (page: Page): Promise<void> => {
  await expect.poll(() => page.evaluate(() => window.voice!.readyState), 'the voice has loaded').toBeGreaterThan(0)
  await page.evaluate(() => (window.voice!.currentTime = 500))
  await expect
    .poll(() => page.evaluate(() => !window.voice!.paused && window.voice!.currentTime), 'the voice after a seek')
    .toBeGreaterThan(500.5)
}
const goToTheEnd = async (page: Page): Promise<void> => {
  await page.evaluate(() => (window.voice!.currentTime = window.voice!.duration - 2))
  await expect(page.getByRole('heading', {name: 'Конец'})).toBeVisible()
}

test('a saved tale does not play without a network: pressed before the worker is there and shut while it saves, it opens without a network and plays to its end by keyboard', async ({
  startApp,
  network,
  context
}) => {
  await context.addInitScript(leaveWorkerToThePress)
  const first = await startApp()
  await first.emulateMedia({reducedMotion: 'no-preference'})
  await tabTo(first, '#mouse-and-bird')
  await first.keyboard.press('Enter')
  await expect(first.locator('#stage')).toBeVisible()
  await tabTo(first, '#save')
  await expect(save(first)).toHaveAccessibleName('Сохранить')
  expect(await first.evaluate(() => navigator.serviceWorker.getRegistration().then(found => !found))).toBe(true)
  await first.keyboard.press('Enter')
  await expect(save(first)).not.toHaveAccessibleName('Сохранить')
  await first.keyboard.press('Escape')
  await expect(book(first)).toBeFocused()
  await first.keyboard.press('Enter')
  await isSaved(first)
  await first.close()

  network.lead('nothing')
  const page = await startApp()
  await tabTo(page, '#mouse-and-bird')
  await page.keyboard.press('Enter')
  await onPage(page, 1)
  await isSaved(page)
  await sounds(page)
  for (let number = 2; number <= 11; number++) {
    await page.keyboard.press('ArrowRight')
    await onPage(page, number)
  }
  await sounds(page)
  await goToTheEnd(page)

  await tabTo(page, '#save', 'Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(note(page).getByRole('button', {name: 'Закрыть'})).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(save(page)).toBeFocused()
  await expect(page.getByRole('heading', {name: 'Конец'}), 'Escape shuts the dialog and not the book').toBeVisible()
  await page.keyboard.press('Enter')
  await tabTo(page, '[value=remove]')
  await page.keyboard.press('Enter')
  await expect(save(page)).toHaveAccessibleName('Сохранить')
  await expect(save(page)).toBeFocused()
  expect(await filesOfTale(page)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(book(page)).toBeFocused()
  expect(await page.evaluate(() => window.focusLosses)).toEqual([])
})

test('a saved tale does not play without a network: saved while it is told, its voice goes on at another page, after the dialog and at «Ещё раз», also when the browser has dropped what it had loaded', async ({
  startApp,
  network
}) => {
  const page = await startApp()
  const fromStore: string[] = []
  page.on('response', response => response.fromServiceWorker() && fromStore.push(new URL(response.url()).pathname))
  await openBook(page)
  await sounds(page)
  await save(page).click()
  await isSaved(page)
  network.lead('nothing')
  await playsAfterSeek(page)
  await page.keyboard.press('ArrowLeft')
  await sounds(page)

  await save(page).click()
  await expect.poll(() => page.evaluate(() => window.voice!.paused), 'the tale stands under the dialog').toBe(true)
  await note(page).getByRole('button', {name: 'Закрыть'}).click()
  await sounds(page)

  await goToTheEnd(page)
  await page.evaluate(() => window.voice!.load())
  await page.getByRole('button', {name: 'Ещё раз'}).click()
  await onPage(page, 1)
  await sounds(page)
  await playsAfterSeek(page)
  expect(fromStore, 'the worker gives the voice').toContain(await voicePath(page))
  await expect(page.getByText('Голос не загрузился')).toHaveCount(0)
})

test('a press on «Сохранить» is lost: on the page of the tale, saving goes on when the reader leaves for the shelf, and later that page plays and seeks without a network', async ({
  startApp,
  network,
  context
}) => {
  await context.addInitScript(leaveWorkerToThePress)
  const first = await startApp('/andrew/mouse-and-bird/')
  await first.emulateMedia({reducedMotion: 'no-preference'})
  let hasLeft = false
  first.on('framenavigated', () => (hasLeft ||= new URL(first.url()).pathname === '/andrew/'))
  await first.route('**/voice/*', route => (hasLeft ? route.continue() : undefined))
  await book(first).click()
  await save(first).click()
  await expect(save(first)).toHaveAccessibleName('Отменить сохранение')
  await first.keyboard.press('Escape')
  await expect.poll(() => hasLeft, 'the reader is at the shelf').toBe(true)
  await openBook(first)
  await isSaved(first)
  await first.close()

  network.lead('nothing')
  const page = await startApp('/andrew/mouse-and-bird/')
  await page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.play())
  await playsAfterSeek(page)
  await expect(page.locator('audio')).toBeVisible()
  await expect(page.locator('.listen').getByRole('status')).toHaveText('')
  await openBook(page)
  await isSaved(page)
})

test('an update breaks a saved tale: after a deploy with new scenes and a new recording it plays without a network, and the earlier files go', async ({
  startApp,
  network
}) => {
  const first = await startApp()
  await openBook(first)
  await save(first).click()
  await isSaved(first)
  const [recording] = (await filesOfTale(first)).filter(file => file.startsWith('/voice/'))
  await first.close()

  network.lead('next build')
  const next = await startApp()
  await expect(next.getByText('Fairy tales of the next build')).toBeVisible()
  await expect
    .poll(() => next.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting), 'the next build is stored')
    .toBe(true)
  expect(await filesOfTale(next), 'the open app keeps the files of its build').toContain(recording)
  await next.close()

  network.lead('nothing')
  const page = await startAfterUpdate(startApp)
  await openBook(page)
  await isSaved(page)
  await sounds(page)
  expect(await voicePath(page)).toBe('/voice/mouse-and-bird.00000000.mp3')
  await playsAfterSeek(page)
  await expect
    .poll(() => filesOfTale(page), 'the files of the tale')
    .toEqual(['/assets/pictures.bin', '/assets/tale.js', '/voice/mouse-and-bird.00000000.mp3'])
})

test('«Сохранено» lies: an app that still runs the worker of the earlier build saves the tale of the new one with its shelf', async ({
  startApp,
  network
}) => {
  const first = await startApp()
  await installed(first)
  await first.close()
  network.lead('next build')
  const next = await startApp()
  await expect(next.getByText('Fairy tales of the next build')).toBeVisible()
  await openBook(next)
  await save(next).click()
  await isSaved(next)
  await next.close()
  network.lead('nothing')
  const page = await startAfterUpdate(startApp)
  await openBook(page)
  await isSaved(page)
})

test('after a rollback, a press on «Сохранить» is lost: the app that had stored the next build saves the tale of the earlier one', async ({
  startApp,
  network
}) => {
  const page = await startApp()
  await installed(page)
  const earlier = await page.evaluate(() => caches.keys())
  const updateWaits = () => page.evaluate(async () => (await caches.keys()).length === 2 && !!(await navigator.serviceWorker.ready).waiting)
  const update = () => page.evaluate(async () => void (await (await navigator.serviceWorker.ready).update()))
  network.lead('next build')
  await update()
  await expect.poll(updateWaits, 'the next build waits').toBe(true)
  const worker = await page.evaluateHandle(async () => (await navigator.serviceWorker.ready).waiting)
  network.lead('site')
  await update()
  await expect.poll(() => worker.evaluate(next => next!.state), 'the earlier build is installed again').toBe('redundant')
  await expect.poll(updateWaits).toBe(true)
  await page.close()
  const start = await startApp()
  await expect.poll(() => start.evaluate(() => caches.keys()), 'only the earlier build stays').toEqual(earlier)
  await openBook(start)
  await save(start).click()
  await isSaved(start)
})

const isClearOfTheRest = async (page: Page): Promise<void> => {
  await expect(page.locator('#save-news')).toBeInViewport({ratio: 1})
  const news = (await page.locator('#save-news').boundingBox())!
  for (const id of ['back', 'save', 'sound', 'words', 'sentence', 'previous', 'next', 'pause']) {
    const box = await page.locator(`#${id}`).boundingBox()
    if (box) expect.soft(overlap(news, box), `the sentence of the failure lies on #${id}`).toBe(false)
  }
}

test('«Сохранено» lies: a download that breaks off, falls silent or is cancelled leaves nothing, says so on the screen clear of the buttons and the text, and can start again', async ({
  startApp,
  network,
  context
}) => {
  await context.clock.install()
  const page = await startApp()
  const loadsPart = async (): Promise<void> => {
    network.fallSilentAfter(4_000_000)
    await save(page).press('Enter')
    await expect(save(page)).toHaveAccessibleName('Отменить сохранение')
    let earlier = 0
    const standsStill = async (): Promise<boolean> => {
      const before = earlier
      earlier = await save(page).evaluate(button => Number(button.style.getPropertyValue('--done')))
      return earlier > 10 && earlier === before
    }
    await expect.poll(standsStill, {message: 'the ring fills and then stands still', intervals: [500]}).toBe(true)
  }
  const saysOnScreen = async (sentence: string): Promise<void> => {
    await expect(page.locator('#save-news').filter({hasText: sentence})).toBeInViewport({ratio: 1})
    await expect(save(page)).toHaveAccessibleName('Сохранить')
    await expect(save(page)).toBeFocused()
    expect(await filesOfTale(page)).toEqual([])
  }
  await page.setViewportSize({width: 320, height: 640})
  await openBook(page)
  await page.getByRole('button', {name: 'Текст'}).click()
  await loadsPart()
  network.lead('nothing')
  await saysOnScreen(notWorked)
  await expectAccessible(page, {'button-name': ['#save'], 'target-size': ['#save']})
  for (const [width, height, beside] of [
    [320, 640, 0],
    [568, 320, 1],
    [844, 340, 1]
  ] as const) {
    await page.setViewportSize({width, height})
    await expect(page.locator('.beside')).toHaveCount(beside)
    await expect(page.locator('#sentence')).toBeVisible()
    await isClearOfTheRest(page)
  }

  network.lead('site')
  await loadsPart()
  await expect(page.getByText(notWorked)).toHaveCount(0)
  await page.clock.fastForward(20_000)
  await saysOnScreen(notWorked)

  network.lead('site')
  await loadsPart()
  await page.keyboard.press('Enter')
  await expect(save(page)).toHaveAccessibleName('Сохранить')
  await expect(page.locator('#save-news')).toHaveText('Сохранение отменено')

  network.lead('site')
  await page.keyboard.press('Enter')
  await isSaved(page)
  await expectAccessible(page, {'button-name': ['#save'], 'target-size': ['#save']})
  await save(page).click()
  await expect(note(page)).toBeInViewport({ratio: 1})
  await expectAccessible(page, {'button-name': ['button[value="remove"]']})
})

test('«Сохранено» lies: a tale that does not fit says that there is no room', async ({startApp, context, browserName}) => {
  test.skip(browserName !== 'chromium', 'only Chrome lets a test shrink the room of a site')
  const page = await startApp()
  const browser = await context.newCDPSession(page)
  await browser.send('Storage.overrideQuotaForOrigin', {origin: new URL(page.url()).origin, quotaSize: 4_000_000})
  await openBook(page)
  await save(page).click()
  await expect(page.getByText(noRoom)).toBeInViewport({ratio: 1})
  expect(await filesOfTale(page)).toEqual([])
})
