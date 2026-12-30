// Stryker disable all: it joins the page, the theatre and the browser in a build of Vite, where the browser tests check it
import {isApp, keepShelf, startAgainAsApp} from './app.ts'
import {isCalm} from './motion.ts'
import {offerOffline} from './offline-hint.ts'
import {PlainPlayer} from './plain-player.ts'
import {MovieGuide} from './movie/movie-guide.ts'
import {awaitFirstPicture} from './movie/first-picture.ts'
import {Screen} from './movie/screen.ts'
import {PageGuide} from './page-guide.ts'
import {type Guide, Player} from './player.ts'
import {Reading} from './reading.ts'
import {Hold} from './save/hold.ts'
import {type SnowSource, startSnow} from './snow.ts'
import type {Accordion, Theatre} from './theatre.ts'
import {muteRustle, wakeRustle} from './theatre/rustle.ts'
import type {Tale} from './theatre/tale.ts'
import {timeSentences} from './theatre/timeline.ts'
import {RecordedVoice} from './theatre/voice.ts'

type BookLink = HTMLAnchorElement
type Opened = {theatre: Theatre | Screen | Accordion; guide: () => Guide; snows: boolean}
type OpenedBook = Opened & {theatre: Theatre | Accordion}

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
const video = document.createElement('video')
video.playsInline = video.hidden = true
const movie = new RecordedVoice(video)
const closedMovie = document.getElementById('closed-movie')
const sound = {
  get silent(): boolean {
    return voice.silent
  },
  set silent(silent: boolean) {
    voice.silent = movie.silent = silent
    muteRustle(silent)
  }
}
const listen = document.querySelector<HTMLElement>('.listen')
const plainAudio = listen?.querySelector('audio')
const text = listen?.querySelector('details')
const plainPlayer = listen && isApp() ? new PlainPlayer(listen) : undefined
const player = new Player(() => reading.leave(), sound)

const isMovie = (book: BookLink): boolean => book.dataset.movie !== undefined
const isAccordion = (book: BookLink): boolean => book.dataset.accordion !== undefined
const fliesItself = (book: BookLink): boolean => !isMovie(book) && !isAccordion(book)
const isClosed = (book: BookLink): boolean => book.dataset.closed !== undefined
const recordingOf = (book: BookLink): RecordedVoice => (isMovie(book) && !isClosed(book) ? movie : voice)
const hold = new Hold(() => opened!.theatre.show)
const save = isApp() ? import('./save/save.ts').then(({startSaving}) => startSaving(books, hold, url => void voice.renew(url))) : undefined

let prepared: {book: BookLink; opened: Promise<OpenedBook>} | undefined
let opened: Opened | undefined
let waited = 0
let usesKeys = false

const showClosed = (book: BookLink): Screen => {
  closedMovie!.className = `cover-${book.dataset.tale}`
  return new Screen(closedMovie!, voice, Number(book.dataset.seconds), follow)
}

const showVideo = async (book: BookLink, press: AbortSignal): Promise<Screen> => {
  if (!video.isConnected) stage.append(video)
  await awaitFirstPicture(video, press)
  return new Screen(video, movie, Number(book.dataset.seconds), follow, second => (video.currentTime = second))
}

const buildMovie = async (book: BookLink, press: AbortSignal): Promise<Opened> => {
  const [tale, theatre] = await Promise.all([
    tales[`/andrew/${book.dataset.tale}/tale.json`]!(),
    isClosed(book) ? showClosed(book) : showVideo(book, press)
  ])
  return {theatre, guide: () => new MovieGuide(theatre, timeSentences(tale.pages, tale.voice)), snows: false}
}

const buildAccordion = async (book: BookLink): Promise<OpenedBook> => {
  const folder = `/andrew/${book.dataset.tale}`
  const [{Accordion}, tale] = await Promise.all([import('./theatre.ts'), tales[`${folder}/tale.json`]!()])
  const theatre = new Accordion(stage, voice, {tale, picturesUrl: packs[`${folder}/pictures.bin`]!}, follow)
  return {theatre, guide: () => new PageGuide(theatre), snows: false}
}

