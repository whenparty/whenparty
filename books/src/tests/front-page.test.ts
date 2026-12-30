import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {test} from 'node:test'
import {JSDOM} from 'jsdom'

test('a new tale changes the picture of the front page: the page shows one drawn picture, whose first book is mouse-and-bird', context => {
  const output = mkdtempSync(path.join(tmpdir(), 'books-'))
  context.after(() => rmSync(output, {recursive: true}))
  const render = (template: string): Document => {
    const [page] = JSON.parse(
      execFileSync('node_modules/.bin/eleventy', [`--input=${template}`, `--output=${output}`, '--to=json'], {encoding: 'utf8'})
    ) as {content: string}[]
    return new JSDOM(page!.content).window.document
  }
  const shown = [...render('src/index.njk').querySelectorAll('img, .book')]
  assert.deepEqual(
    shown.map(element => element.getAttribute('src')),
    ['/pictures/andrews-books.webp']
  )
  assert.ok(render('scripts/front-picture/picture.njk').querySelector('.book')!.classList.contains('cover-mouse-and-bird'))
})
