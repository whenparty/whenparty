import {expect, test as base, type Page} from '@playwright/test'
import {fileURLToPath} from 'node:url'

const html = fileURLToPath(new URL('../html/', import.meta.url))
const games = 'https://games.when.party/'
const books = 'https://books.when.party/'
const framesMs = [130, 250, 400, 550, 700]

const test = base.extend({
  context: async ({context}, use) => {
    await context.route('http://www.test/**', route => {
      const {pathname} = new URL(route.request().url())
      return route.fulfill({path: html + (pathname === '/' ? 'index.html' : pathname.slice(1))})
    })
    await context.route(games, route => route.fulfill({body: 'games'}))
    await context.route(books, route => route.fulfill({body: 'books'}))
    await use(context)
  }
})

async function openAtRest(page: Page) {
  await page.clock.install({time: 0})
  await page.goto('/')
  await page.clock.pauseAt(60_000)
  await page.evaluate(async () => {
    await document.fonts.ready
    for (const animation of document.getAnimations()) {
      if (animation.effect?.getTiming().iterations === Infinity) {
        animation.pause()
        animation.currentTime = 0
      } else {
        animation.finish()
      }
    }
  })
}

async function seekTakeoff(page: Page, timeMs: number) {
  await page.evaluate(timeMs => {
    for (const animation of document.getAnimations()) {
      if (animation instanceof CSSAnimation && animation.animationName !== 'takeoff') continue
      animation.pause()
      animation.currentTime = timeMs
    }
  }, timeMs)
}

async function contactSheet(page: Page, frames: {label: string; png: Buffer}[]) {
  const sheet = await page.context().newPage()
  const figures = frames.map(
    ({label, png}) => `<figure><img src="data:image/png;base64,${png.toString('base64')}"><figcaption>${label}</figcaption></figure>`
  )
  await sheet.setContent(
    `<style>
      body { margin: 0; padding: 8px; display: grid; grid-template-columns: repeat(3, max-content); gap: 8px; background: #888; font: 14px sans-serif; }
      figure { margin: 0; } img { display: block; }
    </style>${figures.join('')}`
  )
  return sheet
}

const storyboards = [
  {name: 'desktop', viewport: {width: 1280, height: 800}},
  {name: 'mobile', viewport: {width: 375, height: 812}}
]

for (const {name, viewport} of storyboards) {
  test(`the balloon takeoff on ${name} matches its approved storyboard`, {tag: '@chromium'}, async ({page}) => {
    await page.setViewportSize(viewport)
    await openAtRest(page)
    const frames = [{label: 'at rest', png: await page.screenshot()}]
    const link = page.locator('.balloon-games a')
    await link.hover()
    await page.evaluate(() => document.getAnimations().forEach(animation => animation instanceof CSSTransition && animation.finish()))
    await link.click()
    for (const timeMs of framesMs) {
      await seekTakeoff(page, timeMs)
      frames.push({label: `${timeMs} ms`, png: await page.screenshot()})
    }
    const sheet = await contactSheet(page, frames)
    await expect(sheet).toHaveScreenshot(`balloon-takeoff-${name}.png`, {fullPage: true})
  })
}

test('a click releases the balloon and opens its link by the end of the takeoff', async ({page}) => {
  await openAtRest(page)
  const balloon = page.locator('.balloon-games')
  await balloon.locator('a').click()
  await expect(balloon).toHaveClass(/is-flying/)
  await expect(page.locator('body')).toHaveClass(/is-leaving/)
  expect(page.url()).toBe('http://www.test/')
  const takeoffMs = await balloon.locator('.balloon-float').evaluate(float =>
    Number(
      float
        .getAnimations()
        .find(animation => (animation as CSSAnimation).animationName === 'takeoff')!
        .effect!.getTiming().duration
    )
  )
  await page.clock.runFor(takeoffMs)
  await expect(page).toHaveURL(games)
})

test('Tab goes through the balloons in their order to the email link, and Enter on the books balloon opens the books', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.goto('/')
  for (const name of ['Games', 'Blog', 'Books', 'whenparty@nii.au']) {
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', {name, exact: true})).toBeFocused()
  }
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(books)
})

test('during the takeoff Tab reaches no other link and no further click releases a balloon or opens a link', async ({page}) => {
  await page.clock.install()
  await page.goto('/')
  await page.evaluate(() => {
    const opened: string[] = []
    Object.assign(window, {opened})
    navigation.addEventListener('navigate', event => {
      opened.push(event.destination.url)
      event.preventDefault()
    })
  })
  const blogFill = await page.locator('.balloon-blog .balloon-fill').boundingBox()
  const gamesLink = page.locator('.balloon-games a')
  await gamesLink.focus()
  await page.keyboard.press('Enter')
  for (let step = 0; step < 3; step++) {
    await page.keyboard.press('Tab')
    await expect(page.locator('.balloon-blog a:focus, .email:focus')).toHaveCount(0)
    await page.keyboard.press('Enter')
  }
  await page.mouse.click(blogFill!.x + blogFill!.width / 2, blogFill!.y + blogFill!.height / 2)
  await gamesLink.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.is-flying')).toHaveCount(1)
  await expect(page.locator('.balloon-games')).toHaveClass(/is-flying/)
  await page.clock.runFor(1000)
  expect(await page.evaluate(() => (window as unknown as {opened: string[]}).opened)).toEqual([games])
})

test('a click with a modifier key is left to the browser without the takeoff', async ({page}) => {
  await openAtRest(page)
  const prevented = page.evaluate(
    () =>
      new Promise<boolean>(resolve =>
        addEventListener('click', event => {
          resolve(event.defaultPrevented)
          event.preventDefault()
        })
      )
  )
  await page.locator('.balloon-games a').click({modifiers: ['ControlOrMeta']})
  expect(await prevented).toBe(false)
  await expect(page.locator('.is-flying')).toHaveCount(0)
  await expect(page.locator('body')).not.toHaveClass(/is-leaving/)
})

test('under reduced motion a click opens the link at once', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.clock.install()
  await page.goto('/')
  await page.locator('.balloon-games a').click()
  await expect(page).toHaveURL(games)
})

test('a page restored from the back-forward cache shows its balloons again, leaves nothing inert and refilters the one that flew', async ({
  page
}) => {
  await openAtRest(page)
  await page.locator('.balloon-games a').click()
  const {inflate, art} = await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}))
    const timing = (animation: Animation) => ({name: (animation as CSSAnimation).animationName, ...animation.effect!.getTiming()})
    const balloon = document.querySelector('.balloon-games')!
    return {
      inflate: balloon
        .querySelector('.balloon-float')!
        .getAnimations()
        .map(timing)
        .find(({name}) => name === 'inflate')!,
      art: balloon.querySelector('.balloon-art')!.getAnimations().map(timing)
    }
  })
  await expect(page.locator('.is-flying')).toHaveCount(0)
  await expect(page.locator('body')).not.toHaveClass(/is-leaving/)
  await expect(page.locator('[inert]')).toHaveCount(0)
  expect(art).toMatchObject([{name: 'refilter', delay: inflate.delay, duration: Number(inflate.duration) + 1000, easing: 'linear'}])
})