const buildBook = async (book: BookLink): Promise<OpenedBook> => {
  const folder = `/andrew/${book.dataset.tale}`
  const coverPictures = [...book.querySelectorAll<HTMLImageElement>('.art img')]
  const [{Theatre}, tale] = await Promise.all([
    import('./theatre.ts'),
    tales[`${folder}/tale.json`]!(),
    document.fonts.load('40px Alice', book.textContent),
    ...coverPictures.map(picture => picture.decode())
  ])
  const theatre = new Theatre(stage, voice, {tale, picturesUrl: packs[`${folder}/pictures.bin`]!, coverPictures}, follow)
  return {theatre, guide: () => new PageGuide(theatre), snows: true}
}

const prepare = (book: BookLink, press: AbortSignal): Promise<Opened> => {
  if (prepared?.book === book) return prepared.opened
  void prepared?.opened.then(
    ({theatre}) => theatre.dispose(),
    () => {}
  )
  prepared = undefined
  if (isMovie(book)) return buildMovie(book, press)
  const built = isAccordion(book) ? buildAccordion(book) : buildBook(book)
  prepared = {book, opened: built}
  built.catch(() => {
    if (prepared?.opened === built) prepared = undefined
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

const getReady = async (book: BookLink, press: AbortSignal): Promise<boolean> => {
  const pressedAt = performance.now()
  recordingOf(book).prepare(book.dataset.voice!)
  wakeRustle()
  book.classList.add('lit')
  const ready = await prepare(book, press).catch(() => undefined)
  if (!ready || press.aborted) return false
  opened = ready
  if (!fliesItself(book)) return true
  waited = (performance.now() - pressedAt) / 1000
  book.classList.replace('lit', 'flat')
  await new Promise(resolve => setTimeout(resolve, isCalm() ? 0 : flatteningMilliseconds))
  return true
}

const openBook = (book: BookLink): void => {
  plainAudio?.pause()
  document.title = `${book.dataset.title} · When Party books`
  const {theatre, guide} = opened!
  const {title, author, credits} = book.dataset
  player.raise(theatre, guide(), {title: title!, author: author!, credits: credits!, withText: isClosed(book)})
  if (!isMovie(book)) void save?.then(({open}) => open(book.dataset.tale!))
  setInert(true)
  void theatre.open(() => placeOnShelf(book), isCalm(), waited)
  requestAnimationFrame(() => {
    book.classList.toggle('gone', fliesItself(book))
    document.body.classList.toggle('away', theatre.show.state !== 'closing')
  })
}

const putBack = (book: BookLink): void => {
  voice.stop()
  movie.stop()
  book.classList.remove('gone', 'flat', 'lit')
}

const afterNextFrame = (act: () => void): void => void requestAnimationFrame(() => requestAnimationFrame(act))

const openText = (): void => {
  text!.open = true
  text!.querySelector('summary')!.focus()
  const showReason = (): void => listen!.querySelector(plainAudio!.hidden ? '#no-internet' : '.not-shown')?.scrollIntoView()
  void Promise.resolve(plainPlayer?.check()).then(() => afterNextFrame(showReason))
}

const showText = (book: BookLink): void => {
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
  enterInstead: book => history.replaceState(null, '', book.href),
  goBack: () => history.back(),
  reload: () => location.reload(),
  close: () => opened!.theatre.show.close(),
  getReady,
  open: openBook,
  putBack,
  showText,
  welcomeBack
})

const follow = (): void => {
  hold.follow()
  player.refresh()
  const {state, paused} = opened!.theatre.show
  document.documentElement.classList.toggle('paused', paused)
  if (state === 'closing') {
    document.body.classList.remove('away')
    void save?.then(({shut}) => shut())
  }
  if (state === 'shut') reading.shut()
}

const snowSource = (): SnowSource => {
  const {state, paused} = opened?.theatre.show ?? {state: 'shut'}
  if (state === 'shut') return 'book'
  if (state === 'ended' || !opened!.snows) return 'none'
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
