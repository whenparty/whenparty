# The picture of the front page

## Context

The front page has one card, which leads to the shelf. Its picture shows four books on a board under clouds, with `mouse-and-bird` in front. The page is to be as light as it can reasonably be, and the books on the card do not move. The picture is 325 to 330 px wide on a phone 390 px wide and in a window 1440 px wide, and up to 680 px in a window with one column of cards. The sizes below are compressed, measured in Chrome on 2026-12-28. The app stores every picture that a page names, as [offline-pack.md](offline-pack.md) decides.

## Options

- The live parts of the shelf: covers, clouds and a board, with their templates and styles. The picture follows the cover of `mouse-and-bird` by itself and is sharp at any size. It takes 124 KB in six files, or 56 KB in three without the pictures that the front cover hides, and every movement that the styles of the shelf give a book has to be undone for the card.
- One drawn picture, 1344 px wide: 36 KB in one file. The front page and then the shelf together load 524 KB in place of 558 KB, but 57 KB of it, the pictures of the cover of `mouse-and-bird`, come only on the shelf. This width gives two pixels for each point of the widest card and four on an upright phone. Someone has to draw it again after a change of the cover or of the look of the shelf, and no test sees a picture that is behind.
- The same picture in several sizes. A wide window would load about 20 KB in place of 36 KB, but the app would store every size.
- A stylesheet of its own for the front page, beside any of these. The page would load 6 KB less. The shelf, the only page of the site that the front page leads to, would then show nothing until 7.5 KB of styles have come, which it now finds in the cache.

## Decision

One drawn picture in one size, with the title as text over it, and the stylesheet of the whole site. It is the lightest of the pictures that are sharp on every width of the card and add little to the app. The cover of `mouse-and-bird` rarely changes. A stylesheet of its own would save 6 KB here and hold up the shelf, the next page, by 7.5 KB. The title stays text, so that other words need no new picture.

## Consequences

- [site.md](../site.md): how the picture is drawn again and what has to change with it.
- [tests.md](../tests.md#by-hand): the look at the picture by hand.
- [draw.ts](../../scripts/front-picture/draw.ts) and [front.css](../../src/styles/front.css).
