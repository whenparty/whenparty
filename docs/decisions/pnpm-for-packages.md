# pnpm for the packages of www, blog and books

## Context

`games/` is a pnpm workspace, and the root [package.json](/package.json), which holds Prettier, installs with pnpm. [www/package.json](/www/package.json) holds Playwright for the browser tests of `www/`, [blog/package.json](/blog/package.json) holds Eleventy and KaTeX, which build the blog, and [books/package.json](/books/package.json) holds Eleventy, Vite and three.js, which make the pages of the fairy tales, and their tests' Playwright.

- The only install command that [settings.json](/.claude/settings.json) lets agents run without asking is `pnpm deps:cached`, which takes the packages from the lockfile and from pnpm's store on the machine alone. It asks before `pnpm add`, `pnpm install` and `pnpm i` and before an edit of any `package.json`, but not before an `npm` command, as [configuration.md](/.claude/docs/configuration.md) says.
- pnpm runs the install scripts of a package only when `allowBuilds` in `pnpm-workspace.yaml` allows them; npm runs them by default.
- pnpm's store on the machine holds each version of a package once for every folder. `www/` uses the same `@playwright/test` version as `games/`.
- npm comes with Node in the Node image and in the Playwright image. pnpm comes from the image `ghcr.io/pnpm/pnpm`, as [pnpm-in-images.md](/docs/decisions/pnpm-in-images.md) decides, so [run.sh](/www/tests/run.sh) and the `browser.sh` of [blog/](/blog/tests/browser.sh) and of [books/](/books/tests/browser.sh) build an image with it and the Dockerfiles of [blog/](/blog/Dockerfile) and [books/](/books/Dockerfile) name its version.

## Options

- npm in `www/`, `blog/` and `books/`. npm needs no image of its own, so `run.sh` and `browser.sh` build no image, and pnpm's version is in fewer files. The `npm` commands that their documents would name for a change of their dependencies ask nothing first, npm runs the install scripts of their packages, and the repository keeps two package managers.
- pnpm in `www/`, `blog/` and `books/`, as in `games/` and the root. `pnpm deps:cached` installs them without asking and without a download, the pnpm commands that their documents name for a change of their dependencies ask first, their packages run no install scripts unless allowed, one package manager serves the repository, and on the host one store holds the packages of every folder. `run.sh` and `browser.sh` build an image with pnpm, and both Dockerfiles name pnpm's version.

## Decision

pnpm in `www/`, `blog/` and `books/`. Against npm, agents install their packages offline without asking, the pnpm commands that their documents name for a change of their dependencies ask first, a package's install script does not run unless allowed, and the repository has one package manager. The price is the image that `run.sh` and `browser.sh` build and pnpm's version in both Dockerfiles.

## Consequences

- [www/package.json](/www/package.json), [www/pnpm-lock.yaml](/www/pnpm-lock.yaml) and [run.sh](/www/tests/run.sh).
- [blog/package.json](/blog/package.json), [blog/pnpm-lock.yaml](/blog/pnpm-lock.yaml), the blog's [Dockerfile](/blog/Dockerfile) and its [browser.sh](/blog/tests/browser.sh).
- [books/package.json](/books/package.json), [books/pnpm-lock.yaml](/books/pnpm-lock.yaml), [browser.sh](/books/tests/browser.sh) and the [Dockerfile](/books/Dockerfile) of `books/`.
- The `deps:cached` bullet of [configuration.md](/.claude/docs/configuration.md).
