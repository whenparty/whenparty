import {expect, type Page} from '@playwright/test'
import {test} from '../../../../tests/csp.ts'
import {activities, button, english, pageUrl, pixelsOf, shareChanged} from './browser-page.ts'

const window = {width: 1180, height: 820}
const line = {left: 510, right: 670, y: 775}
const around = {x: 550, y: 735, side: 80}

const drawLine = async (page: Page): Promise<void> => {
  await page.mouse.move(line.left, line.y)
  await page.mouse.down()
  await page.mouse.move(line.right, line.y, {steps: 20})
  await page.mouse.up()
}

test('1-3 1-9 page-drawings: a person draws in every activity, finds each drawing after a visit to the others and clears each', async ({
  page
}) => {
  await page.setViewportSize(window)
  await page.goto(pageUrl)
  const empty = new Map<string, number[]>()
  const isDrawn = async (activity: string): Promise<boolean> => shareChanged(empty.get(activity) ?? [], await pixelsOf(page, around)) > 0.03

  for (const activity of activities) {
    await button(page, english[activity]).click()
    empty.set(activity, await pixelsOf(page, around))
    await drawLine(page)
    await expect.poll(() => isDrawn(activity), `the line in ${activity}`).toBe(true)
    await button(page, english.allDrawings).click()
  }
  for (const activity of activities) {
    await button(page, english[activity]).click()
    expect.soft(await isDrawn(activity), `the line in ${activity} after the visit to the menu`).toBe(true)
    await button(page, english.clear).hover()
    await page.mouse.down()
    await expect.poll(() => isDrawn(activity), `the cleared sheet of ${activity}`).toBe(false)
    await page.mouse.up()
    await button(page, english.allDrawings).click()
  }
})
