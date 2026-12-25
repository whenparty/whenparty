// Stryker disable all: it joins the page, the theatre and the browser in a build of Vite, where the browser tests check it
import {isApp, keepShelf, startAgainAsApp} from './app.ts'
import {isCalm} from './motion.ts'
import {offerOffline} from './offline-hint.ts'
import {PlainPlayer} from './plain-player.ts'
import {Player} from './player.ts'
import {Reading} from './reading.ts'
import {Hold} from './save/hold.ts'
import {type SnowSource, startSnow} from './snow.ts'
import {wakeRustle} from './theatre/rustle.ts'
import type {Tale} from './theatre/tale.ts'
import type {Theatre} from './theatre/theatre.ts'
import {RecordedVoice} from './theatre/voice.ts'

type BookLink = HTMLAnchorElement

const tales = import.meta.glob<Tale>('/andrew/*/tale.json', {import: 'default'})
const packs = import.meta.glob<string>('/andrew/*/pictures.bin', {import: 'default', query: '?url', eager: true})
const flatteningMilliseconds = 170

const page = document.getElementById('page')!
const header = document.querySelector<HTMLElement>('.site-header')!
const stage = document.getElementById('stage')!
const books = [...document.querySelectorAll<BookLink>('.book')]
const isBookPage = document.documentElement.classList.contains('single')
const pageTitle = document.title
const audio = new Audio()
const voice = new RecordedVoice(audio)
const listen = document.querySelector<HTMLElement>('.listen')
const plainAudio = listen?.querySelector('audio')
const text = listen?.querySelector('details')
const plainPlayer = listen && isApp() ? new PlainPlayer(listen) : undefined
const player = new Player(() => reading.leave(), voice)

const hold = new Hold(() => theatre!.show)
const save = isApp() ? import('./save/save.ts').then(({startSaving}) => startSaving(books, hold, url => void voice.renew(url))) : undefined

let prepared: {book: BookLink; theatre: Promise<Theatre>} | undefined
let theatre: Theatre | undefined
let waited = 0
let usesKeys = false

const build = async (book: BookLink): Promise<Theatre> => {
  const folder = `/andrew/${book.dataset.tale}`
  const coverPictures = [...book.querySelectorAll<HTMLImageElement>('.art img')]
  const [{Theatre}, tale] = await Promise.all([
    import('./theatre/theatre.ts'),
    tales[`${folder}/tale.json`]!(),
    document.fonts.load('40px Alice', book.textContent),
    ...coverPictures.map(picture => picture.decode())
  ])
  return new Theatre(stage, voice, {tale, picturesUrl: packs[`${folder}/pictures.bin`]!, coverPictures}, follow)
}

const prepare = (book: BookLink): Promise<Theatre> => {
  if (prepared?.book === book) return prepared.theatre
  void prepared?.theatre.then(
    theatre => theatre.dispose(),
    () => {}
  )
  const built = build(book)
  prepared = {book, theatre: built}
  built.catch(() => {
    if (prepared?.theatre === built) prepared = undefined
  })
  return built
}

const placeOnShelf = (book: BookLink): DOMRect => {
  const cover = book.getBoundingClientRect()
  const around = page.getBoundingClientRect()
  const left = cover.left - around.left + page.offsetLeft - scrollX
  const top = cover.top - around.top + page.offsetTop - scrollY
  return new DOMRect(left, top, cover.width, cover.height)
}

const setInert = (inert: boolean): void => {
  page.inert = header.inert = inert
  document.documentElement.classList.toggle('reading', inert)
}

const getReady = async (book: BookLink): Promise<boolean> => {
  const pressedAt = performance.now()
  voice.prepare(book.dataset.voice!)
  wakeRustle()
  book.classList.add('lit')
  theatre = await prepare(book).catch(() => undefined)
  const wanted = book.classList.contains('lit')
  book.classList.remove('lit')
  if (!theatre) return false
  if (!wanted) return true
  waited = (performance.now() - pressedAt) / 1000
  book.classList.add('flat')
  await new Promise(resolve => setTimeout(resolve, isCalm() ? 0 : flatteningMilliseconds))
  return true
}

const openBook = (book: BookLink): void => {
  plainAudio?.pause()
  document.title = `${book.dataset.title} · When Party books`
  player.raise(theatre!, {title: book.dataset.title!, author: book.dataset.author!, credits: book.dataset.credits!})
  void save?.then(({open}) => open(book.dataset.tale!))
  setInert(true)
  void theatre!.open(() => placeOnShelf(book), isCalm(), waited)
  requestAnimationFrame(() => {
    book.classList.add('gone')
    document.body.classList.toggle('away', theatre!.show.state !== 'closing')
  })
}

const putBack = (book: BookLink): void => {
  voice.stop()
  book.classList.remove('gone', 'flat', 'lit')
}

const afterNextFrame = (act: () => void): void => void requestAnimationFrame(() => requestAnimationFrame(act))

const openText = (): void => {
  text!.open = true
  text!.querySelector('summary')!.focus()
  const showWhyNoVoice = (): void => {
    if (plainAudio!.hidden) document.getElementById('no-internet')!.scrollIntoView()
  }
  void plainPlayer?.check().then(() => afterNextFrame(showWhyNoVoice))
}

const showText = (book: BookLink): void => {
  putBack(book)
  if (isBookPage) return openText()
  history.replaceState(null, '', `${book.href}#text`)
  history.scrollRestoration = 'manual'
  location.reload()
}

const welcomeBack = (book: BookLink): void => {
  player.lower()
  setInert(false)
  putBack(book)
  document.title = pageTitle
  if (isBookPage) {
    void save?.then(({goOnAtShelf}) => goOnAtShelf())
    location.assign(`/andrew/#${book.id}`)
  } else book.focus({focusVisible: usesKeys})
}

const reading = new Reading(books, !isBookPage, {
  get pathname() {
    return location.pathname
  },
  enter: book => history.pushState(null, '', book.href),
  goBack: () => history.back(),
  reload: () => location.reload(),
  close: () => theatre!.show.close(),
  getReady,
  setLit: (book, lit) => void book.classList.toggle('lit', lit && !book.classList.contains('flat')),
  open: openBook,
  putBack,
  showText,
  welcomeBack
})

const follow = (): void => {
  hold.follow()
  player.refresh()
  const {state, paused} = theatre!.show
  document.documentElement.classList.toggle('paused', paused)
  if (state === 'closing') {
    document.body.classList.remove('away')
    void save?.then(({shut}) => shut())
  }
  if (state === 'shut') reading.shut()
}

const snowSource = (): SnowSource => {
  const {state, paused} = theatre?.show ?? {state: 'shut'}
  if (state === 'shut') return 'book'
  if (state === 'ended') return 'none'
  return paused ? 'frozen' : 'sky'
}

for (const book of books)
  book.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    void reading.press(book)
  })
addEventListener('keydown', ({key}) => key === 'Escape' && stage.hidden && reading.leave())
addEventListener('popstate', () => reading.followAddress())
addEventListener('keydown', () => (usesKeys = true), true)
addEventListener('pointerdown', () => (usesKeys = false), true)
startSnow(document.querySelector<HTMLCanvasElement>('#snow')!, snowSource)
books.find(book => `#${book.id}` === location.hash)?.focus()
if (isBookPage && location.hash === '#text') {
  text!.open = true
  document.addEventListener('DOMContentLoaded', () => afterNextFrame(openText))
} else void plainPlayer?.check()
for (const change of ['online', 'offline']) addEventListener(change, () => plainPlayer?.check())
offerOffline(() => reading.leave())
keepShelf()
startAgainAsApp()
