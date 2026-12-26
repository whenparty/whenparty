import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Vector3} from 'three'
import {foldsAt, pageHeight, pageWidth} from '../scripts/accordion/folds.ts'
import {Gaze} from '../scripts/accordion/gaze.ts'
import type {Size} from '../scripts/accordion/room.ts'

type Edges = {left: number; right: number; head: number; foot: number}

const pages = 30
const last = pages - 1
const folds = foldsAt(last, pages)
const buttonBelow = 64
const endWidth = 320
const swaySeconds = Array.from({length: 60}, (_, second) => second)

const edgesOfLastPage = (gaze: Gaze, {width, height}: Size, seconds: number[]): Edges => {
  const place = folds.feet[last]!
  const angle = folds.angles[last]!
  const cornersAt = (up: number): Vector3[] =>
    seconds.flatMap(second => {
      gaze.look(last, folds, pages, second, seconds.length > 1, {width, height})
      return [-pageWidth / 2, pageWidth / 2].map(x =>
        new Vector3(x, up * Math.cos(angle), place - up * Math.sin(angle)).project(gaze.camera)
      )
    })
  const [heads, feet] = [cornersAt(pageHeight), cornersAt(0)]
  const across = [...heads, ...feet].map(({x}) => ((x + 1) / 2) * width)
  const down = (corners: Vector3[]): number[] => corners.map(({y}) => ((1 - y) / 2) * height)
  return {left: Math.min(...across), right: Math.max(...across), head: Math.min(...down(heads)), foot: Math.max(...down(feet))}
}

const edgesAtEnd = (screen: Size, end: number): Edges => {
  const gaze = new Gaze()
  gaze.ended = true
  gaze.makeRoom(screen, 1, end)
  return edgesOfLastPage(gaze, screen, swaySeconds)
}

const edgesWhileTold = (screen: Size, reading: boolean): Edges => {
  const gaze = new Gaze()
  gaze.reading = reading
  gaze.makeRoom(screen, 1)
  return edgesOfLastPage(gaze, screen, [0])
}

for (const {width, height, end} of [
  {width: 1920, height: 1080, end: 283},
  {width: 1280, height: 720, end: 265},
  {width: 900, height: 680, end: 263},
  {width: 899, height: 679, end: 263},
  {width: 768, height: 1024, end: 270},
  {width: 390, height: 844, end: 284},
  {width: 320, height: 568, end: 324}
])
  test(`the open book is covered by the text: on a screen of ${width}×${height} the last page is whole above its end`, () => {
    const {left, right, head, foot} = edgesAtEnd({width, height}, end)
    assert.ok(left >= 0 && right <= width, `it reaches from ${left} to ${right}`)
    assert.ok(head >= buttonBelow, `it begins at ${head}`)
    assert.ok(foot <= height - end, `it ends at ${foot}, and the words begin at ${height - end}`)
    assert.ok(foot - head >= 150, `it is only ${foot - head} high`)
  })

for (const {width, height} of [
  {width: 900, height: 679},
  {width: 844, height: 390},
  {width: 568, height: 320}
])
  test(`the open book is covered by the text: on a screen of ${width}×${height} the last page is whole beside its end`, () => {
    const {left, right, head, foot} = edgesAtEnd({width, height}, height)
    assert.ok(left >= 0 && right <= width - endWidth, `it reaches from ${left} to ${right}`)
    assert.ok(head >= 0 && foot <= height, `it stands from ${head} to ${foot}`)
  })

for (const {width, height, end} of [
  {width: 480, height: 320, end: 262},
  {width: 320, height: 256, end: 324}
])
  test(`the open book is small: on a screen of ${width}×${height}, too low for the page and its end, the page stands upright`, () => {
    const {head, foot} = edgesAtEnd({width, height}, end)
    assert.ok(foot - head >= 40, `its foot is ${foot - head} below its head`)
  })

for (const {width, height, up, aside} of [
  {width: 1280, height: 800, up: 60, aside: 0},
  {width: 390, height: 844, up: 84, aside: 0},
  {width: 844, height: 390, up: 0, aside: 120}
])
  test(`the open book is covered by the text: on a screen of ${width}×${height} «Текст» moves the page ${up} px up and ${aside} px aside`, () => {
    const [alone, withText] = [edgesWhileTold({width, height}, false), edgesWhileTold({width, height}, true)]
    assert.equal(Math.round(alone.foot - withText.foot), up)
    assert.equal(Math.round(alone.right - withText.right), aside)
  })

for (const {width, height, share} of [
  {width: 390, height: 844, share: 88},
  {width: 768, height: 1024, share: 82}
])
  test(`the open book is small: on a screen of ${width}×${height} the page takes ${share} % of the width`, () => {
    const {left, right} = edgesWhileTold({width, height}, false)
    assert.equal(Math.round(((right - left) / width) * 100), share)
  })
