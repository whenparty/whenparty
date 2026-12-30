export interface Point {
  readonly x: number
  readonly y: number
}

type Line = Point[]
type Colour = string | object

const curveSteps = 8
const roundSteps = 16
const shortestRoad = 45

const steps = (count: number, at: (share: number) => Point): Line => Array.from({length: count}, (_, step) => at((step + 1) / count))

export class FakeDOMMatrix {
  readonly a: number
  readonly b: number
  readonly c: number
  readonly d: number
  readonly e: number
  readonly f: number

  constructor([a = 1, b = 0, c = 0, d = 1, e = 0, f = 0]: readonly number[] = []) {
    this.a = a
    this.b = b
    this.c = c
    this.d = d
    this.e = e
    this.f = f
  }

  multiply(other: FakeDOMMatrix): FakeDOMMatrix {
    const {a, b, c, d, e, f} = this
    return new FakeDOMMatrix([
      a * other.a + c * other.b,
      b * other.a + d * other.b,
      a * other.c + c * other.d,
      b * other.c + d * other.d,
      a * other.e + c * other.f + e,
      b * other.e + d * other.f + f
    ])
  }

  translate(x = 0, y = 0): FakeDOMMatrix {
    return this.multiply(new FakeDOMMatrix([1, 0, 0, 1, x, y]))
  }

  scale(x = 1, y = x): FakeDOMMatrix {
    return this.multiply(new FakeDOMMatrix([x, 0, 0, y]))
  }

  rotate(degrees = 0): FakeDOMMatrix {
    const angle = (degrees * Math.PI) / 180
    return this.multiply(new FakeDOMMatrix([Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle)]))
  }

  transformPoint({x, y}: Point): Point {
    return {x: this.a * x + this.c * y + this.e, y: this.b * x + this.d * y + this.f}
  }
}

abstract class Outline {
  lines: Line[] = []

  protected abstract place(point: Point): Point

  #last(): Point {
    return this.lines.at(-1)?.at(-1) ?? {x: 0, y: 0}
  }

  protected extend(points: Line): void {
    const line = this.lines.at(-1)
    if (line === undefined) this.lines.push([...points])
    else line.push(...points)
  }

  moveTo(x: number, y: number): void {
    this.lines.push([this.place({x, y})])
  }

  lineTo(x: number, y: number): void {
    this.extend([this.place({x, y})])
  }

  closePath(): void {
    const [first] = this.lines.at(-1) ?? []
    if (first !== undefined) this.extend([first])
  }

  quadraticCurveTo(controlX: number, controlY: number, x: number, y: number): void {
    const [from, control, to] = [this.#last(), this.place({x: controlX, y: controlY}), this.place({x, y})]
    const at = (axis: 'x' | 'y', share: number): number =>
      (1 - share) ** 2 * from[axis] + 2 * share * (1 - share) * control[axis] + share ** 2 * to[axis]
    this.extend(steps(curveSteps, share => ({x: at('x', share), y: at('y', share)})))
  }

  bezierCurveTo(firstX: number, firstY: number, secondX: number, secondY: number, x: number, y: number): void {
    const [from, first, second, to] = [
      this.#last(),
      this.place({x: firstX, y: firstY}),
      this.place({x: secondX, y: secondY}),
      this.place({x, y})
    ]
    const at = (axis: 'x' | 'y', share: number): number =>
      (1 - share) ** 3 * from[axis] +
      3 * share * (1 - share) ** 2 * first[axis] +
      3 * share ** 2 * (1 - share) * second[axis] +
      share ** 3 * to[axis]
    this.extend(steps(curveSteps, share => ({x: at('x', share), y: at('y', share)})))
  }

  ellipse(x: number, y: number, radiusX: number, radiusY: number, turn: number, from: number, to: number, isBackwards = false): void {
    const full = Math.PI * 2
    const sweep = Math.abs(to - from) >= full ? full : ((((to - from) * (isBackwards ? -1 : 1)) % full) + full) % full
    const at = (share: number): Point => {
      const angle = from + sweep * share * (isBackwards ? -1 : 1)
      const [across, down] = [Math.cos(angle) * radiusX, Math.sin(angle) * radiusY]
      return this.place({
        x: x + across * Math.cos(turn) - down * Math.sin(turn),
        y: y + across * Math.sin(turn) + down * Math.cos(turn)
      })
    }
    this.extend([at(0), ...steps(roundSteps, at)])
  }

  arc(x: number, y: number, radius: number, from: number, to: number, isBackwards = false): void {
    this.ellipse(x, y, radius, radius, 0, from, to, isBackwards)
  }

  arcTo(cornerX: number, cornerY: number, x: number, y: number): void {
    this.lineTo(cornerX, cornerY)
    this.lineTo(x, y)
  }

  rect(x: number, y: number, width: number, height: number): void {
    this.moveTo(x, y)
    this.lineTo(x + width, y)
    this.lineTo(x + width, y + height)
    this.lineTo(x, y + height)
    this.closePath()
  }

  roundRect(x: number, y: number, width: number, height: number): void {
    this.rect(x, y, width, height)
  }
}

