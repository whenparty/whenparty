import {type Page} from '@playwright/test'
import {book, button, expect, expectAccessible, fileOfMovie, movie, overlap, sounds, tale, test, voiceOfMovie, words} from './visitor.ts'

const isClosedIn = {US: true, DE: true, RE: true, XX: false, T1: false, none: false, AU: false, CH: false}
const addressOfMovie = '/andrew/new-sun/'
const startOfReason = 'Мультик оживила нейросеть'
const reason = (page: Page) => page.locator('#closed-movie').getByText(startOfReason)
const text = (page: Page) => page.locator('#text-of-movie')
const boxOf = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!

test('a visitor from a country where the licence closes the cartoon presses its book and gets the reason, the voice and the text in its place', async ({
  context,
  extraHTTPHeaders,
  page
}) => {
  await context.setExtraHTTPHeaders({...extraHTTPHeaders, 'CF-IPCountry': 'US'})
  const askedForMovie: string[] = []
  page.on('request', request => request.url().includes('/movies/') && askedForMovie.push(request.url()))
  let loads = 0
  page.on('load', () => loads++)
  const isBackAtShelf = async () => {
    await expect(page).toHaveURL('/andrew/')
    await expect(page.locator('#stage')).toBeHidden()
    await expect(movie(page)).toBeFocused()
    expect(await page.evaluate(() => window.voice!.paused), 'the voice stops').toBe(true)
  }

  await test.step('a press on the book, which stands beside the others, opens the reason and the text on the same page, and the voice tells the tale', async () => {
    await page.goto('/andrew/')
    await expect(book(page)).toBeVisible()
    await movie(page).click()
    await expect(page).toHaveURL(addressOfMovie)
    await sounds(page)
    await expect(button(page, 'pause')).toBeInViewport({ratio: 1})
    await expect(reason(page)).toBeInViewport({ratio: 1})
    await expect(text(page).locator('.spoken')).toBeInViewport({ratio: 1})
    expect(await page.evaluate(() => new URL(window.voice!.currentSrc).pathname)).toBe(voiceOfMovie)
    expect(loads, 'the page is not loaded again').toBe(1)
  })

  const firstSentence = await text(page).locator('.spoken').textContent()

  await test.step('the slider moves the voice, and the text shows the sentence that it says', async () => {
    await page.getByRole('slider', {name: words.placeInTale}).fill('350')
    await expect.poll(() => page.evaluate(() => window.voice!.currentTime)).toBeGreaterThan(350)
    await sounds(page)
    await expect(text(page).locator('.spoken')).not.toHaveText(firstSentence!)
    await expectAccessible(page, {'button-name': ['#words'], label: ['#seek']})
  })

  for (const {screen, width, height} of [
    {screen: 'an upright phone', width: 320, height: 568},
    {screen: 'a phone on its side', width: 740, height: 360},
    {screen: 'a computer', width: 1280, height: 720}
  ])
    await test.step(`on ${screen} the reason stands whole in its picture, clear of the buttons and of the text`, async () => {
      await page.setViewportSize({width, height})
      const place = await boxOf(page, '#closed-movie > p')
      const {x, y, ...size} = await boxOf(page, '#closed-movie')
      const isInside = place.x >= x && place.y >= y && place.x + place.width <= x + size.width && place.y + place.height <= y + size.height
      expect.soft(isInside, `the reason is whole on ${screen}`).toBe(true)
      for (const other of ['#text-of-movie', '#reel', '#pause', '#sound', '#words', '#back'])
        expect.soft(overlap(place, await boxOf(page, other)), `${other} lies on the reason on ${screen}`).toBe(false)
    })

  await test.step('Escape, the Back button and «На полку» lead back to the book on the same page', async () => {
    await page.keyboard.press('Escape')
    await isBackAtShelf()
    await page.emulateMedia({reducedMotion: 'reduce'})
    for (const leave of [() => page.goBack(), () => button(page, 'toShelf').click()]) {
      await movie(page).click()
      await sounds(page)
      for (const part of [reason(page), text(page)]) await expect(part).toBeInViewport({ratio: 1})
      await leave()
      await isBackAtShelf()
    }
    expect(loads, 'the page is not loaded again').toBe(1)
  })

  await test.step('the page of the tale says the same reason beside its player and its text, and the player tells the tale', async () => {
    await page.goto(addressOfMovie)
    for (const part of [page.locator('.not-shown', {hasText: startOfReason}), page.locator('#text p').first()])
      await expect(part).toBeVisible()
    await expectAccessible(page, {'color-contrast': ['.not-shown', 'summary']})
    await page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.play())
    await sounds(page)
  })

  await test.step('a press on the cover there opens the reason in place, with one voice, and «На полку» leads to the book on the shelf', async () => {
    await movie(page).click()
    await expect(reason(page)).toBeInViewport({ratio: 1})
    await expect.poll(() => page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.paused), 'the player is quiet').toBe(true)
    await sounds(page)
    expect(loads, 'the page is not loaded again').toBe(2)
    await button(page, 'toShelf').click()
    await expect(page).toHaveURL('/andrew/#new-sun')
    await expect(movie(page)).toBeFocused()
    expect(askedForMovie).toEqual([])
  })
})

test('a viewer gets a movie where its licence forbids it, or loses it or its voice elsewhere: what nginx gives to each country', async ({
  request,
  browserName
}) => {
  test.skip(browserName !== 'chromium', 'nginx answers without a browser')
  const shownAt = ['/andrew/', '/andrew/index.html', addressOfMovie, `${addressOfMovie}index.html`]

  for (const [visitor, [country, isClosed]] of Object.entries(isClosedIn).entries())
    await test.step(`${country} has the ${isClosed ? 'voice and the text of the cartoon' : 'cartoon'}`, async () => {
      const headers = {'CF-Connecting-IP': `10.1.0.${visitor}`, 'CF-IPCountry': country}
      const statusOf = async (path: string): Promise<number> => (await request.get(path, {headers})).status()
      const pageAt = async (path: string): Promise<string> => (await request.get(path, {headers})).text()
      expect.soft(await statusOf(fileOfMovie), `${fileOfMovie} in ${country}`).toBe(isClosed ? 404 : 200)
      expect.soft(await statusOf(voiceOfMovie), `${voiceOfMovie} in ${country}`).toBe(200)
      for (const path of shownAt) {
        const shown = await pageAt(path)
        expect.soft(shown.includes('/movies/'), `${path} in ${country} asks for the cartoon`).toBe(!isClosed)
        expect.soft(shown.includes(startOfReason), `${path} in ${country} says that it is closed`).toBe(isClosed)
      }
      for (const address of [tale.address, '/andrew/mouse-and-bird/', addressOfMovie])
        expect.soft(await pageAt('/andrew/'), `the shelf in ${country}`).toContain(`href="${address}"`)
      expect.soft(await statusOf('/movies-closed/andrew/'), `/movies-closed/ in ${country}`).toBe(404)
    })
})
