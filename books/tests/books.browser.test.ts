import type {Page, Route} from '@playwright/test'
import {book, type Box, expect, expectAccessible, holdTheatre, onPage, overlap, playsWithoutSound, sounds, tabTo, test} from './visitor.ts'

declare global {
  interface Window {
    tellings?: number
    flakes: number
  }
}

const openShare = (page: Page) => () =>
  book(page).evaluate(link => {
    const [front, body] = ['.front', '.body'].map(part => link.querySelector(part)!.getBoundingClientRect())
    return Math.max(Math.abs(1 - front!.width / body!.width), Math.abs(1 - front!.height / body!.height))
  })

const testDrawn = test.extend({drawsBook: true})

testDrawn(
  'a reader without a mouse gets stuck, or the book is drawn with errors: the way from the front page to the end of the tale and back to the shelf',
  async ({page}) => {
    await page.goto('/')
    await tabTo(page, '.card')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/andrew/')
    await page.waitForLoadState('domcontentloaded')
    await tabTo(page, '#mouse-and-bird')
    await page.keyboard.press('Enter')
    await onPage(page, 1)
    await expect(page.locator('#pause')).toBeFocused()
    await sounds(page)
    for (let number = 2; number <= 11; number++) {
      await page.keyboard.press('ArrowRight')
      await onPage(page, number)
    }
    await sounds(page)
    await page.evaluate(() => (window.voice!.currentTime = 10))
    await expect.poll(() => page.evaluate(() => window.voice!.currentTime), 'a voice moved back returns to its page').toBeGreaterThan(500)
    await page.evaluate(() => (window.voice!.currentTime = window.voice!.duration - 0.5))
    await expect(page.getByRole('button', {name: 'Ещё раз'})).toBeFocused()
    await expect(page.getByText('Текст дописал Claude Opus 5.6')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(book(page)).toBeFocused()
    await expect(page).toHaveURL('/andrew/')
    expect(await page.evaluate(() => window.focusLosses)).toEqual([])
  }
)

test('a reader without a mouse gets stuck: Tab goes through the buttons of the open book and not to the page behind it, and Space and Enter press them', async ({
  page
}) => {
  const focused = () => page.evaluate(() => document.activeElement!.id)
  const behindTheBook = () => page.evaluate(() => !!document.activeElement!.closest('#page, .site-header'))
  await page.goto('/andrew/')
  await tabTo(page, '#mouse-and-bird')
  await page.keyboard.press('Enter')
  await onPage(page, 1)
  await expect(page.locator('#pause')).toBeFocused()
  const backwards: string[] = []
  for (let presses = 0; presses < 5; presses++) {
    await page.keyboard.press('Shift+Tab')
    backwards.push(await focused())
  }
  expect(backwards).toEqual(['next', 'previous', 'words', 'sound', 'back'])
  const forwards: string[] = []
  for (let presses = 0; presses < 5; presses++) {
    await page.keyboard.press('Tab')
    forwards.push(await focused())
  }
  expect(forwards).toEqual(['sound', 'words', 'previous', 'next', 'pause'])
  await page.keyboard.press('Tab')
  expect(await behindTheBook()).toBe(false)
  expect(await focused(), 'Tab leaves the last button for the bar of the browser').toBe('')
  await tabTo(page, '#next')
  await page.keyboard.press('Space')
  await onPage(page, 2)
  await expect(page.locator('#next')).toBeFocused()
  await page.keyboard.press('Enter')
  await onPage(page, 3)
  await expect(page.locator('#next')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Space')
  await onPage(page, 2)
  await expect(page.locator('#previous')).toBeFocused()
  await tabTo(page, '#pause')
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', {name: 'Слушать', exact: true})).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', {name: 'Пауза'})).toBeFocused()
  await sounds(page)
  await tabTo(page, '#sound')
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', {name: 'Звук', pressed: false})).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', {name: 'Звук', pressed: true})).toBeFocused()
})

for (const colorScheme of ['light', 'dark'] as const)
  test(`a page breaks WCAG 2.2 AA: the front page in ${colorScheme} colours`, async ({page}) => {
    await page.emulateMedia({colorScheme})
    await page.setViewportSize({width: 1280, height: 800})
    await page.goto('/')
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
  })

