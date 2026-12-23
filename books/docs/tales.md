# Adding a tale

A tale is a folder in `src/andrew/`. The folder’s name, of lowercase letters, digits and hyphens, is the tale’s address: `src/andrew/mouse-and-bird/` becomes `https://books.when.party/andrew/mouse-and-bird/`. The shelf shows the newest tale first. The repository is public, so of a child only the first name stands in a tale.

| File              | Holds                                                                                                                                                                                                                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `book.json`       | the day it is published, the short title on the cover, the full title, the description for search and link previews, the cover, the file, size and length of the recording, and who made the tale, in the words that stand at its end: after the last page of the open book and after the text on the tale’s own page                |
| `text.json`       | the text: a list of pages, each a list of paragraphs, in the words that the voice says                                                                                                                                                                                                                                               |
| `voice.json`      | for each page, the second of the recording where it starts and ends (`from`, `to`), the second before `to` at which the page turns while the voice reads on (`turn`, only when there is no pause between two pages), and `words`: the letter of the page’s text and the second after `from` of each spoken word, one after the other |
| `scenes.json`     | for each page, the sky, the figures with their places, sizes and movements, and the movements of the camera and the light. [tale.ts](../src/scripts/theatre/tale.ts) holds its types. `f` of a movement of the camera, from 0 to 1, says how closely the camera follows the figure whose `id` is `followed`                          |
| `pictures/*.webp` | the figures, each with a transparent background and a white paper edge                                                                                                                                                                                                                                                               |
| `share.jpg`       | the picture of the link preview, 1200×630 px and under 200 KB, for the reasons of the blog’s [share-image.md](/blog/docs/decisions/share-image.md)                                                                                                                                                                                   |

- A movement in `scenes.json` starts at a phrase of the page’s text, not at a second, so the figures keep to the words when a recording changes. The build stops when the text has no such phrase, when a picture or a field of `book.json` is missing, when the pages of the voice do not follow one another, and when the pages, the scenes and the spreads of the voice differ in number.
- The recording is an MP3 named after the tale’s folder and the first 8 hex digits of its SHA-256, such as `mouse-and-bird.074efdad.mp3`; a new recording gets a new name. Upload it before the tale reaches `main`, from the folder that holds it, with the host `blog-audio` of [the upload user](/blog/docs/audio.md#the-upload-user) and the mode 644, which nginx [needs](/blog/docs/audio.md#uploading):

  ```bash
  chmod 644 mouse-and-bird.074efdad.mp3
  scp mouse-and-bird.074efdad.mp3 blog-audio:/opt/services/whenparty/blog/audio/books/
  ```

- When the VPS has no such folder yet, make it before the upload, because the container does not start without it: run `sftp blog-audio`, then `mkdir books`.

- `scripts/share.ts` takes the share picture from the built page of the tale, in Google Chrome on this machine. From `books/`: `pnpm build && node scripts/share.ts mouse-and-bird`.
- `src/tests/published.test.ts` records where every figure and the camera of a tale stand, every 5 seconds, so that a change of the theatre for one tale does not move another unnoticed. For a new tale, and for a tale that changes on purpose, `node --test --test-update-snapshots src/tests/published.test.ts` writes the record again. Look at its diff: only the tale that was to change may be in it.
- The page of a tale is found only on its shelf, as [one-way-to-a-tale.md](decisions/one-way-to-a-tale.md) decides for a section with one tale. With the second tale, propose a second way to a tale to the user and show it before building it.
- Before publishing, go through the checks [by hand](tests.md#by-hand), and look at the shelf with the new cover beside the others. No test sees whether a tale is beautiful, whether a picture shows something that the voice leaves out, or whether the pages turn in the right place.
