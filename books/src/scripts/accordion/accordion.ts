// Stryker disable all: it draws, which a person checks
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  type MeshLambertMaterial,
  PCFSoftShadowMap,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  type Texture,
  WebGLRenderer
} from 'three'
import '../../styles/accordion.css'
import {flyOutOf, type Frame} from '../flight.ts'
import type {Performance} from '../player.ts'
import {roomForText} from '../theatre/eye.ts'
import {clamp} from '../theatre/maths.ts'
import {Pictures} from '../theatre/pictures.ts'
import type {Voice} from '../theatre/show.ts'
import type {Tale} from '../theatre/tale.ts'
import {planTale, sentenceAt, type SpreadPlan} from '../theatre/timeline.ts'
import {AccordionShow} from './accordion-show.ts'
import {Dust} from './dust.ts'
import {type Folds, foldsAt, pageHeight, pageWidth, placeAt, risenAt} from './folds.ts'
import {Gaze} from './gaze.ts'
import {Lens} from './lens.ts'
import {LeafLight} from './light.ts'
import {isEndBeside} from './room.ts'
import {Slope} from './slope.ts'

const longestFrame = 0.1
const driftToJump = 0.3
const settling = 2.6
const settled = 0.0005
const sharpestPixels = 1.6
const slowFrame = 0.024
const framesToJudge = 40
const widestPhone = 500
const pageWidthOnPhone = 960

type Page = {front: Slope<MeshLambertMaterial>; back: Slope<MeshLambertMaterial>; rib: Mesh; name: string; inSight: boolean}
export type Staging = {tale: Tale; picturesUrl: string}

