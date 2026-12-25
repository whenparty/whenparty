import assert from 'node:assert/strict'
import {test} from 'node:test'
import {voiceAnswer} from '../scripts/worker/voice-answer.ts'

const recording = '0123456789'
const type = {'content-type': 'audio/mpeg'}
const whole = {status: 200, body: recording, length: '10', range: null}
const part = (body: string, range: string) => ({status: 206, body, length: `${body.length}`, range: `bytes ${range}/10`})
const refused = {status: 416, body: '', length: '0', range: 'bytes */10'}

const examples = [
  ['GET', undefined, whole],
  ['GET', 'bytes=0-1', part('01', '0-1')],
  ['GET', 'bytes=4-4', part('4', '4-4')],
  ['GET', 'bytes=0-', part(recording, '0-9')],
  ['GET', 'bytes=7-', part('789', '7-9')],
  ['GET', 'bytes=9-', part('9', '9-9')],
  ['GET', 'bytes=8-9', part('89', '8-9')],
  ['GET', 'bytes=8-10', part('89', '8-9')],
  ['GET', 'Bytes=2-3', part('23', '2-3')],
  ['GET', 'bytes=-3', part('789', '7-9')],
  ['GET', 'bytes=-11', part(recording, '0-9')],
  ['GET', 'bytes=10-', refused],
  ['GET', 'bytes=10-12', refused],
  ['GET', 'bytes=-0', refused],
  ['GET', 'bytes=3-2', whole],
  ['GET', 'bytes=-', whole],
  ['GET', 'bytes=0-1,4-5', whole],
  ['GET', 'seconds=0-1', whole],
  ['HEAD', undefined, {...whole, body: ''}],
  ['HEAD', 'bytes=0-1', {...whole, body: ''}]
] as const

for (const [method, range, expected] of examples)
  test(`the voice does not play from the store: ${method} ${range ?? 'without a range'}`, async () => {
    const request = new Request('https://books.when.party/voice/1.mp3', {method, headers: range ? {range} : {}})
    const answer = await voiceAnswer(new Response(recording, {headers: type}), request)
    const {status, headers} = answer
    assert.deepEqual(
      {status, body: await answer.text(), length: headers.get('content-length'), range: headers.get('content-range')},
      expected
    )
    assert.deepEqual([headers.get('accept-ranges'), headers.get('content-type')], ['bytes', 'audio/mpeg'])
  })
