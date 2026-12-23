import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Mesh, Vector3} from 'three'
import {Eye} from '../scripts/theatre/eye.ts'
import {PaperBook} from '../scripts/theatre/paper-book.ts'
import {frame, last} from './plan.ts'
import {newStage, readAt, type Stage} from './stage.ts'

type Screen = {width: number; height: number}

const screens = [
  {name: 'a wide window', width: 1440, height: 900},
  {name: 'a tall window', width: 913, height: 1203},
  {name: 'a tablet', width: 768, height: 1024},
  {name: 'a phone', width: 390, height: 844},
  {name: 'a small phone', width: 320, height: 568},
  {name: 'a phone on its side', width: 844, height: 390}
]

type Edges = {left: number; top: number; right: number; bottom: number}

const edgesOf = (book: PaperBook, eye: Eye, {width, height}: Screen): Edges => {
  book.group.updateMatrixWorld(true)
  eye.camera.updateMatrixWorld(true)
  const edges = {left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity}
  book.group.traverseVisible(part => {
    if (!(part instanceof Mesh)) return
    const positions = part.geometry.attributes.position
    for (let index = 0; index < positions.count; index++) {
      const {x, y} = new Vector3().fromBufferAttribute(positions, index).applyMatrix4(part.matrixWorld).project(eye.camera)
      const across = ((x + 1) * width) / 2
      const down = ((1 - y) * height) / 2
      edges.left = Math.min(edges.left, across)
      edges.right = Math.max(edges.right, across)
      edges.top = Math.min(edges.top, down)
      edges.bottom = Math.max(edges.bottom, down)
    }
  })
  return edges
}

const pixelsOutside = (book: PaperBook, eye: Eye, screen: Screen): number => {
  const {left, top, right, bottom} = edgesOf(book, eye, screen)
  return Math.round(Math.max(0, -left, -top, right - screen.width, bottom - screen.height))
}

const perform = async (stage: Stage, waited: number, watch: () => void): Promise<void> => {
  const {show} = stage
  const tick = show.tick.bind(show)
  show.tick = seconds => {
    tick(seconds)
    watch()
  }
  await readAt(stage, last, waited)
  await stage.pass(2)
  show.turn(1)
  await stage.until('ended')
  await stage.pass(1)
  show.close()
  await stage.until('shut')
}

for (const {name, waited, ...screen} of [
  ...screens.map(screen => ({...screen, waited: 0})),
  {name: 'a phone on a slow network', width: 390, height: 844, waited: 1}
])
  test(`the book is cut off by the edge of the screen: ${name}`, async () => {
    const stage = newStage()
    const book = new PaperBook()
    const eye = new Eye()
    const place = {left: screen.width / 2 - 50, top: screen.height / 2 - 60, width: 100, height: 108}
    const cut = new Map<string, number>()
    await perform(stage, waited, () => {
      const {show} = stage
      book.pose(show.opened, show.flight, show.turningSheet)
      eye.look(show, undefined, place, screen, frame)
      const outside = pixelsOutside(book, eye, screen)
      if (outside > 0) cut.set(show.state, Math.max(outside, cut.get(show.state) ?? 0))
    })
    assert.deepEqual(Object.fromEntries(cut), {})
  })

for (const {name, ...screen} of screens) {
  const place = {left: 40, top: 90, width: 120, height: 130}

  test(`the book does not start from its place on the shelf: ${name}`, () => {
    const {show} = newStage()
    const book = new PaperBook()
    const eye = new Eye()
    book.pose(0, 0, null)
    eye.look(show, undefined, place, screen, 0)
    const {left, top, right, bottom} = edgesOf(book, eye, screen)
    const away = Math.max(
      Math.abs(left - place.left),
      Math.abs(top - place.top),
      Math.abs(right - place.left - place.width),
      Math.abs(bottom - place.top - place.height)
    )
    assert.ok(away < 4, `an edge of the book is ${away.toFixed(1)} px from its place`)
  })

  test(`the open book is small: ${name}`, async () => {
    const stage = newStage()
    const book = new PaperBook()
    const eye = new Eye()
    await readAt(stage, last)
    book.pose(1, 1, null)
    eye.look(stage.show, undefined, place, screen, frame)
    const {left, right} = edgesOf(book, eye, screen)
    const share = (right - left) / Math.min(screen.width, screen.height * 1.6)
    assert.ok(share > 0.75, `the book takes ${share.toFixed(2)} of the room it could`)
  })
}
