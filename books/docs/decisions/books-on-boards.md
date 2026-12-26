# Books on boards

## Context

Every tale and every [movie](movies.md) adds a book to the shelf, so the row of books outgrows the screen. At the size that two books have on a phone, a third one stands beyond the edge of a screen up to 567 px wide, and at the size of a wide screen a fifth one stands beyond the ends of the board. A cover carries its title, and a reader chooses the book by the title and the picture.

A screen with a pointer can show more of a book before the press. A phone has no pointer that could do it, and a touch on a book opens it.

## Options

| Option                                                                                                                                                 | Advantages                                                                                  | Drawbacks                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whole small books, three on a board of a narrow screen and four on a wider one, the next on a board below; five overlap on a board only with a pointer | Every title is seen, or comes out under the pointer or at the focus. One touch opens a book | On an upright phone, the third book makes them all smaller: 118 px wide in place of 160 on a screen of 390 px, and 95 px in place of 131 on one of 320 px, where a title is set in 8 px |
| Overlapping books on an upright phone too, four on a board, and a touch opens the book                                                                 | One board holds four books                                                                  | Three of four titles are cut, and nothing shows them before the book opens. At five, six and nine books it saves no board                                                               |
| Overlapping books on an upright phone, where the first touch brings a book out and the second opens it                                                 | One board holds four books, and each title can be seen                                      | Every book takes two touches, which a reader has to learn                                                                                                                               |
| One long board that scrolls sideways                                                                                                                   | Books keep the size that two have, and any number stands on one board                       | The books beyond the edge are out of sight                                                                                                                                              |
| One board with books at the size that two have                                                                                                         | The simplest page                                                                           | From the third book on, an upright phone cuts books off, and on a wide screen the fifth stands beyond the ends of the board                                                             |

## Decision

Whole small books on several boards, and an overlap only where there is a pointer. The reader sees every title without learning anything. That outweighs the height that an overlap would save on an upright phone: at most one board up to fifteen books, and about a quarter of the boards on a longer shelf.

## Consequences

- [site.md](../site.md): how many books a board holds and what the pointer and the focus do.
- [tests.md](../tests.md#what-the-tests-protect): the risk of a book that stands off its board or is covered.
- [shelf.css](../../src/styles/shelf.css) and [book.css](../../src/styles/book.css).
