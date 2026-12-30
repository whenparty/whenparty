// Stryker disable all: it draws, which a person checks
import {icon} from '../emoji/icon.ts'
import type {Phrase} from '../language.ts'
import {at, box, eye, ink, oval, polygon, segment, smile} from '../pen.ts'
import {context, motion, now} from '../stage.ts'

export const wheel = (x: number, y: number, radius: number, angle: number, hub = '#ffd23f') => {
  oval('#2b2438', x, y, radius)
  oval(hub, x, y, radius * 0.55)
  context.save()
  context.translate(x, y)
  context.rotate(angle)
  segment('#2b2438', 2.5, -radius * 0.42, 0, radius * 0.42, 0)
  segment('#2b2438', 2.5, 0, -radius * 0.42, 0, radius * 0.42)
  context.restore()
}

export const cab = (x: number, colour: string, glass: string) => {
  context.beginPath()
  context.moveTo(x, -16)
  context.lineTo(x, -62)
  context.quadraticCurveTo(x, -70, x + 8, -70)
  context.lineTo(x + 22, -70)
  context.quadraticCurveTo(x + 34, -68, x + 38, -42)
  context.lineTo(x + 42, -38)
  context.quadraticCurveTo(x + 44, -36, x + 44, -16)
  context.closePath()
  context.fillStyle = colour
  context.fill()
  box(glass, x + 7, -62, 25, 22, 6)
  eye(x + 14, -50, 6)
  eye(x + 27, -50, 6, 0.05)
  oval('#fff3b0', x + 41, -27, 4, 5)
  smile(x + 29, -31, 6)
}

const walker =
  (name: Phrase, size: number, bounce = 9, flip = -1) =>
  (wheelAngle: number) =>
    icon(name, 0, 4 - Math.abs(Math.sin(wheelAngle * 1.6)) * bounce, size, Math.sin(wheelAngle * 1.6) * 0.07, flip)

export const vehicles = {
  trash(wheelAngle: number, bite: number) {
    box('#23713a', -62, -24, 124, 12, 5)
    box('#3fae49', -66, -74, 80, 54, 10)
    box('#5cc963', -66, -74, 80, 14, 8)
    for (let i = 0; i < 3; i++) {
      box('#2f8f3f', -52 + i * 22, -54, 8, 28, 4)
    }
    at(-66, -24, -0.12 - bite * 0.9, 1, () => box('#2b8a3e', -16, -34, 18, 36, 6))
    cab(18, '#7bd66f', '#d8f7ff')
    wheel(-40, -12, 13, wheelAngle)
    wheel(-10, -12, 13, wheelAngle)
    wheel(42, -12, 13, wheelAngle)
  },
  crane(wheelAngle: number, bite: number) {
    box('#3b3350', -64, -26, 128, 13, 5)
    box('#ff9f1c', -60, -46, 72, 24, 7)
    cab(18, '#ffb52e', '#d8f7ff')
    at(-26, -44, -0.62 + Math.sin(now * 1.3) * 0.09 * motion - bite * 0.12, 1, () => {
      box('#e8590c', -14, -13, 30, 24, 8)
      box('#ffd23f', 0, -8, 104, 13, 5)
      for (let i = 0; i < 5; i++) {
        segment('#e8590c', 3, 8 + i * 19, 4, 17 + i * 19, -6)
      }
    })
    const boom = -0.62 + Math.sin(now * 1.3) * 0.09 * motion - bite * 0.12
    const hookX = -26 + Math.cos(boom) * 100
    const hookY = -44 + Math.sin(boom) * 100
    const rope = 26 + bite * 10
    segment(ink, 3, hookX, hookY, hookX, hookY + rope)
    context.beginPath()
    context.arc(hookX, hookY + rope + 6, 6, -Math.PI / 2, Math.PI * 0.8)
    context.strokeStyle = '#e03131'
    context.lineWidth = 4
    context.stroke()
    wheel(-42, -12, 13, wheelAngle, '#fff')
    wheel(-12, -12, 13, wheelAngle, '#fff')
    wheel(42, -12, 13, wheelAngle, '#fff')
  },
  fire(wheelAngle: number, bite: number) {
    box('#7d1a1a', -64, -26, 128, 13, 5)
    box('#e03131', -66, -60, 82, 40, 8)
    box('#fff', -66, -40, 82, 7, 0)
    at(-60, -66, -0.05 - bite * 0.25, 1, () => {
      segment('#ced4da', 4, 0, -5, 96, -5)
      segment('#ced4da', 4, 0, 5, 96, 5)
      for (let i = 0; i < 7; i++) {
        segment('#ced4da', 3, 6 + i * 14, -5, 6 + i * 14, 5)
      }
    })
    cab(18, '#fa5252', '#d8f7ff')
    box((now * motion) % 0.5 < 0.25 ? '#4dabf7' : '#fff', 32, -78, 14, 9, 4)
    wheel(-40, -12, 13, wheelAngle, '#fff')
    wheel(42, -12, 13, wheelAngle, '#fff')
  },
  bus: (wheelAngle: number) => icon('bus', 0, 4, 128, 0, -1),
  tractor: (wheelAngle: number) => icon('tractor', 0, 4, 124, Math.sin(wheelAngle * 2) * 0.012, -1),
  van(wheelAngle: number) {
    icon('truck', 0, 4, 122, 0, -1)
    icon('iceCream', -26, -86, 52, Math.sin(now * 3) * 0.08)
  },
  ambulance(wheelAngle: number, bite: number) {
    box('#ced4da', -64, -26, 128, 13, 5)
    box('#fff', -66, -78, 84, 58, 10)
    box('#e03131', -66, -40, 84, 7, 0)
    box('#e03131', -32, -68, 9, 25, 2)
    box('#e03131', -40, -60, 25, 9, 2)
    cab(18, '#fff', '#d8f7ff')
    box((now * motion) % 0.5 < 0.25 ? '#4dabf7' : '#ff6b6b', -10, -90, 18, 11, 4)
    wheel(-40, -12, 13, wheelAngle, '#fff')
    wheel(42, -12, 13, wheelAngle, '#fff')
  },
  racer: (wheelAngle: number) => icon('racingCar', 0, 4, 136, Math.sin(wheelAngle * 3) * 0.01, -1),
  train: (wheelAngle: number) => icon('steamTrain', 0, 4, 122, Math.sin(wheelAngle) * 0.012, -1),
  bee: () => icon('bee', 0, -8 + Math.sin(now * 9) * 4, 96, Math.sin(now * 5) * 0.08, -1),
  boat: () => icon('sailingBoat', 0, 14 + Math.sin(now * 3) * 3, 120, Math.sin(now * 2.2) * 0.08),
  ufo: () => icon('flyingSaucer', 0, Math.sin(now * 4) * 5, 120, Math.sin(now * 2.4) * 0.1),
  helicopter() {
    icon('helicopter', 0, -4 + Math.sin(now * 5) * 4, 120, Math.sin(now * 2) * 0.06, -1)
    segment('#adb5bd', 5, -Math.cos(now * 30) * 58, -102 + Math.sin(now * 5) * 4, Math.cos(now * 30) * 58, -102 + Math.sin(now * 5) * 4)
  },
  mouse: walker('mouse', 88),
  rex: walker('trex', 124, 12),
  hedgehog: walker('hedgehog', 108),
  truck: (wheelAngle: number) => icon('truck', 0, 4, 122, 0, -1)
} satisfies Record<string, (wheelAngle: number, bite: number) => void>

