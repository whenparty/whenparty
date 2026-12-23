import {clamp, mix, smooth} from './maths.ts'
import type {Actor, ActorProperty, CameraProperty, SceneDefinition} from './tale.ts'
import {secondOfCue, type SpreadPlan} from './timeline.ts'

const properties = ['x', 'y', 'z', 'h', 'r', 'v', 'fx', 'glow'] as const satisfies ActorProperty[]
const atRest: Record<ActorProperty, number> = {x: 0, y: 0, z: 0, h: 1, r: 0, v: 1, fx: 1, glow: 0}
const usualSeconds: Record<ActorProperty, number> = {x: 1, y: 0.5, z: 1, h: 0.5, r: 0.6, v: 0.45, fx: 0.35, glow: 0.8}
const facingSeconds = 0.35
const flipSeconds = 0.22
const stageSpan = 11.4
const usualEdge = 5.1

type Segment = {start: number; seconds: number; to: number}
type Track<Property extends string> = {base: Record<Property, number>; segments: Partial<Record<Property, Segment[]>>}
type Jolt = {kind: 'hop' | 'shake'; start: number; seconds: number; strength: number}
type Swap = {start: number; picture?: string; stick?: boolean}
type Scroll = {start: number; end: number}

export type Role = {
  actor: Actor
  track: Track<ActorProperty>
  jolts: Jolt[]
  swaps: Swap[]
  phase: number
  spins: boolean
}

export type Play = {
  roles: Role[]
  byId: Map<string, Role>
  scrolls: Scroll[]
  camera: Track<CameraProperty>
  light: Track<'level'>
  calm: boolean
}

export type Pose = Record<ActorProperty, number> & {picture: string | undefined; stick: boolean; flip: number}

const byStart = (first: {start: number}, second: {start: number}) => first.start - second.start

const trackOf = <Property extends string>(
  moves: [cue: string, changes: Partial<Record<Property, number>>, seconds?: number][],
  base: Record<Property, number>,
  secondOf: (cue: string) => number
): Track<Property> => {
  const segments: Track<Property>['segments'] = {}
  for (const [cue, changes, seconds] of moves)
    for (const [property, to] of Object.entries(changes) as [Property, number][])
      (segments[property] ??= []).push({start: secondOf(cue), seconds: seconds || 1, to})
  for (const list of Object.values(segments) as Segment[][]) list.sort(byStart)
  return {base, segments}
}

export const valueAt = <Property extends string>(track: Track<Property>, property: Property, second: number): number => {
  let value = track.base[property]
  for (const {start, seconds, to} of track.segments[property] ?? []) {
    if (second < start) break
    value = mix(value, to, smooth(clamp((second - start) / seconds)))
  }
  return value
}

const roleOf = (actor: Actor, secondOf: (cue: string) => number): Role => {
  const segments: Track<ActorProperty>['segments'] = {}
  const jolts: Jolt[] = []
  const swaps: Swap[] = []
  for (const [cue, {s: picture, nostick, hop, shake, ...changes}, seconds, delay = 0] of actor.k ?? []) {
    const start = secondOf(cue) + delay
    if (picture !== undefined) swaps.push({start, picture})
    if (nostick !== undefined) swaps.push({start, stick: !nostick})
    if (hop !== undefined) jolts.push({kind: 'hop', start, seconds: Math.min(seconds || 0.55, 0.7), strength: hop})
    if (shake !== undefined) jolts.push({kind: 'shake', start, seconds: seconds || 1, strength: shake})
    for (const [property, to] of Object.entries(changes) as [ActorProperty, number][])
      (segments[property] ??= []).push({
        start,
        seconds: property === 'fx' ? facingSeconds : seconds || usualSeconds[property],
        to
      })
  }
  for (const list of Object.values(segments)) list.sort(byStart)
  const base = {...atRest}
  for (const property of properties) base[property] = actor[property] ?? atRest[property]
  return {
    actor,
    track: {base, segments},
    jolts,
    swaps: swaps.sort(byStart),
    phase: actor.x * 1.7,
    spins: (segments.r ?? []).some(({to}) => Math.abs(to) > 3)
  }
}

