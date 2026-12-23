import {readFileSync} from 'node:fs'
import type {PictureEntry} from '../src/scripts/theatre/pictures.ts'
import {type Book, pictureFile, picturesInOrder} from './books.ts'

export const pack = (pictures: {name: string; content: Uint8Array}[]): Buffer => {
  const entries: PictureEntry[] = pictures.map(({name, content}) => ({name, bytes: content.length}))
  const header = Buffer.from(JSON.stringify(entries))
  const length = Buffer.alloc(4)
  length.writeUInt32LE(header.length)
  return Buffer.concat([length, header, ...pictures.map(({content}) => content)])
}

export const packPictures = ({folder, tale}: Book): Buffer =>
  pack(picturesInOrder(tale).map(name => ({name, content: readFileSync(pictureFile(folder, name))})))
