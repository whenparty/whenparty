# Browser tests

## Context

Some requirements of `games/` hold only in a real browser with real servers: that the browser's data channel takes the largest text of the transport (`3-6` of [3-connection.md](../../platform/transport/docs/specs/3-connection.md)), that pages connect through coturn when they reach each other only through it, and stay connected after their credentials expire (`8-5` and `8-6` of [8-turn.md](../../platform/transport/docs/specs/8-turn.md)), the tab lock of rooms (`9-2` of [9-tab.md](../../platform/rooms/docs/specs/9-tab.md)), and the copy button and the colours of a title's page, the contrasts of its texts and edges, the order of Tab, its focus ring and that its announcements show nowhere on screen (`2-3`, `2-7`, `2-15`, `2-16`, `2-19`, `2-20` and `2-24` of tictactoe's [2-page.md](../../titles/tictactoe/docs/specs/2-page.md)). The [testing rules](/docs/conventions/tests.md#where-a-check-runs) run such tests in Playwright, in files that end in `.browser.test.ts`.

- `www/` runs its browser tests in the Playwright image, locally and in CI, as [tests.md](/www/docs/tests.md) says. The image pins the browser, and a CI runner pulls about 2 GB of it on every run. Playwright can instead install its pinned Chromium and the libraries it needs on the runner, also on every run.
- A browser on a Mac does not reach the addresses of a Docker network, and a container on Docker's host network does.
- GitHub's `ubuntu-latest` runner comes with Google Chrome and Docker. Its Chrome is the browser that most players use, and its version changes with the runner image.
- Other players use Safari, whose engine is WebKit. Playwright runs its WebKit on Linux, in its image and on a runner after `playwright install --with-deps webkit`, and a test there counts for Safari on computers apart from how styles and animations look and move, as the [serving rules](/docs/conventions/serving.md) say. Some tests did not pass in WebKit in its image and have not run in it on a runner, as [browser-tests.md](../browser-tests.md#browsers) says: among them every test of two players of a title, which are also the tests of the focus after a move, a win or a join request, of what the host's page says of join requests, and of the colours and contrasts of a page after a win.
- `games/` is one [pnpm workspace](../workspace.md), and its root package holds the tools that every package shares.
- The [signaling deployment](../../platform/signaling/AGENTS.md) starts its servers in Node with `startSignalingServer` of [server.mjs](../../platform/signaling/src/server.mjs), which takes a TURN secret and the server parts, such as the [rooms server](../../platform/rooms/docs/specs/1-room.md). coturn runs in Docker from the [turn deployment](../../platform/turn/AGENTS.md)'s config and start script, as its [smoke test](../../platform/turn/docs/smoke-test.md) does.
- On the runner and on Docker's host network on a Mac, a page with camera and microphone permission has host candidates on the bridge to coturn's network and on addresses that coturn's denied ranges cover, as [browser-tests.md](../browser-tests.md#test-pages) says, and coturn cannot reach those addresses from its internal network. When coturn refuses to relay to the peer address of a candidate pair, Chrome drops the pair at once, and a page that relays only through TURN and has no pair left reports its connection failed, which closes the transport's side (`3-9` of [3-connection.md](../../platform/transport/docs/specs/3-connection.md)). A player's page does not relay only through TURN, so it keeps its other pairs. When coturn fails to send to an allowed peer address that it cannot reach, it stops relaying for that allocation.
- The test of `8-5` in which only one side has credentials failed in CI on 2026-11-22, and passed when the run was repeated: its relay-only page closed within 10 seconds, for a reason that the run did not record. It failed again on 2026-12-26, for the cause that [relay-path.md](../../platform/docs/decisions/relay-path.md#context) gives. On 2026-12-28, its relay-only page closed in 2 of 20 local runs, milliseconds after coturn refused its pairs to denied addresses. When those addresses reached the page 100 ms before the one on the bridge, it closed in 20 of 20 runs, and when they did not reach it, in none of 60.
- The production servers run what `main` last [deployed](/.github/docs/deploys.md). Their rooms server keeps at most 10 open rooms across all app IDs (`12-1` of [12-server-answers.md](../../platform/rooms/docs/specs/12-server-answers.md)). Their coturn has [quotas](../../platform/turn/docs/deployment.md) that players share, and a browser refreshes its allocations there about every 9 minutes. A page on `localhost` connects to signaling at `localhost` (`1-13` of [1-signaling.md](../../platform/transport/docs/specs/1-signaling.md)).
- The titles run in production as files that Vite built, served by nginx in their images behind the proxy of [infra/](/infra/AGENTS.md), with its headers, such as the Content-Security-Policy of the games, and its limits per client address. Vite's dev server serves the sources and the headers of [dev-headers.ts](../../platform/netcode/src/dev-headers.ts). A build can break a page that works on the dev server, such as by a file name that Vite hashes. The deploy of `main` builds each image once, as [deploys.md](/.github/docs/deploys.md#gamesyml) says. Chrome can map host names to a local address and ignore certificate errors, and the proxy needs Cloudflare's client certificate, which a browser does not have (`1-2` of [1-connections.md](/infra/docs/specs/1-connections.md)). The transport and rooms modules have test pages and no images.

## Options

This decision has seven parts.

Whether to test in a browser:

- No browser tests. Nothing to maintain. The requirements above stay untested, and so do the assumptions about Chrome that the fakes of the tests in Node make, such as the size limit of its data channel.
- Browser tests of those requirements, which need a browser and servers.

Where the browser runs in CI:

- In the Playwright image, as `www/` does. The browser is the same locally and in CI, and pinned. Every run pulls about 2 GB.
- Playwright's Chromium, installed on the runner. Pinned and the same as locally, without the image, but every run downloads and installs it.
- On the runner, in its Google Chrome, and locally in the Playwright image. CI downloads no image and no Chromium, and tests the browser that players use. Chrome's version follows the runner image, and a run on a Mac uses the image's Chromium, which can differ from it.

Which browsers run the tests:

- Chrome alone. Each run is one pass. But a fault that only Safari has reaches players unless someone checks it by hand.
- Chrome, and WebKit for every test that it can run, on the local servers. A fault of WebKit in what those tests check, such as the size of the controls of the 3D lobby, the address of a title's page, the tab lock and the connections of transport, fails the pull request before players get it. But each run installs WebKit and runs most tests twice, and the tests of two players of a title still run in Chrome alone.
- Chrome, and WebKit only for the tests that open one page. Fewer runs, but the tests of the tab lock and most tests of transport, which pass in WebKit, stay out of it.
- WebKit in a job of CI of its own. It runs beside Chrome and its failures stay apart, but it repeats the setup of the job and its install of the workspace.
- WebKit also in the run on the images before a deploy of `main`. It would test the built files and the proxy in Safari's engine, but WebKit has no flag that maps host names, as Chrome's `--host-resolver-rules` does, so that run would need entries in the hosts file of the machine, which need root.

Where Playwright is set up:

- Once, at the root of the workspace: one version, one config and one command for every package.
- In each package that has browser tests. A package runs only its own tests. Versions can drift apart, and each package repeats the config and the servers.

Which servers the tests use:

- Local servers that the tests start: signaling in Node with a test secret and the rooms server, and coturn in Docker with the deployed config. A test needs no secret of the repository and changes nothing that players use, it tests the code of its own branch, and it can give coturn a short allocation lifetime, so that a test of `8-6` in [8-turn.md](../../platform/transport/docs/specs/8-turn.md) takes seconds. coturn runs on a Docker network instead of the internet.
- The production servers. A test goes the real way, through DNS, nginx and the deployed coturn. It tests what `main` deployed instead of the branch, takes rooms from the 10 that players share, can neither use up coturn's quotas nor shorten its allocation lifetime, and needs pages that are not on `localhost`.

What the tests do about the addresses of the test machine that coturn denies:

- Nothing: coturn keeps its denied ranges as deployed, with a detailed log that a failed run keeps. The pages and the transport stay as players get them. But a relay-only page can drop its pairs to the denied addresses before it pairs the candidate on the bridge, so the test of `8-5` in which only one side has credentials fails by chance.
- The test coturn allows the addresses of the test machine that it denies. It then refuses none of them, so a relay-only page drops no pair at once. But it tries to relay to them and stops relaying for the allocation, so the test of `8-5` in which only one side has credentials fails every time.
- The test page of transport drops the candidates on denied addresses before it sends them. coturn keeps its deployed config and the page drops no pair, but in every test the transport sends other candidates than a player's page does.
- The test of `8-5` in which only one side has credentials drops the candidates on denied addresses on their way between its pages. coturn keeps its deployed config, the transport sends what a player's page sends, and the page drops no pair. But the test no longer shows what happens when coturn refuses a pair, which costs a player's page only that pair.
- The transport waits for its deadline after its browser reports the connection failed. A page that lost all its pairs for a moment can still open when a usable candidate arrives before the deadline. This changes `3-9` for players, who do not need it, and a player learns of a real failure only at the deadline.

What the tests of the titles run against before a deploy of `main`:

- Only the local servers, as in a pull request. Nothing more to run. A page that only the proxy breaks deploys, and so does one that only its build breaks, apart from drawing, whose local server serves a build.
- The images that the deploy built, with signaling and coturn in their images, behind nginx with the configs of production and certificates of the run, without the client certificate check. The deploy tests what it deploys, through the headers and limits that players get, and needs no secret; it takes about a minute more, runs one test at a time because every page comes from one address, and a failure that only it finds shows on `main`.
- The production site after the deploy. The real way, but it takes rooms from players, as the part on the servers says, and finds a broken page only after players got it.

## Decision

Browser tests, set up once at the root of the workspace, with local servers, run locally in the Playwright image, which reaches coturn's network on a Mac too, and in CI in the runner's Chrome. The local servers test the branch in seconds without a secret and without taking from players, which the production servers cannot. Their coturn keeps the denied ranges as deployed and logs in detail, because allowing the test machine's addresses breaks the relay. The test of `8-5` in which only one side has credentials is the only one that must connect a relay-only page to such addresses, so it alone drops them on their way, and the test page and the transport stay as players get them. The runner's Chrome saves the download of Chromium on every run, and a difference between Chromium and Chrome shows as a failure in CI. Every test without the tag `@chromium` also runs in WebKit on the local servers, locally and in the same job of CI, which saves a second setup of the job and a second install of the workspace, so that a fault of Safari's engine in what those tests check fails before players get it; WebKit on Linux does not show how Safari paints a page, so the tests do not check that. The run on the images stays in Chrome, whose flag maps the production host names without root. One setup at the root serves every package, as the other shared tools of the workspace do. Before a deploy of `main`, the tests of the titles also run on the images that the deploy built, behind the proxy's configs, because only that tests the built files of every title and the headers that players get, before players get them; the test pages of the modules have no images and stay on the dev servers.

## Consequences

- [browser-tests.md](../browser-tests.md): how the tests start the servers and the browsers.
- [playwright.config.ts](../../playwright.config.ts), [tests/browser.sh](../../tests/browser.sh), [tests/servers.mjs](../../tests/servers.mjs) and [tests/e2e.sh](../../tests/e2e.sh).
- The `images` job of [games.yml](/.github/workflows/games.yml), as [deploys.md](/.github/docs/deploys.md#gamesyml) says.
- The `browser` job of [check-games.yml](/.github/workflows/check-games.yml), as [checks.md](/.github/docs/checks.md) says.
