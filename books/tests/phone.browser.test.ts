import type {Page} from '@playwright/test'
import {
  book,
  booksOnBoards,
  type Box,
  button,
  coveredBooks,
  expect,
  expectAccessible,
  isShut,
  isWholeOnScreen,
  onPage,
  overlap,
  showBooks,
  tale,
  test,
  words
} from './visitor.ts'

const narrow = {width: 320, height: 640}

test.use({hasTouch: true, isMobile: true, viewport: narrow})

const boxOf = async (page: Page, name: keyof typeof words): Promise<Box> => {
  await expect.soft(button(page, name), `«${words[name]}» is whole on the screen`).toBeInViewport({ratio: 1})
  return (await button(page, name).boundingBox())!
}
const placesOnBar = (page: Page) =>
  page
    .locator('#bar')
    .evaluate(bar =>
      [...bar.querySelectorAll('button, #where')].map(part => (({x, y, width}) => ({x, y, width}))(part.getBoundingClientRect()))
    )

test('a reader with a phone opens a book with a touch, reads its text upright and on the side, and goes back', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  const hint = page.getByRole('dialog', {name: words.listenOffline})
  const sentence = page.locator('#sentence')

  await test.step('a narrow screen hides no part of a page', async () => {
    await page.goto('/')
    await isWholeOnScreen(page)
    await page.goto(tale.address)
    await isWholeOnScreen(page)
    await page.goto('/andrew/')
    await isWholeOnScreen(page)
  })

  await test.step('three books stand whole on a board, the fourth on the next one, and a tablet has four on a board', async () => {
    for (const {width, height, boards} of [
      {width: 320, height: 1000, boards: [3]},
      {width: 320, height: 1000, boards: [3, 1]},
      {width: 820, height: 1180, boards: [4, 1]}
    ]) {
      const books = boards.reduce((sum, onBoard) => sum + onBoard)
      await page.setViewportSize({width, height})
      await page.goto('/andrew/')
      await showBooks(page, books)
      await isWholeOnScreen(page)
      expect.soft(await booksOnBoards(page), `${books} books on their boards at ${width} px`).toEqual(boards)
      expect.soft(await coveredBooks(page), `books under another one of ${books} at ${width} px`).toEqual([])
    }
    await page.setViewportSize(narrow)
  })

  await test.step('the steps of «Слушать без интернета» fit on the screen', async () => {
    await page.goto('/andrew/')
    await page.setViewportSize({width: 320, height: 480})
    await button(page, 'listenOffline').tap()
    await expect(hint).toBeInViewport({ratio: 1})
    await expectAccessible(page, {'button-name': ['form > button'], list: ['ol'], 'target-size': ['form > button']})
    await button(page, 'understood').tap()
    await expect(hint).toBeHidden()
    await page.setViewportSize(narrow)
  })

  await test.step('the text covers no button of the open book', async () => {
    await book(page).tap()
    await onPage(page, 1)
    await button(page, 'text').tap()
    await expect(sentence, 'the longest sentence').toContainText(tale.firstWords)
    const text = (await sentence.boundingBox())!
    const boxes = new Map<string, Box>()
    for (const name of ['toShelf', 'sound', 'text', 'previous', 'next', 'pause'] as const) {
      const box = await boxOf(page, name)
      expect.soft(box.y + box.height <= text.y || box.y >= text.y + text.height, `«${words[name]}» is clear of the text`).toBe(true)
      boxes.set(name, box)
    }
    for (const beside of ['toShelf', 'text'])
      expect.soft(overlap(boxes.get('sound')!, boxes.get(beside)!), `«Звук» lies on ${beside}`).toBe(false)
  })

  await test.step('the buttons keep their places when the tale pauses, and the icon shows what a press does', async () => {
    const icon = page.locator('#pause path:visible')
    for (const [width, height, beside] of [
      [320, 640, 0],
      [390, 640, 0],
      [568, 320, 1],
      [667, 331, 1]
    ] as const) {
      await page.setViewportSize({width, height})
      await expect(page.locator('.beside')).toHaveCount(beside)
      const playing = await placesOnBar(page)
      expect.soft(new Set([0, 2, 3].map(part => playing[part]!.y)).size, `rows of buttons at ${width} px`).toBe(1)
      await expect.soft(icon).toHaveClass('stops', {timeout: 1000})
      await button(page, 'pause').tap()
      await expect(button(page, 'listen')).toBeVisible()
      expect.soft(await placesOnBar(page), `«Слушать» at ${width} px`).toEqual(playing)
      await expect.soft(icon).toHaveClass('goes-on', {timeout: 1000})
      await button(page, 'sound').tap()
      await expect(button(page, 'goOn')).toBeVisible()
      expect.soft(await placesOnBar(page), `«Продолжить» at ${width} px`).toEqual(playing)
      await button(page, 'sound').tap()
      await button(page, 'listen').tap()
      await expect(button(page, 'pause')).toBeVisible()
    }
  })

  await test.step('on a phone on its side, the text stands right of the book, clear of every button', async () => {
    await page.setViewportSize({width: 750, height: 327})
    await button(page, 'sound').tap()
    await button(page, 'pause').tap()
    await expect(sentence, 'the longest sentence').toContainText(tale.firstWords)
    const text = (await sentence.boundingBox())!
    expect.soft(text.x, 'the text begins right of the book').toBeGreaterThanOrEqual(510)
    for (const name of ['sound', 'text', 'previous', 'next', 'goOn'] as const)
      expect.soft(overlap(await boxOf(page, name), text), `«${words[name]}» lies on the text`).toBe(false)
  })

  await test.step('the touch that opened the book leaves it shut and as large as the others', async () => {
    await page.goBack()
    await expect(book(page)).toBeFocused()
    await book(page).hover()
    await isShut(page)
    const widths = await page.locator('.front').evaluateAll(covers => covers.map(cover => Math.round(cover.getBoundingClientRect().width)))
    expect(new Set(widths).size, `widths of the covers: ${widths}`).toBe(1)
  })

  await test.step('on an upright iPad, «Слушать без интернета» stands right under the shelf', async () => {
    await page.setViewportSize({width: 820, height: 1180})
    const shelf = (await page.locator('.plank:visible').last().boundingBox())!
    expect((await button(page, 'listenOffline').boundingBox())!.y - shelf.y - shelf.height).toBeLessThan(44)
  })
})
