export type State =
  | 'shut'
  | 'opening'
  | 'waiting'
  | 'starting'
  | 'playing'
  | 'afterWords'
  | 'silent'
  | 'pausedBeforeVoice'
  | 'pausedInVoice'
  | 'pausedAfterWords'
  | 'pausedWithoutVoice'
  | 'turning'
  | 'turningWithVoice'
  | 'finishing'
  | 'ended'
  | 'closing'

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
  | 'voiceLosesNetwork'
  | 'voiceBreaksOff'
  | 'voiceEndsPage'
  | 'voicePassesTurn'
  | 'voiceRanAhead'
  | 'voiceEndsTale'
  | 'voiceIsMovedBack'
  | 'voiceIsPausedOutside'
  | 'voiceIsPlayedOutside'

type Outcome = {
  readonly next: State
  readonly later: State
  readonly page: 'none' | 'first' | 'previous' | 'same' | 'next' | 'last'
  readonly voice: 'sounds' | 'is quiet'
  readonly atOnce?: 'sounds' | 'is quiet'
}
type Risk =
  | 'a press is lost'
  | 'a press breaks the tale'
  | 'the voice and the page part'
  | 'the tale gets stuck'
  | 'the voice sounds when the tale did not ask for it'

export type Cell = {readonly risk: Risk; readonly outcome: Outcome} | {readonly impossible: string}

const notStarting = {impossible: 'no page asks for its voice in this state'} as const
const notReading = {impossible: 'the recording does not move on in this state'} as const
const silentStill = {
  impossible: 'the show does not follow a recording that plays without sound to get leave, as in the table of the voice'
} as const
const alreadyQuiet = {impossible: 'the recording already stands still'} as const
const alreadyStarted = {impossible: 'the voice of the page has already started'} as const
const alreadyPlays = {impossible: 'the recording is already asked to play'} as const
const alreadyLost = {impossible: 'the page has already lost its voice'} as const
const nextTurn = {impossible: 'the next page passes its own turn once it stands, as in the row of playing'} as const

const outcomeOf = (risk: Risk, next: State, later: State, page: Outcome['page'], voice: Outcome['voice'], atOnce?: Outcome['atOnce']) =>
  ({risk, outcome: {next, later, page, voice, ...(atOnce && {atOnce})}}) as const

const refuses = (next: State, later: State, page: Outcome['page'], voice: Outcome['voice'] = 'is quiet') =>
  outcomeOf('the voice sounds when the tale did not ask for it', next, later, page, voice, 'is quiet')

const ignored = (state: State, later: State, page: Outcome['page'], voice: Outcome['voice'] = 'is quiet') =>
  outcomeOf('a press breaks the tale', state, later, page, voice)

const ignoredPresses = (state: State, later: State, page: Outcome['page'], voice?: Outcome['voice']) => {
  const cell = ignored(state, later, page, voice)
  return {open: cell, togglePause: cell, next: cell, nextOnLast: cell, previous: cell, previousOnFirst: cell, again: cell} as const
}

const ignoredWhileTelling = (state: State, later: State, page: Outcome['page'], voice?: Outcome['voice']) => {
  const cell = ignored(state, later, page, voice)
  return {open: cell, again: cell, previousOnFirst: cell} as const
}

const standsStill = {
  voiceStarts: notStarting,
  voiceIsBlocked: notStarting,
  voiceBreaksOff: notReading,
  voiceEndsPage: notReading,
  voicePassesTurn: notReading,
  voiceRanAhead: notReading,
  voiceEndsTale: notReading,
  voiceIsPausedOutside: alreadyQuiet
} as const

const survives = (state: State, later: State, page: Outcome['page'], voice?: Outcome['voice']) => {
  const cell = {...ignored(state, later, page, voice), risk: 'the tale gets stuck'} as const
  return {voiceFails: cell, voiceLosesNetwork: cell, voiceIsMovedBack: cell} as const
}

const lostBefore = (state: State, later: State, page: Outcome['page'], voice?: Outcome['voice']) => ({
  ...standsStill,
  ...survives(state, later, page, voice)
})

const closes = outcomeOf('a press is lost', 'closing', 'shut', 'none', 'is quiet', 'is quiet')
const closesLater = (state: State) => outcomeOf('a press is lost', state, 'shut', 'none', 'is quiet', 'is quiet')
const turns = (page: 'previous' | 'next') => outcomeOf('a press is lost', 'turning', 'playing', page, 'sounds', 'is quiet')
const pauses = (state: State) => outcomeOf('a press is lost', state, state, 'same', 'is quiet', 'is quiet')
const goesSilent = (page: 'same' | 'next' = 'same') => outcomeOf('the tale gets stuck', 'silent', 'silent', page, 'is quiet')

