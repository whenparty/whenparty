import type {Page} from '@playwright/test'
import {installed, openBook, save, test as testOfApp} from './app.ts'
import {
  book,
  type Box,
  button,
  expect,
  expectAccessible,
  fileOfMovie,
  movie,
  holdTheatre,
  onPage,
  overlap,
  sounds,
  tabTo,
  tale,
  test,
  words
} from './visitor.ts'

const files = '**/movies/*.mp4'
const address = '/andrew/new-sun/'
const slider = (page: Page) => page.getByRole('slider', {name: words.placeInTale})
const picture = (page: Page) => page.locator('#stage video')
const text = (page: Page) => page.locator('#text-of-movie')
const textOnItsPage = (page: Page) => page.locator('#text p').first()
const boxOf = async (page: Page, selector: string): Promise<Box> => (await page.locator(selector).boundingBox())!
const isQuiet = (page: Page) => expect.poll(() => page.evaluate(() => window.voice!.paused), 'the movie stands').toBe(true)

test('a reader watches the cartoon without a mouse and then with one, moves it, reads its text and opens it again', async ({page}) => {
  const asked: string[] = []
  page.on('request', request => asked.push(new URL(request.url()).pathname))
  const second = () => page.evaluate(() => window.voice!.currentTime)
  const secondOnSlider = async () => Number(await slider(page).inputValue())
  const pressLineAt = async (share: number): Promise<void> => {
    const line = await boxOf(page, '#seek')
    await page.mouse.click(line.x + line.width * share, line.y + line.height / 2)
  }
  const pictureFollowsSlider = async (): Promise<number> => {
    const place = await secondOnSlider()
    const behind = () => picture(page).evaluate((video, place) => Math.abs((video as HTMLVideoElement).currentTime - place), place)
    await expect.poll(behind, 'the picture of a paused movie follows the slider').toBeLessThan(1.5)
    return place
  }
  const goesOnFrom = async (place: number): Promise<void> => {
    await sounds(page)
    expect(Math.abs((await second()) - place), 'the movie goes on from its place on the slider').toBeLessThan(5)
  }

  await test.step('the shelf asks for nothing of the movie before the press, and Enter opens the movie', async () => {
    await page.goto('/andrew/')
    await tabTo(page, '#new-sun')
    expect(asked.filter(path => path.startsWith('/movies/'))).toEqual([])
    await page.keyboard.press('Enter')
    await sounds(page)
    await expect(page).toHaveURL(address)
    expect(asked.some(path => path.startsWith('/movies/'))).toBe(true)
  })

  await test.step('Space on the slider stops the movie, an arrow moves it by 5 s, and Space lets it go on from there', async () => {
    await tabTo(page, '#seek', 'Shift+Tab')
    await page.keyboard.press('Space')
    await isQuiet(page)
    const before = await secondOnSlider()
    await page.keyboard.press('ArrowRight')
    const moved = async () => (await secondOnSlider()) - before
    await expect.poll(moved, 'one press of an arrow moves the movie once').toBeGreaterThanOrEqual(5)
    expect(await moved(), 'the slider shows whole seconds').toBeLessThanOrEqual(6)
    const place = await pictureFollowsSlider()
    await page.keyboard.press('Space')
    await goesOnFrom(place)
  })

  await test.step('the keyboard shows the text of the movie, and the open movie meets WCAG 2.2 AA', async () => {
    await tabTo(page, '#words', 'Shift+Tab')
    await page.keyboard.press('Enter')
    await expect(text(page).locator('.spoken')).toBeVisible()
    await expectAccessible(page, {'button-name': ['#words'], label: ['#seek']})
  })

  await test.step('Escape gives the shelf back, with the focus lost 0 times, and Enter opens the movie a second time', async () => {
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL('/andrew/')
    await expect(movie(page)).toBeFocused()
    await isQuiet(page)
    expect(await page.evaluate(() => window.focusLosses)).toEqual([])
    await expect(picture(page), 'the picture is put away').toHaveAttribute('hidden')
    await page.keyboard.press('Enter')
    await sounds(page)
    await expect(page.locator('#stage')).toBeVisible()
  })

  await test.step('a press on the picture stops the movie, and the next one lets it go on', async () => {
    await picture(page).click()
    await isQuiet(page)
    await picture(page).click()
    await sounds(page)
  })

  await test.step('a press on the line of the slider takes the movie along, also while it is paused', async () => {
    await pressLineAt(1 / 2)
    await expect.poll(second).toBeGreaterThan(330)
    await sounds(page)
    expect(await second()).toBeLessThan(400)
    await button(page, 'pause').click()
    await isQuiet(page)
    await pressLineAt(1 / 4)
    await expect.poll(secondOnSlider).toBeLessThan(200)
    const place = await pictureFollowsSlider()
    expect(place).toBeGreaterThan(150)
    await isQuiet(page)
    await button(page, 'listen').click()
    await goesOnFrom(place)
  })

  await test.step('the picture keeps its shape, whole and in the middle of a wide and of a narrow window', async () => {
    const place = async () => {
      const {x, y, width, height} = await boxOf(page, '#stage video')
      return [x, y, width, height].map(Math.round)
    }
    await button(page, 'text').click()
    await expect(text(page)).toBeHidden()
    await page.setViewportSize({width: 1280, height: 720})
    await expect.poll(place).toEqual([0, 8, 1280, 704])
    await page.setViewportSize({width: 900, height: 352})
    await expect.poll(place).toEqual([130, 0, 640, 352])
    await page.setViewportSize({width: 640, height: 900})
    await expect.poll(place).toEqual([0, 274, 640, 352])
    await button(page, 'text').click()
    await expect.poll(place, 'the text stands under the picture').toEqual([0, 72, 640, 352])
  })
})

