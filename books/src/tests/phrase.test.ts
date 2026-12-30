import assert from 'node:assert/strict'
import {globSync, readFileSync} from 'node:fs'
import {test} from 'node:test'
import en from '../translations/en.json' with {type: 'json'}
import {type Key, phrase} from '../translations/phrase.ts'
import ru from '../translations/ru.json' with {type: 'json'}

const sameInRussian: string[] = []
const inEnglish = ['index.njk', 'andrew/index.njk', '_includes/header.njk', '_includes/base.njk']
const inTemplate = /\{\{ '(\w+)' \| phrase/g
const inScript = /\bphrase\([^']*'(\w+)'/g

const keysIn = (files: string, key: RegExp): string[] =>
  globSync(files, {exclude: ['src/tests/**']}).flatMap(file => [...readFileSync(file, 'utf8').matchAll(key)].map(([, name]) => name!))
const used = [...new Set([...keysIn('src/**/*.njk', inTemplate), ...keysIn('src/**/*.ts', inScript)])].sort()
const withoutValues = (text: string): string => text.replace(/\{\w+\}/g, '')
const latinWords = (text: string): string[] => withoutValues(text).match(/[A-Za-z]+/g) ?? []
const wordsBesidePhrases = (template: string): string => {
  const markup = readFileSync(`src/${template}`, 'utf8').replace(/^---.*?^---|\{%.*?%\}|\{\{.*?\}\}/gms, '')
  return [...markup.matchAll(/\b(?:aria-label|alt|title)="([^"]*)"|>([^<]*)/g)].map(([, name, text]) => name ?? text).join('')
}
const valuesIn = (phrases: {readonly [key: string]: string}): string[] =>
  Object.entries(phrases)
    .flatMap(([key, text]) => (text.match(/\{\w+\}/g) ?? []).map(value => `${key} ${value}`))
    .sort()

for (const [language, phrases] of Object.entries({en, ru}))
  test(`a button has no name in one of the languages: ${language}.json holds each phrase of the templates and the scripts, and no other`, () => {
    assert.deepEqual(Object.keys(phrases).sort(), used)
  })

test('a reader of Russian gets an English phrase: each phrase in ru.json has Russian letters', () => {
  const others = Object.entries(ru).flatMap(([key, text]) => (/\p{Script=Cyrillic}/u.test(text) ? [] : [key]))
  assert.deepEqual(others, sameInRussian)
})

test('a reader of English gets an empty button: each phrase in en.json has English letters', () => {
  assert.deepEqual(
    Object.entries(en).flatMap(([key, text]) => (latinWords(text).length > 0 ? [] : [key])),
    []
  )
})

for (const template of globSync('**/*.njk', {cwd: 'src', exclude: inEnglish}))
  test(`a button stays in one language: ${template} has no words beside its phrases`, () => {
    assert.doesNotMatch(wordsBesidePhrases(template), /\p{Letter}/u)
  })

test('a reader of Russian sees a typo: a Latin word in a Russian phrase stands in the English one too', () => {
  for (const [key, text] of Object.entries(ru))
    assert.deepEqual(
      latinWords(text).filter(word => !latinWords(en[key as Key]).includes(word)),
      [],
      key
    )
})

test('a reader sees a brace: a phrase has braces only around the name of a value', () => {
  for (const phrases of [en, ru]) for (const text of Object.values(phrases)) assert.doesNotMatch(withoutValues(text), /[{}]/)
})

for (const language of ['en', 'ru'])
  test(`a button shows a phrase that was replaced: no key stands twice in ${language}.json`, () => {
    const keys = [...readFileSync(`src/translations/${language}.json`, 'utf8').matchAll(/^\s*"(\w+)":/gm)].map(([, key]) => key)
    assert.deepEqual(keys, [...new Set(keys)])
  })

for (const [language, phrases] of Object.entries({en, ru}))
  test(`a hint names a button by another name: in ${language}.json, the steps of “Listen offline” name “Sound” and “Save” as the buttons do`, () => {
    for (const name of [phrases.sound, phrases.save]) assert.ok(phrases.saveInApp.includes(name), name)
  })

test('a phrase loses its number or its name in one of the languages', () => {
  assert.deepEqual(valuesIn(en), valuesIn(ru))
})

test('a phrase shows the place of a value and not the value', () => {
  const shown = phrase('turnedToPage', {page: 2, pages: 4})
  assert.doesNotMatch(shown, /[{}]/)
  assert.deepEqual(shown.match(/\d+/g)?.sort(), ['2', '4'])
})

test('a phrase shows “undefined”: a value that the caller forgets stops the build', () => {
  assert.throws(() => phrase('turnedToPage', {page: 2}), /pages/)
})

test('a button has no name: a key that no translation has stops the build', () => {
  assert.throws(() => phrase('noSuchPhrase' as Key))
})
