export type State = 'waiting' | 'shown' | 'givenUp'
export type Event = 'pictureComes' | 'filmFails' | 'waitAlmostEnds' | 'waitEnds' | 'readerLeaves'

type Outcome = {
  readonly wait: 'goes on' | 'ends with a picture' | 'ends without a picture'
  readonly film: 'keeps loading' | 'is let go'
}
type Risk = 'the film gets stuck or waits without end' | 'a press is lost'

export type Cell = {readonly risk: Risk; readonly outcome: Outcome}

const goesOn = {risk: 'the film gets stuck or waits without end', outcome: {wait: 'goes on', film: 'keeps loading'}} as const
const shows = {risk: 'the film gets stuck or waits without end', outcome: {wait: 'ends with a picture', film: 'keeps loading'}} as const
const givesUp = {risk: 'the film gets stuck or waits without end', outcome: {wait: 'ends without a picture', film: 'is let go'}} as const
const leavesNextPressAlone = {risk: 'a press is lost', outcome: {wait: 'ends without a picture', film: 'keeps loading'}} as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  waiting: {
    pictureComes: shows,
    filmFails: givesUp,
    waitAlmostEnds: goesOn,
    waitEnds: givesUp,
    readerLeaves: givesUp
  },
  shown: {
    pictureComes: shows,
    filmFails: shows,
    waitAlmostEnds: shows,
    waitEnds: shows,
    readerLeaves: shows
  },
  givenUp: {
    pictureComes: leavesNextPressAlone,
    filmFails: leavesNextPressAlone,
    waitAlmostEnds: leavesNextPressAlone,
    waitEnds: leavesNextPressAlone,
    readerLeaves: leavesNextPressAlone
  }
}
