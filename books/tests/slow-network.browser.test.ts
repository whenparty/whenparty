import type {CDPSession, Page} from '@playwright/test'
import {book, expect, test} from './visitor.ts'

declare global {
  interface Window {
    dataAfterPress?: number
  }
}

type Network = {latency: number; downloadThroughput: number; uploadThroughput: number}

const slow: Network = {latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8}
const good: Network = {latency: 0, downloadThroughput: -1, uploadThroughput: -1}
const longestDelay = 1000

const drawNothing = (): void => {
  const nothing = (): void => {}
  Object.assign(WebGL2RenderingContext.prototype, {
    clear: nothing,
    drawArrays: nothing,
    drawArraysInstanced: nothing,
    drawElements: nothing,
    drawElementsInstanced: nothing,
    flush: nothing,
    generateMipmap: nothing,
    texImage2D: nothing,
    texStorage2D: nothing,
    texSubImage2D: nothing
  })
}

const noteDataAfterPress = (): void =>
  addEventListener('click', () => requestAnimationFrame(() => (window.dataAfterPress = window.voice!.readyState)), true)

const millisecondsToVoice = async (page: Page, browser: CDPSession, network: Network): Promise<number> => {
  await browser.send('Network.clearBrowserCache')
  await browser.send('Network.emulateNetworkConditions', {offline: false, ...network})
  await page.goto('/andrew/')
  await book(page).click()
  const sounded = await page.waitForFunction(
    () => {
      const {voice, pressedAt} = window
      const loaded = voice && voice.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA
      return loaded && !voice.muted && !voice.paused && voice.currentTime > 0 && performance.now() - pressedAt!
    },
    undefined,
    {polling: 'raf'}
  )
  return Number(await sounded.jsonValue())
}

test('the voice comes late: a slow network delays it by at most 1 s', async ({page}) => {
  await page.addInitScript(drawNothing)
  await page.addInitScript(noteDataAfterPress)
  const browser = await page.context().newCDPSession(page)
  const onSlow = await millisecondsToVoice(page, browser, slow)
  const dataAfterPress = await page.evaluate(() => window.dataAfterPress)
  const onGood = await millisecondsToVoice(page, browser, good)
  console.log(`the voice starts ${Math.round(onSlow)} ms after the press on a slow network and ${Math.round(onGood)} ms on a good one`)
  expect(dataAfterPress, 'the readyState of the voice while it loads').toBeLessThan(3)
  expect(onSlow - onGood).toBeLessThanOrEqual(longestDelay)
})
