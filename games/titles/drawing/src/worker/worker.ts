// Stryker disable all: it joins the events of the browser to the store, where the browser tests check it
import {type Build, OfflineStore} from './offline-store.ts'

declare const registration: ServiceWorkerRegistration
declare const clients: {claim(): Promise<void>}
declare const skipWaiting: () => Promise<void>
declare const buildOfThisWorker: Build

type WorkerEvent = Event & {waitUntil(work: Promise<void>): void}
type FetchEvent = Event & {readonly request: Request; respondWith(response: Promise<Response>): void}

const store = new OfflineStore(caches, buildOfThisWorker)

addEventListener('install', event => (event as WorkerEvent).waitUntil(store.fill().then(() => skipWaiting())))
addEventListener('activate', event => (event as WorkerEvent).waitUntil(store.takeOver(registration).then(() => clients.claim())))
addEventListener('fetch', event => {
  const {request} = event as FetchEvent
  const answer = store.answer(request)
  if (answer) (event as FetchEvent).respondWith(answer)
})
