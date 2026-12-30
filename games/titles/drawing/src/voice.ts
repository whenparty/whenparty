import {random} from './chance.ts'
import {language, type Language} from './language.ts'
import {isSoundOn, tone} from './sound.ts'
import {sinceOpened} from './stage.ts'
import en from './translations/en.json' with {type: 'json'}
import ru from './translations/ru.json' with {type: 'json'}

export interface DeviceVoice {
  readonly name: string
  readonly lang: string
  readonly default: boolean
}

const noveltyVoice =
  /^(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|eddy|flo|fred|good news|grandma|grandpa|hysterical|jester|junior|kathy|organ|pipe organ|princess|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox)\b/i
const enhancedVoice = new RegExp(`premium|${en.enhancedVoice}|${ru.enhancedVoice}`, 'i')
const milena = new RegExp(`${en.milena}|${ru.milena}`, 'i')
const vowels = new RegExp(`[${en.vowels}${ru.vowels}]`, 'gi')
const secondsBetweenGentlePhrases = 1.1

export const chooseVoice = <Voice extends DeviceVoice>(
  voices: readonly Voice[],
  language: Language,
  preferred: readonly string[]
): Voice | null => {
  const region = preferred.find(tag => tag.toLowerCase().startsWith(`${language}-`))?.toLowerCase()
  const isBetter: ((voice: Voice) => boolean)[] = [
    voice => !noveltyVoice.test(voice.name),
    voice => enhancedVoice.test(voice.name),
    voice => milena.test(voice.name),
    voice => voice.lang.replace('_', '-').toLowerCase() === region,
    voice => voice.default
  ]
  const compare = (one: Voice, another: Voice) => {
    const rule = isBetter.find(isBetterVoice => isBetterVoice(one) !== isBetterVoice(another))
    return rule ? Number(rule(another)) - Number(rule(one)) : 0
  }
  return voices.filter(voice => new RegExp(`^${language}\\b`, 'i').test(voice.lang.replace('_', '-'))).sort(compare)[0] ?? null
}

let page: (Window & typeof globalThis) | undefined
let voice: SpeechSynthesisVoice | null = null
let isSpeechAllowed = false
let lastSaidAt = -9
let nextText: ReturnType<typeof setTimeout> | undefined

export const findVoice = (): void => {
  const voices = page?.speechSynthesis?.getVoices() ?? []
  voice = chooseVoice(voices, language, page?.navigator.languages ?? [])
}

export const setVoice = (window: Window & typeof globalThis): void => {
  page = window
  isSpeechAllowed = false
  lastSaidAt = -9
  findVoice()
  page.speechSynthesis?.addEventListener?.('voiceschanged', findVoice)
}

export const allowSpeech = (): void => {
  if (isSpeechAllowed || !page?.speechSynthesis) {
    return
  }
  isSpeechAllowed = true
  const silence = new page.SpeechSynthesisUtterance(' ')
  silence.volume = 0
  page.speechSynthesis.speak(silence)
}

export const stopSpeaking = (): void => {
  clearTimeout(nextText)
  page?.speechSynthesis?.cancel()
}

const mumble = (text: string, pitch: number): void => {
  const syllables = Math.min(9, (text.match(vowels) ?? [1]).length)
  for (let i = 0; i < syllables; i++) {
    setTimeout(() => tone(220 * pitch * random(0.8, 1.5), 0.11, 0.06, 'square', 200 * pitch * random(0.8, 1.6)), i * 120)
  }
}

export const say = (text: string, pitch = 1.15, isGentle = false): void => {
  if (!isSoundOn || (isGentle && sinceOpened - lastSaidAt < secondsBetweenGentlePhrases)) {
    return
  }
  lastSaidAt = sinceOpened
  if (!voice) {
    findVoice()
  }
  if (!page?.speechSynthesis || !voice) {
    mumble(text, pitch)
    return
  }
  const speech = page.speechSynthesis
  const phrase = new page.SpeechSynthesisUtterance(language === 'ru' ? text.toLowerCase() : text)
  phrase.voice = voice
  phrase.lang = voice.lang
  phrase.pitch = pitch
  stopSpeaking()
  nextText = setTimeout(() => speech.speak(phrase), 30)
}
