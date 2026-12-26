import {readdirSync, statSync} from 'node:fs'
import path from 'node:path'
import {type Book, pictureFile} from './books.ts'
import {packPictures} from './pack.ts'

const megabyte = 1_000_000
const plannedTales = 50
const limit = 600 * megabyte
const plannedFilms = 20
const limitOfFilms = 2500 * megabyte
const copiesDuringDeploy = 2
const copiesInSite = 3

export type TaleSize = {pages: number; voice: number; film?: number}

const sum = (numbers: number[]): number => numbers.reduce((total, number) => total + number, 0)

export const bytesIn = (folder: string): number =>
  sum(
    readdirSync(folder, {recursive: true, withFileTypes: true})
      .filter(entry => entry.isFile())
      .map(entry => statSync(path.join(entry.parentPath, entry.name)).size)
  )

export const sizeOf = (book: Book): TaleSize => {
  const {folder, cover, voice, film} = book
  const onCover = new Set([cover.peek, ...cover.pictures.map(({name}) => name)])
  const onShelf = [...onCover].map(name => statSync(pictureFile(folder, name)).size)
  const texts = bytesIn(folder) - bytesIn(path.join(folder, 'pictures'))
  if (film) return {pages: sum(onShelf) * copiesInSite + texts, voice: voice.bytes, film: film.bytes}
  return {pages: packPictures(book).length + sum(onShelf) * copiesInSite + texts, voice: voice.bytes}
}

const checkSpace = (what: string, count: number, total: number, limit: number): string => {
  const summary = `With ${count} ${what} of this size the books take ${Math.ceil(total / megabyte)} MB of the VPS during a deploy, of ${limit / megabyte} MB`
  if (total > limit) throw new Error(summary)
  return summary
}

const checkFilms = (films: TaleSize[]): string => {
  const count = Math.max(plannedFilms, films.length)
  const average = sum(films.map(({pages, voice, film = 0}) => pages * copiesDuringDeploy + voice + film)) / films.length
  return checkSpace('films', count, average * count, limitOfFilms)
}

export const checkDisk = (site: number, books: TaleSize[]): string => {
  const tales = books.filter(({film}) => film === undefined)
  const films = books.filter(({film}) => film !== undefined)
  const count = Math.max(plannedTales, tales.length)
  const shared = site - sum(books.map(({pages}) => pages))
  const average = sum(tales.map(({pages, voice}) => pages * copiesDuringDeploy + voice)) / tales.length
  const ofTales = checkSpace('tales', count, shared * copiesDuringDeploy + average * count, limit)
  return films.length > 0 ? `${ofTales}. ${checkFilms(films)}` : ofTales
}
