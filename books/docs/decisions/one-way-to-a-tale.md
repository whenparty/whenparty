# One way to a tale

## Context

The section has three kinds of page: the front page, which links to the shelf Andrew’s Books; the shelf, which links to each tale; and the page of a tale, which links back to the shelf. The header of every page links to the front page. The shelf holds one tale.

WCAG 2.2 success criterion 2.4.5, Multiple Ways, at level AA, asks for more than one way to find a page within a set of pages, such as a list of the pages, a search or links between related pages. The page of a tale has one way: its book on the shelf.

## Options

| Option                                             | Advantages                                                                                  | Drawbacks                                                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| A tale is found only on its shelf                  | The front page shows shelves and nothing else, as it was designed, and a tale has one place | The page of a tale does not meet 2.4.5                                                                            |
| A link to the newest tale on the front page        | Meets 2.4.5 while the shelf holds one tale                                                  | A part on the front page that its design does not have. From the second tale on, only the newest has a second way |
| A list of all tales on the front page              | Meets 2.4.5 for every tale                                                                  | With one tale it is the link above. With many, the front page repeats the shelves                                 |
| Links from a tale to the next and the previous one | Meets 2.4.5 and leads a reader on to another tale                                           | Needs a second tale                                                                                               |

## Decision

A tale is found only on its shelf, while the section has one tale. A second way now adds a part to the front page that its design does not have, for a tale that stands one press behind the only shelf. So the page of a tale stays an exception to 2.4.5 until the second tale, when the choice is made again.

## Consequences

- [tests.md](../tests.md#wcag-22): the row of 2.4.5.
- [tales.md](../tales.md): what a second tale asks for.
