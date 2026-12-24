const storeName = 'blog'
const openedName = 'blog-opened'
const offlinePage = '/offline.html'
const networkPatience = 3000
const pauseBetweenFiles = 200
const plate =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="10"><rect width="16" height="10" fill="#a0b78f" fill-opacity="0.3"/></svg>'

const pageKey = path => `${path}?build=${BUILD.pages[path].hash}`
const pageKeys = Object.keys(BUILD.pages).map(pageKey)
const currentFiles = new Set([...BUILD.files, ...pageKeys, ...Object.values(BUILD.pages).flatMap(({images = []}) => images)])

const keyOf = ({url}) => url.slice(location.origin.length)
const after = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const superseded = () => registration.installing || registration.waiting || serviceWorker.state === 'redundant'

async function store(cache, key) {
  if (await cache.match(key)) return false
  const isPage = pageKeys.includes(key)
  const response = await (isPage ? fetch(key.split('?')[0], {cache: 'no-cache'}) : fetch(key))
  if (!response.ok) throw new Error(`${key} answered ${response.status}`)
  await cache.put(key, response)
  return true
}

async function storeShell() {
  const cache = await caches.open(storeName)
  for (const key of [...BUILD.files, pageKey('/'), pageKey(offlinePage)]) await store(cache, key)
}

async function isWhole(cache, path) {
  const page = await cache.match(path, {ignoreSearch: true})
  if (!page) return false
  const images = [...(await page.text()).matchAll(/<img src="([^"]+)"/g)].map(([, src]) => new URL(src, location.origin + path))
  return (await Promise.all(images.map(({href}) => cache.match(href)))).every(Boolean)
}

async function storingOrder(cache, openedPosts) {
  const wholePages = []
  for (const path of openedPosts) if (await isWhole(cache, path)) wholePages.push(pageKey(path))
  const texts = [...openedPosts.map(pageKey), ...pageKeys].filter(key => !wholePages.includes(key))
  return [...BUILD.files, ...texts, ...openedPosts.flatMap(path => [...BUILD.pages[path].images, pageKey(path)])]
}

async function bringUpToDate() {
  const cache = await caches.open(storeName)
  const opened = await caches.open(openedName)
  const openedPosts = (await opened.keys()).map(keyOf).filter(path => BUILD.pages[path])
  for (const key of await storingOrder(cache, openedPosts)) if (await store(cache, key)) await after(pauseBetweenFiles)
  if (superseded()) return
  for (const request of await cache.keys()) if (!currentFiles.has(keyOf(request))) await cache.delete(request)
  for (const request of await opened.keys()) if (!BUILD.pages[keyOf(request)]) await opened.delete(request)
}

let work = Promise.resolve()

async function remember(path) {
  if (BUILD.pages[path]?.images) await (await caches.open(openedName)).put(path, new Response())
  work = work.catch(() => {}).then(bringUpToDate)
  await work
}

async function storedPage(path) {
  if (BUILD.pages[`${path}/`]) return Response.redirect(`${path}/`)
  const cache = await caches.open(storeName)
  return (BUILD.pages[path] && (await cache.match(pageKey(path)))) ?? cache.match(path, {ignoreSearch: true})
}

async function answerPage(request, path) {
  const network = fetch(request)
  network.catch(() => {})
  const stored = await storedPage(path)
  if (!stored) return network.catch(async () => (await storedPage(offlinePage)) ?? Response.error())
  return Promise.race([network, after(networkPatience).then(() => stored)]).catch(() => stored)
}

async function answerFile(event, key) {
  const cache = await caches.open(storeName)
  const stored = await cache.match(key)
  if (stored) return stored
  try {
    const response = await fetch(event.request)
    if (response.ok && currentFiles.has(key)) event.waitUntil(cache.put(key, response.clone()))
    return response
  } catch (error) {
    if (event.request.destination !== 'image') throw error
    return new Response(plate, {headers: {'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store'}})
  }
}

addEventListener('install', event => event.waitUntil(storeShell().then(() => skipWaiting())))
addEventListener('activate', event => event.waitUntil(clients.claim()))
addEventListener('message', event => event.waitUntil(remember(event.data.opened)))
addEventListener('fetch', event => {
  const {request} = event
  const {origin, pathname, search, searchParams} = new URL(request.url)
  if (request.method !== 'GET' || origin !== location.origin) return
  if (request.mode === 'navigate') event.respondWith(answerPage(request, pathname))
  else if (searchParams.has('v')) event.respondWith(answerFile(event, pathname + search))
})
