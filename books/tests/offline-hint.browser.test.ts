import type {Page} from '@playwright/test'
import {book, expect, expectAccessible, holdTheatre, tabTo, test} from './visitor.ts'

const line = (page: Page) => page.getByRole('button', {name: 'Слушать без интернета'})
const hint = (page: Page) => page.getByRole('dialog', {name: 'Слушать без интернета'})
const close = (page: Page) => page.getByRole('button', {name: 'Понятно'})

test('a reader without a mouse gets stuck, or a narrow screen hides a part: the line opens the steps, and the focus comes back to it', async ({
  page
}) => {
  await page.setViewportSize({width: 320, height: 480})
  await page.goto('/andrew/')
  await expect(line(page)).toBeVisible()
  await tabTo(page, '#offline-line button')
  await page.keyboard.press('Enter')
  await expect(hint(page)).toBeVisible()
  await expect(page.getByRole('heading', {name: 'Слушать без интернета'})).toBeFocused()
  await expect(hint(page)).toBeInViewport({ratio: 1})
  await expectAccessible(page, {
    'button-name': ['form > button'],
    list: ['ol'],
    'target-size': ['form > button']
  })
  await page.keyboard.press('Tab')
  await expect(close(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(hint(page)).toBeHidden()
  await page.keyboard.press('Enter')
  await expect(hint(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(hint(page)).toBeHidden()
  await expect(line(page)).toBeFocused()
})

test('the line is out of sight on a tall screen: it stands right under the shelf', async ({page}) => {
  await page.setViewportSize({width: 820, height: 1180})
  await page.goto('/andrew/')
  const shelf = (await page.locator('.plank').boundingBox())!
  expect((await line(page).boundingBox())!.y - shelf.y - shelf.height).toBeLessThan(44)
})

test('a tale sounds behind the open steps: a book that is still opening stays shut', async ({page}) => {
  const release = await holdTheatre(page)
  await page.goto('/andrew/')
  await book(page).click()
  await line(page).click()
  await expect(hint(page)).toBeVisible()
  await expect(page).toHaveURL('/andrew/')
  release()
  await expect(page.locator('.book.lit, .book.flat, .book.gone')).toHaveCount(0)
  await close(page).click()
  await expect(line(page)).toBeFocused()
})

test.describe('without scripts', () => {
  test.use({javaScriptEnabled: false})

  test('the line leads nowhere: the shelf does not show it', async ({page}) => {
    await page.goto('/andrew/')
    await expect(book(page)).toBeVisible()
    await expect(line(page)).toBeHidden()
  })
})
