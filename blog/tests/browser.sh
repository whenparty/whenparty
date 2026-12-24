#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

run=blog-tests-$$
playwright=$(sed -n 's/.*"@playwright\/test": "\(.*\)".*/\1/p' package.json)
pnpm=$(sed -n 's/.*"packageManager": "pnpm@\([^+"]*\).*/\1/p' package.json)
runner=blog-tests:$playwright-$pnpm
nginx=$(docker compose -f ../infra/docker-compose.yml config --images)
work=$(mktemp -d)

cleanup() {
  for build in published next; do
    docker rm -f "$run-$build-site" "$run-$build-proxy" >/dev/null 2>&1 || true
    docker network rm "$run-$build" >/dev/null 2>&1 || true
    docker rmi "$run-$build-site" >/dev/null 2>&1 || true
  done
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

docker build --quiet --tag "$runner" - >/dev/null <<END
FROM mcr.microsoft.com/playwright:v$playwright-noble
COPY --from=ghcr.io/pnpm/pnpm:$pnpm /opt/pnpm /opt/pnpm
END
sh tests/next-build.sh "$work/next"
docker build --quiet --tag "$run-published-site" . >/dev/null
docker build --quiet --tag "$run-next-site" "$work/next" >/dev/null

mkdir "$work/audio" "$work/certs"
recordings=$(sed -n 's/^ *file: *\([a-z0-9.-]*\.mp3\) *$/\/audio\/\1/p' src/posts/*/index.md)
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/tests:/tests:ro" -v "$work/audio:/audio" "$runner" node /tests/silence.js $recordings

cp -R ../infra/nginx/conf.d "$work/conf.d"
sed 's/^ssl_verify_client on;$/ssl_verify_client off;/' "$work/conf.d/default.conf" > "$work/default.conf"
mv "$work/default.conf" "$work/conf.d/default.conf"
echo 'set_real_ip_from 0.0.0.0/0;' > "$work/conf.d/cloudflare_real_ip.conf"
for domain in when.party nii.au; do
  openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=$domain" -addext "subjectAltName=DNS:$domain,DNS:*.$domain" \
    -keyout "$work/certs/$domain.key" -out "$work/certs/$domain.crt" 2>/dev/null
done
chmod -R a+rX "$work"

for build in published next; do
  docker network create "$run-$build" >/dev/null
  docker run -d --name "$run-$build-site" --network "$run-$build" --network-alias blog \
    -v "$work/audio:/usr/share/nginx/html/audio:ro" "$run-$build-site" >/dev/null
  docker run -d --name "$run-$build-proxy" --network "$run-$build" --network-alias "$build" \
    -v "$work/conf.d:/etc/nginx/conf.d:ro" -v "$work/certs:/etc/nginx/certs:ro" "$nginx" >/dev/null
done

docker run --rm --init --ipc=host --network "$run-published" --network "$run-next" --add-host blog.when.party:127.0.0.1 -e CI \
  -v "$PWD:/blog" -v /blog/node_modules -v "$work/certs:/certs:ro" -v blog-tests-pnpm:/pnpm-store -w /blog "$runner" \
  sh -c '/opt/pnpm/pnpm install --frozen-lockfile --store-dir /pnpm-store >/dev/null &&
    for build in published next; do
      until curl -ksf -o /dev/null --connect-to "blog.when.party:443:$build:443" https://blog.when.party/; do sleep 0.2; done
    done &&
    node_modules/.bin/playwright test "$@"' sh "$@"
