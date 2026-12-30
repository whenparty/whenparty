import type {Page} from '@playwright/test'
import {book, button, expect, goNearEnd, movements, onPage, playsWithoutSound, sounds, tabTo, tale, test} from './visitor.ts'

declare global {
  interface Window {
    loudestRustle: number
  }
}

const hearRustle = (): void => {
  const {connect} = AudioNode.prototype as {connect: (this: AudioNode, to: AudioNode) => AudioNode}
  const listenTo = (speaker: AudioNode): void => {
    const ear = new AnalyserNode(speaker.context)
    connect.call(speaker, ear)
    const heard = new Float32Array(ear.fftSize)
    const listen = (): void => {
      ear.getFloatTimeDomainData(heard)
      window.loudestRustle = Math.max(window.loudestRustle, ...heard)
      requestAnimationFrame(listen)
    }
    listen()
  }
  window.loudestRustle = 0
  Object.assign(AudioNode.prototype, {
    connect(this: AudioNode, to: AudioNode) {
      if (to instanceof AudioDestinationNode) listenTo(this)
      return connect.call(this, to)
    }
  })
}
const rustles = async (page: Page, turn: () => Promise<void>): Promise<boolean> => {
  await page.evaluate(() => (window.loudestRustle = 0))
  await turn()
  return page.evaluate(() => window.loudestRustle > 0)
}

test.use({drawsBook: true})

test('a reader without a mouse goes from the front page to the end of a tale and back to the shelf', async ({page}) => {
  const focused = () => page.evaluate(() => document.activeElement!.id)
  const next = page.locator('#next')
  await page.addInitScript(hearRustle)

  await test.step('the keyboard leads from the front page into the book', async () => {
    await page.goto('/')
    await tabTo(page, '.card')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/andrew/')
    await page.waitForLoadState('domcontentloaded')
    await tabTo(page, tale.link)
    await page.keyboard.press('Enter')
    await onPage(page, 1)
    await expect(button(page, 'pause')).toBeFocused()
    await sounds(page)
    expect(await page.evaluate(() => window.focusLosses)).toEqual([])
  })

  await test.step('Tab goes through the buttons of the open book and not to the page behind it', async () => {
    const backwards: string[] = []
    for (let presses = 0; presses < 5; presses++) {
      await page.keyboard.press('Shift+Tab')
      backwards.push(await focused())
    }
    expect(backwards).toEqual(['next', 'previous', 'words', 'sound', 'back'])
    const forwards: string[] = []
    for (let presses = 0; presses < 5; presses++) {
      await page.keyboard.press('Tab')
      forwards.push(await focused())
    }
    expect(forwards).toEqual(['sound', 'words', 'previous', 'next', 'pause'])
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement!.closest('#page, .site-header'))).toBe(false)
    expect(await focused(), 'Tab leaves the last button for the bar of the browser').toBe('')
    await page.keyboard.press('Shift+Tab')
    await expect(button(page, 'pause')).toBeFocused()
    await page.evaluate(() => (window.focusLosses = []))
  })

  await test.step('Space, Enter and the arrows turn the pages', async () => {
    await tabTo(page, '#next', 'Shift+Tab')
    await page.keyboard.press('Space')
    await onPage(page, 2)
    await expect(next).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Enter')
    await onPage(page, 1)
    await expect(page.locator('#previous')).toBeFocused()
    const turnTo = (number: number) => async (): Promise<void> => {
      await page.keyboard.press('ArrowRight')
      await onPage(page, number)
    }
    await tabTo(page, '#sound', 'Shift+Tab')
    await page.keyboard.press('Space')
    expect.soft(await rustles(page, turnTo(2)), 'the pages rustle while the sound is off').toBe(false)
    await page.keyboard.press('Space')
    expect.soft(await rustles(page, turnTo(3)), 'the pages rustle when the sound is back').toBe(true)
    await turnTo(tale.pages)()
    await sounds(page)
  })

  await test.step('Space and Enter press “Pause” and “Sound”', async () => {
    await tabTo(page, '#pause')
    await page.keyboard.press('Space')
    await expect(button(page, 'listen')).toBeFocused()
    await expect.poll(movements(page)).toBe(0)
    await page.keyboard.press('Enter')
    await expect(button(page, 'pause')).toBeFocused()
    await sounds(page)
    await tabTo(page, '#sound', 'Shift+Tab')
    await page.keyboard.press('Space')
    await expect(button(page, 'sound')).toBeFocused()
    await expect(button(page, 'sound')).toHaveAttribute('aria-pressed', 'false')
    await playsWithoutSound(page)
    await expect(page.locator('#sentence')).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(button(page, 'sound')).toHaveAttribute('aria-pressed', 'true')
    await sounds(page)
  })

  await test.step('a voice moved from outside returns to its page, and its end is the end of the tale', async () => {
    await page.evaluate(() => (window.voice!.currentTime = 10))
    await expect.poll(() => page.evaluate(() => window.voice!.currentTime)).toBeGreaterThanOrEqual(tale.lastPageFrom)
    await goNearEnd(page)
    await expect(button(page, 'again')).toBeFocused()
    await expect(page.getByText(tale.credits)).toBeVisible()
  })

  await test.step('Escape gives the shelf back', async () => {
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(book(page)).toBeFocused()
    await expect(page).toHaveURL('/andrew/')
    expect(await page.evaluate(() => window.focusLosses)).toEqual([])
  })
})
