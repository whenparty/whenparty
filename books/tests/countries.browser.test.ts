import {book, expect, expectAccessible, test} from './visitor.ts'

const film = '/films/new-sun.'

for (const {country, closed} of [
  {country: 'US', closed: true},
  {country: 'DE', closed: true},
  {country: 'RE', closed: true},
  {country: 'XX', closed: true},
  {country: 'T1', closed: true},
  {country: 'none', closed: true},
  {country: 'AU', closed: false},
  {country: 'CH', closed: false}
])
  test(`a viewer gets a film where its licence forbids it, or loses the books: ${country} ${closed ? 'has only books' : 'has the film'}`, async ({
    request
  }) => {
    const address = /\/films\/new-sun\.[0-9a-f]{8}\.mp4/.exec(await (await request.get('/andrew/')).text())![0]
    const headers = {'CF-IPCountry': country}
    expect((await request.get(address, {headers})).status()).toBe(closed ? 404 : 200)
    for (const path of ['/andrew/', '/andrew/index.html', '/andrew/new-sun/', '/andrew/new-sun/index.html'])
      expect((await (await request.get(path, {headers})).text()).includes(film), path).toBe(!closed)
    expect(await (await request.get('/', {headers})).text()).toContain(closed ? 'The first one is out' : 'Two are out')
    expect(await (await request.get('/andrew/', {headers})).text()).toContain('mouse-and-bird.')
    expect((await request.get('/books-only/andrew/', {headers})).status()).toBe(404)
  })

test('a viewer loses the books: the address of a film in a closed country says why it is not shown and leads to the shelf', async ({
  context,
  page
}) => {
  await context.route('**/*', route => route.continue({headers: {...route.request().headers(), 'cf-ipcountry': 'US'}}))
  await page.goto('/andrew/new-sun/')
  await expect(page.getByText('Этот мультик в вашей стране не показывается.')).toBeVisible()
  await expectAccessible(page, {'link-name': ['a[href$="andrew/"]']})
  await page.getByRole('link', {name: 'На полку с книжками'}).click()
  await expect(book(page)).toBeVisible()
  await expect(page.locator('.book')).toHaveCount(1)
})
