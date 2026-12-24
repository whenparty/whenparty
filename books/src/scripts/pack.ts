export type PackEntry = {name: string; bytes: number; type?: string}

const lengthBytes = 4

export async function* readPack(parts: AsyncIterable<Uint8Array>): AsyncGenerator<{entry: PackEntry; bytes: Uint8Array<ArrayBuffer>}> {
  let waiting = new Uint8Array(0)
  let entries: PackEntry[] | undefined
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
      entries = JSON.parse(new TextDecoder().decode(take(headerLength))) as PackEntry[]
    }
    while (next < entries.length && waiting.length >= entries[next]!.bytes) {
      const entry = entries[next++]!
      yield {entry, bytes: take(entry.bytes)}
    }
  }
  if (!entries || next < entries.length) throw new Error('The pack ended too early')
}

export async function* partsOf(body: ReadableStream<Uint8Array>): AsyncGenerator<Uint8Array> {
  const reader = body.getReader()
  for (let part = await reader.read(); !part.done; part = await reader.read()) yield part.value
}
