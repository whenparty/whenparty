import {readBooks} from '../../build/books.ts'

export default () => {
  const books = readBooks('src/andrew')
  return [
    {folder: '', books},
    {folder: '/books-only', books: books.filter(({movie}) => !movie)}
  ]
}
