# Countries without movies

The licence of MiniMax H3, the model that moves the pictures of `new-sun`, forbids showing what it makes in the European Union, the United Kingdom, South Korea and the United States ([section V.4](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE)). In these countries, and in the parts of the European Union and of the United States that have a code of their own, such as Martinique and Guam, a movie is a book with a voice and a text and without its video, as [closed-countries.md](decisions/closed-countries.md) decides. A press on its book opens it [in place](site.md#a-movie), as in any country, with the reason where the video would be and with the text open. The page of the movie says the same reason above its plain player and its open text. The file of the video is refused, by Cloudflare with 403 and by nginx with 404 when Cloudflare lets the request through and has no copy of the file. Territories that are not part of the European Union or of the United Kingdom, such as Greenland and Gibraltar, are not on the list, because the licence does not name them.

The ban may end. On 29 January 2027, read the licence again and write the date of the next reading here.

- Cloudflare writes the country of the visitor into `CF-IPCountry`, and only Cloudflare reaches the [proxy](/infra/docs/setup.md#cloudflare). [nginx.conf](../nginx.conf) reads it there: `$movies_closed` lists the countries, and `/movies-closed/` holds the shelf and the pages of movies for them.
- A custom rule of Cloudflare for the zone `when.party`, `Books movies by country`, with the action Block, closes the files of movies a second time. It [runs before the cache](https://developers.cloudflare.com/cache/interaction-cloudflare-products/waf-snippets/) of Cloudflare and alone closes the copies there: while it is off, a closed country can get a movie. [countries.test.ts](../src/tests/countries.test.ts) compares its list with that of nginx.conf, so change both and the rule at Cloudflare together:

  ```
  http.host eq "books.when.party" and (starts_with(http.request.uri.path, "/films/") or starts_with(http.request.uri.path, "/movies/")) and ip.src.country in {"US" "PR" "GU" "VI" "AS" "MP" "UM" "GB" "KR" "AT" "BE" "BG" "HR" "CY" "CZ" "DK" "EE" "FI" "FR" "DE" "GR" "HU" "IE" "IT" "LV" "LT" "LU" "MT" "NL" "PL" "PT" "RO" "SK" "SI" "ES" "SE" "AX" "GF" "GP" "MQ" "RE" "YT" "MF"}
  ```

- `/films/` stands in the rule for the copies that data centers of Cloudflare can keep of the movie at its earlier address, https://books.when.party/films/new-sun.93fcb30a.mp4, each for up to a year. Take the path out of the rule and out of this document on 27 December 2027.
- A visitor whose country Cloudflare does not know (`XX`), who comes through Tor (`T1`) or whose request has no `CF-IPCountry`, as in a container that runs without Cloudflare, gets the movie. To see a closed country in a local copy, send the header `CF-IPCountry: US`.
- A visitor who hides the country with a VPN is seen in the country of the VPN.
