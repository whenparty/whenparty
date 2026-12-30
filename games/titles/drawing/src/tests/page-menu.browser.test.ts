import {expect, type Page} from '@playwright/test'
import {test} from '../../../../tests/csp.ts'
import {
  activities,
  button,
  english,
  nameOfRussian,
  pageUrl,
  recordTexts,
  russian,
  textsOnSheet,
  type Box,
  type Phrases
} from './browser-page.ts'

const windows = [
  {width: 320, height: 320},
  {width: 320, height: 568},
  {width: 667, height: 375},
  {width: 1180, height: 820}
]

const boxOf = async (page: Page, name: string): Promise<Box> => {
  const box = (await page.getByRole('button', {name}).boundingBox()) ?? {x: NaN, y: NaN, width: NaN, height: NaN}
  return {name, left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height}
}

const isCovering = (one: Box, other: Box): boolean =>
  one.left < other.right - 1 && other.left < one.right - 1 && one.top < other.bottom - 1 && other.top < one.bottom - 1

const faultsOfMenu = async (page: Page, phrases: Phrases, otherLanguage: string): Promise<string[]> => {
  const {width = 0, height = 0} = page.viewportSize() ?? {}
  const texts = await textsOnSheet(page)
  const tiles = await Promise.all(
    activities.map(async activity => ({
      picture: await boxOf(page, phrases[activity]),
      name: texts.find(({name}) => name === phrases[activity])
    }))
  )
  const controls = await Promise.all([otherLanguage, phrases.sound].map(name => boxOf(page, name)))
  const isWhole = (box: Box | undefined): boolean =>
    box !== undefined && box.left >= -1 && box.top >= -1 && box.right <= width + 1 && box.bottom <= height + 1
  const isScrolled = await page.evaluate(() => {
    const {scrollWidth, scrollHeight} = document.documentElement
    return scrollWidth > innerWidth || scrollHeight > innerHeight
  })
  const parts = tiles.map(({picture, name}) => [picture, ...(name === undefined ? [] : [name])])
  return [
    ...tiles.filter(({picture}) => !isWhole(picture)).map(({picture}) => `the picture of ${picture.name} is not whole`),
    ...tiles.filter(({name}) => !isWhole(name)).map(({picture}) => `the name of ${picture.name} is not whole`),
    ...parts.flatMap((tile, index) =>
      tile.flatMap(part =>
        [...parts.slice(index + 1).flat(), ...controls]
          .filter(other => isCovering(part, other))
          .map(other => `${part.name} and ${other.name} cover each other`)
      )
    ),
    ...(isScrolled ? ['the page scrolls'] : [])
  ]
}

test('1-1 1-2 1-11 page-menu: a person sees every picture and name whole in windows of four sizes and in both languages, opens each activity and returns', async ({
  page
}) => {
  await recordTexts(page)
  await page.goto(pageUrl)
  for (const [phrases, otherLanguage] of [
    [english, nameOfRussian],
    [russian, 'English']
  ] as const) {
    for (const window of windows) {
      await page.setViewportSize(window)
      await expect
        .poll(() => faultsOfMenu(page, phrases, otherLanguage), `${phrases.title}, ${window.width} by ${window.height}`)
        .toEqual([])
    }
    await page.getByRole('button', {name: otherLanguage}).click()
  }

  for (const activity of activities) {
    await button(page, english[activity]).click()
    await expect(page.locator('#hint')).toBeVisible()
    await expect(button(page, english[activity])).toBeHidden()
    await button(page, english.allDrawings).click()
    await expect(button(page, english[activity])).toBeVisible()
  }
})

const shareOfCommonestPicture = (page: Page): Promise<number> =>
  page.evaluate(async () => {
    const sheet = document.querySelector('#sheet') as HTMLCanvasElement
    const times = new Map<string, number>()
    const looks = 40
    for (let look = 0; look < looks; look += 1) {
      for (let frame = 0; frame < 4; frame += 1) await new Promise(resolve => requestAnimationFrame(resolve))
      const picture = sheet.toDataURL()
      times.set(picture, (times.get(picture) ?? 0) + 1)
    }
    return Math.max(...times.values()) / looks
  })

test('1-1 1-12 page-menu: the pictures move, and stay still apart from blinking for a person who asked for reduced motion', async ({
  page
}) => {
  await page.setViewportSize({width: 320, height: 568})
  await page.goto(pageUrl)
  await expect(button(page, english.road)).toBeVisible()
  expect(await shareOfCommonestPicture(page)).toBeLessThan(0.2)

  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.reload()
  await expect(button(page, english.road)).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  expect(await shareOfCommonestPicture(page)).toBeGreaterThan(0.4)
})
