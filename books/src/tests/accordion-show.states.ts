export type State =
  | 'shut'
  | 'opening'
  | 'waiting'
  | 'starting'
  | 'playing'
  | 'silent'
  | 'pausedBeforeVoice'
  | 'pausedInVoice'
  | 'pausedWithoutVoice'
  | 'ended'
  | 'closing'

export type Event = 'next' | 'previous' | 'nextOnLastPage' | 'previousOnFirstPage' | 'voiceComesToNextPage'

type Outcome = {
  readonly turns: boolean
  readonly place: 'same' | 'next page' | 'page before' | 'end'
  readonly later: State
  readonly voice: 'sounds' | 'is quiet'
}
type Risk = 'a press is lost' | 'a press breaks the accordion' | 'the accordion and the voice part'

export type Cell = {readonly risk: Risk; readonly outcome: Outcome} | {readonly impossible: string}

const standsStill = {impossible: 'the tale stands still in this state'} as const
const sameAsNext = {impossible: 'no press turns a page in this state, as the cells of next and previous say'} as const

const turnsBy = (place: Outcome['place']) =>
  ({risk: 'a press is lost', outcome: {turns: true, place, later: 'playing', voice: 'sounds'}}) as const

const endsTale = {risk: 'a press is lost', outcome: {turns: false, place: 'end', later: 'ended', voice: 'is quiet'}} as const

const ignored = (later: State, voice: Outcome['voice'] = 'is quiet') =>
  ({risk: 'a press breaks the accordion', outcome: {turns: false, place: 'same', later, voice}}) as const

const ignoresPresses = (later: State, voice?: Outcome['voice']) =>
  ({
    next: ignored(later, voice),
    previous: ignored(later, voice),
    nextOnLastPage: sameAsNext,
    previousOnFirstPage: sameAsNext,
    voiceComesToNextPage: standsStill
  }) as const

const turnsPages = (later: State, voice?: Outcome['voice']) =>
  ({
    next: turnsBy('next page'),
    previous: turnsBy('page before'),
    nextOnLastPage: endsTale,
    previousOnFirstPage: ignored(later, voice),
    voiceComesToNextPage: standsStill
  }) as const

const comesTo = (later: State, voice: Outcome['voice']) =>
  ({risk: 'the accordion and the voice part', outcome: {turns: false, place: 'next page', later, voice}}) as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  shut: ignoresPresses('shut'),
  opening: ignoresPresses('playing', 'sounds'),
  waiting: turnsPages('playing', 'sounds'),
  starting: turnsPages('starting'),
  playing: {...turnsPages('playing', 'sounds'), voiceComesToNextPage: comesTo('playing', 'sounds')},
  silent: {...turnsPages('silent'), voiceComesToNextPage: comesTo('silent', 'is quiet')},
  pausedBeforeVoice: turnsPages('pausedBeforeVoice'),
  pausedInVoice: turnsPages('pausedInVoice'),
  pausedWithoutVoice: turnsPages('pausedWithoutVoice'),
  ended: ignoresPresses('ended'),
  closing: ignoresPresses('shut')
}
