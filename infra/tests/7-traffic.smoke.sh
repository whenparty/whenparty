#!/bin/sh
set -eu
. "$(dirname "$0")/proxy.sh"

limit_image=whenparty-traffic-limit-test
limit=$repo/infra/traffic
outside=proxy-test-outside
trap 'cleanup; docker network rm "$outside" >/dev/null 2>&1 || true' EXIT
docker network rm "$outside" >/dev/null 2>&1 || true

setting() {
  awk -F= -v name="$1" '$1 == name { print $2 }' "${2:-$limit/traffic-limit.conf}"
}

turn_conf=$repo/games/platform/turn/traffic-limit.conf
month=$(($(setting capacity) + 31 * $(setting refill-per-day)))
echo "31 days: $(setting capacity) + 31 * $(setting refill-per-day) = $month GB of $(setting gigabyte) bytes"
check '7-1 the balance lets at most 980 GB through in 31 days' "$month" 980
check '7-1 a GB has 1,073,741,824 bytes' "$(setting gigabyte)" 1073741824
check '7-3 the answers to ping' "$(setting ping-bytes-per-second) after $(setting ping-burst-bytes)" '2000 after 10485760'
check '7-3 the other programs of the VPS' "$(setting programs-bytes-per-second) after $(setting programs-burst-bytes)" '20000 after 1073741824'
lost=$((month - $(setting stop-at) + $(setting opening)))
echo "31 days with one lost value: $month - $(setting stop-at) + $(setting opening) = $lost GB"
check '7-1, 7-4 the VPS sends at most 1,000 GB in 31 days in which the value is lost once' "$([ "$lost" -le 1000 ] && echo yes || echo no)" yes

charge() {
  echo $((($1 + 14 * $2) * (100 + $(setting surcharge-percent)) / 100 + $2 * $(setting surcharge-bytes-per-packet)))
}
shortest_answer=28
shortest_reply=40
ping_rate=$(setting ping-bytes-per-second)
programs_rate=$(setting programs-bytes-per-second)
turn_charge=$(charge "$(setting bytes-per-second "$turn_conf")" "$(setting packets-per-second "$turn_conf")")
ping_charge=$(charge "$ping_rate" $((ping_rate / shortest_answer)))
programs_charge=$(charge "$programs_rate" $((programs_rate / shortest_reply)))
day=$(((turn_charge + ping_charge + programs_charge) * 86400))
refill=$(($(setting refill-per-day) * $(setting gigabyte)))
echo "a day without sites: TURN $turn_charge + ping $ping_charge + programs $programs_charge bytes a second, $((day * 100 / $(setting gigabyte))) hundredths of a GB"
check '7-2 the balance grows faster than TURN and the VPS itself can use it' "$([ "$day" -lt "$refill" ] && echo yes || echo no)" yes

port_bits_per_second=1000000000
grant_seconds=$(($(setting grant) * $(setting gigabyte) * 8 / port_bits_per_second))
echo "between two counts: $(setting grant) GB leave in $grant_seconds s at 1 Gbit/s, a count comes every $(setting cycle-seconds) s"
check '7-5 a count comes every minute' "$(setting cycle-seconds)" 60
check '7-5 what a count leaves the sites lasts until the next count at the full speed of the port' "$([ "$(setting cycle-seconds)" -lt "$grant_seconds" ] && echo yes || echo no)" yes

docker build --quiet --tag "$limit_image" "$limit" >/dev/null

run traffic-test-cells --cap-drop ALL --cap-add NET_ADMIN --sysctl net.ipv6.conf.all.disable_ipv6=0 --init --entrypoint sleep "$limit_image" 600
docker exec traffic-test-cells sh -c '
  sink=$(ip route | sed -n "s/^default via \([0-9.]*\)\.[0-9]* .*/\1.254/p")
  arp -s "$sink" 02:00:00:00:00:01
  head -c 28000000 /dev/zero | timeout 2 nc -u "$sink" 9 || true' >/dev/null 2>&1
cat "$repo/infra/tests/7-traffic.cells.sh" "$repo/infra/tests/7-traffic.states.sh" "$repo/infra/tests/7-traffic.sums.sh" |
  docker exec -i traffic-test-cells sh >"$work/cells" 2>&1 &
cells=$!

mkdir -p "$work/state"
chmod 777 "$work/state"
echo_stub www

docker network create "$outside" >/dev/null
docker run -d --name traffic-test-vps --label "$label" --network "$outside" --cap-add NET_ADMIN --sysctl net.ipv4.ip_forward=1 \
  --init --entrypoint sleep "$limit_image" 600 >/dev/null
docker network connect "$network" traffic-test-vps
gateway=$(docker network inspect -f '{{range .IPAM.Config}}{{.Gateway}} {{end}}' "$outside" | cut -d ' ' -f 1)
vps=$(docker inspect -f "{{(index .NetworkSettings.Networks \"$outside\").IPAddress}}" traffic-test-vps)
docker exec -i traffic-test-vps sh -eu <<EOF_VPS
ip route replace default via $gateway dev eth0
nft -f - <<EOF_RULES
table ip published {
  chain incoming {
    type nat hook prerouting priority dstnat
    iifname "eth0" tcp dport 443 dnat to $(address www):80
  }
  chain outgoing {
    type nat hook postrouting priority srcnat
    oifname != "eth0" masquerade
  }
}
EOF_RULES
cat >/program.sh <<'EOF_PROGRAM'
while read -r header && [ "\$header" != "\$(printf '\r')" ]; do :; done
printf 'HTTP/1.0 200 OK\r\n\r\n'
head -c 3000000 /dev/zero
EOF_PROGRAM
nc -lk -p 8081 -e sh /program.sh >/dev/null 2>&1 &
nc -lk -p 3478 -e sh /program.sh >/dev/null 2>&1 &
nc -lk -p 80 -e sh /program.sh >/dev/null 2>&1 &
EOF_VPS
docker run -d --name traffic-test-client --label "$label" --network "$outside" --init --entrypoint sleep "$image" 600 >/dev/null

