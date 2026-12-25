import {registerWorker} from '../app.ts'
import {patiently} from '../patience.ts'

export const workerAnswers = async (): Promise<void> => {
  const {serviceWorker} = navigator
  if (serviceWorker.controller) return
  await patiently(new Promise(resolve => serviceWorker.addEventListener('controllerchange', resolve, {once: true})))
}

export const storeShelf = async (): Promise<boolean> => {
  const registration = await patiently(registerWorker())
  if (!registration.installing) await patiently(registration.update())
  const worker = registration.installing
  if (!worker) return false
  return new Promise(resolve => worker.addEventListener('statechange', () => resolve(worker.state !== 'redundant'), {once: true}))
}
