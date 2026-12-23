export type State = 'shut' | 'opening' | 'waiting' | 'playing' | 'silent' | 'paused' | 'turning' | 'finishing' | 'ended' | 'closing'

export type Event =
  | 'open'
  | 'close'
  | 'togglePause'
  | 'next'
  | 'nextOnLast'
  | 'previous'
  | 'previousOnFirst'
  | 'again'
  | 'voiceStarts'
  | 'voiceIsBlocked'
  | 'voiceFails'
  | 'voiceEndsPage'
  | 'voicePassesTurn'
  | 'voiceRanAhead'
  | 'voiceEndsTale'
  | 'voiceIsPausedOutside'
  | 'voiceIsPlayedOutside'

type Outcome = {
  readonly next: State
  readonly later: State
  readonly page: 'none' | 'first' | 'previous' | 'same' | 'next' | 'last'
  readonly voice: 'sounds' | 'is quiet'
  readonly atOnce?: 'is quiet'
}
type Risk =
  | 'a press is lost'
  | 'a press breaks the tale'
  | 'the voice and the page part'
  | 'the tale gets stuck'
  | 'the voice sounds when the tale did not ask for it'

export type Cell = {readonly risk: Risk; readonly outcome: Outcome} | {readonly impossible: string}

const quietly = {impossible: 'the voice is not asked for in this state'} as const
const alreadyStarted = {impossible: 'the voice of the page has already started'} as const
const notHeardYet = {impossible: 'the voice of the page has not sounded yet'} as const
const notPaused = {impossible: 'the voice is not paused'} as const
const notLoaded = {impossible: 'a recording that did not load does not play until the tale asks for it again'} as const
const refuses = (state: State, later: State, page: Outcome['page'], voice: Outcome['voice'] = 'is quiet') =>
  ({risk: 'the voice sounds when the tale did not ask for it', outcome: {next: state, later, page, voice, atOnce: 'is quiet'}}) as const

const noVoice = {
  voiceStarts: quietly,
  voiceIsBlocked: quietly,
  voiceFails: quietly,
  voiceEndsPage: quietly,
  voicePassesTurn: quietly,
  voiceRanAhead: quietly,
  voiceEndsTale: quietly,
  voiceIsPausedOutside: quietly
} as const

const ignored = (state: State, later: State, page: Outcome['page'], voice: Outcome['voice'] = 'is quiet') =>
  ({risk: 'a press breaks the tale', outcome: {next: state, later, page, voice}}) as const

const ignoredPresses = (state: State, later: State, page: Outcome['page'], voice?: Outcome['voice']) => {
  const cell = ignored(state, later, page, voice)
  return {open: cell, togglePause: cell, next: cell, nextOnLast: cell, previous: cell, previousOnFirst: cell, again: cell} as const
}

const closes = {risk: 'a press is lost', outcome: {next: 'closing', later: 'shut', page: 'none', voice: 'is quiet'}} as const
const closesLater = (state: State) =>
  ({risk: 'a press is lost', outcome: {next: state, later: 'shut', page: 'none', voice: 'is quiet'}}) as const
const turns = (page: 'previous' | 'next') =>
  ({risk: 'a press is lost', outcome: {next: 'turning', later: 'playing', page, voice: 'sounds'}}) as const
const finishes = {risk: 'a press is lost', outcome: {next: 'finishing', later: 'ended', page: 'none', voice: 'is quiet'}} as const

