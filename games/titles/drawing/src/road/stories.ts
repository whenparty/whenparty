// Stryker disable all: it draws, which a person checks
import {icon} from '../emoji/icon.ts'
import {clamp} from '../geometry.ts'
import type {Phrase} from '../language.ts'
import {at, box, eye, oval, palette, polygon, pop, segment, smile} from '../pen.ts'
import {context, now, unit, width} from '../stage.ts'
import type {Scene, StoryItem} from './field.ts'
import {friend, house, love, tear, thing, tree} from './scenery.ts'
import type {Surface} from './surface.ts'
import {roadItems, type VehicleKind} from './vehicles.ts'

export interface Story {
  readonly name: Phrase extends infer P ? (P extends `story.${infer Name}.say` ? Name : never) : never
  readonly car: VehicleKind
  readonly seconds: number
  readonly count?: number
  readonly surface?: Surface
  readonly haste?: number
  readonly hasFire?: true
  readonly hasPassengers?: true
  readonly isEaten?: true
  readonly isInFront?: true
  readonly isTall?: true
  readonly draw: (scene: Scene, x: number, y: number, since: number) => void
  readonly drawItem?: (item: StoryItem, size: number) => void
}

export const youngAnimals = ['mouse', 'panda', 'piglet', 'chick', 'koala', 'frog'] as const

