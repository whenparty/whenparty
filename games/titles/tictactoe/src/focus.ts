import type {View} from './page.ts'

export type RequestButton = 'letIn' | 'refuse'

export type Focused =
  | {readonly on: 'lobby'}
  | {readonly on: 'status'}
  | {readonly on: 'room'}
  | {readonly on: 'request'; readonly number: number; readonly button: RequestButton}
  | {readonly on: 'nextMatch'}
  | {readonly on: 'none'}

export type Target =
  | {readonly to: 'start'}
  | {readonly to: 'status'}
  | {readonly to: 'copy'}
  | {readonly to: 'firstCell'}
  | {readonly to: 'request'; readonly number: number; readonly button: RequestButton}

const firstCell: Target = {to: 'firstCell'}

const nextRequest = (number: number, button: RequestButton, before: View, after: View): Target => {
  const earlier = new Set(before.requests.slice(0, Math.max(before.requests.indexOf(number), 0)))
  const later = after.requests.find(shown => !earlier.has(shown))
  const next = later ?? after.requests.at(-1)
  return next === undefined ? firstCell : {to: 'request', number: next, button}
}

export const focusAfter = (focused: Focused, before: View, after: View): Target | null => {
  if (focused.on === 'none') {
    return null
  }
  if (focused.on === 'lobby') {
    return after.screen === 'room' ? {to: 'status'} : null
  }
  if (after.screen === 'lobby') {
    return {to: 'start'}
  }
  switch (focused.on) {
    case 'status':
      return before.code === null && after.code !== null ? {to: 'copy'} : null
    case 'nextMatch':
      return after.nextMatch ? null : firstCell
    case 'request':
      return after.requests.includes(focused.number) ? null : nextRequest(focused.number, focused.button, before, after)
    case 'room':
      return null
  }
}
