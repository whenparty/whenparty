# What the device stores

## Context

The blog reads without a network from what the device stored on earlier visits. The two posts of 2026 weigh 13 and 14 KB as compressed text, 2.3 and 1.5 MB with their images, and 17 to 18 MB as audio. Readers also come over mobile networks, often to one post from a link. Cloudflare does not cache HTML, so each text comes from the VPS, as [container-memory-limits.md](/docs/decisions/container-memory-limits.md) counts. Safari draws a blue question mark in place of an image that fails to load.

## Options

- Only the posts that the reader opened, with their images. The device downloads nothing that the reader did not choose. A post that the reader did not open in time cannot be read.
- The posts that the reader opened with their images, and the text of the others. The whole blog can be read, for about 13 KB a post. The other posts have no images, and each new post adds a request to the VPS for every new reader.
- The whole blog with its images on the first visit. Everything is there. Every reader downloads 3.8 MB, and more with each post.

Each of them can store the audio too, which would multiply its download by about ten.

## Decision

The opened posts with their images, and the text of the others. Against only the opened posts, the reader need not prepare, and the price is small. Against the whole blog, a reader of one post does not pay for the images of the others. A plain sage plate, like the frame of a post without a cover, stands in place of a missing image. The audio stays on the network, because podcast apps download it from the [feed](../podcast.md).

## Consequences

- [sw.js](../../src/sw.js), [page.js](../../src/page.js) and [offline.md](../offline.md).
