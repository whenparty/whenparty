import {readFileSync} from 'node:fs'
import type {PackEntry} from '../src/scripts/pack.ts'
import {type Book, pagesOf, pictureFile, picturesInOrder} from './books.ts'

export type Packed = {name: string; type?: string; content: Uint8Array}

export const pack = (files: Packed[]): Buffer => {
  const entries: PackEntry[] = files.map(({name, type, content}) => ({name, type, bytes: content.length}))
  const header = Buffer.from(JSON.stringify(entries))
  const length = Buffer.alloc(4)
  length.writeUInt32LE(header.length)
  return Buffer.concat([length, header, ...files.map(({content}) => content)])
}

const read = (folder: string) => (name: string) => ({name, content: readFileSync(pictureFile(folder, name))})

export const packPictures = ({folder, tale, accordion}: Book): Buffer =>
  pack(
    accordion
      ? [...['wood', 'paper'].map(read('src/scripts/accordion')), ...pagesOf(accordion).map(read(folder))]
      : picturesInOrder(tale).map(read(folder))
  )
