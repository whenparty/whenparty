# Architecture

- Each activity of [1-page.md](specs/1-page.md) is a folder of `src/` with an `activity.ts` that makes an `Activity` of [activity.ts](../src/activity.ts): `road/`, `scribble/` and `paint/`. The activity draws its own tile of the menu, shows and hides its own buttons, and gives a `Touch` for each finger. It imports nothing from another activity, apart from pictures such as the wheels of [vehicles.ts](../src/road/vehicles.ts).
- [page.ts](../src/page.ts) puts the page together: it opens the menu and the activities, follows the fingers, draws each frame and takes the document, the storage, the voice, the audio and the size from the window that it is given, so that tests in Node can open the page. `Path2D`, `DOMMatrix`, `setTimeout` and `clearTimeout` come from the global scope.
- A new activity needs a folder with its `Activity`, a line in the list of `page.ts`, its name in the type of `Activity`, its texts in both files of [translations/](../src/translations/) and a file in the [specification](specs/). The menu makes room for it.
- [stage.ts](../src/stage.ts) holds the canvas, the size of a unit and the time. Each activity has a clock of its own that stands still while the activity does not show. An activity reads the time and delays its sounds and texts only by that clock, so that nothing happens in it behind the menu (`1-3` of [1-page.md](specs/1-page.md)), and a slow device slows it down and skips nothing. Only [voice.ts](../src/voice.ts), for the start and the tones of one text, and [clear-button.ts](../src/clear-button.ts), for the hold of a press, use the timers of the browser.
- Every text that the page shows or says is a phrase of `translations/en.json` and `translations/ru.json`, and [language.ts](../src/language.ts) gives it in the current language (`1-6` of [1-page.md](specs/1-page.md)). A name is translated when it is shown, not when it is kept, so that it follows a change of the language. The files also hold what [voice.ts](../src/voice.ts) reads in both languages: how a device names an enhanced voice and Milena, and the vowels that it counts.
- The order in which [figures.ts](../src/scribble/figures.ts) asks whose detail a new line is decides what a scribble becomes: first the monster that has a wish, then figures that the line surrounds, then the last figure that the line belongs to, then sticks nearby.

## Without a network

[offline-store.ts](../src/worker/offline-store.ts) is the service worker's store. It keeps the files of one build, apart from the licences and the worker itself, and answers with them before it asks the network (`1-13` of [1-page.md](specs/1-page.md)). The browser looks for a newer worker each time the page opens. The new one stores its whole build, takes over at once and deletes the old build, so the next opening shows the new version. [vite.config.ts](../vite.config.ts) lists the files of a build and builds the worker after it, so only a built page has a worker.

## Pictures and font

- The 72 pictures in [pictures.json](../src/emoji/pictures.json) are Fluent Emoji of Microsoft, under the [MIT licence](../src/emoji/fluent-emoji-license.txt).
- The font is Balsamiq Sans, under the [SIL Open Font License](../src/fonts/balsamiq-sans-license.txt).
- Everything else that the page draws is drawn by its code.