unit=100000
sed -e "s/^gigabyte=.*/gigabyte=$unit/" -e 's/^cycle-seconds=.*/cycle-seconds=1/' \
  -e 's/^ping-burst-bytes=.*/ping-burst-bytes=20000/' -e 's/^programs-burst-bytes=.*/programs-burst-bytes=200000/' \
  "$limit/traffic-limit.conf" >"$work/traffic-limit.conf"
chmod 644 "$work/traffic-limit.conf"
docker run -d --name traffic-test-limit --label "$label" --network container:traffic-test-vps --init --read-only --memory 16m --memory-swap 16m \
  --cap-drop ALL --cap-add NET_ADMIN --security-opt no-new-privileges:true --health-interval 1s \
  -v "$work/traffic-limit.conf:/etc/traffic-limit/traffic-limit.conf:ro" -v "$work/state:/state" "$limit_image" >/dev/null
tries=0
until [ "$(docker inspect -f '{{.State.Health.Status}}' traffic-test-limit)" = healthy ] || [ "$tries" -ge 20 ]; do
  tries=$((tries + 1))
  sleep 0.5
done
check '7-1 the container of the balance passes its health check' "$(docker inspect -f '{{.State.Health.Status}}' traffic-test-limit)" healthy

sent() {
  docker exec traffic-test-vps cat /sys/class/net/eth0/statistics/tx_bytes
}
visit() {
  docker exec traffic-test-client sh -c "
    i=0
    while [ \$i -lt $1 ]; do
      i=\$((i + 1))
      curl -s --max-time $2 -o /dev/null -w '%{http_code} %{size_download}\n' http://$vps:443$3 &
    done
    wait"
}

written=40
docker exec traffic-test-limit sed -i "s/^[^ ]*/$((written * unit))/" /state/balance
before=$(sent)
sleep 1.5
check_between '7-4 the balance goes on from a value that a person writes' "$(cut -d ' ' -f 1 "$work/state/balance")" $(((written - 1) * unit)) $(((written + 1) * unit))
check '7-2 above 10 GB a page of a site answers' "$(visit 1 2 / | cut -d ' ' -f 1)" 200
visit 60 8 /file >"$work/files"
all=$(($(sent) - before))
allowed=$(((written - $(setting stop-at)) * unit))
echo "measured: the VPS sent $all bytes when 60 files of 204,800 bytes were asked for; the balance allows ($written - $(setting stop-at)) * $unit = $allowed bytes"
check_between '7-1, 7-2 the sites send no more than the balance above 10 GB' "$all" $((allowed / 2)) "$allowed"

docker exec traffic-test-limit sed -i "s/^[^ ]*/$((($(setting stop-at) - 1) * unit))/" /state/balance
sleep 1.5
check '7-2 below 10 GB a page of a site gets no answer' "$(visit 1 2 / | cut -d ' ' -f 1)" 000

fetch() {
  docker exec traffic-test-client curl -s --max-time 5 -o /dev/null -w '%{size_download}' "http://$vps:$1/file" || true
}
fetch 8081 >"$work/program" &
fetching=$!
fetch 3478 >"$work/turn" &
fetching="$fetching $!"
fetch 80 >"$work/published" &
fetching="$fetching $!"
start=$(date +%s)
answers=$(docker exec traffic-test-client sh -c "for i in 1 2 3 4 5 6 7 8; do ping -q -c 100 -i 0.02 -W 1 -s 1000 $vps & done; wait" |
  awk '/packets received/ { sum += $4 } END { print sum + 0 }')
seconds=$(($(date +%s) - start + 1))
wait $fetching || true
ping_allowed=$((20000 + $(setting ping-bytes-per-second) * seconds))
echo "measured: $((answers * 1028)) bytes of answers to 800 pings of 1,028 bytes in at most $seconds s; the limit allows 20000 + $(setting ping-bytes-per-second) * $seconds = $ping_allowed"
check_between '7-3 answers to ping stay within their limit' "$((answers * 1028))" 10000 "$ping_allowed"

program=$(cat "$work/program")
programs_allowed=$((200000 + $(setting programs-bytes-per-second) * 6))
echo "measured: a program of the VPS sent $program bytes in 5 s; the limit allows 200000 + $(setting programs-bytes-per-second) * 6 = $programs_allowed"
check_between '7-3 a program of the VPS stays within its limit' "$program" 100000 "$programs_allowed"
check '7-2 below 10 GB what Docker sends itself from the port of a site is dropped' "$(cat "$work/published")" 0
check '7-2, 7-3 the ports of TURN stay outside the limits of the sites and of the programs' "$(cat "$work/turn")" 3000000
wait "$cells" || true
cat "$work/cells"
failures=$((failures + $(grep -c '^not ok' "$work/cells" || true)))
check '7-4 every cell of the state table and every sum ran' "$(grep -c '^ok\|^not ok' "$work/cells")" \
  "$(cat "$repo/infra/tests/7-traffic.states.sh" "$repo/infra/tests/7-traffic.sums.sh" | grep -c '^cell\|^sum\|^level')"

finish
