# Countries without films

The licence of MiniMax H3, the model that moves the pictures of `new-sun`, forbids showing what it makes in the European Union, the United Kingdom, South Korea and the United States ([section V.4](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE)). There, in the parts of the European Union and of the United States that have a code of their own, such as Réunion and Guam, in Tor and where the country is unknown, the site has only books: the front page and the shelf leave the film out, its address says that it is not shown in this country, and its file is refused, by Cloudflare with 403 and by nginx with 404 when Cloudflare lets the request through and has no copy of the file. Territories that are not part of the European Union or of the United Kingdom, such as Greenland and Gibraltar, are not on the list, because the licence does not name them.

- Cloudflare writes the country of the visitor into `CF-IPCountry`, and only Cloudflare reaches the [proxy](/infra/docs/setup.md#cloudflare). [nginx.conf](../nginx.conf) reads it there: `$films_closed` lists the countries, and `/books-only/` holds the pages for them.
- A custom rule of Cloudflare for the zone `when.party`, `Books films by country`, with the action Block, closes the files of films a second time. It [runs before the cache](https://developers.cloudflare.com/cache/interaction-cloudflare-products/waf-snippets/) of Cloudflare and alone closes the copies there: while it is off, a closed country can get a film. [countries.test.ts](../src/tests/countries.test.ts) compares its list with that of nginx.conf, so change both and the rule at Cloudflare together:

  ```
  http.host eq "books.when.party" and starts_with(http.request.uri.path, "/films/") and ip.src.country in {"US" "PR" "GU" "VI" "AS" "MP" "UM" "GB" "KR" "AT" "BE" "BG" "HR" "CY" "CZ" "DK" "EE" "FI" "FR" "DE" "GR" "HU" "IE" "IT" "LV" "LT" "LU" "MT" "NL" "PL" "PT" "RO" "SK" "SI" "ES" "SE" "AX" "GF" "GP" "MQ" "RE" "YT" "MF" "XX" "T1"}
  ```

- A container that runs without Cloudflare gets no `CF-IPCountry`, so it shows only books. To see the film in a local copy, send the header `CF-IPCountry: AU`.
- A visitor who hides the country with a VPN is seen in the country of the VPN.
