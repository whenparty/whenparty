export const stopBrowserGestures = (page: Document, sheet: HTMLElement, scrolls: HTMLElement): void => {
  const stop = (event: Event): void => event.preventDefault()
  const stopUnlessScrolling = (event: TouchEvent): void => {
    if (event.touches.length > 1 || !scrolls.contains(event.target as Node)) {
      event.preventDefault()
    }
  }
  page.addEventListener('touchmove', stopUnlessScrolling, {passive: false})
  sheet.addEventListener('touchstart', stop, {passive: false})
  for (const name of ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu', 'dblclick', 'selectstart']) {
    page.addEventListener(name, stop, {passive: false})
  }
}
