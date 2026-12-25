import {download} from '../download.ts'
import type {KeptTales, TaleFiles} from '../kept-tales.ts'

type Worker = {readonly storeShelf: () => Promise<boolean>; readonly workerAnswers: () => Promise<void>}

const sizeOf = (files: TaleFiles): number => files.reduce((total, {bytes}) => total + bytes, 0)

const unlessCancelled = <Result>(work: Promise<Result>, signal: AbortSignal): Promise<Result> =>
  new Promise((resolve, reject) => {
    work.then(resolve, reject)
    if (signal.aborted) reject(signal.reason as Error)
    signal.addEventListener('abort', () => reject(signal.reason as Error), {once: true})
  })

export class TaleSaver {
  readonly bytes: number
  readonly #kept: KeptTales
  readonly #slug: string
  readonly #files: TaleFiles
  readonly #worker: Worker
  #earlier: Promise<void> = Promise.resolve()

  constructor(kept: KeptTales, slug: string, files: TaleFiles, worker: Worker) {
    this.bytes = sizeOf(files)
    this.#kept = kept
    this.#slug = slug
    this.#files = files
    this.#worker = worker
  }

  async isSaved(): Promise<boolean> {
    const isWhole = await this.#kept.isWhole(this.#slug)
    if (!isWhole) await this.remove()
    return isWhole
  }

  save(onShare: (share: number) => void, signal: AbortSignal): Promise<void> {
    navigator.storage.persist().catch(() => {})
    const saving = this.#earlier.then(() => this.#saveOrRemove(onShare, signal))
    this.#earlier = saving.catch(() => {})
    return saving
  }

  remove(): Promise<void> {
    return this.#kept.remove(this.#slug)
  }

  async #saveOrRemove(onShare: (share: number) => void, signal: AbortSignal): Promise<void> {
    try {
      for (let shelfCame = true; !(await this.#kept.isWhole(this.#slug));) {
        if (!shelfCame) throw new Error('No worker stores the shelf')
        await this.#download(onShare, signal)
        if (!(await this.#kept.isWhole(this.#slug))) shelfCame = await unlessCancelled(this.#worker.storeShelf(), signal)
      }
      await unlessCancelled(this.#worker.workerAnswers(), signal)
    } catch (error) {
      await this.remove()
      throw error
    }
  }

  async #download(onShare: (share: number) => void, signal: AbortSignal): Promise<void> {
    const missing = await this.#kept.missing(this.#slug, this.#files)
    const total = sizeOf(missing)
    const responses = new Map<string, Response>()
    let loaded = 0
    const onBytes = (bytes: number): void => {
      loaded += bytes
      onShare(loaded / total)
    }
    for (const {url} of missing) responses.set(url, await download(url, {signal, onBytes}))
    await this.#kept.add(this.#slug, responses)
  }
}
