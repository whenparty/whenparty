#!/bin/sh
. "$(dirname "$0")/proxy.sh"

echo_stub www
echo_stub blog
echo_stub books
echo_stub nii-au
echo_stub index
echo_stub games-tictactoe
echo_stub signaling 8080
pause_stub traefik-tempsites 8000
proxy_start

headers='Strict-Transport-Security|max-age=31536000; includeSubDomains; preload
X-Frame-Options|SAMEORIGIN
X-Content-Type-Options|nosniff
Referrer-Policy|strict-origin-when-cross-origin
X-Permitted-Cross-Domain-Policies|none
Permissions-Policy|geolocation=(), microphone=(), camera=()
Cross-Origin-Embedder-Policy|credentialless
Cross-Origin-Opener-Policy|same-origin
Cross-Origin-Resource-Policy|same-origin'
for response in 'www.when.party /' 'www.when.party /missing' 'when.party /'; do
  set -- $response
  request "$1" "$2" >/dev/null
  while IFS='|' read -r name value; do
    check "2-1 $name on $1$2" "$(header "$name")" "$value"
  done <<EOF
$headers
EOF
done

while IFS='|' read -r host policy; do
  request "$host" / >/dev/null
  check "2-2 the Content-Security-Policy of $host" "$(header content-security-policy)" "$policy"
done <<'EOF'
www.when.party|default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://static.cloudflareinsights.com; frame-ancestors 'self';
blog.when.party|default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://static.cloudflareinsights.com; frame-ancestors 'self';
books.when.party|default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://static.cloudflareinsights.com; frame-ancestors 'self';
www.nii.au|default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self'; img-src 'self'; media-src 'self' blob:; connect-src 'self' https://static.cloudflareinsights.com; frame-ancestors 'self';
games.when.party|default-src 'self'; img-src 'self' data:; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; connect-src 'self' wss://signaling.when.party; frame-ancestors 'none';
dtm-cleaning.when.party|default-src 'self'; img-src 'self' data:; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none';
when.party|
nii.au|
signaling.when.party|
EOF

request www.when.party /a --http1.1 -H 'X-Forwarded-For: 198.51.100.1' -H 'Upgrade: websocket' -H 'Connection: Upgrade' >/dev/null
seen=$(body)
address=$(printf '%s' "$seen" | cut -d '|' -f 2)
check_contains '2-3 the site gets the Host' "$seen" 'www www.when.party /a|'
check '2-3 the site gets the client address in X-Real-IP' "$(test -n "$address" && echo set)" set
check '2-3 the client address is appended to X-Forwarded-For' "$(printf '%s' "$seen" | cut -d '|' -f 3)" "198.51.100.1, $address"
check '2-3 the site gets X-Forwarded-Proto: https' "$(printf '%s' "$seen" | cut -d '|' -f 4)" https
check '2-3 a WebSocket upgrade keeps its Upgrade header' "$(printf '%s' "$seen" | cut -d '|' -f 5)" websocket
check '2-3 a WebSocket upgrade gets Connection: upgrade' "$(printf '%s' "$seen" | cut -d '|' -f 6)" upgrade

stub_header() {
  docker exec "$1" wget -q -S -O /dev/null "http://127.0.0.1:$2/file" 2>&1 | tr -d '\r' |
    awk -v name="$3" 'tolower($0) ~ "^ *" tolower(name) ":" { sub(/^ *[^:]*: */, ""); print; exit }'
}
cache_controls() {
  printf '%s|%s' "$(header cache-control)" "$(tr -d '\r' < "$work/headers" | grep -ci '^cache-control:' || true)"
}

check_file_answers() {
  check "2-8 a Range request on $2 gets the 206 of the site" "$(request "$2" "$3" -H 'Range: bytes=0-1')" 206
  check "2-8 a Range request on $2 gets the Content-Range of the site" "$(header content-range)" 'bytes 0-1/204800'
  check "2-9 a Range request on $2 gets the one Cache-Control of the site" "$(cache_controls)" 'public, max-age=60|1'
  request "$2" "$3" >/dev/null
  check "2-8 an answer on $2 gets the ETag of the site" "$(header etag)" "$(stub_header "$1" "$4" etag)"
  check "2-8 an answer on $2 gets the Last-Modified of the site" "$(header last-modified)" "$(stub_header "$1" "$4" last-modified)"
  check "2-9 an answer on $2 gets the one Cache-Control of the site" "$(cache_controls)" 'public, max-age=60|1'
}

for site in 'www www.when.party /file 80' 'blog blog.when.party /file 80' \
  'books books.when.party /file 80' 'nii-au www.nii.au /file 80' \
  'signaling signaling.when.party /file 8080' 'games-tictactoe games.when.party /tictactoe/file 80'; do
  check_file_answers $site
