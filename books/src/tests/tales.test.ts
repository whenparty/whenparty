import assert from 'node:assert/strict'
import {cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {test, type TestContext} from 'node:test'
import {picturesInOrder, readBook, readBooks} from '../../build/books.ts'
import {bytesIn, checkDisk} from '../../build/disk.ts'
import {pack, packPictures} from '../../build/pack.ts'
import {readPack} from '../scripts/pack.ts'
import type {Tale} from '../scripts/theatre/tale.ts'

const shelf = 'src/andrew'
const mouse = path.join(shelf, 'mouse-and-bird')

const copyOfTale = (context: TestContext, tale = mouse): string => {
  const folder = path.join(mkdtempSync(path.join(tmpdir(), 'books-')), path.basename(tale))
  context.after(() => rmSync(path.dirname(folder), {recursive: true}))
  cpSync(tale, folder, {recursive: true})
  return folder
}

const change = (folder: string, file: string, from: string, to: string): void => {
  const text = readFileSync(path.join(folder, file), 'utf8')
  assert.ok(text.includes(from), `${file} has no ${from}`)
  writeFileSync(path.join(folder, file), text.replace(from, to))
}

test('a tale comes out broken: every tale on the shelf passes the checks of the build', () => {
  assert.deepEqual(
    readBooks(shelf)
      .map(({slug}) => slug)
      .sort(),
    readdirSync(shelf, {withFileTypes: true})
      .flatMap(entry => (entry.isDirectory() ? [entry.name] : []))
      .sort()
  )
})

test('a tale comes out broken: the tales stand on the shelf in the order in which they came out', context => {
  const mouseFolder = copyOfTale(context)
  const newer = path.join(path.dirname(mouseFolder), 'cat')
  cpSync(mouse, newer, {recursive: true})
  change(newer, 'book.json', '2026-12-23', '2026-12-24')
  change(newer, 'book.json', 'mouse-and-bird.074efdad', 'cat.074efdad')
  assert.deepEqual(
    readBooks(path.dirname(newer)).map(({slug}) => slug),
    ['mouse-and-bird', 'cat']
  )
})

const faults = [
  {
    name: 'a scene waits for words that the text lacks',
    file: 'scenes.json',
    from: '"cam": [\n      [\n        "',
    to: '"cam": [\n      [\n        "no such words ',
    message: /spread 1: .*"no such words /
  },
  {
    name: 'a scene names a picture that is not there',
    file: 'scenes.json',
    from: '"snowman"',
    to: '"snowwoman"',
    message: /snowwoman\.webp/
  },
  {
    name: 'the recording has the name of another tale',
    file: 'book.json',
    from: 'mouse-and-bird.074efdad',
    to: 'cat.074efdad',
    message: /needs voice\.file/
  },
  {name: 'the recording has no size', file: 'book.json', from: '7639607', to: '0', message: /needs voice\.file/},
  {name: 'the recording has no length', file: 'book.json', from: '"seconds": 637', to: '"seconds": 636.5', message: /needs voice\.file/}
]

for (const {name, file, from, to, message} of faults)
  test(`a tale comes out broken: ${name}`, context => {
    const folder = copyOfTale(context)
    change(folder, file, from, to)
    assert.throws(() => readBook(folder), message)
  })

for (const field of ['published', 'title', 'fullTitle', 'description', 'author', 'credits'])
  test(`a tale comes out broken: its card has no ${field}`, context => {
    const folder = copyOfTale(context)
    change(folder, 'book.json', `"${field}": "`, `"${field}": "", "before": "`)
    assert.throws(() => readBook(folder), new RegExp(`mouse-and-bird needs ${field} in book.json`))
  })

const voiceFaults: {name: string; spoil: (pages: Tale['voice']) => void}[] = [
  {name: 'a page of the voice has no start', spoil: ([, page]) => Reflect.deleteProperty(page!, 'from')},
  {name: 'a page of the voice has no end', spoil: ([, page]) => Reflect.deleteProperty(page!, 'to')},
  {name: 'a page of the voice ends as it starts', spoil: ([page]) => (page!.to = page!.from)},
  {name: 'a page turns before its voice starts', spoil: ([, page]) => (page!.turn = page!.from)},
  {name: 'a page turns after its voice has ended', spoil: ([, page]) => (page!.turn = page!.to + 0.5)},
  {name: 'the voice skips a second between two pages', spoil: ([, page]) => (page!.from += 1)},
  {name: 'a page of the voice has no words', spoil: ([, page]) => (page!.words = [])},
  {name: 'a spoken word has no second', spoil: ([, page]) => page!.words.pop()}
]

for (const {name, spoil} of voiceFaults)
  test(`a tale comes out broken: ${name}`, context => {
    const folder = copyOfTale(context)
    const file = path.join(folder, 'voice.json')
    const pages = JSON.parse(readFileSync(file, 'utf8')) as Tale['voice']
    spoil(pages)
    writeFileSync(file, JSON.stringify(pages))
    assert.throws(() => readBook(folder), /mouse-and-bird, spread [12]: voice\.json needs/)
  })

test('a tale comes out broken: a page has no scene', context => {
  const folder = copyOfTale(context)
  const scenes = JSON.parse(readFileSync(path.join(folder, 'scenes.json'), 'utf8')) as unknown[]
  writeFileSync(path.join(folder, 'scenes.json'), JSON.stringify(scenes.slice(1)))
  assert.throws(() => readBook(folder), /11 pages, 10 scenes and 11 spreads/)
})

const read = async (content: Uint8Array, partLength: number): Promise<[string, string][]> => {
  async function* parts(): AsyncGenerator<Uint8Array> {
    for (let start = 0; start < content.length; start += partLength) yield content.subarray(start, start + partLength)
  }
  const pictures: [string, string][] = []
  for await (const {entry, bytes} of readPack(parts())) pictures.push([entry.name, new TextDecoder().decode(bytes)])
  return pictures
}

const smallPack = pack([
  {name: 'mouse×2', content: Buffer.from('one')},
  {name: 'fir', content: Buffer.from('second')}
])

for (const partLength of [1, 7, smallPack.length])
  test(`a picture comes out broken: the pack arrives in parts of ${partLength} bytes`, async () => {
    assert.deepEqual(await read(smallPack, partLength), [
      ['mouse×2', 'one'],
      ['fir', 'second']
    ])
  })

test('a picture comes out broken: the pack ends too early', async () => {
  await assert.rejects(read(smallPack.subarray(0, -1), 5), /ended too early/)
})

test('a picture arrives after its scene: the pack holds the pictures in the order of the tale', async () => {
  const book = readBook(mouse)
  const names = (await read(packPictures(book), 65536)).map(([name]) => name)
  assert.deepEqual(names, picturesInOrder(book.tale))
  assert.deepEqual(names.slice(0, 3), ['fir', 'tree', 'bush'])
})

const megabyte = 1_000_000

test('the disk of the server fills up, or a movie of an hour stops the build: the books count as they are, the site twice for the deploy', () => {
  const tale = {voice: {bytes: 8 * megabyte}}
  const movieOfAnHour = {voice: {bytes: 44 * megabyte}, movie: {bytes: 600 * megabyte}}
  const books = [tale, movieOfAnHour, {voice: {bytes: 8 * megabyte}, movie: {bytes: 2380 * megabyte}}]
  assert.match(checkDisk(30 * megabyte, books), /3100 MB .* of 3100 MB/)
  assert.throws(() => checkDisk(30 * megabyte + 1, books), /3101 MB .* of 3100 MB/)
})

test('the disk of the server fills up: files in folders count too', context => {
  const folder = copyOfTale(context)
  const before = bytesIn(folder)
  writeFileSync(path.join(folder, 'pictures', 'new.webp'), 'x'.repeat(100))
  assert.equal(bytesIn(folder) - before, 100)
})

const movie = {file: 'mouse-and-bird.12345678.mp4', bytes: 60_000_000, seconds: 636.5}

const copyOfMovie = (context: TestContext, changes: object = {}): string => {
  const folder = copyOfTale(context)
  const card = JSON.parse(readFileSync(path.join(folder, 'book.json'), 'utf8')) as object
  writeFileSync(path.join(folder, 'book.json'), JSON.stringify({...card, movie: {...movie, ...changes}}))
  rmSync(path.join(folder, 'scenes.json'))
  return folder
}

test('a tale comes out broken: a movie needs no scenes', context => {
  assert.deepEqual(readBook(copyOfMovie(context)).tale.scenes, [])
})

for (const changes of [
  {file: 'cat.12345678.mp4'},
  {file: 'mouse-and-bird.mp4'},
  {file: 'mouse-and-bird.12345678.mp3'},
  {bytes: 0},
  {seconds: 0},
  {seconds: 637.1}
])
  test(`a tale comes out broken: a movie with ${JSON.stringify(changes)}`, context => {
    assert.throws(() => readBook(copyOfMovie(context, changes)), /mouse-and-bird needs movie\.file/)
  })

test('a tale comes out broken: a movie that ends with its recording passes', context => {
  assert.equal(readBook(copyOfMovie(context, {seconds: 637})).movie!.seconds, 637)
})

test('a tale comes out broken: a movie has more pages than spreads of voice', context => {
  const folder = copyOfMovie(context)
  change(folder, 'text.json', '[', '[["One more page."],')
  assert.throws(() => readBook(folder), /12 pages and 11 spreads/)
})

const mama = path.join(shelf, 'mouse-and-mama-nastya')
const endOfVoice = 284.2

const accordionOf = (context: TestContext, accordion: number[]): string => {
  const folder = copyOfTale(context, mama)
  const card = JSON.parse(readFileSync(path.join(folder, 'book.json'), 'utf8')) as object
  writeFileSync(path.join(folder, 'book.json'), JSON.stringify({...card, accordion}))
  return folder
}

for (const {name, seconds} of [
  {name: 'has no pages', seconds: []},
  {name: 'does not start with its first page', seconds: [1, 20]},
  {name: 'turns a page before the camera has come to the one before', seconds: [0, 20, 22.7]},
  {name: 'goes back', seconds: [0, 40, 20]},
  {name: 'ends before the camera has come to the last page', seconds: [0, endOfVoice - 2.7]}
])
  test(`a tale comes out broken: an accordion that ${name}`, context => {
    assert.throws(() => readBook(accordionOf(context, seconds)), /mouse-and-mama-nastya needs in accordion .* at least 2\.8 s/)
  })

test('a tale comes out broken: an accordion passes when the camera has just the time to come to each page', context => {
  assert.deepEqual(readBook(accordionOf(context, [0, 2.8, 20, 281])).tale.turns, [0, 2.8, 20, 281])
})

test('a tale comes out broken: a page of an accordion has no picture', context => {
  const folder = copyOfTale(context, mama)
  rmSync(path.join(folder, 'pictures', '30.webp'))
  assert.throws(() => readBook(folder), /30\.webp/)
})

for (const file of ['text.json', 'voice.json'])
  test(`a tale comes out broken: ${file} of an accordion has a second page`, context => {
    const folder = copyOfTale(context, mama)
    const [page] = JSON.parse(readFileSync(path.join(folder, file), 'utf8')) as [Tale['voice'][number]]
    writeFileSync(path.join(folder, file), JSON.stringify([page, file === 'voice.json' ? {...page, from: page.to, to: page.to + 1} : page]))
    assert.throws(() => readBook(folder), /mouse-and-mama-nastya needs its whole text on one page/)
  })

test('a picture arrives after its scene: the pack of an accordion holds the table, the back of the paper and the pages in their order', async () => {
  const names = (await read(packPictures(readBook(mama)), 65536)).map(([name]) => name)
  assert.deepEqual(names, ['wood', 'paper', ...Array.from({length: 30}, (_, page) => String(page + 1).padStart(2, '0'))])
})
