import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import path from 'node:path'
import {test} from 'node:test'

const pngWidthAt = 16
const {icons} = JSON.parse(readFileSync('src/app/manifest.json', 'utf8')) as {icons: {src: string; sizes: string}[]}

const sizeOf = new Map([...icons, {src: '/app/apple-touch-icon.png', sizes: '180x180'}].map(({src, sizes}) => [src, sizes]))

for (const [src, sizes] of sizeOf)
  test(`the shelf cannot be put on the Home Screen: ${src} is ${sizes}`, () => {
    const picture = readFileSync(path.join('src', src))
    assert.equal(`${picture.readUInt32BE(pngWidthAt)}x${picture.readUInt32BE(pngWidthAt + 4)}`, sizes)
  })
