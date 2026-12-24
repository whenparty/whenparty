# books

`books/` is the [project](/docs/glossary.md#project) of the voiced fairy tales of When Party at `books.when.party`: a front page in English, the shelf Andrew’s Books at `/andrew/` and a page for each tale. A book opens on the shelf into a paper theatre that a script draws while a recorded voice tells the tale. An nginx container serves the pages behind the nginx proxy in [`infra/`](/infra/AGENTS.md). It is one [deployment](/docs/glossary.md#deployment).

- [docs/tales.md](docs/tales.md): how to add a tale: the files of its folder, how its scenes follow the words of the voice, its recording, its share picture and what to look at before it is published. Read it before adding or changing a folder in `src/andrew/`, or changing `scripts/share.ts`.
- [docs/site.md](docs/site.md): how the build makes the pages, how the shelf and the page of a tale open the same theatre, what every tale shares, how the container gets the voice, the Content-Security-Policy, the app on the Home Screen and what it stores, how to run the site locally and how it deploys. Read it before changing anything else in `books/` apart from the tests, such as `src/andrew/index.njk`, `src/andrew/book.njk`, `scripts/icon.ts`, `eleventy.config.js` or `vite.config.ts`.
- [docs/tests.md](docs/tests.md): what the section promises and which test or check by hand guards it, the fakes, the WCAG 2.2 criteria and how to run the tests. Read it before changing the code, `src/tests/`, `tests/` or [check-books.yml](/.github/workflows/check-books.yml).
- [docs/decisions/paper-theatre.md](docs/decisions/paper-theatre.md): why a script draws the tale in the browser and the tale is not a video.
- [docs/decisions/voice-storage.md](docs/decisions/voice-storage.md): why the recordings lie in the blog’s audio folder on the VPS.
- [docs/decisions/separate-host.md](docs/decisions/separate-host.md): why the books are a project of their own on `books.when.party` and not pages of the blog.
- [docs/decisions/site-generator.md](docs/decisions/site-generator.md): why Eleventy builds the pages and Vite what they load.
- [docs/decisions/endless-motion.md](docs/decisions/endless-motion.md): why the shelf moves without end and has no control that stops it, though WCAG 2.2.2 asks for one. Read it before changing what moves on the shelf by itself or adding such a control.
- [docs/decisions/sound-button.md](docs/decisions/sound-button.md): why «Звук» turns the voice off while the recording plays on, and the open book has no mode in which the reader sets the pace. Read it before changing what «Звук» does or adding such a mode.
- [docs/decisions/tab-in-the-book.md](docs/decisions/tab-in-the-book.md): why Tab from the last button of the open book goes to the browser’s own bar and not round to the first button. Read it before changing where Tab goes in the open book.
- [docs/decisions/one-way-to-a-tale.md](docs/decisions/one-way-to-a-tale.md): why only the shelf leads to a tale, though WCAG 2.4.5 asks for a second way. Read it before adding a second tale or another link to a tale.
- [docs/decisions/worker-in-the-app.md](docs/decisions/worker-in-the-app.md): why only the app on the Home Screen registers the service worker, and the site in a browser does not. Read it before changing where the worker is registered.
- [docs/decisions/offline-pack.md](docs/decisions/offline-pack.md): why the app gets everything that it stores in one file. Read it before changing how the app stores the site.
- [/blog/docs/audio.md](/blog/docs/audio.md): the user `blogaudio` and the host `blog-audio`, through which the recordings reach the VPS.
- [pnpm-for-packages.md](/docs/decisions/pnpm-for-packages.md): why the packages here install with pnpm and not npm. Read it before changing the package manager.
- [pnpm-in-images.md](/docs/decisions/pnpm-in-images.md): why the `Dockerfile` and the tests take pnpm from `ghcr.io/pnpm/pnpm`. Read it before changing how they get pnpm or Node.
- [pnpm-deps-check.md](/docs/decisions/pnpm-deps-check.md): why `pnpm-workspace.yaml` sets `verifyDepsBeforeRun` to `warn`. Read it before changing that setting.
- [/infra/docs/sites.md](/infra/docs/sites.md): how the nginx proxy reaches the site by its container name and the `wp_www` network. Read it before renaming the service, the container or the network in `docker-compose.yml`.
- [container-memory-limits.md](/docs/decisions/container-memory-limits.md): why the container has its memory limit and how it is chosen. Read it before changing the limit.
