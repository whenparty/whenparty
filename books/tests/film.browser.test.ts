import type {Page} from '@playwright/test'
import {installed, openBook, save, test as appTest} from './app.ts'
import {book, type Box, expect, expectAccessible, holdTheatre, onPage, overlap, sounds, tabTo, test} from './visitor.ts'

const films = '**/films/*.mp4'
const film = (page: Page) => page.getByRole('link', {name: 'Мышонок и новое солнце'})
const slider = (page: Page) => page.getByRole('slider', {name: 'Место в сказке'})
const button = (page: Page, name: string) => page.getByRole('button', {name, exact: true})
const picture = (page: Page) => page.locator('#stage video')
const text = (page: Page) => page.locator('#text-of-film')
const boxOf = async (page: Page, selector: string): Promise<Box> => (await page.locator(selector).boundingBox())!
const isQuiet = (page: Page) => expect.poll(() => page.evaluate(() => window.voice!.paused)).toBe(true)

const openFilm = async (page: Page): Promise<void> => {
  await page.goto('/andrew/')
  await film(page).click()
  await sounds(page)
}

test('a reader without a mouse gets stuck: from the shelf into the film, to another place, through its text and back to the shelf', async ({
  page
}) => {
  await page.goto('/andrew/')
  await tabTo(page, '#new-sun')
  await page.keyboard.press('Enter')
  await sounds(page)
  await expect(page).toHaveURL('/andrew/new-sun/')
  await tabTo(page, '#seek', 'Shift+Tab')
  await page.keyboard.press('Space')
  await isQuiet(page)
  const before = Number(await slider(page).inputValue())
  await page.keyboard.press('ArrowRight')
  const moved = async () => Number(await slider(page).inputValue()) - before
  await expect.poll(moved, 'one press of an arrow moves the film once').toBeGreaterThanOrEqual(5)
  expect(await moved(), 'the slider shows whole seconds').toBeLessThanOrEqual(6)
  await page.keyboard.press('Space')
  await sounds(page)
  await tabTo(page, '#words', 'Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(text(page).locator('.spoken')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/andrew/')
  await expect(film(page)).toBeFocused()
  await isQuiet(page)
  expect(await page.evaluate(() => window.focusLosses)).toEqual([])
  await page.keyboard.press('Enter')
  await sounds(page)
  await expect(page.locator('#stage'), 'the film opens a second time').toBeVisible()
})

test('a press is lost: a press on the picture stops the film and starts it, and the slider takes the voice along', async ({page}) => {
  await openFilm(page)
  await picture(page).click()
  await isQuiet(page)
  await expect(button(page, 'Слушать')).toBeVisible()
  await picture(page).click()
  await sounds(page)
  const line = await boxOf(page, '#seek')
  await page.mouse.click(line.x + line.width / 2, line.y + line.height / 2)
  await expect.poll(() => page.evaluate(() => window.voice!.currentTime)).toBeGreaterThan(330)
  await sounds(page)
  expect(await page.evaluate(() => window.voice!.currentTime)).toBeLessThan(400)
})

test('the picture stays behind: the slider moves it while the film is paused, and the film goes on from there', async ({page}) => {
  await openFilm(page)
  await button(page, 'Пауза').click()
  await isQuiet(page)
  const place = Number(await slider(page).inputValue()) + 5
  await slider(page).focus()
  await page.keyboard.press('ArrowRight')
  await expect(slider(page)).toHaveValue(String(place))
  const behind = () => picture(page).evaluate((video, place) => Math.abs((video as HTMLVideoElement).currentTime - place), place)
  await expect.poll(behind).toBeLessThan(1.5)
  await button(page, 'Слушать').click()
  await sounds(page)
  expect(Math.abs((await page.evaluate(() => window.voice!.currentTime)) - place)).toBeLessThan(5)
})

test('the tale gets stuck: a film that does not load leads at once to the text of the tale', async ({page}) => {
  await page.route(films, route => route.abort())
  await page.goto('/andrew/')
  await film(page).click()
  await expect(page).toHaveURL('/andrew/new-sun/#text', {timeout: 4000})
  await expect(page.locator('#text p').first()).toBeVisible()
})

test('the tale gets stuck: a film that sends nothing leads to its text after 8 s, and the next press asks for it again', async ({page}) => {
  await page.route(films, () => {})
  await page.clock.install()
  await page.goto('/andrew/new-sun/')
  await film(page).click()
  await page.clock.fastForward(8000)
  await expect(page.locator('#text p').first()).toBeVisible()
  await page.unroute(films)
  await film(page).click()
  await sounds(page)
})

test('a press is lost: another book opens at once while a film that the reader left and pressed again sends nothing', async ({page}) => {
  await page.route(films, () => {})
  await page.goto('/andrew/')
  await film(page).click()
  await expect(page).toHaveURL('/andrew/new-sun/')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/andrew/')
  const load = () => picture(page).evaluate(video => (video as HTMLVideoElement).networkState)
  await expect.poll(load, 'the browser loads the film no more').toBe(0)
  await film(page).click()
  await expect(page).toHaveURL('/andrew/new-sun/')
  await book(page).click()
  await expect(page).toHaveURL('/andrew/mouse-and-bird/')
  await expect(page.locator('#stage')).toBeVisible({timeout: 4000})
  await onPage(page, 1)
  await page.goBack()
  await expect(page).toHaveURL('/andrew/')
  await expect(book(page)).toBeFocused()
})

