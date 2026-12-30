import {clamp} from './geometry.ts'
import {after, height} from './stage.ts'

export const notes = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880]

type AudioWindow = Window & typeof globalThis & {webkitAudioContext?: typeof AudioContext}

let page: AudioWindow | undefined
let audio: AudioContext | undefined
export let isSoundOn = true

export const setSound = (window: Window & typeof globalThis): void => {
  page = window
  audio = undefined
  isSoundOn = true
}

export const switchSound = (): void => {
  isSoundOn = !isSoundOn
}

export const wakeSound = (): void => {
  const Audio = page?.AudioContext ?? page?.webkitAudioContext
  if (!Audio) {
    return
  }
  try {
    audio ??= new Audio()
    if (audio.state !== 'running') {
      void audio.resume()
    }
  } catch {
    audio = undefined
  }
}

export const tone = (frequency: number, seconds = 0.18, volume = 0.06, type: OscillatorType = 'sine', endFrequency?: number): void => {
  if (!isSoundOn || audio?.state !== 'running') {
    return
  }
  const oscillator = audio.createOscillator()
  const gain = audio.createGain()
  const start = audio.currentTime
  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, start)
  if (endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + seconds)
  }
  gain.gain.setValueAtTime(volume, start)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
  oscillator.connect(gain).connect(audio.destination)
  oscillator.start()
  oscillator.stop(start + seconds)
}

export const plink = (y: number): void => tone(notes[clamp(((1 - y / height) * notes.length) | 0, 0, 9)], 0.25, 0.035, 'triangle')

export const blop = (): void => tone(300, 0.14, 0.09, 'sine', 760)

export const tada = (): void => [523, 659, 784, 1047].forEach((note, i) => after(i * 0.09, () => tone(note, 0.35, 0.07, 'triangle')))
