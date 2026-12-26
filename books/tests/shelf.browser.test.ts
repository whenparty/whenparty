import type {Page, Request} from '@playwright/test'
import {installed} from './app.ts'
import {
  book,
  booksOnBoards,
  button,
  coveredBooks,
  expect,
  expectAccessible,
  isShut,
  movements,
  showBooks,
  tabTo,
  tale,
  test,
  words
} from './visitor.ts'

declare global {
  interface Window {
    flakes: number
  }
}

const wide = {width: 1280, height: 800}
const onlyInApp = /worker|offline|save|^\/app\//
const ofTales = /voice|tale-|pictures-/

const countFlakes = (): void => {
  const {arc, clearRect} = CanvasRenderingContext2D.prototype
  CanvasRenderingContext2D.prototype.clearRect = function (...area) {
    window.flakes = 0
    clearRect.apply(this, area)
  }
  CanvasRenderingContext2D.prototype.arc = function (...circle) {
    window.flakes++
    arc.apply(this, circle)
  }
}

const becomeAppWhenTold = (): void => {
  const inBrowser = window.matchMedia
  const asApp = !!sessionStorage.getItem('app')
  const standalone = Object.assign(new EventTarget(), {matches: asApp})
  const inTab = Object.assign(new EventTarget(), {matches: !asApp})
  window.matchMedia = query =>
    (({'(display-mode: standalone)': standalone, '(display-mode: browser)': inTab})[query] as unknown as MediaQueryList) ?? inBrowser(query)
  addEventListener('becomes app', () => {
    sessionStorage.setItem('app', 'yes')
    standalone.matches = true
    standalone.dispatchEvent(new Event('change'))
  })
}

const letSnowFall = (page: Page, seconds: number): Promise<void> =>
  page.evaluate(
    seconds =>
      new Promise<void>(resolve => {
        let snowed = 0
        let last = performance.now()
        const step = (now: number): void => {
          snowed += Math.min(0.05, (now - last) / 1000)
          last = now
          if (snowed < seconds) requestAnimationFrame(step)
          else resolve()
        }
        requestAnimationFrame(step)
      }),
    seconds
  )

