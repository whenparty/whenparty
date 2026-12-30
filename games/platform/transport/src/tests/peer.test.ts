import assert from 'node:assert/strict'
import {test} from 'node:test'
import {settle} from './fake-page.ts'
import {hostCandidate, PeerScene} from './peer-scene.ts'

const relay = (port: number) => ({candidate: `candidate:2 1 udp 1 203.0.113.1 ${port} typ relay`, sdpMid: '0', sdpMLineIndex: 0})

for (const side of ['calling', 'called'] as const) {
  test(`a late relay candidate makes the other side take the path for direct: the ${side} side sends one at once with the candidates that wait, or right after its description, and later candidates still go`, async () => {
    const scene = new PeerScene()
    const sent = () =>
      scene.h.socket.sent.flatMap(message => (message.d === undefined ? (message.t === 'signal' ? message.c : []) : ['description']))
    if (side === 'calling') {
      scene.connect()
    } else {
      scene.call()
    }
    scene.answerTurn()
    scene.rtc.gather(relay(49_200))
    assert.deepEqual(sent(), [])
    await settle()
    assert.deepEqual(sent(), ['description', relay(49_200)])
    scene.rtc.gather(hostCandidate)
    scene.rtc.gather(relay(49_201))
    assert.deepEqual(sent(), ['description', relay(49_200), hostCandidate, relay(49_201)])
    for (const later of [[hostCandidate], [hostCandidate, hostCandidate]]) {
      scene.rtc.gather(hostCandidate)
      scene.h.clock.advance(1_000)
      assert.deepEqual(sent(), ['description', relay(49_200), hostCandidate, relay(49_201), ...later])
    }
  })
}
