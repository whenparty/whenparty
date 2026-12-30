import {distance, type OpenPage, type Point} from './jsdom-page.ts'

const longestDriveMs = 180_000

export const nearestFirst = (from: Point, points: readonly Point[]): Point[] => {
  if (points.length === 0) return []
  const nearest = points.toSorted((one, other) => distance(from, one) - distance(from, other))[0]
  return [
    nearest,
    ...nearestFirst(
      nearest,
      points.filter(point => point !== nearest)
    )
  ]
}

export const drawThroughEverything = (page: OpenPage): void => {
  const {vehicle, items, target} = page.story
  page.draw([vehicle, ...nearestFirst(vehicle, items), target])
}

export const hearWithin = (page: OpenPage, text: string, limitMs = longestDriveMs): boolean =>
  page.advanceUntil(() => page.heard.includes(text), limitMs)

export const reachNextStory = (page: OpenPage): boolean => {
  const {name} = page.story
  return page.advanceUntil(() => page.story.name !== name, longestDriveMs)
}
