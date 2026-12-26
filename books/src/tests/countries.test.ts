import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {test} from 'node:test'

const closedIn = (text: string, country: RegExp): string[] => [...text.matchAll(country)].map(([, code]) => code!).sort()

test('a viewer gets a movie in a country where its licence forbids it: nginx and the rule of Cloudflare close the same countries', () => {
  const nginx = closedIn(readFileSync('nginx.conf', 'utf8'), /^ {4}([A-Z][A-Z0-9]) 1;$/gm)
  const cloudflare = closedIn(readFileSync('docs/movie-countries.md', 'utf8'), /"([A-Z][A-Z0-9])"/g)
  assert.ok(nginx.length > 30)
  assert.deepEqual(nginx, cloudflare)
})

test('a viewer loses the books where movies are closed: the front page there speaks of the books alone', context => {
  const output = mkdtempSync(path.join(tmpdir(), 'books-'))
  context.after(() => rmSync(output, {recursive: true}))
  const pages = JSON.parse(
    execFileSync('node_modules/.bin/eleventy', ['--input=src/index.njk', `--output=${output}`, '--to=json'], {encoding: 'utf8'})
  ) as {url: string; content: string}[]
  const saysThatOneIsOut = pages.map(({url, content}) => [url, content.includes('The first one is out')])
  assert.deepEqual(saysThatOneIsOut, [
    ['/', false],
    ['/books-only/', true]
  ])
})
