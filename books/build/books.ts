import {readdirSync, readFileSync, statSync} from 'node:fs'
import path from 'node:path'
import {rehearse} from '../src/scripts/theatre/acting.ts'
import type {Cover, SceneDefinition, SpreadVoice, Tale} from '../src/scripts/theatre/tale.ts'
import {flightSeconds} from '../src/scripts/accordion/folds.ts'
import {planTale} from '../src/scripts/theatre/timeline.ts'

export type Recording = {file: string; bytes: number; seconds: number}
export type BookCard = {
  published: string
  title: string
  fullTitle: string
  description: string
  cover: Cover
  voice: Recording
  movie?: Recording
  accordion?: number[]
  author: string
  credits: string
}
export type Book = BookCard & {slug: string; folder: string; tale: Tale}

const recordingName = /^([a-z0-9-]+)\.[0-9a-f]{8}\.mp3$/
const movieName = /^([a-z0-9-]+)\.[0-9a-f]{8}\.mp4$/
const day = /^\d{4}-\d\d-\d\d$/
const isWholePositive = (value: unknown): boolean => Number.isInteger(value) && (value as number) > 0

const read = <Content>(folder: string, name: string): Content => JSON.parse(readFileSync(path.join(folder, name), 'utf8')) as Content

export const picturesInOrder = ({cover, scenes}: Pick<Tale, 'cover' | 'scenes'>): string[] => [
  ...new Set(
    [
      ...scenes.flatMap(scene => scene.items.flatMap(actor => [actor.s, ...(actor.k ?? []).map(([, changes]) => changes.s)])),
      cover.peek,
      ...cover.pictures.map(({name}) => name)
    ].filter(name => name !== undefined)
  )
]

export const pagesOf = (accordion: readonly number[]): string[] => accordion.map((_, page) => String(page + 1).padStart(2, '0'))

export const pictureFile = (folder: string, name: string): string => path.join(folder, 'pictures', `${name}.webp`)

const checkCard = ({slug, published, title, fullTitle, description, author, credits, cover, voice, movie}: Book): void => {
  const fields = {title, fullTitle, description, author, credits, 'cover.paper': cover.paper, 'cover.disc': cover.disc}
  const missing = Object.entries(fields).flatMap(([name, value]) => (value ? [] : [name]))
  if (!day.test(published)) missing.unshift('published')
  if (missing.length > 0) throw new Error(`${slug} needs ${missing.join(', ')} in book.json`)
  if (voice.file.match(recordingName)?.[1] !== slug || !isWholePositive(voice.bytes) || !isWholePositive(voice.seconds))
    throw new Error(`${slug} needs voice.file named ${slug}.<8 hex digits>.mp3 and whole numbers above 0 in voice.bytes and voice.seconds`)
  if (!movie) return
  if (movie.file.match(movieName)?.[1] !== slug || !isWholePositive(movie.bytes) || !(movie.seconds > 0 && movie.seconds <= voice.seconds))
    throw new Error(
      `${slug} needs movie.file named ${slug}.<8 hex digits>.mp4, a whole number above 0 in movie.bytes, and movie.seconds above 0 and within voice.seconds`
    )
}

const checkVoice = ({slug, tale}: Book): void => {
  tale.voice.forEach(({from, to, turn = to, words}, index) => {
    const start = index === 0 ? from : tale.voice[index - 1]!.to
    if (from !== start || !(to > from) || !(turn > from && turn <= to) || words.length === 0 || words.length % 2 !== 0)
      throw new Error(
        `${slug}, spread ${index + 1}: voice.json needs from at the end of the page before, to after it, turn between them, and a letter and a second for each word`
      )
  })
}

const checkScenes = ({slug, tale}: Book): void => {
  if (tale.pages.length !== tale.scenes.length || tale.pages.length !== tale.voice.length)
    throw new Error(`${slug} has ${tale.pages.length} pages, ${tale.scenes.length} scenes and ${tale.voice.length} spreads of voice`)
  planTale(tale).forEach((plan, index) => {
    try {
      rehearse(tale.scenes[index]!, plan, false)
    } catch (error) {
      throw new Error(`${slug}, spread ${index + 1}: ${(error as Error).message}`)
    }
  })
}

const checkAccordion = ({slug, folder, tale}: Book, accordion: readonly number[]): void => {
  if (tale.pages.length !== 1 || tale.voice.length !== 1)
    throw new Error(`${slug} needs its whole text on one page of text.json and its whole voice on one of voice.json`)
  const ends = [...accordion.slice(1), tale.voice[0]!.to]
  if (accordion[0] !== 0 || accordion.some((second, page) => !(ends[page]! - second >= flightSeconds)))
    throw new Error(
      `${slug} needs in accordion the second at which the voice comes to each page: 0 for the first one, and at least ${flightSeconds} s for each page`
    )
  for (const page of pagesOf(accordion)) statSync(pictureFile(folder, page))
}

const checkMovie = ({slug, tale}: Book): void => {
  if (tale.pages.length !== tale.voice.length)
    throw new Error(`${slug} has ${tale.pages.length} pages and ${tale.voice.length} spreads of voice`)
}

const check = (book: Book): Book => {
  const {folder, tale, movie, accordion} = book
  checkCard(book)
  checkVoice(book)
  if (accordion) checkAccordion(book, accordion)
  else if (movie) checkMovie(book)
  else checkScenes(book)
  for (const name of picturesInOrder(tale)) statSync(pictureFile(folder, name))
  return book
}

export const readBook = (folder: string): Book => {
  const card = read<BookCard>(folder, 'book.json')
  return check({
    ...card,
    slug: path.basename(folder),
    folder,
    tale: {
      title: card.title,
      cover: card.cover,
      pages: read<string[][]>(folder, 'text.json'),
      scenes: card.movie || card.accordion ? [] : read<SceneDefinition[]>(folder, 'scenes.json'),
      voice: read<SpreadVoice[]>(folder, 'voice.json'),
      turns: card.accordion
    }
  })
}

export const readBooks = (shelf: string): Book[] =>
  readdirSync(shelf, {withFileTypes: true})
    .filter(entry => entry.isDirectory())
    .map(entry => readBook(path.join(shelf, entry.name)))
    .sort((first, second) => first.published.localeCompare(second.published))
