import type {Page} from '@playwright/test'
import {filesOfTale, isSaved, openBook, playsAfterSeek, save, testOfSavedTale as test} from './app.ts'
import {book, button, expect, expectAccessible, goNearEnd, onPage, overlap, sounds, tabTo, tale, theEnd, words} from './visitor.ts'

const partOfTale = 1_500_000

const leaveWorkerToThePress = (): void => addEventListener('load', event => event.stopImmediatePropagation())

const note = (page: Page) => page.getByRole('dialog', {name: words.taleOnDevice})
const news = (page: Page) => page.locator('#save-news')

const sizesInList = (page: Page): Promise<{url: string; bytes: number}[]> =>
  page.evaluate(() => JSON.parse(document.getElementById('files-of-tales')!.textContent)['test-book'])
const sizesOfTale = async (page: Page): Promise<{url: string; bytes: number}[]> =>
  page.evaluate(
    urls =>
      Promise.all(urls.map(async url => ({url, bytes: (await (await caches.match(url, {cacheName: '/tale/test-book'}))!.blob()).size}))),
    (await sizesInList(page)).map(({url}) => url)
  )

const isClearOfTheRest = async (page: Page): Promise<void> => {
  await expect(news(page)).toBeInViewport({ratio: 1})
  const sentence = (await news(page).boundingBox())!
  for (const id of ['back', 'save', 'sound', 'words', 'sentence', 'previous', 'next', 'pause']) {
    const box = await page.locator(`#${id}`).boundingBox()
    if (box) expect.soft(overlap(sentence, box), `the sentence of the failure lies on #${id}`).toBe(false)
  }
}

test('a reader without a mouse saves a tale, leaves while it is being saved, hears it to its end without a network and removes it', async ({
  startApp,
  network,
  context
}) => {
  await test.step('a press before the app has a worker is not lost when the reader leaves the page of the tale for the shelf', async () => {
    await context.addInitScript(leaveWorkerToThePress)
    const page = await startApp(tale.address)
    await page.emulateMedia({reducedMotion: 'no-preference'})
    let hasLeft = false
    page.on('framenavigated', () => (hasLeft ||= new URL(page.url()).pathname === '/andrew/'))
    await page.route('**/voice/*', route => (hasLeft ? route.continue() : undefined))
    await tabTo(page, tale.link)
    await page.keyboard.press('Enter')
    await expect(page.locator('#stage')).toBeVisible()
    await tabTo(page, '#save')
    await expect(save(page)).toHaveAccessibleName(words.save)
    expect(await page.evaluate(() => navigator.serviceWorker.getRegistration().then(found => !found))).toBe(true)
    await page.keyboard.press('Enter')
    await expect(save(page)).toHaveAccessibleName(words.cancelSaving)
    await page.keyboard.press('Escape')
    await expect.poll(() => hasLeft, 'the reader is at the shelf').toBe(true)
    await openBook(page)
    await isSaved(page)
    await page.close()
  })

  network.lead('nothing')
  const page = await startApp(tale.address)

  await test.step('without a network the page of the tale plays its recording from any second', async () => {
    await page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.play())
    await playsAfterSeek(page)
    await expect(page.locator('audio')).toBeVisible()
    await expect(page.locator('.listen').getByRole('status')).toHaveText('')
  })

  await test.step('without a network the tale opens from the shelf and plays to its end', async () => {
    await page.goto('/andrew/')
    await tabTo(page, tale.link)
    await page.keyboard.press('Enter')
    await onPage(page, 1)
    await isSaved(page)
    await sounds(page)
    for (let number = 2; number <= tale.pages; number++) {
      await page.keyboard.press('ArrowRight')
      await onPage(page, number)
    }
    await sounds(page)
    await goNearEnd(page)
    await expect(theEnd(page)).toBeVisible()
  })

  await test.step('the keyboard removes the tale, and the focus is lost 0 times', async () => {
    await tabTo(page, '#save', 'Shift+Tab')
    await page.keyboard.press('Enter')
    await expect(note(page).getByRole('button', {name: words.close})).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(save(page)).toBeFocused()
    await expect(theEnd(page), 'Escape shuts the dialog and not the book').toBeVisible()
    await page.keyboard.press('Enter')
    await tabTo(page, '[value=remove]')
    await page.keyboard.press('Enter')
    await expect(save(page)).toHaveAccessibleName(words.save)
    await expect(save(page)).toBeFocused()
    expect(await filesOfTale(page)).toEqual([])
    await page.keyboard.press('Escape')
    await expect(book(page)).toBeFocused()
    expect(await page.evaluate(() => window.focusLosses)).toEqual([])
  })
})

