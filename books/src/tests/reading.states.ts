export type State = 'resting' | 'pressed' | 'takenBack' | 'open' | 'leaving'

export type Event =
  | 'press'
  | 'pressAnother'
  | 'leave'
  | 'addressOfShelf'
  | 'addressOfBook'
  | 'addressOfAnother'
  | 'theatreArrives'
  | 'theatreFails'
  | 'bookShuts'

type Outcome = {
  readonly standing: 'none' | 'the book' | 'another'
  readonly address: 'shelf' | 'the book' | 'another'
  readonly text: boolean
}
type Risk =
  'a press is lost' | 'a press breaks the tale' | 'the address and the book part' | 'a browser that cannot draw the theatre gives no tale'

export type Cell = {readonly risk: Risk; readonly later: Outcome} | {readonly impossible: string}

const onShelf = {standing: 'none', address: 'shelf', text: false} as const
const bookOpen = {standing: 'the book', address: 'the book', text: false} as const
const anotherOpen = {standing: 'another', address: 'another', text: false} as const

const inert = {impossible: 'the shelf behind the open book is inert'} as const
const noButtons = {impossible: 'the buttons of the book are not on the screen yet'} as const
const notAsked = {impossible: 'no theatre is asked for in this state'} as const
const notClosing = {impossible: 'a book shuts only after it was asked to close'} as const

const follows = (later: Outcome) => ({risk: 'the address and the book part', later}) as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  resting: {
    press: {risk: 'a press is lost', later: bookOpen},
    pressAnother: {risk: 'a press is lost', later: anotherOpen},
    leave: noButtons,
    addressOfShelf: follows(onShelf),
    addressOfBook: follows(bookOpen),
    addressOfAnother: follows(anotherOpen),
    theatreArrives: notAsked,
    theatreFails: notAsked,
    bookShuts: notClosing
  },
  pressed: {
    press: {risk: 'a press breaks the tale', later: bookOpen},
    pressAnother: {risk: 'a press breaks the tale', later: bookOpen},
    leave: noButtons,
    addressOfShelf: follows(onShelf),
    addressOfBook: follows(bookOpen),
    addressOfAnother: follows(anotherOpen),
    theatreArrives: {risk: 'a press is lost', later: bookOpen},
    theatreFails: {
      risk: 'a browser that cannot draw the theatre gives no tale',
      later: {standing: 'none', address: 'the book', text: true}
    },
    bookShuts: notClosing
  },
  takenBack: {
    press: {risk: 'a press is lost', later: bookOpen},
    pressAnother: {risk: 'a press is lost', later: anotherOpen},
    leave: noButtons,
    addressOfShelf: follows(onShelf),
    addressOfBook: follows(bookOpen),
    addressOfAnother: follows(anotherOpen),
    theatreArrives: follows(onShelf),
    theatreFails: follows(onShelf),
    bookShuts: notClosing
  },
  open: {
    press: inert,
    pressAnother: inert,
    leave: {risk: 'a press is lost', later: onShelf},
    addressOfShelf: follows(onShelf),
    addressOfBook: follows(bookOpen),
    addressOfAnother: follows(anotherOpen),
    theatreArrives: notAsked,
    theatreFails: notAsked,
    bookShuts: notClosing
  },
  leaving: {
    press: inert,
    pressAnother: inert,
    leave: {risk: 'a press breaks the tale', later: onShelf},
    addressOfShelf: follows(onShelf),
    addressOfBook: follows(bookOpen),
    addressOfAnother: follows(anotherOpen),
    theatreArrives: notAsked,
    theatreFails: notAsked,
    bookShuts: {risk: 'the address and the book part', later: onShelf}
  }
}
