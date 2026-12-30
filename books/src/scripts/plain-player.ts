import {phrase} from '../translations/phrase.ts'

const patienceMilliseconds = 3000

export class PlainPlayer {
  readonly #audio: HTMLAudioElement
  readonly #sentence: HTMLElement
  readonly #text: HTMLDetailsElement
  #checks = 0

  constructor(section: HTMLElement) {
    this.#audio = section.querySelector('audio')!
    this.#sentence = section.querySelector('[role=status]')!
    this.#text = section.querySelector('details')!
  }

  async check(): Promise<void> {
    const check = ++this.#checks
    const hasNetwork = await this.#reachesVoice()
    if (check !== this.#checks || (!hasNetwork && !this.#audio.paused)) return
    if (!hasNetwork && document.activeElement === this.#audio) this.#text.querySelector('summary')!.focus()
    if (!hasNetwork && !this.#audio.hidden) this.#text.open = true
    this.#audio.hidden = !hasNetwork
    this.#sentence.textContent = hasNetwork ? '' : phrase('noInternet')
  }

  async #reachesVoice(): Promise<boolean> {
    const question = {method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(patienceMilliseconds)} as const
    return fetch(this.#audio.src, question).then(
      () => true,
      () => false
    )
  }
}
