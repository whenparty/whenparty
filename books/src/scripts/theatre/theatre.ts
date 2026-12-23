// Stryker disable all: it draws or sounds, which a person checks
import {AmbientLight, DirectionalLight, PCFSoftShadowMap, Scene, WebGLRenderer} from 'three'
import {Burst} from './burst.ts'
import {paintCover} from './cover.ts'
import {Eye, type Frame, roomForText} from './eye.ts'
import {PaperBook} from './paper-book.ts'
import {PaperScene} from './paper-scene.ts'
import {Pictures} from './pictures.ts'
import {rustle} from './rustle.ts'
import {Show} from './show.ts'
import type {Tale} from './tale.ts'
import {planTale, sentenceAt, type SpreadPlan} from './timeline.ts'
import type {RecordedVoice} from './voice.ts'

const ambient = 2.05
const sunlight = 1.75
const sharpestPixels = 2

export type Staging = {tale: Tale; picturesUrl: string; coverPictures: HTMLImageElement[]}

export class Theatre {
  readonly show: Show
  readonly #tale: Tale
  readonly #plan: SpreadPlan[]
  readonly #host: HTMLElement
  readonly #renderer: WebGLRenderer
  readonly #world = new Scene()
  readonly #book = new PaperBook()
  readonly #burst = new Burst()
  readonly #eye = new Eye()
  readonly #pictures: Pictures
  readonly #ambient = new AmbientLight('#fff', ambient)
  readonly #sun = new DirectionalLight('#fff3dc', sunlight)
  readonly #resizes: ResizeObserver
  #scene: PaperScene | undefined
  #placeOnShelf: () => Frame = () => new DOMRect(0, 0, 200, 200)
  #lastFrame = 0

  constructor(host: HTMLElement, voice: RecordedVoice, {tale, picturesUrl, coverPictures}: Staging, onChange: () => void) {
    this.#host = host
    this.#tale = tale
    this.#plan = planTale(tale)
    this.#renderer = new WebGLRenderer({antialias: true, alpha: true})
    this.#pictures = new Pictures(picturesUrl, ({texture}) => this.#renderer.initTexture(texture))
    this.#renderer.setPixelRatio(Math.min(devicePixelRatio, sharpestPixels))
    this.#renderer.shadowMap.enabled = true
    this.#renderer.shadowMap.type = PCFSoftShadowMap
    this.canvas.hidden = true
    host.append(this.canvas)
    this.#setLights()
    this.#book.dress(tale.cover.paper, paintCover(tale.cover, tale.title, coverPictures))
    this.#book.group.add(this.#burst.group)
    this.#world.add(this.#book.group)
    this.show = new Show(this.#plan, voice, {
      changed: onChange,
      spreadRaised: () => this.#raiseScene(),
      sparked: () => this.#burst.launch(),
      rustled: rustle
    })
    this.#resizes = new ResizeObserver(() => this.show.state !== 'shut' && this.#draw(0))
    this.#resizes.observe(host)
    this.#warmUp()
    void this.#pictures.ask()
  }

  get sentence(): string {
    const {spread, state} = this.show
    return spread && state === 'telling' ? sentenceAt(this.#plan[spread.index]!, spread.second) : ''
  }

  get canvas(): HTMLCanvasElement {
    return this.#renderer.domElement
  }

  open(placeOnShelf: () => Frame, calm: boolean, waited: number): Promise<void> {
    this.#placeOnShelf = placeOnShelf
    this.canvas.hidden = false
    const opened = this.show.open(calm, waited)
    this.#draw(0)
    this.#lastFrame = performance.now()
    requestAnimationFrame(this.#step)
    return opened
  }

  dispose(): void {
    this.#pictures.stop()
    this.#resizes.disconnect()
    this.#renderer.dispose()
    this.#renderer.forceContextLoss()
    this.canvas.remove()
  }

  read(reading: boolean): void {
    this.#eye.reading = reading
  }

  point(share: number): void {
    this.#eye.pointer = share
  }

  readonly #step = (now: number): void => {
    this.#draw(Math.max(0, now - this.#lastFrame) / 1000)
    this.#lastFrame = now
    if (this.show.state !== 'shut') requestAnimationFrame(this.#step)
    else this.canvas.hidden = true
  }

  #setLights(): void {
    this.#sun.position.set(-3.5, 8, 9)
    this.#sun.castShadow = true
    const {shadow} = this.#sun
    shadow.mapSize.set(2048, 2048)
    shadow.radius = 5
    shadow.bias = -0.0006
    shadow.normalBias = 0.02
    Object.assign(shadow.camera, {top: 8, bottom: -7, near: 1, far: 30})
    this.#world.add(this.#ambient, this.#sun)
  }

  #raiseScene(): void {
    void this.#pictures.ask()
    this.#dropScene()
    const {spread, calm} = this.show
    const {index} = spread!
    this.#scene = this.#build(index, calm)
  }

  #build(index: number, calm: boolean): PaperScene {
    const scene = new PaperScene(this.#tale.scenes[index]!, this.#plan[index]!, this.#pictures, this.#book.binding, calm)
    this.#book.group.add(scene.group)
    const side = scene.wide ? 14 : 9
    Object.assign(this.#sun.shadow.camera, {left: -side, right: side})
    this.#sun.shadow.camera.updateProjectionMatrix()
    return scene
  }

  #dropScene(): void {
    if (!this.#scene) return
    this.#book.group.remove(this.#scene.group)
    this.#scene.dispose()
    this.#scene = undefined
  }

  #warmUp(): void {
    const keepsShaders = this.#build(0, false)
    keepsShaders.place({second: 3, age: 3, fold: 0, wingsShut: 0})
    this.#burst.tick(0, {state: 'opening', opened: 1, glow: 1, flight: 1})
    this.#book.pose(1, 1, null)
    this.#eye.look(this.show, undefined, new DOMRect(0, 0, 200, 200), {width: 300, height: 150}, 0)
    this.#renderer.render(this.#world, this.#eye.camera)
    this.#renderer.getContext().flush()
    this.#book.group.remove(keepsShaders.group)
  }

  #draw(seconds: number): void {
    const {show} = this
    show.tick(seconds)
    if (show.spread) this.#scene?.place(show.spread)
    else this.#dropScene()
    this.#book.pose(show.opened, show.flight, show.turningSheet)
    this.#burst.tick(seconds, show)
    const width = this.#host.clientWidth
    const height = this.#host.clientHeight
    if (width === 0 || height === 0) return
    this.#host.classList.toggle('beside', this.#eye.reading && roomForText({width, height}).beside > 0)
    this.#eye.look(show, this.#scene, this.#placeOnShelf(), {width, height}, seconds)
    this.#ambient.intensity = ambient * this.#eye.light
    this.#sun.intensity = sunlight * this.#eye.light
    const ratio = this.#renderer.getPixelRatio()
    if (this.canvas.width !== Math.floor(width * ratio) || this.canvas.height !== Math.floor(height * ratio))
      this.#renderer.setSize(width, height, false)
    this.#renderer.render(this.#world, this.#eye.camera)
  }
}
