# Adding a tale

A tale is a folder in `src/andrew/`. The folder’s name, of lowercase letters, digits and hyphens, is the tale’s address: `src/andrew/mouse-and-bird/` becomes `https://books.when.party/andrew/mouse-and-bird/`. The tales stand on the shelf in the order in which they came out. The repository is public, so of a child only the first name stands in a tale.

| File              | Holds                                                                                                                                                                                                                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `book.json`       | the day it is published, the short title on the cover, the full title, the description for search and link previews, the cover, the file, size and length of the recording, and who made the tale, in the words that stand at its end: after the last page of the open book and after the text on the tale’s own page                |
| `text.json`       | the text: a list of pages, each a list of paragraphs, in the words that the voice says                                                                                                                                                                                                                                               |
| `voice.json`      | for each page, the second of the recording where it starts and ends (`from`, `to`), the second before `to` at which the page turns while the voice reads on (`turn`, only when there is no pause between two pages), and `words`: the letter of the page’s text and the second after `from` of every timed word, one after the other |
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
- A change of the cover of `mouse-and-bird` also changes the picture of the front page and the icons of the app, and the build draws neither of them: [site.md](site.md) gives the command for each.
- `src/tests/published.test.ts` records where every figure and the camera of a tale stand, every 5 seconds, and of an [accordion](#an-accordion) when the camera leaves for each page and what the voice says there, so that a change of the shared code for one tale does not move another unnoticed. For a new tale, and for a tale that changes on purpose, `node --test --test-update-snapshots src/tests/published.test.ts` writes the record again. Look at its diff: only the tale that was to change may be in it.
- From `books/`, `CHANGED_BOOKS=mouse-and-bird sh tests/browser.sh changed-book` opens the tale in the browsers of the tests, as [The test book](tests.md#the-test-book) says. When `src/tests/test-book.test.ts` fails for a new tale, change the test book and not the tale: add the kind of drawing that it lacks, or make its first sentence, which the test of a phone measures, at least a fifth longer than the longest one of the tale.
- The page of a tale is found only on its shelf, as [one-way-to-a-tale.md](decisions/one-way-to-a-tale.md) decides. Propose a second way to a tale to the user and show it before building it.
- Before publishing, go through the checks [by hand](tests.md#by-hand), and look at the shelf with the new cover beside the others. No test sees whether a tale is beautiful, whether a picture shows something that the voice leaves out, or whether the pages turn in the right place.

## A movie

A tale that comes as a cartoon is a [movie](decisions/movies.md): one video with the voice in it. Its folder has no `scenes.json`, `pictures/` holds only the pictures of the cover, and `text.json` and `voice.json` have one page with the whole tale. The recording of its voice alone is an MP3 like that of any tale, for the plain player on its page and for the open movie where its video is [closed](movie-countries.md). It says each word at the same second as the video, because the seconds of `voice.json` hold for both.

- Make the file for the site with `ffmpeg` from Homebrew. One H.264 file serves every browser; a key frame every 2 s makes a move on the slider quick, and `+faststart` lets the movie start before the whole file has come:

  ```bash
  ffmpeg -i cartoon.mp4 -map 0:v -map 0:a -map_metadata -1 -c:v libx264 -preset slow -crf 25 -maxrate 2500k -bufsize 5000k -profile:v high -pix_fmt yuv420p -g 48 -c:a copy -movflags +faststart new-sun.mp4
  ```

- Name it after the tale and the first 8 hex digits of its SHA-256, such as `new-sun.23d6a0e2.mp4`. `movie` in `book.json` holds the name, the size and the second at which the movie ends.
- Upload it before the tale reaches `main` into the folder `movies/` beside the recordings, with the mode 755 for the folder and 644 for the file, which nginx [needs](/blog/docs/audio.md#uploading).
- When the licence of a model that made the pictures closes other countries than those of [movie-countries.md](movie-countries.md), change that list first: it holds for every movie.
- The reason that a closed country shows, `whyClosed` in `src/_includes/shelf-parts.njk`, names MiniMax H3 for every movie. Before you publish a movie whose pictures another model moves, make the reason true for each movie, so that it names the model whose licence closes that movie in that country.

## An accordion

A tale of whole drawings is an [accordion](decisions/accordion.md): its pages stand on a table as one folded strip, and the camera goes from page to page with the voice. Its folder has no `scenes.json`, and `text.json` and `voice.json` have one page with the whole tale, because a sentence can run over a turn.

- `accordion` in `book.json` holds, for each page, the second of the recording at which the voice comes to it, 0 for the first page. A page lasts at least 2.8 s, as long as the camera flies to it; the camera leaves 1.7 s before the voice comes. “Next” and “Previous” start the voice 0.1 s before the second, so choose one between two words.
- `pictures/01.webp` and so on are the pages in their order, 1440×960 px each, with the caption drawn in the picture. The other pictures of the folder are those of the cover.
