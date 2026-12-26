# Accordion

## Context

`mouse-and-mama-nastya` is a tale of 285 s told by 30 drawings of 3:2, each a whole page with its caption drawn in the picture. It came as a web page of its own, which stands them on a table as one folded strip and moves the camera from fold to fold with the voice, in a light and a blur of its own. The [paper theatre](paper-theatre.md) draws separate figures on spreads and has no place for a whole drawing. The app saves a paper tale and does not save a [movie](movies.md).

## Options

- A video of the page, shown as a movie. It needs no new code, and no change of code can touch it. At the size of `new-sun` for each second, it takes about 44 MB, against 3.9 MB of drawings and 2.8 MB of voice. The app does not save it, the reader has a slider in place of pages, a wish for less motion changes nothing, and a phone held upright shows it as a strip.
- The drawings in the paper theatre, one on each spread. The theatre exists and has every button. The strip, its light and its blur are lost, and a sentence of the voice that runs over two drawings breaks at the turn.
- The page as it came, on an address of its own. It looks as its makers saw it. It lacks the buttons, the text, the calm mode, the work without a network and the fixes that the other tales share.
- A third way to draw inside the shared book, beside the theatre and the movie. The reader gets the look of the page with the buttons, the text, the calm mode and the saving of a paper tale, and a phone held upright shows more folds. It adds code that only drawings of this kind use, the reader’s device draws each frame 10 to 26 times for the blur, and the light changes a shader of three.js, which an update of the library can break.

## Decision

A third way to draw inside the shared book. Against a video, the tale takes a seventh of the space, can be saved, turns page by page and can be calmed. Against the paper theatre, it keeps the look for which it was made. Against a page of its own, the reader meets the same book on the whole shelf. The price is a second drawing code to keep: its course is that of a movie, so that only the folds, the camera and the light are new, and a test in Node fails when three.js has taken away a place in its shader that the light needs.

## Consequences

- [src/scripts/accordion/](../../src/scripts/accordion/).
- [tales.md](../tales.md#an-accordion), [site.md](../site.md#an-accordion) and [tests.md](../tests.md).