test('a page breaks WCAG 2.2 AA: the open film with its text', async ({page}) => {
  await openFilm(page)
  await button(page, 'Текст').click()
  await expect(text(page).locator('.spoken')).toBeVisible()
  await expectAccessible(page, {
    'button-name': ['#words'],
    label: ['#seek']
  })
})

for (const {name, viewport} of [
  {name: 'on an upright phone', viewport: {width: 320, height: 568}},
  {name: 'on a phone on its side', viewport: {width: 740, height: 360}},
  {name: 'on a computer', viewport: {width: 1280, height: 720}}
])
  test(`the text covers the open film: ${name} the text and the slider stand clear of every button and of the picture’s own place`, async ({
    page
  }) => {
    await page.setViewportSize(viewport)
    await openFilm(page)
    await button(page, 'Текст').click()
    await expect(text(page)).toBeVisible()
    const words = await boxOf(page, '#text-of-film')
    for (const other of ['#stage video', '#reel', '#pause', '#sound', '#words', '#back']) {
      const box = await boxOf(page, other)
      expect.soft(overlap(words, box), `${other} and the text`).toBe(false)
      expect.soft(box.x >= 0 && box.x + box.width <= viewport.width, `${other} is on the screen`).toBe(true)
    }
    expect.soft(overlap(await boxOf(page, '#reel'), await boxOf(page, '#pause'))).toBe(false)
    expect.soft(words.height).toBeGreaterThan(100)
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
  })

test('the open film is cut off or stretched: it keeps its shape, whole and in the middle of a wide and of a narrow window', async ({
  page
}) => {
  await page.setViewportSize({width: 1280, height: 720})
  await openFilm(page)
  const place = async () => {
    const {x, y, width, height} = await boxOf(page, '#stage video')
    return [x, y, width, height].map(Math.round)
  }
  await expect.poll(place).toEqual([0, 8, 1280, 704])
  await page.setViewportSize({width: 900, height: 352})
  await expect.poll(place).toEqual([130, 0, 640, 352])
  await page.setViewportSize({width: 640, height: 900})
  await expect.poll(place).toEqual([0, 274, 640, 352])
  await button(page, 'Текст').click()
  await expect.poll(place).toEqual([0, 72, 640, 352])
})

test('a press is lost: the film opens at once after a reader went back from a book that still loads, and the late book changes nothing', async ({
  page
}) => {
  const letTheatreLoad = await holdTheatre(page)
  await page.goto('/andrew/', {waitUntil: 'domcontentloaded'})
  await book(page).click()
  await expect(page).toHaveURL('/andrew/mouse-and-bird/')
  await page.goBack({waitUntil: 'commit'})
  await expect(page).toHaveURL('/andrew/')
  await film(page).click()
  await expect(page).toHaveURL('/andrew/new-sun/')
  await sounds(page)
  const theatre = page.waitForResponse('**/theatre-*.js')
  letTheatreLoad()
  await theatre
  await expect(page.locator('#stage canvas')).toHaveCount(0)
  await sounds(page)
  await page.keyboard.press('Escape')
  await expect(book(page)).not.toHaveClass(/lit|flat/)
  await expect(page).toHaveURL('/andrew/')
  await expect(page.locator('#stage')).toBeHidden()
})

test('a page is heavy before a press: the shelf asks for nothing of the film', async ({page}) => {
  const asked: string[] = []
  page.on('request', request => asked.push(new URL(request.url()).pathname))
  await page.goto('/andrew/')
  expect(asked.filter(path => /^\/films\//.test(path))).toEqual([])
  await film(page).click()
  await sounds(page)
  expect(asked.some(path => path.startsWith('/films/'))).toBe(true)
})

test('an old film stays in a cache: nginx sends a part of it, lets browsers keep it for a year and Cloudflare not at all, and answers for nothing else in its folder', async ({
  page,
  request
}) => {
  await page.goto('/andrew/')
  const address = (await film(page).getAttribute('data-voice'))!
  const part = await request.get(address, {headers: {range: 'bytes=100-199'}})
  const {'cache-control': kept, 'cdn-cache-control': keptByCloudflare, 'content-type': type} = part.headers()
  expect([part.status(), (await part.body()).length, type]).toEqual([206, 100, 'video/mp4'])
  expect([kept, keptByCloudflare]).toEqual(['public, max-age=31536000, immutable', 'no-store'])
  for (const path of [`${address}?v=1`, address.replace('.mp4', '.mp3'), '/films/', '/films'])
    expect((await request.get(path)).status(), path).toBe(404)
})

appTest(
  'the app promises a film that it cannot save: «Сохранить» stands in a book and not in a film, a film without a network leads to its text, and the shelf of the app then has only books',
  async ({startApp, network}) => {
    const page = await startApp()
    await installed(page)
    await openBook(page)
    await expect(save(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL('/andrew/')
    await expect(page.locator('#stage')).toBeHidden()
    await film(page).click()
    await sounds(page)
    await expect(save(page)).toBeHidden()
    await page.close()

    const online = await startApp()
    await expect(film(online)).toBeVisible()
    network.lead('nothing')
    await film(online).click()
    await expect(online).toHaveURL('/andrew/new-sun/#text')
    await expect(online.locator('#text p').first()).toBeVisible()
    await online.close()

    const offline = await startApp()
    await expect(book(offline)).toBeVisible()
    await expect(film(offline)).toHaveCount(0)
  }
)
