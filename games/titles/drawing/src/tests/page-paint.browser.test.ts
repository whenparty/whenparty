import {expect, type Locator, type Page} from '@playwright/test'
import {test} from '../../../../tests/csp.ts'
import {pictures} from '../paint/pictures.ts'
import {button, english, pageUrl, pixelsOf, recordTexts, shareChanged, textsOnSheet} from './browser-page.ts'

const window = {width: 640, height: 480}
const buttonsHeight = 84
const rowHeight = 10
const rowsBetweenLooks = 8

const nameOf = ({name}: (typeof pictures)[number]): string => english[name]

const comeAlive = async (page: Page, names: readonly string[]): Promise<string | undefined> => {
  const texts = (await textsOnSheet(page)).map(({name}) => name)
  return names.find(name => texts.includes(name))
}

const firstOnSheet = (page: Page, y: number): Promise<number> =>
  page.evaluate(row => {
    let x = 4
    while (x < innerWidth && document.elementFromPoint(x, row)?.id !== 'sheet') x += 8
    return x
  }, y)

const paintWhole = async (page: Page, names: readonly string[]): Promise<string | undefined> => {
  for (let row = 1; buttonsHeight + row * rowHeight < window.height; row += 1) {
    const y = buttonsHeight + row * rowHeight
    await page.mouse.move(await firstOnSheet(page, y), y)
    await page.mouse.down()
    await page.mouse.move(window.width - 4, y, {steps: 20})
    await page.mouse.up()
    const name = row % rowsBetweenLooks === 0 ? await comeAlive(page, names) : undefined
    if (name !== undefined) return name
  }
  await expect.poll(() => comeAlive(page, names), 'the name of the painted picture').toBeDefined()
  return comeAlive(page, names)
}

const lookOf = async (next: Locator): Promise<{area: number; colour: string}> => {
  const box = await next.boundingBox()
  // look rule: 4-4
  const colour = await next.evaluate(element => getComputedStyle(element).backgroundColor)
  return {area: (box?.width ?? 0) * (box?.height ?? 0), colour}
}

const whitePictures = async (page: Page): Promise<string[]> => {
  const names = await page.locator('#album button').evaluateAll(buttons =>
    buttons
      .filter(each =>
        [...each.querySelectorAll('path')].every(path => {
          // look rule: 4-5
          const {fill} = getComputedStyle(path)
          return fill === 'none' || fill === 'rgb(255, 255, 255)'
        })
      )
      .map(each => each.getAttribute('aria-label') ?? '')
  )
  return names.sort()
}

const openPaint = async (page: Page): Promise<void> => {
  await recordTexts(page)
  await page.setViewportSize(window)
  await page.goto(pageUrl)
  await button(page, english.paint).click()
}

const paintedOn = (page: Page): Promise<unknown> => page.evaluate(() => JSON.parse(localStorage.getItem('drawing:painted') ?? 'null'))

test.setTimeout(120_000)

test('4-2 4-3 4-4 4-5 4-7 page-paint: a person draws beside a picture, paints a path and shapes whole, and the device remembers both', async ({
  page
}) => {
  await openPaint(page)
  const next = button(page, english.nextPicture)
  const painted: string[] = []
  for (const kind of ['path', 'shapes'] as const) {
    const picture = pictures.find(each => each.kind === kind)
    if (picture === undefined) throw new Error(`no picture of the kind ${kind}`)
    await button(page, english.allPictures).click()
    await button(page, nameOf(picture)).click()
    await expect(next).toBeVisible()

    const [corner, middle] = [
      {x: (await firstOnSheet(page, window.height - 28)) + 8, y: window.height - 40},
      {x: window.width / 2 - 40, y: buttonsHeight + (window.height - buttonsHeight) / 2 - 40}
    ]
    const before = [await pixelsOf(page, {...corner, side: 24}), await pixelsOf(page, {...middle, side: 80})]
    await page.mouse.move(corner.x, corner.y + 12)
    await page.mouse.down()
    await page.mouse.move(corner.x + 24, corner.y + 12, {steps: 6})
    await page.mouse.up()
    await expect.poll(async () => shareChanged(before[0], await pixelsOf(page, {...corner, side: 24})), 'grass').toBeGreaterThan(0.05)
    expect.soft(shareChanged(before[1], await pixelsOf(page, {...middle, side: 80})), 'the picture stays white').toBeLessThan(0.02)

    const unpainted = await lookOf(next)
    expect(await paintWhole(page, [nameOf(picture)])).toBe(nameOf(picture))
    await expect.poll(async () => (await lookOf(next)).area, 'the button of the next picture').toBeGreaterThan(unpainted.area)
    expect.soft((await lookOf(next)).colour).not.toBe(unpainted.colour)
    painted.push(picture.name)
    expect(await paintedOn(page)).toEqual(painted)
  }

  await button(page, english.allPictures).click()
  const unpainted = pictures.filter(({name}) => !painted.includes(name)).map(nameOf)
  expect(await whitePictures(page), 'the white pictures of the list').toEqual(unpainted.sort())

  await page.reload()
  await button(page, english.paint).click()
  expect(await paintedOn(page)).toEqual(painted)
})

test('4-7 page-paint: a person who painted all pictures but five before gets one of the five first', async ({page}) => {
  const [left, before] = [pictures.slice(0, 5), pictures.slice(5)]
  await page.addInitScript(names => localStorage.setItem('drawing:painted', names), JSON.stringify(before.map(({name}) => name)))
  await openPaint(page)
  expect(left.map(nameOf)).toContain(await paintWhole(page, pictures.map(nameOf)))
})
