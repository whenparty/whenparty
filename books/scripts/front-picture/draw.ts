import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {chromium} from '@playwright/test'

const size = {width: 336, height: 210}
const pixelsPerPoint = 4
const quality = 0.65
const file = 'src/pictures/andrews-books.webp'

const eleventy = ['--input=scripts/front-picture/picture.njk', '--output=.pages', '--to=json']
const [{content}] = JSON.parse(execFileSync('node_modules/.bin/eleventy', eleventy, {encoding: 'utf8'})) as [{content: string}]

const browser = await chromium.launch({channel: 'chrome'})
const page = await browser.newPage({viewport: size, deviceScaleFactor: pixelsPerPoint})
await page.route('**', route => {
  const {pathname} = new URL(route.request().url())
  return route.fulfill(pathname === '/' ? {contentType: 'text/html', body: content} : {path: `src${pathname}`})
})
await page.goto('http://picture.test/', {waitUntil: 'networkidle'})
const png = (await page.screenshot()).toString('base64')

const webp = await page.evaluate(
  async ([png, quality]) => {
    const picture = new Image()
    picture.src = `data:image/png;base64,${png}`
    await picture.decode()
    const canvas = document.createElement('canvas')
    canvas.width = picture.width
    canvas.height = picture.height
    canvas.getContext('2d')!.drawImage(picture, 0, 0)
    return canvas.toDataURL('image/webp', quality)
  },
  [png, quality] as const
)
const picture = Buffer.from(webp.split(',')[1]!, 'base64')
writeFileSync(file, picture)
console.log(`${file} ${Math.round(picture.length / 1000)} KB`)
await browser.close()
