import {copyFileSync, mkdirSync, readFileSync} from 'node:fs'
import path from 'node:path'

const [card, folder] = process.argv.slice(2) as [string, string]
const {film} = JSON.parse(readFileSync(card, 'utf8')) as {film?: {file: string}}
const films = path.join(folder, 'films')

mkdirSync(films, {recursive: true})
if (film) copyFileSync(path.join(import.meta.dirname, 'blank-film.mp4'), path.join(films, film.file))
