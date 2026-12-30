import {dense, type OpenPage, type Point} from './jsdom-page.ts'

export const ring = ({x, y}: Point, radius: number): Point[] =>
  Array.from({length: 25}, (_, step) => ({
    x: x + radius * Math.cos((step * Math.PI) / 12),
    y: y + radius * Math.sin((step * Math.PI) / 12)
  }))

export const isShown = (page: OpenPage, line: readonly Point[]): boolean => page.canvas.shareFollowed(dense(line)) > 0.9
export const isGone = (page: OpenPage, line: readonly Point[]): boolean => page.canvas.shareFollowed(dense(line)) < 0.5

export const isAnythingNewAlong = (page: OpenPage, line: readonly Point[], before: readonly number[]): boolean => {
  const marks = page.canvas.marksAlong(dense(line))
  return marks.filter((count, index) => count > before[index]).length / marks.length > 0.5
}
