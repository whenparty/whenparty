import type {Activity, Shell} from './activity.ts'
import {clearByHolding} from './clear-button.ts'
import {followFingers} from './fingers.ts'
import {stopBrowserGestures} from './gestures.ts'
import {hideHint, setHint} from './hint.ts'
import {chooseLanguage, language, nameOfLanguage, setLanguage, translate, type Language, type Phrase} from './language.ts'
import {recall, remember, setMemory} from './memory.ts'
import {menuBackground, newMenu} from './menu.ts'
import {newPaint} from './paint/activity.ts'
import {drawPuffs, puffs} from './pen.ts'
import {newRoads} from './road/activity.ts'
import {newScribble} from './scribble/activity.ts'
import {blop, isSoundOn, setSound, switchSound, tone, wakeSound} from './sound.ts'
import {context, density, goBy, height, lookAt, newClock, passTime, resizeStage, setStage, width} from './stage.ts'
import {allowSpeech, findVoice, setVoice, stopSpeaking} from './voice.ts'

const longestStep = 0.05

export const openPage = (window: Window & typeof globalThis): void => {
  const page = window.document
  const element: Shell['element'] = <Kind extends HTMLElement>(id: string) => page.getElementById(id) as Kind
  const sheet = element<HTMLCanvasElement>('sheet')
  const home = element('home')
  const languageButton = element('language')
  const soundButton = element('sound')
  const clearButton = element('clear')
  let shown: Activity | null = null
  let lastFrameAt = 0

  setStage(sheet.getContext('2d')!, window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  setMemory(window)
  setSound(window)
  setHint(element<HTMLElement>('hint'))
  puffs.length = 0

  const fingers = followFingers(sheet, finger => shown?.press(finger) ?? null)
  const clearing = clearByHolding(clearButton, () => {
    endLines()
    shown?.clear()
    tone(700, 0.3, 0.06, 'sine', 240)
  })
  const endLines = (): void => {
    fingers.endLines()
    clearing.letGo()
  }
  const shell: Shell = {page, element, endLines}
  const activities = [newRoads(shell), newScribble(), newPaint(shell)]
  const clocks = new Map(activities.map(activity => [activity, newClock()]))
  const menuClock = newClock()
  const goByShown = (): void => goBy((shown && clocks.get(shown)) ?? menuClock)

  const speak = (chosen: Language): void => {
    setLanguage(chosen)
    findVoice()
    page.documentElement.lang = chosen
    page.title = translate('title')
    for (const named of page.querySelectorAll<HTMLElement>('[data-name]')) {
      named.setAttribute('aria-label', translate(named.dataset.name as Phrase))
    }
    const other = chosen === 'ru' ? 'en' : 'ru'
    languageButton.setAttribute('aria-label', nameOfLanguage(other))
    languageButton.lang = other
    for (const option of languageButton.querySelectorAll('span')) {
      option.classList.toggle('current', option.lang === chosen)
    }
  }

  const showMenu = (): void => {
    endLines()
    shown?.close()
    shown = null
    goByShown()
    page.body.style.background = menuBackground
    home.hidden = clearButton.hidden = true
    languageButton.hidden = false
    hideHint()
    menu.show()
  }

  const showActivity = (activity: Activity): void => {
    wakeSound()
    allowSpeech()
    blop()
    menu.hide()
    languageButton.hidden = true
    home.hidden = clearButton.hidden = false
    page.body.style.background = activity.background
    shown = activity
    goByShown()
    activity.open()
  }

  const menu = newMenu(element<HTMLElement>('menu'), activities, showActivity)

  const resize = (): void => {
    const {clientHeight, clientWidth} = sheet
    if (!clientWidth || !clientHeight || (clientWidth === width && clientHeight === height)) {
      return
    }
    endLines()
    resizeStage(clientWidth, clientHeight, window.devicePixelRatio)
    sheet.width = width * density
    sheet.height = height * density
    for (const [activity, clock] of clocks) {
      goBy(clock)
      activity.resize()
    }
    goByShown()
    if (!shown) {
      menu.show()
    }
  }

  const drawFrame = (milliseconds: number): void => {
    window.requestAnimationFrame(drawFrame)
    const seconds = Math.min(longestStep, (milliseconds - lastFrameAt) / 1000)
    lastFrameAt = milliseconds
    passTime(seconds)
    if (!width) {
      return
    }
    context.setTransform(density, 0, 0, density, 0, 0)
    if (shown) {
      shown.draw(seconds)
    } else {
      menu.draw()
    }
    drawPuffs(seconds)
  }

  home.addEventListener('click', () => {
    wakeSound()
    blop()
    showMenu()
  })
  languageButton.addEventListener('click', () => {
    wakeSound()
    blop()
    stopSpeaking()
    speak(language === 'ru' ? 'en' : 'ru')
    remember('language', language)
    menu.show()
  })
  soundButton.addEventListener('click', () => {
    switchSound()
    if (!isSoundOn) {
      stopSpeaking()
    }
    soundButton.setAttribute('aria-pressed', String(isSoundOn))
    wakeSound()
    blop()
  })
  page.addEventListener('pointermove', ({clientX, clientY}) => {
    if (!shown) {
      lookAt([clientX, clientY])
    }
  })
  stopBrowserGestures(page, sheet, element<HTMLElement>('album'))

  setVoice(window)
  speak(chooseLanguage(window.navigator.languages, recall('language')))
  showMenu()
  resize()
  new window.ResizeObserver(resize).observe(sheet)
  window.requestAnimationFrame(drawFrame)
}
