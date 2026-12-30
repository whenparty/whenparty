import {expect, type Page} from '@playwright/test'
import {test} from '../../../../tests/csp.ts'
import {activities, button, english, nameOfRussian, pageUrl, recordTexts, russian, textsOnSheet, type Phrases} from './browser-page.ts'

const expectLanguage = async (page: Page, language: string, phrases: Phrases): Promise<void> => {
  await expect(page).toHaveTitle(phrases.title)
  await expect(page.locator('html')).toHaveAttribute('lang', language)
  for (const activity of activities) await expect(button(page, phrases[activity])).toBeVisible()
  const names = activities.map(activity => phrases[activity])
  await expect.poll(async () => (await textsOnSheet(page)).map(({name}) => name)).toEqual(expect.arrayContaining(names))
}

const looksOfLanguages = (page: Page): Promise<string[]> =>
  page.locator('#language span').evaluateAll(names =>
    names.map(name => {
      // look rule: 1-5
      const {fontWeight, fontSize, textDecorationLine, borderBottomStyle, outlineStyle} = getComputedStyle(name)
      return [fontWeight, fontSize, textDecorationLine, borderBottomStyle, outlineStyle].join(' ')
    })
  )

test.use({locale: 'ru-RU'})

test('1-4 1-5 1-6 page-language: a person with a Russian browser finds the page in Russian, turns English on, reloads and turns Russian on again', async ({
  page
}) => {
  await recordTexts(page)
  await page.goto(pageUrl)
  await expectLanguage(page, 'ru', russian)
  const [englishOff, russianOn] = await looksOfLanguages(page)
  expect.soft(russianOn).not.toBe(englishOff)

  await button(page, 'English').click()
  await expectLanguage(page, 'en', english)
  const [englishOn, russianOff] = await looksOfLanguages(page)
  expect.soft(englishOn).not.toBe(russianOff)
  await page.reload()
  await expectLanguage(page, 'en', english)

  await page.getByRole('button', {name: nameOfRussian}).click()
  await page.reload()
  await expectLanguage(page, 'ru', russian)
})
