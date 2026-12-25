import type {Hold} from './hold.ts'
import type {Note} from './note.ts'
import type {Saving, SavingNews, SavingState} from './saving.ts'

const markup = `<button type="button" id="save">
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path class="save-down" d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
    <path class="save-tick" d="M6 9.7l4.2 4.4L18 5.6M5 20h14" />
    <rect class="save-stop" x="7" y="7" width="10" height="10" rx="2" />
  </svg>
</button>
<p id="save-news" class="visually-hidden" role="status"></p>`

const names: {readonly [S in SavingState]: string} = {empty: 'Сохранить', loading: 'Отменить сохранение', saved: 'Сохранено'}
const sentences: {readonly [N in SavingNews]: string} = {
  saves: 'Сказка сохраняется',
  saved: 'Сказка сохранена',
  cancelled: 'Сохранение отменено',
  removed: 'Сказка удалена с устройства',
  notWorked: 'Сохранить не получилось. Проверьте интернет и нажмите ещё раз.',
  noRoom: 'На устройстве не хватает места. Освободите его и нажмите ещё раз.'
}
const failures = new Set<SavingNews | undefined>(['notWorked', 'noRoom'])
const fullestRing = 99

const inMegabytes = (bytes: number): string => `${(bytes / 1_000_000).toFixed(1).replace('.', ',')}\u00a0МБ`

export class SaveButton {
  readonly #button: HTMLButtonElement
  readonly #news: HTMLElement
  readonly #note: Note
  readonly #hold: Pick<Hold, 'hold' | 'release'>
  #saving: Saving | undefined

  constructor(toggles: HTMLElement, note: Note, hold: Pick<Hold, 'hold' | 'release'>) {
    toggles.insertAdjacentHTML('afterbegin', markup)
    this.#button = toggles.querySelector('#save')!
    this.#news = toggles.querySelector('#save-news')!
    this.#note = note
    this.#hold = hold
    this.#button.addEventListener('click', () => this.#saving && void this.#press(this.#saving))
  }

  open(saving: Saving): void {
    this.#saving = saving
    saving.addEventListener('change', this.#follow)
    this.#show(saving)
    this.#say(failures.has(saving.news) ? saving.news : undefined)
  }

  shut(): void {
    const saving = this.#saving
    if (!saving) return
    saving.removeEventListener('change', this.#follow)
    saving.news = this.#saving = undefined
    this.#say(undefined)
    this.#note.shut()
  }

  readonly #follow = (): void => {
    this.#show(this.#saving!)
    this.#say(this.#saving!.news)
  }

  async #press(saving: Saving): Promise<void> {
    if (saving.state === 'empty') return saving.save()
    if (saving.state === 'loading') return saving.cancel()
    this.#hold.hold()
    const removes = await this.#note.asksToRemove(inMegabytes(saving.bytes))
    this.#hold.release()
    this.#button.focus()
    if (removes) await saving.remove()
  }

  #show({state, share}: Saving): void {
    this.#button.dataset.state = state
    this.#button.title = this.#button.ariaLabel = names[state]
    this.#button.style.setProperty('--done', String(Math.min(fullestRing, Math.floor(share * 100))))
  }

  #say(news: SavingNews | undefined): void {
    const sentence = news ? sentences[news] : ''
    this.#news.classList.toggle('visually-hidden', !failures.has(news))
    if (this.#news.textContent !== sentence) this.#news.textContent = sentence
  }
}