export const stories: readonly Story[] = [
  {
    name: 'fire',
    car: 'fire',
    seconds: 2.2,
    hasFire: true,
    isTall: true,
    draw(scene: Scene, x: number, y: number, since: number) {
      house(x, y, unit * 1.15, scene.doneAt > 0)
      if (scene.doneAt) {
        love(x, y - 190 * unit, since)
      }
    }
  },
  {
    name: 'rubbish',
    car: 'trash',
    count: 4,
    drawItem: (item: StoryItem, size: number) => at(item.x, item.y, 0, size * 1.8, () => roadItems.trash[item.index % 3]()),
    seconds: 1,
    draw(scene: Scene, x: number, y: number, since: number) {
      at(x, y, 0, unit * 1.5, () => {
        oval('#2a1b3d2b', 0, 1, 40, 7)
        polygon('#4a5bd4', -30, -50, 30, -50, 24, 0, -24, 0)
        for (const offset of [-13, 0, 13]) {
          segment('#3445b4', 4, offset, -42, offset * 0.8, -6)
        }
        context.save()
        context.translate(-34, -56)
        context.rotate(-0.9 * Math.sin(Math.min(1, scene.help * 2) * Math.PI) - (scene.doneAt ? 0 : 0.06 * Math.sin(now * 3)))
        box('#3445b4', 0, -7, 68, 11, 5)
        context.restore()
        eye(-9, -30, 7)
        eye(9, -30, 7)
        smile(0, -20, scene.doneAt ? 9 : 6)
      })
      if (scene.doneAt) {
        love(x, y - 110 * unit, since)
      }
    }
  },
  {
    name: 'catInTree',
    isTall: true,
    car: 'fire',
    seconds: 1.8,
    draw(scene: Scene, x: number, y: number, since: number) {
      tree(x, y, unit * 1.25)
      const down = scene.doneAt ? 1 : clamp((scene.help - 0.4) / 0.6, 0, 1)
      if (scene.help > 0 && !scene.doneAt) {
        const place = scene.car.at
        segment(
          '#ced4da',
          7 * unit,
          place[0],
          place[1] - 66 * unit,
          place[0] + (x - place[0]) * Math.min(1, scene.help * 2.4),
          place[1] - 66 * unit + (y - 150 * unit - place[1] + 66 * unit) * Math.min(1, scene.help * 2.4)
        )
      }
      const sway = Math.sin(now * 4) * 0.07
      icon('cat', x + (down ? -Math.sin(down * Math.PI) * 50 * unit : 0), y - 190 * unit + down * 190 * unit, 74 * unit, sway)
      if (!down) {
        tear(x, y - 212 * unit, unit)
      } else if (scene.doneAt) {
        love(x, y - 90 * unit, since)
      }
    }
  },
  {
    name: 'party',
    car: 'bus',
    isInFront: true,
    count: 4,
    hasPassengers: true,
    drawItem: (item: StoryItem, size: number) =>
      icon(
        youngAnimals[(item.index + item.offset) % 6],
        item.x,
        item.y - Math.abs(Math.sin(now * 3 + item.index)) * 12 * unit,
        86 * size,
        Math.sin(now * 2 + item.index) * 0.08
      ),
    seconds: 1.4,
    draw(scene: Scene, x: number, y: number, since: number) {
      icon('castle', x, y, 180 * unit, 0)
      for (let i = 0; i < 5; i++) {
        oval(palette[i][0], x + (i - 2) * 34 * unit, y - (178 + Math.sin(now * 2 + i) * 8) * unit, 11 * unit, 13 * unit)
      }
      if (scene.help > 0) {
        scene.items.forEach((item: StoryItem, i) => {
          const grown = clamp(scene.help * 1.6 - i * 0.15, 0, 1)
          icon(
            youngAnimals[(item.index + item.offset) % 6],
            x + (i - 1.5) * 46 * unit,
            y + 10 * unit - Math.sin(grown * Math.PI) * 60 * unit - (scene.doneAt ? Math.abs(Math.sin(now * 5 + i)) * 20 * unit : 0),
            58 * unit * grown
          )
        })
      }
      if (scene.doneAt) {
        love(x, y - 200 * unit, since)
      }
    }
  },
  {
    name: 'tower',
    car: 'crane',
    count: 3,
    drawItem: (item: StoryItem, size: number) =>
      at(item.x, item.y, Math.sin(now * 2 + item.index) * 0.05, size * 1.7, () => {
        oval('#2a1b3d2b', 0, 1, 20, 4)
        roadItems.crane[item.index % 3]()
        eye(-5, -15, 4)
        eye(6, -15, 4)
      }),
    seconds: 2.4,
    draw(scene: Scene, x: number, y: number, since: number) {
      at(x, y, 0, unit * 1.6, () => {
        oval('#2a1b3d2b', 0, 2, 52, 8)
        box('#8d99ae', -44, -12, 88, 14, 4)
        for (const post of [-52, 52]) {
          polygon('#ff922b', post - 9, 0, post + 9, 0, post, -26)
          segment('#fff', 4, post - 4, -10, post + 4, -10)
        }
        for (let i = 0; i < 4; i++) {
          const placed = i ? clamp(scene.help * 3.4 - (i - 1), 0, 1) : 1
          if (!placed) {
            continue
          }
          at(0, -12 - i * 28 - (1 - placed) * 90, (1 - placed) * 0.3, 1, () => {
            box(['#8d99ae', '#4a5bd4', '#c2255c', '#ffb52e'][i], -26 + i * 3, -28, 52 - i * 6, 28, 4)
            box('#fff', -7, -21, 14, 14, 3)
            if (i === 3) {
              eye(-5, -15, 4)
              eye(6, -15, 4)
            }
          })
        }
        if (scene.doneAt) {
          at(0, -124, 0, pop(since * 2), () => {
            segment('#fff', 3, 0, 0, 0, -34)
            polygon('#e03131', 2, -34, 2, -18, 26 + Math.sin(now * 6) * 3, -26)
          })
        }
      })
      if (scene.doneAt) {
        love(x, y - 240 * unit, since)
      }
    }
  },
  {
    name: 'bunny',
    car: 'tractor',
    isInFront: true,
    count: 4,
    drawItem: (item: StoryItem, size: number) => icon('carrot', item.x, item.y, 70 * size, 0.75 + Math.sin(now * 2 + item.index) * 0.08),
    seconds: 1.6,
    draw(scene: Scene, x: number, y: number, since: number) {
      const eaten = (scene.help * 4) | 0
      at(x, y, 0, unit, () => oval('#2a1b3d2b', 0, 2, 56, 8))
      icon(
        'bunny',
        x,
        y - (scene.doneAt ? Math.abs(Math.sin(now * 5)) * 30 * unit : 0),
        124 * unit,
        Math.sin(now * (scene.help && !scene.doneAt ? 14 : 2)) * 0.05
      )
      if (!scene.help) {
        tear(x, y - 60 * unit, unit)
        at(x + 78 * unit, y - 128 * unit, 0, unit * pop((now - scene.since) * 2), () => {
          oval('#fff', 0, 0, 38, 32)
          oval('#fff', -34, 28, 8)
          oval('#fff', -46, 42, 5)
          icon('carrot', 0, 20, 40, 0.7)
        })
      } else if (!scene.doneAt) {
        for (let i = eaten; i < 4; i++) {
          icon('carrot', x + (-70 + i * 16) * unit, y, 44 * unit, 0.7)
        }
      }
      if (scene.doneAt) {
        love(x, y - 130 * unit, since)
      }
    }
  },
  {
    name: 'iceCream',
    car: 'van',
    isInFront: true,
    seconds: 1.4,
    draw(scene: Scene, x: number, y: number, since: number) {
      at(x, y, 0, unit, () => oval('#2a1b3d2b', 0, 2, 56, 8))
      icon('koala', x, y - (scene.doneAt ? Math.abs(Math.sin(now * 5)) * 30 * unit : 0), 124 * unit, Math.sin(now * 2) * 0.05)
      if (!scene.help) {
        tear(x, y - 62 * unit, unit)
        at(x - 78 * unit * (x > width / 2 ? 1 : -1), y - 128 * unit, 0, unit * pop((now - scene.since) * 2), () => {
          oval('#fff', 0, 0, 38, 32)
          oval('#fff', x > width / 2 ? 34 : -34, 28, 8)
          icon('iceCream', 0, 20, 42)
        })
      } else {
        icon(
          'iceCream',
          x - (1 - Math.min(1, scene.help * 1.5)) * 90 * unit * (x > width / 2 ? 1 : -1),
          y + 6 * unit - Math.sin(Math.min(1, scene.help * 1.5) * Math.PI) * 60 * unit,
          64 * unit
        )
      }
      if (scene.doneAt) {
        love(x, y - 130 * unit, since)
      }
    }
  },
  {
    name: 'teddy',
    car: 'ambulance',
    isInFront: true,
    seconds: 1.8,
    draw(scene: Scene, x: number, y: number, since: number) {
      friend('teddyBear', 130, scene.doneAt > 0)(scene, x, y, since)
      if (!scene.doneAt) {
        at(x, y - 104 * unit, 0.1, unit, () => {
          box('#fff', -30, -8, 60, 15, 5)
          box('#e03131', -4, -6, 8, 11, 1)
          box('#e03131', -7, -3, 14, 5, 1)
        })
      }
    }
  },
  {
    name: 'bee',
    car: 'bee',
    surface: 'sky',
    isInFront: true,
    count: 4,
    drawItem: thing('tulip', 1.1),
    seconds: 1.2,
    draw: friend('sunflower', 150)
  },
  {
    name: 'treasure',
    car: 'boat',
    surface: 'water',
    isInFront: true,
    count: 4,
    drawItem: thing('star'),
    seconds: 1.4,
    draw(scene: Scene, x: number, y: number, since: number) {
      at(x, y, 0, unit, () => {
        oval('#ffe3b3', 0, 2, 96, 20)
      })
      icon('cactus', x + 52 * unit, y - 2 * unit, 92 * unit)
      icon(
        'present',
        x - 18 * unit,
        y + 4 * unit - (scene.doneAt ? Math.abs(Math.sin(now * 5)) * 24 * unit : 0),
        84 * unit,
        scene.help && !scene.doneAt ? Math.sin(now * 30) * 0.12 : 0
      )
      if (scene.doneAt) {
        love(x, y - 120 * unit, since)
      }
    }
  },
  {
    name: 'alien',
    car: 'ufo',
    surface: 'space',
    isInFront: true,
    count: 4,
    drawItem: thing('star'),
    seconds: 1.3,
    draw: friend('planet', 150)
  },
  {
    name: 'birthday',
    car: 'train',
    surface: 'rail',
    isInFront: true,
    count: 4,
    drawItem: thing('present'),
    seconds: 1.6,
    draw(scene: Scene, x: number, y: number, since: number) {
      at(x, y, 0, unit, () => oval('#2a1b3d2b', 0, 2, 84, 10))
      icon('cake', x + 34 * unit, y, 112 * unit, scene.doneAt ? Math.sin(now * 8) * 0.05 : 0)
      icon('mouse', x - 54 * unit, y - (scene.doneAt ? Math.abs(Math.sin(now * 5)) * 30 * unit : 0), 84 * unit)
      if (scene.help > 0) {
        for (let i = 0; i < 4; i++) {
          icon('present', x + (i * 38 - 60) * unit, y + 16 * unit, 42 * unit * clamp(scene.help * 4 - i * 0.6, 0, 1))
        }
      }
      if (scene.doneAt) {
        love(x, y - 130 * unit, since)
      }
    }
  },
  {
    name: 'lostMouse',
    car: 'mouse',
    surface: 'sand',
    seconds: 1,
    draw(scene: Scene, x: number, y: number, since: number) {
      house(x, y, unit * 1.05, true)
      if (scene.doneAt) {
        love(x, y - 180 * unit, since)
      }
    }
  },
  {
    name: 'rex',
    car: 'rex',
    surface: 'grass',
    isInFront: true,
    isEaten: true,
    count: 4,
    drawItem: thing('burger'),
    seconds: 1.2,
    draw: friend('diplodocus', 150)
  },
  {
    name: 'penguin',
    car: 'helicopter',
    surface: 'sky',
    isInFront: true,
    seconds: 1.6,
    draw(scene: Scene, x: number, y: number, since: number) {
      const lifted = scene.doneAt ? 1 : scene.help
      at(x, y, Math.sin(now * 1.6) * 0.05 * (1 - lifted), unit, () => {
        oval('#4dabf7', 0, 10, 110, 20)
        polygon('#e7f5ff', -66, 0, 66, 0, 44, 24, -50, 24)
      })
      icon('penguin', x, y - lifted * 70 * unit + Math.sin(now * 1.6) * 3 * unit, 112 * unit, Math.sin(now * (lifted ? 9 : 3)) * 0.08)
      if (!lifted) {
        tear(x, y - 76 * unit, unit)
      }
      if (scene.doneAt) {
        love(x, y - 190 * unit, since)
      }
    }
  },
  {
    name: 'race',
    car: 'racer',
    haste: 1.7,
    count: 5,
    drawItem: thing('star'),
    seconds: 0.8,
    draw(scene: Scene, x: number, y: number, since: number) {
      at(x, y, 0, unit, () => {
        for (const post of [-62, 62]) {
          box('#495057', post - 5, -130, 10, 134, 3)
        }
        for (let i = 0; i < 12; i++) {
          for (let j = 0; j < 3; j++) {
            box((i + j) % 2 ? '#212529' : '#fff', -66 + i * 11, -150 + j * 11, 11, 11, 0)
          }
        }
      })
      if (scene.doneAt) {
        at(x, y - 172 * unit, 0, unit * pop(since * 2), () => {
          polygon('#ffd23f', -26, -54, 26, -54, 14, -16, -14, -16)
          box('#ffd23f', -4, -18, 8, 12, 0)
          box('#e8890c', -16, -8, 32, 9, 2)
          eye(-8, -38, 5)
          eye(8, -38, 5)
        })
        love(x, y - 230 * unit, since)
      }
    }
  },
  {
    name: 'snowman',
    car: 'truck',
    isInFront: true,
    seconds: 1.6,
    draw(scene: Scene, x: number, y: number, since: number) {
      const melted = scene.doneAt ? 0 : (1 - scene.help) * (0.26 + 0.06 * Math.sin(now * 2))
      at(x, y, 0, unit, () => oval('#a5d8ff', 0, 4, 60 + melted * 70, 10 + melted * 10))
      context.save()
      context.translate(x, y)
      context.scale(1 + melted * 0.5, 1 - melted)
      icon('snowman', 0, 0, 130 * unit, Math.sin(now * 2) * 0.03)
      context.restore()
      if (scene.help > 0) {
        icon('umbrella', x + 46 * unit, y - 64 * unit - (1 - scene.help) * 110 * unit, 112 * unit, 0.12)
      } else {
        at(x - 84 * unit * (x > width / 2 ? 1 : -1), y - 128 * unit, 0, unit, () => {
          oval('#fff', 0, 0, 38, 32)
          icon('umbrella', 0, 20, 42)
        })
      }
      if (scene.doneAt) {
        love(x, y - 190 * unit, since)
      }
    }
  },
  {
    name: 'hedgehog',
    car: 'hedgehog',
    surface: 'grass',
    isInFront: true,
    count: 4,
    drawItem: thing('mushroom'),
    seconds: 1.4,
    draw: friend('hedgehog', 150)
  }
]
