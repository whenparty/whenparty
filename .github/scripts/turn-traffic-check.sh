#!/bin/sh
set -eu

coturn_image=$(awk '$1 == "image:" && $2 ~ /^coturn\// {print $2}' games/platform/turn/compose.yml)
server=$(getent ahostsv4 turn.when.party | awk 'NR == 1 {print $1}')
seconds=1500
attackers=10
name=turn-traffic-check

received() {
  cat /sys/class/net/eth0/statistics/rx_bytes
}

docker pull --quiet "$coturn_image" >/dev/null
start_bytes=$(received)
echo "Start: $(date -u '+%Y-%m-%d %H:%M:%S') UTC, $seconds s through $server"
for attacker in $(seq 1 "$attackers"); do
  docker run --detach --name "$name-$attacker" --init --entrypoint timeout "$coturn_image" "$seconds" \
    turnutils_uclient -m 16 -c -y -n 1000000 -l 1400 -z 2 -u "$name-$attacker" -W "$TURN_SECRET" "$server" >/dev/null
done
for attacker in $(seq 1 "$attackers"); do
  docker wait "$name-$attacker" >/dev/null
done
echo "End: $(date -u '+%Y-%m-%d %H:%M:%S') UTC; the runner received $(($(received) - start_bytes)) bytes"
