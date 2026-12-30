import {readFileSync} from 'node:fs'
import {coversCss} from '../../build/covers-css.ts'

const {cover} = JSON.parse(readFileSync('src/andrew/mouse-and-bird/book.json', 'utf8'))

export const books = [
  {slug: 'mouse-and-bird', cover},
  {slug: 'blue', cover: {paper: '#1c3a94', disc: '#c9253a', pictures: []}},
  {slug: 'green', cover: {paper: '#1c6b55', disc: '#122a2b', pictures: []}},
  {slug: 'brown', cover: {paper: '#a8541a', disc: '#4a2414', pictures: []}}
]
export const covers = coversCss(books)
