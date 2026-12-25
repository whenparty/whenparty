// Stryker disable all: it joins the events of the browser to the store, where the browser tests check it
import type {Tales} from '../kept-tales.ts'
import {OfflineStore} from './offline-store.ts'
import {SavedTales} from './saved-tales.ts'

declare const registration: ServiceWorkerRegistration
declare const clients: {claim(): Promise<void>}
declare const offlinePackUrl: string
declare const filesOfTales: Tales

type WorkerEvent = Event & {waitUntil(work: Promise<void>): void}
type FetchEvent = Event & {readonly request: Request; respondWith(response: Promise<Response>): void}

const store = new OfflineStore(caches, offlinePackUrl, new SavedTales(caches, filesOfTales))

addEventListener('install', event => (event as WorkerEvent).waitUntil(store.fill()))
addEventListener('activate', event => (event as WorkerEvent).waitUntil(store.takeOver(registration).then(() => clients.claim())))
addEventListener('fetch', event => {
  const {request} = event as FetchEvent
  const answer = store.answer(request)
  if (answer) (event as FetchEvent).respondWith(answer)
})
