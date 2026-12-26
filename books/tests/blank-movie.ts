import {copyFileSync, mkdirSync, readFileSync} from 'node:fs'
import path from 'node:path'

const [card, folder] = process.argv.slice(2) as [string, string]
const {movie} = JSON.parse(readFileSync(card, 'utf8')) as {movie?: {file: string}}
const movies = path.join(folder, 'movies')

mkdirSync(movies, {recursive: true})
if (movie) copyFileSync(path.join(import.meta.dirname, 'blank-movie.mp4'), path.join(movies, movie.file))
