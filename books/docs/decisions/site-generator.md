# Site generator

## Context

The section has three kinds of pages: the front page, the shelf and a page for each tale, which share a header; the shelf and the page of a tale also share the drawing of a cover. A new tale is a folder of JSON files and pictures, as [tales.md](../tales.md) says, and changes the shelf and its own page. The pages load a theatre in TypeScript on three.js, so the scripts need a bundler, and each file needs a name that changes with its content, as [serving.md](/docs/conventions/serving.md) requires.

## Options

- Vite alone, as the pages of `games/` are built. One tool. Vite takes finished HTML, so a plugin of our own would have to write the pages from the folders of the tales.
- Eleventy for the pages, then Vite for what they load. Eleventy builds the [blog](/blog/docs/decisions/site-generator.md) and makes a page for each folder without a plugin. The build has two steps, and Eleventy’s output is Vite’s input.
- Astro. It makes the pages and bundles their scripts with Vite inside, in one step. It would be a third way to build a site in this repository, with templates of its own kind.

## Decision

Eleventy, then Vite. Both already work in the repository, and what joins them is one folder, `.pages/`. Against Vite alone, no code of ours turns data into pages. Against Astro, no new tool has to be learned and kept up to date, at the price of the second step.

## Consequences

- [eleventy.config.js](../../eleventy.config.js), [vite.config.ts](../../vite.config.ts) and [package.json](../../package.json).
- [site.md](../site.md) and [tales.md](../tales.md).
