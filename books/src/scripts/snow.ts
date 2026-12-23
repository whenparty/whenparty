// Stryker disable all: it draws, which a person checks
import {isCalm} from './motion.ts'

export type SnowSource = 'book' | 'sky' | 'frozen' | 'none'

type Flake = {x: number; y: number; right: number; down: number; size: number; phase: number; life: number; far: boolean; golden: boolean}

const longestStep = 0.05
const lastSeconds = 3
const perSecond = {sky: 26, litBook: 34, book: 2.4}
const sharpestPixels = 2
const litBook = '#page .book:is(:focus-visible, .lit)'
const litOrUnderPointer = '#page .book:is(:hover, :focus-visible, .lit)'
const hasPointer = matchMedia('(hover: hover)')

const between = (low: number, high: number): number => low + Math.random() * (high - low)

const fromSky = (width: number): Flake => ({
  x: between(0, width),
  y: -8,
  right: 0,
  down: between(26, 72),
  size: between(1, 3.4),
  phase: between(0, 9),
  life: 30,
  far: true,
  golden: false
})

const fromBook = (book: DOMRect): Flake => ({
  x: book.right - book.width * 0.06,
  y: book.top + book.height * between(0.1, 0.7),
  right: between(14, 74),
  down: between(-130, -40),
  size: between(1, 3.2),
  phase: between(0, 9),
  life: between(4, 7),
  far: false,
  golden: Math.random() < 0.3
})

export const startSnow = (canvas: HTMLCanvasElement, source: () => SnowSource): void => {
  const brush = canvas.getContext('2d')!
  let flakes: Flake[] = []
  let due = 0
  let last = 0

  const fit = (): void => {
    const sharpness = Math.min(devicePixelRatio, sharpestPixels)
    canvas.width = innerWidth * sharpness
    canvas.height = innerHeight * sharpness
    brush.setTransform(sharpness, 0, 0, sharpness, 0, 0)
  }

  const addFlakes = (from: SnowSource, seconds: number): void => {
    const lit = document.querySelector(hasPointer.matches ? litOrUnderPointer : litBook)
    const book = lit ?? document.querySelector('#page .book')
    due += seconds * (from === 'sky' ? perSecond.sky : from === 'book' ? (lit ? perSecond.litBook : perSecond.book) : 0)
    for (; due > 1; due--) flakes.push(from === 'sky' ? fromSky(innerWidth) : fromBook(book!.getBoundingClientRect()))
  }

  const move = (flake: Flake, seconds: number, now: number): void => {
    if (!flake.far) {
      flake.down += (32 - flake.down) * seconds * 0.8
      flake.right *= 1 - seconds * 0.7
    }
    flake.x += (flake.right + Math.sin(now / 900 + flake.phase) * 12) * seconds
    flake.y += flake.down * seconds
    flake.life -= seconds
  }

  const draw = (flake: Flake): void => {
    brush.globalAlpha = Math.min(1, flake.life) * (flake.far ? 0.55 : 0.85)
    brush.fillStyle = flake.golden ? '#ffd27d' : '#fff'
    brush.beginPath()
    brush.arc(flake.x, flake.y, flake.size, 0, Math.PI * 2)
    brush.fill()
  }

  const step = (now: number): void => {
    requestAnimationFrame(step)
    const seconds = Math.min(longestStep, (now - last) / 1000)
    last = now
    const from = source()
    if (from === 'frozen') return
    brush.clearRect(0, 0, innerWidth, innerHeight)
    if (isCalm()) {
      flakes = []
      return
    }
    addFlakes(from, seconds)
    if (from !== 'sky') for (const flake of flakes) if (flake.far) flake.life = Math.min(flake.life, lastSeconds)
    for (const flake of flakes) move(flake, seconds, now)
    flakes = flakes.filter(flake => flake.life > 0 && flake.y < innerHeight + 10)
    flakes.forEach(draw)
  }

  fit()
  addEventListener('resize', fit)
  requestAnimationFrame(step)
}