done
request blog.when.party / >/dev/null
check '2-9 an answer without Cache-Control gets none from the proxy' "$(cache_controls)" '|0'

request blog.when.party /file >/dev/null
etag=$(header etag)
modified=$(header last-modified)
check '2-8 If-Range with the ETag of the site gets a 206' "$(request blog.when.party /file -H 'Range: bytes=0-1' -H "If-Range: $etag")" 206
check '2-8 If-Range with the Last-Modified of the site gets a 206' "$(request blog.when.party /file -H 'Range: bytes=0-1' -H "If-Range: $modified")" 206
check '2-8 a Range past the end gets the 416 of the site' "$(request blog.when.party /file -H 'Range: bytes=999999-')" 416
check '2-8 a Range past the end gets the Content-Range of the site' "$(header content-range)" 'bytes */204800'
check '2-8 If-Range that does not match gets the 200 of the site' "$(request blog.when.party /file -H 'Range: bytes=0-1' -H 'If-Range: "other"')" 200

head -c 1048576 /dev/zero > "$work/largest.bin"
head -c 1048577 /dev/zero > "$work/too-large.bin"
check '2-6 a body of 1 MiB reaches the site' "$(request www.when.party / --data-binary "@$work/largest.bin")" 200
check '2-6 a body larger than 1 MiB answers 413' "$(request www.when.party / --data-binary "@$work/too-large.bin")" 413
check_contains '2-6 a body larger than 1 MiB does not reach the site' "$(body)" '<center>nginx</center>'

check '2-5 the configs close a request after 90 seconds of silence, on every host' \
  "$(grep -rh 'proxy_read_timeout' "$repo/infra/nginx/conf.d" | tr -s ' ')" 'proxy_read_timeout 90s;'
proxy_set_read_timeout 1s
check '2-5 a site that answers within the time keeps the request' "$(request dtm-cleaning.when.party /quick)" 200
check '2-5 a site that keeps sending keeps the request open past the time' "$(request dtm-cleaning.when.party /stream)" 200
check '2-5 a site that keeps sending gets its whole response through' "$(body)" xxxxxxx
check '2-5 a site silent before its response answers 504' "$(request dtm-cleaning.when.party /silent)" 504
check '2-5 a site silent after its response started keeps its status' "$(request dtm-cleaning.when.party /stalled)" 200
check '2-5 a site silent after its response started is closed before it sends more' "$(body | grep -c y || true)" 0
check '2-5 a WebSocket stays open while its site sends' "$(websocket dtm-cleaning.when.party /ws/site 0 1.8)" sssssss
check '2-5 a WebSocket stays open while its client sends' "$(websocket dtm-cleaning.when.party /ws/client 7 0.4)" done
check '2-5 a silent WebSocket is closed' "$(websocket dtm-cleaning.when.party /ws/silent 0 1.8)" ''
proxy_set_read_timeout 90s

burst_start 15 www.when.party /slow
sleep 1
check '2-4 the 16th request in progress, on any other host, answers 503' "$(request www.nii.au /)" 503
wait
check '2-4 15 requests in progress are answered' "$(answered 200)" 15
burst_start 64 signaling.when.party /slow
sleep 1
check '2-4 the 65th request in progress on signaling.when.party answers 503' "$(request signaling.when.party /)" 503
wait
check '2-4 64 requests in progress on signaling.when.party are answered' "$(answered 200)" 64

burst 30 www.when.party /
first=$(answered 200)
burst 30 www.nii.au /
check_between '2-4 the other hosts answer 31 requests at once, together' "$((first + $(answered 200)))" 31 45
burst 140 signaling.when.party /
check_between '2-4 signaling.when.party answers 101 requests at once, on its own' "$(answered 200)" 101 115

check '2-7 the configs give a site 2 seconds to accept the connection, on every host' \
  "$(grep -rh 'proxy_connect_timeout' "$repo/infra/nginx/conf.d" | tr -s ' ')" 'proxy_connect_timeout 2s;'
gone=$(address nii-au)
docker stop nii-au >/dev/null
proxy_edit default.conf 's/^proxy_connect_timeout .*;$/proxy_connect_timeout 1s;/'
proxy_edit nii-au.conf "s/server nii-au:80 resolve;/server $gone:80;/"
check '2-7 a site that does not accept the connection answers 504' "$(request www.nii.au / --max-time 4)" 504

docker rm -f traefik-tempsites >/dev/null
echo_stub traefik-tempsites 8000
docker restart proxy-test-nginx >/dev/null
proxy_wait
check_file_answers traefik-tempsites dtm-cleaning.when.party /file 8000

finish
