import {readdirSync, statSync} from 'node:fs'
import path from 'node:path'

const megabyte = 1_000_000
const limit = 3100 * megabyte
const copiesDuringDeploy = 2

type Recordings = {readonly voice: {readonly bytes: number}; readonly movie?: {readonly bytes: number} | undefined}

const sum = (numbers: number[]): number => numbers.reduce((total, number) => total + number, 0)

export const bytesIn = (folder: string): number =>
  sum(
    readdirSync(folder, {recursive: true, withFileTypes: true})
      .filter(entry => entry.isFile())
      .map(entry => statSync(path.join(entry.parentPath, entry.name)).size)
  )

export const checkDisk = (site: number, books: readonly Recordings[]): string => {
  const recordings = sum(books.map(({voice, movie}) => voice.bytes + (movie?.bytes ?? 0)))
  const total = site * copiesDuringDeploy + recordings
  const summary = `The books take ${Math.ceil(total / megabyte)} MB of the VPS during a deploy, of ${limit / megabyte} MB`
  if (total > limit) throw new Error(summary)
  return summary
}
