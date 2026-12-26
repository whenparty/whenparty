import {readFileSync} from 'node:fs'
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
          if (!this.paused && !this.muted) window.firstHeardOn ??= /\d+ из \d+/.exec(document.body.innerText)?.[0] ?? 'no page'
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

export const words = {
  toShelf: 'На полку',
  sound: 'Звук',
  text: 'Текст',
  previous: 'Назад',
  next: 'Дальше',
  pause: 'Пауза',
  listen: 'Слушать',
  placeInTale: 'Место в сказке',
  goOn: 'Продолжить',
  again: 'Ещё раз',
  theEnd: 'Конец',
  textOfTale: 'Текст сказки',
  listenOffline: 'Слушать без интернета',
  understood: 'Понятно',
  close: 'Закрыть',
  save: 'Сохранить',
  saved: 'Сохранено',
  cancelSaving: 'Отменить сохранение',
  savingCancelled: 'Сохранение отменено',
  taleOnDevice: 'Сказка на этом устройстве',
  notWorked: 'Сохранить не получилось. Проверьте интернет и нажмите ещё раз.',
  noRoom: 'На устройстве не хватает места. Освободите его и нажмите ещё раз.',
  noVoice: 'Голос не загрузился. Сказка идёт с текстом на экране.',
  noInternet: 'Голос и картинки не загрузились, похоже, нет интернета. Сказку можно прочитать вслух.'
} as const

export const tale = {
  link: '#test-book',
  address: '/andrew/test-book/',
  title: 'The lost button on a blue coat · When Party books',
  pages: 4,
  lastPageFrom: 180,
  firstWords: 'Dot the button',
  credits: 'Drawn and written for the tests of the books.'
} as const

const cardOfMovie = JSON.parse(readFileSync('src/andrew/new-sun/book.json', 'utf8')) as {movie: {file: string}; voice: {file: string}}
export const fileOfMovie = `/movies/${cardOfMovie.movie.file}`
export const voiceOfMovie = `/voice/${cardOfMovie.voice.file}`

export const button = (page: Page, name: keyof typeof words) => page.getByRole('button', {name: words[name], exact: true})
export const book = (page: Page) => page.getByRole('link', {name: 'The lost button'})
export const movie = (page: Page) => page.getByRole('link', {name: 'Мышонок и новое солнце'})
export const onPage = (page: Page, number: number, pages: number = tale.pages) =>
  expect(page.getByText(`${number} из ${pages}`, {exact: true})).toBeVisible()
export const theEnd = (page: Page) => page.getByRole('heading', {name: words.theEnd})

export const goNearEnd = (page: Page) => page.evaluate(() => (window.voice!.currentTime = window.voice!.duration - 0.5))

export const openShare = (page: Page) => () =>
  book(page).evaluate(link => {
    const [front, body] = ['.front', '.body'].map(part => link.querySelector(part)!.getBoundingClientRect())
    return Math.max(Math.abs(1 - front!.width / body!.width), Math.abs(1 - front!.height / body!.height))
  })
export const isShut = (page: Page) => expect.poll(openShare(page), 'the cover is shut').toBeLessThan(0.02)

export const movements = (page: Page) => () =>
  page.evaluate(() => document.getAnimations().filter(({playState}) => playState === 'running').length)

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

export const isWholeOnScreen = async (page: Page): Promise<void> => {
  const beyondTheEdge = await page.locator('a, button, summary, audio, h1, h2, p').evaluateAll(
    (parts, width) =>
      parts
        .filter(part => part.checkVisibility() && !part.closest('[aria-hidden], .visually-hidden'))
        .filter(part => part.getBoundingClientRect().left < 0 || part.getBoundingClientRect().right > width)
        .map(part => part.outerHTML.slice(0, 120)),
    page.viewportSize()!.width
  )
  expect.soft(beyondTheEdge, `parts of ${page.url()} beyond the edge of the screen`).toEqual([])
}

export const showBooks = (page: Page, count: number): Promise<void> =>
  page.getByRole('list', {name: 'Books'}).evaluate((shelf, count) => {
    while (shelf.children.length > count) shelf.lastElementChild!.remove()
    while (shelf.children.length < count) shelf.append(shelf.lastElementChild!.cloneNode(true))
  }, count)

export const booksOnBoards = (page: Page): Promise<number[]> =>
  page.locator('.plank').evaluateAll(boards => {
    const books = [...document.querySelectorAll('.book')].map(book => book.getBoundingClientRect())
    return boards
      .filter(board => board.checkVisibility())
      .map(board => {
        const {left, right, top} = board.getBoundingClientRect()
        const {bottom} = board.querySelector('.plank-top')!.getBoundingClientRect()
        return books.filter(book => book.left >= left && book.right <= right && book.bottom > top && book.bottom < bottom).length
      })
  })

export const coveredBooks = (page: Page): Promise<number[]> =>
  page.locator('.book').evaluateAll(books =>
    books.flatMap((book, index) => {
      const {left, top, width, height} = book.querySelector('.front')!.getBoundingClientRect()
      return book.contains(document.elementFromPoint(left + width * 0.9, top + height / 2)) ? [] : [index + 1]
    })
  )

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
