const longestWait = 8000
const hasPicture = 2

export const awaitFirstPicture = (video: HTMLVideoElement, press: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (video.readyState >= hasPicture) return resolve()
    const wait = new AbortController()
    const {signal} = wait
    const end = (): void => {
      clearTimeout(timer)
      wait.abort()
    }
    const show = (): void => {
      end()
      resolve()
    }
    const giveUp = (): void => {
      end()
      video.removeAttribute('src')
      video.load()
      reject(new Error('The movie did not show its first picture'))
    }
    const timer = setTimeout(giveUp, longestWait)
    for (const event of ['loadeddata', 'canplay']) video.addEventListener(event, show, {signal})
    video.addEventListener('error', giveUp, {signal})
    press.addEventListener('abort', giveUp, {signal})
  })
