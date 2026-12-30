import {phrase} from '../src/translations/phrase.ts'
import {
  book,
  button,
  expect,
  expectAccessible,
  goNearEnd,
  isShut,
  movements,
  onPage,
  openShare,
  sounds,
  tale,
  test,
  theEnd,
  words
} from './visitor.ts'

const player = ['#back', '#sound', '#words', '#previous', '#next', '#pause']
const partOfTale = /\/(pictures|tale)-|\/voice\//
const onlyInApp = /worker|offline|save|^\/app\//

test('a reader with a mouse opens a book from the shelf, listens, stops it from outside the page and goes back and forward', async ({
  page,
  browserName
}) => {
  const asked = new Set<string>()
  const askedForApp: string[] = []
  page.on('request', request => {
    const {pathname} = new URL(request.url())
    if (partOfTale.test(pathname)) asked.add(pathname)
    if (onlyInApp.test(pathname)) askedForApp.push(pathname)
  })
  const voicePaused = () => page.evaluate(() => window.voice!.paused)

  await test.step('a press on the book loads its scenes, pictures and voice, and the voice is first heard on the first page', async () => {
    await page.goto('/andrew/')
    await book(page).click()
    await onPage(page, 1)
    await expect(page).toHaveURL(tale.address)
    await expect(page).toHaveTitle(tale.title)
    await sounds(page)
    expect(asked.size).toBe(3)
    expect(await page.evaluate(() => window.firstHeardOn)).toBe(phrase('pageOfTale', {page: 1, pages: tale.pages}))
    await expect(page.locator('#save'), 'only the app saves a tale').toHaveCount(0)
  })

  await test.step('the text follows the voice to the next page, and the open book meets WCAG 2.2 AA', async () => {
    const sentence = page.locator('#sentence')
    await button(page, 'text').click()
    await expect(sentence).toContainText(tale.firstWords)
    await expectAccessible(page, {
      'button-name': player,
      'target-size': player,
      'aria-allowed-attr': ['#stage', ...player.slice(1)],
      'aria-required-attr': ['#stage', '#news', '#bar'],
      'aria-valid-attr-value': ['#stage', ...player.slice(1)],
      'valid-lang': ['#stage']
    })
    await page.evaluate(() => {
      const panel = document.getElementById('sentence')!
      new MutationObserver(() => (panel.dataset.wentBlank ??= String(panel.hidden))).observe(panel, {attributeFilter: ['hidden']})
    })
    await button(page, 'next').click()
    await expect(button(page, 'next')).toHaveAttribute('aria-disabled', 'true')
    await onPage(page, 2)
    await expect(sentence).toContainText('Inside the house')
    await expect(sentence, 'the text stays while the page turns').not.toHaveAttribute('data-went-blank')
  })

  await test.step('“Pause” and a pause from outside the page stop everything that moves', async () => {
    await button(page, 'pause').click()
    await expect.poll(movements(page)).toBe(0)
    expect(await voicePaused()).toBe(true)
    const reached = await page.evaluate(() => window.voice!.currentTime)
    await button(page, 'listen').click()
    await expect.poll(movements(page)).toBeGreaterThan(0)
    await expect.poll(() => page.evaluate(() => window.voice!.currentTime)).toBeGreaterThan(reached)
    await page.evaluate(() => window.voice!.pause())
    await expect(button(page, 'listen')).toBeVisible()
    await expect.poll(movements(page)).toBe(0)
    await page.evaluate(() => void window.voice!.play().catch(() => {}))
    await expect(button(page, 'pause')).toBeVisible()
    await expect.poll(movements(page)).toBeGreaterThan(0)
  })

  await test.step('“Shelf” shuts the book and its voice, also for a play from outside the page', async () => {
    await button(page, 'sound').click()
    await button(page, 'toShelf').click()
    await expect(book(page)).toBeFocused()
    await expect(page).toHaveTitle('Andrew’s Books · When Party books')
    expect(await book(page).evaluate(link => link.matches(':focus-visible')), 'a press of the mouse shows no ring').toBe(false)
    await page.mouse.move(1, 1)
    await isShut(page)
    await page.evaluate(() => void window.voice!.play().catch(() => {}))
    await expect.poll(voicePaused).toBe(true)
  })

  await test.step('a reader who asks for less motion gets the book open at once, with its sound, and a ring after Escape', async () => {
    await page.emulateMedia({reducedMotion: 'reduce'})
    await page.evaluate(() =>
      new MutationObserver((_, watching) => {
        if (!document.querySelector('#stage:not([hidden])')) return
        watching.disconnect()
        document.documentElement.dataset.openedAtOnce = String(!!document.querySelector('#bar.on'))
      }).observe(document, {subtree: true, childList: true, attributes: true})
    )
    await page.keyboard.press('Enter')
    await onPage(page, 1)
    await expect(page.locator('html')).toHaveAttribute('data-opened-at-once', 'true')
    await sounds(page)
    await page.keyboard.press('Escape')
    await expect(book(page)).toBeFocused()
    expect(await book(page).evaluate(link => link.matches(':focus-visible'))).toBe(true)
    await isShut(page)
  })

  await test.step('Forward opens the book again, and its end meets WCAG 2.2 AA', async () => {
    await page.goForward()
    await onPage(page, 1)
    await sounds(page)
    await goNearEnd(page)
    await expect(theEnd(page)).toBeVisible()
    await expectAccessible(page, {'button-name': ['#back', '#again'], 'target-size': ['#back', '#again']})
  })

  await test.step('the page of the tale loads by its own address and meets WCAG 2.2 AA with its text open', async () => {
    await page.emulateMedia({reducedMotion: 'no-preference'})
    await page.setViewportSize({width: 1280, height: 800})
    asked.clear()
    await page.reload()
    await expect.poll(movements(page)).toBeGreaterThan(0)
    await expect(page.getByRole('button')).toHaveCount(0)
    await page.getByText(words.textOfTale).click()
    await expectAccessible(page, {
      'color-contrast': ['h1', 'summary', '#text > p:nth-child(2)'],
      'link-name': [tale.link],
      'summary-name': ['summary'],
      'target-size': [tale.link, 'summary'],
      'html-lang-valid': ['html'],
      'image-alt': ['.peek'],
      'document-title': ['html'],
      bypass: ['html']
    })
    const isPreload = (path: string): boolean => browserName === 'webkit' && path.startsWith('/voice/')
    expect(
      [...asked].filter(path => !isPreload(path)),
      'parts of the tale before a press'
    ).toEqual([])
    expect(askedForApp, 'files that only the app needs').toEqual([])
  })

  await test.step('on the page of the tale, the cover under the pointer opens in front of the shelf, and shuts in one swing in front of the pages', async () => {
    await book(page).hover()
    await expect.poll(openShare(page)).toBeGreaterThan(0.2)
    const cover = () =>
      book(page).evaluate(link => {
        const front = link.querySelector('.front')!.getBoundingClientRect()
        const lowest = document.elementFromPoint(front.right - 3, front.bottom - 3)
        return front.bottom - link.getBoundingClientRect().bottom > 12 && link.contains(lowest)
      })
    await expect.poll(cover, 'the lower corner of the cover hangs over the shelf').toBe(true)
    await page.mouse.move(1, 1)
    const inFront = await book(page).evaluate(link => {
      const front = link.querySelector('.front')!
      const swing = front.getAnimations().find(motion => motion instanceof CSSTransition)!
      swing.pause()
      const end = Number(swing.effect!.getComputedTiming().endTime)
      const seen = Array.from({length: 41}, (_, step) => {
        swing.currentTime = (end * step) / 41
        const {right, y, height} = front.getBoundingClientRect()
        return front.contains(document.elementFromPoint(right - 4, y + height / 2))
      })
      swing.finish()
      return seen
    })
    expect(inFront).toEqual(Array(41).fill(true))
    await isShut(page)
  })

  await test.step('Back leads from the page of the tale to the shelf', async () => {
    await page.goBack()
    await expect(page.getByRole('heading', {name: 'Andrew’s Books'})).toBeVisible()
  })
})
