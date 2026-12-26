# Tab in the open book

## Context

The open book is a dialog, `#stage`, over a page that is inert. Tab goes through the buttons on the screen, from «На полку» to the last one, which is «Пауза» while the tale goes on and «Ещё раз» at its end. The code does nothing at the last one, so the browser moves the focus to its own bar, and from there back to «На полку». A native modal `<dialog>` does the same. While the focus is in the browser’s bar, the arrows, Space and Escape do not reach the book, and the tale goes on.

The [ARIA guide for modal dialogs](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) sends Tab from the last element to the first and Shift+Tab from the first to the last.

## Options

| Option                                           | Advantages                                                                                                       | Drawbacks                                                                                                   |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Tab leaves the last button for the browser’s bar | A reader without a mouse reaches the address and the tabs by Tab, as in an ordinary dialog, and it needs no code | The way back to the first button leads through the browser’s bar, where the keys do not control the book    |
| Tab goes round the buttons                       | Follows the ARIA guide, and the keys always reach the book                                                       | Tab no longer reaches the browser’s bar while the book is open, and it needs code in place of the browser’s |

## Decision

Tab leaves the last button for the browser’s bar. The way there stays the one that the reader knows from other pages, and this outweighs the presses of Tab that lead back to the book, where the keys work again. Neither option lets Tab reach the page behind the book.

## Consequences

- [keyboard.browser.test.ts](../../tests/keyboard.browser.test.ts): the step of Tab through the buttons of the open book.
- `#onKey` in [player.ts](../../src/scripts/player.ts), which leaves Tab to the browser.
