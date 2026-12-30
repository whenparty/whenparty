let line: HTMLElement | undefined

export const setHint = (element: HTMLElement): void => {
  line = element
}

export const showHint = (text: string, colour?: string): void => {
  if (line) {
    line.textContent = text
    line.hidden = false
    line.style.color = colour ?? line.style.color
  }
}

export const hideHint = (): void => {
  if (line) {
    line.hidden = true
  }
}
