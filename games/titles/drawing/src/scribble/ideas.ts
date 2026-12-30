// Stryker disable all: it draws, which a person checks
import {clamp} from '../geometry.ts'
import type {Phrase} from '../language.ts'
import {
  at,
  box,
  curve,
  eye,
  face,
  flower,
  fullTurn,
  ink,
  oval,
  palette,
  polygon,
  segment,
  smile,
  stroke,
  tuft,
  type Colours
} from '../pen.ts'
import {context, height, motion, now, unit} from '../stage.ts'
import {wheel} from '../road/vehicles.ts'
import {legs, pointAlong, type Appear, type Outline} from './outline.ts'
import type {Figure, Monster} from './figure.ts'
import {drawOwnPartsBehind, drawOwnPartsInFront} from './own-parts.ts'

type DrawIdea = (outline: Outline, appear: Appear, colours: Colours, figure: Figure) => void

export interface Idea {
  readonly name: Phrase
  readonly isLine?: true
  readonly fits: (outline: Outline) => boolean
  readonly drawBehind: DrawIdea
  readonly drawInFront: DrawIdea
}

const growsOwn = ({monster}: Figure, part: keyof Pick<Monster, 'eyes' | 'legs' | 'smile' | 'hair'>): boolean =>
  !monster || (monster.isDone && !monster[part].length)

