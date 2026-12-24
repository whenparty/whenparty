const requestsAtOnce = 31
const millisecondsForOneMore = 100

const standalone = matchMedia('(display-mode: standalone)')

export const isApp = (): boolean => standalone.matches

export const keepShelf = (): void => {
  if (!isApp()) return
  const register = (): void => void navigator.serviceWorker.register('/worker.js').catch(console.warn)
  addEventListener('load', () => setTimeout(register, requestsAtOnce * millisecondsForOneMore))
}
