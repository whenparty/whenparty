import {type Book, readBooks} from './books.ts'

type ShownBook = Book & {isClosed?: boolean}

export const closedFolder = 'movies-closed'

const closeMovie = ({movie, ...book}: Book): ShownBook => ({...book, isClosed: movie !== undefined})

export const readShelves = (folder: string): {address: string; books: ShownBook[]}[] => {
  const books = readBooks(folder)
  return [
    {address: '', books},
    {address: `/${closedFolder}`, books: books.map(closeMovie)}
  ]
}

export const readPagesOfTales = (folder: string): (ShownBook & {shelf: string})[] =>
  readShelves(folder).flatMap(({address, books}) =>
    books.filter(({isClosed}) => !address || isClosed).map(book => ({...book, shelf: address}))
  )
