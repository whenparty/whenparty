# One way to a tale

## Context

The section has three kinds of page: the front page, which links to the shelf Andrew’s Books; the shelf, which links to each tale; and the page of a tale, which links back to the shelf. The header of every page links to the front page. The shelf holds two tales.

WCAG 2.2 success criterion 2.4.5, Multiple Ways, at level AA, asks for more than one way to find a page within a set of pages, such as a list of the pages, a search or links between related pages. The page of a tale has one way: its book on the shelf.

## Options

| Option                                             | Advantages                                                                                  | Drawbacks                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| A tale is found only on its shelf                  | The front page shows shelves and nothing else, as it was designed, and a tale has one place | The page of a tale does not meet 2.4.5                                                    |
| A link to the newest tale on the front page        | The newest tale meets 2.4.5                                                                 | A part on the front page that its design does not have. The other tales do not meet 2.4.5 |
| A list of all tales on the front page              | Meets 2.4.5 for every tale                                                                  | The front page repeats the shelves                                                        |
| Links from a tale to the next and the previous one | Meets 2.4.5 and leads a reader on to another tale                                           | A part in the design of the open book or of the page of a tale                            |

## Decision

A tale is found only on its shelf until the user chooses a second way, which the second tale brought up. With one tale, a second way added a part to the front page that its design does not have, for a tale that stands one press behind the only shelf. Until the choice, the page of a tale is an exception to 2.4.5.

## Consequences

- [tests.md](../tests.md#wcag-22): the row of 2.4.5.
- [tales.md](../tales.md): the second way to propose.
