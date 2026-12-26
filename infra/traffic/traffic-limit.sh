#!/bin/sh
set -eu

folder=/etc/traffic-limit
record=/state/balance

setting() {
  awk -F= -v name="$1" '$1 == name { print $2 }' "$folder/traffic-limit.conf"
}

gigabytes() {
  echo $(($(setting "$1") * $(setting gigabyte)))
}

capacity=$(gigabytes capacity)
refill_per_day=$(gigabytes refill-per-day)
opening=$(gigabytes opening)
stop_at=$(gigabytes stop-at)
grant=$(gigabytes grant)
surcharge_percent=$(setting surcharge-percent)
surcharge_per_packet=$(setting surcharge-bytes-per-packet)

public_interface() {
  interfaces=$({ ip route; ip -6 route; } | sed -n 's/^default .*dev \([^ ]*\).*/\1/p' | sort -u)
  case $interfaces in
    '' | *[!A-Za-z0-9._-]*)
      echo "traffic-limit: the default routes lead through no interface or through several: $interfaces" >&2
      return 1
      ;;
  esac
  echo "$interfaces"
}

counted() {
  cat "/sys/class/net/$interface/statistics/$1"
}

seconds_up() {
  cut -d . -f 1 /proc/uptime
}

current_boot() {
  cat /proc/sys/kernel/random/boot_id
}

readable_record() {
  grep -Eqx -- '-?[0-9]+ [0-9a-f-]{36} [0-9]+ [0-9]+ [0-9]+' "$record" 2>/dev/null
}

last_balance() {
  if readable_record; then cut -d ' ' -f 1 "$record"; else echo "$opening"; fi
}

allowance() {
  left=$((($1 - stop_at) * 9 / 10))
  [ "$left" -gt 0 ] || left=0
  [ "$left" -le "$grant" ] || left=$grant
  echo "$left"
}

update_balance() {
  boot=$(current_boot)
  uptime=$(seconds_up)
  bytes=$(counted tx_bytes)
  packets=$(counted tx_packets)

  if readable_record; then
    read -r balance last_boot last_uptime last_bytes last_packets <"$record"
    uncounted=0
    if [ "$last_boot" != "$boot" ]; then
      uncounted=$(allowance "$balance")
      last_uptime=0
      last_bytes=0
      last_packets=0
    elif [ "$bytes" -lt "$last_bytes" ]; then
      uncounted=$(allowance "$balance")
      last_bytes=0
      last_packets=0
    fi
    refill=$(((uptime - last_uptime) * refill_per_day / 86400))
    sent=$(((bytes - last_bytes) * (100 + surcharge_percent) / 100 + (packets - last_packets) * surcharge_per_packet))
    balance=$((balance + refill - sent - uncounted))
  else
    balance=$opening
  fi
  [ "$balance" -le "$capacity" ] || balance=$capacity

  echo "$balance $boot $uptime $bytes $packets" >"$record.new"
  sync "$record.new"
  mv "$record.new" "$record"
  sync "${record%/*}"
}

sites_limited() {
  nft list quota inet site_traffic sites >/dev/null 2>&1
}

limit_sites() {
  nft -f - <<END
table inet site_traffic
delete table inet site_traffic
table inet site_traffic {
  quota sites { over $1 bytes }
  chain containers {
    type filter hook forward priority filter - 10; policy accept;
    meta oifkind "bridge" accept
    quota name "sites" drop
  }
  chain published_ports {
    type filter hook output priority filter - 10; policy accept;
    oifname "lo" accept
    meta oifkind "bridge" accept
    tcp sport { 80, 443 } quota name "sites" drop
  }
}
END
}

program_rules() {
  cat <<END
  limit ping { rate over $(setting ping-bytes-per-second) bytes/second burst $(setting ping-burst-bytes) bytes }
  limit programs { rate over $(setting programs-bytes-per-second) bytes/second burst $(setting programs-burst-bytes) bytes }
  chain ping_answers {
    limit name "ping" drop
    accept
  }
  chain programs {
    type filter hook output priority filter; policy accept;
    oifname "lo" accept
    meta oifkind "bridge" accept
    icmp type echo-reply goto ping_answers
    icmpv6 type echo-reply goto ping_answers
    icmpv6 type { nd-router-solicit, nd-neighbor-solicit, nd-neighbor-advert } accept
    tcp sport { 80, 443, 3478 } accept
    udp sport { 3478, 49152-49407 } accept
    limit name "programs" drop
  }
END
}

version_of() {
  printf '%s' "$1" | sha256sum | cut -c 1-16
}

programs_limited() {
  nft list table inet program_traffic 2>/dev/null | grep -q "comment \"$(version_of "$1")\""
}

limit_programs() {
  rules=$(program_rules)
  programs_limited "$rules" || nft -f - <<END
table inet program_traffic
delete table inet program_traffic
table inet program_traffic {
  comment "$(version_of "$rules")"
$rules
}
END
}

counting() {
  readable_record &&
    read -r balance last_boot last_uptime last_bytes last_packets <"$record" &&
    [ "$last_boot" = "$(current_boot)" ] && [ $(($(seconds_up) - last_uptime)) -le 150 ] &&
    sites_limited && programs_limited "$(program_rules)"
}

case "${1:-}" in
  check)
    counting
    exit
    ;;
  level)
    counting || exit 1
    if [ "$balance" -lt "$(gigabytes low-below)" ]; then echo low; else echo ok; fi
    exit
    ;;
esac

sites_limited || limit_sites "$(allowance "$(last_balance)")"
limit_programs

while true; do
  interface=$(public_interface)
  update_balance
  limit_sites "$(allowance "$balance")"
  limit_programs
  sleep "$(setting cycle-seconds)"
done
