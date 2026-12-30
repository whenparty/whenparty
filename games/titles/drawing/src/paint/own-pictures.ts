// Stryker disable all: it draws, which a person checks
import {box, eye, ink, oval, polygon, segment, smile} from '../pen.ts'
import {wheel} from '../road/vehicles.ts'
import {context, motion} from '../stage.ts'
import type {Picture} from './picture.ts'

export const ownPictures: readonly Picture[] = [
  {
    name: 'fish',
    kind: 'path',
    isOwn: true,
    lines: [['M14 50C28 20 64 20 78 45L95 30V70L78 55C64 80 28 80 14 50Z', '#ff6b1a']],
    shapes: [['M14 50C28 20 64 20 78 45L95 30V70L78 55C64 80 28 80 14 50Z', '#ffb347']],
    move: since => [Math.sin(since * 1.6) * 4, Math.sin(since * 3) * 1.6, Math.sin(since * 3.2) * 0.05],
    drawDetails(since) {
      for (const x of [46, 58]) {
        segment('#fff', 5, x, 36, x + 4, 50, x, 64)
      }
      eye(31, 45, 6)
      smile(26, 52, 4)
      for (let i = 0; i < 3; i++) {
        const share = (since * 0.4 + i / 3) % 1
        context.globalAlpha *= 1 - share
        oval('#8fd3ff', 8 - i * 3, 42 - share * 40, 1.5 + i)
        context.globalAlpha = Math.min(1, since)
      }
    }
  },
  {
    name: 'snail',
    kind: 'path',
    isOwn: true,
    lines: [
      ['M57 51C57 45 65 45 66 52C67 62 52 65 47 54C41 38 60 28 73 38C89 52 78 72 57 73', '#d6336c'],
      ['M16 40C12 54 14 74 28 77H94C86 69 74 73 57 73', '#7048e8']
    ],
    shapes: [
      ['M16 40C24 36 30 44 31 54C32 68 44 72 57 73C74 73 86 69 94 77H28C14 74 12 54 16 40Z', '#b197fc'],
      ['M57 73C78 72 89 52 73 38C60 28 41 38 45 57C46 66 50 72 57 73Z', '#ffa8c5']
    ],
    move: since => [-Math.sin(since * 0.9) * 5, 0, 0],
    drawDetails(since) {
      const side = Math.sin(since * 2) * 1.5
      segment('#7048e8', 2.6, 17, 41, 13 + side, 27)
      segment('#7048e8', 2.6, 24, 41, 26 + side, 27)
      eye(13 + side, 26, 4)
      eye(26 + side, 26, 4)
      smile(21, 50, 3.4)
    }
  },
  {
    name: 'craneTruck',
    kind: 'path',
    isOwn: true,
    lines: [
      ['M10 73V52H26L34 62H92V73H10Z', '#e8890c'],
      ['M46 60L84 18', '#e03131'],
      ['M84 18V38', '#4a5bd4'],
      ['M19 80a8 8 0 1 0 16 0a8 8 0 1 0-16 0', '#2b2438'],
      ['M69 80a8 8 0 1 0 16 0a8 8 0 1 0-16 0', '#2b2438']
    ],
    shapes: [['M10 73V52H26L34 62H92V73H10Z', '#ffd23f']],
    move: since => [Math.sin(since * 20) * 0.15, 0, 0],
    drawDetails(since) {
      const hookY = Math.sin(since * 1.4) * 6
      box('#d8f7ff', 13, 55, 12, 9, 2)
      eye(17, 59, 2.6)
      eye(22.5, 59, 2.6, 0.05)
      wheel(27, 80, 8, since * 2)
      wheel(77, 80, 8, since * 2)
      segment('#4a5bd4', 1.6, 84, 18, 84, 42 + hookY)
      box('#c2255c', 77, 42 + hookY, 14, 11, 1.5)
      segment('#fff', 1.2, 77, 47.5 + hookY, 91, 47.5 + hookY)
    }
  },
  {
    name: 'rocket',
    kind: 'path',
    isOwn: true,
    lines: [
      ['M50 8C70 24 72 50 65 72H35C28 50 30 24 50 8Z', '#e03131'],
      ['M32 52L18 78L35 72', '#4a5bd4'],
      ['M68 52L82 78L65 72', '#4a5bd4'],
      ['M42 40a8 8 0 1 0 16 0a8 8 0 1 0-16 0', '#0c8599']
    ],
    shapes: [
      ['M32 52L18 78L35 72Z', '#91a7ff'],
      ['M68 52L82 78L65 72Z', '#91a7ff'],
      ['M50 8C70 24 72 50 65 72H35C28 50 30 24 50 8Z', '#fff']
    ],
    move: since => [Math.sin(since * 9) * 0.5, -4 - Math.sin(since * 1.5) * 4, 0],
    drawDetails(since) {
      const flame = 1 + Math.sin(since * 24) * 0.2 * motion
      polygon('#ff922b', 41, 76, 59, 76, 50, 76 + 20 * flame)
      polygon('#ffe066', 46, 76, 54, 76, 50, 76 + 11 * flame)
      oval('#a5e3ff', 50, 40, 7)
      eye(47, 40, 2.6)
      eye(53, 40, 2.6)
      smile(50, 56, 5, '#e03131')
    }
  },
  {
    name: 'butterfly',
    kind: 'path',
    isOwn: true,
    lines: [
      ['M50 50C34 12 6 18 12 42C15 55 36 56 50 52C32 58 18 70 28 82C38 90 48 70 50 52', '#e64980'],
      ['M50 50C66 12 94 18 88 42C85 55 64 56 50 52C68 58 82 70 72 82C62 90 52 70 50 52', '#7048e8'],
      ['M50 36V78', '#2b2438']
    ],
    shapes: [
      ['M50 50C34 12 6 18 12 42C15 55 36 56 50 52C32 58 18 70 28 82C38 90 48 70 50 52Z', '#ffc2dd'],
      ['M50 50C66 12 94 18 88 42C85 55 64 56 50 52C68 58 82 70 72 82C62 90 52 70 50 52Z', '#d0bfff']
    ],
    move: since => [
      Math.sin(since * 1.1) * 4,
      Math.sin(since * 2.3) * 3,
      Math.sin(since * 1.7) * 0.06,
      0.86 + Math.abs(Math.sin(since * 4)) * 0.14
    ],
    drawDetails() {
      for (const sway of [-1, 1]) {
        oval('#ffd23f', 50 + sway * 24, 34, 5)
        oval('#4dabf7', 50 + sway * 18, 70, 4)
        segment('#2b2438', 1.6, 50, 33, 50 + sway * 8, 22)
        oval('#2b2438', 50 + sway * 8, 21, 2)
      }
      oval('#2b2438', 50, 56, 4, 22)
      oval('#ffd23f', 50, 33, 7)
      eye(47, 32, 2.8)
      eye(53, 32, 2.8)
      smile(50, 35, 3)
    }
  },
  {
    name: 'fireEngine',
    kind: 'shapes',
    isOwn: true,
    lines: [],
    shapes: [
      ['M8 24H60V31H8Z', '#ffd23f'],
      ['M7 36H57V70H7Z', '#e03131'],
      ['M57 28H75C82 32 87 40 89 50H94V70H57Z', '#ff6b6b'],
      ['M63 34H73C77 37 80 42 81 48H63Z', '#a5e3ff'],
      ['M15 72a9 9 0 1 0 18 0a9 9 0 1 0-18 0', '#2b2438'],
      ['M68 72a9 9 0 1 0 18 0a9 9 0 1 0-18 0', '#2b2438']
    ],
    move: since => [Math.sin(since * 1.3) * 3, -Math.abs(Math.sin(since * 7)) * 0.8, 0],
    drawDetails(since) {
      for (let i = 0; i < 6; i++) {
        segment('#e8890c', 1.6, 14 + i * 8, 24.5, 14 + i * 8, 30.5)
      }
      box('#fff', 8, 50, 48, 5, 0)
      wheel(24, 72, 9, since * 3, '#fff')
      wheel(77, 72, 9, since * 3, '#fff')
      eye(67.5, 41, 3.4)
      eye(75, 42, 3.4, 0.05)
      smile(80, 57, 4)
      box((since * motion) % 0.6 < 0.3 ? '#4dabf7' : '#e7f5ff', 63, 22.5, 9, 5.5, 2)
      oval('#fff3b0', 92, 60, 1.8, 2.8)
    }
  },
  {
    name: 'dinosaur',
    kind: 'shapes',
    isOwn: true,
    lines: [],
    shapes: [
      ['M37 47L41 31L50 41Z', '#ff922b'],
      ['M48 42L56 26L64 41Z', '#ff922b'],
      ['M62 42L72 31L76 48Z', '#ff922b'],
      [
        'M8 27C8 14 27 11 31 24C34 36 32 47 40 47C52 36 72 39 78 54C84 63 91 61 97 52C98 72 87 77 79 75V89H67V77H52V89H40V74C27 69 25 50 22 37C15 40 8 35 8 27Z',
        '#5ccf74'
      ]
    ],
    move: since => [Math.sin(since * 1.2) * 3, -Math.abs(Math.sin(since * 3)) * 2.4, Math.sin(since * 3) * 0.02],
    drawDetails(since) {
      for (const [x, hookY, q] of [
        [48, 56, 4],
        [59, 51, 3],
        [67, 60, 4.4],
        [56, 65, 2.6],
        [29, 46, 2]
      ]) {
        oval('#2f9e4f', x, hookY, q)
      }
      eye(20, 23, 4)
      smile(14, 30, 3.2)
      oval('#ff8fa3', 23, 30, 2.4, 1.6)
      for (const x of [42, 46, 69, 73]) {
        oval('#fff', x + 1, 88, 1.5)
      }
    }
  },
  {
    name: 'watermelon',
    kind: 'shapes',
    isOwn: true,
    lines: [],
    shapes: [
      ['M6 36H94C94 66 74 86 50 86S6 66 6 36Z', '#2f9e4f'],
      ['M13 36H87C86 60 70 78 50 78S14 60 13 36Z', '#e7f9d5'],
      ['M17 36H83C82 57 68 73 50 73S18 57 17 36Z', '#ff5c6c']
    ],
    move: since => [Math.sin(since * 1.5) * 2, -Math.abs(Math.sin(since * 2.4)) * 4, Math.sin(since * 2.4) * 0.07],
    drawDetails() {
      for (const [x, hookY] of [
        [27, 43],
        [33, 55],
        [50, 66],
        [67, 55],
        [73, 43],
        [42, 63],
        [58, 63]
      ]) {
        oval(ink, x, hookY, 1.4, 2.3)
      }
      eye(42, 46, 5)
      eye(58, 46, 5)
      smile(50, 53, 4.6)
    }
  }
]
