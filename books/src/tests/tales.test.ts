import assert from 'node:assert/strict'
import {cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {test, type TestContext} from 'node:test'
import {picturesInOrder, readBook, readBooks} from '../../build/books.ts'
import {bytesIn, checkDisk, sizeOf} from '../../build/disk.ts'
import {pack, packPictures} from '../../build/pack.ts'
import {readPack} from '../scripts/pack.ts'
import type {Tale} from '../scripts/theatre/tale.ts'

const shelf = 'src/andrew'
const mouse = path.join(shelf, 'mouse-and-bird')

const copyOfTale = (context: TestContext): string => {
  const folder = path.join(mkdtempSync(path.join(tmpdir(), 'books-')), 'mouse-and-bird')
  context.after(() => rmSync(path.dirname(folder), {recursive: true}))
  cpSync(mouse, folder, {recursive: true})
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
    from: '"озорство"',
    to: '"озорствво"',
    message: /spread 1: .*"озорствво"/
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
  {name: 'мышь', content: Buffer.from('one')},
  {name: 'fir', content: Buffer.from('second')}
])

for (const partLength of [1, 7, smallPack.length])
  test(`a picture comes out broken: the pack arrives in parts of ${partLength} bytes`, async () => {
    assert.deepEqual(await read(smallPack, partLength), [
      ['мышь', 'one'],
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

test('the disk of the server fills up: the size of 50 tales is checked from the size of one', () => {
  const fits = {pages: megabyte, voice: 9.8 * megabyte}
  assert.match(checkDisk(6 * megabyte, [fits]), /50 tales .* 600 MB .* of 600 MB/)
  assert.throws(() => checkDisk(6 * megabyte + 1, [fits]), /601 MB .* of 600 MB/)
})

test('the disk of the server fills up: more than 50 tales count as they are', () => {
  const tales = Array.from({length: 60}, () => ({pages: megabyte, voice: 8 * megabyte}))
  assert.match(checkDisk(60 * megabyte, tales), /60 tales .* 600 MB/)
  assert.throws(() => checkDisk(60 * megabyte + 1, tales), /60 tales/)
})

test('the disk of the server fills up: files in folders count too', context => {
  const folder = copyOfTale(context)
  const before = bytesIn(folder)
  writeFileSync(path.join(folder, 'pictures', 'new.webp'), 'x'.repeat(100))
  assert.equal(bytesIn(folder) - before, 100)
})

test('the disk of the server fills up: a tale counts with its share picture, its text and the pictures of its cover', context => {
  const folder = copyOfTale(context)
  const {pages, voice} = sizeOf(readBook(folder))
  assert.equal(voice, 7639607)
  const grow = (file: string): number => {
    writeFileSync(path.join(folder, file), Buffer.concat([readFileSync(path.join(folder, file)), Buffer.alloc(100, ' ')]))
    return sizeOf(readBook(folder)).pages - pages
  }
  assert.equal(grow('share.jpg'), 100)
  assert.equal(grow('text.json'), 200)
  assert.equal(grow('pictures/truck.webp'), 300)
  assert.equal(grow('pictures/star.webp'), 700)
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
  change(folder, 'text.json', '[', '[["Ещё страница."],')
  assert.throws(() => readBook(folder), /12 pages and 11 spreads/)
})

test('the disk of the server fills up: a movie counts with its video and not with a pack of pictures', context => {
  const {pages, voice, movie: video} = sizeOf(readBook(copyOfMovie(context)))
  assert.deepEqual([voice, video], [7639607, 60_000_000])
  assert.ok(pages < sizeOf(readBook(mouse)).pages)
})

test('the disk of the server fills up: 20 movies have a room of their own and leave that of the tales as it is', () => {
  const tale = {pages: megabyte, voice: 9.8 * megabyte}
  const sun = {pages: megabyte, voice: 8 * megabyte, movie: 115 * megabyte}
  assert.match(checkDisk(7 * megabyte, [tale, sun]), /50 tales .* 600 MB .* of 600 MB\. With 20 movies .* 2500 MB .* of 2500 MB/)
  assert.throws(() => checkDisk(7 * megabyte, [tale, {...sun, movie: sun.movie + 1}]), /20 movies .* 2501 MB/)
})

test('the disk of the server fills up: more than 20 movies count as they are', () => {
  const movies = Array.from({length: 25}, () => ({pages: megabyte, voice: 8 * megabyte, movie: 90 * megabyte}))
  const tale = {pages: megabyte, voice: megabyte}
  assert.match(checkDisk(26 * megabyte, [tale, ...movies]), /25 movies .* 2500 MB/)
})
