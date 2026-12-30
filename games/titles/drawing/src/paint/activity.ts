import type {Activity, Finger, Shell, Touch} from '../activity.ts'
import {pickOne, random} from '../chance.ts'
import {hideHint, showHint} from '../hint.ts'
import {translate} from '../language.ts'
import {recall, remember} from '../memory.ts'
import {eye, fullTurn, ink, puff, segment, smile, stroke} from '../pen.ts'
import {blop, tada, wakeSound} from '../sound.ts'
import {after, context, height, motion, now, width} from '../stage.ts'
import {say} from '../voice.ts'
import {albumButton} from './album.ts'
import {drawEasel, drawFingertip, onPicture, onSheet, putOnEasel, refreshPaint, resizeEasel} from './easel.ts'
import {isJustDone, newPainting, paintTo, wash, type Painting} from './painting.ts'
import {pictures} from './pictures.ts'
import {orderPictures, rememberPainted} from './progress.ts'

const secondsUntilPaint = 0.1
const background = '#ffd0d9'

const recallPainted = (): string[] => {
  try {
    const painted: unknown = JSON.parse(recall('painted') ?? '[]')
    return Array.isArray(painted) ? painted.filter(name => typeof name === 'string') : []
  } catch {
    return []
  }
}

const drawTile = (): void => {
  const fish = new Path2D(pictures[0].shapes[0][0])
  const share = 0.5 + 0.5 * Math.sin(now * 0.9) * motion
  context.save()
  context.translate(3, 0)
  stroke(fish, '#f3a9b8', 7)
  context.fillStyle = '#fff'
  context.fill(fish)
  context.save()
  context.beginPath()
  context.rect(0, 0, 14 + share * 84, 100)
  context.clip()
  context.fillStyle = '#ffb347'
  context.fill(fish)
  stroke(fish, '#ff6b1a', 5)
  for (const x of [46, 58]) {
    segment('#fff', 5, x, 36, x + 4, 50, x, 64)
  }
  context.restore()
  eye(31, 45, 6)
  smile(26, 52, 4)
  context.restore()
}

export const newPaint = ({element, endLines, page}: Shell): Activity => {
  const next = element('next')
  const all = element('pictures')
  const album = element<HTMLElement>('album')
  const clearButton = element('clear')
  const paintings = new Map<number, Painting>()
  const fingers = new Set<Finger>()
  const order = orderPictures(pictures, recallPainted())
  let place = 0

  const paintingOf = (index: number): Painting => {
    const known = paintings.get(index)
    if (known) {
      return known
    }
    const painting = newPainting(pictures[index], page)
    paintings.set(index, painting)
    return painting
  }
  const current = () => paintingOf(order[place])

  const markNext = (): void => void next.classList.toggle('big', current().doneAt > 0)

  const showAlbum = (isShown: boolean): void => {
    album.hidden = !isShown
    next.hidden = all.hidden = clearButton.hidden = isShown
  }

  const turnTo = (newPlace: number): void => {
    endLines()
    place = newPlace % order.length
    putOnEasel(current())
    markNext()
  }

  const celebrate = (painting: Painting): void => {
    const {name} = painting.picture
    painting.doneAt = now
    remember('painted', JSON.stringify(rememberPainted(recallPainted(), name, pictures.length)))
    tada()
    after(0.65, () => say(translate(name) + '!'))
    markNext()
    for (let i = 0; i < 5; i++) {
      const [x, y] = onSheet([random(20, 80), random(20, 80)])
      puff(x, y, pickOne(['#ffd23f', '#ff6b81', '#74c0fc', '#fff']), 7)
    }
  }

  const fillAlbum = (): void =>
    album.replaceChildren(
      ...order.map((index, newPlace) => {
        const button = albumButton(page, pictures[index], !!paintings.get(index)?.doneAt)
        button.addEventListener('click', () => {
          turnTo(newPlace)
          showAlbum(false)
          hideHint()
          blop()
        })
        return button
      })
    )

  all.addEventListener('click', () => {
    wakeSound()
    blop()
    endLines()
    fillAlbum()
    showAlbum(true)
  })
  next.addEventListener('click', () => {
    wakeSound()
    turnTo(place + 1)
    blop()
  })

  return {
    name: 'paint',
    background,
    drawTile,
    open() {
      showAlbum(false)
      markNext()
      showHint(translate('hintPaint'), ink)
    },
    close() {
      album.hidden = next.hidden = all.hidden = true
    },
    resize: () => resizeEasel(current()),
    draw() {
      context.fillStyle = background
      context.fillRect(0, 0, width, height)
      context.fillStyle = '#ffc2ce'
      context.beginPath()
      context.ellipse(width / 2, height * 1.02, width * 0.8, height * 0.3, 0, 0, fullTurn)
      context.fill()
      drawEasel(current())
      for (const {points} of fingers) {
        drawFingertip(points.at(-1)!)
      }
    },
    clear() {
      wash(current())
      refreshPaint()
      markNext()
    },
    press(finger): Touch {
      const painting = current()
      const line: Painting['strokes'][number] = []
      let isStarted = false
      let painted = 0
      const paint = (): void => {
        for (; painted < finger.points.length; painted++) {
          paintTo(painting, line, onPicture(finger.points[painted]))
        }
        refreshPaint()
        if (isJustDone(painting)) {
          celebrate(painting)
        }
      }
      const start = (): void => {
        if (!isStarted && !finger.isPalm) {
          isStarted = true
          painting.strokes.push(line)
          paint()
        }
      }
      fingers.add(finger)
      after(secondsUntilPaint, start)
      return {
        move: () => {
          if (isStarted) {
            paint()
          }
        },
        lift: () => {
          fingers.delete(finger)
          start()
        }
      }
    }
  }
}
