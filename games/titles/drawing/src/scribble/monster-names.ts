import {pickOne} from '../chance.ts'
import {translate} from '../language.ts'

export type MonsterName = readonly [start: number, end: number]

const syllables = Array.from({length: 10}, (_, index) => index)
const recentNames: string[] = []

const anyName = (): MonsterName => [pickOne(syllables), pickOne(syllables)]

export const monsterName = (): MonsterName => {
  let name
  do {
    name = anyName()
  } while (recentNames.includes(name.join()))
  recentNames.push(name.join())
  if (recentNames.length > 40) {
    recentNames.shift()
  }
  return name
}

export const spell = ([start, end]: MonsterName): string =>
  translate('monsterNameStarts').split(' ')[start] + translate('monsterNameEnds').split(' ')[end]
