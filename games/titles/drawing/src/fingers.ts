import type {Finger, Touch} from './activity.ts'
import {clamp, distance, type Point} from './geometry.ts'
import {hideHint} from './hint.ts'
import {plink, wakeSound} from './sound.ts'
import {height, lookAt, now, unit, width} from './stage.ts'

const widestFinger = 95
const smallestStep = 4
const shortestLine = 22
const stepsBetweenNotes = 52

const isPalm = (event: PointerEvent): boolean => event.pointerType === 'touch' && event.width > widestFinger

interface Held {
  readonly finger: Finger
  readonly touch: Touch
  at: Point
  length: number
  sinceNote: number
}

export interface Fingers {
  readonly endLines: () => void
}

export const followFingers = (sheet: HTMLCanvasElement, press: (finger: Finger) => Touch | null): Fingers => {
  const held = new Map<number, Held>()

  const end = (id: number): void => {
    const touch = held.get(id)?.touch
    held.delete(id)
    touch?.lift()
  }

  const moveTo = (one: Held, point: Point): void => {
    const step = distance(one.at, point)
    if (step < smallestStep) {
      return
    }
    one.at = point
    one.length += step
    one.sinceNote += step
    lookAt(point)
    one.finger.points.push(point)
    if (!one.finger.isLine && one.length > shortestLine * unit) {
      one.finger.isLine = true
      one.touch.begin?.()
    }
    one.touch.move?.(point)
    if (one.sinceNote > stepsBetweenNotes * unit) {
      one.sinceNote = 0
      plink(point[1])
    }
  }

  sheet.addEventListener('pointerdown', event => {
    wakeSound()
    if (isPalm(event)) {
      return
    }
    event.preventDefault()
    const at: Point = [event.clientX, event.clientY]
    lookAt(at)
    hideHint()
    const finger: Finger = {points: [at], since: now, isLine: false, isPalm: false}
    const touch = press(finger)
    if (!touch) {
      return
    }
    held.set(event.pointerId, {finger, touch, at, length: 0, sinceNote: 0})
    sheet.setPointerCapture?.(event.pointerId)
  })
  sheet.addEventListener('pointermove', event => {
    const pressed = held.get(event.pointerId)
    if (pressed && isPalm(event)) {
      pressed.finger.isPalm = true
      end(event.pointerId)
      return
    }
    const steps = event.getCoalescedEvents?.() ?? []
    for (const {clientX, clientY} of steps.length ? steps : [event]) {
      const one = held.get(event.pointerId)
      if (one) {
        moveTo(one, [clamp(clientX, 0, width), clamp(clientY, 0, height)])
      }
    }
  })
  for (const name of ['pointerup', 'pointercancel'] as const) {
    sheet.addEventListener(name, ({pointerId}) => {
      wakeSound()
      end(pointerId)
    })
  }

  return {endLines: () => [...held.keys()].forEach(end)}
}
