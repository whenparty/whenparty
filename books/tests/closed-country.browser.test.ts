import {book, expect, expectAccessible, fileOfMovie, movie, tale, test} from './visitor.ts'

const isClosedIn = {US: true, DE: true, RE: true, XX: true, T1: true, none: true, AU: false, CH: false}
const signsOfMovie = {
  '/andrew/': 'new-sun',
  '/andrew/index.html': 'new-sun',
  '/andrew/new-sun/': '/movies/',
  '/andrew/new-sun/index.html': '/movies/'
}

test('a visitor from a country where the licence closes the cartoon learns why it is not shown and goes to the books', async ({
  context,
  extraHTTPHeaders,
  page
}) => {
  await context.setExtraHTTPHeaders({...extraHTTPHeaders, 'CF-IPCountry': 'US'})

  await test.step('the address of the cartoon says that this country does not get it, and meets WCAG 2.2 AA', async () => {
    await page.goto('/andrew/new-sun/')
    await expect(page.getByText('Этот мультик в вашей стране не показывается.')).toBeVisible()
    await expectAccessible(page, {'link-name': ['a[href$="andrew/"]']})
  })

  await test.step('its link leads to the shelf, which has the books and not the cartoon', async () => {
    await page.getByRole('link', {name: 'На полку с книжками'}).click()
    await expect(book(page)).toBeVisible()
    await expect(page.locator('#mouse-and-bird')).toBeVisible()
    await expect(movie(page)).toHaveCount(0)
  })
})

test('a viewer gets a movie where its licence forbids it, or loses the books: what nginx gives to each country', async ({
  request,
  browserName
}) => {
  test.skip(browserName !== 'chromium', 'nginx answers without a browser')

  for (const [visitor, [country, isClosed]] of Object.entries(isClosedIn).entries())
    await test.step(`${country} has ${isClosed ? 'only the books' : 'the cartoon too'}`, async () => {
      const headers = {'CF-Connecting-IP': `10.1.0.${visitor}`, 'CF-IPCountry': country}
      const pageAt = async (path: string): Promise<string> => (await request.get(path, {headers})).text()
      expect.soft((await request.get(fileOfMovie, {headers})).status(), `${fileOfMovie} in ${country}`).toBe(isClosed ? 404 : 200)
      for (const [path, sign] of Object.entries(signsOfMovie))
        expect.soft((await pageAt(path)).includes(sign), `${path} in ${country} has the cartoon`).toBe(!isClosed)
      expect.soft(await pageAt('/'), `the front page in ${country}`).toContain('href="/andrew/"')
      for (const address of [tale.address, '/andrew/mouse-and-bird/'])
        expect.soft(await pageAt('/andrew/'), `the shelf in ${country}`).toContain(`href="${address}"`)
      expect.soft((await request.get('/books-only/andrew/', {headers})).status(), `/books-only/ in ${country}`).toBe(404)
    })
})
