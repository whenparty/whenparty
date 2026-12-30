import {phrase} from '../../translations/phrase.ts'

const markup = `<dialog class="save-note" lang="ru" aria-labelledby="save-note-title">
  <h2 id="save-note-title">${phrase('taleOnDevice')}</h2>
  <p></p>
  <div><button type="button" autofocus>${phrase('close')}</button><button type="button" value="remove">${phrase('remove')}</button></div>
</dialog>`

export class Note {
  readonly #dialog: HTMLDialogElement
  readonly #room: HTMLElement
  #closed: Promise<void> = Promise.resolve()

  constructor(page: HTMLElement) {
    page.insertAdjacentHTML('beforeend', markup)
    this.#dialog = page.querySelector('.save-note')!
    this.#room = this.#dialog.querySelector('p')!
    for (const button of this.#dialog.querySelectorAll('button')) button.addEventListener('click', () => this.#dialog.close(button.value))
  }

  async asksToRemove(megabytes: string): Promise<boolean> {
    await this.#closed
    this.#room.textContent = phrase('roomForTale', {megabytes})
    this.#dialog.returnValue = ''
    this.#dialog.showModal()
    this.#closed = new Promise(resolve => this.#dialog.addEventListener('close', () => resolve(), {once: true}))
    await this.#closed
    return this.#dialog.returnValue === 'remove'
  }

  shut(): void {
    this.#dialog.close()
  }
}
