import type {TaleFile, Tales} from '../src/scripts/kept-tales.ts'
import type {Book} from './books.ts'
import {scenesOfTale} from './offline.ts'

export type Built = {
  readonly [file: string]:
    | {type: 'chunk'; fileName: string; code: string; moduleIds: readonly string[]; imports: readonly string[]}
    | {type: 'asset'; fileName: string; source: string | Uint8Array; originalFileNames: readonly string[]}
}

const withWhatOnlyTalesNeed = (built: Built, fileName: string, found = new Set<string>()): Set<string> => {
  const file = built[fileName]
  if (file?.type !== 'chunk' || !scenesOfTale.test(fileName) || found.has(fileName)) return found
  found.add(fileName)
  for (const imported of file.imports) withWhatOnlyTalesNeed(built, imported, found)
  return found
}

const fileOf = (built: Built, fileName: string): TaleFile => {
  const file = built[fileName]!
  return {url: `/${fileName}`, bytes: Buffer.byteLength(file.type === 'chunk' ? file.code : file.source)}
}

export const filesOfTales = (built: Built, books: readonly Pick<Book, 'slug' | 'voice' | 'movie'>[]): Tales => {
  const files = Object.values(built)
  const find = (slug: string, part: string, comesFrom: (file: Built[string]) => boolean): string => {
    const found = files.find(comesFrom)
    if (!found) throw new Error(`${slug} has no ${part} in the built site`)
    return found.fileName
  }
  const savable = books.filter(({movie}) => !movie)
  return Object.fromEntries(
    savable.map(({slug, voice}) => {
      const scenes = find(
        slug,
        'scenes',
        file => file.type === 'chunk' && file.moduleIds.some(id => id.endsWith(`/andrew/${slug}/tale.json`))
      )
      const pictures = find(
        slug,
        'pictures',
        file => file.type === 'asset' && file.originalFileNames.some(name => name.endsWith(`andrew/${slug}/pictures.bin`))
      )
      const ofSite = [...withWhatOnlyTalesNeed(built, scenes), pictures].map(fileName => fileOf(built, fileName))
      return [slug, [...ofSite, {url: `/voice/${voice.file}`, bytes: voice.bytes}]]
    })
  )
}
