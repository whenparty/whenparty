import {test} from 'node:test'
import {readBooks} from '../../build/books.ts'
import {pageAt, startOf} from '../scripts/accordion/folds.ts'
import {poseAt, rehearse} from '../scripts/theatre/acting.ts'
import {Eye} from '../scripts/theatre/eye.ts'
import type {PaperScene} from '../scripts/theatre/paper-scene.ts'
import type {Show} from '../scripts/theatre/show.ts'
import {planTale, sentenceAt} from '../scripts/theatre/timeline.ts'

const secondsBetweenLooks = 5
const screen = {width: 1200, height: 800}
const shelfPlace = {left: 500, top: 340, width: 200, height: 216}
const numbers = (...values: number[]): string => values.map(value => (Math.round(value * 100) / 100 || 0).toString()).join(' ')

const published = readBooks('src/andrew')

for (const {slug, tale} of published.filter(({movie, accordion}) => !movie && !accordion))
  for (const [index, plan] of planTale(tale).entries())
    test(`a published tale changes: ${slug}, page ${index + 1}`, context => {
      const play = rehearse(tale.scenes[index]!, plan, false)
      const eye = new Eye()
      const looks: string[] = []
      const before: string[] = []
      for (let second = 1; second < plan.lead + plan.to - plan.from; second += secondsBetweenLooks) {
        const poses = play.roles.map(role => poseAt(play, role, second))
        const show = {opened: 1, flight: 1, afterword: 0, calm: false, spread: {second, fold: 0}} as Show
        eye.look(show, {play} as PaperScene, shelfPlace, screen, 1)
        const {x, y, z} = eye.camera.position
        looks.push(`second ${second}: eye ${numbers(x, y, z)}, light ${numbers(eye.light)}`)
        for (const [figure, {picture, stick, x, y, z, h, r, v, fx, glow, flip}] of poses.entries()) {
          const look = `${picture}${stick ? ' on a stick' : ''} ${numbers(x, y, z, h, r, v, fx, glow, flip)}`
          if (look !== before[figure]) looks.push(`  ${figure} ${look}`)
          before[figure] = look
        }
      }
      context.assert.snapshot(looks.join('\n'), {serializers: [String]})
    })

for (const {slug, tale, accordion} of published)
  if (accordion)
    test(`a published tale changes: ${slug}`, context => {
      const [plan] = planTale(tale)
      const sentences = plan!.sentences.map(({text}) => text)
      const pages = accordion.map((second, page) => {
        const start = startOf(accordion, page)
        return `page ${pageAt(accordion, start) + 1} from second ${numbers(start)}: sentence ${sentences.indexOf(sentenceAt(plan!, plan!.lead + second)) + 1}`
      })
      context.assert.snapshot(pages.join('\n'), {serializers: [String]})
    })
