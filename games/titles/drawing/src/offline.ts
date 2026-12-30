// Stryker disable all: the worker of a built page runs only in a browser, where the browser tests check it
export const keepOffline = (window: Window): void => {
  if (!import.meta.env?.PROD) return
  const register = (): void =>
    void window.navigator.serviceWorker?.register(`${import.meta.env.BASE_URL}worker.js`).catch(error => console.warn(error))
  window.addEventListener('load', register)
}
