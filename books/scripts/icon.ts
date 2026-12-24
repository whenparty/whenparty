import {readFileSync, writeFileSync} from 'node:fs'
import {chromium} from '@playwright/test'
import type {BookCard} from '../build/books.ts'

const folder = 'src/andrew/mouse-and-bird'
const files = {'icon-512.png': 512, 'icon-192.png': 192, 'apple-touch-icon.png': 180}
const {cover} = JSON.parse(readFileSync(`${folder}/book.json`, 'utf8')) as BookCard
const mouse = readFileSync(`${folder}/pictures/mouse_laugh.webp`).toString('base64')

const browser = await chromium.launch({channel: 'chrome'})
for (const [file, size] of Object.entries(files)) {
  const page = await browser.newPage({viewport: {width: size, height: size}})
  await page.setContent(`
    <style>
      body {margin: 0; height: 100vh; background: ${cover.paper}}
      .disc {position: absolute; inset: 11vw; overflow: hidden; background: ${cover.disc}; border: 2.4vw solid #ffc93d; border-radius: 50%}
      img {position: absolute; left: 1vw; top: 6vw; height: 91vw}
    </style>
    <div class="disc"><img src="data:image/webp;base64,${mouse}"></div>
  `)
  await page.locator('img').evaluate((picture: HTMLImageElement) => picture.decode())
  const png = await page.screenshot()
  writeFileSync(`src/app/${file}`, png)
  console.log(`${file} ${Math.round(png.length / 1000)} KB`)
  await page.close()
}
await browser.close()
