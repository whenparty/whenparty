import type {Page, Request} from '@playwright/test'
import {installed, isSaved, openBook, save, test} from './app.ts'
import {book, expect, expectAccessible, onPage, sounds, tabTo} from './visitor.ts'

const noInternet = 'Голос и картинки не загрузились, похоже, нет интернета. Сказку можно прочитать вслух.'
const shelvesOf = (page: Page): Promise<string[]> =>
  page.evaluate(async () => (await caches.keys()).filter(name => name.startsWith('/assets/')))
const updateWaits = (page: Page): Promise<boolean> =>
  page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)
const heading = (page: Page) => page.getByRole('heading', {name: 'Andrew’s Books', level: 1})

const focusOnText = (page: Page) => expect.poll(() => page.evaluate(() => document.activeElement?.tagName), 'the focus').toBe('SUMMARY')

const loadedWhole = async (page: Page): Promise<void> => {
  await expect
    .poll(
      () => page.evaluate(() => [...document.images].filter(({complete, naturalWidth}) => !complete || !naturalWidth).length),
      'pictures'
    )
    .toBe(0)
  expect(await page.evaluate(() => document.fonts.load('40px Alice', 'Мышонок').then(fonts => fonts.length))).toBe(1)
  expect(await page.evaluate(() => [...document.styleSheets].reduce((rules, sheet) => rules + sheet.cssRules.length, 0))).toBeGreaterThan(0)
}

test('the shelf does not open without a network: after one start the shelf, the front page and the text of a tale open, a pressed book says why it has no voice, and opens when the network is back', async ({
  startApp,
  network
}) => {
  const first = await startApp()
  await installed(first)
  const stored = await first.evaluate(async () => {
    const [name] = await caches.keys()
    return (await (await caches.open(name!)).keys()).map(({url}) => new URL(url).pathname)
  })
  expect(stored).toEqual(expect.arrayContaining(['/', '/andrew/', '/andrew/mouse-and-bird/']))
  expect(
    stored.filter(path => /voice|pictures-|tale-|share/.test(path)),
    'parts of a tale that nobody asked for'
  ).toEqual([])
  await first.close()

  network.lead('nothing')
  const page = await startApp()
  await expect(heading(page)).toBeVisible()
  await loadedWhole(page)
  await page.getByRole('link', {name: 'when party books.'}).click()
  await expect(page.getByRole('heading', {name: 'What is the use of a book'})).toBeVisible()
  await loadedWhole(page)
  await page.getByRole('link', {name: 'Andrew’s Books'}).click()
  await page.waitForURL('/andrew/')
  await tabTo(page, '#mouse-and-bird')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/andrew/mouse-and-bird/#text')
  await expect(page.locator('#text p').first()).toBeVisible()
  await expect(page.getByRole('status')).toHaveText(noInternet)
  await expect(page.getByText(noInternet)).toBeInViewport({ratio: 0.9})
  await expect(page.locator('#text p').first(), 'the text itself').toBeInViewport({ratio: 0.9})
  await expect(page.locator('audio')).toBeHidden()
  await focusOnText(page)
  await loadedWhole(page)
  await expectAccessible(page, {'color-contrast': ['#no-internet', 'summary'], 'summary-name': ['summary']})
  await book(page).press('Enter')
  await focusOnText(page)
  expect(await page.evaluate(() => window.focusLosses)).toEqual([])

  network.lead('site')
  await page.evaluate(() => dispatchEvent(new Event('online')))
  await expect(page.locator('audio')).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('')
  await page.getByRole('link', {name: 'На полку'}).click()
  await expect(book(page)).toBeFocused()
  await book(page).click()
  await onPage(page, 1)
  await sounds(page)
})

test('the start hangs in a network that does not answer: the shelf and then the text of a tale open from the app', async ({
  startApp,
  network
}) => {
  const first = await startApp()
  await installed(first)
  await first.close()
  network.lead('silence')
  const pressedAt = Date.now()
  const page = await startApp()
  await expect(heading(page)).toBeVisible()
  expect(Date.now() - pressedAt, 'the store waits 3 s for the network').toBeLessThan(10_000)
  await page.goto('/andrew/mouse-and-bird/')
  await expect(page.getByText(noInternet)).toBeVisible()
  await expect(page.locator('audio')).toBeHidden()

  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => (new Image().src = '/late.png')))
  await page.evaluate(() => {
    location.hash = 'text'
    history.scrollRestoration = 'manual'
  })
  await page.reload({waitUntil: 'commit'})
  await expect(page.getByText(noInternet)).toBeVisible()
  expect(await page.evaluate(() => document.readyState), 'a file still loads').toBe('interactive')
  network.lead('nothing')
  await expect(page.getByText(noInternet), 'the page that has loaded shows the sentence and not only the text').toBeInViewport({ratio: 0.9})
})

