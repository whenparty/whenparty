import assert from 'node:assert/strict'
import {test} from 'node:test'
import {type Play, type Pose, poseAt, rehearse, valueAt} from '../scripts/theatre/acting.ts'
import type {SceneDefinition} from '../scripts/theatre/tale.ts'
import {planSpread} from '../scripts/theatre/timeline.ts'

const plan = planSpread(['Кошка сидит. Потом прыгает. Потом бежит.'], {from: 0, to: 9, words: [0, 0, 13, 3, 28, 6]}, false)
const [sits, jumps, runs] = [0.9, 3.9, 6.9]
const scene = {
  sky: 'day',
  cam: [
    ['Потом бежит', {x: 2}, 1],
    ['Кошка', {x: 1}, 1]
  ],
  items: [
    {
      s: 'cat_sleeps',
      x: 0,
      z: 0,
      h: 1,
      stick: 1,
      k: [
        ['Потом бежит', {x: 3, s: 'cat_runs'}, 1],
        ['Потом прыгает', {hop: 0.5}],
        ['Кошка', {x: 1, s: 'cat_sits'}, 1]
      ]
    }
  ]
} as unknown as SceneDefinition

const catAt = (play: Play, second: number): Pose => poseAt(play, play.roles[0]!, second)

test('a figure moves away from its words: movements written out of order follow the text', () => {
  const play = rehearse(scene, plan, false)
  const looks = [sits + 2, runs + 2].map(second => {
    const {x, picture} = catAt(play, second)
    return {x, picture, camera: valueAt(play.camera, 'x', second)}
  })
  assert.deepEqual(looks, [
    {x: 1, picture: 'cat_sits', camera: 1},
    {x: 3, picture: 'cat_runs', camera: 2}
  ])
})

test('a page moves although the reader asked for less motion: figures reach their places and neither hop nor sway, and the camera stands', () => {
  const lively = rehearse(scene, plan, false)
  const calm = rehearse(scene, plan, true)
  const midHop = jumps + 0.27
  assert.ok(catAt(lively, midHop).y > 0.4)
  assert.deepEqual([catAt(calm, midHop).y, catAt(calm, midHop).r], [0, 0])
  assert.equal(catAt(calm, runs + 2).x, 3)
  assert.equal(valueAt(calm.camera, 'x', runs + 2), 0)
})
