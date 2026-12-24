import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {beforeEach, mock, test} from 'node:test'
import {table} from './sw.states.js'

const origin = 'https://blog.when.party'
const build = {
  files: ['/styles.css?v=2'],
  pages: {
    '/': {hash: 'new'},
    '/offline.html': {hash: 'new'},
    '/post/': {hash: 'new', images: ['/post/cover.webp?v=2', '/post/figure.webp?v=1']},
    '/other/': {hash: 'new', images: ['/other/cover.webp?v=1']}
  }
}
const shell = {'/styles.css?v=2': 'current', '/?build=new': 'current', '/offline.html?build=new': 'offline page'}
const texts = {'/post/?build=new': 'current', '/other/?build=new': 'current'}
const images = {'/post/cover.webp?v=2': 'current', '/post/figure.webp?v=1': 'current'}
const earlierPage = 'earlier <img src="cover.webp?v=1"> <img src="figure.webp?v=1">'
const earlierFiles = {
  '/styles.css?v=1': 'earlier',
  '/post/?build=old': earlierPage,
  '/post/cover.webp?v=1': 'earlier',
  '/withdrawn/?build=old': 'earlier',
  '/withdrawn/cover.webp?v=1': 'earlier'
}
const states = {
  nothing: {files: shell, opened: []},
  text: {files: {...shell, ...texts}, opened: []},
  whole: {files: {...shell, ...texts, ...images}, opened: ['/post/']},
  earlierText: {files: {...shell, '/post/?build=old': earlierPage}, opened: []},
  earlier: {files: {...shell, ...earlierFiles, '/post/figure.webp?v=1': 'current'}, opened: ['/post/', '/withdrawn/']}
}

const urlOf = asked => new URL(asked.url ?? asked, origin)

class FakeCache {
  files = new Map()

  async match(asked, {ignoreSearch = false} = {}) {
    const wanted = urlOf(asked)
    for (const [url, body] of this.files)
      if (url === wanted.href || (ignoreSearch && new URL(url).pathname === wanted.pathname)) return new Response(body)
  }

  async put(asked, response) {
    this.files.set(urlOf(asked).href, await response.text())
  }

  async keys() {
    return [...this.files.keys()].map(url => ({url}))
  }

  async delete(asked) {
    return this.files.delete(urlOf(asked).href)
  }
}

class FakeNetwork {
  downloads = []
  isUp = true
  answersAfter = 0
  fails = undefined
  breaksDown = undefined

  fetch = async (asked, {cache} = {}) => {
    const {pathname, search} = urlOf(asked)
    const key = pathname + search
    this.downloads.push({key, at: Date.now(), cache})
    if (this.answersAfter > 0) await new Promise(resolve => setTimeout(resolve, this.answersAfter))
    if (!this.isUp || this.fails === key) throw new TypeError('Failed to fetch')
    return new Response('current', {status: this.breaksDown === key ? 500 : 200, headers: {From: 'network'}})
  }
}

class FakeWorkers {
  constructor(calls) {
    this.claim = async () => calls.push('claim')
  }
}

class FakeRegistration {
  installing = null
  waiting = null
}

const source = readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8')
let device, openedPosts, network, registration, serviceWorker, listeners, calls

function start({files, opened}) {
  const stores = {blog: new FakeCache(), 'blog-opened': new FakeCache()}
  for (const [key, body] of Object.entries(files)) stores.blog.files.set(origin + key, body)
  for (const path of opened) stores['blog-opened'].files.set(origin + path, '')
  device = stores.blog.files
  openedPosts = stores['blog-opened'].files
  network = new FakeNetwork()
  registration = new FakeRegistration()
  serviceWorker = {state: 'activated'}
  calls = []
  listeners = {}
  const scope = {
    BUILD: build,
    caches: {open: async name => stores[name]},
    fetch: network.fetch,
    location: new URL(origin),
    registration,
    serviceWorker,
    skipWaiting: async () => calls.push('skipWaiting'),
    clients: new FakeWorkers(calls),
    addEventListener: (type, listener) => (listeners[type] = listener)
  }
  new Function(...Object.keys(scope), source)(...Object.values(scope))
}

async function finish(work, step = 50) {
  let done = false
  const ended = () => (done = true)
  work.then(ended, ended)
  while (!done) {
    await new Promise(resolve => setImmediate(resolve))
    mock.timers.tick(step)
  }
  return work
}

async function ask(key, {mode, destination}, step) {
  let answer
  const waiting = []
  const request = {url: origin + key, method: 'GET', mode, destination}
  listeners.fetch({request, respondWith: response => (answer = response), waitUntil: work => waiting.push(work)})
  const response = await finish(answer, step)
  await finish(Promise.all(waiting))
  if (response.headers.get('From') === 'network') return 'network'
  return response.headers.get('Content-Type') === 'image/svg+xml' ? 'plate' : (await response.text()).replace(/ <img.*/, '')
}

const askPage = (path, step) => ask(path, {mode: 'navigate', destination: 'document'}, step)
const askImage = key => ask(key, {mode: 'no-cors', destination: 'image'})
const newCover = '/post/cover.webp?v=2'
const coverOf = {current: newCover, earlier: '/post/cover.webp?v=1', 'offline page': newCover}

async function send(type, data) {
  let work
  listeners[type]({data, waitUntil: started => (work = started)})
  await finish(work)
}