test('a page breaks WCAG 2.2 AA: the shelf, the open book and the end', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  const player = ['#back', '#sound', '#words', '#previous', '#next', '#pause']
  const {width, height} = page.viewportSize()!
  await page.setViewportSize({width: 1280, height: 800})
  await page.goto('/andrew/')
  await expectAccessible(page, {
    'color-contrast': ['.wordmark', 'h1', '.tagline'],
    'link-name': ['.wordmark', '#mouse-and-bird'],
    'target-size': ['.wordmark', '#mouse-and-bird'],
    'valid-lang': ['#mouse-and-bird'],
    'document-title': ['html'],
    bypass: ['html'],
    list: ['ul'],
    listitem: ['ul > li:nth-child(1)']
  })
  await page.setViewportSize({width, height})
  await book(page).click()
  await onPage(page, 1)
  await page.getByRole('button', {name: 'Текст'}).click()
  await expect(page.locator('#sentence')).toBeVisible()
  await expectAccessible(page, {
    'button-name': player,
    'target-size': player,
    'aria-allowed-attr': ['#stage', ...player.slice(1)],
    'aria-required-attr': ['#stage', '#news', '#bar'],
    'aria-valid-attr-value': ['#stage', ...player.slice(1)],
    'valid-lang': ['#stage']
  })
  for (let number = 2; number <= 11; number++) {
    await page.keyboard.press('ArrowRight')
    await onPage(page, number)
  }
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('heading', {name: 'Конец'})).toBeVisible()
  await expectAccessible(page, {'button-name': ['#back', '#again'], 'target-size': ['#back', '#again']})
})

test('a page breaks WCAG 2.2 AA: the page of the book with its text open', async ({page}) => {
  await page.setViewportSize({width: 1280, height: 800})
  await page.goto('/andrew/mouse-and-bird/')
  await page.getByText('Текст сказки').click()
  await expectAccessible(page, {
    'color-contrast': ['h1', 'summary', '#text > p:nth-child(2)'],
    'link-name': ['#mouse-and-bird'],
    'summary-name': ['summary'],
    'target-size': ['#mouse-and-bird', 'summary'],
    'html-lang-valid': ['html'],
    'image-alt': ['.peek'],
    'document-title': ['html'],
    bypass: ['html']
  })
})

for (const path of ['/', '/andrew/', '/andrew/mouse-and-bird/'])
  test(`a narrow screen hides a part of the page: ${path}`, async ({page}) => {
    await page.setViewportSize({width: 320, height: 640})
    await page.goto(path)
    const beyondTheEdge = await page.locator('a, button, summary, audio, h1, h2, p').evaluateAll(parts =>
      parts
        .filter(part => part.checkVisibility() && !part.closest('[aria-hidden], .visually-hidden'))
        .filter(part => part.getBoundingClientRect().left < 0 || part.getBoundingClientRect().right > innerWidth)
        .map(part => part.outerHTML.slice(0, 120))
    )
    expect(beyondTheEdge).toEqual([])
  })

test('a narrow screen hides a part of the page: the open book with its text', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.setViewportSize({width: 320, height: 640})
  await page.goto('/andrew/')
  await book(page).click()
  await onPage(page, 1)
  await page.getByRole('button', {name: 'Текст'}).click()
  await expect(page.locator('#sentence')).toBeVisible()
  const text = (await page.locator('#sentence').boundingBox())!
  const boxes = new Map<string, Box>()
  for (const name of ['На полку', 'Звук', 'Текст', 'Назад', 'Дальше', 'Пауза']) {
    const button = page.getByRole('button', {name})
    await expect(button).toBeInViewport({ratio: 1})
    const box = (await button.boundingBox())!
    expect(box.y + box.height <= text.y || box.y >= text.y + text.height, `«${name}» lies on the text`).toBe(true)
    boxes.set(name, box)
  }
  for (const beside of ['На полку', 'Текст'])
    expect(overlap(boxes.get('Звук')!, boxes.get(beside)!), `«Звук» lies on «${beside}»`).toBe(false)
})

