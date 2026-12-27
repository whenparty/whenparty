export type State =
  | 'withoutText'
  | 'withText'
  | 'silenced'
  | 'silencedWithoutText'
  | 'voiceless'
  | 'voicelessWithoutText'
  | 'voicelessAndSilenced'
  | 'voiceCameBack'
  | 'paused'
  | 'pausedAndSilenced'
  | 'turnedByReader'
  | 'over'
  | 'overAndSilenced'
  | 'closedMovie'
  | 'closedMovieWithoutText'

export type Event =
  | 'pressSound'
  | 'pressText'
  | 'pressPause'
  | 'readerTurnsPage'
  | 'taleTurnsPage'
  | 'voiceFails'
  | 'voiceComesBack'
  | 'taleEnds'
  | 'pressAgain'
  | 'anotherReading'
  | 'closedMovieOpens'

type Outcome = {
  readonly sound: 'on' | 'off' | 'gone'
  readonly text: 'on' | 'off' | 'gone'
  readonly pause: 'Пауза' | 'Слушать' | 'Продолжить'
  readonly news: 'nothing' | 'the page' | 'the page before' | 'the voice did not load'
}
type Risk =
  | 'the reader cannot turn the voice off'
  | 'the text on the screen differs from the voice'
  | 'a button promises what it does not do'
  | 'a screen reader does not know where it is'
  | 'a tale without a voice says nothing'
  | 'a viewer loses the text of a movie where its picture is closed'
  | 'a viewer of a closed movie finds the text of the other books changed by it'

export type Cell = {readonly risk: Risk; readonly outcome: Outcome} | {readonly impossible: string}

const noSound = {impossible: 'a tale without a voice, and the end, have no «Звук»'} as const
const noText = {impossible: 'the end has no «Текст»'} as const
const noPage = {impossible: 'no page stands after the end'} as const
const onlyAtTheEnd = {impossible: '«Ещё раз» stands only at the end'} as const
const notLost = {impossible: 'the voice is not lost'} as const
const alreadyLost = {impossible: 'the voice is already lost'} as const
const standsStill = {impossible: 'a paused tale turns no page by itself'} as const
const pageStillTurns = {impossible: 'the page that the reader turned has not come yet'} as const

const withoutText = {sound: 'on', text: 'off', pause: 'Пауза', news: 'nothing'} as const
const withText = {...withoutText, text: 'on'} as const
const silenced = {...withText, sound: 'off'} as const
const silencedWithoutText = {...withoutText, sound: 'off'} as const
const voiceless = {...withText, sound: 'gone', news: 'the voice did not load'} as const
const voicelessWithoutText = {...voiceless, text: 'off'} as const
const over = {...withoutText, sound: 'gone', text: 'gone'} as const
const turned = {...withoutText, news: 'the page'} as const

const silences = (outcome: Outcome) => ({risk: 'the reader cannot turn the voice off', outcome}) as const
const shows = (outcome: Outcome) => ({risk: 'the text on the screen differs from the voice', outcome}) as const
const promises = (outcome: Outcome) => ({risk: 'a button promises what it does not do', outcome}) as const
const announces = (outcome: Outcome) => ({risk: 'a screen reader does not know where it is', outcome}) as const
const speaks = (outcome: Outcome) => ({risk: 'a tale without a voice says nothing', outcome}) as const
const keepsForOthers = (outcome: Outcome) =>
  ({risk: 'a viewer of a closed movie finds the text of the other books changed by it', outcome}) as const
const opensWithText = {risk: 'a viewer loses the text of a movie where its picture is closed', outcome: withText} as const

const reads = (now: Outcome, pause: 'Слушать' | 'Продолжить', readAgain: Outcome) =>
  ({
    pressPause: promises({...now, pause}),
    readerTurnsPage: announces({...now, news: 'the page'}),
    taleTurnsPage: announces(now),
    voiceFails: speaks(voiceless),
    voiceComesBack: notLost,
    taleEnds: promises({...over, news: now.news}),
    pressAgain: onlyAtTheEnd,
    anotherReading: silences(readAgain),
    closedMovieOpens: opensWithText
  }) as const