const telling = {
  close: closes,
  next: turns('next'),
  nextOnLast: outcomeOf('a press is lost', 'finishing', 'ended', 'none', 'is quiet', 'is quiet'),
  previous: turns('previous')
} as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  shut: {
    ...ignoredPresses('shut', 'shut', 'none'),
    ...lostBefore('shut', 'shut', 'none'),
    open: outcomeOf('a press is lost', 'opening', 'playing', 'first', 'sounds'),
    close: ignored('shut', 'shut', 'none'),
    voiceIsPlayedOutside: refuses('shut', 'shut', 'none')
  },
  opening: {
    ...ignoredPresses('opening', 'playing', 'first', 'sounds'),
    ...lostBefore('opening', 'playing', 'first', 'sounds'),
    close: closes,
    voiceIsPausedOutside: silentStill,
    voiceIsPlayedOutside: refuses('opening', 'playing', 'first', 'sounds')
  },
  waiting: {
    ...telling,
    ...ignoredWhileTelling('waiting', 'playing', 'same', 'sounds'),
    ...lostBefore('waiting', 'playing', 'same', 'sounds'),
    togglePause: pauses('pausedBeforeVoice'),
    voiceIsPlayedOutside: refuses('waiting', 'playing', 'same', 'sounds')
  },
  starting: {
    ...telling,
    ...standsStill,
    ...ignoredWhileTelling('starting', 'playing', 'same', 'sounds'),
    togglePause: pauses('pausedInVoice'),
    voiceStarts: outcomeOf('the tale gets stuck', 'playing', 'playing', 'same', 'sounds'),
    voiceIsBlocked: outcomeOf('the tale gets stuck', 'pausedInVoice', 'pausedInVoice', 'same', 'is quiet'),
    voiceFails: goesSilent(),
    voiceLosesNetwork: goesSilent(),
    voiceIsMovedBack: outcomeOf('the voice and the page part', 'starting', 'playing', 'same', 'sounds'),
    voiceIsPausedOutside: pauses('pausedInVoice'),
    voiceIsPlayedOutside: alreadyPlays
  },
  playing: {
    ...telling,
    ...ignoredWhileTelling('playing', 'playing', 'same', 'sounds'),
    togglePause: pauses('pausedInVoice'),
    voiceStarts: alreadyStarted,
    voiceIsBlocked: alreadyStarted,
    voiceFails: goesSilent(),
    voiceLosesNetwork: goesSilent(),
    voiceIsMovedBack: outcomeOf('the voice and the page part', 'playing', 'playing', 'same', 'sounds'),
    voiceBreaksOff: goesSilent(),
    voiceEndsPage: outcomeOf('the voice and the page part', 'turning', 'playing', 'next', 'sounds'),
    voicePassesTurn: outcomeOf('the voice and the page part', 'turningWithVoice', 'playing', 'next', 'sounds'),
    voiceRanAhead: outcomeOf('the voice and the page part', 'playing', 'playing', 'next', 'sounds'),
    voiceEndsTale: outcomeOf('the tale gets stuck', 'afterWords', 'ended', 'none', 'is quiet'),
    voiceIsPausedOutside: pauses('pausedInVoice'),
    voiceIsPlayedOutside: alreadyPlays
  },
  afterWords: {
    ...telling,
    ...standsStill,
    ...ignoredWhileTelling('afterWords', 'ended', 'none'),
    previousOnFirst: ignored('afterWords', 'playing', 'next', 'sounds'),
    togglePause: pauses('pausedAfterWords'),
    ...survives('afterWords', 'ended', 'none'),
    voiceIsPlayedOutside: refuses('afterWords', 'ended', 'none')
  },
  silent: {
    ...telling,
    ...standsStill,
    ...ignoredWhileTelling('silent', 'silent', 'same'),
    voiceIsMovedBack: ignored('silent', 'silent', 'same'),
    togglePause: pauses('pausedWithoutVoice'),
    voiceFails: alreadyLost,
    voiceLosesNetwork: alreadyLost,
    voiceIsPlayedOutside: refuses('silent', 'silent', 'same')
  },
  pausedBeforeVoice: {
    ...telling,
    ...ignoredWhileTelling('pausedBeforeVoice', 'pausedBeforeVoice', 'same'),
    ...lostBefore('pausedBeforeVoice', 'pausedBeforeVoice', 'same'),
    togglePause: outcomeOf('a press is lost', 'waiting', 'playing', 'same', 'sounds', 'is quiet'),
    voiceIsPlayedOutside: refuses('waiting', 'playing', 'same', 'sounds')
  },
  pausedInVoice: {
    ...telling,
    ...ignoredWhileTelling('pausedInVoice', 'pausedInVoice', 'same'),
    ...lostBefore('pausedInVoice', 'pausedInVoice', 'same'),
    togglePause: outcomeOf('a press is lost', 'playing', 'playing', 'same', 'sounds'),
    voiceIsPlayedOutside: outcomeOf('a press is lost', 'playing', 'playing', 'same', 'sounds', 'sounds')
  },
  pausedAfterWords: {
    ...telling,
    ...standsStill,
    ...ignoredWhileTelling('pausedAfterWords', 'pausedAfterWords', 'same'),
    togglePause: outcomeOf('the tale gets stuck', 'afterWords', 'ended', 'none', 'is quiet', 'is quiet'),
    ...survives('pausedAfterWords', 'pausedAfterWords', 'same'),
    voiceIsPlayedOutside: refuses('afterWords', 'ended', 'none')
  },
  pausedWithoutVoice: {
    ...telling,
    ...standsStill,
    ...ignoredWhileTelling('pausedWithoutVoice', 'pausedWithoutVoice', 'same'),
    voiceIsMovedBack: ignored('pausedWithoutVoice', 'pausedWithoutVoice', 'same'),
    togglePause: outcomeOf('a press is lost', 'silent', 'silent', 'same', 'is quiet'),
    voiceFails: alreadyLost,
    voiceLosesNetwork: alreadyLost,
    voiceIsPlayedOutside: refuses('silent', 'silent', 'same')
  },
  turning: {
    ...ignoredPresses('turning', 'playing', 'next', 'sounds'),
    ...lostBefore('turning', 'playing', 'next', 'sounds'),
    close: closesLater('turning'),
    voiceIsPlayedOutside: refuses('turning', 'playing', 'next', 'sounds')
  },
  turningWithVoice: {
    ...ignoredPresses('turningWithVoice', 'playing', 'next', 'sounds'),
    close: closesLater('turning'),
    voiceStarts: alreadyStarted,
    voiceIsBlocked: alreadyStarted,
    voiceFails: {risk: 'the tale gets stuck', outcome: {next: 'turning', later: 'silent', page: 'next', voice: 'is quiet'}},
    voiceLosesNetwork: {risk: 'the tale gets stuck', outcome: {next: 'turning', later: 'silent', page: 'next', voice: 'is quiet'}},
    voiceBreaksOff: {risk: 'the tale gets stuck', outcome: {next: 'turning', later: 'silent', page: 'next', voice: 'is quiet'}},
    voiceEndsPage: outcomeOf('the voice and the page part', 'turningWithVoice', 'playing', 'last', 'sounds'),
    voicePassesTurn: nextTurn,
    voiceIsMovedBack: outcomeOf('the voice and the page part', 'turningWithVoice', 'playing', 'next', 'sounds'),
    voiceRanAhead: outcomeOf('the voice and the page part', 'turningWithVoice', 'playing', 'last', 'sounds'),
    voiceEndsTale: outcomeOf('the tale gets stuck', 'turning', 'ended', 'none', 'is quiet'),
    voiceIsPausedOutside: outcomeOf('a press is lost', 'turning', 'pausedInVoice', 'next', 'is quiet', 'is quiet'),
    voiceIsPlayedOutside: alreadyPlays
  },
  finishing: {
    ...ignoredPresses('finishing', 'ended', 'none'),
    ...lostBefore('finishing', 'ended', 'none'),
    close: closesLater('finishing'),
    voiceIsPlayedOutside: refuses('finishing', 'ended', 'none')
  },
  ended: {
    ...ignoredPresses('ended', 'ended', 'none'),
    ...lostBefore('ended', 'ended', 'none'),
    close: closes,
    again: outcomeOf('a press is lost', 'opening', 'playing', 'first', 'sounds'),
    voiceIsPlayedOutside: refuses('ended', 'ended', 'none')
  },
  closing: {
    ...ignoredPresses('closing', 'shut', 'none'),
    ...lostBefore('closing', 'shut', 'none'),
    close: ignored('closing', 'shut', 'none'),
    voiceIsPlayedOutside: refuses('closing', 'shut', 'none')
  }
}