test('an update breaks the app: an open shelf still opens its saved book, the next start shows the new build, and only its files stay', async ({
  startApp,
  network
}) => {
  const open = await startApp()
  await openBook(open)
  await save(open).click()
  await isSaved(open)
  await open.goto('/andrew/')
  const earlier = await shelvesOf(open)
  network.lead('next build')
  const next = await startApp()
  await expect(next.getByText('Fairy tales of the next build')).toBeVisible()
  await expect.poll(() => updateWaits(open), 'the app has stored the new build beside its own').toBe(true)
  network.lead('nothing')
  await next.reload()
  await expect(next.getByText('Fairy tales in Russian'), 'a stored page comes with the files of its own build').toBeVisible()
  await loadedWhole(next)
  await next.close()
  network.lead('next build')
  await book(open).click()
  await onPage(open, 1)
  expect(await open.evaluate(() => document.documentElement.dataset.theatre), 'the theatre of its own build').toBe(undefined)
  await open.close()

  await expect
    .poll(
      async () => {
        const start = await startApp()
        const kept = await shelvesOf(start)
        await start.close()
        return kept.length === 1 && kept[0] !== earlier[0]
      },
      {message: 'a start after the update keeps only the files of the new build', intervals: [1000]}
    )
    .toBe(true)
  network.lead('nothing')
  const offline = await startApp()
  await expect(offline.getByText('Fairy tales of the next build')).toBeVisible()
  await loadedWhole(offline)
})

test('the line stays in the app, or the shelf does not open without a network: a page that Chrome turns into the app loses the line and stores the shelf', async ({
  page
}) => {
  await page.addInitScript(() => {
    const inBrowser = window.matchMedia
    const asApp = !!sessionStorage.getItem('app')
    const standalone = Object.assign(new EventTarget(), {matches: asApp})
    const inTab = Object.assign(new EventTarget(), {matches: !asApp})
    window.matchMedia = query =>
      (({'(display-mode: standalone)': standalone, '(display-mode: browser)': inTab})[query] as unknown as MediaQueryList) ??
      inBrowser(query)
    addEventListener('becomes app', () => {
      sessionStorage.setItem('app', 'yes')
      standalone.matches = true
      standalone.dispatchEvent(new Event('change'))
    })
  })
  await page.goto('/andrew/')
  const line = page.getByRole('button', {name: 'Слушать без интернета'})
  await line.click()
  await page.evaluate(() => dispatchEvent(new Event('becomes app')))
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(line).toBeHidden()
  await installed(page)
})

test('the site in a browser gets heavier or shows what only the app has: only the manifest is new, and no button saves a tale', async ({
  page,
  network,
  browserName
}) => {
  const asked: string[] = []
  const isPreload = (request: Request): boolean => browserName === 'webkit' && request.method() === 'GET' && /voice/.test(request.url())
  page.on('request', request => isPreload(request) || asked.push(new URL(request.url()).pathname))
  await page.clock.install()
  await page.goto('/andrew/', {waitUntil: 'networkidle'})
  await page.clock.fastForward(60_000)
  await page.goto('/andrew/mouse-and-bird/', {waitUntil: 'networkidle'})
  await page.clock.fastForward(60_000)
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(({length}) => length))).toBe(0)
  expect(asked.filter(path => /worker|offline|voice|save|tale-|pictures-|^\/app\//.test(path))).toEqual([])
  await openBook(page)
  await expect(save(page)).toHaveCount(0)
  expect(asked.filter(path => /worker|offline|save|^\/app\//.test(path))).toEqual([])
  await page.goto('/andrew/mouse-and-bird/')
  network.lead('nothing')
  await page.evaluate(async () => {
    dispatchEvent(new Event('online'))
    for (let turn = 0; turn < 3; turn++) await fetch('/voice/', {cache: 'no-store'}).catch(() => {})
  })
  await expect(page.locator('audio')).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('')
})

test('the focus gets lost: the site in a browser opens the text and gives it the focus before the page has loaded', async ({page}) => {
  let release = (): void => {}
  const released = new Promise<void>(resolve => (release = resolve))
  await page.route('**/mouse_sleep-*.webp', async route => {
    await released
    await route.continue()
  })
  await page.goto('/andrew/mouse-and-bird/#text', {waitUntil: 'commit'})
  await expect(page.locator('#text p').first()).toBeVisible()
  await focusOnText(page)
  expect(await page.evaluate(() => document.readyState)).toBe('interactive')
  await page.locator('#mouse-and-bird').focus()
  release()
  await page.waitForLoadState('load')
  await expect(book(page), 'the focus stays where the reader moved it').toBeFocused()
})

test('an update breaks the app: the browser lists its caches in the order they were made, and a deleted one does not come back', async ({
  page
}) => {
  await page.goto('/')
  expect(
    await page.evaluate(async () => {
      for (const name of ['c', 'a', 'b']) await (await caches.open(name)).put('/page', new Response(name))
      const deleted = await caches.open('c')
      await caches.delete('c')
      await deleted.put('/late', new Response('late')).catch(() => {})
      const comesBack = await caches.has('c')
      await caches.open('c')
      await (await caches.open('a')).put('/page', new Response('again'))
      return [comesBack, await caches.keys()]
    })
  ).toEqual([false, ['a', 'b', 'c']])
})

test('the shelf cannot be put on the Home Screen: Chrome finds nothing against it, and the app starts at the shelf from any page', async ({
  page,
  browserName
}) => {
  test.skip(browserName !== 'chromium', 'only Chrome tells what keeps a site from being installed')
  const browser = await page.context().newCDPSession(page)
  await page.goto('/andrew/mouse-and-bird/')
  const {data, errors} = await browser.send('Page.getAppManifest')
  expect(errors).toEqual([])
  expect(JSON.parse(data!)).toMatchObject({name: 'Andrew’s Books', start_url: '/andrew/', scope: '/', display: 'standalone'})
  const {installabilityErrors} = await browser.send('Page.getInstallabilityErrors')
  expect(installabilityErrors.map(({errorId}) => errorId).filter(id => id !== 'in-incognito')).toEqual([])
})
