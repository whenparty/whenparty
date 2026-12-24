import AxeBuilder from '@axe-core/playwright'
import {test as base, expect} from '@playwright/test'
import {FakeInternet} from './internet.js'

const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const plateWidth = 16

export const test = base.extend({
  internet: async ({}, use) => {
    const internet = new FakeInternet()
    await internet.connect()
    await use(internet)
    await internet.stop()
  },
  problems: async ({internet}, use) => {
    const problems = []
    await use(problems)
    const refused = internet.requests.filter(({status}) => status >= 400).map(({status, url}) => `${status} ${url}`)
    expect([...problems, ...refused], 'refused requests, blocked content and errors on the page').toEqual([])
  },
  page: async ({page, problems}, use) => {
    await page.exposeFunction('reportBlocked', text => problems.push(text))
    await page.addInitScript(() =>
      document.addEventListener('securitypolicyviolation', ({effectiveDirective, blockedURI}) =>
        window.reportBlocked(`${effectiveDirective} blocked ${blockedURI || 'inline'}`)
      )
    )
    page.on('pageerror', ({message}) => problems.push(message))
    await use(page)
  }
})

export const expectPictures = async (container, kind) => {
  const kinds = await container.evaluate(async (element, plateWidth) => {
    const seen = new Set()
    for (const image of element.querySelectorAll('img')) {
      image.scrollIntoView()
      while (!image.complete) await new Promise(requestAnimationFrame)
      seen.add(image.naturalWidth === 0 ? 'broken' : image.naturalWidth === plateWidth ? 'plate' : 'picture')
    }
    scrollTo(0, 0)
    return [...seen]
  }, plateWidth)
  expect(kinds).toEqual([kind])
}

export const expectStyled = page =>
  expect.poll(() => page.evaluate(() => document.querySelector('link[rel=stylesheet]').sheet?.cssRules.length ?? 0)).toBeGreaterThan(0)

export const storedFiles = page =>
  page.evaluate(async () => {
    const files = []
    for (const name of await caches.keys())
      for (const {url} of await (await caches.open(name)).keys()) files.push({storage: name, path: new URL(url).pathname})
    return files
  })

export const expectAccessible = async (page, elements) => {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({colorScheme})
    const {violations, passes} = await new AxeBuilder({page}).withTags(wcag).analyze()
    expect(violations.map(({id, nodes}) => `${id}: ${nodes.map(({html}) => html.slice(0, 120)).join(' ')}`)).toEqual([])
    const checked = passes.find(({id}) => id === 'color-contrast')?.nodes.map(({target}) => target.join(' ')) ?? []
    expect(checked, `color-contrast checked these elements in the ${colorScheme} scheme`).toEqual(expect.arrayContaining(elements))
  }
}

export {expect}
