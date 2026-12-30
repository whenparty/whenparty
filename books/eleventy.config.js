import {createHash} from 'node:crypto'
import {cpSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import path from 'node:path'
import {readBooks} from './build/books.ts'
import {packPictures} from './build/pack.ts'
import {closedFolder} from './build/shelves.ts'
import {phrase} from './src/translations/phrase.ts'

const contentHash = file => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8)

const writeTales = pages => {
  for (const book of readBooks('src/andrew')) {
    const folder = path.join(pages, 'andrew', book.slug)
    mkdirSync(folder, {recursive: true})
    writeFileSync(path.join(folder, 'tale.json'), JSON.stringify(book.tale))
    if (!book.movie) writeFileSync(path.join(folder, 'pictures.bin'), packPictures(book))
    cpSync(path.join(book.folder, 'share.jpg'), path.join(pages, 'public', 'andrew', book.slug, 'share.jpg'))
  }
}

export default function (eleventyConfig) {
  eleventyConfig.addGlobalData('siteUrl', 'https://books.when.party')
  eleventyConfig.addPassthroughCopy({
    'src/scripts': 'scripts',
    'src/translations': 'translations',
    'src/styles': 'styles',
    'src/fonts': 'fonts',
    'src/pictures': 'pictures',
    'src/app/manifest.json': 'app/manifest.json',
    'src/fonts/alice-license.txt': 'public/licenses/alice.txt'
  })
  eleventyConfig.addPassthroughCopy('src/andrew/*/pictures/*.webp')
  eleventyConfig.addPassthroughCopy({'src/app/*.png': 'public/app'})
  eleventyConfig.addFilter('shareUrl', book => `/andrew/${book.slug}/share.jpg?v=${contentHash(path.join(book.folder, 'share.jpg'))}`)
  eleventyConfig.addFilter('phrase', phrase)
  eleventyConfig.addFilter('publicUrl', url => url.replace(`/${closedFolder}/`, '/'))
  eleventyConfig.on('eleventy.after', ({directories}) => writeTales(directories.output))

  return {
    dir: {input: 'src', includes: '_includes', output: '.pages'}
  }
}
