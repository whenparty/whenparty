# What a closed country loses

## Context

The licence of MiniMax H3 forbids showing what the model makes in [some countries](../movie-countries.md). The model made the moving pictures of a [movie](movies.md). Its voice comes from NotebookLM, its text is the words of the voice, and its cover was drawn by another model, so the licence closes none of them. Every movie has a recording of its voice alone and a page with a plain player and the text already, for a browser that cannot play the video.

Cloudflare tells the country of a visitor from the address. It says `XX` when it does not know the country and `T1` for Tor. A VPN leads around any such check.

## Options

For what the site closes:

- The whole tale. A movie is there or not, so no script has to know of a book without its video. It needs a second shelf without the book and a page in place of the tale. A reader loses the voice and the text, which nothing forbids.
- The video alone. The shelf shows the same books in every country, and a press leads to the voice and the text. The shelf and the page of a movie need a second version, which does not ask for the video and says why it is missing.

For what a press on the book opens there:

- The page of the tale, with its plain player and its text. It needs no code of its own. The press loads another page, unlike a press on any other book, and the reader is no longer at the shelf.
- The same book in place, with the reason where the video would be and the voice from its recording. A press opens the book in place in every country, and the slider and the way back to the shelf work as in any movie. The movie needs a picture that is not a video and a voice that is not part of it.

For the text of the book in place:

- As the reader left it in the book before, as in every other book. One rule holds for all books, but a reader who has never pressed «Текст» sees the reason alone and has to find the text.
- Open at every opening. The reader has something to follow at once in place of the picture. The player has to keep the choice of the reader for the other books.

For a visitor whose country is unknown or who comes through Tor:

- No movie. A visitor from a closed country who hides it through Tor does not get the movie. Neither do visitors from open countries whose address Cloudflare does not know, and a VPN still leads around the check.
- The movie. Every visitor from an open country gets it. A visitor from a closed country can reach it by hiding the country.

## Decision

The video alone, only in a country that Cloudflare recognises as closed, and the book opens in place with its text. A ban takes from the reader what it covers and nothing more: the video goes, and the press, the voice, the text and the buttons stay. The check keeps the licence as far as the site can tell the country; it is no guard against people who get around it, because no such guard would hold, and a stricter one takes the movie from visitors to whom the licence allows it.

## Consequences

- [movie-countries.md](../movie-countries.md): the countries, the rule of Cloudflare and the date on which the licence is read again.
- [site.md](../site.md#a-movie): the second version of the shelf and of the page.
- [nginx.conf](../../nginx.conf), [shelves.ts](../../build/shelves.ts), [theatre.njk](../../src/_includes/theatre.njk), [shelf.ts](../../src/scripts/shelf.ts), [player.ts](../../src/scripts/player.ts) and [book.njk](../../src/andrew/book.njk).
- [tests.md](../tests.md#what-the-tests-protect): the risk that a viewer gets a movie where its licence forbids it.
