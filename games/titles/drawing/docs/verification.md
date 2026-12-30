# Verification

Run the first three from `games/` and the last from the root of the repository:

- `pnpm --filter @whenparty/drawing test` runs the tests in [src/tests/](../src/tests/) in Node, apart from those that end in [`.browser.test.ts`](/docs/conventions/tests.md#where-a-check-runs).
- `pnpm test:browser titles/drawing` runs the tests that end in `.browser.test.ts`, the paths of a person through the page, as [browser-tests.md](../../../docs/browser-tests.md) says.
- `pnpm --filter @whenparty/drawing typecheck` checks the types of `src/` and `vite.config.ts`.
- `pnpm mutate games/titles/drawing` runs its [mutation tests](/docs/mutation-tests.md), which takes hours for the whole folder and minutes for one file named after `--mutate`. A file that begins with `Stryker disable all` is left out: most of these only draw, [offline.ts](../src/offline.ts) and [worker.ts](../src/worker/worker.ts) run only in a built page, and [stories.ts](../src/road/stories.ts) and [ideas.ts](../src/scribble/ideas.ts) also decide what a vehicle collects and which shapes a creature suits, so a fault there shows only when a test of a story or a figure fails.

The tests in Node that check the page open it with `openPage` of [src/page.ts](../src/page.ts) in a document that jsdom emulates from [index.html](../index.html), through [jsdom-page.ts](../src/tests/jsdom-page.ts): a person presses buttons and draws lines on a sheet of 1000 by 760 CSS pixels, on which a unit of [1-page.md](specs/1-page.md) is one pixel. They find the controls by role and name with Testing Library, and what the sheet shows from the texts and the strokes of its last frame. What the texts and strokes do not tell, they read from the modules of the page: the name of the story, its vehicle, its place and its things; the vehicles and the fire of free play; and the place, the name and the number of lines of each figure, and whether it is a monster. Where a rule has many cases, they call its function without the page: the choice of the language and the voice, the layout of the menu, when a picture counts as painted and shows what is missing, and the order of the pictures.

- Each page that a test opens or reloads gets modules of its own from [fresh-modules.ts](../src/tests/fresh-modules.ts), so that, as after a reload in a browser, only the storage outlives it.
- A controlled clock runs the frames and the timers, 50 ms at a time, and each test file sets the seed of its random numbers.
- [2-road.states.ts](../src/tests/2-road.states.ts) holds the states of a story and of the fire, [3-scribble.states.ts](../src/tests/3-scribble.states.ts) those of a figure and of the monster, and [4-paint.states.ts](../src/tests/4-paint.states.ts) those of a picture.
- jsdom measures no paths, so in Node each path of a picture is one spot, its start, and a touch of every start paints the picture whole. When a picture counts as painted (`4-3` of [4-paint.md](specs/4-paint.md)), Node checks on lists of spots, and [page-paint.browser.test.ts](../src/tests/page-paint.browser.test.ts) paints whole paths and shapes.
- [src/main.ts](../src/main.ts) runs only in the browser tests.

The tests hold the English words of the texts that a requirement is about, and take the others by key from [en.json](../src/translations/en.json). They take the Russian ones by key from [ru.json](../src/translations/ru.json), because that file is the only place for Russian words: a test on a Russian page checks which phrase the page uses, and another that every phrase exists in both languages in the letters of its language. A person checks the Russian words by reading them.

## Risks

| Test file                                                   | Risk                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [page.test.ts](../src/tests/page.test.ts)                   | The page stops with an error in a browser without speech or audio, in one that refuses storage, or after an order of lines, taps, buttons and sizes of the window that no other test tries, or makes a person wait after each line on a sheet with hundreds of them. |
| [offline-store.test.ts](../src/tests/offline-store.test.ts) | The worker that opens the page without a network gives a file of another build, keeps a person waiting for a network that does not answer, answers for other games or sites, or deletes files that a page or a game still needs.                                     |

## Fakes

The fakes in [fake-canvas.ts](../src/tests/fake-canvas.ts) and [jsdom-page.ts](../src/tests/jsdom-page.ts) stand in for what jsdom lacks of a browser, and those in [offline-store.test.ts](../src/tests/offline-store.test.ts) for the storage and the network of a service worker.

| Fake                           | Message or call                                                                              | Tests with the real side                                                                                                                         |
| ------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `FakeCanvasContext`            | paths, `stroke`, `fill`, the rectangles, `drawImage` and the transforms                      | [page-menu.browser.test.ts](../src/tests/page-menu.browser.test.ts), [page-paint.browser.test.ts](../src/tests/page-paint.browser.test.ts)       |
| `FakeCanvasContext`            | `fillText`                                                                                   | [page-menu.browser.test.ts](../src/tests/page-menu.browser.test.ts), [page-language.browser.test.ts](../src/tests/page-language.browser.test.ts) |
| `FakeCanvasContext`            | `isPointInPath`, which finds nothing                                                         | [page-paint.browser.test.ts](../src/tests/page-paint.browser.test.ts)                                                                            |
| `FakePath2D`                   | the paths, `addPath`, and a path from a text, which stays empty                              | [page-paint.browser.test.ts](../src/tests/page-paint.browser.test.ts)                                                                            |
| `FakeDOMMatrix`                | a matrix of six numbers                                                                      | [page-paint.browser.test.ts](../src/tests/page-paint.browser.test.ts)                                                                            |
| `FakeSvgGeometry`              | `getTotalLength`, which gives 0, and `getPointAtLength`, which gives the start of the path   | [page-paint.browser.test.ts](../src/tests/page-paint.browser.test.ts)                                                                            |
| `FakeLayout`                   | the size of the sheet and of the window                                                      | [page-menu.browser.test.ts](../src/tests/page-menu.browser.test.ts)                                                                              |
| `FakeResizeObserver`           | `observe`, which tells the first size and each change                                        | [page-menu.browser.test.ts](../src/tests/page-menu.browser.test.ts)                                                                              |
| `FakeMatchMedia`               | `matchMedia` for reduced motion                                                              | [page-menu.browser.test.ts](../src/tests/page-menu.browser.test.ts)                                                                              |
| `FakeLanguages`                | `navigator.languages`                                                                        | [page-language.browser.test.ts](../src/tests/page-language.browser.test.ts)                                                                      |
| `FakeSpeechSynthesis`          | `getVoices`, whose voices can come later, with `voiceschanged` or without it                 | not checked: the voices of a browser under test are not those of a device, so a person listens                                                   |
| `FakeSpeechSynthesis`          | `speak`, which says nothing until it is called during a touch, then says texts in their turn | not checked: no test hears a browser, so a person listens on an iPad                                                                             |
| `FakeSpeechSynthesis`          | `cancel`, which stops the text and those that wait                                           | not checked: no test hears a browser, so a person listens                                                                                        |
| `FakeSpeechSynthesisUtterance` | the text, the voice, the language, the volume and the pitch                                  | not checked: no test hears a browser, so a person listens                                                                                        |
| `FakeAudioContext`             | `currentTime`, `state`, `resume` and the nodes that it creates                               | not checked: no test hears a browser, so a person listens                                                                                        |
| `FakeAudioNode`                | `connect`, `start` and `stop`                                                                | not checked: no test hears a browser, so a person listens                                                                                        |
| `FakeAudioParam`               | the calls that change a value over time                                                      | not checked: no test hears a browser, so a person listens                                                                                        |
| `FakeCaches`                   | `open`, `addAll`, `match`, `keys` and `delete`                                               | [page-offline.browser.test.ts](../src/tests/page-offline.browser.test.ts)                                                                        |
| `FakeFetch`                    | an answer of the site and no network                                                         | [page-offline.browser.test.ts](../src/tests/page-offline.browser.test.ts)                                                                        |
| `FakeFetch`                    | an error of the site and a network that does not answer                                      | not checked: they need a site that fails on purpose                                                                                              |

## By hand

- On an iPad in Safari, in English and in Russian: the first story is said aloud after the touch that opens road, in an ordinary voice of the language (`1-7` of [1-page.md](specs/1-page.md)); the button of `1-8` silences the voice and the sounds at once and brings them back.
- On a device without a Russian voice, the Russian page plays short tones in place of the texts (`1-7`).
- On an iPad, draw with a finger in each activity: the line follows the finger, a second finger draws a line of its own, a resting palm draws none (`1-10`), and the page neither scrolls nor zooms.
- In a story, marks beside the vehicle show the way, and a dashed line leads through the things to collect (`2-2` of [2-road.md](specs/2-road.md)).
- In free play, draw roads that cross and roads that join: one passes over the other by a bridge or they meet in a roundabout, vehicles change roads where they join and at a roundabout (`2-12`), and they collect the things on their roads (`2-8`).
- In free play, a flower grows where a fire was put out (`2-9`).
- In scribble, a dashed outline shows where the part goes that the monster asks for (`3-5` of [3-scribble.md](specs/3-scribble.md)), and a monster that asks for nothing more grows the parts that it was not given (`3-6`).
- In paint, dots show where paint is missing once most of a picture has paint (`4-3` of [4-paint.md](specs/4-paint.md)).
- In paint, the name of a painted picture is said aloud (`4-4`).
- Open a few stories, scribbles and pictures: the vehicles, figures and pictures look like what the page calls them.
- Add the page to the Home Screen of an iPhone or iPad, open it from there once, turn the network off and open it again: it opens and works (`1-13` of [1-page.md](specs/1-page.md)).
- Read the Russian texts in [ru.json](../src/translations/ru.json).
