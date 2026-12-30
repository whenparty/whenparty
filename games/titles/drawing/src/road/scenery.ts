// Stryker disable all: it draws, which a person checks
import {icon} from '../emoji/icon.ts'
import type {Phrase} from '../language.ts'
import {at, box, eye, fullTurn, ink, oval, polygon, smile} from '../pen.ts'
import {context, now, unit} from '../stage.ts'
import type {Scene, StoryItem} from './field.ts'

export const friend =
  (who: Phrase, size: number, isCalm = true) =>
  (scene: Scene, x: number, y: number, since: number): void => {
    at(x, y, 0, unit, () => oval('#2a1b3d2b', 0, 2, 56, 8))
    icon(
      who,
      x,
      y - (scene.doneAt ? Math.abs(Math.sin(now * 5)) * 30 * unit : 0),
      size * unit,
      Math.sin(now * (scene.help > 0 && !scene.doneAt ? 12 : 2)) * 0.05
    )
    if (!isCalm && !scene.help) {
      tear(x, y - size * 0.52 * unit, unit)
    }
    if (scene.doneAt) {
      love(x, y - (size + 10) * unit, since)
    }
  }

export const thing =
  (name: Phrase, size = 1) =>
  (item: StoryItem, grown: number): void =>
    icon(
      name,
      item.x,
      item.y - Math.abs(Math.sin(now * 2.4 + item.index)) * 8 * unit,
      70 * grown * size,
      Math.sin(now * 2 + item.index) * 0.1
    )

export const house = (x: number, y: number, size: number, isHappy: boolean): void =>
  at(x, y, 0, size, () => {
    oval('#2a1b3d2b', 0, 2, 92, 11)
    box('#ffe3b3', -68, -104, 136, 106, 6)
    polygon(isHappy ? '#d6336c' : '#7a3b52', -88, -100, 88, -100, 0, -172)
    box('#a9672a', -16, -54, 32, 56, 5)
    oval('#ffd23f', 9, -24, 3)
    for (const pane of [-44, 44]) {
      box('#fff', pane - 18, -86, 36, 34, 6)
      box('#a5e3ff', pane - 14, -82, 28, 26, 4)
      eye(pane, -69, 9)
    }
    if (isHappy) {
      smile(0, -66, 11)
    } else {
      context.beginPath()
      context.ellipse(0, -64, 6, 7, 0, 0, fullTurn)
      context.fillStyle = ink
      context.fill()
    }
  })

export const tree = (x: number, y: number, size: number): void =>
  at(x, y, 0, size, () => {
    oval('#2a1b3d2b', 0, 2, 60, 9)
    polygon('#8a5a2b', -13, 0, 13, 0, 8, -96, -8, -96)
    for (const [offsetX, offsetY, radius] of [
      [-38, -112, 36],
      [38, -112, 36],
      [0, -146, 46],
      [0, -104, 40]
    ]) {
      oval('#3aa655', offsetX, offsetY, radius)
    }
    for (const [offsetX, offsetY] of [
      [-34, -124],
      [24, -150],
      [44, -104],
      [-6, -112]
    ]) {
      oval('#e03131', offsetX, offsetY, 6)
    }
  })

export const tear = (x: number, y: number, size: number): void => {
  const share = (now * 0.9) % 1
  context.globalAlpha = 1 - share
  for (const side of [-1, 1]) {
    oval('#4dabf7', x + side * 13 * size, y + share * 30 * size, 4 * size, 6 * size)
  }
  context.globalAlpha = 1
}

export const love = (x: number, y: number, since: number): void => {
  for (let i = 0; i < 4; i++) {
    const share = (since * 0.7 + i / 4) % 1
    const heartX = x + (i - 1.5) * 26 * unit
    const heartY = y - share * 70 * unit
    context.globalAlpha = 1 - share
    at(heartX, heartY, 0, unit * (1 + (i % 2) * 0.4), () => {
      oval('#ff4d6d', -5, 0, 7)
      oval('#ff4d6d', 5, 0, 7)
      polygon('#ff4d6d', -9, 4, 9, 4, 0, 15)
    })
    context.globalAlpha = 1
  }
}
