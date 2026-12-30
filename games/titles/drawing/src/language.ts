import en from './translations/en.json' with {type: 'json'}
import ru from './translations/ru.json' with {type: 'json'}

export type Language = 'en' | 'ru'
export type Phrase = keyof typeof en

const phrases: Record<Language, Record<Phrase, string>> = {en, ru}

export let language: Language = 'en'

export const setLanguage = (chosen: Language): void => {
  language = chosen
}

export const chooseLanguage = (preferred: readonly string[], kept: string | null): Language => {
  if (kept === 'en' || kept === 'ru') {
    return kept
  }
  return /^ru\b/i.test(preferred[0] ?? '') ? 'ru' : 'en'
}

export const nameOfLanguage = (which: Language): string => phrases[which].languageName

export const translate = (phrase: Phrase, name = ''): string => phrases[language][phrase].replace('{name}', name)
