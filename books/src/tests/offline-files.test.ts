import assert from 'node:assert/strict'
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {test} from 'node:test'
import {offlineFiles} from '../../build/offline.ts'

const built = {
  'index.html': undefined,
  'andrew/index.html': undefined,
  'books-only/index.html': ['/', 'text/html; charset=utf-8'],
  'books-only/andrew/index.html': ['/andrew/', 'text/html; charset=utf-8'],
  'books-only/andrew/new-sun/index.html': undefined,
  'andrew/new-sun/index.html': ['/andrew/new-sun/', 'text/html; charset=utf-8'],
  'andrew/mouse-and-bird/index.html': ['/andrew/mouse-and-bird/', 'text/html; charset=utf-8'],
  'assets/site-aaaaaaaa.css': ['/assets/site-aaaaaaaa.css', 'text/css'],
  'assets/theatre-aaaaaaaa.js': ['/assets/theatre-aaaaaaaa.js', 'text/javascript'],
  'assets/wood-aaaaaaaa.svg': ['/assets/wood-aaaaaaaa.svg', 'image/svg+xml'],
  'assets/star-aaaaaaaa.webp': ['/assets/star-aaaaaaaa.webp', 'image/webp'],
  'assets/alice-aaaaaaaa.woff2': ['/assets/alice-aaaaaaaa.woff2', 'font/woff2'],
  'assets/manifest-aaaaaaaa.json': ['/assets/manifest-aaaaaaaa.json', 'application/manifest+json'],
  'assets/tale-aaaaaaaa.js': undefined,
  'assets/pictures-aaaaaaaa.bin': undefined,
  'andrew/mouse-and-bird/share.jpg': undefined,
  'app/icon-512.png': undefined,
  'licenses/alice.txt': undefined
} as const

test('the app takes a tale without a press, promises a movie that it cannot show, or lacks a file of a page: of the built site, it stores the shelf without movies, the other pages and what they load before a press', context => {
  const dist = mkdtempSync(path.join(tmpdir(), 'books-'))
  context.after(() => rmSync(dist, {recursive: true}))
  for (const file of Object.keys(built)) {
    mkdirSync(path.dirname(path.join(dist, file)), {recursive: true})
    writeFileSync(path.join(dist, file), file)
  }
  const stored = offlineFiles(dist).map(({name, type, content}) => [String(content), [name, type]])
  assert.deepEqual(Object.fromEntries(stored), Object.fromEntries(Object.entries(built).filter(([, kept]) => kept)))
})
