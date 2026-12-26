import type {Page, Route} from '@playwright/test'
import {book, button, expect, holdTheatre, onPage, sounds, tale, test, words} from './visitor.ts'

declare global {
  interface Window {
    tellings?: number
  }
}

const recordings = '**/voice/**'
const pack = /pictures-.*\.bin$/

const refuseWebGL = (): void => {
  HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
    apply: (target, canvas, [kind, ...rest]) => (String(kind).startsWith('webgl') ? null : Reflect.apply(target, canvas, [kind, ...rest]))
  })
}
const countTellings = (): void => {
  const bar = document.querySelector('#bar')!
  new MutationObserver(() => bar.classList.contains('on') && (window.tellings = 1)).observe(bar, {attributes: true})
}
const isAtRest = async (page: Page): Promise<void> => {
  await expect(page).toHaveURL('/andrew/')
  await expect(page.locator('.book.lit, .book.flat, .book.gone')).toHaveCount(0)
  await expect(page.locator('#stage')).toBeHidden()
}

test('a reader opens a book by its own link: its recording plays until the book opens, and «На полку» leads to the shelf', async ({
  page
}) => {
  const letTheatreLoad = await holdTheatre(page)
  await page.goto(tale.address, {waitUntil: 'domcontentloaded'})
  await book(page).click()
  await expect(book(page)).toHaveClass(/lit/)
  const plainPlayer = page.locator('audio')
  await plainPlayer.evaluate((audio: HTMLAudioElement) => audio.play())
  await sounds(page)
  letTheatreLoad()
  await onPage(page, 1)
  expect(await plainPlayer.evaluate((audio: HTMLAudioElement) => audio.paused), 'the tale does not sound twice').toBe(true)
  await button(page, 'toShelf').click()
  await expect(page).toHaveURL(`/andrew/${tale.link}`)
  await expect(book(page)).toBeFocused()
})

test('a reader who changes their mind while a book gets ready stays at the shelf', async ({page}) => {
  await test.step('Back, Escape and a press on «Слушать без интернета» each give up a book that gets ready', async () => {
    const letTheatreLoad = await holdTheatre(page)
    await page.goto('/andrew/', {waitUntil: 'domcontentloaded'})
    await page.evaluate(countTellings)
    await book(page).click()
    await expect(page).toHaveURL(tale.address)
    await expect(book(page)).toHaveClass(/lit/)
    await page.goBack({waitUntil: 'commit'})
    await isAtRest(page)
    await book(page).press('Enter')
    await expect(book(page)).toHaveClass(/lit/)
    await page.keyboard.press('Escape')
    await isAtRest(page)
    await book(page).click()
    await expect(book(page)).toHaveClass(/lit/)
    await button(page, 'listenOffline').click()
    await expect(page.getByRole('dialog', {name: words.listenOffline})).toBeVisible()
    await isAtRest(page)
    letTheatreLoad()
    await expect(page.locator('#stage canvas')).toHaveCount(1)
    await expect.poll(() => page.evaluate(() => window.voice!.paused)).toBe(true)
    await isAtRest(page)
    await button(page, 'understood').click()
    await expect(button(page, 'listenOffline')).toBeFocused()
  })

  await test.step('Escape turns back a book that is still opening', async () => {
    await book(page).press('Enter')
    await expect(page.locator('#stage')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(book(page)).toBeFocused()
    await isAtRest(page)
    await expect(page.locator('body')).not.toHaveClass(/away/)
    expect(await page.evaluate(() => window.tellings), 'the book turned back before it told its first page').toBe(undefined)
  })
})

test('a reader gets the tale also when its voice, its pictures or the theatre do not work', async ({page}) => {
  await test.step('without its voice and its pictures the tale goes on with its text, and the next page asks for both again', async () => {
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
    await page.route(recordings, route => route.abort())
    await page.goto('/andrew/')
    await book(page).click()
    await onPage(page, 1)
    await expect(page.locator('#sentence')).toContainText(tale.firstWords)
    await expect(page.getByText(words.noVoice)).toBeAttached()
    await expect(button(page, 'sound')).toBeHidden()
    await expect.poll(() => asked, 'the pack is asked for at the press and on the first page').toBe(2)
    await page.unroute(recordings)
    await button(page, 'next').click()
    await onPage(page, 2)
    await sounds(page)
    await expect(button(page, 'sound')).toBeVisible()
    await expect.poll(() => asked).toBe(3)
    await page.keyboard.press('ArrowRight')
    await onPage(page, 3)
    expect(asked, 'a whole pack is asked for once').toBe(3)
    await page.unroute(pack)
  })

  await test.step('a browser that cannot draw leads from the shelf to the text of the tale', async () => {
    await page.goto('/andrew/')
    await page.evaluate(refuseWebGL)
    await book(page).click()
    await expect(page).toHaveURL(`${tale.address}#text`)
    await expect(page.locator('#text p').first()).toBeVisible()
    await expect(page.getByText(words.textOfTale)).toBeInViewport()
  })

  await test.step('a browser that cannot draw opens the text on the page of the tale', async () => {
    await page.goto(tale.address)
    await page.evaluate(refuseWebGL)
    await expect(page.locator('#text p').first()).toBeHidden()
    await book(page).click()
    await expect(page.locator('#text p').first()).toBeVisible()
    await expect(page.locator('#text p').last()).toContainText(tale.credits)
    await expect(page.locator('audio')).toBeVisible()
    await page.route(recordings, route => route.abort())
    await page.evaluate(async () => {
      dispatchEvent(new Event('online'))
      for (let turn = 0; turn < 3; turn++) await fetch('/voice/', {cache: 'no-store'}).catch(() => {})
    })
    await expect(page.locator('audio'), 'only the app takes the player away without a network').toBeVisible()
    await expect(page.getByRole('status')).toHaveText('')
    await page.unroute(recordings)
  })

  await test.step('the text opens and takes the focus before the page has loaded, and the focus then stays where the reader moves it', async () => {
    let release = (): void => {}
    const released = new Promise<void>(resolve => (release = resolve))
    await page.route('**/mouse_sleep-*.webp', async route => {
      await released
      await route.continue()
    })
    await page.goto('about:blank')
    await page.goto(`${tale.address}#text`, {waitUntil: 'commit'})
    await expect(page.locator('#text p').first()).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('SUMMARY')
    expect(await page.evaluate(() => document.readyState)).toBe('interactive')
    await page.locator(tale.link).focus()
    release()
    await page.waitForLoadState('load')
    await expect(book(page)).toBeFocused()
  })
})
