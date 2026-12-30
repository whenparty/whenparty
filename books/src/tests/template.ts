import {readFileSync} from 'node:fs'
import {type Key, phrase} from '../translations/phrase.ts'

export const readTemplate = (file: string): string =>
  readFileSync(file, 'utf8').replace(/\{\{ '(\w+)' \| phrase \}\}/g, (_, key: Key) => phrase(key))
