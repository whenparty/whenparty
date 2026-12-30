import {random, shuffle} from '../chance.ts'
import {clamp, type Point} from '../geometry.ts'
import {showHint} from '../hint.ts'
import {translate} from '../language.ts'
import {after, height, now, unit, width} from '../stage.ts'
import {say} from '../voice.ts'
import {clearField, clearStoryField, field, newCar, storyField, type Scene, type StoryItem} from './field.ts'
import {ignite} from './fire.ts'
import {stories, type Story} from './stories.ts'
import {repave} from './surface.ts'

let isOpen = false
let isFirstDeck = true
let deck: Story[] = []
let lastStory: Story | null = null

export const resetStories = (): void => {
  isOpen = false
  isFirstDeck = true
  deck = []
  lastStory = null
}

export const repeatStory = (): void => {
  if (lastStory) {
    deck.unshift(lastStory)
    lastStory = null
  }
}

const drawStory = (): Story => {
  if (!deck.length) {
    deck = isFirstDeck ? [...stories.slice(0, 2), ...shuffle(stories.slice(2))] : shuffle(stories)
    isFirstDeck = false
  }
  if (deck[0] === lastStory && deck.length > 1) {
    deck.push(deck.shift()!)
  }
  lastStory = deck.shift()!
  return lastStory
}

const placeStoryItems = (count: number, startX: number, goalX: number): StoryItem[] => {
  const offset = random(6) | 0
  const isHigh = Math.random() < 0.5
  return Array.from({length: count}, (_, index) => ({
    index,
    offset,
    takenAt: 0,
    since: now + 0.3 + index * 0.18,
    x: startX + ((goalX - startX) * (index + 1)) / (count + 1),
    y: clamp(height * (index % 2 === +isHigh ? 0.33 : 0.74) + random(-34, 34) * unit, 175 * unit, height - 100 * unit)
  }))
}

const askLater = (scene: Scene): void => {
  after(0.5, () => {
    if (field.scene === scene && isOpen && !scene.isAsked) {
      scene.isAsked = true
      say(translate(`story.${scene.story.name}.say`), 1.2)
    }
  })
}

export const showStories = (isShown: boolean): void => {
  isOpen = isShown
  const {scene} = storyField()
  if (isShown && scene && !scene.isAsked) {
    askLater(scene)
  }
}

const isInWindow = ([x, y]: Point): boolean => x >= 0 && x <= width && y >= 0 && y <= height

export const keepStoryInWindow = (): void => {
  const {roads, scene} = storyField()
  if (!scene || scene.doneAt) {
    return
  }
  const places: Point[] = [
    ...roads.flatMap(({raw}) => raw),
    scene.start,
    scene.car.at,
    scene.target,
    [scene.x, scene.y],
    ...scene.items.map((item): Point => [item.x, item.y])
  ]
  if (!places.every(isInWindow)) {
    clearStoryField()
    repeatStory()
  }
}

export const nextStory = (): void => {
  const story = drawStory()
  clearField()
  repave()
  const isLeft = Math.random() < 0.5
  const facing = isLeft ? 1 : -1
  const startX = width * (isLeft ? 0.11 : 0.89)
  const goalX = width * (isLeft ? 0.85 : 0.15)
  const highest = Math.min(height * 0.56, 330 * unit)
  const anyY = () => random(highest, height - 110 * unit)
  const startY = anyY()
  let goalY = anyY()
  for (let i = 0; i < 8 && Math.abs(startY - goalY) < height * 0.16; i++) {
    goalY = anyY()
  }
  const items = story.count ? placeStoryItems(story.count, startX, goalX) : []
  if (story.isTall || story.car === 'crane') {
    goalY = Math.max(goalY, 425 * unit)
  }
  const target: Point = [goalX - facing * 104 * unit, goalY - 6 * unit]
  const scene: Scene = {
    story,
    facing,
    since: now,
    help: 0,
    doneAt: 0,
    isAsked: false,
    x: goalX,
    y: goalY,
    start: [startX, startY - 6 * unit],
    target,
    goals: [target, [goalX, goalY - 20 * unit], [goalX, goalY - 95 * unit], [goalX, goalY - (story.isTall ? 185 : 125) * unit]],
    items,
    car: {...newCar(story.car, now), isOnTask: true, at: [startX, startY], loaded: 0, facing}
  }
  field.scene = scene
  askLater(scene)
  if (story.hasFire) {
    ignite([scene.x, scene.y - 176 * unit])
  }
  showHint(translate(`story.${story.name}.say`))
}
