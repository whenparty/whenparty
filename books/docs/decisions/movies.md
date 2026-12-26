# Movies

## Context

A tale can come as a cartoon: `new-sun` is a video of 12 minutes with the voice in it, which the model MiniMax H3 made from drawn pictures. The [paper theatre](paper-theatre.md) draws pages of single figures and cannot play it. At 1280×704 it takes about 109 MB with no loss that an eye sees; the disk of the VPS had 5.7 GB free on 2026-12-23. The licence of the model [closes some countries](../movie-countries.md).

## Options

For the place of a movie:

- A shelf or a section of its own. A viewer who wants a cartoon finds it at once. The same tales then stand in two places by the way they are drawn.
- The shelf of the books. Every tale has its place there, whatever its form. The cover does not say that a video opens from it.

For what plays it:

- The video in the browser’s own player. It needs no work, and its buttons differ from those of a book and know nothing of the text.
- The video inside the shared book. The shelf, the buttons, the pause and the text are shared, and the picture and the voice are one file, which cannot part.
- A scene that a script draws from separate pictures, as the paper theatre does. It takes less of the network and has a calm mode, and a script cannot draw what the model has made.
- The tale told again in the paper theatre. One theatre plays everything, and the tale loses the cartoon.

For the size of the video:

- One file for every screen. A phone gets as much as a computer, about 9 MB a minute.
- Several sizes in short parts, HLS. A slow network gets a smaller picture. Chrome needs a library for it, and each movie becomes hundreds of files.

For [«Сохранить»](../site.md#a-saved-tale):

- The app saves a movie like a paper tale. It would play without a network, and take about 109 MB of a phone, against 9 MB of a paper tale.
- The app does not save a movie. The reader of a movie needs a network.

## Decision

The shelf of the books, the video inside the shared book, in one file, and the app does not save it. A book is its text, and paper figures or a video are only its form, so a movie is a book and needs no place of its own. The reader gets the same book whatever plays in it. One file outweighs HLS while the section has one movie: a library and hundreds of files for each movie would serve only the readers on a slow network. Not saving outweighs saving, because one movie takes as much of a phone as twelve paper tales. A network under about 1.3 Mbit/s is too slow for the movie, and its reader has the text and the plain player on the page of the tale.

## Consequences

- [src/scripts/movie/](../../src/scripts/movie/) and [nginx.conf](../../nginx.conf).
- [tales.md](../tales.md#a-movie), [site.md](../site.md#a-movie), [movie-countries.md](../movie-countries.md) and [tests.md](../tests.md).
