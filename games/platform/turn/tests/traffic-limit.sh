#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

coturn_image=$(awk '$1 == "image:" && $2 ~ /^coturn\// {print $2}' compose.yml)
limit_image=whenparty-games/turn-traffic-limit-test
name=turn-traffic-limit-$$
secret=traffic-limit-test-secret
server_ip=11.11.11.10
peer_ip=11.11.11.20
gigabyte=1073741824
seconds_in_31_days=2678400
limit_gigabytes=476
frame_extra_bytes=18
ethernet_header_bytes=14
test_bytes_per_second=20000
test_burst_bytes=100000
test_packets_per_second=100
test_burst_packets=500
attack_seconds=15
failures=0

setting() {
  awk -F= -v name="$1" '$1 == name {print $2}' traffic-limit.conf
}

bytes_per_second=$(setting bytes-per-second)
burst_bytes=$(setting burst-bytes)
packets_per_second=$(setting packets-per-second)
burst_packets=$(setting burst-packets)
month_bytes=$(((bytes_per_second + frame_extra_bytes * packets_per_second) * seconds_in_31_days +
  burst_bytes + frame_extra_bytes * burst_packets))
month_gigabytes=$((month_bytes / gigabyte))
echo "traffic-limit.conf, computed: N = (($bytes_per_second + $frame_extra_bytes * $packets_per_second) * $seconds_in_31_days" \
  "+ $burst_bytes + $frame_extra_bytes * $burst_packets) / $gigabyte = $month_gigabytes GB in 31 days; limit $limit_gigabytes GB"
if [ "$month_gigabytes" -gt "$limit_gigabytes" ]; then
  echo 'FAILED: the settings let TURN send more than the limit in 31 days'
  failures=$((failures + 1))
fi

config=$(mktemp)
printf 'bytes-per-second=%s\nburst-bytes=%s\npackets-per-second=%s\nburst-packets=%s\n' \
  "$test_bytes_per_second" "$test_burst_bytes" "$test_packets_per_second" "$test_burst_packets" > "$config"
chmod 644 "$config"

docker build --quiet --tag "$limit_image" --file Dockerfile ../.. >/dev/null
docker network create --internal --subnet 11.11.11.0/24 "$name" >/dev/null
cleanup() {
  docker ps --all --quiet --filter "name=^$name" | xargs docker rm --force >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
  rm -f "$config"
}
trap cleanup EXIT

docker run --detach --name "$name" --network "$name" --ip "$server_ip" -e TURN_SECRET="$secret" \
  -v "$PWD/turnserver.conf:/etc/coturn/turnserver.conf:ro" -v "$PWD/start.sh:/etc/coturn/start.sh:ro" \
  --read-only --tmpfs /tmp:size=1m,mode=1777 --cap-drop ALL --cap-add NET_BIND_SERVICE \
  --security-opt no-new-privileges:true --entrypoint /bin/sh "$coturn_image" /etc/coturn/start.sh >/dev/null
docker run --detach --name "$name-limit" --network "container:$name" --init --read-only \
  -v "$config:/etc/turn-traffic-limit/traffic-limit.conf:ro" \
  --cap-drop ALL --cap-add NET_ADMIN --security-opt no-new-privileges:true "$limit_image" >/dev/null
docker run --detach --name "$name-peer" --network "$name" --ip "$peer_ip" \
  --entrypoint turnutils_peer "$coturn_image" -L "$peer_ip" >/dev/null

ready=false
health=unknown
for _ in $(seq 1 30); do
  health=$(docker inspect --format '{{.State.Health.Status}}' "$name-limit")
  if [ "$health" = healthy ] &&
    docker run --rm --network "$name" --entrypoint turnutils_stunclient "$coturn_image" "$server_ip" >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
if [ "$ready" != true ]; then
  echo "FAILED: coturn did not answer STUN, or the limit was $health, within 30 tries"
  docker logs "$name-limit" 2>&1 | tail -10
  exit 1
fi

counter() {
  docker exec "$name" cat "/sys/class/net/eth0/statistics/$1"
}

attacker() {
  docker run --detach --name "$name-$1" --init --network "$name" --entrypoint turnutils_uclient "$coturn_image" \
    -m 16 -c -n 1000000 -l "$2" -z 2 -u "$1" -W "$secret" -e "$peer_ip" $3 "$server_ip" >/dev/null
}

phase() {
  label=$1
  payload=$2
  start_bytes=$(counter tx_bytes)
  start_packets=$(counter tx_packets)
  start_offered=$(counter "rx_$3")
  start_time=$(date +%s)
  attacker "$label-udp" "$payload" ''
  attacker "$label-tcp" "$payload" -t
  sleep "$attack_seconds"
  end_packets=$(counter tx_packets)
  end_bytes=$(counter tx_bytes)
  end_offered=$(counter "rx_$3")
  seconds=$(($(date +%s) - start_time + 1))
  docker ps --quiet --filter "name=^$name-$label-" | xargs docker rm --force >/dev/null
  sent_packets=$((end_packets - start_packets))
  sent_bytes=$((end_bytes - start_bytes - ethernet_header_bytes * sent_packets))
  offered=$((end_offered - start_offered))

  if [ "$offered" -lt $((10 * $4 * seconds)) ]; then
    echo "FAILED: $label packets: the attack brought coturn only $offered $3 in $seconds s, too few to test the limit"
    failures=$((failures + 1))
    return
  fi
  allowed_bytes=$((test_burst_bytes + test_bytes_per_second * seconds))
  allowed_packets=$((test_burst_packets + test_packets_per_second * seconds))
  echo "$label packets of $payload bytes, measured: $sent_bytes bytes in $sent_packets packets in at most $seconds s;" \
    "the test limit lets through $test_burst_bytes + $test_bytes_per_second * $seconds = $allowed_bytes bytes" \
    "and $test_burst_packets + $test_packets_per_second * $seconds = $allowed_packets packets"
  if [ "$sent_bytes" -gt "$allowed_bytes" ] || [ "$sent_packets" -gt "$allowed_packets" ]; then
    echo "FAILED: $label packets: coturn sent more than the limit lets through"
    failures=$((failures + 1))
  fi
}

phase large 1400 bytes "$test_bytes_per_second"
phase small 20 packets "$test_packets_per_second"

if [ "$failures" -gt 0 ]; then
  exit 1
fi
echo 'ok: coturn sends no more than the limit lets through'
