export type State =
  | 'shut'
  | 'opening'
  | 'starting'
  | 'playing'
  | 'wound'
  | 'silent'
  | 'pausedBeforeVoice'
  | 'pausedInVoice'
  | 'pausedWithoutVoice'
  | 'ended'
  | 'closing'

export type Event =
  | 'open'
  | 'close'
  | 'togglePause'
  | 'wind'
  | 'letGo'
  | 'again'
  | 'voiceStarts'
  | 'voiceIsBlocked'
  | 'voiceFails'
  | 'voiceBreaksOff'
  | 'movieEnds'
  | 'voiceIsPausedOutside'
  | 'voiceIsPlayedOutside'

export type Seen = Exclude<State, 'wound'> | 'waiting'
type Outcome = {
  readonly next: Seen
  readonly later: Seen
  readonly place: 'first' | 'same' | 'wound' | 'last'
  readonly voice: 'sounds' | 'is quiet'
}
type Risk =
  | 'a press is lost'
  | 'a press breaks the movie'
  | 'the voice and the movie part'
  | 'the movie gets stuck'
  | 'the voice sounds when the movie did not ask for it'

export type Cell = {readonly risk: Risk; readonly outcome: Outcome} | {readonly impossible: string}

const notStarting = {impossible: 'the movie asks for no voice in this state'} as const
const notPlaying = {impossible: 'the recording stands still in this state'} as const
const alreadyPlays = {impossible: 'the recording is already asked to play'} as const

const becomes = (risk: Risk, next: Seen, later: Seen, place: Outcome['place'] = 'same', voice: Outcome['voice'] = 'is quiet') =>
  ({risk, outcome: {next, later, place, voice}}) as const

const ignored = (state: Seen, later: Seen, place?: Outcome['place'], voice?: Outcome['voice']) =>
  becomes('a press breaks the movie', state, later, place, voice)

const refuses = (state: Seen, later: Seen, place?: Outcome['place'], voice?: Outcome['voice']) =>
  becomes('the voice sounds when the movie did not ask for it', state, later, place, voice)

const closes = {close: becomes('the voice sounds when the movie did not ask for it', 'closing', 'shut')} as const

const stands = {
  voiceStarts: notStarting,
  voiceIsBlocked: notStarting,
  voiceFails: notPlaying,
  voiceBreaksOff: notPlaying,
  movieEnds: notPlaying,
  voiceIsPausedOutside: notPlaying
} as const

const ignoresPresses = (state: Seen, later: Seen, place?: Outcome['place'], voice?: Outcome['voice']) => {
  const cell = ignored(state, later, place, voice)
  return {open: cell, togglePause: cell, wind: cell, letGo: cell, again: cell} as const
}

