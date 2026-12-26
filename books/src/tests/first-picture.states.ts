export type State = 'waiting' | 'shown' | 'givenUp'
export type Event = 'pictureComes' | 'movieFails' | 'waitAlmostEnds' | 'waitEnds' | 'readerLeaves'

type Outcome = {
  readonly wait: 'goes on' | 'ends with a picture' | 'ends without a picture'
  readonly movie: 'keeps loading' | 'is let go'
}
type Risk = 'the movie gets stuck or waits without end' | 'a press is lost'

export type Cell = {readonly risk: Risk; readonly outcome: Outcome}

const goesOn = {risk: 'the movie gets stuck or waits without end', outcome: {wait: 'goes on', movie: 'keeps loading'}} as const
const shows = {risk: 'the movie gets stuck or waits without end', outcome: {wait: 'ends with a picture', movie: 'keeps loading'}} as const
const givesUp = {risk: 'the movie gets stuck or waits without end', outcome: {wait: 'ends without a picture', movie: 'is let go'}} as const
const leavesNextPressAlone = {risk: 'a press is lost', outcome: {wait: 'ends without a picture', movie: 'keeps loading'}} as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  waiting: {
    pictureComes: shows,
    movieFails: givesUp,
    waitAlmostEnds: goesOn,
    waitEnds: givesUp,
    readerLeaves: givesUp
  },
  shown: {
    pictureComes: shows,
    movieFails: shows,
    waitAlmostEnds: shows,
    waitEnds: shows,
    readerLeaves: shows
  },
  givenUp: {
    pictureComes: leavesNextPressAlone,
    movieFails: leavesNextPressAlone,
    waitAlmostEnds: leavesNextPressAlone,
    waitEnds: leavesNextPressAlone,
    readerLeaves: leavesNextPressAlone
  }
}
