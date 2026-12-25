# The files of a saved tale

## Context

In the [app](../site.md#the-app-on-the-home-screen), «Сохранить» stores a tale so that it plays without a network. The reader it is for, a parent before a flight, saves it at home and cannot repair it in the plane. A tale is 8.6 MB, of which the voice is 7.6 MB. A deploy that changes the theatre or the scenes changes the names of the files that the shelf asks for, and a corrected recording gets a new name too. Each build of the shelf has a store of its own, as [offline-pack.md](offline-pack.md) decides, which goes when the next build takes over.

## Options

- The tale in the store of the shelf. One store holds all that a build needs, and nothing has to be tidied apart. Every deploy loads the voice of each saved tale again or copies it.
- The tale in a store of its own, and the page loads the changed files after the new build has opened. The new build reaches the app at once. Between that start and the last file, the tale does not play without a network, although its button said «Сохранено» the day before.
- The tale in a store of its own, and a new worker finishes its install only with the changed files of the saved tales. Only what changed is loaded, and until it has come, the app opens without a network with the earlier shelf and the earlier tale. A file that does not load also holds back the new shelf, until a later start of the app loads it.

## Decision

A store of its own, and a worker that waits. Against the store of the shelf, a deploy costs a reader only the files that changed. Against loading from the page, a saved tale plays without a network at any moment, at the price of a shelf that can be a few starts late without a network.

## Consequences

- [saved-tales.ts](../../src/scripts/worker/saved-tales.ts), [kept-tales.ts](../../src/scripts/kept-tales.ts) and [tales.ts](../../build/tales.ts).
- [site.md](../site.md#a-saved-tale).
