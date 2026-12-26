# Paper theatre

## Context

A tale is about ten minutes of voice with pictures that move to its words. The first one came as a page with a three.js scene of its own. It has 43 pictures, 0.96 MB together, and a recording of 7.6 MB. The build checks how much of the VPS the books take, as [site.md](../site.md) says. Readers must be able to pause, turn pages, read along and ask for less motion, with the keyboard and with a screen reader. A tale that comes as a cartoon is a [movie](movies.md), and one of whole drawings an [accordion](accordion.md); this record covers neither.

## Options

- A video of each tale. Every browser plays it with its own controls, a phone draws nothing itself, and no change of code can touch a published tale. Ten minutes at 1080p and 2 Mbit/s take 150 MB, so 50 tales take 7.5 GB, more than the 5.7 GB free on the VPS on 2026-12-23. Cloudflare’s terms let it limit a zone that serves video, as [audio-storage.md](/blog/docs/decisions/audio-storage.md#context) says. The picture has one shape, so a phone held upright shows it as a strip. Nothing in it answers a wish for less motion.
- A page with a script of its own for each tale, as the first one came. A published tale never changes. Each new tale copies the theatre and its faults, and each copy needs its own checks of the keyboard, of small screens and of browsers.
- One theatre in three.js that reads each tale from its files. A tale takes about 8.6 MB, fits every screen, and gets the pause, the text, the calm mode and the fixes that the others have. three.js adds 139 KB to the first visit, the reader’s device needs WebGL, and a change of the theatre reaches every tale.

## Decision

One theatre in three.js. Against a video, a tale takes a seventeenth of the space, fills any screen, and can be paused, read and calmed by the page. Against a page for each tale, a fault is fixed once, and a new tale is a folder. The price is that a change of the theatre can move the figures of a published tale: a test holds a record of where they stand, as [tests.md](../tests.md) says.

## Consequences

- [src/scripts/theatre/](../../src/scripts/theatre/) and [package.json](../../package.json).
- [tales.md](../tales.md), [site.md](../site.md) and [tests.md](../tests.md).
