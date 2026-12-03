#!/bin/sh
set -eu

ranges_file=${1:-/opt/services/whenparty/infra/nginx/conf.d/cloudflare_real_ip.conf}
status=0

interface=$(ip route show default | awk '{ for (i = 1; i < NF; i++) if ($i == "dev") { print $(i + 1); exit } }')
if [ -z "$interface" ]; then
  echo 'no default route, so no interface to filter' >&2
  exit 1
fi

wanted_rules() {
  echo "-A DOCKER-USER -i $interface -m conntrack --ctstate RELATED,ESTABLISHED -j RETURN"
  for range in $1; do
    echo "-A DOCKER-USER -s $range -i $interface -p tcp -m multiport --dports 80,443 -j RETURN"
  done
  echo "-A DOCKER-USER -i $interface -m conntrack --ctstate NEW -j DROP"
  echo '-A DOCKER-USER -j RETURN'
}

set_chain() {
  program=$1
  family_pattern=$2
  if ! current=$("$program" -S DOCKER-USER 2>/dev/null); then
    return
  fi
  ranges=$(sed -n 's/^set_real_ip_from \([^;]*\);$/\1/p' "$ranges_file" 2>/dev/null | grep -e "$family_pattern" || true)
  if [ -z "$ranges" ]; then
    echo "$program: no ranges of Cloudflare in $ranges_file, so the rules stay as they are" >&2
    status=1
    return
  fi
  wanted=$(wanted_rules "$ranges")
  if [ "$(printf '%s\n' "$current" | grep -v '^-N ')" = "$wanted" ]; then
    echo "$program: unchanged"
    return
  fi
  printf '*filter\n:DOCKER-USER - [0:0]\n%s\nCOMMIT\n' "$wanted" | "$program-restore" --noflush
  echo "$program: updated"
}

set_chain iptables '\.'
set_chain ip6tables ':'
exit "$status"
