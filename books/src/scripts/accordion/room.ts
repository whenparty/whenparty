import {roomForText} from '../theatre/eye.ts'
import {clamp, mix} from '../theatre/maths.ts'

const degree = Math.PI / 180
const usualView = 27.5
const usualLift = 24
const textBelow = 60
const endWidth = 320
const narrowestLowWindow = 900
const highestLowWindow = 680
const buttonAbove = 64
const gap = 24
const smallestZoom = 0.3
const pageAboveMiddle = 0.13
const pageBelowMiddle = 0.186

export type Size = {width: number; height: number}
export type Room = {beside: number; zoom: number; lift: number}

export const viewFor = (aspect: number): number => {
  if (aspect >= 1.2) return usualView
  const across = mix(27, 33, clamp((aspect - 0.5) / 0.7))
  return (2 * Math.atan(Math.tan((across * degree) / 2) / aspect)) / degree
}

export const isEndBeside = (screen: Size): boolean =>
  roomForText(screen).beside > 0 || (screen.width >= narrowestLowWindow && screen.height < highestLowWindow)

export const roomForEnd = (screen: Size, end: number): Room => {
  if (isEndBeside(screen)) return {beside: endWidth, zoom: 1, lift: usualLift}
  const {width, height} = screen
  const pixels = height / (2 * Math.tan((viewFor(width / height) * degree) / 2))
  const zoom = clamp((height - end - gap - buttonAbove) / ((pageAboveMiddle + pageBelowMiddle) * pixels), smallestZoom, 1)
  return {beside: 0, zoom, lift: Math.max(usualLift, pageBelowMiddle * pixels * zoom - height / 2 + end + gap)}
}

export const roomToRead = (screen: Size, reading: boolean): Room => {
  const {beside, below} = roomForText(screen)
  if (!reading) return {beside: 0, zoom: 1, lift: usualLift}
  return beside > 0 ? {beside, zoom: 1, lift: usualLift} : {beside: 0, zoom: 1, lift: usualLift + textBelow + below}
}