const plain = (red: number, green: number, blue: number): Texture => {
  const texture = new DataTexture(new Uint8Array([red, green, blue, 255]), 1, 1)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

export class Accordion implements Performance {
  readonly show: AccordionShow
  readonly #turns: readonly number[]
  readonly #plan: SpreadPlan
  readonly #host: HTMLElement
  readonly #end: HTMLElement
  readonly #renderer: WebGLRenderer
  readonly #world = new Scene()
  readonly #light: LeafLight
  readonly #gaze = new Gaze()
  readonly #lens: Lens
  readonly #dust: Dust
  readonly #pictures: Pictures
  readonly #pages: Page[]
  readonly #table: Mesh<BufferGeometry, MeshLambertMaterial>
  readonly #paper: MeshLambertMaterial
  readonly #blank = plain(251, 236, 212)
  readonly #fewestSamples = 10
  readonly #mostSamples: number
  #samples: number
  #scale = 1
  #slow = 0
  #judged = 0
  #placeOnShelf: () => Frame = () => new DOMRect(0, 0, 200, 200)
  #lastFrame = 0
  #second = 0
  #ahead = 0
  #breath = 0
  #lastPage = -1
  #arrived = 0
  #drawn = ''
  #hasDrawn = false

  constructor(host: HTMLElement, voice: Voice, {tale, picturesUrl}: Staging, onChange: () => void) {
    this.#host = host
    this.#end = host.querySelector('#end')!
    this.#turns = tale.turns!
    this.#plan = planTale(tale)[0]!
    const onPhone = matchMedia('(pointer: coarse)').matches
    this.#samples = onPhone ? 12 : 20
    this.#mostSamples = onPhone ? 16 : 26
    this.#renderer = new WebGLRenderer({antialias: false, powerPreference: 'high-performance'})
    this.#renderer.autoClear = false
    this.#renderer.shadowMap.enabled = true
    this.#renderer.shadowMap.type = PCFSoftShadowMap
    this.#renderer.shadowMap.autoUpdate = false
    this.canvas.classList.add('accordion')
    this.canvas.hidden = true
    this.canvas.addEventListener('click', () => this.show.togglePause())
    host.append(this.canvas)
    this.#world.background = new Color('#8a5a36')
    this.#light = new LeafLight(this.#world)
    this.#lens = new Lens(this.#renderer)
    this.#dust = new Dust({second: this.#light.uniforms.second, focus: this.#light.uniforms.focus}, this.#gaze.target)
    this.#table = this.#layTable()
    this.#paper = this.#light.cover(this.#blank)
    this.#pages = this.#foldPages()
    const isPage = (name: string): boolean => /^\d+$/.test(name)
    const isPhone = Math.min(screen.width, screen.height) <= widestPhone
    this.#pictures = new Pictures(
      picturesUrl,
      ({texture}) => {
        texture.anisotropy = 8
        this.#arrived++
      },
      name => (isPhone && isPage(name) ? pageWidthOnPhone : undefined)
    )
    this.show = new AccordionShow(this.#turns, this.#plan.to, voice, {
      changed: () => {
        if (this.show.state === 'shut') this.canvas.hidden = true
        onChange()
      },
      moved: second => this.#moveTo(second)
    })
    void this.#pictures.ask()
  }

  get canvas(): HTMLCanvasElement {
    return this.#renderer.domElement
  }

  get sentence(): string {
    return this.show.state === 'telling' ? sentenceAt(this.#plan, this.#plan.lead + this.show.second) : ''
  }

  open(placeOnShelf: () => Frame, calm: boolean): Promise<void> {
    this.#placeOnShelf = placeOnShelf
    this.canvas.hidden = false
    const opened = this.show.open(calm)
    this.#ahead = calm ? 0 : -1
    this.#breath = 0
    this.#gaze.makeRoom(this.#size, 1)
    this.#draw(0)
    this.#lastFrame = performance.now()
    requestAnimationFrame(this.#step)
    return opened
  }

  read(reading: boolean): void {
    this.#gaze.reading = reading
  }

  dispose(): void {
    this.#pictures.stop()
    this.#lens.dispose()
    this.#light.dispose()
    this.#renderer.dispose()
    this.#renderer.forceContextLoss()
    this.canvas.remove()
  }

  get #size(): {width: number; height: number} {
    return {width: this.#host.clientWidth, height: this.#host.clientHeight}
  }

  get #place(): number {
    return clamp(placeAt(this.#turns, this.#second, this.show.calm) + this.#ahead, -1, this.#pages.length - 1)
  }

  readonly #step = (now: number): void => {
    if (this.show.state === 'shut') return
    const seconds = Math.min(longestFrame, Math.max(0, now - this.#lastFrame) / 1000)
    this.#lastFrame = now
    this.show.tick(seconds)
    if (this.#hasDrawn) this.#judge(seconds)
    this.#draw(seconds)
    requestAnimationFrame(this.#step)
  }

  #moveTo(second: number): void {
    const place = this.#pages ? this.#place : 0
    this.#second = second
    this.#ahead = 0
    if (!this.show.calm) this.#ahead = place - this.#place
  }

  #follow(seconds: number): void {
    const {show} = this
    if (!show.paused) this.#ahead *= Math.exp(-settling * seconds * show.flight)
    if (Math.abs(this.#ahead) < settled) this.#ahead = 0
    if (show.state === 'opening' || (show.state === 'telling' && !show.paused)) this.#breath += seconds
    if (show.state !== 'telling' || show.paused) return
    if (show.isSounding || show.isSilent) this.#second += seconds
    const behind = show.second - this.#second
    this.#second += Math.abs(behind) > driftToJump ? behind : behind * Math.min(1, seconds * 4)
  }

  #draw(seconds: number): void {
    const {width, height} = this.#size
    if (width === 0 || height === 0) return
    this.#follow(seconds)
    this.#gaze.ended = this.show.state === 'ended'
    this.#host.classList.toggle('beside', this.#gaze.reading && roomForText({width, height}).beside > 0)
    this.#host.classList.toggle('end-beside', this.#gaze.ended && isEndBeside({width, height}))
    this.#gaze.makeRoom({width, height}, this.show.calm ? 1 : clamp(seconds * 5), height - this.#end.offsetTop)
    flyOutOf(this.#placeOnShelf(), this.canvas, this.show.flight)
    this.#askForPictures()
    const place = this.#place
    const folds = foldsAt(place, this.#pages.length)
    const breath = this.show.calm ? 0 : this.#breath
    const ridge = this.#gaze.look(place, folds, this.#pages.length, breath, !this.show.calm, {width, height})
    const {camera, focus} = this.#gaze
    const drawn = [place, breath, this.#arrived, width, height, this.#samples, this.#scale, ...camera.projectionMatrix.elements].join()
    this.#hasDrawn = drawn !== this.#drawn
    if (!this.#hasDrawn) return
    this.#drawn = drawn
    this.#resize(width, height)
    this.#pose(place, folds, breath)
    this.#light.shineOn(ridge)
    const {uniforms} = this.#light
    uniforms.second.value = breath
    uniforms.focus.value = focus
    uniforms.confusion.value = this.#lens.confusionOf(camera, this.#samples)
    this.#lens.take(this.#world, camera, focus, this.#samples, breath)
    this.#dust.sharpen(this.canvas.height)
    this.#renderer.render(this.#dust.world, camera)
  }

  #resize(width: number, height: number): void {
    const ratio = Math.min(devicePixelRatio, sharpestPixels) * this.#scale
    const [across, down] = [Math.round(width * ratio), Math.round(height * ratio)]
    if (this.canvas.width === across && this.canvas.height === down) return
    this.#renderer.setSize(across, down, false)
    this.#lens.resize(across, down)
  }

  #judge(seconds: number): void {
    if (document.visibilityState !== 'visible' || this.show.flight < 1) return
    if (seconds > slowFrame) this.#slow++
    if (++this.#judged < framesToJudge) return
    if (this.#slow > 14) {
      if (this.#samples > this.#fewestSamples) this.#samples = Math.max(this.#fewestSamples, this.#samples - 3)
      else if (this.#scale > 0.6) this.#scale -= 0.12
    } else if (this.#slow < 2 && this.#samples < this.#mostSamples) this.#samples++
    this.#slow = this.#judged = 0
  }

  #askForPictures(): void {
    const page = this.show.spread.index
    if (page !== this.#lastPage) void this.#pictures.ask()
    this.#lastPage = page
    this.#lay(this.#table.material, 'wood', 7, 7)
    this.#lay(this.#paper, 'paper', 3, 2)
  }

  #lay(material: MeshLambertMaterial, name: string, across: number, down: number): void {
    const texture = this.#pictures.get(name)?.texture
    if (!texture || material.map === texture) return
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.repeat.set(across, down)
    material.map = texture
  }

  #layTable(): Mesh<BufferGeometry, MeshLambertMaterial> {
    const board = new PlaneGeometry(90, 90).rotateX(-Math.PI / 2)
    board.setAttribute('color', new Float32BufferAttribute(Array<number>(12).fill(1), 3))
    const table = new Mesh(board, this.#light.cover(plain(160, 106, 62)))
    table.position.y = -0.02
    table.receiveShadow = true
    table.renderOrder = 99
    this.#world.add(table)
    return table
  }

  #foldPages(): Page[] {
    const edge = new MeshBasicMaterial({color: '#f3dfbd'})
    const thread = new CylinderGeometry(0.007, 0.007, pageWidth, 6).rotateZ(Math.PI / 2)
    return this.#turns.map((_, page) => {
      const front = new Slope(this.#light.cover(this.#blank), page * 2)
      const back = new Slope(this.#paper, page * 2 + 1)
      const rib = new Mesh(thread, edge)
      rib.renderOrder = page * 2
      this.#world.add(front.mesh, back.mesh, rib)
      return {front, back, rib, name: String(page + 1).padStart(2, '0'), inSight: false}
    })
  }

  #pose(place: number, {angles, feet}: Folds, second: number): void {
    const spreadOf = (page: number): number => pageHeight * Math.sin(angles[page] ?? 0)
    this.#pages.forEach((sheet, page) => {
      const {front, back, rib} = sheet
      const ahead = page - place
      const risen = risenAt(ahead)
      const inSight = risen > 0.001
      front.mesh.visible = back.mesh.visible = rib.visible = inSight
      if (!inSight) {
        if (sheet.inSight) front.mesh.material.map!.dispose()
        sheet.inSight = false
        return
      }
      sheet.inSight = true
      front.mesh.material.map = this.#pictures.get(sheet.name)?.texture ?? this.#blank
      const foot = feet[page]!
      const spread = spreadOf(page)
      const top = {y: pageHeight * Math.cos(angles[page]!) * risen, z: foot - spread}
      const leaving = clamp(-ahead) * clamp(1.0001 + ahead) * 4
      const gapBefore = page > 0 ? spreadOf(page - 1) + spread : 9
      const gapAfter = page < this.#pages.length - 1 ? spreadOf(page + 1) + spread : 9
      front.bend(top, {y: 0, z: foot}, 0.035 + 0.13 * leaving + 0.006 * Math.sin(second * 0.9 + page * 2), gapBefore)
      back.bend(top, {y: 0, z: foot - 2 * spread}, 0.03 + 0.05 * leaving, gapAfter)
      rib.position.set(0, top.y, top.z)
    })
  }
}
