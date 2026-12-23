import {readFileSync, writeFileSync} from 'node:fs'
import path from 'node:path'

const [card, folder] = process.argv.slice(2) as [string, string]
const {voice} = JSON.parse(readFileSync(card, 'utf8')) as {voice: {file: string; bytes: number}}
const frameLength = 313
const silentFrame = Buffer.concat([Buffer.from([0xff, 0xfb, 0x70, 0xc0]), Buffer.alloc(frameLength - 4)])

writeFileSync(path.join(folder, voice.file), Buffer.alloc(voice.bytes - (voice.bytes % frameLength), silentFrame))