async function open(path) {
  await send('message', {opened: path}).catch(() => {})
  const downloads = network.downloads.map(({key}) => key)
  network.isUp = false
  const page = await askPage('/post/')
  const oldFiles = Object.keys(earlierFiles).filter(key => device.has(origin + key)).length
  return {downloads, page, image: await askImage(coverOf[page]), oldFiles}
}

const happen = {
  pageOnline: async () => ({shown: await askPage('/post/')}),
  pageOffline: async () => {
    network.isUp = false
    return {shown: await askPage('/post/')}
  },
  pageSilent: async () => {
    network.answersAfter = 10_000
    return {shown: await askPage('/post/')}
  },
  imageOnline: async () => ({shown: await askImage(newCover), stored: device.has(origin + newCover)}),
  imageOffline: async () => {
    network.isUp = false
    return {shown: await askImage(coverOf[await askPage('/post/')])}
  },
  opened: () => open('/post/'),
  openedImageFails: () => {
    network.fails = newCover
    return open('/post/')
  },
  openedPageFails: () => {
    network.fails = '/post/'
    return open('/post/')
  },
  openedSuperseded: () => {
    registration.waiting = {}
    return open('/post/')
  }
}

beforeEach(() => {
  mock.timers.reset()
  mock.timers.enable({apis: ['setTimeout', 'Date']})
})

for (const [state, cells] of Object.entries(table))
  for (const [event, {risk, outcome}] of Object.entries(cells))
    if (outcome)
      test(`${risk}: ${state}, ${event}`, async () => {
        start(states[state])
        assert.deepEqual(await happen[event](), outcome)
      })

for (const [answersAfter, shown] of [
  [2999, 'network'],
  [3001, 'current']
])
  test(`an old version stays: the network answers after ${answersAfter} ms`, async () => {
    start(states.whole)
    network.answersAfter = answersAfter
    assert.equal(await askPage('/post/', 1), shown)
  })

test('the proxy refuses a request: the device downloads one file at a time, 200 ms apart', async () => {
  start(states.nothing)
  await open('/post/')
  const starts = network.downloads.slice(0, 4).map(({at}) => at)
  for (const [index, at] of starts.slice(1).entries()) assert.ok(at - starts[index] >= 200, `${at - starts[index]} ms`)
})

for (const newer of ['installing', 'waiting', 'redundant'])
  test(`a half-stored deploy breaks a post: a worker that is no longer the newest deletes nothing, ${newer}`, async () => {
    start(states.earlier)
    if (newer === 'redundant') serviceWorker.state = 'redundant'
    else registration[newer] = {}
    assert.equal((await open('/post/')).oldFiles, 5)
  })

test('a post lacks its text without a network: the earlier text with only the cover from the list gives way to the new text', async () => {
  start(states.earlierText)
  device.set(`${origin}/post/cover.webp?v=1`, 'earlier')
  network.fails = newCover
  assert.equal((await open('/post/')).page, 'current')
})

test('a half-stored deploy breaks a post: the server answers 500 to a new image', async () => {
  start(states.earlier)
  network.breaksDown = newCover
  assert.deepEqual(await open('/post/'), {downloads: ['/other/', newCover], page: 'earlier', image: 'earlier', oldFiles: 5})
})

test('an old version stays: a page is stored past the cache of the browser', async () => {
  start(states.nothing)
  await open('/post/')
  assert.deepEqual(
    network.downloads.filter(({cache}) => cache === 'no-cache').map(({key}) => key),
    ['/post/', '/other/']
  )
})

test('an old version stays: the first visit stores the shell and the worker takes over at once', async () => {
  start({files: {}, opened: []})
  await send('install')
  await send('activate')
  assert.deepEqual(
    [...device.keys()].map(url => url.slice(origin.length)),
    Object.keys(shell)
  )
  assert.deepEqual(calls, ['skipWaiting', 'claim'])
})

test('the blog downloads what nobody asked for: only posts of this build count as opened', async () => {
  start(states.earlier)
  for (const path of ['/', '/unknown/', '/other/']) await send('message', {opened: path})
  assert.deepEqual(
    [...openedPosts.keys()].map(url => url.slice(origin.length)),
    ['/post/', '/other/']
  )
})

test('an old version stays: an image of another build and a failed answer are shown but not stored', async () => {
  start(states.nothing)
  network.breaksDown = newCover
  for (const key of ['/post/cover.webp?v=9', newCover]) {
    assert.equal(await askImage(key), 'network')
    assert.equal(device.has(origin + key), false)
  }
})

test('an old version stays: a network that fails after 10 s leaves the stored page on the screen', async () => {
  start(states.whole)
  network.fails = '/post/'
  network.answersAfter = 10_000
  assert.equal(await askPage('/post/'), 'current')
  await finish(new Promise(resolve => setTimeout(resolve, 10_000)))
})

test('a post lacks its styles without a network: a plate stands only for an image', async () => {
  start(states.nothing)
  network.isUp = false
  await assert.rejects(ask('/styles.css?v=9', {mode: 'no-cors', destination: 'style'}))
})

for (const [name, request] of Object.entries({
  'the audio': {url: `${origin}/audio/post.mp3`, method: 'GET', mode: 'no-cors'},
  'a form': {url: `${origin}/post/`, method: 'POST', mode: 'navigate'},
  'another site': {url: 'https://www.when.party/', method: 'GET', mode: 'navigate'}
}))
  test(`the worker gets in the way of the browser: ${name}`, () => {
    start(states.whole)
    listeners.fetch({request, respondWith: () => assert.fail('the worker answered')})
  })
