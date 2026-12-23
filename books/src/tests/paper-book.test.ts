import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Mesh, PlaneGeometry} from 'three'
import {smooth} from '../scripts/theatre/maths.ts'
import {PaperBook, pageWidth} from '../scripts/theatre/paper-book.ts'

const frames = 630

test('the book jumps: the edge of the turning page moves a little from each frame to the next', () => {
  const book = new PaperBook()
  const sheet = book.group.children.at(-1) as Mesh<PlaneGeometry>
  const positions = sheet.geometry.attributes.position!
  const edgeAt = (frame: number): [number, number] => {
    book.pose(1, 1, smooth(frame / frames))
    const tip = positions.count / 2 - 1
    return [positions.getX(tip), positions.getY(tip)]
  }
  let last = edgeAt(0)
  for (let frame = 1; frame <= frames; frame++) {
    const edge = edgeAt(frame)
    const step = Math.hypot(edge[0] - last[0], edge[1] - last[1]) / pageWidth
    assert.ok(step < 0.02, `the edge jumps ${step.toFixed(3)} of a page width at frame ${frame}`)
    last = edge
  }
})