export class FakePath2D extends Outline {
  readonly description: string

  constructor(source: FakePath2D | string = '') {
    super()
    this.description = typeof source === 'string' ? source : source.description
    if (typeof source !== 'string') this.addPath(source)
  }

  protected place(point: Point): Point {
    return point
  }

  addPath(path: FakePath2D, matrix = new FakeDOMMatrix()): void {
    this.lines.push(...path.lines.map(line => line.map(point => matrix.transformPoint(point))))
  }
}

interface Mark {
  readonly how: 'stroke' | 'fill' | 'text'
  readonly lines: readonly Line[]
  readonly colour: string
  readonly width: number
  readonly text: string
}

interface Style {
  fillStyle: Colour
  strokeStyle: Colour
  lineWidth: number
  globalAlpha: number
  font: string
  matrix: FakeDOMMatrix
}

const isFar = (point: Point, from: Point, to: Point, reach: number): boolean => {
  const [across, down] = [to.x - from.x, to.y - from.y]
  const length = across ** 2 + down ** 2
  const share = length === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - from.x) * across + (point.y - from.y) * down) / length))
  return Math.hypot(point.x - from.x - across * share, point.y - from.y - down * share) > reach
}

const lengthOf = (line: Line): number =>
  line.reduce((length, {x, y}, index) => length + (index === 0 ? 0 : Math.hypot(x - line[index - 1].x, y - line[index - 1].y)), 0)

const isNear = (point: Point, line: Line, reach: number): boolean =>
  line.some((to, index) => !isFar(point, line[Math.max(0, index - 1)], to, reach))

export class FakeCanvasContext extends Outline implements Style {
  readonly canvas: HTMLCanvasElement
  readonly #contextOf: (canvas: HTMLCanvasElement) => FakeCanvasContext
  readonly #saved: Style[] = []
  marks: Mark[] = []
  matrix = new FakeDOMMatrix()
  fillStyle: Colour = '#000'
  strokeStyle: Colour = '#000'
  lineWidth = 1
  globalAlpha = 1
  font = '10px sans-serif'

  constructor(canvas: HTMLCanvasElement, contextOf: (canvas: HTMLCanvasElement) => FakeCanvasContext) {
    super()
    this.canvas = canvas
    this.#contextOf = contextOf
  }

  get texts(): string[] {
    return this.named.map(({text}) => text)
  }

  get named(): {text: string; at: Point}[] {
    return this.marks.filter(({how}) => how === 'text').map(({text, lines}) => ({text, at: lines[0][0]}))
  }

  get colours(): string {
    return JSON.stringify([...new Set(this.marks.map(({colour}) => colour))].sort())
  }

  shareFollowed(line: readonly Point[]): number {
    const strokes = this.marks.flatMap(({how, lines}) => (how === 'stroke' ? lines.filter(each => lengthOf(each) > shortestRoad) : []))
    return line.filter(point => strokes.some(stroke => isNear(point, stroke, 12))).length / line.length
  }

  marksNear(point: Point, reach: number): number {
    return this.marks.filter(({lines}) => lines.some(line => isNear(point, line, reach))).length
  }

