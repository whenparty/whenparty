import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {globSync, mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {test, type TestContext} from 'node:test'
import {JSDOM} from 'jsdom'

const closedIn = (text: string, country: RegExp): string[] => [...text.matchAll(country)].map(([, code]) => code!).sort()

test('a viewer gets a movie in a country where its licence forbids it: nginx and the rule of Cloudflare close the same countries', () => {
  const nginx = closedIn(readFileSync('nginx.conf', 'utf8'), /^ {4}([A-Z][A-Z0-9]) 1;$/gm)
  const cloudflare = closedIn(readFileSync('docs/movie-countries.md', 'utf8'), /"([A-Z][A-Z0-9])"/g)
  assert.ok(nginx.length > 30)
  assert.deepEqual(nginx, cloudflare)
})

const builtPages = (context: TestContext): Map<string, Document> => {
  const output = mkdtempSync(path.join(tmpdir(), 'books-'))
  context.after(() => rmSync(output, {recursive: true}))
  execFileSync('node_modules/.bin/eleventy', [`--output=${output}`, '--quiet'])
  const files = globSync('**/index.html', {cwd: output})
  return new Map(files.map(file => [`/${path.dirname(file)}/`, new JSDOM(readFileSync(path.join(output, file))).window.document]))
}

test('a viewer loses the voice or the text of a movie where its picture is closed, or gets a page that asks for the movie', context => {
  const pages = builtPages(context)
  const books = (address: string): string[] => [...(pages.get(address)?.querySelectorAll('.book') ?? [])].map(({id}) => id)
  assert.ok(books('/andrew/').includes('new-sun'))
  assert.deepEqual(books('/movies-closed/andrew/'), books('/andrew/'))

  const texts = (address: string): string[] =>
    [...(pages.get(address)?.querySelectorAll('#text p') ?? [])].map(({textContent}) => textContent)
  assert.ok(texts('/andrew/new-sun/').length > 10)
  assert.deepEqual(texts('/movies-closed/andrew/new-sun/'), texts('/andrew/new-sun/'))

  const page = pages.get('/movies-closed/andrew/new-sun/')!
  assert.match(page.querySelector('audio')!.getAttribute('src')!, /^\/voice\/new-sun\./)
  assert.equal(page.querySelector('details')!.open, true)

  const closed = [...pages].filter(([address]) => address.startsWith('/movies-closed/'))
  assert.deepEqual(
    closed.filter(([, {documentElement}]) => documentElement.outerHTML.includes('/movies/')).map(([address]) => address),
    []
  )
})

test('a viewer does not see why a movie is missing where its licence closes it, or is told so elsewhere', context => {
  const pages = builtPages(context)
  const reason = 'Мультик оживила нейросеть MiniMax\u00a0H3. Её лицензия не разрешает показывать его в\u00a0вашей стране.'
  const told = (part: string): Record<string, string> =>
    Object.fromEntries(
      [...pages].flatMap(([address, page]) => [...page.querySelectorAll(part)].map(({textContent}) => [address, textContent.trim()]))
    )
  assert.deepEqual(told('#closed-movie'), {'/movies-closed/andrew/': reason, '/movies-closed/andrew/new-sun/': reason})
  assert.deepEqual(told('.not-shown'), {'/movies-closed/andrew/new-sun/': `${reason} Сказку можно послушать и прочитать здесь.`})
})
