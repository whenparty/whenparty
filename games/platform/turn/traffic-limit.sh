#!/bin/sh
set -eu

folder=/etc/turn-traffic-limit

setting() {
  awk -F= -v name="$2" '$1 == name {print $2}' "$folder/$1"
}

listening_port=$(setting turnserver.conf listening-port)
relay_ports=$(setting turnserver.conf min-port)-$(setting turnserver.conf max-port)

rules="limit turn_bytes {
  rate over $(setting traffic-limit.conf bytes-per-second) bytes/second burst $(setting traffic-limit.conf burst-bytes) bytes
}
limit turn_packets {
  rate over $(setting traffic-limit.conf packets-per-second)/second burst $(setting traffic-limit.conf burst-packets) packets
}
chain output {
  type filter hook output priority filter; policy accept;
  oifname \"lo\" accept
  udp sport { $listening_port, $relay_ports } limit name \"turn_bytes\" drop
  udp sport { $listening_port, $relay_ports } limit name \"turn_packets\" drop
  tcp sport $listening_port limit name \"turn_bytes\" drop
  tcp sport $listening_port limit name \"turn_packets\" drop
}"
version=$(printf '%s' "$rules" | sha256sum | cut -c1-16)

applied() {
  nft list table inet turn_traffic_limit 2>/dev/null | grep -q "comment \"$version\""
}

apply() {
  nft -f - <<EOF
table inet turn_traffic_limit
delete table inet turn_traffic_limit
table inet turn_traffic_limit {
  comment "$version"
  $rules
}
EOF
}

if [ "${1:-}" = check ]; then
  applied
  exit
fi

while true; do
  applied || apply
  sleep 10
done
