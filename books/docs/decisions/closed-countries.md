# What a closed country loses

## Context

The licence of MiniMax H3 forbids showing what the model makes in [some countries](../movie-countries.md). The model made the moving pictures of a [movie](movies.md). Its voice comes from NotebookLM, its text is the words of the voice, and its cover was drawn by another model, so the licence closes none of them. Every movie has a page with a plain player and the text already, for a browser that cannot play the video.

Cloudflare tells the country of a visitor from the address. It says `XX` when it does not know the country and `T1` for Tor. A VPN leads around any such check.

## Options

For what the site closes:

- The whole tale. A movie is there or not, so no script has to know of a book without its video. It needs a second shelf without the book and a page in place of the tale. A reader loses the voice and the text, which nothing forbids.
- The video alone. The shelf shows the same books in every country, and a press leads to the voice and the text. The shelf and the page of a movie need a second version, which does not ask for the video, and the page says why it is missing.

For a visitor whose country is unknown or who comes through Tor:

- No movie. A visitor from a closed country who hides it through Tor does not get the movie. Neither do visitors from open countries whose address Cloudflare does not know, and a VPN still leads around the check.
- The movie. Every visitor from an open country gets it. A visitor from a closed country can reach it by hiding the country.

## Decision

The video alone, and only in a country that Cloudflare recognises as closed. A ban takes from the reader what it covers and nothing more. The check keeps the licence as far as the site can tell the country; it is no guard against people who get around it, because no such guard would hold, and a stricter one takes the movie from visitors to whom the licence allows it.

## Consequences

- [movie-countries.md](../movie-countries.md): the countries, the rule of Cloudflare and the date on which the licence is read again.
- [site.md](../site.md#a-movie): the second version of the shelf and of the page.
- [nginx.conf](../../nginx.conf), [shelves.ts](../../build/shelves.ts) and [book.njk](../../src/andrew/book.njk).
- [tests.md](../tests.md#what-the-tests-protect): the risk that a viewer gets a movie where its licence forbids it.
