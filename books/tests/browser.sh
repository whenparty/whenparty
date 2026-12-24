#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

network=books-tests-$$
site=books-tests-site-$$
proxy=books-tests-proxy-$$
playwright=$(sed -n 's/.*"@playwright\/test": "\(.*\)".*/\1/p' package.json)
pnpm=$(sed -n 's/.*"packageManager": "pnpm@\([^+"]*\).*/\1/p' package.json)
runner=books-tests:$playwright-$pnpm
work=$(mktemp -d)

cleanup() {
  docker rm -f "$site" "$proxy" "$site-next" "$proxy-next" >/dev/null 2>&1 || true
  docker network rm "$network" "$network-next" >/dev/null 2>&1 || true
  docker rmi "$site" "$site-next" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

mkdir "$work/next"
tar --exclude ./node_modules --exclude ./.pages --exclude ./dist -cf - . | tar -xf - -C "$work/next"
echo "document.documentElement.dataset.theatre = 'next'" >> "$work/next/src/scripts/theatre/theatre.ts"
sed 's/Fairy tales in Russian/Fairy tales of the next build/' src/andrew/index.njk > "$work/next/src/andrew/index.njk"

docker build --quiet --tag "$site" . >/dev/null &
building=$!
docker build --quiet --tag "$site-next" "$work/next" >/dev/null &
building_next=$!
docker build --quiet --tag "$runner" - >/dev/null <<END
FROM mcr.microsoft.com/playwright:v$playwright-noble
COPY --from=ghcr.io/pnpm/pnpm:$pnpm /opt/pnpm /opt/pnpm
END
wait "$building"
wait "$building_next"

mkdir "$work/voice" "$work/certs"
for card in src/andrew/*/book.json; do
  docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/books:ro" -v "$work/voice:/voice" "$runner" node /books/tests/silence.ts "/books/$card" /voice
done

cp -R ../infra/nginx/conf.d "$work/conf.d"
sed 's/^ssl_verify_client on;$/ssl_verify_client off;/' "$work/conf.d/default.conf" > "$work/default.conf"
mv "$work/default.conf" "$work/conf.d/default.conf"
echo 'set_real_ip_from 0.0.0.0/0;' > "$work/conf.d/cloudflare_real_ip.conf"
for domain in when.party nii.au; do
  openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=$domain" \
    -keyout "$work/certs/$domain.key" -out "$work/certs/$domain.crt" 2>/dev/null
done
chmod -R a+rX "$work"

start_site() {
  cat > "$work/$1.yml" <<END
services:
  books:
    image: $1
    container_name: $1
    restart: 'no'
    volumes:
      - type: bind
        source: $work/voice
        target: /usr/share/nginx/html/voice
        read_only: true
networks:
  wp_www:
    name: $3
END
  docker network create "$3" >/dev/null
  docker compose --project-name "$1" -f docker-compose.yml -f "$work/$1.yml" up -d --wait --wait-timeout 60
  docker run -d --name "$2" --network "$3" --network-alias "$4" \
    -v "$work/conf.d:/etc/nginx/conf.d:ro" -v "$work/certs:/etc/nginx/certs:ro" \
    "$(docker compose -f ../infra/docker-compose.yml config --images)" >/dev/null
}

start_site "$site" "$proxy" "$network" books.when.party
start_site "$site-next" "$proxy-next" "$network-next" books-next

docker run --rm --init --ipc=host --network "$network" --network "$network-next" -e CI \
  -v "$PWD:/books" -v /books/node_modules -v "$work/voice:/voice:ro" -v books-tests-pnpm:/pnpm-store -w /books "$runner" \
  sh -c '/opt/pnpm/pnpm install --frozen-lockfile --store-dir /pnpm-store >/dev/null &&
    until curl -ksf -o /dev/null https://books.when.party/; do sleep 0.2; done &&
    node_modules/.bin/playwright test "$@"' sh "$@"