const lost = {
  pressSound: noSound,
  voiceFails: alreadyLost
} as const

const ended = {
  pressSound: noSound,
  pressText: noText,
  pressPause: noPage,
  readerTurnsPage: noPage,
  taleTurnsPage: noPage,
  voiceFails: noPage,
  voiceComesBack: noPage,
  taleEnds: noPage,
  closedMovieOpens: opensWithText
} as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  withoutText: {
    ...reads(withoutText, 'Слушать', withoutText),
    pressSound: silences(silenced),
    pressText: shows(withText)
  },
  withText: {
    ...reads(withText, 'Слушать', withText),
    pressSound: silences(silenced),
    pressText: shows(withoutText)
  },
  silenced: {
    ...reads(silenced, 'Продолжить', withText),
    pressSound: silences(withText),
    pressText: shows(silencedWithoutText)
  },
  silencedWithoutText: {
    ...reads(silencedWithoutText, 'Продолжить', withoutText),
    pressSound: silences(withoutText),
    pressText: shows(silenced)
  },
  voiceless: {
    ...reads(voiceless, 'Продолжить', withText),
    ...lost,
    pressText: shows(voicelessWithoutText),
    voiceComesBack: promises({...withText, news: 'the page'})
  },
  voicelessWithoutText: {
    ...reads(voicelessWithoutText, 'Продолжить', withoutText),
    ...lost,
    pressText: shows(voiceless),
    voiceComesBack: promises(turned)
  },
  voicelessAndSilenced: {
    ...reads(voiceless, 'Продолжить', withText),
    ...lost,
    pressText: shows(voicelessWithoutText),
    voiceComesBack: promises({...silenced, news: 'the page'})
  },
  voiceCameBack: {
    ...reads(turned, 'Слушать', withoutText),
    taleTurnsPage: announces({...turned, news: 'the page before'}),
    taleEnds: promises({...over, news: 'the page before'}),
    pressSound: silences({...silenced, news: 'the page'}),
    pressText: shows({...withText, news: 'the page'})
  },
  paused: {
    ...reads(withoutText, 'Слушать', withoutText),
    pressSound: silences({...silenced, pause: 'Продолжить'}),
    pressText: shows({...withText, pause: 'Слушать'}),
    pressPause: promises(withoutText),
    taleTurnsPage: standsStill,
    voiceFails: speaks({...withoutText, pause: 'Слушать'})
  },
  pausedAndSilenced: {
    ...reads(silenced, 'Продолжить', withText),
    pressSound: silences({...withText, pause: 'Слушать'}),
    pressText: shows({...silencedWithoutText, pause: 'Продолжить'}),
    pressPause: promises(silenced),
    taleTurnsPage: standsStill,
    voiceFails: speaks({...silenced, pause: 'Продолжить'})
  },
  turnedByReader: {
    pressSound: silences({...silenced, news: 'the page'}),
    pressText: shows({...withText, news: 'the page'}),
    pressPause: announces(turned),
    readerTurnsPage: announces(turned),
    taleTurnsPage: pageStillTurns,
    voiceFails: announces(turned),
    voiceComesBack: notLost,
    taleEnds: pageStillTurns,
    pressAgain: onlyAtTheEnd,
    anotherReading: announces(withoutText),
    closedMovieOpens: opensWithText
  },
  over: {
    ...ended,
    pressAgain: announces(withoutText),
    anotherReading: silences(withoutText)
  },
  overAndSilenced: {
    ...ended,
    pressAgain: silences(silenced),
    anotherReading: silences(withText)
  },
  closedMovie: {
    ...reads(withText, 'Слушать', withoutText),
    pressSound: silences(silenced),
    pressText: shows(withoutText),
    anotherReading: keepsForOthers(withoutText)
  },
  closedMovieWithoutText: {
    ...reads(withoutText, 'Слушать', withText),
    pressSound: silences(silenced),
    pressText: shows(withText),
    anotherReading: keepsForOthers(withText)
  }
}