const waitsForHand = becomes('the voice and the movie part', 'waiting', 'waiting', 'wound')

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  shut: {
    ...stands,
    ...ignoresPresses('shut', 'shut', 'first'),
    open: becomes('a press is lost', 'opening', 'playing', 'first', 'sounds'),
    close: ignored('shut', 'shut', 'first'),
    voiceIsPlayedOutside: refuses('shut', 'shut', 'first')
  },
  opening: {
    ...stands,
    ...ignoresPresses('opening', 'playing', 'first', 'sounds'),
    close: becomes('a press is lost', 'closing', 'shut', 'first'),
    voiceIsPlayedOutside: refuses('opening', 'playing', 'first', 'sounds')
  },
  starting: {
    ...stands,
    ...closes,
    open: ignored('starting', 'starting'),
    letGo: ignored('starting', 'starting'),
    again: ignored('starting', 'starting'),
    togglePause: becomes('a press is lost', 'pausedInVoice', 'pausedInVoice'),
    wind: waitsForHand,
    voiceStarts: becomes('the movie gets stuck', 'playing', 'playing', 'same', 'sounds'),
    voiceIsBlocked: becomes('the movie gets stuck', 'pausedInVoice', 'pausedInVoice'),
    voiceFails: becomes('the movie gets stuck', 'silent', 'silent'),
    voiceIsPausedOutside: becomes('the voice and the movie part', 'pausedInVoice', 'pausedInVoice'),
    voiceIsPlayedOutside: alreadyPlays
  },
  playing: {
    ...stands,
    ...closes,
    open: ignored('playing', 'playing', 'same', 'sounds'),
    letGo: ignored('playing', 'playing', 'same', 'sounds'),
    again: ignored('playing', 'playing', 'same', 'sounds'),
    togglePause: becomes('a press is lost', 'pausedInVoice', 'pausedInVoice'),
    wind: waitsForHand,
    voiceFails: becomes('the movie gets stuck', 'silent', 'silent'),
    voiceBreaksOff: becomes('the movie gets stuck', 'silent', 'silent'),
    movieEnds: becomes('the movie gets stuck', 'ended', 'ended', 'last'),
    voiceIsPausedOutside: becomes('the voice and the movie part', 'pausedInVoice', 'pausedInVoice'),
    voiceIsPlayedOutside: alreadyPlays
  },
  wound: {
    ...stands,
    ...closes,
    open: ignored('waiting', 'waiting'),
    again: ignored('waiting', 'waiting'),
    letGo: becomes('a press is lost', 'waiting', 'playing', 'same', 'sounds'),
    togglePause: becomes('a press is lost', 'pausedBeforeVoice', 'pausedBeforeVoice'),
    wind: waitsForHand,
    voiceIsPlayedOutside: refuses('waiting', 'waiting')
  },
  silent: {
    ...stands,
    ...closes,
    open: ignored('silent', 'silent'),
    letGo: ignored('silent', 'silent'),
    again: ignored('silent', 'silent'),
    togglePause: becomes('a press is lost', 'pausedWithoutVoice', 'pausedWithoutVoice'),
    wind: waitsForHand,
    movieEnds: becomes('the movie gets stuck', 'ended', 'ended', 'last'),
    voiceIsPlayedOutside: refuses('silent', 'silent')
  },
  pausedBeforeVoice: {
    ...stands,
    ...closes,
    open: ignored('pausedBeforeVoice', 'pausedBeforeVoice'),
    letGo: ignored('pausedBeforeVoice', 'pausedBeforeVoice'),
    again: ignored('pausedBeforeVoice', 'pausedBeforeVoice'),
    togglePause: becomes('a press is lost', 'waiting', 'playing', 'same', 'sounds'),
    wind: becomes('the voice sounds when the movie did not ask for it', 'pausedBeforeVoice', 'pausedBeforeVoice', 'wound'),
    voiceIsPlayedOutside: becomes('the voice and the movie part', 'playing', 'playing', 'same', 'sounds')
  },
  pausedInVoice: {
    ...stands,
    ...closes,
    open: ignored('pausedInVoice', 'pausedInVoice'),
    letGo: ignored('pausedInVoice', 'pausedInVoice'),
    again: ignored('pausedInVoice', 'pausedInVoice'),
    togglePause: becomes('a press is lost', 'playing', 'playing', 'same', 'sounds'),
    wind: becomes('the voice sounds when the movie did not ask for it', 'pausedBeforeVoice', 'pausedBeforeVoice', 'wound'),
    voiceIsPlayedOutside: becomes('the voice and the movie part', 'playing', 'playing', 'same', 'sounds')
  },
  pausedWithoutVoice: {
    ...stands,
    ...closes,
    open: ignored('pausedWithoutVoice', 'pausedWithoutVoice'),
    letGo: ignored('pausedWithoutVoice', 'pausedWithoutVoice'),
    again: ignored('pausedWithoutVoice', 'pausedWithoutVoice'),
    togglePause: becomes('a press is lost', 'silent', 'silent'),
    wind: becomes('the voice sounds when the movie did not ask for it', 'pausedBeforeVoice', 'pausedBeforeVoice', 'wound'),
    voiceIsPlayedOutside: becomes('the voice and the movie part', 'silent', 'silent')
  },
  ended: {
    ...stands,
    ...ignoresPresses('ended', 'ended', 'last'),
    close: becomes('a press is lost', 'closing', 'shut', 'last'),
    again: becomes('a press is lost', 'waiting', 'playing', 'first', 'sounds'),
    voiceIsPlayedOutside: refuses('ended', 'ended', 'last')
  },
  closing: {
    ...stands,
    ...ignoresPresses('closing', 'shut'),
    close: ignored('closing', 'shut'),
    voiceIsPlayedOutside: refuses('closing', 'shut')
  }
}