test('a reader comes from the front page to the shelf, looks at the books and puts the shelf on the device', async ({
  page,
  browserName
}) => {
  const asked: string[] = []
  const isPreload = (request: Request): boolean => browserName === 'webkit' && request.method() === 'GET' && /voice/.test(request.url())
  page.on('request', request => isPreload(request) || asked.push(new URL(request.url()).pathname))
  await page.addInitScript(countFlakes)
  await page.addInitScript(becomeAppWhenTold)
  await page.setViewportSize(wide)
  const line = button(page, 'listenOffline')
  const hint = page.getByRole('dialog', {name: words.listenOffline})

  await test.step('the front page meets WCAG 2.2 AA in light and in dark colours', async () => {
    await page.goto('/')
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({colorScheme})
      await expectAccessible(page, {
        'color-contrast': ['.wordmark', '.eyebrow', 'h1', '.attribution', '.intro-text', 'h2', '.card > p', '.go'],
        'link-name': ['.wordmark', '.card'],
        'target-size': ['.wordmark', '.card'],
        'html-has-lang': ['html'],
        'document-title': ['html'],
        bypass: ['html'],
        list: ['ul'],
        listitem: ['li']
      })
    }
  })

  await test.step('the shelf meets WCAG 2.2 AA, and loads no part of a tale', async () => {
    await page.locator('.card').click()
    await expect(page).toHaveURL('/andrew/')
    await page.waitForLoadState('networkidle')
    await expectAccessible(page, {
      'color-contrast': ['.wordmark', 'h1', '.tagline'],
      'link-name': ['.wordmark', tale.link],
      'target-size': ['.wordmark', tale.link],
      'valid-lang': [tale.link],
      'document-title': ['html'],
      bypass: ['html'],
      list: ['ul'],
      listitem: ['ul > li:nth-child(1)']
    })
    expect(asked.filter(path => ofTales.test(path))).toEqual([])
    const besideItsStyle = asked.slice(asked.indexOf('/andrew/') + 1).filter(path => !path.endsWith('.css'))
    expect(besideItsStyle.length, `the proxy refuses the 16th request in progress: ${besideItsStyle}`).toBeLessThanOrEqual(15)
    await expect(page.locator('#stage canvas')).toHaveCount(0)
  })

  await test.step('the shelf moves without a button for it, until the reader asks for less motion', async () => {
    await expect(page.getByRole('button')).toHaveText([words.listenOffline])
    await expect.poll(movements(page)).toBeGreaterThan(0)
    await page.emulateMedia({reducedMotion: 'reduce'})
    await expect.poll(movements(page)).toBe(0)
    await page.emulateMedia({reducedMotion: 'no-preference'})
    await expect.poll(movements(page)).toBeGreaterThan(0)
  })

  await test.step('no more snow flies from a shut book under the keyboard than at rest', async () => {
    await tabTo(page, tale.link)
    await letSnowFall(page, 3)
    const flakes = await page.evaluate(() => window.flakes)
    expect(flakes, 'the snow falls').toBeGreaterThan(0)
    expect(flakes, 'about 7 flakes in 3 s at rest, about 100 from an open cover').toBeLessThan(40)
  })

  await test.step('with a pointer, five books stand close on a board and the sixth on the next one, and up to 640 px there are three on a board', async () => {
    const {width, height} = page.viewportSize()!
    await book(page).blur()
    for (const {at, boards, covered} of [
      {at: width, boards: [4], covered: []},
      {at: width, boards: [5, 1], covered: [1, 2, 3, 4]},
      {at: 640, boards: [3, 2], covered: []},
      {at: 641, boards: [5], covered: [1, 2, 3, 4]}
    ]) {
      await page.setViewportSize({width: at, height: 1200})
      await showBooks(
        page,
        boards.reduce((sum, onBoard) => sum + onBoard)
      )
      expect.soft(await booksOnBoards(page), `books on their boards at ${at} px`).toEqual(boards)
      await expect.poll(() => coveredBooks(page), `books under another one on ${boards} at ${at} px`).toEqual(covered)
    }
    await page.setViewportSize({width, height})
  })

  await test.step('a book that another one covers comes out whole and shut under the pointer and at the focus, and goes back', async () => {
    const width = () => book(page).evaluate(link => link.querySelector('.front')!.getBoundingClientRect().width)
    const inPlace = await width()
    await book(page).hover({position: {x: 40, y: 100}})
    await expect.poll(() => coveredBooks(page), 'the first book is out').not.toContain(1)
    await expect.poll(width, 'the book under the pointer is larger').toBeGreaterThan(inPlace * 1.05)
    await isShut(page)
    await page.mouse.move(1, 1)
    await expect.poll(() => coveredBooks(page), 'the first book is back').toContain(1)
    await tabTo(page, '#offline-line button')
    await tabTo(page, tale.link, 'Shift+Tab')
    await expect.poll(() => coveredBooks(page), 'the first book is out at the focus').not.toContain(1)
  })

  await test.step('the keyboard opens the steps of «Слушать без интернета» and comes back to the line', async () => {
    await tabTo(page, '#offline-line button')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', {name: words.listenOffline})).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(button(page, 'understood')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(hint).toBeHidden()
    await page.keyboard.press('Enter')
    await expect(hint).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(hint).toBeHidden()
    await expect(line).toBeFocused()
  })

  await test.step('the font and the libraries come with their licences', async () => {
    expect(await (await page.request.get('/licenses/alice.txt')).text()).toContain('SIL Open Font License, Version 1.1')
    expect(await (await page.request.get('/licenses/libraries.txt')).text()).toMatch(/three[\s\S]*Permission is hereby granted/)
  })

  if (browserName === 'chromium')
    await test.step('Chrome finds nothing against the shelf on the Home Screen', async () => {
      const browser = await page.context().newCDPSession(page)
      const {data, errors} = await browser.send('Page.getAppManifest')
      expect(errors).toEqual([])
      expect(JSON.parse(data!)).toMatchObject({name: 'Andrew’s Books', start_url: '/andrew/', scope: '/', display: 'standalone'})
      const {installabilityErrors} = await browser.send('Page.getInstallabilityErrors')
      expect(installabilityErrors.map(({errorId}) => errorId).filter(id => id !== 'in-incognito')).toEqual([])
    })

  await test.step('the site in a browser asks for nothing that only the app needs', async () => {
    expect(asked.filter(path => onlyInApp.test(path))).toEqual([])
    expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(({length}) => length))).toBe(0)
  })

  await test.step('the browser lists its caches in the order they were made, and a deleted one does not come back', async () => {
    const order = await page.evaluate(async () => {
      for (const name of ['c', 'a', 'b']) await (await caches.open(name)).put('/page', new Response(name))
      const deleted = await caches.open('c')
      await caches.delete('c')
      await deleted.put('/late', new Response('late')).catch(() => {})
      const comesBack = await caches.has('c')
      await caches.open('c')
      await (await caches.open('a')).put('/page', new Response('again'))
      const names = await caches.keys()
      await Promise.all(names.map(name => caches.delete(name)))
      return [comesBack, names]
    })
    expect(order).toEqual([false, ['a', 'b', 'c']])
  })

  await test.step('a page that Chrome turns into the app loses the line and stores the shelf', async () => {
    await line.click()
    await page.evaluate(() => dispatchEvent(new Event('becomes app')))
    await expect(hint).toBeHidden()
    await expect(line).toBeHidden()
    await installed(page)
  })
})

test.describe('without scripts', () => {
  test.use({javaScriptEnabled: false})

  test('a reader whose browser runs no scripts sees the books and no «Слушать без интернета», which would lead nowhere', async ({page}) => {
    await page.goto('/andrew/')
    await expect(book(page)).toBeVisible()
    await expect(button(page, 'listenOffline')).toBeHidden()
  })
})