  marksAlong(line: readonly Point[]): number[] {
    return line.map(point => this.marksNear(point, 25))
  }

  protected place(point: Point): Point {
    return this.matrix.transformPoint(point)
  }

  #mark(how: Mark['how'], lines: readonly Line[], text = ''): void {
    if (this.globalAlpha <= 0) return
    const colour = how === 'stroke' ? this.strokeStyle : this.fillStyle
    this.marks.push({how, lines, colour: typeof colour === 'string' ? colour : 'gradient', width: this.lineWidth, text})
  }

  #placed(path: FakePath2D): Line[] {
    return path.lines.map(line => line.map(point => this.place(point)))
  }

  save(): void {
    const {fillStyle, strokeStyle, lineWidth, globalAlpha, font, matrix} = this
    this.#saved.push({fillStyle, strokeStyle, lineWidth, globalAlpha, font, matrix})
  }

  restore(): void {
    Object.assign(this, this.#saved.pop())
  }

  translate(x: number, y: number): void {
    this.matrix = this.matrix.translate(x, y)
  }

  scale(x: number, y: number): void {
    this.matrix = this.matrix.scale(x, y)
  }

  rotate(angle: number): void {
    this.matrix = this.matrix.rotate((angle * 180) / Math.PI)
  }

  transform(...numbers: number[]): void {
    this.matrix = this.matrix.multiply(new FakeDOMMatrix(numbers))
  }

  setTransform(first: number | FakeDOMMatrix = 1, ...rest: number[]): void {
    this.matrix = typeof first === 'number' ? new FakeDOMMatrix([first, ...rest]) : first
  }

  resetTransform(): void {
    this.matrix = new FakeDOMMatrix()
  }

  getTransform(): FakeDOMMatrix {
    return this.matrix
  }

  beginPath(): void {
    this.lines = []
  }

  stroke(path?: FakePath2D): void {
    this.#mark('stroke', path === undefined ? this.lines : this.#placed(path), path?.description)
  }

  fill(path?: FakePath2D | string): void {
    const isPath = path instanceof FakePath2D
    this.#mark('fill', isPath ? this.#placed(path) : this.lines, isPath ? path.description : '')
  }

  clip(): void {}

  #rectangle(x: number, y: number, width: number, height: number): Line[] {
    const path = new FakePath2D()
    path.rect(x, y, width, height)
    return this.#placed(path)
  }

  fillRect(x: number, y: number, width: number, height: number): void {
    this.#mark('fill', this.#rectangle(x, y, width, height))
  }

  clearRect(x: number, y: number, width: number, height: number): void {
    const [line] = this.#rectangle(x, y, width, height)
    const {width: whole, height: high} = this.canvas
    const [across, down] = [line.map(point => point.x), line.map(point => point.y)]
    const isWhole = Math.min(...across, ...down) <= 0 && Math.max(...across) > whole - 1 && Math.max(...down) > high - 1
    if (isWhole) this.marks = []
  }

  fillText(text: string, x: number, y: number): void {
    this.#mark('text', [[this.place({x, y})]], text)
  }

  strokeText(): void {}

  drawImage(image: HTMLCanvasElement, ...place: number[]): void {
    const [sourceX, sourceY, sourceWidth, sourceHeight, x, y, width, height] =
      place.length === 8 ? place : [0, 0, image.width, image.height, place[0], place[1], place[2] ?? image.width, place[3] ?? image.height]
    const matrix = this.matrix
      .translate(x, y)
      .scale(width / sourceWidth, height / sourceHeight)
      .translate(-sourceX, -sourceY)
    for (const mark of this.#contextOf(image).marks) {
      this.marks.push({...mark, lines: mark.lines.map(line => line.map(point => matrix.transformPoint(point)))})
    }
  }

  createLinearGradient(): object {
    return {addColorStop() {}}
  }

  createRadialGradient(): object {
    return {addColorStop() {}}
  }

  createPattern(): object {
    return {setTransform() {}}
  }

  putImageData(): void {}

  setLineDash(): void {}

  isPointInPath(): boolean {
    return false
  }
}
