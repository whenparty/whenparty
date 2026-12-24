# The service worker is written by hand

## Context

[sw.js](../../src/sw.js) answers pages from the network first and keeps the posts on the device, as [offline.md](../offline.md) says. [Workbox](https://developer.chrome.com/docs/workbox/modules/workbox-recipes), Google's library for service workers, has two recipes that the blog needs: a page that waits 3 s for the network, and an offline page and image in place of what is missing. The blog has no bundler, and its [Content-Security-Policy](../site.md) lets it load scripts only from its own address and that of Cloudflare's analytics.

## Options

- Workbox. Its makers maintain both recipes. The blog would still need code of its own for what the recipes lack: which posts the reader opened, their images, the pause between downloads, the order of the files, and an old post that stays whole until the new one is stored. It also needs a bundler, or a copy of the library on the blog that someone updates.
- By hand, with the behaviour and the 3 s of the recipes. One file holds all of it, and the blog gets no package that readers download. Its faults are the blog's own to find.

## Decision

By hand. The recipes would replace the smaller part of the code, at the price of a library to ship and update. The tests of [tests.md](../tests.md) look for the faults.

## Consequences

- [sw.js](../../src/sw.js) and [offline.md](../offline.md).
