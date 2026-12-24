import {writeFileSync} from 'node:fs'

const frameLength = 313
const frames = 4000
const silentFrame = Buffer.concat([Buffer.from([0xff, 0xfb, 0x70, 0xc0]), Buffer.alloc(frameLength - 4)])

for (const file of process.argv.slice(2)) writeFileSync(file, Buffer.alloc(frames * frameLength, silentFrame))
