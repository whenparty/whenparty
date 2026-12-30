import {patiently} from './patience.ts'

type Part = Uint8Array<ArrayBuffer>
type Loading = {readonly isRest: boolean; readonly headers: Headers; readonly parts: AsyncGenerator<Part>}
type Following = {readonly signal?: AbortSignal; readonly onBytes?: () => void}

const partOfFile = 206
const nothingLeft = 416
const aboutTheWay = ['cache-control', 'content-encoding', 'content-length', 'vary']

async function* cutOffAtSilence(body: ReadableStream<Uint8Array>, loading: AbortController): AsyncGenerator<Part> {
  const reader = body.getReader()
  try {
    for (let part = await patiently(reader.read()); !part.done; part = await patiently(reader.read())) yield part.value as Part
  } finally {
    loading.abort()
  }
}

export const load = async (url: string, {signal, from = 0}: {signal?: AbortSignal; from?: number} = {}): Promise<Loading> => {
  const loading = new AbortController()
  try {
    const stop = signal ? AbortSignal.any([signal, loading.signal]) : loading.signal
    const ask = (first: number): Promise<Response> =>
      patiently(fetch(url, {headers: first > 0 ? {range: `bytes=${first}-`} : {}, signal: stop}))
    const answer = await ask(from)
    const response = answer.status === nothingLeft ? await ask(0) : answer
    if (!response.ok || !response.body) throw new Error(`${url} did not load: ${response.status}`)
    const headers = new Headers(response.headers)
    for (const name of aboutTheWay) headers.delete(name)
    return {isRest: response.status === partOfFile, headers, parts: cutOffAtSilence(response.body, loading)}
  } catch (error) {
    loading.abort()
    throw error
  }
}

export class Download {
  readonly #url: string
  #headers = new Headers()
  #parts: Part[] = []
  #isWhole = false

  constructor(url: string) {
    this.#url = url
  }

  get bytes(): number {
    return this.#parts.reduce((total, {length}) => total + length, 0)
  }

  async finish({signal, onBytes}: Following = {}): Promise<Response> {
    if (!this.#isWhole) await this.#loadRest({signal, onBytes})
    return new Response(new Blob(this.#parts), {headers: this.#headers})
  }

  async #loadRest({signal, onBytes}: Following): Promise<void> {
    const {isRest, headers, parts} = await load(this.#url, {signal, from: this.bytes})
    if (!isRest) {
      this.#headers = headers
      this.#parts = []
    }
    for await (const part of parts) {
      this.#parts.push(part)
      onBytes?.()
    }
    this.#isWhole = true
  }
}

export const download = (url: string): Promise<Response> => new Download(url).finish()
