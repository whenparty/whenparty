import {writeFileSync} from 'node:fs'
import {chromium} from '@playwright/test'
import {preview} from 'vite'

const [slug] = process.argv.slice(2)
if (!slug) throw new Error('usage: node scripts/share.ts <book>')

const mostBytes = 200_000
const onlyTheShelf = `
  .site-header, .to-shelf, #page h1, .mouse, .listen {display: none}
  #page {--book: 330px; min-height: 0; padding: 0}
  .board {margin: 34px auto 0; padding: 0}
`

const site = await preview({logLevel: 'error', preview: {port: 0}})
const browser = await chromium.launch({channel: 'chrome'})
const page = await browser.newPage({viewport: {width: 1200, height: 630}, reducedMotion: 'reduce'})
await page.goto(new URL(`andrew/${slug}/`, site.resolvedUrls!.local[0]).href)
await page.addStyleTag({content: onlyTheShelf})
await page.evaluate(() => document.fonts.ready)

let quality = 90
let picture = await page.screenshot({type: 'jpeg', quality})
while (picture.length >= mostBytes) picture = await page.screenshot({type: 'jpeg', quality: (quality -= 5)})
writeFileSync(`src/andrew/${slug}/share.jpg`, picture)
console.log(`share.jpg ${Math.round(picture.length / 1000)} KB, quality ${quality}`)

await browser.close()
await site.close()