export const rehearse = (definition: SceneDefinition, plan: SpreadPlan, calm: boolean): Play => {
  const secondOf = (cue: string) => secondOfCue(plan, cue)
  const roles = definition.items.map(actor => roleOf(actor, secondOf))
  return {
    roles,
    byId: new Map(roles.flatMap(role => (role.actor.id ? [[role.actor.id, role]] : []))),
    scrolls: (definition.roll ?? []).map(([from, to]) => ({start: secondOf(from), end: to === null ? Infinity : secondOf(to)})),
    camera: trackOf(calm ? [] : (definition.cam ?? []), {x: 0, y: 1.95, z: 1, f: 0, ...(calm ? {} : definition.cam0)}, secondOf),
    light: trackOf(
      (definition.dusk ?? []).map(([cue, level, seconds]) => [cue, {level}, seconds]),
      {level: 1},
      secondOf
    ),
    calm
  }
}

export const scrolledAt = ({scrolls}: Play, second: number): number =>
  scrolls.reduce((sum, {start, end}) => sum + clamp(second - start, 0, end - start), 0)

const jolt = (pose: Pose, role: Role, second: number): void => {
  for (const {kind, start, seconds, strength} of role.jolts) {
    const share = (second - start) / seconds
    if (share <= 0 || share >= 1) continue
    const swell = Math.sin(share * Math.PI) * strength
    if (kind === 'hop') pose.y += swell
    else pose.r += Math.sin(share * seconds * 22) * 0.07 * swell
  }
}

const walk = (pose: Pose, role: Role, second: number): void => {
  const speed = (valueAt(role.track, 'x', second + 0.04) - valueAt(role.track, 'x', second - 0.04)) / 0.08
  const stride = clamp(Math.abs(speed) / 0.7)
  pose.y += Math.abs(Math.sin(pose.x * 3.1)) * 0.2 * stride
  pose.r += Math.sin(pose.x * 3.1) * 0.09 * stride + Math.sin(second * 1.7 + role.phase) * 0.018
}

const scroll = (pose: Pose, {actor}: Role, distance: number): void => {
  const x = pose.x - actor.roll! * distance
  pose.x = ((((x + stageSpan / 2) % stageSpan) + stageSpan) % stageSpan) - stageSpan / 2
  pose.v *= smooth(clamp(((actor.lim ?? usualEdge) - Math.abs(pose.x)) / 0.5))
}

const ride = (pose: Pose, carrier: Pose): void => {
  pose.x = carrier.x + pose.x * carrier.fx
  pose.y += carrier.y
  pose.z += carrier.z
  pose.r += carrier.r
  pose.fx *= carrier.fx
  pose.v *= carrier.v
  pose.stick = false
}

export const poseAt = (play: Play, role: Role, second: number): Pose => {
  const {actor, track} = role
  const pose = {picture: actor.s, stick: !!actor.stick && !actor.nostick, flip: 1} as Pose
  for (const property of properties) pose[property] = valueAt(track, property, second)
  let flipped = 1
  for (const {start, picture, stick} of role.swaps) {
    if (second < start) break
    if (stick !== undefined) pose.stick = stick
    if (picture !== undefined && picture !== pose.picture) {
      pose.picture = picture
      flipped = clamp((second - start) / flipSeconds)
    }
  }
  pose.flip = mix(0.25, 1, smooth(flipped))
  if (!play.calm) {
    jolt(pose, role, second)
    if (actor.stick) walk(pose, role, second)
  }
  if (actor.roll) scroll(pose, role, scrolledAt(play, second))
  if (actor.p) ride(pose, poseAt(play, play.byId.get(actor.p)!, second))
  return pose
}
