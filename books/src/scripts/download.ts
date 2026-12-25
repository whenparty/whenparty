import {patiently} from './patience.ts'

type Part = Uint8Array<ArrayBuffer>
type Loading = {readonly headers: Headers; readonly parts: AsyncGenerator<Part>}

const aboutTheWay = ['cache-control', 'content-encoding', 'content-length', 'vary']

async function* cutOffAtSilence(body: ReadableStream<Uint8Array>, loading: AbortController): AsyncGenerator<Part> {
  const reader = body.getReader()
  try {
    for (let part = await patiently(reader.read()); !part.done; part = await patiently(reader.read())) yield part.value as Part
  } finally {
    loading.abort()
  }
}

export const load = async (url: string, signal?: AbortSignal): Promise<Loading> => {
  const loading = new AbortController()
  try {
    const response = await patiently(fetch(url, {signal: signal ? AbortSignal.any([signal, loading.signal]) : loading.signal}))
    if (!response.ok || !response.body) throw new Error(`${url} did not load: ${response.status}`)
    const headers = new Headers(response.headers)
    for (const name of aboutTheWay) headers.delete(name)
    return {headers, parts: cutOffAtSilence(response.body, loading)}
  } catch (error) {
    loading.abort()
    throw error
  }
}

export const download = async (
  url: string,
  {signal, onBytes}: {signal?: AbortSignal; onBytes?: (bytes: number) => void} = {}
): Promise<Response> => {
  const {headers, parts} = await load(url, signal)
  const received: Part[] = []
  for await (const part of parts) {
    received.push(part)
    onBytes?.(part.length)
  }
  return new Response(new Blob(received), {headers})
}
