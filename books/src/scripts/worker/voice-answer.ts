const oneRange = /^bytes=(\d*)-(\d*)$/i

type Range = {from: number; to: number}

const rangeIn = (header: string | null, size: number): Range | undefined => {
  const [, first = '', last = ''] = oneRange.exec(header ?? '') ?? []
  if (!first && !last) return undefined
  if (!first) return {from: Math.max(0, size - Number(last)), to: size - 1}
  const from = Number(first)
  if (last && Number(last) < from) return undefined
  return {from, to: last ? Math.min(Number(last), size - 1) : size - 1}
}

export const voiceAnswer = async (stored: Response, request: Request): Promise<Response> => {
  const voice = await stored.blob()
  const {size} = voice
  const headers = new Headers(stored.headers)
  const answer = (status: number, body: Blob): Response => {
    headers.set('content-length', `${body.size}`)
    return new Response(request.method === 'HEAD' ? null : body, {status, headers})
  }
  headers.set('accept-ranges', 'bytes')
  const range = request.method === 'GET' ? rangeIn(request.headers.get('range'), size) : undefined
  if (!range) return answer(200, voice)
  if (range.from >= size) {
    headers.set('content-range', `bytes */${size}`)
    return answer(416, new Blob())
  }
  headers.set('content-range', `bytes ${range.from}-${range.to}/${size}`)
  return answer(206, voice.slice(range.from, range.to + 1))
}
