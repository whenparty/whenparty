import assert from 'node:assert/strict'
import {beforeEach, test} from 'node:test'

class FakeMediaQuery {
  matches = false
}

class FakeServiceWorkers {
  registered: string[] = []
  refusal: Error | undefined

  async register(url: string): Promise<void> {
    if (this.refusal) throw this.refusal
    this.registered.push(url)
  }
}

const standalone = new FakeMediaQuery()
const serviceWorkers = new FakeServiceWorkers()
let load = (): void => {}
const warnings: Error[] = []
console.warn = (error: Error) => warnings.push(error)
Object.defineProperty(globalThis, 'navigator', {value: {serviceWorker: serviceWorkers}})
Object.assign(globalThis, {
  matchMedia: (query: string) => (query === '(display-mode: standalone)' ? standalone : new FakeMediaQuery()),
  addEventListener: (event: string, listener: () => void) => event === 'load' && (load = listener)
})
const {isApp, keepShelf} = await import('../scripts/app.ts')

beforeEach(() => {
  load = () => {}
  serviceWorkers.registered = []
  serviceWorkers.refusal = undefined
})

test('the site in a browser gets heavier: it registers no worker', ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']})
  standalone.matches = false
  assert.equal(isApp(), false)
  keepShelf()
  load()
  mock.timers.tick(60_000)
  assert.deepEqual(serviceWorkers.registered, [])
})

test('the proxy refuses the install: the app registers the worker 3.1 s after its page has loaded, and not before', ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']})
  standalone.matches = true
  assert.equal(isApp(), true)
  keepShelf()
  mock.timers.tick(60_000)
  load()
  mock.timers.tick(3099)
  assert.deepEqual(serviceWorkers.registered, [])
  mock.timers.tick(1)
  assert.deepEqual(serviceWorkers.registered, ['/worker.js'])
})

test('a failed update breaks the app: a worker that does not load leaves only a warning', async ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']})
  standalone.matches = true
  serviceWorkers.refusal = new Error('no network')
  keepShelf()
  load()
  mock.timers.tick(3100)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(warnings, [serviceWorkers.refusal])
})
