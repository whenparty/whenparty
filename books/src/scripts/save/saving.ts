import type {TaleSaver} from './tale-saver.ts'

export type SavingState = 'empty' | 'loading' | 'saved'
export type SavingNews = 'saves' | 'saved' | 'cancelled' | 'removed' | 'notWorked' | 'noRoom'

export class Saving extends EventTarget {
  readonly bytes: number
  news: SavingNews | undefined
  readonly #saver: TaleSaver
  #state: SavingState
  #share = 0
  #run: AbortController | undefined

  constructor(saver: TaleSaver, isSaved: boolean) {
    super()
    this.bytes = saver.bytes
    this.#saver = saver
    this.#state = isSaved ? 'saved' : 'empty'
  }

  get state(): SavingState {
    return this.#state
  }

  get share(): number {
    return this.#share
  }

  async save(): Promise<void> {
    const run = new AbortController()
    this.#run = run
    this.#share = 0
    this.#become('loading', 'saves')
    try {
      await this.#saver.save(share => this.#fill(share), run.signal)
      this.#become('saved', 'saved')
    } catch (error) {
      if (this.#run === run) this.#become('empty', (error as Error).name === 'QuotaExceededError' ? 'noRoom' : 'notWorked')
    }
  }

  cancel(): void {
    const run = this.#run
    this.#run = undefined
    this.#become('empty', 'cancelled')
    run?.abort()
  }

  async remove(): Promise<void> {
    await this.#saver.remove()
    this.#become('empty', 'removed')
  }

  #fill(share: number): void {
    this.#share = share
    this.dispatchEvent(new Event('change'))
  }

  #become(state: SavingState, news: SavingNews): void {
    this.#state = state
    this.news = news
    this.dispatchEvent(new Event('change'))
  }
}
