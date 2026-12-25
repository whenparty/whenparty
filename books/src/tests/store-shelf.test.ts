import assert from 'node:assert/strict'
import {beforeEach, test} from 'node:test'
import {FakeServiceWorkers} from './service-workers.ts'

let serviceWorkers: FakeServiceWorkers
Object.defineProperty(globalThis, 'navigator', {
  value: {
    get serviceWorker() {
      return serviceWorkers
    }
  }
})
Object.assign(globalThis, {matchMedia: () => ({matches: true})})
const {storeShelf, workerAnswers} = await import('../scripts/save/store-shelf.ts')

beforeEach(() => {
  serviceWorkers = new FakeServiceWorkers()
})

const settled = (): Promise<void> => new Promise(resolve => setImmediate(resolve))

test('«Сохранено» lies: before the worker is registered, the wait for the shelf registers it and ends when it is installed', async () => {
  serviceWorkers.install()
  let stored: boolean | undefined
  void storeShelf().then(result => (stored = result))
  await settled()
  assert.deepEqual([serviceWorkers.registered, stored], [['/worker.js'], undefined])
  serviceWorkers.finish('installed')
  await settled()
  assert.equal(stored, true)
})

test('«Сохранено» lies: an app that runs an earlier worker looks for the next one and waits for it', async () => {
  serviceWorkers.offer()
  const storing = storeShelf()
  await settled()
  serviceWorkers.finish('installed')
  assert.deepEqual([await storing, serviceWorkers.updates], [true, 1])
})

test('«Сохранено» lies: a worker that fails to install stores no shelf', async () => {
  serviceWorkers.install()
  const storing = storeShelf()
  await settled()
  serviceWorkers.finish('redundant')
  assert.equal(await storing, false)
})

test('the ring stands still for ever: with no worker to wait for, the wait ends at once', async () => {
  assert.equal(await storeShelf(), false)
})

test('the ring stands still for ever: a site that does not answer the question for the worker counts as gone', async ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']})
  serviceWorkers.hangs = true
  const refused = assert.rejects(storeShelf(), /did not answer/)
  await settled()
  mock.timers.tick(20_000)
  await refused
})

test('«Сохранено» lies: a page that no worker answers waits until one takes it', async () => {
  let answers = false
  void workerAnswers().then(() => (answers = true))
  await settled()
  assert.equal(answers, false)
  serviceWorkers.takePage()
  await settled()
  assert.equal(answers, true)
})

test('the ring stands still for ever: a page that a worker has taken does not wait for another', async () => {
  serviceWorkers.takePage()
  await workerAnswers()
})

test('the ring stands still for ever: the wait for a worker that does not take the page ends after 20 s, and not before', async ({
  mock
}) => {
  mock.timers.enable({apis: ['setTimeout']})
  let failure: Error | undefined
  void workerAnswers().catch((error: Error) => (failure = error))
  await settled()
  mock.timers.tick(19_999)
  await settled()
  assert.equal(failure, undefined)
  mock.timers.tick(1)
  await settled()
  assert.match(failure!.message, /did not answer/)
})
