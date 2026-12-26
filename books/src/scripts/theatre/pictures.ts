import {SRGBColorSpace, Texture} from 'three'
import {partsOf, readPack} from '../pack.ts'

export type Picture = {texture: Texture; aspect: number}

export class Pictures {
  readonly #arrived = new Map<string, Picture>()
  readonly #loading = new AbortController()
  readonly #url: string
  readonly #onArrival: (picture: Picture) => void
  readonly #widthOf: (name: string) => number | undefined
  #missing = true

  constructor(url: string, onArrival: (picture: Picture) => void, widthOf: (name: string) => number | undefined = () => undefined) {
    this.#url = url
    this.#onArrival = onArrival
    this.#widthOf = widthOf
  }

  get(name: string): Picture | undefined {
    return this.#arrived.get(name)
  }

  stop(): void {
    this.#loading.abort()
  }

  async ask(): Promise<void> {
    if (!this.#missing) return
    this.#missing = false
    try {
      await this.#load()
    } catch (error) {
      this.#missing = true
      if (!this.#loading.signal.aborted) console.warn(error)
    }
  }

  async #load(): Promise<void> {
    const response = await fetch(this.#url, {priority: 'low', signal: this.#loading.signal})
    if (!response.ok || !response.body) throw new Error(`The pictures of the tale did not load: ${response.status}`)
    for await (const {entry, bytes} of readPack(partsOf(response.body))) {
      const bitmap = await createImageBitmap(new Blob([bytes], {type: 'image/webp'}), {
        imageOrientation: 'flipY',
        premultiplyAlpha: 'none',
        resizeWidth: this.#widthOf(entry.name),
        resizeQuality: 'high'
      })
      this.#loading.signal.throwIfAborted()
      const texture = new Texture(bitmap)
      texture.colorSpace = SRGBColorSpace
      texture.anisotropy = 4
      texture.flipY = false
      texture.needsUpdate = true
      const picture = {texture, aspect: bitmap.width / bitmap.height}
      this.#arrived.set(entry.name, picture)
      this.#onArrival(picture)
    }
  }
}