test('a reader saves a tale while it is told: failures leave nothing and say so, and the saved tale goes on without a network', async ({
  startApp,
  network,
  context,
  browserName
}) => {
  await context.clock.install()
  const page = await startApp()
  const fromStore: string[] = []
  page.on('response', response => response.fromServiceWorker() && fromStore.push(new URL(response.url()).pathname))
  const continued: string[] = []
  page.on('request', request => {
    const {range} = request.headers()
    if (request.resourceType() === 'fetch' && range) continued.push(range)
  })
  await page.setViewportSize({width: 320, height: 640})
  await openBook(page)
  await button(page, 'text').click()

  const loadsPart = async (bytes = partOfTale): Promise<void> => {
    network.fallSilentAfter(bytes)
    await save(page).press('Enter')
    await expect(save(page)).toHaveAccessibleName(words.cancelSaving)
    let earlier = 0
    const standsStill = async (): Promise<boolean> => {
      const before = earlier
      earlier = await save(page).evaluate(ring => Number(ring.style.getPropertyValue('--done')))
      return earlier > 10 && earlier === before
    }
    await expect.poll(standsStill, {message: 'the ring fills and then stands still', intervals: [500]}).toBe(true)
  }
  const saysOnScreen = async (sentence: string): Promise<void> => {
    await expect(news(page).filter({hasText: sentence})).toBeInViewport({ratio: 1})
    await expect(save(page)).toHaveAccessibleName(words.save)
    await expect(save(page)).toBeFocused()
    expect(await filesOfTale(page)).toEqual([])
  }

  if (browserName === 'chromium')
    await test.step('a tale that does not fit says that there is no room', async () => {
      const browser = await context.newCDPSession(page)
      const {origin} = new URL(page.url())
      const {usage} = await browser.send('Storage.getUsageAndQuota', {origin})
      await browser.send('Storage.overrideQuotaForOrigin', {origin, quotaSize: usage + partOfTale})
      await save(page).press('Enter')
      await saysOnScreen(words.noRoom)
      await browser.send('Storage.overrideQuotaForOrigin', {origin})
    })

  await test.step('a download that breaks off says so, clear of the buttons and the text on every screen', async () => {
    await loadsPart()
    network.lead('nothing')
    await saysOnScreen(words.notWorked)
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
  })

  await test.step('a download that the reader cancels stops, and one that falls silent gives up after 20 s', async () => {
    network.lead('site')
    await loadsPart(partOfTale / 3)
    await page.keyboard.press('Enter')
    await expect(save(page)).toHaveAccessibleName(words.save)
    await expect(news(page)).toHaveText(words.savingCancelled)
    network.lead('site')
    await loadsPart()
    await expect(page.getByText(words.savingCancelled)).toHaveCount(0)
    await page.clock.fastForward(20_000)
    await saysOnScreen(words.notWorked)
  })

  await test.step('the next press loads the rest and saves the tale whole, and its dialog fits on the screen', async () => {
    network.lead('site')
    continued.length = 0
    await page.setViewportSize({width: 320, height: 640})
    const recording = () => page.evaluate(() => ({src: window.voice!.src, second: window.voice!.currentTime}))
    const before = await recording()
    await page.keyboard.press('Enter')
    await isSaved(page)
    expect.soft(continued, 'the download goes on from the byte where it broke off').toEqual([expect.stringMatching(/^bytes=[1-9]\d*-$/)])
    expect.soft(await sizesOfTale(page), 'the stored files are whole').toEqual(await sizesInList(page))
    await expect.poll(async () => (await recording()).src, 'the voice takes the saved recording').not.toBe(before.src)
    await sounds(page)
    if (browserName === 'chromium')
      expect((await recording()).second, 'the voice goes on from the same second').toBeGreaterThanOrEqual(before.second)
    network.lead('nothing')
    await expectAccessible(page, {'button-name': ['#save'], 'target-size': ['#save']})
    await save(page).click()
    await expect(note(page)).toBeInViewport({ratio: 1})
    await expectAccessible(page, {'button-name': ['button[value="remove"]']})
    await expect.poll(() => page.evaluate(() => window.voice!.paused), 'the tale stands under the dialog').toBe(true)
    await note(page).getByRole('button', {name: words.close}).click()
    await sounds(page)
  })

  await test.step('the voice goes on from the store at another second, at another page and at “Play again”', async () => {
    await playsAfterSeek(page)
    await page.keyboard.press('ArrowLeft')
    await sounds(page)
    await goNearEnd(page)
    await expect(theEnd(page)).toBeVisible()
    await page.evaluate(() => window.voice!.load())
    await button(page, 'again').click()
    await onPage(page, 1)
    await sounds(page)
    await playsAfterSeek(page)
    const voice = await page.evaluate(() => new URL(window.voice!.src).pathname)
    expect(fromStore, 'the worker gives the voice').toContain(voice)
    await expect(page.getByText(words.noVoice)).toHaveCount(0)
  })
})
