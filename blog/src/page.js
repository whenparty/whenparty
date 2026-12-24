function storeForOffline(workers) {
  const reportOpened = async () => (await workers.ready).active.postMessage({opened: location.pathname})
  workers.addEventListener('controllerchange', reportOpened)
  addEventListener('load', () => {
    reportOpened()
    workers.register('/sw.js').catch(() => {})
  })
}

function explainSilence(audio, problem, reached = 0) {
  audio.addEventListener('error', () => {
    const waitsForPress = audio.cloneNode()
    const hadFocus = document.activeElement === audio
    explainSilence(waitsForPress, problem, audio.currentTime || reached)
    audio.replaceWith(waitsForPress)
    if (hadFocus) waitsForPress.focus()
    problem.textContent = 'The audio needs an internet connection.'
  })
  audio.addEventListener('loadedmetadata', () => (audio.currentTime = reached))
  audio.addEventListener('playing', () => (problem.textContent = ''))
}

if (navigator.serviceWorker) storeForOffline(navigator.serviceWorker)
for (const audio of document.querySelectorAll('audio')) explainSilence(audio, audio.parentElement.querySelector('.listen-problem'))