test('the open book jumps: its buttons keep their places on a phone when the tale pauses, and the icon of the button shows what a press does', async ({
  page
}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.setViewportSize({width: 320, height: 640})
  await page.goto('/andrew/')
  await book(page).click()
  await onPage(page, 1)
  const places = () =>
    page
      .locator('#bar')
      .evaluate(bar =>
        [...bar.querySelectorAll('button, #where')].map(part => (({x, y, width}) => ({x, y, width}))(part.getBoundingClientRect()))
      )
  const icon = page.locator('#pause path:visible')
  await page.getByRole('button', {name: 'Текст'}).click()
  for (const [width, height, beside] of [
    [320, 640, 0],
    [390, 640, 0],
    [568, 320, 1],
    [667, 331, 1]
  ] as const) {
    await page.setViewportSize({width, height})
    await expect(page.locator('.beside')).toHaveCount(beside)
    const playing = await places()
    expect.soft(new Set([0, 2, 3].map(button => playing[button]!.y)).size, `rows of buttons at ${width} px`).toBe(1)
    await expect.soft(icon).toHaveClass('stops', {timeout: 1000})
    await page.getByRole('button', {name: 'Пауза'}).click()
    await expect(page.getByRole('button', {name: 'Слушать', exact: true})).toBeVisible()
    expect.soft(await places(), `«Слушать» at ${width} px`).toEqual(playing)
    await expect.soft(icon).toHaveClass('goes-on', {timeout: 1000})
    await page.getByRole('button', {name: 'Звук'}).click()
    await expect(page.getByRole('button', {name: 'Продолжить'})).toBeVisible()
    expect.soft(await places(), `«Продолжить» at ${width} px`).toEqual(playing)
    await page.getByRole('button', {name: 'Звук'}).click()
    await page.getByRole('button', {name: 'Слушать', exact: true}).click()
    await expect(page.getByRole('button', {name: 'Пауза'})).toBeVisible()
  }
})

test('the text covers the open book: on a phone on its side it stands on the right, clear of every button', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.setViewportSize({width: 750, height: 327})
  await page.goto('/andrew/')
  await book(page).click()
  await onPage(page, 1)
  await page.getByRole('button', {name: 'Текст'}).click()
  await expect(page.locator('#sentence')).toBeVisible()
  await page.getByRole('button', {name: 'Звук'}).click()
  await page.getByRole('button', {name: 'Пауза'}).click()
  const text = (await page.locator('#sentence').boundingBox())!
  expect.soft(text.x, 'the text begins right of the book').toBeGreaterThanOrEqual(510)
  for (const name of ['Звук', 'Текст', 'Назад', 'Дальше', 'Продолжить']) {
    const button = page.getByRole('button', {name})
    await expect.soft(button).toBeInViewport({ratio: 1})
    expect.soft(overlap((await button.boundingBox())!, text), `«${name}» lies on the text`).toBe(false)
  }
})

test('the text on the screen differs from the voice: the panel does not go blank while a page turns', async ({page}) => {
  await page.goto('/andrew/')
  await book(page).click()
  await onPage(page, 1)
  await page.getByRole('button', {name: 'Текст'}).click()
  await expect(page.locator('#sentence')).toContainText('Добро пожаловать')
  await page.evaluate(() => {
    const panel = document.getElementById('sentence')!
    new MutationObserver(() => (panel.dataset.wentBlank ??= String(panel.hidden))).observe(panel, {attributeFilter: ['hidden']})
  })
  await page.getByRole('button', {name: 'Дальше'}).click()
  await expect(page.getByRole('button', {name: 'Дальше'})).toHaveAttribute('aria-disabled', 'true')
  await onPage(page, 2)
  await expect(page.locator('#sentence')).not.toContainText('Добро пожаловать')
  await expect(page.locator('#sentence')).toBeVisible()
  await expect(page.locator('#sentence')).not.toHaveAttribute('data-went-blank')
})

test('the open book keeps moving after «Пауза»: only the shelf moves on, without a button for it, until the reader asks for less motion', async ({
  page
}) => {
  const movements = () => page.evaluate(() => document.getAnimations().filter(({playState}) => playState === 'running').length)
  await page.goto('/andrew/')
  await expect.poll(movements).toBeGreaterThan(0)
  await expect(page.getByRole('button')).toHaveText(['Слушать без интернета'])
  await book(page).click()
  await onPage(page, 1)
  await sounds(page)
  await page.getByRole('button', {name: 'Пауза'}).click()
  await expect.poll(movements).toBe(0)
  expect(await page.evaluate(() => window.voice!.paused)).toBe(true)
  const reached = await page.evaluate(() => window.voice!.currentTime)
  await page.getByRole('button', {name: 'Слушать', exact: true}).click()
  await expect.poll(movements).toBeGreaterThan(0)
  await expect.poll(() => page.evaluate(() => window.voice!.currentTime)).toBeGreaterThan(reached)
  await page.evaluate(() => window.voice!.pause())
  await expect(page.getByRole('button', {name: 'Слушать', exact: true})).toBeVisible()
  await expect.poll(movements).toBe(0)
  await page.evaluate(() => void window.voice!.play().catch(() => {}))
  await expect(page.getByRole('button', {name: 'Пауза'})).toBeVisible()
  await expect.poll(movements).toBeGreaterThan(0)
  await page.getByRole('button', {name: 'На полку'}).click()
  await expect(book(page)).toBeFocused()
  await page.emulateMedia({reducedMotion: 'reduce'})
  await expect.poll(movements).toBe(0)
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await expect.poll(movements).toBeGreaterThan(0)
  await page.goto('/andrew/mouse-and-bird/')
  await expect.poll(movements).toBeGreaterThan(0)
  await expect(page.getByRole('button')).toHaveCount(0)
})

