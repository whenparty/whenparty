export type State = 'follows' | 'scrolledByReader'
export type Event =
  | 'nextSentence'
  | 'filmStops'
  | 'readerScrolls'
  | 'readerDragsScrollbar'
  | 'readerPassesWithTab'
  | 'filmMoves'
  | 'textShownAgain'
  | 'windowChanges'

type Risk = 'the text on the screen differs from the voice' | 'the text moves away from the reader'
export type Cell = {readonly risk: Risk; readonly textStandsAt: 'the sentence of the voice' | 'the place of the reader'}

const atVoice = {risk: 'the text on the screen differs from the voice', textStandsAt: 'the sentence of the voice'} as const
const atReader = {risk: 'the text moves away from the reader', textStandsAt: 'the place of the reader'} as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  follows: {
    nextSentence: atVoice,
    filmStops: atVoice,
    readerScrolls: atReader,
    readerDragsScrollbar: atReader,
    readerPassesWithTab: atVoice,
    filmMoves: atVoice,
    textShownAgain: atVoice,
    windowChanges: atVoice
  },
  scrolledByReader: {
    nextSentence: atReader,
    filmStops: atReader,
    readerScrolls: atReader,
    readerDragsScrollbar: atReader,
    readerPassesWithTab: atReader,
    filmMoves: atVoice,
    textShownAgain: atVoice,
    windowChanges: atReader
  }
}
