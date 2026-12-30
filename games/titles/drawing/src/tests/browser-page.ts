import type {Locator, Page} from '@playwright/test'
import english from '../translations/en.json' with {type: 'json'}
import russian from '../translations/ru.json' with {type: 'json'}

export type Phrases = Record<keyof typeof english, string>

export interface Box {
  readonly name: string
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
}

export {english, russian}
export const activities = ['road', 'scribble', 'paint'] as const
export const pageUrl = process.env.GAMES_E2E ? 'https://games.when.party/drawing/' : 'http://localhost:5176/drawing/'
export const nameOfRussian = new Intl.DisplayNames('ru', {type: 'language'}).of('ru') as string

export const button = (page: Page, name: string): Locator => page.getByRole('button', {name, exact: true})

export const recordTexts = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const drawn: Box[] = []
    Object.assign(window, {drawnTexts: drawn})
    const {fillText} = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      fillText.call(this, text, x, y, ...rest)
      const size = this.measureText(text)
      const matrix = this.getTransform()
      const scale = this.canvas.clientWidth / this.canvas.width
      const corners = [x - size.actualBoundingBoxLeft, x + size.actualBoundingBoxRight].flatMap(across =>
        [y - size.actualBoundingBoxAscent, y + size.actualBoundingBoxDescent].map(down => matrix.transformPoint({x: across, y: down}))
      )
      const [across, down] = [corners.map(corner => corner.x * scale), corners.map(corner => corner.y * scale)]
      drawn.push({name: text, left: Math.min(...across), right: Math.max(...across), top: Math.min(...down), bottom: Math.max(...down)})
    }
  })
}

export const textsOnSheet = (page: Page): Promise<Box[]> =>
  page.evaluate(
    () =>
      new Promise<Box[]>(resolve => {
        const {drawnTexts} = window as unknown as {drawnTexts: Box[]}
        requestAnimationFrame(() => {
          drawnTexts.length = 0
          requestAnimationFrame(() => resolve([...drawnTexts]))
        })
      })
  )

interface Square {
  readonly x: number
  readonly y: number
  readonly side: number
}

export const pixelsOf = (page: Page, square: Square): Promise<number[]> =>
  page.evaluate(async ({x, y, side}) => {
    for (let frame = 0; frame < 2; frame += 1) await new Promise(resolve => requestAnimationFrame(resolve))
    const sheet = document.querySelector('#sheet') as HTMLCanvasElement
    const scale = sheet.width / sheet.clientWidth
    const area = [x, y, side, side].map(each => Math.round(each * scale)) as [number, number, number, number]
    return [...(sheet.getContext('2d') as CanvasRenderingContext2D).getImageData(...area).data]
  }, square)

export const shareChanged = (before: readonly number[], after: readonly number[]): number =>
  before.filter((value, index) => Math.abs(value - after[index]) > 30).length / before.length
