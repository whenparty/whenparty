const markup = `<dialog class="save-note" lang="ru" aria-labelledby="save-note-title">
  <h2 id="save-note-title">Сказка на этом устройстве</h2>
  <p>Она занимает <span class="save-note-size"></span> и откроется без интернета.</p>
  <div><button type="button" autofocus>Закрыть</button><button type="button" value="remove">Удалить</button></div>
</dialog>`

export class Note {
  readonly #dialog: HTMLDialogElement
  readonly #size: HTMLElement
  #closed: Promise<void> = Promise.resolve()

  constructor(page: HTMLElement) {
    page.insertAdjacentHTML('beforeend', markup)
    this.#dialog = page.querySelector('.save-note')!
    this.#size = this.#dialog.querySelector('.save-note-size')!
    for (const button of this.#dialog.querySelectorAll('button')) button.addEventListener('click', () => this.#dialog.close(button.value))
  }

  async asksToRemove(size: string): Promise<boolean> {
    await this.#closed
    this.#size.textContent = size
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
