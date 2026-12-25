import AxeBuilder from '@axe-core/playwright'
import {test as base, expect, type Page} from '@playwright/test'

declare global {
  interface Window {
    voice?: HTMLMediaElement
    firstHeardOn?: string
    pressedAt?: number
    focusLosses: string[]
  }
}

export type Box = {x: number; y: number; width: number; height: number}

const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const drawingError = /INVALID_/
const cutOffByLeaving = /\/[\da-f-]{36} due to access control checks\.$/
let visitors = 0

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

const hideZeroDuration = (): void => {
  const {get} = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'duration')!
  Object.defineProperty(HTMLMediaElement.prototype, 'duration', {
    configurable: true,
    get(this: HTMLMediaElement) {
      return (get!.call(this) as number) || NaN
    }
  })
}

const watchPage = (): void => {
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function () {
    if (window.voice !== this)
      for (const event of ['play', 'playing', 'volumechange', 'timeupdate'])
        this.addEventListener(event, () => {
          if (!this.paused && !this.muted) window.firstHeardOn ??= /\d+ из 11/.exec(document.body.innerText)?.[0] ?? 'no page'
        })
    window.voice = this
    return play.call(this)
  }
  window.focusLosses = []
  let last: string | undefined
  const watchFocus = (): void => {
    const focused = document.activeElement
    if (focused && focused !== document.body) last = focused.id || focused.className
    else if (last) {
      window.focusLosses.push(last)
      last = undefined
    }
    requestAnimationFrame(watchFocus)
  }
  requestAnimationFrame(watchFocus)
  addEventListener('click', () => (window.pressedAt ??= performance.now()), true)
}

type Watching = {problems: string[]; drawsBook: boolean; isExpected?: (message: string) => boolean}

export const watch = async (page: Page, {problems, drawsBook, isExpected = () => false}: Watching): Promise<Page> => {
  await page.exposeFunction('reportBlocked', (text: string) => problems.push(text))
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', ({effectiveDirective, blockedURI}) =>
      (window as unknown as {reportBlocked: (text: string) => void}).reportBlocked(
        `${effectiveDirective} blocked ${blockedURI || 'inline'}`
      )
    )
  )
  await page.addInitScript(hideZeroDuration)
  await page.addInitScript(watchPage)
  if (drawsBook)
    page.on('console', message => (message.type() === 'error' || drawingError.test(message.text())) && problems.push(message.text()))
  else await page.addInitScript(drawNothing)
  page.on('response', response => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`))
  page.on('pageerror', ({message}) => cutOffByLeaving.test(message) || isExpected(message) || problems.push(message))
  return page
}

export const test = base.extend<{problems: string[]; drawsBook: boolean}>({
  drawsBook: [false, {option: true}],
  extraHTTPHeaders: async ({}, use, {workerIndex}) => use({'CF-Connecting-IP': `10.0.${workerIndex}.${++visitors}`}),
  problems: async ({}, use) => {
    const problems: string[] = []
    await use(problems)
    expect(problems, 'refused requests, blocked content and errors on the page').toEqual([])
  },
  page: async ({page, problems, drawsBook}, use) => use(await watch(page, {problems, drawsBook}))
})

export const book = (page: Page) => page.getByRole('link', {name: 'Мышонок и птичка'})
export const onPage = (page: Page, number: number) => expect(page.getByText(`${number} из 11`, {exact: true})).toBeVisible()
export const sounds = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() => {
        const {voice} = window
        return !!voice && !voice.paused && !voice.muted && voice.readyState > 0 && voice.currentTime > 0
      })
    )
    .toBe(true)

export const playsWithoutSound = async (page: Page): Promise<void> => {
  const reached = await page.evaluate(() => window.voice!.currentTime)
  await expect
    .poll(
      () => page.evaluate(from => !window.voice!.paused && window.voice!.muted && window.voice!.currentTime > from, reached),
      'the recording plays on without sound'
    )
    .toBe(true)
}

export const holdTheatre = async (page: Page): Promise<() => void> => {
  let release = (): void => {}
  const released = new Promise<void>(resolve => (release = resolve))
  const script = '**/theatre-*.js'
  await page.route(script, async route => {
    await released
    await route.continue()
    await page.unroute(script)
  })
  return () => release()
}

export const overlap = (one: Box, other: Box): boolean =>
  one.x < other.x + other.width && other.x < one.x + one.width && one.y < other.y + other.height && other.y < one.y + one.height

export const tabTo = async (page: Page, target: string, key = 'Tab'): Promise<void> => {
  for (let presses = 0; presses < 12; presses++) {
    await page.keyboard.press(key)
    if (await page.evaluate(selector => document.activeElement?.matches(selector), target)) return
  }
  throw new Error(`${key} does not reach ${target}`)
}

export const expectAccessible = async (page: Page, mustCheck: {readonly [rule: string]: readonly string[]}): Promise<void> => {
  await page.evaluate(async () => {
    const transitions = document.getAnimations().filter(animation => animation instanceof CSSTransition)
    await Promise.allSettled(transitions.map(({finished}) => finished))
  })
  const {violations, passes} = await new AxeBuilder({page}).withTags(wcag).analyze()
  expect(violations.map(({id, nodes}) => `${id}: ${nodes.map(({html}) => html.slice(0, 120)).join(' ')}`)).toEqual([])
  for (const [rule, elements] of Object.entries(mustCheck)) {
    const checked = passes.find(({id}) => id === rule)?.nodes.map(({target}) => target.join(' ')) ?? []
    expect(checked, `${rule} checked these elements`).toEqual(expect.arrayContaining([...elements]))
  }
}

export {expect}
