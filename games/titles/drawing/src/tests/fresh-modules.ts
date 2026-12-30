import {registerHooks} from 'node:module'

const source = new URL('../', import.meta.url).href
const opening = 'opening'
let openings = 0

registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context)
    const number = context.parentURL === undefined ? null : new URL(context.parentURL).searchParams.get(opening)
    if (number === null || !resolved.url.startsWith(source)) return resolved
    const url = new URL(resolved.url)
    url.searchParams.set(opening, number)
    return {...resolved, url: url.href}
  }
})

export const freshModules = (): ((path: string) => Promise<unknown>) => {
  openings += 1
  const number = openings
  return path => import(`${new URL(path, source).href}?${opening}=${number}`)
}
