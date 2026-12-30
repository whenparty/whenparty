// Stryker disable all: it draws, which a person checks
import {oval, polygon} from '../pen.ts'
import {context} from '../stage.ts'
import type {Motion} from './picture.ts'

type MotionName = 'sway' | 'swim' | 'fly' | 'hop' | 'drive' | 'spin'

export const motions: Record<MotionName, Motion> = {
  sway: since => [Math.sin(since * 1.1) * 2, 0, Math.sin(since * 2.1) * 0.06],
  swim: since => [Math.sin(since * 1.2) * 5, Math.sin(since * 2.4) * 2.5, Math.sin(since * 2.4) * 0.07],
  fly: since => [Math.sin(since * 0.9) * 5, -3 + Math.sin(since * 2.6) * 4, Math.sin(since * 1.7) * 0.08],
  hop: since => [Math.sin(since * 1.3) * 2, -Math.abs(Math.sin(since * 3)) * 7, Math.sin(since * 3) * 0.04],
  drive: since => [Math.sin(since * 1.1) * 5, -Math.abs(Math.sin(since * 11)) * 0.9, 0],
  spin: since => [0, -Math.abs(Math.sin(since * 2)) * 5, since * 0.7]
}

export const effects: Partial<Record<MotionName, (since: number) => void>> = {
  swim(since) {
    for (let i = 0; i < 4; i++) {
      const share = (since * 0.45 + i / 4) % 1
      context.globalAlpha = (1 - share) * 0.8
      oval('#8fd3ff', 12 + i * 25, 30 - share * 34, 1.5 + (i % 3))
    }
  },
  drive(since) {
    for (let i = 0; i < 3; i++) {
      const share = (since * 0.8 + i / 3) % 1
      context.globalAlpha = (1 - share) * 0.7
      oval('#fff', 97 + share * 12, 84 - share * 14, 2 + share * 4)
    }
  },
  hop(since) {
    for (let i = 0; i < 3; i++) {
      const share = (since * 0.5 + i / 3) % 1
      context.globalAlpha = 1 - share
      const x = 16 + i * 34
      const y = 14 - share * 18
      oval('#ff6b81', x - 1.6, y, 2.2)
      oval('#ff6b81', x + 1.6, y, 2.2)
      polygon('#ff6b81', x - 2, y + 1.4, x + 2, y + 1.4, x, y + 3.6)
    }
  },
  fly(since) {
    for (let i = 0; i < 3; i++) {
      const x = 110 - ((since * 22 + i * 40) % 130)
      context.globalAlpha = 0.75
      oval('#fff', x, 18 + i * 30, 6, 3)
      oval('#fff', x + 5, 16 + i * 30, 5, 3.4)
    }
  }
}
