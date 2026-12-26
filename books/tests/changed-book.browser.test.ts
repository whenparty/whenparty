import {existsSync, readFileSync} from 'node:fs'
import type {Page} from '@playwright/test'
import {expect, expectAccessible, goNearEnd, isWholeOnScreen, onPage, sounds, test, theEnd, words} from './visitor.ts'

type Card = {title: string; credits: string; movie?: object; accordion?: number[]}

const changedBooks = (process.env.CHANGED_BOOKS ?? '').split(' ').filter(slug => slug && existsSync(`src/andrew/${slug}/book.json`))
const read = <Content>(slug: string, file: string): Content => JSON.parse(readFileSync(`src/andrew/${slug}/${file}`, 'utf8')) as Content

test.use({drawsBook: true})

for (const slug of changedBooks) {
  const {title, credits, movie, accordion} = read<Card>(slug, 'book.json')
  const pages = (accordion ?? read<string[][]>(slug, 'text.json')).length
  const link = (page: Page) => page.getByRole('link', {name: title})

  test(`a reader opens the new or changed book ${slug} from the shelf and goes through all of it`, async ({page}) => {
    await test.step('its cover on the shelf and its own page fit on a narrow screen and meet WCAG 2.2 AA', async () => {
      const {width, height} = page.viewportSize()!
      await page.setViewportSize({width: 320, height: 640})
      await page.goto('/andrew/')
      await isWholeOnScreen(page)
      await page.goto(`/andrew/${slug}/`)
      await isWholeOnScreen(page)
      await page.getByText(words.textOfTale).click()
      await isWholeOnScreen(page)
      await page.setViewportSize({width: 1280, height: 800})
      await expectAccessible(page, {'color-contrast': ['h1', '#text > p:nth-child(2)'], 'link-name': [`#${slug}`]})
      await page.setViewportSize({width, height})
    })

    await test.step('it opens with its voice', async () => {
      await page.emulateMedia({reducedMotion: 'reduce'})
      const pictures = movie ? undefined : page.waitForResponse(/pictures-.*\.bin$/)
      await page.goto('/andrew/')
      await link(page).click()
      await sounds(page)
      await (await pictures)?.finished()
    })

    if (!movie)
      await test.step('every page is drawn', async () => {
        for (let number = 1; number <= pages; number++) {
          await onPage(page, number, pages)
          await page.keyboard.press('ArrowRight')
        }
      })

    await test.step('its end names who made the tale', async () => {
      if (movie) await goNearEnd(page)
      await expect(theEnd(page)).toBeVisible()
      await expect(page.getByText(credits)).toBeVisible()
    })

    await test.step('it goes back to the shelf', async () => {
      await page.goBack()
      await expect(link(page)).toBeFocused()
    })
  })
}
