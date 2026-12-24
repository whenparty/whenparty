import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {beforeEach, test} from 'node:test'
import {getByRole} from '@testing-library/dom'
import {JSDOM} from 'jsdom'
import {PlainPlayer} from '../scripts/plain-player.ts'
import {type Event, type State, table} from './plain-player.states.ts'

const markup = /<section class="listen"[\s\S]*<\/section>/.exec(readFileSync('src/andrew/book.njk', 'utf8'))![0]
const recording = '/voice/mouse-and-bird.074efdad.mp3'
const {window} = new JSDOM('', {url: 'https://books.when.party/andrew/mouse-and-bird/'})
const {document} = window
Object.assign(globalThis, {document})

const noInternet = 'Голос и картинки не загрузились, похоже, нет интернета. Сказку можно прочитать вслух.'
const answered = (): Promise<void> => new Promise(resolve => setImmediate(resolve))

let answers: {arrive: (status?: number) => void; fail: () => void}[] = []
let asked: string[] = []
const FakeFetch = (url: string, {method, cache, signal}: RequestInit): Promise<Response> => {
  asked.push([method, new URL(url).pathname, cache].join(' '))
  return new Promise((resolve, reject) => {
    answers.push({
      arrive: (status = 200) => resolve(new Response(null, {status})),
      fail: () => reject(new TypeError('Failed to fetch'))
    })
    signal!.addEventListener('abort', () => reject(signal!.reason as Error))
  })
}
Object.assign(globalThis, {fetch: FakeFetch})

let section: HTMLElement
let audio: HTMLAudioElement
let player: PlainPlayer
let patience: AbortController[] = []
const sentence = (): string => getByRole(section, 'status').textContent

const ask = async (): Promise<void> => {
  void player.check()
  await answered()
}
const checked = async (outcome: 'arrive' | 'fail'): Promise<void> => {
  void player.check()
  answers.at(-1)![outcome]()
  await answered()
}

const reach: {readonly [S in State]: () => Promise<void>} = {
  shown: () => checked('arrive'),
  shownAndAsking: ask,
  playingAndAsking: async () => {
    Object.defineProperty(audio, 'paused', {value: false})
    await ask()
  },
  hidden: () => checked('fail'),
  hiddenAndAsking: async () => {
    await checked('fail')
    await ask()
  }
}

const happen: {readonly [E in Event]: () => void} = {
  check: () => void player.check(),
  siteAnswers: () => answers.at(-1)!.arrive(),
  siteAnswersWithError: () => answers.at(-1)!.arrive(503),
  networkFails: () => answers.at(-1)!.fail(),
  patienceEnds: () => patience.at(-1)!.abort(new DOMException('', 'TimeoutError')),
  earlierCheckIsAnswered: () => answers[0]!.arrive(),
  earlierCheckFails: () => answers[0]!.fail()
}

beforeEach(() => {
  document.body.innerHTML = markup.replace(/\{\{ book\.voice\.file \}\}/, recording.split('/').at(-1)!).replace(/\{[{%].*?[%}]\}/g, '')
  section = getByRole(document.body, 'region')
  audio = section.querySelector('audio')!
  player = new PlainPlayer(section)
  answers = []
  asked = []
  patience = []
})

for (const [state, row] of Object.entries(table) as [State, (typeof table)[State]][])
  for (const [event, cell] of Object.entries(row) as [Event, (typeof row)[Event]][]) {
    if ('impossible' in cell) continue
    test(`${cell.risk}: ${event} when the player is ${state}`, async ({mock}) => {
      mock.method(AbortSignal, 'timeout', () => {
        patience.push(new AbortController())
        return patience.at(-1)!.signal
      })
      const text = getByRole<HTMLDetailsElement>(section, 'group')
      await ask()
      await reach[state]()
      text.open = false
      asked = []
      happen[event]()
      await answered()
      const {says, ...outcome} = cell.outcome
      assert.deepEqual(
        {questions: asked.length, player: audio.hidden ? 'hidden' : 'shown', says: sentence(), opensText: text.open},
        {...outcome, says: says === 'nothing' ? '' : noInternet}
      )
    })
  }

test('a reader without the internet waits for a voice that cannot come: the question goes past the cache of the browser and takes no recording', async () => {
  await ask()
  assert.deepEqual(asked, [`HEAD ${recording} no-store`])
})

test('a reader without the internet waits for a voice that cannot come: a network that does not answer counts as none after 3 s, and not before', async ({
  mock
}) => {
  const patience = new AbortController()
  let asksFor: number | undefined
  mock.method(AbortSignal, 'timeout', (milliseconds: number) => {
    asksFor = milliseconds
    return patience.signal
  })
  const checking = player.check()
  await answered()
  assert.equal(sentence(), '')
  assert.equal(asksFor, 3000)
  patience.abort(new DOMException('', 'TimeoutError'))
  await checking
  assert.equal(sentence(), noInternet)
})

test('the focus gets lost: it moves from the player that goes to the text of the tale', async () => {
  audio.tabIndex = 0
  audio.focus()
  await checked('fail')
  assert.equal(document.activeElement?.textContent, 'Текст сказки')
})

test('the focus gets lost: it stays where it was outside the player', async () => {
  await checked('fail')
  assert.equal(document.activeElement, document.body)
})
