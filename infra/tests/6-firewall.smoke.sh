#!/bin/sh
set -eu

repo=$(cd "$(dirname "$0")/../.." && pwd)
run_id=$(od -An -N6 -tx1 /dev/urandom | tr -d ' \n')
label=whenparty.firewall-test=$run_id
host=firewall-test-$run_id
failures=0
work=$(mktemp -d)

cleanup() {
  docker ps -aq --filter "label=$label" | xargs docker rm -f >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

check() {
  if [ "$2" = "$3" ]; then
    echo "ok $1"
  else
    echo "not ok $1: got '$2', want '$3'"
    failures=$((failures + 1))
  fi
}

on_host() {
  docker exec "$host" sh -c "$1"
}

docker run -d --name "$host" --label "$label" --cap-add NET_ADMIN ubuntu:24.04 sleep infinity >/dev/null
on_host 'apt-get update -qq >/dev/null 2>&1 && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq iptables iproute2 >/dev/null 2>&1'
docker cp -q "$repo/infra/scripts/cloudflare-firewall.sh" "$host:/firewall.sh" 2>/dev/null || true
docker cp -q "$repo/infra/scripts/check-vps-report.sh" "$host:/check.sh"

chains() {
  on_host 'for program in iptables ip6tables; do
    $program -F DOCKER-USER 2>/dev/null || $program -N DOCKER-USER
    $program -A DOCKER-USER -j RETURN
  done'
}

firewall() {
  on_host "sh /firewall.sh $1 >/dev/null 2>&1; echo \$?"
}

rules() {
  on_host "$1 -S DOCKER-USER | grep -v '^-N '"
}

printf '%s\n' '# Cloudflare IPv4 ranges' 'set_real_ip_from 173.245.48.0/20;' 'set_real_ip_from 103.21.244.0/22;' '' \
  '# Cloudflare IPv6 ranges' 'set_real_ip_from 2400:cb00::/32;' >"$work/ranges"
grep -v ':' "$work/ranges" >"$work/ranges-v4"
docker cp -q "$work/ranges" "$host:/ranges"
docker cp -q "$work/ranges-v4" "$host:/ranges-v4"
interface=$(on_host "ip route show default | awk '{ for (i = 1; i < NF; i++) if (\$i == \"dev\") { print \$(i + 1); exit } }'")

expected_v4="-A DOCKER-USER -i $interface -m conntrack --ctstate RELATED,ESTABLISHED -j RETURN
-A DOCKER-USER -s 173.245.48.0/20 -i $interface -p tcp -m multiport --dports 80,443 -j RETURN
-A DOCKER-USER -s 103.21.244.0/22 -i $interface -p tcp -m multiport --dports 80,443 -j RETURN
-A DOCKER-USER -i $interface -m conntrack --ctstate NEW -j DROP
-A DOCKER-USER -j RETURN"
expected_v6="-A DOCKER-USER -i $interface -m conntrack --ctstate RELATED,ESTABLISHED -j RETURN
-A DOCKER-USER -s 2400:cb00::/32 -i $interface -p tcp -m multiport --dports 80,443 -j RETURN
-A DOCKER-USER -i $interface -m conntrack --ctstate NEW -j DROP
-A DOCKER-USER -j RETURN"

chains
check '6-1 the script exits with 0' "$(firewall /ranges)" 0
check '6-1 iptables gets the rules of Cloudflare' "$(rules iptables)" "$expected_v4"
check '6-1 ip6tables gets the rules of Cloudflare' "$(rules ip6tables)" "$expected_v6"
report=$( (rules iptables | sed 's/^-A DOCKER-USER /docker_user ipv4 /'; rules ip6tables | sed 's/^-A DOCKER-USER /docker_user ipv6 /'))
check '6-1 the rules meet the goal cloudflare of the check of the report' \
  "$(printf '%s\n' "$report" | docker exec -i "$host" sh -c 'cat > /report && grep -o "[0-9a-f:./]*/[0-9]*" /ranges > /cloudflare; sh /check.sh / "" /cloudflare < /report | grep cloudflare' || true)" \
  'ok cloudflare'

check '6-2 a second run exits with 0' "$(firewall /ranges)" 0
check '6-2 a second run leaves the rules of iptables as they are' "$(rules iptables)" "$expected_v4"
check '6-2 a second run tells that nothing changed' "$(on_host 'sh /firewall.sh /ranges')" 'iptables: unchanged
ip6tables: unchanged'

chains
check '6-3 a missing file gives exit 1' "$(firewall /missing)" 1
check '6-3 a missing file leaves iptables as it is' "$(rules iptables)" '-A DOCKER-USER -j RETURN'
check '6-3 a missing file leaves ip6tables as it is' "$(rules ip6tables)" '-A DOCKER-USER -j RETURN'
check '6-3 a file without IPv6 ranges gives exit 1' "$(firewall /ranges-v4)" 1
check '6-3 a file without IPv6 ranges still sets iptables' "$(rules iptables)" "$expected_v4"
check '6-3 a file without IPv6 ranges leaves ip6tables as it is' "$(rules ip6tables)" '-A DOCKER-USER -j RETURN'

on_host 'ip6tables -F DOCKER-USER && ip6tables -X DOCKER-USER'
on_host 'iptables -F DOCKER-USER && iptables -A DOCKER-USER -j RETURN'
check '6-1 without the chain in ip6tables, the script still exits with 0' "$(firewall /ranges)" 0
check '6-1 without the chain in ip6tables, iptables gets the rules' "$(rules iptables)" "$expected_v4"
check '6-1 without the chain in ip6tables, the script adds none' "$(on_host 'ip6tables -S DOCKER-USER >/dev/null 2>&1 && echo chain || echo none')" none

if [ "$failures" -gt 0 ]; then
  echo "$failures failed"
  exit 1
fi
