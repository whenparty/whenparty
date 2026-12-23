import {SRGBColorSpace, Texture} from 'three'

export type PictureEntry = {name: string; bytes: number}

const lengthBytes = 4

export async function* readPack(parts: AsyncIterable<Uint8Array>): AsyncGenerator<{entry: PictureEntry; bytes: Uint8Array<ArrayBuffer>}> {
  let waiting = new Uint8Array(0)
  let entries: PictureEntry[] | undefined
  let next = 0
  const take = (length: number): Uint8Array<ArrayBuffer> => {
    const taken = waiting.slice(0, length)
    waiting = waiting.slice(length)
    return taken
  }
  for await (const part of parts) {
    const joined = new Uint8Array(waiting.length + part.length)
    joined.set(waiting)
    joined.set(part, waiting.length)
    waiting = joined
    if (!entries) {
      if (waiting.length < lengthBytes) continue
      const headerLength = new DataView(waiting.buffer).getUint32(0, true)
      if (waiting.length < lengthBytes + headerLength) continue
      take(lengthBytes)
      entries = JSON.parse(new TextDecoder().decode(take(headerLength))) as PictureEntry[]
    }
    while (next < entries.length && waiting.length >= entries[next]!.bytes) {
      const entry = entries[next++]!
      yield {entry, bytes: take(entry.bytes)}
    }
  }
  if (!entries || next < entries.length) throw new Error('The pack of pictures ended too early')
}

async function* partsOf(body: ReadableStream<Uint8Array>): AsyncGenerator<Uint8Array> {
  const reader = body.getReader()
  for (let part = await reader.read(); !part.done; part = await reader.read()) yield part.value
}

export type Picture = {texture: Texture; aspect: number}

export class Pictures {
  readonly #arrived = new Map<string, Picture>()
  readonly #loading = new AbortController()
  readonly #url: string
  readonly #onArrival: (picture: Picture) => void
  #missing = true

  constructor(url: string, onArrival: (picture: Picture) => void) {
    this.#url = url
    this.#onArrival = onArrival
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
      const bitmap = await createImageBitmap(new Blob([bytes], {type: 'image/webp'}), {imageOrientation: 'flipY', premultiplyAlpha: 'none'})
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
