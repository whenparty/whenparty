export type State =
  | 'resting'
  | 'pressed'
  | 'givenUp'
  | 'takenBack'
  | 'takenBackForAnother'
  | 'open'
  | 'leaving'
  | 'restingOnItsPage'
  | 'pressedOnItsPage'
  | 'givenUpOnItsPage'
  | 'openOnItsPage'
  | 'leavingOnItsPage'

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

export type Cell = {readonly risk: Risk; readonly later: Outcome | 'the page loads again'} | {readonly impossible: string}

const onShelf = {standing: 'none', address: 'shelf', text: false} as const
const bookOpen = {standing: 'the book', address: 'the book', text: false} as const
const anotherOpen = {standing: 'another', address: 'another', text: false} as const

const inert = {impossible: 'the shelf behind the open book is inert'} as const
const notAsked = {impossible: 'no theatre is asked for in this state'} as const
const notClosing = {impossible: 'a book shuts only after it was asked to close'} as const

const onlyBook = {impossible: 'the page of a tale has one book'} as const
const onItsPage = {standing: 'none', address: 'the book', text: false} as const
const withText = {risk: 'a browser that cannot draw the theatre gives no tale', later: {...onItsPage, text: true}} as const

const follows = (later: Outcome | 'the page loads again') => ({risk: 'the address and the book part', later}) as const

const loadsAgain = follows('the page loads again')
const awayFromItsPage = {addressOfShelf: loadsAgain, addressOfAnother: loadsAgain, pressAnother: onlyBook} as const

export const table: {readonly [S in State]: {readonly [E in Event]: Cell}} = {
  resting: {
    press: {risk: 'a press is lost', later: bookOpen},
    pressAnother: {risk: 'a press is lost', later: anotherOpen},
    leave: {risk: 'a press breaks the tale', later: onShelf},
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
    leave: {risk: 'a press is lost', later: onShelf},
    addressOfShelf: follows(onShelf),
    addressOfBook: follows(bookOpen),
    addressOfAnother: follows(anotherOpen),
    theatreArrives: {risk: 'a press is lost', later: bookOpen},
    theatreFails: withText,
    bookShuts: notClosing
  },
  givenUp: {
    press: {risk: 'a press breaks the tale', later: onShelf},
    pressAnother: {risk: 'a press breaks the tale', later: onShelf},
    leave: {risk: 'a press breaks the tale', later: onShelf},
    addressOfShelf: follows(onShelf),
    addressOfBook: follows(onShelf),
    addressOfAnother: follows(onShelf),
    theatreArrives: {risk: 'a press is lost', later: onShelf},
    theatreFails: {risk: 'a press is lost', later: onShelf},
    bookShuts: notClosing
  },
  takenBack: {
    press: {risk: 'a press is lost', later: bookOpen},
    pressAnother: {risk: 'a press is lost', later: anotherOpen},
    leave: {risk: 'a press breaks the tale', later: onShelf},
    addressOfShelf: follows(onShelf),
    addressOfBook: follows(bookOpen),
    addressOfAnother: follows(anotherOpen),
    theatreArrives: follows(onShelf),
    theatreFails: follows(onShelf),
    bookShuts: notClosing
  },
  takenBackForAnother: {
    press: {risk: 'a press is lost', later: bookOpen},
    pressAnother: {risk: 'a press breaks the tale', later: anotherOpen},
    leave: {risk: 'a press is lost', later: onShelf},
    addressOfShelf: follows(onShelf),
    addressOfBook: follows(bookOpen),
    addressOfAnother: follows(anotherOpen),
    theatreArrives: follows(anotherOpen),
    theatreFails: follows(anotherOpen),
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
  },
  restingOnItsPage: {
    ...awayFromItsPage,
    press: {risk: 'a press is lost', later: bookOpen},
    leave: {risk: 'a press breaks the tale', later: onItsPage},
    addressOfBook: follows(onItsPage),
    theatreArrives: notAsked,
    theatreFails: notAsked,
    bookShuts: notClosing
  },
  pressedOnItsPage: {
    ...awayFromItsPage,
    press: {risk: 'a press breaks the tale', later: bookOpen},
    leave: {risk: 'a press is lost', later: onItsPage},
    addressOfBook: follows(bookOpen),
    theatreArrives: {risk: 'a press is lost', later: bookOpen},
    theatreFails: withText,
    bookShuts: notClosing
  },
  givenUpOnItsPage: {
    ...awayFromItsPage,
    press: {risk: 'a press is lost', later: bookOpen},
    leave: {risk: 'a press breaks the tale', later: onItsPage},
    addressOfBook: follows(onItsPage),
    theatreArrives: {risk: 'a press is lost', later: onItsPage},
    theatreFails: {risk: 'a press is lost', later: onItsPage},
    bookShuts: notClosing
  },
  openOnItsPage: {
    ...awayFromItsPage,
    press: inert,
    leave: {risk: 'a press is lost', later: onItsPage},
    addressOfBook: follows(bookOpen),
    theatreArrives: notAsked,
    theatreFails: notAsked,
    bookShuts: notClosing
  },
  leavingOnItsPage: {
    ...awayFromItsPage,
    press: inert,
    leave: {risk: 'a press breaks the tale', later: onItsPage},
    addressOfBook: follows(onItsPage),
    theatreArrives: notAsked,
    theatreFails: notAsked,
    bookShuts: follows(onItsPage)
  }
}
