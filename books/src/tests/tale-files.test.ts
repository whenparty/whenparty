import assert from 'node:assert/strict'
import {test} from 'node:test'
import {type Built, filesOfTales} from '../../build/tales.ts'

const chunk = (fileName: string, code: string, moduleIds: string[] = [], imports: string[] = []) =>
  ({type: 'chunk', fileName, code, moduleIds, imports}) as const
const asset = (fileName: string, source: string, originalFileNames: string[]) =>
  ({type: 'asset', fileName, source, originalFileNames}) as const
const built = (...files: Built[string][]): Built => Object.fromEntries(files.map(file => [file.fileName, file]))

const mouse = {slug: 'mouse', voice: {file: 'mouse.12345678.mp3', bytes: 700, seconds: 1}}
const site = built(
  chunk('assets/shelf-1.js', 'shelf', [], ['assets/theatre-1.js']),
  chunk('assets/theatre-1.js', 'theatre'),
  chunk('assets/tale-1.js', 'мышь', ['/books/.pages/andrew/mouse/tale.json'], ['assets/theatre-1.js', 'assets/tale-common.js']),
  chunk('assets/tale-common.js', 'both', [], ['assets/tale-1.js']),
  chunk('assets/tale-2.js', 'dormouse', ['/books/.pages/andrew/dormouse/tale.json']),
  asset('assets/pictures-1.bin', '12345', ['andrew/mouse/pictures.bin']),
  asset('assets/pictures-2.bin', '123', ['andrew/dormouse/pictures.bin'])
)

test('a saved tale lacks a file: its files are its scenes with what the shelf does not store, its pictures and its voice, with their sizes', () => {
  assert.deepEqual(filesOfTales(site, [mouse]), {
    mouse: [
      {url: '/assets/tale-1.js', bytes: 8},
      {url: '/assets/tale-common.js', bytes: 4},
      {url: '/assets/pictures-1.bin', bytes: 5},
      {url: '/voice/mouse.12345678.mp3', bytes: 700}
    ]
  })
})

for (const [name, missing] of [
  ['scenes', 'assets/tale-1.js'],
  ['pictures', 'assets/pictures-1.bin']
] as const)
  test(`a saved tale lacks a file: the build stops when it does not find the ${name}`, () => {
    const {[missing]: _, ...rest} = site
    assert.throws(() => filesOfTales(rest, [mouse]), new RegExp(`mouse .*${name}`))
  })

test('«Сохранено» lies: a movie has no list of files, because the app does not save it', () => {
  const movie = {file: 'sun.12345678.mp4', bytes: 1, seconds: 1}
  assert.deepEqual(filesOfTales(site, [{...mouse, slug: 'sun', movie}]), {})
})
