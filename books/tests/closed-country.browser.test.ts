import {book, expect, expectAccessible, fileOfMovie, movie, sounds, tale, test, voiceOfMovie} from './visitor.ts'

const isClosedIn = {US: true, DE: true, RE: true, XX: false, T1: false, none: false, AU: false, CH: false}
const addressOfMovie = '/andrew/new-sun/'
const notShown = 'Мультик в вашей стране не показывается.'

test('a visitor from a country where the licence closes the cartoon finds its book on the shelf and gets its voice and its text', async ({
  context,
  extraHTTPHeaders,
  page
}) => {
  await context.setExtraHTTPHeaders({...extraHTTPHeaders, 'CF-IPCountry': 'US'})
  const askedForMovie: string[] = []
  page.on('request', request => request.url().includes('/movies/') && askedForMovie.push(request.url()))
  const seesWhyAndHowToListen = async () => {
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName), 'the focus').toBe('SUMMARY')
    for (const part of [page.getByText(notShown), page.locator('audio'), page.locator('#text p').first()])
      await expect(part).toBeInViewport({ratio: 1})
  }

  await test.step('the shelf has the book of the cartoon beside the others, and a press on it leads to the reason, the player and the text', async () => {
    await page.goto('/andrew/')
    await expect(book(page)).toBeVisible()
    await movie(page).click()
    await expect(page).toHaveURL(`${addressOfMovie}#text`)
    await seesWhyAndHowToListen()
    await expectAccessible(page, {'color-contrast': ['.not-shown', 'summary']})
  })

  await test.step('the player on the page tells the tale', async () => {
    await page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.play())
    await sounds(page)
  })

  await test.step('a press on the cover there keeps the voice and leads to the same place', async () => {
    await page.evaluate(() => scrollTo(0, 0))
    await movie(page).click()
    await seesWhyAndHowToListen()
    await expect(page.locator('#stage')).toBeHidden()
    await sounds(page)
  })

  await test.step('«На полку» leads back to the book on the shelf, and nothing has asked for the cartoon', async () => {
    await page.getByRole('link', {name: 'На полку'}).click()
    await expect(movie(page)).toBeFocused()
    expect(askedForMovie).toEqual([])
  })
})

test('a viewer gets a movie where its licence forbids it, or loses it or its voice elsewhere: what nginx gives to each country', async ({
  request,
  browserName
}) => {
  test.skip(browserName !== 'chromium', 'nginx answers without a browser')
  const shownAt = [addressOfMovie, `${addressOfMovie}index.html`]

  for (const [visitor, [country, isClosed]] of Object.entries(isClosedIn).entries())
    await test.step(`${country} has the ${isClosed ? 'voice and the text of the cartoon' : 'cartoon'}`, async () => {
      const headers = {'CF-Connecting-IP': `10.1.0.${visitor}`, 'CF-IPCountry': country}
      const statusOf = async (path: string): Promise<number> => (await request.get(path, {headers})).status()
      const pageAt = async (path: string): Promise<string> => (await request.get(path, {headers})).text()
      expect.soft(await statusOf(fileOfMovie), `${fileOfMovie} in ${country}`).toBe(isClosed ? 404 : 200)
      expect.soft(await statusOf(voiceOfMovie), `${voiceOfMovie} in ${country}`).toBe(200)
      for (const path of ['/andrew/', '/andrew/index.html', ...shownAt])
        expect.soft((await pageAt(path)).includes('/movies/'), `${path} in ${country} asks for the cartoon`).toBe(!isClosed)
      for (const path of shownAt)
        expect.soft((await pageAt(path)).includes(notShown), `${path} in ${country} says that it is closed`).toBe(isClosed)
      for (const address of [tale.address, '/andrew/mouse-and-bird/', addressOfMovie])
        expect.soft(await pageAt('/andrew/'), `the shelf in ${country}`).toContain(`href="${address}"`)
      expect.soft(await statusOf('/movies-closed/andrew/'), `/movies-closed/ in ${country}`).toBe(404)
    })
})