test('a reader with a phone, upright and on its side, and one at a computer open the cartoon with its text whole on the screen', async ({
  page
}) => {
  for (const {screen, width, height} of [
    {screen: 'an upright phone', width: 320, height: 568},
    {screen: 'a phone on its side', width: 740, height: 360},
    {screen: 'a computer', width: 1280, height: 720}
  ])
    await test.step(`on ${screen} the text and the slider stand clear of every button and of the picture`, async () => {
      await page.setViewportSize({width, height})
      await page.goto('/andrew/')
      await movie(page).click()
      await sounds(page)
      await button(page, 'text').click()
      await expect(text(page)).toBeVisible()
      const isWhole = ({x, y, ...size}: Box): boolean => x >= 0 && y >= 0 && x + size.width <= width && y + size.height <= height
      const place = await boxOf(page, '#text-of-movie')
      expect.soft(isWhole(place), `the text is whole on ${screen}`).toBe(true)
      for (const other of ['#stage video', '#reel', '#pause', '#sound', '#words', '#back']) {
        const box = await boxOf(page, other)
        expect.soft(overlap(place, box), `${other} lies on the text on ${screen}`).toBe(false)
        expect.soft(isWhole(box), `${other} is whole on ${screen}`).toBe(true)
      }
      expect.soft(overlap(await boxOf(page, '#reel'), await boxOf(page, '#pause')), `«Пауза» lies on the slider on ${screen}`).toBe(false)
      expect.soft(place.height, `the height of the text on ${screen}`).toBeGreaterThan(100)
    })
})

