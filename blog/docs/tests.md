# Testing the blog

[check-blog.yml](/.github/workflows/check-blog.yml) runs the tests in CI, as [checks.md](/.github/docs/checks.md#the-checks) says. From `blog/`:

- `pnpm test` runs the service worker in Node against the state table [sw.states.js](../tests/sw.states.js), which holds what it does with a post that is not on the device, whose text is there, that is whole, or of which an earlier build left the text or all of it, and when a file or the network fails. To look for faults that it misses, as [mutation-tests.md](/docs/mutation-tests.md) says, run `node_modules/.bin/stryker run` from the root's packages in `blog/` with a copy of `stryker.config.json` whose `testFiles` is `tests/sw.test.js`, and `--mutate src/sw.js`.
- `sh tests/browser.sh` runs the browser tests in Docker, in Chromium and in WebKit, the engine of Safari. Arguments go to `playwright test`, such as `--project=webkit` or `-g "a deploy"`.

`browser.sh` builds two images and starts each behind the nginx proxy with the configs of `infra/`: the blog as it is, and the next build, in which [next-build.sh](../tests/next-build.sh) changes a post, an image and the styles, withdraws a post and adds 40. Every post with audio gets a silent recording. The browser reaches the proxies through [internet.js](../tests/internet.js), a server in the test that stands for the network and Cloudflare: it can disappear, answer late, refuse an address or switch to the next build, and it records every request that it does not refuse, those of the service worker included. It takes port 443, so the tests run one after another.

The blog has no specification. The tests in [sw.test.js](../tests/sw.test.js) and [offline.browser.test.js](../tests/offline.browser.test.js) guard these risks:

| Risk                                                                                                                                                                          | Threshold                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| A post that the reader opened lacks its text, styles or an image without a network, or another post lacks its text                                                            | every image of an opened post, a plate for every other image                                                |
| A page that is neither on the network nor on the device leaves the reader with the browser's error                                                                            |                                                                                                             |
| The reader sees an old version, files of old builds stay on the device, or a deploy that the device stored in part breaks a post                                              | the network's answer within 3 s is shown, 0 old files                                                       |
| The audio stays silent without a reason, or does not play when the network is back                                                                                            |                                                                                                             |
| The blog downloads what nobody asked for                                                                                                                                      | 0 images of posts that nobody opened, apart from the covers in the list, and 0 audio before the play button |
| The proxy refuses a request of a first visit by the limits of `2-4` in [2-headers.md](/infra/docs/specs/2-headers.md), or its Content-Security-Policy blocks a part of a page | 0 refused, 0 blocked, with over 40 posts                                                                    |
| The service worker answers a request that is not its own: the audio, a form or another site                                                                                   | 0 answers                                                                                                   |
| The page of [offline.njk](../src/offline.njk) or the line under the player breaks WCAG 2.2 AA                                                                                 | 0 violations of the rules of axe-core, light and dark                                                       |

## Fakes

| Fake               | Message or call                                                              | Tests with its real side                                                            |
| ------------------ | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `FakeInternet`     | passes a request to the proxy and its answer back, with the reader's address | not checked: no test goes through Cloudflare                                        |
| `FakeInternet`     | is not there                                                                 | [by hand](#by-hand)                                                                 |
| `FakeInternet`     | answers late or breaks off a request                                         | not checked: a real network does not do this on demand                              |
| `FakeCache`        | stores, finds, lists and deletes files, also by a path without its query     | [offline.browser.test.js](../tests/offline.browser.test.js)                         |
| `FakeNetwork`      | answers, answers late or fails                                               | [offline.browser.test.js](../tests/offline.browser.test.js)                         |
| `FakeNetwork`      | answers with a 500                                                           | not checked: the worker only reads `ok` of the answer                               |
| `FakeRegistration` | a newer worker is installing or waits, or this one is redundant              | not checked: a browser gives no way to hold a worker there while another one stores |
| `FakeWorkers`      | the worker takes over at once                                                | [offline.browser.test.js](../tests/offline.browser.test.js)                         |

## By hand

Playwright does not stand for Safari on iOS, and no test hears a screen reader. After a change of `sw.js`, `page.js` or the player:

- In the iOS Simulator, read a post without a network, as [offline.md](offline.md) says: an opened post has its images, another has plates, and a press of the player shows the line and asks the network once, which the log of the container shows, and once the network is back a press plays.
- With VoiceOver in Safari, press the player without a network: it says the line.