const telling = {
  close: closes,
  next: turns('next'),
  nextOnLast: finishes,
  previous: turns('previous')
} as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  shut: {
    ...ignoredPresses('shut', 'shut', 'none'),
    ...noVoice,
    open: {risk: 'a press is lost', outcome: {next: 'opening', later: 'playing', page: 'first', voice: 'sounds'}},
    close: ignored('shut', 'shut', 'none'),
    voiceIsPlayedOutside: refuses('shut', 'shut', 'none')
  },
  opening: {
    ...ignoredPresses('opening', 'playing', 'first', 'sounds'),
    ...noVoice,
    close: closesLater('opening'),
    voiceIsPlayedOutside: refuses('opening', 'playing', 'first', 'sounds')
  },
  waiting: {
    ...telling,
    open: ignored('waiting', 'playing', 'same', 'sounds'),
    again: ignored('waiting', 'playing', 'same', 'sounds'),
    previousOnFirst: ignored('waiting', 'playing', 'same', 'sounds'),
    togglePause: {risk: 'a press is lost', outcome: {next: 'paused', later: 'paused', page: 'same', voice: 'is quiet'}},
    voiceStarts: {risk: 'the tale gets stuck', outcome: {next: 'playing', later: 'playing', page: 'same', voice: 'sounds'}},
    voiceIsBlocked: {risk: 'the tale gets stuck', outcome: {next: 'paused', later: 'paused', page: 'same', voice: 'is quiet'}},
    voiceFails: {risk: 'the tale gets stuck', outcome: {next: 'silent', later: 'silent', page: 'same', voice: 'is quiet'}},
    voiceEndsPage: notHeardYet,
    voicePassesTurn: notHeardYet,
    voiceRanAhead: notHeardYet,
    voiceEndsTale: notHeardYet,
    voiceIsPausedOutside: {risk: 'the tale gets stuck', outcome: {next: 'playing', later: 'playing', page: 'same', voice: 'sounds'}},
    voiceIsPlayedOutside: notPaused
  },
  playing: {
    ...telling,
    open: ignored('playing', 'playing', 'same', 'sounds'),
    again: ignored('playing', 'playing', 'same', 'sounds'),
    previousOnFirst: ignored('playing', 'playing', 'same', 'sounds'),
    togglePause: {risk: 'a press is lost', outcome: {next: 'paused', later: 'paused', page: 'same', voice: 'is quiet'}},
    voiceStarts: alreadyStarted,
    voiceIsBlocked: alreadyStarted,
    voiceFails: {risk: 'the tale gets stuck', outcome: {next: 'silent', later: 'silent', page: 'same', voice: 'is quiet'}},
    voiceEndsPage: {risk: 'the voice and the page part', outcome: {next: 'turning', later: 'playing', page: 'next', voice: 'sounds'}},
    voicePassesTurn: {risk: 'the voice and the page part', outcome: {next: 'turning', later: 'playing', page: 'next', voice: 'sounds'}},
    voiceRanAhead: {risk: 'the voice and the page part', outcome: {next: 'playing', later: 'playing', page: 'next', voice: 'sounds'}},
    voiceEndsTale: {risk: 'the tale gets stuck', outcome: {next: 'finishing', later: 'ended', page: 'none', voice: 'is quiet'}},
    voiceIsPausedOutside: {risk: 'a press is lost', outcome: {next: 'paused', later: 'paused', page: 'same', voice: 'is quiet'}},
    voiceIsPlayedOutside: notPaused
  },
  silent: {
    ...telling,
    ...noVoice,
    open: ignored('silent', 'silent', 'same'),
    again: ignored('silent', 'silent', 'same'),
    previousOnFirst: ignored('silent', 'silent', 'same'),
    togglePause: {risk: 'a press is lost', outcome: {next: 'paused', later: 'paused', page: 'same', voice: 'is quiet'}},
    voiceIsPlayedOutside: notLoaded
  },
  paused: {
    ...telling,
    ...noVoice,
    open: ignored('paused', 'paused', 'same'),
    again: ignored('paused', 'paused', 'same'),
    previousOnFirst: ignored('paused', 'paused', 'same'),
    togglePause: {risk: 'a press is lost', outcome: {next: 'playing', later: 'playing', page: 'same', voice: 'sounds'}},
    voiceIsPlayedOutside: {risk: 'a press is lost', outcome: {next: 'playing', later: 'playing', page: 'same', voice: 'sounds'}}
  },
  turning: {
    ...ignoredPresses('turning', 'playing', 'next', 'sounds'),
    ...noVoice,
    close: closesLater('turning'),
    voiceIsPlayedOutside: refuses('turning', 'playing', 'next', 'sounds')
  },
  finishing: {
    ...ignoredPresses('finishing', 'ended', 'none'),
    ...noVoice,
    close: closesLater('finishing'),
    voiceIsPlayedOutside: refuses('finishing', 'ended', 'none')
  },
  ended: {
    ...ignoredPresses('ended', 'ended', 'none'),
    ...noVoice,
    close: closes,
    again: {risk: 'a press is lost', outcome: {next: 'opening', later: 'playing', page: 'first', voice: 'sounds'}},
    voiceIsPlayedOutside: refuses('ended', 'ended', 'none')
  },
  closing: {
    ...ignoredPresses('closing', 'shut', 'none'),
    ...noVoice,
    close: ignored('closing', 'shut', 'none'),
    voiceIsPlayedOutside: refuses('closing', 'shut', 'none')
  }
}
