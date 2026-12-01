import type {ActProblem, GameHandlers, Json, Netcode, Phase, SnapshotView} from '@whenparty/netcode'
import {jsdomPage, type PageHarness} from './jsdom-page.ts'

export {pageUrl, view, type Played} from './jsdom-page.ts'

const codeLetters = /^[23456789BCDFGHJKMNPQRSTVWXYZ]{5}$/

const parseCode = (text: string): string | null => {
  const code = text.replace(/[\s-]/gu, '').replace(/[a-z]/g, letter => letter.toUpperCase())
  return codeLetters.test(code) ? code : null
}

export class FakeNetcode implements Netcode {
  readonly phase: Phase = 'none'
  readonly calls: string[] = []
  tookSnapshot = false
  finished = false
  actAnswer: ActProblem | null = null

  parseCode(text: string): string | null {
    return parseCode(text)
  }

  start(): void {
    this.calls.push('start a game')
    this.tookSnapshot = false
    this.finished = false
  }

  enter(code: string): void {
    this.calls.push(`enter ${code}`)
    this.tookSnapshot = false
    this.finished = false
  }

  leave(): void {
    this.calls.push('leave')
  }

  startMatch(): void {
    this.calls.push('start a match')
  }

  act(action: Json): ActProblem | null {
    this.calls.push(`act ${JSON.stringify(action)}`)
    return this.actAnswer
  }

  roomTime(): number | null {
    return null
  }
}

export interface FakePage extends PageHarness {
  readonly netcode: FakeNetcode
  readonly tookSnapshot: boolean
  readonly screen: 'loading' | 'lobby' | 'room' | 'roomOver'
}

export const pageHarness = (hash = ''): FakePage => {
  const netcode = new FakeNetcode()
  const page = jsdomPage(hash, () => netcode)
  const handlersOf = Object.getOwnPropertyDescriptor(page, 'on')?.get?.bind(page) as () => Required<GameHandlers>
  return Object.defineProperties(page, {
    netcode: {value: netcode},
    tookSnapshot: {get: () => netcode.tookSnapshot},
    screen: {
      get: () => {
        if (!page.opened) {
          return 'loading'
        }
        if (page.view.screen === 'lobby') {
          return 'lobby'
        }
        return netcode.finished ? 'roomOver' : 'room'
      }
    },
    on: {
      get: (): Required<GameHandlers> => {
        const handlers = handlersOf()
        const finishing =
          <T>(handler: (value: T) => unknown) =>
          (value: T): unknown => {
            netcode.finished = true
            return handler(value)
          }
        return {
          ...handlers,
          snapshot: (told: SnapshotView): unknown => {
            netcode.tookSnapshot = true
            return handlers.snapshot(told)
          },
          failed: finishing(handlers.failed),
          ended: finishing(handlers.ended)
        }
      }
    }
  }) as FakePage
}