test('a page moves although the reader asked for less motion', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.addInitScript(() =>
    new MutationObserver((_, watching) => {
      if (!document.querySelector('#stage:not([hidden])')) return
      watching.disconnect()
      document.documentElement.dataset.openedAtOnce = String(!!document.querySelector('#bar.on'))
    }).observe(document, {subtree: true, childList: true, attributes: true})
  )
  await page.goto('/andrew/')
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  await book(page).click()
  await onPage(page, 1)
  await expect(page.locator('html')).toHaveAttribute('data-opened-at-once', 'true')
})

test('the address and the book part: Back closes the book, Forward opens it again', async ({page}) => {
  await page.goto('/andrew/')
  await book(page).click()
  await onPage(page, 1)
  await expect(page).toHaveURL('/andrew/mouse-and-bird/')
  await expect(page).toHaveTitle('Мышонок и птичка в коробке · When Party books')
  await page.goBack()
  await expect(book(page)).toBeFocused()
  await expect(page).toHaveTitle('Andrew’s Books · When Party books')
  await page.goForward()
  await onPage(page, 1)
  await page.reload()
  await expect(page.getByText('Текст сказки')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', {name: 'Andrew’s Books'})).toBeVisible()
})

test('a page is heavy or sounds before a press: the shelf waits for it with the pack of pictures, the scenes, the voice and the theatre', async ({
  page
}) => {
  const asked: string[] = []
  page.on('request', request => asked.push(request.url()))
  const ofTheTale = () => new Set(asked.filter(url => /\/(pictures|tale)-|\/voice\//.test(url))).size
  await page.goto('/andrew/', {waitUntil: 'networkidle'})
  expect(ofTheTale()).toBe(0)
  await expect(page.locator('#stage canvas')).toHaveCount(0)
  await book(page).click()
  await onPage(page, 1)
  expect(ofTheTale()).toBe(3)
  await sounds(page)
  expect(await page.evaluate(() => window.firstHeardOn), 'the page on which the voice is first heard').toBe('1 из 11')
})

test('a book stays open on the shelf after the reader closed it, or the voice sounds when the tale did not ask for it', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  const showsFocus = () => book(page).evaluate(link => link.matches(':focus-visible'))
  await page.goto('/andrew/')
  await book(page).click()
  await onPage(page, 1)
  await page.getByRole('button', {name: 'На полку'}).click()
  await expect(book(page)).toBeFocused()
  expect(await showsFocus()).toBe(false)
  await expect.poll(openShare(page)).toBeLessThan(0.02)
  await page.evaluate(() => void window.voice!.play().catch(() => {}))
  await expect.poll(() => page.evaluate(() => window.voice!.paused), 'a play from outside the page, with the book shut').toBe(true)
  await page.keyboard.press('Enter')
  await onPage(page, 1)
  await page.keyboard.press('Escape')
  await expect(book(page)).toBeFocused()
  expect(await showsFocus()).toBe(true)
  await expect.poll(openShare(page)).toBeLessThan(0.02)
})

test('a book snows like an open one after the reader closed it: with the keyboard on the shut book, no more snow flies from it than at rest', async ({
  page
}) => {
  await page.addInitScript(() => {
    const {arc, clearRect} = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.clearRect = function (...area) {
      window.flakes = 0
      clearRect.apply(this, area)
    }
    CanvasRenderingContext2D.prototype.arc = function (...circle) {
      window.flakes++
      arc.apply(this, circle)
    }
  })
  await page.goto('/andrew/')
  await tabTo(page, '#mouse-and-bird')
  await page.evaluate(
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
    3
  )
  const flakes = await page.evaluate(() => window.flakes)
  expect(flakes, 'the snow falls').toBeGreaterThan(0)
  expect(flakes, 'about 7 flakes in 3 s at rest, about 100 from an open cover').toBeLessThan(40)
})

test('a book stays open on the shelf after the reader closed it: the cover shuts in one swing and does not pass behind the pages', async ({
  page
}) => {
  await page.goto('/andrew/')
  await book(page).hover()
  await expect.poll(openShare(page)).toBeGreaterThan(0.2)
  await page.mouse.move(1, 1)
  const inFront = await book(page).evaluate(link => {
    const front = link.querySelector('.front')!
    const swing = front.getAnimations().find(motion => motion instanceof CSSTransition)!
    swing.pause()
    const end = Number(swing.effect!.getComputedTiming().endTime)
    return Array.from({length: 41}, (_, step) => {
      swing.currentTime = (end * step) / 41
      const {right, y, height} = front.getBoundingClientRect()
      return front.contains(document.elementFromPoint(right - 4, y + height / 2))
    })
  })
  expect(inFront).toEqual(Array(41).fill(true))
})

test.describe('on a phone', () => {
  test.use({hasTouch: true, isMobile: true})

  test('a book stays open on the shelf after the reader closed it: the touch that opened it leaves its cover shut', async ({page}) => {
    await page.emulateMedia({reducedMotion: 'reduce'})
    await page.goto('/andrew/')
    await book(page).tap()
    await onPage(page, 1)
    await page.goBack()
    await expect(book(page)).toBeFocused()
    await book(page).hover()
    await expect.poll(openShare(page)).toBeLessThan(0.02)
  })
})

test('a font or a library comes without its licence', async ({request}) => {
  const ofTheFont = await request.get('/licenses/alice.txt')
  expect(await ofTheFont.text()).toContain('SIL Open Font License, Version 1.1')
  const ofTheLibraries = await request.get('/licenses/libraries.txt')
  expect(await ofTheLibraries.text()).toMatch(/three[\s\S]*Permission is hereby granted/)
})

test('the address and the book part: Back while the book gets ready leaves the reader at the shelf', async ({page}) => {
  const letTheatreLoad = await holdTheatre(page)
  await page.goto('/andrew/', {waitUntil: 'domcontentloaded'})
  await book(page).click()
  await expect(page).toHaveURL('/andrew/mouse-and-bird/')
  await expect(book(page)).toHaveClass(/lit/)
  await page.goBack({waitUntil: 'commit'})
  await expect(page).toHaveURL('/andrew/')
  letTheatreLoad()
  await expect(page.locator('#stage canvas')).toHaveCount(1)
  await expect.poll(() => page.evaluate(() => window.voice!.paused)).toBe(true)
  await expect(book(page)).not.toHaveClass(/lit|flat/)
  await expect(page.locator('#stage')).toBeHidden()
})

test('a press is lost: Escape gives the shelf back before the book leaves it and while the book opens', async ({page}) => {
  const letTheatreLoad = await holdTheatre(page)
  await page.goto('/andrew/', {waitUntil: 'domcontentloaded'})
  await page.evaluate(() => {
    const bar = document.querySelector('#bar')!
    new MutationObserver(() => bar.classList.contains('on') && (window.tellings = 1)).observe(bar, {attributes: true})
  })
  await book(page).focus()
  await page.keyboard.press('Enter')
  await expect(book(page)).toHaveClass(/lit/)
  await page.keyboard.press('Escape')
  await expect.soft(page).toHaveURL('/andrew/')
  await expect.soft(book(page), 'the cover shuts at once').not.toHaveClass(/lit/)
  letTheatreLoad()
  await expect(page.locator('#stage canvas')).toHaveCount(1)
  await expect.poll(() => page.evaluate(() => window.voice!.paused)).toBe(true)
  await expect(book(page)).not.toHaveClass(/lit|flat/)
  await expect(page.locator('#stage')).toBeHidden()
  await expect(book(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#stage')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(book(page)).toBeFocused()
  await expect(page).toHaveURL('/andrew/')
  await expect(page.locator('body')).not.toHaveClass(/away/)
  expect(await page.evaluate(() => window.tellings), 'the book turned back before it told its first page').toBe(undefined)
})

test('a book opened by its own link has no way to the shelf, or sounds twice', async ({page}) => {
  const letTheatreLoad = await holdTheatre(page)
  await page.goto('/andrew/mouse-and-bird/', {waitUntil: 'domcontentloaded'})
  await book(page).click()
  await expect(book(page)).toHaveClass(/lit/)
  const plainPlayer = page.locator('audio')
  await plainPlayer.evaluate((audio: HTMLAudioElement) => audio.play())
  await sounds(page)
  letTheatreLoad()
  await onPage(page, 1)
  expect(await plainPlayer.evaluate((audio: HTMLAudioElement) => audio.paused)).toBe(true)
  await page.getByRole('button', {name: 'На полку'}).click()
  await expect(page).toHaveURL('/andrew/#mouse-and-bird')
  await expect(book(page)).toBeFocused()
})

test('the reader cannot turn the voice off: «Звук» leaves the recording playing without sound and shows the text, a second press brings the sound back, and a book opened again sounds', async ({
  page
}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  const sound = page.getByRole('button', {name: 'Звук'})
  await page.goto('/andrew/')
  await book(page).click()
  await onPage(page, 1)
  await sounds(page)
  await sound.click()
  await playsWithoutSound(page)
  await expect(page.locator('#sentence')).toBeVisible()
  await sound.click()
  await sounds(page)
  await sound.click()
  await page.getByRole('button', {name: 'На полку'}).click()
  await expect(book(page)).toBeFocused()
  await book(page).click()
  await onPage(page, 1)
  await sounds(page)
})

test('a tale without a voice says nothing: its recording does not load', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  const sound = page.getByRole('button', {name: 'Звук'})
  await page.route('**/voice/**', route => route.abort())
  await page.goto('/andrew/')
  await book(page).click()
  await onPage(page, 1)
  await expect(page.locator('#sentence')).toContainText('Добро пожаловать')
  await expect(page.getByText('Голос не загрузился. Сказка идёт с текстом на экране.')).toBeAttached()
  await expect(sound).toBeHidden()
  await page.unroute('**/voice/**')
  await page.getByRole('button', {name: 'Дальше'}).click()
  await onPage(page, 2)
  await sounds(page)
  await expect(sound).toBeVisible()
})

test('a figure has no picture: a pack of pictures that did not load, or not to its end, is asked for again at the next page', async ({
  page
}) => {
  const pack = /pictures-.*\.bin$/
  const answers = [
    (route: Route) => route.abort(),
    async (route: Route) => {
      const response = await route.fetch()
      const whole = await response.body()
      await route.fulfill({response, body: whole.subarray(0, whole.length / 2), headers: {'content-type': 'application/octet-stream'}})
    },
    (route: Route) => route.continue()
  ]
  let asked = 0
  await page.route(pack, route => answers[asked++]!(route))
  await page.goto('/andrew/')
  await book(page).click()
  await onPage(page, 1)
  await expect.poll(() => asked).toBe(2)
  await page.keyboard.press('ArrowRight')
  await onPage(page, 2)
  await expect.poll(() => asked).toBe(3)
  await page.keyboard.press('ArrowRight')
  await onPage(page, 3)
  expect(asked).toBe(3)
})

test('a browser that cannot draw the theatre gives no tale', async ({page}) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply: (target, canvas, [kind, ...rest]) => (String(kind).startsWith('webgl') ? null : Reflect.apply(target, canvas, [kind, ...rest]))
    })
  })
  await page.goto('/andrew/')
  await book(page).click()
  await expect(page).toHaveURL('/andrew/mouse-and-bird/#text')
  await expect(page.locator('#text p').first()).toBeVisible()
  await expect(page.getByText('Текст сказки')).toBeInViewport()
  await page.goto('/andrew/mouse-and-bird/')
  await expect(page.locator('#text p').first()).toBeHidden()
  await book(page).click()
  await expect(page.locator('#text p').first()).toBeVisible()
  await expect(page.locator('#text p').last()).toContainText('Текст дописал Claude Opus 5.6')
  await expect(page.locator('audio')).toBeVisible()
})

test('the open book is cut off: the cover comes out in front of the shelf', async ({page}) => {
  await page.goto('/andrew/')
  await book(page).hover()
  const cover = () =>
    book(page).evaluate(link => {
      const front = link.querySelector('.front')!.getBoundingClientRect()
      const whole = link.getBoundingClientRect()
      const lowest = document.elementFromPoint(front.right - 3, front.bottom - 3)
      return {below: front.bottom - whole.bottom, seen: link.contains(lowest)}
    })
  await expect.poll(openShare(page)).toBeGreaterThan(0.2)
  await expect.poll(async () => (await cover()).below).toBeGreaterThan(12)
  await expect.poll(async () => (await cover()).seen).toBe(true)
})