export const ideas: readonly Idea[] = [
  {
    name: 'babyBird',
    fits: outline => outline.isBlob && outline.aspect < 1.8,
    drawBehind: (outline, appear, colours) => {
      legs(outline, appear, 2, '#ff9f1c', 20, 0.35)
      const edge = outline.edge(-Math.PI / 2)
      at(...edge, 0, outline.scale * appear(1), () => {
        for (const r of [-0.5, 0, 0.5]) {
          oval(colours[1], Math.sin(r) * 14, -11, 4, 12, r)
        }
      })
    },
    drawInFront: (outline, appear, colours) => {
      const scale = outline.scale
      eye(outline.centreX - 15 * scale, outline.centreY - 12 * scale, 10 * scale * appear(1))
      eye(outline.centreX + 15 * scale, outline.centreY - 12 * scale, 10 * scale * appear(1))
      at(outline.centreX, outline.centreY + 4 * scale, 0, scale * appear(2), () => polygon('#ff9f1c', -9, -4, 9, -4, 0, 9))
      const edge = outline.edge(Math.PI)
      at((edge[0] + outline.centreX) / 2, outline.centreY + 12 * scale, 0.4 + Math.sin(now * 6) * 0.2 * motion, scale * appear(3), () =>
        oval(colours[1], 0, 0, 15, 8)
      )
    }
  },
  {
    name: 'fish',
    fits: outline => outline.isBlob && outline.aspect > 0.8,
    drawBehind: (outline, appear, colours) => {
      const edge = outline.edge(Math.PI)
      const topEdge = outline.edge(-Math.PI / 2 - 0.2)
      at(...edge, Math.sin(now * 6) * 0.25 * motion, outline.scale * appear(0), () => polygon(colours[1], 6, 0, -34, -27, -26, 0, -34, 27))
      at(...topEdge, 0, outline.scale * appear(1), () => polygon(colours[1], -18, 6, -6, -20, 20, 6))
    },
    drawInFront: (outline, appear, colours) => {
      const edge = outline.edge(0)
      const x = (outline.centreX + edge[0]) / 2
      const scale = outline.scale
      eye(x, outline.centreY - 8 * scale, 11 * scale * appear(1))
      smile(x + 6 * scale, outline.centreY + 8 * scale, 8 * scale * appear(2))
      at(outline.centreX - 6 * scale, outline.centreY + 4 * scale, Math.sin(now * 5) * 0.3 * motion, scale * appear(2), () =>
        oval(colours[1], -8, 2, 14, 7, 0.4)
      )
      for (let i = 0; i < 3; i++) {
        const share = (now * 0.5 + i / 3) % 1
        context.globalAlpha = (1 - share) * appear(3)
        context.lineWidth = 2.5
        context.strokeStyle = '#fff'
        context.beginPath()
        context.arc(edge[0] + (14 + i * 7) * scale, outline.centreY - share * 70 * scale, (3 + i * 2) * scale, 0, fullTurn)
        context.stroke()
        context.globalAlpha = 1
      }
    }
  },
  {
    name: 'car',
    fits: outline => outline.isBlob && outline.aspect > 1.05,
    drawBehind: (outline, appear) => {
      const edge = outline.edge(Math.PI)
      for (let i = 0; i < 3; i++) {
        const share = (now * 0.8 + i / 3) % 1
        context.globalAlpha = (1 - share) * 0.6 * appear(3)
        oval(
          '#fff',
          edge[0] - (8 + share * 46) * outline.scale,
          outline.bottom - 14 * outline.scale - share * 16 * outline.scale,
          (4 + share * 9) * outline.scale
        )
        context.globalAlpha = 1
      }
    },
    drawInFront: (outline, appear) => {
      const scale = outline.scale
      const y = outline.bottom
      at(outline.centreX, outline.centreY - 8 * scale, 0, scale * appear(1), () => {
        box('#e7f9ff', -30, -20, 60, 28, 9)
        eye(-13, -6, 8)
        eye(13, -6, 8)
      })
      for (const s of [-1, 1]) {
        at(outline.centreX + s * outline.wide * 0.27, y, 0, appear(0) * scale, () => wheel(0, 0, 19, now * 5 * motion))
      }
      const edge = outline.edge(0.12)
      at(edge[0] - 5 * scale, edge[1], 0, scale * appear(2), () => oval('#fff3b0', 0, 0, 7, 9))
    }
  },
  {
    name: 'sun',
    fits: outline => outline.isBlob && outline.aspect > 0.55 && outline.aspect < 1.8,
    drawBehind: (outline, appear, colours) => {
      for (let i = 0; i < 14; i++) {
        const angle = (i * fullTurn) / 14
        const edge = outline.edge(angle)
        at(...edge, angle, outline.scale * appear(i / 5), () => {
          const flame = (i % 2 ? 20 : 30) + Math.sin(now * 4 + i) * 4 * motion
          polygon(colours[1], 2, -6, 2, 6, flame, 0)
        })
      }
    },
    drawInFront: (outline, appear) => {
      face(outline.centreX, outline.centreY - 6 * outline.scale, 11 * outline.scale * appear(2))
      for (const s of [-1, 1]) {
        oval(
          '#ffffff66',
          outline.centreX + s * 26 * outline.scale,
          outline.centreY + 10 * outline.scale,
          7 * outline.scale * appear(3),
          5 * outline.scale * appear(3)
        )
      }
    }
  },
  {
    name: 'snail',
    fits: outline => outline.isBlob,
    drawBehind: (outline, appear, colours) => {
      const scale = outline.scale
      const y = outline.bottom
      const x = outline.right
      const sway = Math.sin(now * 2) * 3 * motion
      context.globalAlpha = Math.min(1, appear(0))
      context.beginPath()
      context.moveTo(outline.left - 26 * scale, y + 10 * scale)
      context.quadraticCurveTo(outline.centreX, y - 22 * scale, x - 8 * scale, y - 10 * scale)
      context.quadraticCurveTo(x + 4 * scale, y - 26 * scale, x + 16 * scale + sway, y - 46 * scale)
      context.quadraticCurveTo(x + 34 * scale, y - 62 * scale, x + 46 * scale + sway, y - 42 * scale)
      context.quadraticCurveTo(x + 50 * scale, y + 4 * scale, x + 22 * scale, y + 12 * scale)
      context.closePath()
      context.fillStyle = colours[1]
      context.fill()
      context.globalAlpha = 1
      for (const d of [26, 42]) {
        segment(
          colours[1],
          5 * scale * Math.max(0.1, appear(1)),
          x + d * scale + sway,
          y - 48 * scale,
          x + d * 1.12 * scale + sway * 2,
          y - 72 * scale
        )
        eye(x + d * 1.12 * scale + sway * 2, y - 74 * scale, 8 * scale * appear(2))
      }
      smile(x + 36 * scale + sway, y - 36 * scale, 6 * scale * appear(3), '#fff')
    },
    drawInFront: () => {}
  },
  {
    name: 'octopus',
    fits: outline => outline.isBlob && outline.aspect < 2,
    drawBehind: (outline, appear, colours) => {
      for (let i = 0; i < 6; i++) {
        const edge = outline.edge(Math.PI / 2 + (2.5 - i) * 0.34)
        context.save()
        context.translate(edge[0], edge[1] - 6)
        context.scale(outline.scale * appear(i / 3), outline.scale * appear(i / 3))
        context.beginPath()
        context.moveTo(0, 0)
        const sway = Math.sin(now * 3 + i) * 12 * motion
        context.bezierCurveTo((i - 2.5) * 4 + sway, 16, (i - 2.5) * 8 - sway, 30, (i - 2.5) * 11 + sway, 46)
        context.strokeStyle = colours[1]
        context.lineWidth = 12
        context.lineCap = 'round'
        context.stroke()
        context.restore()
      }
    },
    drawInFront: (outline, appear) => face(outline.centreX, outline.centreY - 4 * outline.scale, 13 * outline.scale * appear(2))
  },
  {
    name: 'rocket',
    fits: outline => outline.isBlob && outline.aspect < 1,
    drawBehind: (outline, appear, colours) => {
      const bottomEdge = outline.edge(Math.PI / 2)
      const scale = outline.scale
      at(bottomEdge[0], bottomEdge[1] - 4, 0, scale * appear(3), () => {
        const flicker = 1 + Math.sin(now * 25) * 0.18 * motion
        polygon('#ff922b', -15, 0, 15, 0, 0, 52 * flicker)
        polygon('#ffe066', -8, 0, 8, 0, 0, 30 * flicker)
      })
      for (const s of [-1, 1]) {
        const edge = outline.edge(Math.PI / 2 - s * 0.75)
        at(...edge, 0, scale * appear(1), () => polygon(colours[1], -s * 6, -26, s * 24, 22, -s * 6, 12))
      }
    },
    drawInFront: (outline, appear, colours) => {
      const topEdge = outline.edge(-Math.PI / 2)
      const scale = outline.scale
      at(topEdge[0], topEdge[1] + 4, 0, scale * appear(0), () => polygon(colours[1], -15, 2, 15, 2, 0, -26))
      at(outline.centreX, outline.centreY - 8 * scale, 0, scale * appear(2), () => {
        oval('#fff', 0, 0, 22)
        oval('#a5e3ff', 0, 0, 17)
        eye(-7, -1, 6)
        eye(7, -1, 6)
      })
    }
  },
  {
    name: 'hotAirBalloon',
    fits: outline => outline.isBlob && outline.aspect < 1.5,
    drawBehind: (outline, appear) => {
      const scale = outline.scale
      const y = outline.bottom + 44 * scale
      for (const s of [-1, 1]) {
        const edge = outline.edge(Math.PI / 2 - s * 0.5)
        segment('#fff', 3 * scale * Math.max(0.1, appear(0)), ...edge, outline.centreX + s * 13 * scale, y)
      }
      at(outline.centreX, y, 0, scale * appear(1), () => {
        oval('#ffe3b3', 0, -9, 10)
        eye(-4, -10, 3.6)
        eye(4, -10, 3.6)
        box('#c77a2b', -18, 0, 36, 24, 5)
        segment('#7a4413', 3, -16, 8, 16, 8)
        segment('#7a4413', 3, -16, 16, 16, 16)
      })
    },
    drawInFront: (outline, appear) => {
      for (const s of [-1, 0, 1]) {
        const edge = outline.edge(-Math.PI / 2 + s * 0.5)
        at((edge[0] + outline.centreX) / 2, (edge[1] + outline.centreY) / 2, 0, outline.scale * appear(2), () =>
          oval('#ffffff55', 0, 0, 9, 14, s * 0.4)
        )
      }
    }
  },
  {
    name: 'cloud',
    fits: outline => outline.isBlob && outline.aspect > 0.9,
    drawBehind: (outline, appear) => {
      for (let i = 0; i < 6; i++) {
        const share = (now * 0.7 + i * 0.37) % 1
        const x = outline.left + outline.wide * (0.15 + 0.14 * i)
        context.globalAlpha = Math.min(1, (1 - share) * 2) * Math.min(1, appear(2))
        at(x, outline.bottom - 8 * outline.scale + share * 70 * outline.scale, 0, outline.scale, () => {
          oval('#a5d8ff', 0, 0, 5, 7)
          polygon('#a5d8ff', -3, -4, 3, -4, 0, -12)
        })
        context.globalAlpha = 1
      }
    },
    drawInFront: (outline, appear) => face(outline.centreX, outline.centreY - 4 * outline.scale, 11 * outline.scale * appear(1))
  },
  {
    name: 'flower',
    fits: outline => outline.isBlob && outline.aspect < 1.9 && outline.bottom < height - 90 * unit,
    drawBehind: (outline, appear, colours) => {
      const scale = outline.scale
      segment(
        '#4bb35f',
        9 * scale * Math.max(0.1, appear(0)),
        outline.centreX,
        outline.centreY,
        outline.centreX + 6 * scale,
        outline.bottom + 80 * scale
      )
      at(outline.centreX + 4 * scale, outline.bottom + 56 * scale, -0.5, scale * appear(1), () => oval('#5ccf74', 18, 0, 19, 8))
      at(outline.centreX + 4 * scale, outline.bottom + 62 * scale, 0.5, scale * appear(1), () => oval('#5ccf74', -18, 0, 19, 8))
      for (let i = 0; i < 9; i++) {
        const angle = (i * fullTurn) / 9 + 0.2
        const edge = outline.edge(angle)
        at(...edge, angle + Math.sin(now * 2 + i) * 0.06 * motion, scale * appear(i / 4), () => oval(colours[1], 10, 0, 19, 13))
      }
    },
    drawInFront: (outline, appear) => face(outline.centreX, outline.centreY - 5 * outline.scale, 10 * outline.scale * appear(2))
  },
  {
    name: 'beetle',
    fits: outline => outline.isBlob && outline.aspect < 2,
    drawBehind: (outline, appear) => {
      for (const s of [-1, 1]) {
        for (let i = -1; i < 2; i++) {
          const edge = outline.edge((s > 0 ? 0 : Math.PI) + s * i * 0.6)
          at(...edge, Math.sin(now * 7 + i * 2 + s) * 0.14 * motion, outline.scale * appear(i + 1), () =>
            segment('#fff', 6, 0, 0, s * 16, i * 6 - 4, s * 24, i * 8 + 10)
          )
        }
      }
      const topEdge = outline.edge(-Math.PI / 2)
      for (const s of [-1, 1]) {
        at(...topEdge, 0, outline.scale * appear(2), () => {
          segment('#fff', 4, s * 5, 2, s * 14, -20)
          oval('#fff', s * 14, -21, 5)
        })
      }
    },
    drawInFront: (outline, appear, colours) => {
      const scale = outline.scale
      for (const [x, y] of [
        [-0.5, 0.2],
        [0.5, 0.25],
        [-0.2, 0.62],
        [0.3, 0.7],
        [0, 0.12]
      ]) {
        const edge = outline.edge(Math.atan2(y * outline.high, x * outline.wide))
        at(
          outline.centreX + (edge[0] - outline.centreX) * 0.62,
          outline.centreY + (edge[1] - outline.centreY) * 0.62,
          0,
          scale * appear(1),
          () => oval(colours[1], 0, 0, 9)
        )
      }
      face(outline.centreX, outline.centreY - 20 * scale, 9 * scale * appear(2))
    }
  },
  {
    name: 'cat',
    fits: outline => outline.isBlob && outline.aspect < 2,
    drawBehind: (outline, appear, colours) => {
      for (const s of [-1, 1]) {
        const edge = outline.edge(-Math.PI / 2 + s * 0.62)
        at(...edge, s * 0.35, outline.scale * appear(0), () => {
          polygon(colours[1], -15, 10, 15, 10, s * 3, -26)
          polygon('#ffd6e0', -6, 6, 6, 6, s * 2, -12)
        })
      }
      const edge = outline.edge(0.7)
      at(...edge, Math.sin(now * 3) * 0.2 * motion, outline.scale * appear(1), () => {
        context.beginPath()
        context.moveTo(-6, 0)
        context.bezierCurveTo(40, 14, 20, -34, 46, -40)
        context.strokeStyle = colours[1]
        context.lineWidth = 11
        context.lineCap = 'round'
        context.stroke()
      })
    },
    drawInFront: (outline, appear) => {
      const scale = outline.scale
      eye(outline.centreX - 16 * scale, outline.centreY - 8 * scale, 10 * scale * appear(1))
      eye(outline.centreX + 16 * scale, outline.centreY - 8 * scale, 10 * scale * appear(1))
      at(outline.centreX, outline.centreY + 8 * scale, 0, scale * appear(2), () => {
        polygon('#ff8fab', -4, -3, 4, -3, 0, 2)
        smile(-5, 3, 5)
        smile(5, 3, 5)
        for (const s of [-1, 1]) {
          for (const r of [-4, 4]) {
            segment('#fff', 2.5, s * 16, 2 + r * 0.4, s * 38, r * 2)
          }
        }
      })
    }
  },
  {
    name: 'ufo',
    fits: outline => outline.isBlob && outline.aspect > 1.3,
    drawBehind: (outline, appear) => {
      const scale = outline.scale
      const topEdge = outline.edge(-Math.PI / 2)
      const bottomEdge = outline.edge(Math.PI / 2)
      context.globalAlpha = 0.28 * appear(3) * (1 + 0.3 * Math.sin(now * 3))
      polygon(
        '#fff7ae',
        bottomEdge[0] - 14 * scale,
        bottomEdge[1] - 6,
        bottomEdge[0] + 14 * scale,
        bottomEdge[1] - 6,
        bottomEdge[0] + 42 * scale,
        bottomEdge[1] + 80 * scale,
        bottomEdge[0] - 42 * scale,
        bottomEdge[1] + 80 * scale
      )
      context.globalAlpha = 1
      at(topEdge[0], topEdge[1] + 8 * scale, 0, scale * appear(0), () => {
        oval('#c5f6fa', 0, -6, 30, 32)
        oval('#8ce99a', 0, -6, 15, 17)
        eye(-6, -9, 6)
        eye(6, -9, 6)
        smile(0, -3, 5)
      })
    },
    drawInFront: (outline, appear) => {
      for (let i = 0; i < 5; i++) {
        const x = outline.left + outline.wide * (0.18 + 0.16 * i)
        oval(
          ((now * 3 + i) | 0) % 5 === 0 ? '#fff' : '#ffffff77',
          x,
          outline.centreY + 4 * outline.scale,
          6 * outline.scale * appear(i / 3)
        )
      }
    }
  },
  {
    name: 'iceCream',
    fits: outline => outline.isBlob && outline.aspect < 1.6,
    drawBehind: (outline, appear) => {
      const scale = outline.scale
      const leftEdge = outline.edge(Math.PI * 0.8)
      const rightEdge = outline.edge(Math.PI * 0.2)
      const y = Math.max(leftEdge[1], rightEdge[1])
      at(outline.centreX, y, 0, appear(0), () => {
        const half = (rightEdge[0] - leftEdge[0]) / 2
        polygon('#e8a04c', -half, 0, half, 0, 0, 95 * scale)
        context.save()
        context.beginPath()
        context.moveTo(-half, 0)
        context.lineTo(half, 0)
        context.lineTo(0, 95 * scale)
        context.clip()
        for (let i = -6; i < 7; i++) {
          segment('#b86f1f', 3, i * 18 * scale, 0, i * 18 * scale + 60 * scale, 95 * scale)
          segment('#b86f1f', 3, i * 18 * scale, 0, i * 18 * scale - 60 * scale, 95 * scale)
        }
        context.restore()
      })
    },
    drawInFront: (outline, appear) => {
      const topEdge = outline.edge(-Math.PI / 2)
      at(...topEdge, 0, outline.scale * appear(1), () => {
        segment('#2f8f46', 4, 0, -10, 9, -28)
        oval('#e03131', 0, -6, 12)
        oval('#ffa8a8', -4, -10, 3)
      })
      face(outline.centreX, outline.centreY - 6 * outline.scale, 10 * outline.scale * appear(2))
    }
  },
  {
    name: 'turtle',
    fits: outline => outline.isBlob && outline.aspect > 0.95,
    drawBehind: (outline, appear) => {
      const scale = outline.scale
      const edge = outline.edge(0.05)
      for (const r of [0.55, 0.95, Math.PI - 0.95, Math.PI - 0.55]) {
        const spot = outline.edge(r)
        at(spot[0], spot[1] - 2, Math.sin(now * 4 + r * 3) * 0.2 * motion, scale * appear(0), () => oval('#8ce99a', 0, 6, 10, 16))
      }
      at(...outline.edge(Math.PI - 0.15), 0, scale * appear(1), () => polygon('#8ce99a', 4, -6, 4, 6, -20, 4))
      at(edge[0] + 12 * scale, edge[1] - 8 * scale, 0, scale * appear(1), () => {
        oval('#8ce99a', 4, 0, 23, 19)
        eye(9, -6, 7)
        smile(12, 2, 6)
      })
    },
    drawInFront: (outline, appear, colours) => {
      for (const [x, y] of [
        [0, -0.1],
        [-0.55, 0.05],
        [0.55, 0.05],
        [-0.25, -0.55],
        [0.25, -0.55],
        [-0.25, 0.5],
        [0.25, 0.5]
      ]) {
        at(outline.centreX + x * outline.wide * 0.42, outline.centreY + y * outline.high * 0.42, 0, outline.scale * appear(2), () =>
          oval(colours[1], 0, 0, 11, 9)
        )
      }
    }
  },
  {
    name: 'lollipop',
    fits: outline => outline.isBlob && outline.spin > 1.3 && outline.bottom < height - 90 * unit,
    drawBehind: (outline, appear) =>
      segment(
        '#fff',
        11 * outline.scale * Math.max(0.1, appear(0)),
        outline.centreX,
        outline.centreY,
        outline.centreX,
        outline.bottom + 88 * outline.scale
      ),
    drawInFront: (outline, appear) => face(outline.centreX, outline.centreY - 4 * outline.scale, 10 * outline.scale * appear(2))
  },
  {
    name: 'snake',
    fits: outline => !outline.isBlob,
    drawBehind: (outline, appear, colours) => {
      stroke(outline.path, colours[1], 34 * outline.lineScale)
      stroke(outline.path, colours[0], 24 * outline.lineScale)
    },
    drawInFront: (outline, appear, colours) => {
      const count = outline.points.length
      for (let i = 10; i < count - 10; i += 9) {
        at(...outline.points[i], 0, outline.lineScale * appear((i / count) * 3), () => oval(colours[1], 0, 0, 5))
      }
      const end = outline.points[count - 1]
      const b = outline.points[Math.max(0, count - 8)]
      const angle = Math.atan2(end[1] - b[1], end[0] - b[0])
      at(...end, angle, outline.lineScale * 1.25 * appear(1), () => {
        const flame = now % 1.6 < 0.5 ? 1 : 0.3
        segment('#e03131', 4, 20, 0, 20 + 16 * flame, 0)
        if (flame === 1) {
          segment('#e03131', 4, 36, 0, 43, -6)
          segment('#e03131', 4, 36, 0, 43, 6)
        }
        oval(colours[1], 4, 0, 25, 20)
        oval(colours[0], 4, 0, 21, 16)
        eye(7, -9, 7)
        eye(7, 9, 7)
      })
    },
    isLine: true
  },
  {
    name: 'caterpillar',
    fits: outline => !outline.isBlob,
    drawBehind: (outline, appear, colours) => {
      const count = outline.points.length
      const s = Math.max(4, 5.4 * outline.lineScale) | 0
      for (let i = 0, kind = 0; i < count - 3; i += s, kind++) {
        at(
          outline.points[i][0],
          outline.points[i][1] + Math.sin(now * 5 + kind) * 3 * motion,
          0,
          outline.lineScale * appear((i / count) * 3),
          () => {
            segment('#fff', 5, -7, 12, -9, 24)
            segment('#fff', 5, 7, 12, 9, 24)
            oval(kind % 2 ? colours[0] : colours[1], 0, 0, 18)
          }
        )
      }
    },
    drawInFront: (outline, appear, colours) => {
      const end = outline.points.at(-1)!
      at(end[0], end[1] - 4, 0, outline.lineScale * 1.3 * appear(2), () => {
        for (const s of [-1, 1]) {
          segment('#fff', 4, s * 7, -14, s * 14, -32)
          oval(colours[1], s * 14, -33, 5)
        }
        oval(colours[0], 0, 0, 22)
        face(0, -4, 7)
      })
    },
    isLine: true
  },
  {
    name: 'dragon',
    fits: outline => !outline.isBlob,
    drawBehind: (outline, appear, colours) => {
      const count = outline.points.length
      const s = 9
      for (let i = 6; i < count - 8; i += s) {
        const p = outline.points[i]
        const figure = outline.points[Math.min(count - 1, i + 3)]
        const angle = Math.atan2(figure[1] - p[1], figure[0] - p[0])
        const d = Math.cos(angle) >= 0 ? -1 : 1
        at(...p, angle, outline.lineScale * appear((i / count) * 3), () => polygon(colours[1], -13, d * 8, 13, d * 8, 0, d * 32))
      }
      stroke(outline.path, colours[0], 26 * outline.lineScale)
    },
    drawInFront: (outline, appear, colours) => {
      const count = outline.points.length
      const end = outline.points[count - 1]
      const b = outline.points[Math.max(0, count - 8)]
      const angle = Math.atan2(end[1] - b[1], end[0] - b[0])
      const mirror = Math.cos(angle) >= 0 ? 1 : -1
      context.save()
      context.translate(...end)
      context.rotate(angle)
      const size = outline.lineScale * 1.25 * appear(1)
      context.scale(size, size * mirror)
      const flame = Math.max(0, Math.sin(now * 2)) * appear(3)
      if (flame > 0.05) {
        polygon('#ff922b', 34, -8, 34, 8, 34 + 58 * flame, 0)
        polygon('#ffe066', 34, -4, 34, 4, 34 + 32 * flame, 0)
      }
      polygon(colours[1], -8, -14, -20, -34, 4, -18)
      oval(colours[0], 6, 0, 30, 19)
      eye(4, -9, 8)
      oval(ink, 28, -5, 2.5)
      smile(20, 2, 8)
      context.restore()
    },
    isLine: true
  },
  {
    name: 'lights',
    fits: outline => !outline.isBlob && outline.aspect > 0.7,
    drawBehind: () => {},
    drawInFront: (outline, appear) => {
      stroke(outline.path, '#fff', 5 * outline.lineScale)
      const count = outline.points.length
      const s = Math.max(8, 10 * outline.lineScale) | 0
      for (let i = 4, kind = 0; i < count - 2; i += s, kind++) {
        const on = ((now * 2 + kind) | 0) % 3 === 0
        const pair = palette[kind % 7][0]
        at(
          outline.points[i][0],
          outline.points[i][1],
          Math.sin(now * 2 + kind) * 0.14 * motion,
          outline.lineScale * appear((i / count) * 3),
          () => {
            if (on) {
              oval(pair + '55', 0, 20, 22)
            }
            box('#fff', -5, 0, 10, 8, 2)
            oval(pair, 0, 20, 10, 13)
            oval('#ffffffaa', -3, 16, 3, 4)
          }
        )
      }
    },
    isLine: true
  },
  {
    name: 'flower',
    fits: outline => !outline.isBlob && outline.aspect < 1.3,
    drawBehind: (outline, appear) => {
      stroke(outline.path, '#4bb35f', 9 * outline.lineScale)
      const up = outline.points[0][1] < outline.points.at(-1)![1] ? 0 : 1
      const count = outline.points.length
      for (const t of [0.35, 0.55]) {
        const figure = outline.points[((up ? 1 - t : t) * count * 0.95) | 0] || outline.points[0]
        for (const s of [-1, 1]) {
          at(...figure, s * -0.5, outline.lineScale * appear(1), () => oval('#5ccf74', s * 20, 0, 20, 8))
        }
      }
    },
    drawInFront: (outline, appear, colours) => {
      const end = outline.points[0][1] < outline.points.at(-1)![1] ? outline.points[0] : outline.points.at(-1)!
      at(...end, Math.sin(now * 1.7) * 0.08 * motion, outline.lineScale * 1.4 * appear(2), () => {
        for (let i = 0; i < 8; i++) {
          oval(colours[0], Math.cos((i * Math.PI) / 4) * 24, Math.sin((i * Math.PI) / 4) * 24, 14)
        }
        oval(colours[1], 0, 0, 18)
        face(0, -3, 6)
      })
    },
    isLine: true
  },
  {
    name: 'kite',
    fits: outline => !outline.isBlob && outline.aspect < 2,
    drawBehind: (outline, appear) => stroke(outline.path, '#fff', 4 * outline.lineScale),
    drawInFront: (outline, appear, colours) => {
      const f = outline.points[0][1] < outline.points.at(-1)![1]
      const end = f ? outline.points[0] : outline.points.at(-1)!
      const count = outline.points.length
      at(...end, Math.sin(now * 2) * 0.12 * motion, outline.lineScale * 1.5 * appear(1), () => {
        polygon(colours[0], 0, -62, 30, -26, 0, 6, -30, -26)
        polygon(colours[1], 0, -62, 30, -26, 0, -26)
        polygon(colours[1], 0, 6, -30, -26, 0, -26)
        face(0, -30, 6)
      })
      for (const t of [0.25, 0.45, 0.65]) {
        const figure = outline.points[((f ? t : 1 - t) * count) | 0]
        at(...figure, Math.sin(now * 4 + t * 9) * 0.4 * motion, outline.lineScale * appear(2), () => {
          polygon(colours[0], 0, 0, -13, -7, -13, 7)
          polygon(colours[0], 0, 0, 13, -7, 13, 7)
        })
      }
    },
    isLine: true
  },
  {
    name: 'boat',
    fits: outline => outline.isCup,
    drawBehind: (outline, appear, colours) => {
      const scale = outline.scale
      const t = Math.min(outline.points[0][1], outline.points.at(-1)![1])
      at(outline.centreX, t + 4, Math.sin(now * 2) * 0.04 * motion, scale * appear(1), () => {
        segment('#fff', 6, 0, 10, 0, -92)
        polygon(colours[0], 8, -86, 8, -12, 56, -12)
        polygon('#fff', -8, -70, -8, -12, -40, -12)
      })
      context.globalAlpha = Math.min(1, appear(0))
      context.fillStyle = colours[1]
      context.fill(curve(outline.points, true))
      context.globalAlpha = 1
    },
    drawInFront: (outline, appear) => {
      const scale = outline.scale
      face(outline.centreX, outline.centreY + outline.high * 0.08, Math.min(9 * scale, outline.high * 0.16) * appear(2))
      context.beginPath()
      const y = outline.bottom - 4 * scale
      for (let x = -40; x <= outline.wide + 40; x += 6) {
        const Y = y + Math.sin(x / 16 + now * 3) * 5 * scale
        if (x > -40) {
          context.lineTo(outline.left + x, Y)
        } else {
          context.moveTo(outline.left + x, Y)
        }
      }
      context.strokeStyle = '#74c0fc'
      context.lineWidth = 11 * scale * Math.max(0.05, appear(0))
      context.stroke()
    },
    isLine: true
  },
  {
    name: 'umbrella',
    fits: outline => outline.isArch,
    drawBehind: (outline, appear, colours) => {
      const scale = outline.scale
      const b = Math.max(outline.points[0][1], outline.points.at(-1)![1])
      context.beginPath()
      context.moveTo(outline.centreX, outline.top)
      context.lineTo(outline.centreX, b + 66 * scale)
      context.arc(outline.centreX + 13 * scale, b + 66 * scale, 13 * scale, Math.PI, 0, true)
      context.strokeStyle = '#fff'
      context.lineWidth = 7 * scale * Math.max(0.05, appear(0))
      context.lineCap = 'round'
      context.stroke()
      context.globalAlpha = Math.min(1, appear(0))
      context.fillStyle = colours[0]
      context.fill(curve(outline.points, true))
      context.globalAlpha = 1
      for (let i = 0; i < 7; i++) {
        const share = (now * 0.8 + i * 0.29) % 1
        context.globalAlpha = 1 - share
        oval('#a5d8ff', outline.left + outline.wide * (i / 6), outline.top - 60 * scale + share * 50 * scale, 4 * scale, 7 * scale)
        context.globalAlpha = 1
      }
    },
    drawInFront: (outline, appear) => face(outline.centreX, outline.centreY, Math.min(9 * outline.scale, outline.high * 0.16) * appear(2)),
    isLine: true
  },
  {
    name: 'monster',
    fits: outline => outline.isBlob,
    drawBehind: (outline, appear, colours, figure) => {
      const traits = figure.traits
      const scale = outline.scale
      const count = 2 + ((traits[0] * 3) | 0)
      if (growsOwn(figure, 'legs')) {
        legs(outline, appear, count, colours[1], 16 + traits[1] * 22, 0.3 + count * 0.14)
      }
      if (figure.monster) {
        drawOwnPartsBehind(figure.monster, outline, colours)
      }
      if (traits[2] > 0.35) {
        for (const s of [-1, 1]) {
          const edge = outline.edge(s > 0 ? -0.15 : Math.PI + 0.15)
          at(...edge, s * (Math.sin(now * (3 + traits[3] * 4)) * 0.4 * motion - 0.3), scale * appear(1), () => {
            segment(colours[1], 9, -s * 5, 0, s * 26, traits[3] > 0.5 ? -14 : 12)
            oval(colours[1], s * 29, traits[3] > 0.5 ? -16 : 14, 9)
          })
        }
      }
      const jump = (traits[4] * 5) | 0
      if (growsOwn(figure, 'hair')) {
        for (const s of jump === 2 ? [0] : [-1, 1]) {
          const edge = outline.edge(-Math.PI / 2 + s * 0.42)
          at(...edge, s * 0.3, scale * appear(2), () => {
            if (jump === 0) {
              polygon('#fff3b0', -9, 6, 9, 6, s * 4, -26)
            } else if (jump === 1) {
              segment(colours[1], 5, 0, 4, s * 6, -22)
              oval(colours[1], s * 6, -26, 8)
            } else if (jump === 2) {
              for (let i = -2; i < 3; i++) {
                segment(colours[1], 6, i * 5, 5, i * 11 + Math.sin(now * 3 + i) * 3 * motion, -26 + Math.abs(i) * 5)
              }
            } else if (jump === 3) {
              oval(colours[1], 0, -8, 14, 17, s * 0.3)
            } else {
              context.beginPath()
              context.arc(s * 8, -4, 16, Math.PI, Math.PI * (s > 0 ? 1.9 : 1.1), s < 0)
              context.strokeStyle = '#fff3b0'
              context.lineWidth = 8
              context.stroke()
            }
          })
        }
      }
    },
    drawInFront: (outline, appear, colours, figure) => {
      const traits = figure.traits
      const scale = outline.scale
      const count = 1 + ((traits[5] * 4) | 0)
      const R = [19, 13, 10, 9][count - 1] * scale * (0.85 + traits[6] * 0.4)
      if (figure.monster) {
        drawOwnPartsInFront(figure.monster, outline)
      }
      if (growsOwn(figure, 'eyes')) {
        for (let i = 0; i < count; i++) {
          eye(
            outline.centreX + (i - (count - 1) / 2) * R * 2.25,
            outline.centreY -
              14 * scale +
              (count > 2 ? Math.abs(i - (count - 1) / 2) * 7 * scale : 0) +
              (count === 2 ? (traits[7] - 0.5) * 9 * scale * (i ? 1 : -1) : 0),
            R * (count === 2 && traits[7] > 0.6 && i ? 0.7 : 1) * appear(1)
          )
        }
      }
      if (growsOwn(figure, 'smile')) {
        at(outline.centreX, outline.centreY + 16 * scale, 0, scale * appear(2), () => {
          const size = (traits[8] * 5) | 0
          const half = 15 + traits[9] * 13
          if (size === 0) {
            context.beginPath()
            context.moveTo(-half, -3)
            context.quadraticCurveTo(0, 20, half, -3)
            context.closePath()
            context.fillStyle = ink
            context.fill()
            polygon('#fff', -half * 0.5, -1, -half * 0.5 + 7, -1, -half * 0.5 + 3.5, 6)
            polygon('#fff', half * 0.5 - 7, -1, half * 0.5, -1, half * 0.5 - 3.5, 6)
          } else if (size === 1) {
            smile(0, -6, half * 0.7)
            oval('#ff6b81', half * 0.25, 8 + Math.sin(now * 5) * 2 * motion, 6, 8)
          } else if (size === 2) {
            oval(ink, 0, 3, 8 + Math.sin(now * 2) * 2 * motion, 10)
          } else if (size === 3) {
            segment(ink, 4, -half, 0, -half * 0.6, 6, -half * 0.2, 0, half * 0.2, 6, half * 0.6, 0, half, 6)
          } else {
            box('#fff', -half, -3, half * 2, 12, 5)
            for (let i = 1; i < 5; i++) {
              segment(ink, 1.6, -half + i * half * 0.4, -3, -half + i * half * 0.4, 9)
            }
            segment(ink, 2.5, -half, -3, half, -3)
          }
        })
      }
    }
  },
  {
    name: 'owl',
    fits: outline => outline.isBlob && outline.aspect < 1.5,
    drawBehind: (outline, appear, colours) => {
      legs(outline, appear, 2, '#ff9f1c', 14, 0.3)
      for (const s of [-1, 1]) {
        at(...outline.edge(-Math.PI / 2 + s * 0.6), s * 0.4, outline.scale * appear(0), () => polygon(colours[1], -9, 8, 9, 8, s * 4, -22))
        at(...outline.edge(s > 0 ? 0.2 : Math.PI - 0.2), s * Math.sin(now * 4) * 0.15 * motion, outline.scale * appear(1), () =>
          oval(colours[1], 0, 6, 13, 27)
        )
      }
    },
    drawInFront: (outline, appear, colours) => {
      const scale = outline.scale
      for (const s of [-1, 1]) {
        oval('#ffffffaa', outline.centreX + s * 17 * scale, outline.centreY - 10 * scale, 19 * scale * appear(1))
        eye(outline.centreX + s * 17 * scale, outline.centreY - 10 * scale, 13 * scale * appear(2))
      }
      at(outline.centreX, outline.centreY + 4 * scale, 0, scale * appear(2), () => polygon('#ff9f1c', -6, -3, 6, -3, 0, 10))
      for (let i = 0; i < 5; i++) {
        at(outline.centreX + ((i % 3) - 1) * 18 * scale, outline.centreY + (26 + ((i / 3) | 0) * 13) * scale, 0, scale * appear(3), () => {
          context.beginPath()
          context.arc(0, 0, 7, 0, Math.PI)
          context.strokeStyle = colours[1]
          context.lineWidth = 3.5
          context.stroke()
        })
      }
    }
  },
  {
    name: 'crab',
    fits: outline => outline.isBlob && outline.aspect > 0.8,
    drawBehind: (outline, appear, colours) => {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          at(...outline.edge(Math.PI / 2 - s * (0.55 + i * 0.28)), 0, outline.scale * appear(1), () =>
            segment(
              colours[1],
              7,
              0,
              -2,
              s * (12 + i * 4),
              8 - i * 3 + Math.sin(now * 8 + i * 2) * 3 * motion,
              s * (16 + i * 6),
              20 - i * 3
            )
          )
        }
        at(...outline.edge(s > 0 ? -0.35 : Math.PI + 0.35), s * (Math.sin(now * 3) * 0.25 * motion), outline.scale * appear(2), () => {
          segment(colours[1], 8, -s * 4, 0, s * 20, -20)
          const o = 0.35 + Math.abs(Math.sin(now * 4)) * 0.35
          context.beginPath()
          context.moveTo(s * 22, -30)
          context.arc(s * 22, -32, 17, -Math.PI / 2 + o, -Math.PI / 2 - o + fullTurn)
          context.closePath()
          context.fillStyle = colours[1]
          context.fill()
        })
        at(...outline.edge(-Math.PI / 2 + s * 0.3), 0, outline.scale * appear(1), () => {
          segment(colours[1], 5, 0, 4, 0, -18)
          eye(0, -24, 10)
        })
      }
    },
    drawInFront: (outline, appear) => smile(outline.centreX, outline.centreY - 4 * outline.scale, 13 * outline.scale * appear(2))
  },
  {
    name: 'teapot',
    fits: outline => outline.isBlob && outline.aspect > 0.6 && outline.aspect < 1.9,
    drawBehind: (outline, appear, colours) => {
      const scale = outline.scale
      at(...outline.edge(0.05), 0, scale * appear(0), () => {
        context.beginPath()
        context.moveTo(-8, 14)
        context.quadraticCurveTo(22, 10, 30, -26)
        context.lineTo(42, -22)
        context.quadraticCurveTo(36, 30, -8, 34)
        context.fillStyle = colours[1]
        context.fill()
        for (let i = 0; i < 3; i++) {
          const share = (now * 0.6 + i / 3) % 1
          context.globalAlpha = (1 - share) * 0.7
          oval('#fff', 38 + Math.sin(share * 6 + i) * 6, -34 - share * 50, 5 + share * 9)
          context.globalAlpha = 1
        }
      })
      at(...outline.edge(Math.PI), 0, scale * appear(1), () => {
        context.beginPath()
        context.arc(-4, 0, 24, Math.PI * 0.45, Math.PI * 1.55)
        context.strokeStyle = colours[1]
        context.lineWidth = 10
        context.stroke()
      })
      at(...outline.edge(-Math.PI / 2), 0, scale * appear(1), () => {
        box(colours[1], -24, -6, 48, 12, 6)
        oval(colours[1], 0, -13, 8)
      })
    },
    drawInFront: (outline, appear) => face(outline.centreX, outline.centreY - 6 * outline.scale, 11 * outline.scale * appear(2))
  },
  {
    name: 'toadstool',
    fits: outline => outline.isBlob && outline.aspect > 0.85 && outline.bottom < height - 70 * unit,
    drawBehind: (outline, appear) => {
      const scale = outline.scale
      context.globalAlpha = Math.min(1, appear(0))
      context.beginPath()
      context.moveTo(outline.centreX - 20 * scale, outline.bottom - 14 * scale)
      context.quadraticCurveTo(
        outline.centreX - 18 * scale,
        outline.bottom + 36 * scale,
        outline.centreX - 32 * scale,
        outline.bottom + 64 * scale
      )
      context.quadraticCurveTo(outline.centreX, outline.bottom + 78 * scale, outline.centreX + 32 * scale, outline.bottom + 64 * scale)
      context.quadraticCurveTo(
        outline.centreX + 18 * scale,
        outline.bottom + 36 * scale,
        outline.centreX + 20 * scale,
        outline.bottom - 14 * scale
      )
      context.closePath()
      context.fillStyle = '#fff1d6'
      context.fill()
      context.globalAlpha = 1
      face(outline.centreX, outline.bottom + 24 * scale, 7 * scale * appear(2))
    },
    drawInFront: (outline, appear) => {
      for (const [x, y, z] of [
        [-0.5, 0.1, 9],
        [0.1, -0.45, 11],
        [0.55, 0.15, 8],
        [-0.1, 0.35, 7]
      ]) {
        oval(
          '#ffffffd0',
          outline.centreX + x * outline.wide * 0.42,
          outline.centreY + y * outline.high * 0.42,
          z * outline.scale * appear(1)
        )
      }
    }
  },
  {
    name: 'elephant',
    fits: outline => outline.isBlob && outline.aspect < 1.8 && outline.aspect > 0.6,
    drawBehind: (outline, appear, colours) => {
      for (const s of [-1, 1]) {
        at(...outline.edge(s > 0 ? -0.2 : Math.PI + 0.2), s * (Math.sin(now * 3) * 0.16 * motion), outline.scale * appear(0), () => {
          oval(colours[1], s * 14, 4, 28, 34)
          oval('#ffd0dc', s * 14, 6, 17, 22)
        })
      }
    },
    drawInFront: (outline, appear, colours) => {
      const scale = outline.scale
      const half = Math.sin(now * 2.4) * 14 * motion
      eye(outline.centreX - 20 * scale, outline.centreY - 14 * scale, 9 * scale * appear(1))
      eye(outline.centreX + 20 * scale, outline.centreY - 14 * scale, 9 * scale * appear(1))
      at(outline.centreX, outline.centreY + 2 * scale, 0, scale * appear(1), () => {
        context.beginPath()
        context.moveTo(0, 0)
        context.bezierCurveTo(-2, 30, 4, 44, half * 0.6, 58)
        context.quadraticCurveTo(half, 74, half + 20, 66)
        context.strokeStyle = colours[1]
        context.lineWidth = 17
        context.lineCap = 'round'
        context.stroke()
        for (const s of [-1, 1]) {
          polygon('#fff', s * 12, 8, s * 20, 6, s * 22, 28)
        }
      })
    }
  },
  {
    name: 'submarine',
    fits: outline => outline.isBlob && outline.aspect > 1.1,
    drawBehind: (outline, appear, colours) => {
      const scale = outline.scale
      const topEdge = outline.edge(-Math.PI / 2)
      const edge = outline.edge(Math.PI)
      at(topEdge[0], topEdge[1], 0, scale * appear(0), () => {
        box(colours[1], -20, -24, 40, 30, 7)
        segment(colours[1], 7, 6, -22, 6, -48, 22, -48)
        oval('#a5e3ff', 24, -48, 5)
      })
      at(...edge, 0, scale * appear(1), () => {
        const size = Math.sin(now * 14) * 18 * motion
        segment('#ffd23f', 9, -8, -size, -8, size)
        oval(colours[1], -4, 0, 7)
      })
      for (let i = 0; i < 4; i++) {
        const figure = (now * 0.6 + i / 4) % 1
        context.globalAlpha = (1 - figure) * 0.8
        oval('#ffffff', edge[0] - (20 + figure * 30) * scale, edge[1] - figure * 60 * scale, (3 + i) * scale)
        context.globalAlpha = 1
      }
    },
    drawInFront: (outline, appear) => {
      const scale = outline.scale
      for (const x of [-34, 0, 34]) {
        at(outline.centreX + x * scale, outline.centreY - 2 * scale, 0, scale * appear(1), () => {
          oval('#fff', 0, 0, 14)
          oval('#a5e3ff', 0, 0, 10)
        })
        if (!x) {
          eye(outline.centreX - 4 * scale, outline.centreY - 3 * scale, 4 * scale)
          eye(outline.centreX + 5 * scale, outline.centreY - 3 * scale, 4 * scale)
        }
      }
    }
  },
  {
    name: 'train',
    fits: outline => !outline.isBlob && outline.length > 190 * unit,
    drawBehind: (outline, appear) => {
      stroke(outline.path, '#5d4a7a', 9 * outline.lineScale)
      context.setLineDash([3 * outline.lineScale, 13 * outline.lineScale])
      stroke(outline.path, '#fff', 15 * outline.lineScale)
      context.setLineDash([])
    },
    drawInFront: (outline, appear, colours) => {
      const size = outline.lineScale * 0.95
      const length = outline.length
      const gap = 46 * size
      const count = clamp((length / gap / 2.2) | 0, 1, 5)
      const span = Math.max(1, length - gap * count)
      const x = (now * 60 * size * motion + outline.centreX) % (span * 2)
      const back = x > span
      const s = back ? span * 2 - x : x
      for (let i = count; i >= 0; i--) {
        const place = pointAlong(outline, s + gap * (back ? i : count - i) + 4)
        const end = i === 0
        at(place.x, place.y, place.angle, size * appear(1), () => {
          context.scale(place.facing * (back ? -1 : 1), 1)
          if (end) {
            box(colours[1], -20, -34, 20, 30, 4)
            box(colours[0], -20, -24, 42, 20, 5)
            box(colours[1], 8, -38, 8, 16, 2)
            box('#d8f7ff', -16, -30, 12, 11, 3)
            eye(14, -17, 5)
            const share = (now * 1.4) % 1
            context.globalAlpha = 1 - share
            oval('#fff', 12 - share * 16, -42 - share * 26, 5 + share * 8)
            context.globalAlpha = 1
          } else {
            const pair = palette[((i * 3 + outline.centreX) | 0) % 8]
            box(pair[0], -20, -24, 40, 20, 5)
            box(pair[1], -20, -11, 40, 7, 2)
            eye(-6, -29, 5)
            eye(6, -29, 5)
          }
          wheel(-11, -3, 6, now * 6)
          wheel(11, -3, 6, now * 6)
        })
      }
    },
    isLine: true
  },
  {
    name: 'washing',
    fits: outline => !outline.isBlob && outline.aspect > 0.9,
    drawBehind: (outline, appear) => stroke(outline.path, '#fff', 4 * outline.lineScale),
    drawInFront: (outline, appear) => {
      const count = Math.max(2, (outline.length / (58 * outline.lineScale)) | 0)
      for (let i = 0; i < count; i++) {
        const place = pointAlong(outline, (outline.length * (i + 0.5)) / count)
        const pair = palette[((i * 5 + outline.centreX) | 0) % 8]
        at(place.x, place.y, Math.sin(now * 2.2 + i) * 0.16 * motion, outline.lineScale * appear(i / 2), () => {
          const kind = (i + (outline.centreY | 0)) % 4
          if (kind === 0) {
            polygon(pair[0], -13, 4, 13, 4, 24, 16, 17, 23, 12, 19, 12, 42, -12, 42, -12, 19, -17, 23, -24, 16)
            oval(pair[1], 0, 26, 6)
          } else if (kind === 1) {
            box(pair[0], -13, 2, 26, 14, 3)
            box(pair[0], -13, 12, 11, 32, 3)
            box(pair[0], 2, 12, 11, 32, 3)
          } else if (kind === 2) {
            box(pair[0], -7, 2, 14, 28, 4)
            box(pair[0], -7, 22, 24, 13, 6)
            box(pair[1], -7, 2, 14, 7, 3)
          } else {
            polygon(pair[0], -8, 4, 8, 4, 20, 40, -20, 40)
            segment(pair[1], 3, -15, 33, 15, 33)
          }
          for (const x of [-9, 9]) {
            box('#ffe08a', x - 2, -5, 4, 11, 1)
          }
        })
      }
    },
    isLine: true
  },
  {
    name: 'birdsOnWire',
    fits: outline => !outline.isBlob && outline.aspect > 0.8,
    drawBehind: (outline, appear) => stroke(outline.path, '#d6e4e5', 5 * outline.lineScale),
    drawInFront: (outline, appear) => {
      const count = Math.max(2, (outline.length / (62 * outline.lineScale)) | 0)
      for (let i = 0; i < count; i++) {
        const place = pointAlong(outline, (outline.length * (i + 0.5)) / count)
        const pair = palette[((i * 3 + outline.centreY) | 0) % 8]
        const kind = Math.max(0, Math.sin(now * 1.6 + i * 2.1) - 0.8) * 70 * motion
        at(place.x, place.y - kind * outline.lineScale, 0, outline.lineScale * appear(i / 2), () => {
          for (const x of [-4, 4]) {
            segment('#ff9f1c', 3, x, -3, x, 3)
          }
          polygon(pair[1], -12, -18, -28, -24 - (kind ? 8 : 0), -24, -12)
          oval(pair[0], 0, -20, 16, 17)
          oval(pair[1], -5, -18, 8, 6 + (kind ? 6 : 0), 0.4)
          eye(5, -25, 5.5)
          polygon('#ff9f1c', 15, -25, 15, -18, 24, -21)
        })
      }
    },
    isLine: true
  },
  {
    name: 'plane',
    fits: outline => !outline.isBlob,
    drawBehind: (outline, appear) => {
      context.setLineDash([2, 15 * outline.lineScale])
      stroke(outline.path, '#ffffffcc', 7 * outline.lineScale)
      context.setLineDash([])
    },
    drawInFront: (outline, appear, colours) => {
      const place = pointAlong(outline, (now * 150 * outline.lineScale * motion + outline.length * 0.6) % outline.length, true)
      at(place.x, place.y, place.angle, outline.lineScale * 1.2 * appear(1), () => {
        context.scale(1, place.facing)
        polygon(colours[1], -34, -4, -46, -24, -34, -22, -24, -6)
        oval(colours[0], -4, 0, 38, 14)
        polygon(colours[1], -10, 3, 6, 3, -10, 28, -20, 28)
        box('#d8f7ff', 8, -10, 18, 10, 4)
        eye(13, -6, 4.4)
        eye(22, -5, 4.4)
        const size = Math.sin(now * 30) * 16
        segment('#fff', 4, 36, -size, 36, size)
      })
    },
    isLine: true
  },
  {
    name: 'ants',
    fits: outline => !outline.isBlob && outline.length > 170 * unit,
    drawBehind: (outline, appear) => stroke(outline.path, '#ffffff30', 14 * outline.lineScale),
    drawInFront: (outline, appear) => {
      const count = Math.max(3, (outline.length / (54 * outline.lineScale)) | 0)
      for (let i = 0; i < count; i++) {
        const place = pointAlong(outline, (now * 34 * outline.lineScale * motion + (outline.length * i) / count) % outline.length)
        at(place.x, place.y, place.angle, outline.lineScale * 0.95 * appear(i / 3), () => {
          context.scale(place.facing, 1)
          for (let kind = -1; kind < 2; kind++) {
            segment('#e8590c', 3, kind * 7, -8, kind * 9 + Math.sin(now * 12 + kind * 2 + i) * 4, 2)
          }
          oval('#e8590c', -13, -11, 9, 7)
          oval('#e8590c', 0, -10, 6, 5)
          oval('#e8590c', 12, -13, 8, 8)
          eye(14, -15, 3.8)
          segment('#e8590c', 2, 14, -20, 20, -28)
          if (i % 2 === 0) {
            const pair = palette[(i * 3) % 8]
            if (i % 4) {
              polygon(pair[0], -14, -22, 14, -22, 0, -44)
            } else {
              oval(pair[0], 0, -31, 12)
            }
          }
        })
      }
    },
    isLine: true
  },
  {
    name: 'rainbow',
    fits: outline => !outline.isBlob && !outline.isWavy,
    drawBehind: () => {},
    drawInFront: (outline, appear) => {
      const size = 7 * outline.lineScale
      context.save()
      for (let i = 0; i < 6; i++) {
        context.save()
        context.translate(0, (i - 2.5) * size)
        stroke(
          outline.path,
          ['#ff4d4d', '#ff9f1c', '#ffe14d', '#4ecb71', '#4dabf7', '#9775fa'][i],
          size * 1.15 * Math.max(0.05, appear(i / 4))
        )
        context.restore()
      }
      context.restore()
      for (const e of [outline.points[0], outline.points.at(-1)!]) {
        at(...e, 0, outline.lineScale * 1.1 * appear(2), () => {
          for (const [x, y, figure] of [
            [-20, 6, 16],
            [0, -6, 21],
            [20, 6, 16],
            [0, 10, 18]
          ]) {
            oval('#fff', x, y, figure)
          }
          eye(-7, -2, 5)
          eye(7, -2, 5)
          smile(0, 3, 5)
        })
      }
    },
    isLine: true
  },
  {
    name: 'fishingRod',
    fits: outline => !outline.isBlob && outline.aspect > 0.5 && !outline.isWavy,
    drawBehind: (outline, appear) => {
      const b = outline.points[0][1] > outline.points.at(-1)![1]
      const jump = b ? outline.points[0] : outline.points.at(-1)!
      stroke(outline.path, '#c77a2b', 10 * outline.lineScale)
      at(...jump, 0, outline.lineScale * appear(0), () => oval('#7a4413', 0, 0, 11))
    },
    drawInFront: (outline, appear, colours) => {
      const b = outline.points[0][1] > outline.points.at(-1)![1]
      const end = b ? outline.points.at(-1)! : outline.points[0]
      const drop = (84 + Math.sin(now * 2) * 14 * motion) * outline.lineScale
      const x = end[0] + Math.sin(now * 1.5) * 9 * outline.lineScale * motion
      segment('#fff', 2.5 * outline.lineScale, ...end, x, end[1] + drop)
      at(x, end[1] + drop, Math.sin(now * 9) * 0.16 * motion + Math.PI / 2, outline.lineScale * 1.25 * appear(1), () => {
        polygon(colours[1], 38, 0, 58, -15, 58, 15)
        oval(colours[0], 20, 0, 25, 16)
        context.save()
        context.rotate(-Math.PI / 2)
        eye(-7, 12, 6)
        eye(7, 12, 6)
        context.restore()
      })
    },
    isLine: true
  },
  {
    name: 'whaleOnWaves',
    fits: outline => !outline.isBlob && outline.aspect > 1.6,
    drawBehind: (outline, appear, colours) => {
      const size = outline.lineScale
      const s = (now * 42 * size * motion + outline.length * 0.3) % outline.length
      const place = pointAlong(outline, s)
      const jump = Math.abs(Math.sin(now * 2)) * 24 * motion
      at(place.x, place.y - (16 + jump) * size, (jump / 24 - 0.5) * -0.3, size * 1.3 * appear(1), () => {
        polygon(colours[1], -34, -2, -54, -20, -48, -2, -56, 10)
        context.beginPath()
        context.moveTo(-38, -2)
        context.quadraticCurveTo(-20, -34, 14, -28)
        context.quadraticCurveTo(42, -22, 40, 4)
        context.quadraticCurveTo(8, 24, -38, -2)
        context.fillStyle = colours[0]
        context.fill()
        eye(22, -10, 6)
        smile(28, -3, 6)
        for (const x of [-1, 1]) {
          segment('#a5e3ff', 4, 6, -30, 6 + x * 4, -44, 6 + x * 14, -44 + 4 * Math.sin(now * 8))
        }
      })
    },
    drawInFront: (outline, appear) => {
      const size = outline.lineScale
      context.globalAlpha = 0.5 * Math.min(1, appear(0))
      context.beginPath()
      outline.points.forEach((p, i) => (i ? context.lineTo(...p) : context.moveTo(...p)))
      for (let i = outline.points.length; i--;) {
        context.lineTo(outline.points[i][0], outline.points[i][1] + (46 + Math.sin(i * 0.25 + now * 2) * 6) * size)
      }
      context.closePath()
      context.fillStyle = '#4dabf7'
      context.fill()
      context.globalAlpha = 1
      stroke(outline.path, '#a5e3ff', 8 * size)
    },
    isLine: true
  },
  {
    name: 'meadow',
    fits: outline => !outline.isBlob && outline.aspect > 1.1,
    drawBehind: (outline, appear) => {
      const count = (outline.length / (15 * outline.lineScale)) | 0
      for (let i = 0; i < count; i++) {
        const place = pointAlong(outline, (outline.length * (i + 0.5)) / count)
        if (i % 5 === 2) {
          flower(place.x, place.y, outline.lineScale * appear((i / count) * 3) * (0.9 + (i % 3) * 0.2), palette[i % 8][0])
        } else {
          tuft(place.x, place.y, outline.lineScale * appear((i / count) * 3), i % 2 ? '#2f9e4f' : '#5ccf74')
        }
      }
      stroke(outline.path, '#2f9e4f', 10 * outline.lineScale)
    },
    drawInFront: (outline, appear, colours) => {
      const x = (now * 70 * outline.lineScale * motion) % (outline.length * 2)
      const b = x > outline.length
      const place = pointAlong(outline, b ? outline.length * 2 - x : x)
      const jump = Math.abs(Math.sin(now * 5)) * 20 * motion
      at(place.x, place.y - jump * outline.lineScale, 0, outline.lineScale * 1.15 * appear(2), () => {
        context.scale(b ? -1 : 1, 1)
        for (const e of [2, 12]) {
          oval('#fff', e, -52, 5, 15, 0.15)
          oval('#ffb3c1', e, -51, 2.4, 10, 0.15)
        }
        oval('#fff', -8, -13, 18, 14)
        oval('#fff', -26, -14, 7)
        oval('#fff', 9, -30, 14, 13)
        eye(13, -32, 4.8)
        oval('#ff8fa3', 22, -28, 3)
        segment('#fff', 6, -14, -3, -4, 0)
        segment('#fff', 6, 2, -3, 10, 0)
      })
    },
    isLine: true
  }
]
