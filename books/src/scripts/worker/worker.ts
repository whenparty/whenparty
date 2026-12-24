// Stryker disable all: it joins the events of the browser to the store, where the browser tests check it
import {OfflineStore} from './offline-store.ts'

declare const offlinePackUrl: string

type WorkerEvent = Event & {waitUntil(work: Promise<void>): void}
type FetchEvent = Event & {readonly request: Request; respondWith(response: Promise<Response>): void}

const store = new OfflineStore(caches, offlinePackUrl)

addEventListener('install', event => (event as WorkerEvent).waitUntil(store.fill()))
addEventListener('activate', event => (event as WorkerEvent).waitUntil(store.dropEarlier()))
addEventListener('fetch', event => {
  const {request} = event as FetchEvent
  const answer = store.answer(request)
  if (answer) (event as FetchEvent).respondWith(answer)
})
