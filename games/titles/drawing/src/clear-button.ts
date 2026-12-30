const holdMilliseconds = 720

export const clearByHolding = (button: HTMLButtonElement, clear: () => void): {readonly letGo: () => void} => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const letGo = (): void => {
    clearTimeout(timer)
    button.classList.remove('held')
  }
  button.addEventListener('pointerdown', () => {
    letGo()
    button.classList.add('held')
    timer = setTimeout(() => {
      letGo()
      clear()
    }, holdMilliseconds)
  })
  for (const name of ['pointerup', 'pointerleave', 'pointercancel'] as const) {
    button.addEventListener(name, letGo)
  }
  button.addEventListener('click', ({detail}) => {
    if (!detail) {
      clear()
    }
  })
  return {letGo}
}
