import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Quality} from '../scripts/accordion/quality.ts'
import {type Event, type State, table} from './quality.states.ts'

const limits = {fewest: 10, first: 20, most: 22}
const framesOfOneStep = 40
const compiling = 9
const [quick, slow] = [0.025, 0.026]

const open = (quality: Quality, seconds: readonly number[]): number => {
  let drawn = 0
  quality.try(() => {
    if (drawn > 0) assert.deepEqual([quality.samples, quality.scale], [1, 1], 'the trial draws one sample at the whole sharpness')
    return seconds[drawn++]!
  })
  return drawn
}

const draw = (quality: Quality, frames: number, seconds: number): Quality => {
  for (let frame = 0; frame < frames; frame++) quality.judge(seconds)
  return quality
}

const happen: {readonly [E in Event]: (quality: Quality) => unknown} = {
  openedOnQuickDevice: quality => open(quality, [compiling, quick]),
  openedOnSlowDevice: quality => open(quality, [compiling, slow, slow, slow]),
  quickFrames: quality => draw(quality, framesOfOneStep, 0.024),
  slowFrames: quality => draw(quality, framesOfOneStep, 0.025)
}

const newQuality = (state: State): Quality => {
  const quality = new Quality(limits)
  if (state === 'simple') happen.openedOnSlowDevice(quality)
  if (state === 'whole') happen.openedOnQuickDevice(quality)
  return quality
}

const pictures = {simple: [1, 0.5], whole: [20, 1], 'whole with more samples': [21, 1], 'whole with fewer samples': [17, 1]}

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    test(`${cell.risk}: ${event} when the picture is ${state}`, () => {
      const quality = newQuality(state)
      happen[event](quality)
      assert.deepEqual([quality.samples, quality.scale], pictures[cell.outcome])
    })
  }

for (const {seconds, drawn, first, picture} of [
  {seconds: [compiling, quick, slow, slow], drawn: 2, first: 20, picture: pictures.whole},
  {seconds: [compiling, slow, slow, quick], drawn: 4, first: 20, picture: pictures.whole},
  {seconds: [0.001, slow, slow, slow, quick], drawn: 4, first: 20, picture: pictures.simple},
  {seconds: [compiling, 0.05], drawn: 2, first: 10, picture: [10, 1]}
])
  test(`the buttons do not answer while a frame is drawn: the first frames take ${seconds.join(', ')} s, and the whole picture has ${first} samples`, () => {
    const quality = new Quality({...limits, first})
    assert.equal(open(quality, seconds), drawn)
    assert.deepEqual([quality.samples, quality.scale], picture)
  })

for (const {steps, seconds, samples, scale} of [
  {steps: 3, seconds: 0.024, samples: 22, scale: 1},
  {steps: 4, seconds: 0.025, samples: 10, scale: 1},
  {steps: 5, seconds: 0.025, samples: 10, scale: 0.88},
  {steps: 20, seconds: 0.025, samples: 10, scale: 0.52}
])
  test(`the book jerks: after ${steps} × 40 frames of ${seconds} s each frame has ${samples} samples at ${scale} of the sharpness`, () => {
    const quality = draw(newQuality('whole'), steps * framesOfOneStep, seconds)
    assert.deepEqual([quality.samples, Math.round(quality.scale * 100) / 100], [samples, scale])
  })

for (const {slowFrames, samples} of [
  {slowFrames: 1, samples: 21},
  {slowFrames: 2, samples: 20},
  {slowFrames: 14, samples: 20},
  {slowFrames: 15, samples: 17}
])
  test(`the book jerks: ${slowFrames} slow frames of 40 lead to ${samples} samples`, () => {
    const quality = draw(newQuality('whole'), slowFrames, 0.025)
    assert.equal(draw(quality, framesOfOneStep - slowFrames, 0.024).samples, samples)
  })

test('the book jerks: a book that is opened again keeps the samples that the device can draw, without a trial', () => {
  const quality = newQuality('whole')
  happen.slowFrames(quality)
  assert.equal(open(quality, [compiling, quick]), 0)
  assert.equal(quality.samples, 17)
})
