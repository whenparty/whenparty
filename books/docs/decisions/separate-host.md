# Separate host

## Context

The fairy tales are a section of When Party, as the blog is. Their pages need a build that bundles three.js and packs the pictures of each tale, as [site.md](../site.md) says, and more tales are to come. The blog is a [project](/docs/glossary.md#project) of its own for reasons that weigh pages of `www/` and a [temporary site](/temp-sites/AGENTS.md), as its [separate-host.md](/blog/docs/decisions/separate-host.md) says. They hold for the tales too and leave out one more place, the blog itself.

## Options

- Pages of `blog/`, such as `blog.when.party/andrew/`. The blog already has Eleventy, a Content-Security-Policy that the theatre can keep, and the audio folder on the VPS. It would save a container of 16 MiB, a deploy workflow and a proxy config. The build of the blog would get Vite and three.js, every post would build and deploy the theatre, a build that a tale breaks would hold back the posts, and the browser tests of the tales would run on every post.
- A project of its own, `books/`, on `books.when.party`, as the blog is one. It costs that container, that workflow and that config, with documents of its own.

## Decision

A project of its own on `books.when.party`. Posts and tales are built, tested and deployed apart, so neither holds back the other, and the packages of the theatre stay out of the blog.

## Consequences

- [AGENTS.md](../../AGENTS.md) and [site.md](../site.md).
- [books.conf](/infra/nginx/conf.d/books.conf), `2-2` of [2-headers.md](/infra/docs/specs/2-headers.md), `3-1` and `3-2` of [3-sites.md](/infra/docs/specs/3-sites.md).
- [books.yml](/.github/workflows/books.yml).
