// Stryker disable all: it joins the open book to the store of the browser, where the browser tests check it
import '../../styles/save.css'
import {KeptTales, type Tales} from '../kept-tales.ts'
import type {Hold} from './hold.ts'
import {Note} from './note.ts'
import {SaveButton} from './save-button.ts'
import {Saving} from './saving.ts'
import {storeShelf, workerAnswers} from './store-shelf.ts'
import {TaleSaver} from './tale-saver.ts'

type OpenBook = {readonly open: (slug: string) => void; readonly shut: () => void; readonly goOnAtShelf: () => void}

const unfinished = 'unfinished tale '

export const startSaving = async (books: Iterable<HTMLElement>, hold: Hold, onFilesChange: (voice: string) => void): Promise<OpenBook> => {
  const files = JSON.parse(document.getElementById('files-of-tales')!.textContent) as Tales
  const kept = new KeptTales(caches)
  const savings = new Map<string, Saving>()
  for (const {dataset} of books) {
    const slug = dataset.tale!
    const filesOfTale = files[slug]
    if (!filesOfTale) continue
    const saver = new TaleSaver(kept, slug, filesOfTale, {storeShelf, workerAnswers})
    const saving = new Saving(saver, await saver.isSaved())
    saving.addEventListener('change', () => (saving.news === 'saved' || saving.news === 'removed') && onFilesChange(dataset.voice!))
    savings.set(slug, saving)
    if (sessionStorage.getItem(unfinished + slug)) void saving.save()
    sessionStorage.removeItem(unfinished + slug)
  }
  const button = new SaveButton(document.getElementById('toggles')!, new Note(document.body), hold)
  return {
    open: slug => button.open(savings.get(slug)!),
    shut: () => button.shut(),
    goOnAtShelf: () => {
      for (const [slug, {state}] of savings) if (state === 'loading') sessionStorage.setItem(unfinished + slug, state)
    }
  }
}
