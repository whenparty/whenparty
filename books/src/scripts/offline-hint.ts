import {isInTab} from './app.ts'

type Device = 'iphone' | 'ipad' | 'android' | 'computer'

const deviceOf = ({userAgent, maxTouchPoints}: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): Device => {
  const saysOrHides = (name: string, disguise: string): boolean =>
    userAgent.includes(name) || (maxTouchPoints > 0 && userAgent.includes(disguise))
  if (userAgent.includes('iPhone')) return 'iphone'
  if (saysOrHides('iPad', 'Macintosh')) return 'ipad'
  if (saysOrHides('Android', 'X11; Linux')) return 'android'
  return 'computer'
}

export const offerOffline = (beforeOpening: () => void): void => {
  const line = document.getElementById('offline-line')
  if (!line || !isInTab()) return
  const button = line.querySelector('button')!
  const hint = document.querySelector<HTMLDialogElement>('#offline-hint')!
  const device = deviceOf(navigator)
  for (const step of hint.querySelectorAll<HTMLElement>('[data-devices]')) step.hidden = !step.dataset.devices!.split(' ').includes(device)
  button.addEventListener('click', () => {
    beforeOpening()
    button.focus()
    hint.showModal()
  })
  line.hidden = false
}
