import assert from 'node:assert/strict'
import {test} from 'node:test'
import {JSDOM} from 'jsdom'
import {Screen} from '../scripts/movie/screen.ts'
import {answered, FakeVoice} from './stage.ts'

const {window} = new JSDOM('<!doctype html><video hidden></video>')
const frames: FrameRequestCallback[] = []
let now = performance.now()
Object.assign(globalThis, {requestAnimationFrame: (draw: FrameRequestCallback) => frames.push(draw)})

const drawFrame = async (): Promise<void> => {
  now += 50
  for (const draw of frames.splice(0)) draw(now)
  await answered()
}

const drawUntil = async (isReached: () => boolean): Promise<void> => {
  for (let drawn = 0; !isReached(); drawn++) {
    assert.ok(drawn < 100, 'the movie does not get there')
    await drawFrame()
  }
}

test('the picture of a movie parts from its voice: a movie opened again the moment it is shut, as by Back and then Forward, keeps its picture', async () => {
  const video = window.document.querySelector('video')!
  const placeOnShelf = () => ({x: 0, y: 0, width: 200, height: 200})
  const showing = (onChange: () => void) => new Screen(video, new FakeVoice(), 100, onChange)
  const second = showing(() => {})
  const first = showing(() => {
    if (first.show.state === 'shut') void second.open(placeOnShelf, false)
  })
  void first.open(placeOnShelf, false)
  await drawUntil(() => first.show.state === 'telling')
  first.show.close()
  await drawUntil(() => second.show.state === 'telling')
  assert.equal(video.hidden, false, 'the picture of the second showing is on the screen')
  second.show.close()
  await drawUntil(() => second.show.state === 'shut' && frames.length === 0)
  assert.equal(video.hidden, true, 'the picture is put away with the last showing')
})
