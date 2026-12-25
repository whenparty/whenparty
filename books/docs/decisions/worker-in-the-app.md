# Service worker in the app only

## Context

The shelf opens without a network when a service worker has stored its files. On an iPhone, Safari and the [app on the Home Screen](../site.md#the-app-on-the-home-screen) keep separate stores: measured on the simulator with iOS 27.3, the app sees nothing that the site stored in Safari. Chrome on Android and on a computer keeps one store for both. The pages are light before a press, a promise that [tests.md](../tests.md#what-the-tests-protect) guards, and the files for the app weigh about 390 KB with one tale and grow with each tale, as [offline-pack.md](offline-pack.md) says.

## Options

- Register the worker for every visitor, as `www.nii.au` does, as [its rules for offline use](/nii-au/docs/caching.md#offline-use) say. In Chrome, the app then works without a network from its first start, and a visitor in a browser can open the shelf again without one. Every visitor downloads the files for the app, also those who never install it. In Safari these files do not help the app, and Safari deletes them after seven days of its use without a visit to the site, as [WebKit says](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/).
- Register it only in the app, when `display-mode` is `standalone`. A visit in a browser downloads nothing for the app but the manifest and, in Chrome, one icon of 28 KB. The app needs one start with a network before it works without one, also in Chrome.

## Decision

Only in the app. The reader it is for, a parent before a flight, opens the app at home, because on an iPhone nothing else can fill its store. Against registering it for every visitor, a visit in a browser gets heavier only by the manifest and, in Chrome, that icon, at the price of that one start in Chrome.

## Consequences

- [app.ts](../../src/scripts/app.ts).
- [site.md](../site.md#the-app-on-the-home-screen).
