import ru from './ru.json' with {type: 'json'}

export type Key = keyof typeof ru

export const language = 'ru'

export const phrase = (key: Key, values: {readonly [name: string]: string | number} = {}): string =>
  ru[key].replace(/\{(\w+)\}/g, (_, name: string) => {
    if (values[name] === undefined) throw new Error(`The phrase ${key} has no value for ${name}`)
    return String(values[name])
  })