export type RoadVehicleKind = 'trash' | 'crane' | 'fire'
export type VehicleKind = keyof typeof vehicles

export const roadItems: Record<RoadVehicleKind, (() => void)[]> = {
  trash: [
    () => {
      context.beginPath()
      context.moveTo(-5, -27)
      context.bezierCurveTo(-30, -16, -20, 0, 0, 0)
      context.bezierCurveTo(20, 0, 30, -16, 5, -27)
      context.closePath()
      context.fillStyle = '#4a5bd4'
      context.fill()
      polygon('#4a5bd4', -7, -34, 0, -27, 7, -34)
      eye(-5, -13, 4)
      eye(6, -13, 4)
    },
    () => {
      box('#e03131', -9, -28, 18, 28, 4)
      box('#ffc9c9', -9, -19, 18, 8, 0)
      box('#ced4da', -9, -29, 18, 5, 2)
    },
    () => {
      for (const bend of [-1, 0, 1]) {
        oval('#ffd23f', bend * 9, -7, 5, 13, -bend * 0.9)
      }
      oval('#8a6d00', 0, -20, 3, 4)
    }
  ],
  crane: [
    () => {
      box('#4a5bd4', -14, -28, 28, 28, 4)
      segment('#a5b4fc', 4, -8, -14, 8, -14)
      segment('#a5b4fc', 4, 0, -22, 0, -6)
    },
    () => {
      box('#c2255c', -17, -20, 34, 20, 3)
      segment('#ffd0e0', 3, -17, -10, 17, -10)
      segment('#ffd0e0', 3, 0, -20, 0, -10)
    },
    () => {
      box('#a9672a', -14, -28, 28, 28, 3)
      segment('#5f370e', 3, -11, -25, 11, -3)
      segment('#5f370e', 3, 11, -25, -11, -3)
    }
  ],
  fire: [0, 1, 2].map(i => () => {
    const flicker = 1 + Math.sin(now * 11 + i) * 0.12 * motion
    context.scale(1, flicker)
    context.beginPath()
    context.moveTo(0, -38)
    context.bezierCurveTo(22, -18, 16, 0, 0, 0)
    context.bezierCurveTo(-16, 0, -20, -16, -8, -24)
    context.quadraticCurveTo(-3, -26, 0, -38)
    context.fillStyle = '#e8590c'
    context.fill()
    oval('#ffd23f', 0, -8, 7, 8)
    eye(-4, -13, 3.4)
    eye(5, -13, 3.4)
  })
}
