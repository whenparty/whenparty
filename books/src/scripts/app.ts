const requestsAtOnce = 31
const millisecondsForOneMore = 100

const standalone = matchMedia('(display-mode: standalone)')
const inTab = matchMedia('(display-mode: browser)')

export const isApp = (): boolean => standalone.matches

export const isInTab = (): boolean => inTab.matches

export const startAgainAsApp = (): void => {
  if (isInTab()) standalone.addEventListener('change', () => location.reload())
}

export const registerWorker = (): Promise<ServiceWorkerRegistration> => navigator.serviceWorker.register('/worker.js')

export const keepShelf = (): void => {
  if (!isApp()) return
  const register = (): void => void registerWorker().catch(console.warn)
  addEventListener('load', () => setTimeout(register, requestsAtOnce * millisecondsForOneMore))
}
