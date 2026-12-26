import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {test} from 'node:test'

test('a new tale changes the picture of the front page: its first book is mouse-and-bird, also where movies are closed', context => {
  const output = mkdtempSync(path.join(tmpdir(), 'books-'))
  context.after(() => rmSync(output, {recursive: true}))
  const pages = JSON.parse(
    execFileSync('node_modules/.bin/eleventy', ['--input=src/index.njk', `--output=${output}`, '--to=json'], {encoding: 'utf8'})
  ) as {url: string; content: string}[]
  assert.deepEqual(
    pages.map(({url, content}) => [url, /class="book cover-([a-z0-9-]+)"/.exec(content)?.[1]]),
    [
      ['/', 'mouse-and-bird'],
      ['/books-only/', 'mouse-and-bird']
    ]
  )
})
