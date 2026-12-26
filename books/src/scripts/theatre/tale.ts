export type ActorProperty = 'x' | 'y' | 'z' | 'h' | 'r' | 'v' | 'fx' | 'glow'
export type CameraProperty = 'x' | 'y' | 'z' | 'f'
export type Changes = Partial<Record<ActorProperty | 'hop' | 'shake' | 'nostick', number>> & {s?: string}
export type Move = [cue: string, changes: Changes, seconds?: number, delay?: number]
export type CameraMove = [cue: string, changes: Partial<Record<CameraProperty, number>>, seconds?: number]
export type LightMove = [cue: string, level: number, seconds?: number]
export type Sky = 'day' | 'night' | 'wood'

export type Actor = Partial<Record<ActorProperty, number>> & {
  x: number
  z: number
  h: number
  s?: string
  id?: string
  p?: string
  k?: Move[]
  stick?: number
  nostick?: number
  roll?: number
  lim?: number
  w?: number
  frame?: number
}

export type SceneDefinition = {
  sky: Sky
  wide?: number
  roll?: [from: string, to: string | null][]
  cam0?: Partial<Record<CameraProperty, number>>
  cam?: CameraMove[]
  dusk?: LightMove[]
  items: Actor[]
}

export type SpreadVoice = {from: number; to: number; turn?: number; words: number[]}

export type CoverPicture = {name: string; left: number; top: number; width: number}
export type Cover = {paper: string; disc: string; peek: string; pictures: CoverPicture[]}

export type Tale = {
  title: string
  cover: Cover
  pages: string[][]
  scenes: SceneDefinition[]
  voice: SpreadVoice[]
  turns?: number[]
}