test('a reader who does not get the cartoon, or goes from it to a book and back, is never stuck', async ({page}) => {
  await test.step('the movie opens at once after a book that still loads, and the late book changes nothing', async () => {
    const letTheatreLoad = await holdTheatre(page)
    await page.goto('/andrew/', {waitUntil: 'domcontentloaded'})
    await book(page).click()
    await expect(page).toHaveURL(tale.address)
    await page.goBack({waitUntil: 'commit'})
    await expect(page).toHaveURL('/andrew/')
    await movie(page).click()
    await expect(page).toHaveURL(address)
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

  await test.step('a book opens at once while a movie that the reader left and pressed again sends nothing', async () => {
    await page.goto('/andrew/')
    await page.route(files, () => {})
    await movie(page).click()
    await expect(page).toHaveURL(address)
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL('/andrew/')
    const load = () => picture(page).evaluate(video => (video as HTMLVideoElement).networkState)
    await expect.poll(load, 'the browser loads the movie no more').toBe(0)
    await movie(page).click()
    await expect(page).toHaveURL(address)
    await book(page).click()
    await expect(page).toHaveURL(tale.address)
    await expect(page.locator('#stage')).toBeVisible({timeout: 4000})
    await onPage(page, 1)
    await page.goBack()
    await expect(page).toHaveURL('/andrew/')
    await expect(book(page)).toBeFocused()
    await page.unroute(files)
  })

  await test.step('a movie that does not load leads at once from the shelf to its text', async () => {
    await page.route(files, route => route.abort())
    await movie(page).click()
    await expect(page).toHaveURL(`${address}#text`, {timeout: 4000})
    await expect(textOnItsPage(page)).toBeVisible()
    await page.unroute(files)
  })

  await test.step('on its own page, a movie that sends nothing opens its text after 8 s, and the next press asks for it again', async () => {
    let answers = false
    await page.clock.install()
    await page.goto(address)
    await page.route(files, route => (answers ? route.continue() : undefined))
    await movie(page).click()
    await expect(movie(page)).toHaveClass(/lit/)
    await expect(textOnItsPage(page)).toBeHidden()
    await page.clock.fastForward(8000)
    await expect(textOnItsPage(page)).toBeVisible()
    answers = true
    await movie(page).click()
    await sounds(page)
  })
})

testOfApp(
  'a reader of the app gets the cartoon while there is a network, and its text when the network is lost or was not there at the start',
  async ({startApp, network}) => {
    await test.step('«Сохранить» stands in a book and not in the movie', async () => {
      const page = await startApp()
      await installed(page)
      await openBook(page)
      await expect(save(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page).toHaveURL('/andrew/')
      await expect(page.locator('#stage')).toBeHidden()
      await movie(page).click()
      await sounds(page)
      await expect(save(page)).toBeHidden()
      await page.close()
    })

    await test.step('a movie that loses the network leads to its text', async () => {
      const page = await startApp()
      await expect(movie(page)).toBeVisible()
      network.lead('nothing')
      await movie(page).click()
      await expect(page).toHaveURL(`${address}#text`)
      await expect(textOnItsPage(page)).toBeVisible()
      await page.close()
    })

    await test.step('a start without a network shows the movie beside the books, and a press on it leads to its text and says why it has no voice', async () => {
      const page = await startApp()
      await expect(book(page)).toBeVisible()
      await movie(page).click()
      await expect(page).toHaveURL(`${address}#text`)
      await expect(textOnItsPage(page)).toBeInViewport()
      await expect(page.getByRole('status')).toHaveText(words.noInternet)
    })
  }
)

test('an old movie stays in a cache: nginx sends a part of it, lets browsers and Cloudflare keep it for a year, and answers for nothing else in its folder', async ({
  request,
  browserName
}) => {
  test.skip(browserName !== 'chromium', 'nginx answers without a browser')
  const part = await request.get(fileOfMovie, {headers: {range: 'bytes=100-199'}})
  const {'cache-control': kept, 'cdn-cache-control': keptByCloudflare, 'content-type': type} = part.headers()
  expect([part.status(), (await part.body()).length, type]).toEqual([206, 100, 'video/mp4'])
  expect([kept, keptByCloudflare]).toEqual(['public, max-age=31536000, immutable', undefined])
  for (const path of [`${fileOfMovie}?v=1`, fileOfMovie.replace('.mp4', '.mp3'), '/movies/', '/movies'])
    expect.soft((await request.get(path)).status(), path).toBe(404)
})
