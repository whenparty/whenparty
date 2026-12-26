import assert from 'node:assert/strict'
import {test, type TestContext} from 'node:test'
import {awaitFirstPicture} from '../scripts/movie/first-picture.ts'
import {type Event, type State, table} from './first-picture.states.ts'
import {answered} from './recording.ts'

const url = '/movies/tale.mp4'

class FakeVideo extends EventTarget {
  readyState = 0
  src = url
  isAsked = true

  removeAttribute(name: string): void {
    if (name === 'src') this.src = ''
  }

  load(): void {
    this.readyState = 0
    this.isAsked = this.src !== ''
  }

  press(): void {
    this.src = url
    this.load()
  }

  come(): void {
    this.readyState = 2
    this.dispatchEvent(new Event('loadeddata'))
  }

  goBackToStart(): void {
    this.readyState = 1
  }

  comeAgain(): void {
    this.readyState = 3
    this.dispatchEvent(new Event('canplay'))
  }

  fail(): void {
    this.dispatchEvent(new Event('error'))
  }
}

type Wait = {video: FakeVideo; press: AbortController; ended: () => string; pass: (milliseconds: number) => void}

const startWait = ({mock}: TestContext, video = new FakeVideo()): Wait => {
  mock.timers.enable({apis: ['setTimeout']})
  const press = new AbortController()
  let ended = 'goes on'
  awaitFirstPicture(video as unknown as HTMLVideoElement, press.signal).then(
    () => (ended = 'ends with a picture'),
    () => (ended = 'ends without a picture')
  )
  return {video, press, ended: () => ended, pass: milliseconds => mock.timers.tick(milliseconds)}
}

const reach: {readonly [S in State]: (wait: Wait) => void} = {
  waiting: () => {},
  shown: ({video}) => video.come(),
  givenUp: ({video}) => {
    video.fail()
    video.press()
  }
}

const happen: {readonly [E in Event]: (wait: Wait) => void} = {
  pictureComes: ({video}) => video.come(),
  movieFails: ({video}) => video.fail(),
  waitAlmostEnds: ({pass}) => pass(7999),
  waitEnds: ({pass}) => pass(8000),
  readerLeaves: ({press}) => press.abort()
}

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, {risk, outcome}] of Object.entries(row) as [Event, (typeof row)[Event]][])
    test(`${risk}: ${event} when the movie is ${state}`, async context => {
      const wait = startWait(context)
      reach[state](wait)
      happen[event](wait)
      await answered()
      assert.deepEqual({wait: wait.ended(), movie: wait.video.isAsked ? 'keeps loading' : 'is let go'}, outcome)
    })

test('the movie gets stuck or waits without end: a movie that has its picture already, as at a second press, opens at once', async context => {
  const video = new FakeVideo()
  video.readyState = 2
  const {ended} = startWait(context, video)
  await answered()
  assert.equal(ended(), 'ends with a picture')
})

test('the movie gets stuck or waits without end: a movie opened a second time, which goes back to its start, opens once its picture is there again', async context => {
  const video = new FakeVideo()
  video.come()
  video.goBackToStart()
  const {ended} = startWait(context, video)
  video.comeAgain()
  await answered()
  assert.equal(ended(), 'ends with a picture')
})

test('the movie gets stuck or waits without end: a movie that knows only its length has no picture yet', async context => {
  const video = new FakeVideo()
  video.readyState = 1
  const {ended} = startWait(context, video)
  await answered()
  assert.equal(ended(), 'goes on')
})
