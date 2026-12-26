folder=/etc/traffic-limit
record=/state/balance
gigabyte=1000000
production=$(cat "$folder/traffic-limit.conf")
boot=$(cat /proc/sys/kernel/random/boot_id)
other_boot=00000000-0000-0000-0000-000000000000

counted() {
  cat "/sys/class/net/eth0/statistics/$1"
}

seconds_up() {
  cut -d . -f 1 /proc/uptime
}

sites() {
  left=$(nft list quota inet site_traffic sites 2>/dev/null | awk '$1 == "over" { print $2 }')
  case $left in
    '') echo 'sites have no limit' ;;
    0) echo 'sites stop' ;;
    *) if [ "$left" -le $((10 * gigabyte)) ]; then echo 'sites go on'; else echo 'sites may send more than 10 GB'; fi ;;
  esac
}

run_limit() {
  setup=" $2 "
  case $1 in stop) kernel_left=0 balance=500 ;; *) kernel_left=$((5 * gigabyte)) balance=10000 ;; esac
  refill=0
  cell_boot=$boot
  cell_uptime=$(seconds_up)
  cell_bytes=$(counted tx_bytes)
  cell_packets=$(counted tx_packets)
  case $setup in *' refill '* | *' unseen-time '*) refill=864000 ;; esac
  case $setup in *' unseen-time '*) cell_uptime=$((cell_uptime - 20)) ;; esac
  case $setup in *' unseen-traffic '*) cell_bytes=0 cell_packets=0 ;; esac
  case $setup in *' recounted '*) cell_bytes=$((cell_bytes * 2)) cell_packets=$((cell_packets * 2)) ;; esac
  case $setup in *' restarted '*) cell_boot=$other_boot ;; esac
  printf '%s\n' "$production" |
    sed -e "s/^gigabyte=.*/gigabyte=$gigabyte/" -e 's/^cycle-seconds=.*/cycle-seconds=1/' \
      -e "s/^refill-per-day=.*/refill-per-day=$refill/" >"$folder/traffic-limit.conf"
  rm -rf /state
  mkdir -p /state
  hundredths=$(printf '%s' "$setup" | sed -n 's/.* balance=\([0-9]*\)\.\([0-9]*\) .*/\1\2/p; s/.* balance=\([0-9]*\) .*/\100/p')
  case $setup in
    *' missing '*) ;;
    *' unreadable '*) echo 12 >"$record" ;;
    *) echo "$((${hundredths:-$balance} * gigabyte / 100)) $cell_boot $cell_uptime $cell_bytes $cell_packets" >"$record" ;;
  esac
  cp "$record" /tmp/before 2>/dev/null || : >/tmp/before
  gateway=$(ip route | awk '$1 == "default" { print $3 }')
  case $setup in *' no-route '*) ip route del default ;; esac
  case $setup in *' two-routes '*) ip link add other type dummy && ip link set other up && ip -6 route add default dev other ;; esac

  nft delete table inet site_traffic 2>/dev/null || true
  case $setup in *' restarted '*) ;; *) nft "add table inet site_traffic; add quota inet site_traffic sites { over $kernel_left bytes }" ;; esac
  case $setup in *' unwritable '*) mkdir "$record.new" ;; esac
  programs=$PATH
  case $setup in *' refused '*) programs=/refused:$PATH ;; esac

  PATH=$programs sh "$folder/traffic-limit.sh" >/tmp/output 2>&1 &
  limit=$!
  tries=0
  while [ "$tries" -lt 15 ] && kill -0 "$limit" 2>/dev/null; do
    if [ -e "$record" ] && ! cmp -s "$record" /tmp/before && sh "$folder/traffic-limit.sh" check; then break; fi
    tries=$((tries + 1))
    sleep 0.1
  done
  case $setup in *' stopped '*) kill "$limit" 2>/dev/null; wait "$limit" 2>/dev/null || true ;; esac
  got=$(sites)
  kill "$limit" 2>/dev/null
  wait "$limit" 2>/dev/null
  ip link del other 2>/dev/null || true
  ip route | grep -q '^default' || ip route add default via "$gateway"
}

mkdir -p /refused
printf '#!/bin/sh\n[ "$1" != -f ] || exit 1\nexec /usr/sbin/nft "$@"\n' >/refused/nft
chmod +x /refused/nft

cell() {
  run_limit "$2" "$4"
  if [ "$got" = "$5" ]; then
    echo "ok $1 sites $2, $3: $5"
  else
    echo "not ok $1 sites $2, $3: got '$got', want '$5' $(head -c 300 /tmp/output)"
  fi
}

level() {
  run_limit on "$3"
  case " $3 " in
    *' counted-ago='*)
      age=${3##*counted-ago=}
      edited=$(awk -v age="${age%% *}" '{ $3 -= age; print }' "$record") && echo "$edited" >"$record"
      ;;
    *' then-no-route '*) ip route del default ;;
    *' then-unreadable '*) echo 12 >"$record" ;;
    *' counted-before-start '*) sed -i "s/$boot/$other_boot/" "$record" ;;
    *' sites-unlimited '*) nft delete table inet site_traffic ;;
    *' programs-unlimited '*) nft delete table inet program_traffic ;;
  esac
  got=$(sh "$folder/traffic-limit.sh" level 2>/dev/null) || got=unknown
  ip route | grep -q '^default' || ip route add default via "$gateway"
  if [ "$got" = "$4" ]; then echo "ok $1 $2: $4"; else echo "not ok $1 $2: got '$got', want '$4'"; fi
}

sum() {
  run_limit on "$3"
  balance=$(cut -d ' ' -f 1 "$record")
  if [ "$balance" -ge "$4" ] && [ "$balance" -le "$5" ]; then
    echo "ok $1 $2: $balance"
  else
    echo "not ok $1 $2: got $balance, want $4 to $5"
  fi
}
