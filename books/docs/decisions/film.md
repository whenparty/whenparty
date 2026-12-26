# Film

## Context

A tale can come as a cartoon: «Новое солнце» is a video of 12 minutes with the voice in it, which the model MiniMax H3 made from drawn pictures. The [paper theatre](paper-theatre.md) draws pages of single figures and cannot play it. The cartoon stands on the shelf as a book beside the others, with the same buttons, the pause and the text. At 1280×704 it takes about 109 MB with no loss that an eye sees; the VPS sends at most 1000 GB a month, which is about 9000 whole showings, and had 5.7 GB free on 2026-12-23. The licence of the model [closes some countries](../film-countries.md).

## Options

- The video in the browser’s own player. It needs no work, and its buttons differ from those of a book and know nothing of the text.
- The video inside the shared book. The shelf, the buttons, the pause and the text are shared, and the picture and the voice are one file, which cannot part.
- A scene that a script draws from separate pictures, as the paper theatre does. It takes less of the network and has a calm mode, and a script cannot draw what the model has made.
- The tale told again in the paper theatre. One theatre plays everything, and the tale loses the cartoon.

For the size of the video:

- One file for every screen. A phone gets as much as a computer, about 9 MB a minute.
- Several sizes in short parts, HLS. A slow network gets a smaller picture. Chrome needs a library for it, and each film becomes hundreds of files.

For [«Сохранить»](../site.md#a-saved-tale):

- The app saves a film like a paper tale. It would play without a network, and take about 109 MB of a phone, against 9 MB of a paper tale.
- The app does not save a film. The reader of a film needs a network.

## Decision

The video inside the shared book, in one file, and the app does not save it. The reader gets the same book whatever plays in it. One file outweighs HLS while the section has one film: a library and hundreds of files for each film would serve only the readers on a slow network. Not saving outweighs saving, because one film takes as much of a phone as twelve paper tales. A network under about 1.3 Mbit/s is too slow for the film, and its reader has the text and the plain player on the page of the tale.

## Consequences

- [src/scripts/film/](../../src/scripts/film/) and [nginx.conf](../../nginx.conf).
- [tales.md](../tales.md#a-film), [site.md](../site.md#a-film), [film-countries.md](../film-countries.md) and [tests.md](../tests.md).
