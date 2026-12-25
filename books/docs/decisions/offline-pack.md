# One file for the pages of the app

## Context

The [app](../site.md#the-app-on-the-home-screen) stores the pages of the site and what they load before a press: 20 files with one tale, about 210 with the 50 tales that the build [counts with](../site.md). The proxy lets an address send 31 requests at once and then 10 a second, as `2-4` of [2-headers.md](/infra/docs/specs/2-headers.md) says. The files of a saved tale are not among them: they come one by one, as [saved-tale-files.md](saved-tale-files.md) decides. A stored page must come with the hashed files that it names, and a deploy can happen while an app stores a build.

## Options

- One request for each file that the store lacks. An update downloads only what changed. With 50 tales, the first install has to be spread over about 20 s, in which the reader may close the app, and a page that is asked for after another deploy belongs to another build than the [worker](worker-in-the-app.md).
- One file that the build writes, `assets/offline-<hash>.bin`, which the worker unpacks into its store. One request, whatever the number of tales, and everything in it belongs to one build. Each deploy that changes a page or its files makes the app download all of it again: about 390 KB with one tale and 3.4 MB with 50, both compressed. The covers take their place on the disk of the server three times.

## Decision

One file. Against one request for each file, the pages take one request of the install, however many tales there are, and cannot come from two builds. The larger updates reach only those who have the app.

## Consequences

- [offline.ts](../../build/offline.ts), the plugin `offline-shelf` in [vite.config.ts](../../vite.config.ts), [offline-store.ts](../../src/scripts/worker/offline-store.ts) and `copiesInSite` in [disk.ts](../../build/disk.ts).
- [site.md](../site.md#the-app-on-the-home-screen).
