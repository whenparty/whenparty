import {globSync, readFileSync} from 'node:fs'
import path from 'node:path'
import type {Packed} from './pack.ts'

const types: {readonly [extension: string]: string} = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2'
}
export const scenesOfTale = /^assets\/tale-/
const booksOnly = 'books-only/'
const pageOfClosedMovie = /^books-only\/andrew\/.+\/index\.html$/

export const offlineFiles = (dist: string): Packed[] => {
  const files = globSync('**/*.*', {cwd: dist})
  return files
    .filter(file => types[path.extname(file)] && !scenesOfTale.test(file) && !pageOfClosedMovie.test(file))
    .filter(file => !files.includes(booksOnly + file) || pageOfClosedMovie.test(booksOnly + file))
    .map(file => ({
      name: `/${file.replace(booksOnly, '').replace(/(^|\/)index\.html$/, '$1')}`,
      type: types[path.extname(file)],
      content: readFileSync(path.join(dist, file))
    }))
    .sort((one, other) => (one.name < other.name ? -1 : 1))
}
