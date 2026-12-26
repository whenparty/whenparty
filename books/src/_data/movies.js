import {readBooks} from '../../build/books.ts'

export default () => readBooks('src/andrew').filter(({movie}) => movie)
