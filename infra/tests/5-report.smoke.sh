#!/bin/sh
set -eu

repo=$(cd "$(dirname "$0")/../.." && pwd)
spec=$repo/infra/docs/specs/5-report.md
questions=$repo/infra/docs/vps-report.md
label=whenparty.report-test
image=whenparty-report-test
traffic=traffic-limit
host=report-test-host
canary=report-test-canary
exited=report-test-exited
rotated=report-test-rotated
failures=0
work=''

cleanup() {
  docker ps -aq --filter "label=$label" | xargs docker rm -f >/dev/null 2>&1 || true
  if [ -n "$work" ]; then rm -rf "$work"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM
cleanup
work=$(mktemp -d)

check() {
  if [ "$2" = "$3" ]; then
    echo "ok $1"
  else
    echo "not ok $1: got '$2', want '$3'"
    failures=$((failures + 1))
  fi
}

has_line() {
  grep -Ecx "$2" "$work/$1" || true
}

lacks() {
  if grep -qF "$2" "$work/$1"; then echo "has $2"; else echo none; fi
}

on_host() {
  docker exec "$host" sh -c "$1"
}

report() {
  set +e
  docker exec -e PROCESS_ENV=env-canary-process ${2:+-u "$2"} "$host" /opt/report/vps-report.sh >"$work/$1" 2>&1
  echo $? >"$work/$1.exit"
  set -e
}

docker build -q -t "$image" - >/dev/null <<'EOF'
FROM docker:27-cli AS docker
FROM ubuntu:24.04
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
  openssh-server ufw iptables fail2ban unattended-upgrades systemd iproute2 python3
COPY --from=docker /usr/local/bin/docker /usr/local/bin/docker
EOF

docker build -q -t "$image-traffic" "$repo/infra/traffic" >/dev/null
docker run -d --name "$traffic" --label "$label" --cap-drop ALL --cap-add NET_ADMIN --tmpfs /state "$image-traffic" >/dev/null
docker run -d --name "$canary" --label "$label" -e SECRET=env-canary-container "$image" \
  sh -c 'echo log-canary; exec sleep 600' arg-canary-container >/dev/null
docker run -d --name "$exited" --label "$label" --log-driver none "$image" true >/dev/null
docker run -d --name "$rotated" --label "$label" --log-opt max-size=1k --log-opt max-file=3 "$image" \
  sh -c 'seq 1 200; exec sleep 600' >/dev/null
docker run -d --name "$host" --label "$label" --cap-add NET_ADMIN \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v /var/lib/docker/containers:/var/lib/docker/containers:ro \
  "$image" sleep infinity >/dev/null
on_host 'mkdir /opt/report'
docker cp -q "$repo/infra/scripts/vps-report.sh" "$host:/opt/report/vps-report.sh"

on_host '
  set -e
  ufw allow 22/tcp comment comment-canary-ufw >/dev/null
  ufw allow from 173.245.48.0/20 to any port 443 proto tcp >/dev/null
  ufw deny 23/tcp >/dev/null
  ufw deny from 192.0.2.66 >/dev/null
  ufw reject from 192.0.2.88 >/dev/null
  ufw --force enable >/dev/null
  iptables -N DOCKER-USER
  iptables -A DOCKER-USER -s 192.0.2.77 -j DROP
  iptables -A DOCKER-USER -s 192.0.2.99 -j REJECT
  iptables -A DOCKER-USER -m iprange --src-range 192.0.2.110-192.0.2.119 -j DROP
  iptables -A DOCKER-USER -s 192.0.2.120 -j LOG --log-prefix ban
  iptables -A DOCKER-USER -s 173.245.48.0/20 -p tcp --dport 80 -j RETURN
  iptables -A DOCKER-USER -p tcp --dport 443 ! -s 173.245.48.0/20 -j DROP
  iptables -A DOCKER-USER -m comment --comment "comment-canary-iptables from -s 10.0.0.1" -j LOG --log-prefix keep
  iptables -A DOCKER-USER -j RETURN
  install -d -m 755 /run/sshd
  ssh-keygen -A >/dev/null
  printf "Port 2222\nPort 2223\nPermitRootLogin no\nPasswordAuthentication no\n" >/etc/ssh/sshd_config.d/test.conf
  /usr/sbin/sshd
  touch /var/log/auth.log
  printf "[sshd]\nenabled = true\nbackend = polling\nlogpath = /var/log/auth.log\nbanaction = iptables-multiport\n" \
    >/etc/fail2ban/jail.d/test.local
  fail2ban-client start >/dev/null 2>&1
  until fail2ban-client ping >/dev/null 2>&1; do sleep 0.2; done
  fail2ban-client set sshd banip 198.51.100.23 >/dev/null
  ssh-keygen -q -t ed25519 -N "" -C key -f /tmp/key
  key=$(cat /tmp/key.pub)
  useradd -m -s /bin/bash deployer
  mkdir /home/deployer/.ssh
  printf "%s\n# old key\n\nrestrict %s\nssh-ed25519 AAAAnotakey broken\n" "$key" "$key" >/home/deployer/.ssh/authorized_keys
  echo "$key" >/home/deployer/.ssh/authorized_keys2
  useradd -m -s /bin/bash withpassword
  echo withpassword:password-canary | chpasswd
  useradd -m -s /bin/bash nopassword
  passwd -d nopassword >/dev/null
  useradd -m -s /bin/bash brokenkey
  mkdir /home/brokenkey/.ssh
  echo "ssh-ed25519 AAAAnotakey broken" >/home/brokenkey/.ssh/authorized_keys
  for user in service:/usr/sbin/nologin locked:/bin/false; do
    useradd -m -s "${user#*:}" "${user%:*}"
    mkdir "/home/${user%:*}/.ssh"
    echo "$key" >"/home/${user%:*}/.ssh/authorized_keys"
  done
  mkdir -p /opt/services/app
  echo SECRET=env-canary-dotenv >/opt/services/app/.env
  nohup python3 -c "import socket, time; s = socket.socket(); s.bind((\"0.0.0.0\", 4444)); s.listen(); u = socket.socket(type=socket.SOCK_DGRAM); u.bind((\"0.0.0.0\", 5555)); time.sleep(600)" \
    arg-canary-process >/dev/null 2>&1 &
  until ss -H -tln | grep -q ":4444 "; do sleep 0.2; done
'

state() {
  on_host '
    iptables-save | grep -v "^#" | sed "s/\[[0-9]*:[0-9]*\]//"
    fail2ban-client status sshd
    dpkg -l | md5sum
    ls -l --full-time /var/lib/apt/lists
    systemctl is-enabled apt-daily.timer apt-daily-upgrade.timer
  '
  docker ps -a --filter "label=$label" --format '{{.ID}} {{.State}}'
  docker image ls -q --no-trunc | sort
  docker volume ls -q | sort
}
state >"$work/before"
on_host 'touch /tmp/before-report'
report full
state >"$work/after"

keys=$(sed -n '/^- `5-1`/,/^- `5-2`/s/^  | `\([a-z0-9_]*\)` .*/\1/p' "$spec")
printf '%s\n' "$keys" | sort >"$work/spec-keys"
cut -d ' ' -f 1 "$work/full" | sort -u >"$work/report-keys"

cat >"$work/formats" <<'EOF'
os .+
uptime_days [0-9]+
reboot_required (yes|no)
packages upgradable=[0-9]+ security=[0-9]+ lists_age_days=([0-9]+|none)
auto_updates unattended_upgrades=(installed|missing) enable=[^ ]+ update_package_lists=[^ ]+ unattended_upgrade=[^ ]+ update_timer=[^ ]+ upgrade_timer=[^ ]+
load [0-9.]+ [0-9.]+ [0-9.]+ cpus=[0-9]+
memory total_mb=[0-9]+ available_mb=[0-9]+
swap total_mb=[0-9]+ free_mb=[0-9]+
disk total_mb=[0-9]+ used_mb=[0-9]+ available_mb=[0-9]+
docker_disk (images|containers|local_volumes|build_cache) total=[0-9]+ active=[0-9]+ size=[^ ]+ reclaimable=[^ ]+
image [^ ]+:[^ ]+ created=[0-9]{4}-[0-9]{2}-[0-9]{2} size=[^ ]+
container [^ ]+ image=[^ ]+ state=[a-z]+ health=[a-z]+ started=[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}Z restarts=[0-9]+
container_usage [^ ]+ cpu=[0-9.]+% memory=[0-9.]+[A-Za-z]+
container_log [^ ]+ bytes=([0-9]+|none)
port (tcp|udp) [^ ]+:[0-9*]+ [^ ]+
ufw (active|inactive)
ufw_default incoming=[a-z]+ outgoing=[a-z]+ routed=[a-z]+
ufw_rule [^|]+ \| (ALLOW|DENY|REJECT|LIMIT)( IN| OUT| FWD)? \| [^|]+( \| [^|]+)?
ufw_blocked_sources [0-9]+
docker_user (ipv4|ipv6) (none|[-!].+)
docker_user_blocked_sources (ipv4|ipv6) [0-9]+
ssh (port|permitrootlogin|passwordauthentication|kbdinteractiveauthentication) [^ ]+
fail2ban (running|stopped)
fail2ban_jail [^ ]+ banned=[0-9]+
user [^ ]+ password=(yes|no|empty) keys=[0-9]+
traffic (ok|low)
(packages|auto_updates|docker_disk|port|ufw|ssh|fail2ban|traffic) unavailable
docker_user (ipv4|ipv6) unavailable
EOF

check '5-1 the report exits with 0' "$(cat "$work/full.exit")" 0
check '5-1 each line has a key of the table and its fields' "$(grep -Evx -f "$work/formats" "$work/full" || true)" ''
check '5-1 the report prints every key of the table' "$(comm -23 "$work/spec-keys" "$work/report-keys" | tr '\n' ' ')" ''
check '5-1 the report prints no key outside the table' "$(comm -13 "$work/spec-keys" "$work/report-keys" | tr '\n' ' ')" ''
for key in os uptime_days reboot_required packages auto_updates load memory swap disk ufw ufw_default ufw_blocked_sources fail2ban traffic; do
  check "5-1 $key prints one line" "$(has_line full "$key .*")" 1
done
check '5-1 docker_disk prints one line for each type' "$(has_line full 'docker_disk (images|containers|local_volumes|build_cache) .*')" 4
check '5-1 load gives the number of CPUs' "$(has_line full "load .* cpus=$(on_host nproc)")" 1
check '5-1 memory gives the total' "$(has_line full "memory total_mb=$(on_host "free -m | awk '/^Mem:/ { print \$2 }'") .*")" 1
check '5-1 disk gives the total of /' "$(has_line full "disk total_mb=$(on_host "df -Pm / | awk 'NR == 2 { print \$2 }'") .*")" 1
check '5-1 the timers of the updates are enabled' "$(has_line full 'auto_updates .* update_timer=enabled upgrade_timer=enabled')" 1
check '5-1 an image is listed without its id' "$(has_line full "image $image:latest created=.*")" 1
check '5-1 a running container gives its CPU and memory' "$(has_line full "container_usage $canary cpu=.*% memory=.*")" 1
check '5-1 a container that exited gives no CPU and memory' "$(has_line full "container_usage $exited .*")" 0
sed -n '/^## Questions and goals/,/^## Weekly check/p' "$questions" | awk -F '|' 'NF > 4 { print $4 }' | grep -o '`[a-z0-9_]*`' | tr -d '`' | sort -u >"$work/question-keys"
check '5-1 each key of the table answers a question of vps-report.md' "$(comm -23 "$work/spec-keys" "$work/question-keys" | tr '\n' ' ')" ''
check '5-1 the questions of vps-report.md name no key outside the table' "$(comm -13 "$work/spec-keys" "$work/question-keys" | tr '\n' ' ')" ''
check '5-1 a running container is listed' \
  "$(has_line full "container $canary image=$image state=running health=none started=.* restarts=0")" 1
check '5-1 a container that exited is listed' "$(has_line full "container $exited image=$image state=exited .*")" 1
check '5-1 the log of a container has a size' "$(has_line full "container_log $canary bytes=[1-9][0-9]*")" 1
check '5-1 the size of a log counts its rotated files' \
  "$(has_line full "container_log $rotated bytes=(1[1-9][0-9][0-9]|[2-9][0-9]{3})")" 1
check '5-1 a container without a log file has none' "$(has_line full "container_log $exited bytes=none")" 1
check '5-1 a TCP port names its program' "$(has_line full 'port tcp 0\.0\.0\.0:2222 sshd')" 1
check '5-1 a port of a program with arguments names the program' "$(has_line full 'port tcp 0\.0\.0\.0:4444 python3')" 1
check '5-1 a UDP port names its program' "$(has_line full 'port udp 0\.0\.0\.0:5555 python3')" 1
check '5-1 ufw is active' "$(has_line full 'ufw active')" 1
check '5-1 ufw gives its defaults' "$(has_line full 'ufw_default incoming=deny outgoing=allow routed=(deny|disabled)')" 1
check '5-1 a rule of ufw is printed without its comment' "$(has_line full 'ufw_rule 22/tcp \| ALLOW IN \| Anywhere')" 1
check '5-1 a rule of ufw from a source that it allows is printed' \
  "$(has_line full 'ufw_rule 443/tcp \| ALLOW IN \| 173\.245\.48\.0/20')" 1
check '5-1 a rule of ufw that denies a port from anywhere is printed' "$(has_line full 'ufw_rule 23/tcp \| DENY IN \| Anywhere')" 1
check '5-1 a rule of DOCKER-USER is printed' "$(has_line full 'docker_user ipv4 -j RETURN')" 1
check '5-1 a rule of DOCKER-USER that lets a source through is printed' \
  "$(has_line full 'docker_user ipv4 -s 173\.245\.48\.0/20 -p tcp -m tcp --dport 80 -j RETURN')" 1
check '5-1 a rule of DOCKER-USER for all but a source is printed' \
  "$(has_line full 'docker_user ipv4 ! -s 173\.245\.48\.0/20 -p tcp -m tcp --dport 443 -j DROP')" 1
check '5-1 a rule of DOCKER-USER whose comment names a source is printed without the comment' \
  "$(has_line full 'docker_user ipv4 -j LOG --log-prefix keep')" 1
check '5-1 each port of sshd' "$(has_line full 'ssh port 222[23]')" 2
check '5-1 root login over SSH' "$(has_line full 'ssh permitrootlogin no')" 1
check '5-1 password login over SSH' "$(has_line full 'ssh passwordauthentication no')" 1
check '5-1 keyboard-interactive login over SSH' "$(has_line full 'ssh kbdinteractiveauthentication [a-z]+')" 1
check '5-1 fail2ban runs' "$(has_line full 'fail2ban running')" 1
check '5-1 a jail gives the number it bans' "$(has_line full 'fail2ban_jail sshd banned=1')" 1
check '5-1 a balance of traffic that has just started is low' "$(has_line full 'traffic low')" 1
check '5-1 a user with keys in both files can log in' "$(has_line full 'user deployer password=no keys=3')" 1
check '5-1 a user with a password can log in' "$(has_line full 'user withpassword password=yes keys=0')" 1
check '5-1 a user with an empty password can log in' "$(has_line full 'user nopassword password=empty keys=0')" 1
check '5-1 a line that is not a key does not count' "$(has_line full 'user brokenkey .*')" 0
check '5-1 a user whose shell is nologin cannot log in' "$(has_line full 'user service .*')" 0
check '5-1 a user whose shell is false cannot log in' "$(has_line full 'user locked .*')" 0
check '5-1 a user without a password or keys cannot log in' "$(has_line full 'user root .*')" 0

for canary_text in env-canary-container env-canary-process env-canary-dotenv log-canary arg-canary-container \
  arg-canary-process password-canary comment-canary-ufw comment-canary-iptables 198.51.100.23 192.0.2.66 192.0.2.77 192.0.2.88 192.0.2.99 192.0.2.11 192.0.2.120; do
  check "5-2 the report leaves out $canary_text" "$(lacks full "$canary_text")" none
done
check '5-2 the rules of ufw that block a source are counted' "$(has_line full 'ufw_blocked_sources 2')" 1
check '5-2 the rules of DOCKER-USER that block a source are counted' "$(has_line full 'docker_user_blocked_sources ipv4 4')" 1

check '5-4 the firewall, bans, containers, images, volumes, packages and timers are as before' \
  "$(diff "$work/before" "$work/after" || true)" ''
check '5-4 no file under /etc, /home, /opt, /root, /tmp or /var/lib/apt changed' \
  "$(on_host 'find /etc /home /opt /root /tmp /var/lib/apt -newer /tmp/before-report')" ''

on_host '
  for program in /usr/bin/apt /usr/bin/apt-config /usr/bin/ss /usr/sbin/ufw /usr/sbin/iptables /usr/sbin/ip6tables; do
    mv "$program" "$program.off"
  done
  mv /usr/local/bin/docker /usr/local/bin/docker.off
  printf "#!/bin/sh\nif [ \"\$1 \$2\" = \"system df\" ]; then exec docker.off \"\$@\"; fi\nif [ \"\$1\" = exec ]; then exit 1; fi\nexec sleep 60\n" >/usr/local/bin/docker
  mv /usr/sbin/sshd /usr/sbin/sshd.off
  printf "#!/bin/sh\necho stderr-canary >&2\nexit 1\n" >/usr/sbin/sshd
  mv /usr/bin/fail2ban-client /usr/bin/fail2ban-client.off
  printf "#!/bin/sh\necho Traceback >&2\nexit 1\n" >/usr/bin/fail2ban-client
  chmod +x /usr/local/bin/docker /usr/sbin/sshd /usr/bin/fail2ban-client
'
start=$(date +%s)
report missing
check '5-3 the report exits with 0 when programs are missing, fail or hang' "$(cat "$work/missing.exit")" 0
check '5-3 a program that hangs is given up within 10 seconds' "$(test $(($(date +%s) - start)) -lt 25 && echo yes)" yes
for group in packages auto_updates docker_disk port ufw ssh fail2ban traffic; do
  check "5-3 $group is unavailable without its program" "$(has_line missing "$group unavailable")" 1
done
check '5-3 docker_user is unavailable for each family without its program' \
  "$(has_line missing 'docker_user (ipv4|ipv6) unavailable')" 2
check '5-3 a group whose program fails part way prints only its unavailable line' \
  "$(grep -Ec '^(docker_disk [a-z]|image|container|container_log|ufw_default|ufw_rule|ufw_blocked_sources|docker_user_blocked_sources|fail2ban_jail) ' "$work/missing" || true)" 0
check '5-3 the other groups go on' "$(has_line missing 'memory .*')" 1
check '5-2 the errors of a program stay out of the report' "$(lacks missing stderr-canary)" none
on_host '
  rm /usr/local/bin/docker /usr/sbin/sshd /usr/bin/fail2ban-client
  for program in /usr/bin/*.off /usr/sbin/*.off /usr/local/bin/*.off; do mv "$program" "${program%.off}"; done
'

on_host '
  fail2ban-client stop >/dev/null
  ufw disable >/dev/null
  pkill sshd
  pkill python3
  while ss -H -tuln | grep -q .; do sleep 0.2; done
  touch /var/run/reboot-required
  systemctl disable apt-daily.timer >/dev/null 2>&1
  find /var/lib/apt/lists -maxdepth 1 -type f -exec touch -d "@$(($(date +%s) - 10 * 86400 - 3600))" {} +
  mv /usr/bin/apt /usr/bin/apt.off
  printf "#!/bin/sh\necho Listing...\necho \"app-security-tools/noble-updates 2.0 amd64 [upgradable from: 1.0]\"\necho \"openssl/noble-updates,noble-security 3.0 amd64 [upgradable from: 2.0]\"\n" >/usr/bin/apt
  chmod +x /usr/bin/apt
'
docker exec "$traffic" sed -i "s/^[^ ]*/$((200 * 1073741824))/" /state/balance
report stopped
check '5-1 a balance of traffic of 200 GB is not low' "$(has_line stopped 'traffic ok')" 1
check '5-1 each line has a key of the table and its fields when services stop' \
  "$(grep -Evx -f "$work/formats" "$work/stopped" || true)" ''
check '5-1 no port is listed when nothing listens' "$(has_line stopped 'port .*')" 0
check '5-1 fail2ban that does not answer is stopped' "$(has_line stopped 'fail2ban stopped')" 1
check '5-1 a stopped fail2ban lists no jails' "$(has_line stopped 'fail2ban_jail .*')" 0
check '5-1 ufw is inactive' "$(has_line stopped 'ufw inactive')" 1
check '5-1 an inactive ufw prints no defaults or rules' "$(has_line stopped 'ufw_(default|rule|blocked_sources) .*')" 0
check '5-1 a pending reboot' "$(has_line stopped 'reboot_required yes')" 1
check '5-1 a disabled timer of the updates' "$(has_line stopped 'auto_updates .* update_timer=disabled upgrade_timer=enabled')" 1
check '5-1 a package counts as security only by its suite, and the lists give their age' \
  "$(has_line stopped 'packages upgradable=2 security=1 lists_age_days=10')" 1

report other nobody
check '5-5 another user gets exit code 1' "$(cat "$work/other.exit")" 1
check '5-5 another user gets only the line that root is needed' "$(cat "$work/other")" 'vps-report.sh needs root'

checker=$repo/infra/scripts/check-vps-report.sh
mkdir -p "$work/goals/repo/one" "$work/goals/repo/two/deep" "$work/goals/repo/node_modules/x"
printf 'services:\n  app:\n    container_name: alpha\n' >"$work/goals/repo/one/compose.yml"
printf 'services:\n  web:\n    container_name: beta\n' >"$work/goals/repo/two/deep/docker-compose.yml"
printf 'services:\n  dep:\n    container_name: gamma\n' >"$work/goals/repo/node_modules/x/compose.yml"
printf '%s\n' 173.245.48.0/20 103.21.244.0/22 2400:cb00::/32 >"$work/goals/cloudflare"
cat >"$work/goals/report" <<'EOF'
os Ubuntu 24.04.1 LTS
uptime_days 10
reboot_required no
packages upgradable=3 security=0 lists_age_days=2
auto_updates unattended_upgrades=installed enable=unset update_package_lists=1 unattended_upgrade=1 update_timer=enabled upgrade_timer=enabled
load 0.10 0.20 1.00 cpus=1
memory total_mb=1000 available_mb=200
swap total_mb=0 free_mb=0
disk total_mb=20480 used_mb=17408 available_mb=3072
docker_disk images total=5 active=3 size=1.5GB reclaimable=2GB
docker_disk containers total=2 active=2 size=10MB reclaimable=0B
docker_disk local_volumes total=0 active=0 size=0B reclaimable=0B
docker_disk build_cache total=0 active=0 size=0B reclaimable=0B
image nginx:1.31.8-alpine created=2026-11-06 size=52MB
container alpha image=nginx state=running health=healthy started=2026-12-01T10:00:00Z restarts=0
container_usage alpha cpu=0.10% memory=10MiB
container_log alpha bytes=104857600
container beta image=www state=running health=none started=2026-12-01T10:00:00Z restarts=0
container_usage beta cpu=0.00% memory=5MiB
container_log beta bytes=none
port tcp 0.0.0.0:22 sshd
port tcp 0.0.0.0:443 docker-proxy
port tcp [::]:80 docker-proxy
port udp 0.0.0.0:3478 turnserver
port udp 0.0.0.0:49407 turnserver
port tcp 127.0.0.1:8080 node
port udp [::1]:9000 node
ufw active
ufw_default incoming=deny outgoing=allow routed=disabled
ufw_rule 22/tcp | ALLOW IN | Anywhere
ufw_blocked_sources 0
docker_user ipv4 -m conntrack --ctstate RELATED,ESTABLISHED -j RETURN
docker_user ipv4 -s 173.245.48.0/20 -p tcp -m multiport --dports 80,443 -j RETURN
docker_user ipv4 -s 103.21.244.0/22 -p tcp -m tcp --dport 443 -j RETURN
docker_user ipv4 -p tcp -m multiport --dports 80,443 -j DROP
docker_user ipv4 -j RETURN
docker_user_blocked_sources ipv4 0
docker_user ipv6 -s 2400:cb00::/32 -p tcp -m multiport --dports 80,443 -j RETURN
docker_user ipv6 -p tcp -m multiport --dports 80,443 -j DROP
docker_user_blocked_sources ipv6 0
ssh port 22
ssh permitrootlogin no
ssh passwordauthentication no
ssh kbdinteractiveauthentication no
fail2ban running
fail2ban_jail sshd banned=2
user deployer password=no keys=1
user whenparty-report password=no keys=2
traffic ok
EOF

goals() {
  status=0
  sh "$checker" "$work/goals/repo" 'deployer blogaudio whenparty-report' "$work/goals/cloudflare" <"$1" 2>&1 || status=$?
  echo "exit $status"
}

goal() {
  sed "$2" "$work/goals/report" >"$work/goals/variant"
  goals "$work/goals/variant" | grep -E " $1\$" || echo "no line for $1"
}

goals "$work/goals/report" >"$work/goals/all"
check '5-6 a report that meets every goal gives ok for each goal, in the order of the table, and exit 0' "$(cat "$work/goals/all")" \
  "$(printf 'ok %s\n' security-updates package-lists auto-updates no-reboot memory load disk logs old-images services restarts \
    only-ours open-ports cloudflare ufw users ssh fail2ban traffic; echo 'exit 0')"
check '5-6 a goal that fails gives exit 1' \
  "$(sed 's/security=0/security=1/' "$work/goals/report" >"$work/goals/variant"; goals "$work/goals/variant" | tail -n 1)" 'exit 1'
check '5-6 a low balance fails traffic' "$(goal traffic 's/^traffic ok/traffic low/')" 'failed traffic'
check '5-6 a balance that nobody counts fails traffic' "$(goal traffic 's/^traffic ok/traffic unavailable/')" 'failed traffic'
check '5-6 a report without the balance fails traffic' "$(goal traffic '/^traffic/d')" 'failed traffic'
check '5-6 a security update fails security-updates' "$(goal security-updates 's/security=0/security=1/')" 'failed security-updates'
check '5-6 lists of 3 days fail package-lists' "$(goal package-lists 's/lists_age_days=2/lists_age_days=3/')" 'failed package-lists'
check '5-6 lists of unknown age fail package-lists' "$(goal package-lists 's/lists_age_days=2/lists_age_days=none/')" 'failed package-lists'
check '5-6 a disabled timer fails auto-updates' "$(goal auto-updates 's/upgrade_timer=enabled/upgrade_timer=disabled/')" 'failed auto-updates'
check '5-6 unattended-upgrades missing fails auto-updates' "$(goal auto-updates 's/=installed/=missing/')" 'failed auto-updates'
check '5-6 Unattended-Upgrade 0 fails auto-updates' "$(goal auto-updates 's/unattended_upgrade=1/unattended_upgrade=0/')" 'failed auto-updates'
check '5-6 Update-Package-Lists unset fails auto-updates' "$(goal auto-updates 's/update_package_lists=1/update_package_lists=unset/')" 'failed auto-updates'
check '5-6 Enable 0 fails auto-updates' "$(goal auto-updates 's/enable=unset/enable=0/')" 'failed auto-updates'
check '5-6 a pending reboot fails no-reboot' "$(goal no-reboot 's/reboot_required no/reboot_required yes/')" 'failed no-reboot'
check '5-6 memory below a fifth fails memory' "$(goal memory 's/available_mb=200/available_mb=199/')" 'failed memory'
check '5-6 a load over 15 minutes above the CPUs fails load' "$(goal load 's/0.20 1.00 cpus/0.20 1.01 cpus/')" 'failed load'
check '5-6 less than 3072 MB free fails disk' "$(goal disk 's/available_mb=3072/available_mb=3071/')" 'failed disk'
check '5-6 a log over 100 MiB fails logs' "$(goal logs 's/bytes=104857600/bytes=104857601/')" 'failed logs'
check '5-6 more than 2 GB of images to reclaim fails old-images' "$(goal old-images 's/reclaimable=2GB/reclaimable=2.01GB/')" 'failed old-images'
check '5-6 2000 MB of images to reclaim meets old-images' "$(goal old-images 's/reclaimable=2GB/reclaimable=2000MB/')" 'ok old-images'
check '5-6 an exited container fails services' "$(goal services '/^container beta/s/state=running/state=exited/')" 'failed services'
check '5-6 an unhealthy container fails services' "$(goal services 's/health=healthy/health=unhealthy/')" 'failed services'
check '5-6 a container of the repository that does not run fails services' "$(goal services '/ beta /d')" 'failed services'
check '5-6 a restart fails restarts' "$(goal restarts '/^container alpha/s/restarts=0/restarts=1/')" 'failed restarts'
check '5-6 a container from no compose file fails only-ours' \
  "$(goal only-ours '$a\
container stranger image=x state=running health=none started=2026-12-01T10:00:00Z restarts=0')" 'failed only-ours'
check '5-6 a container from a compose file under node_modules fails only-ours' \
  "$(goal only-ours '$a\
container gamma image=x state=running health=none started=2026-12-01T10:00:00Z restarts=0')" 'failed only-ours'
check '5-6 a port above the range of TURN fails open-ports' "$(goal open-ports 's/0.0.0.0:49407/0.0.0.0:49408/')" 'failed open-ports'
check '5-6 another port open to the internet fails open-ports' "$(goal open-ports 's/127.0.0.1:8080/0.0.0.0:8080/')" 'failed open-ports'
check '5-6 a port of the SSH server meets open-ports' "$(goal open-ports 's/ssh port 22/ssh port 2222/; s/0.0.0.0:22 /0.0.0.0:2222 /')" 'ok open-ports'
check '5-6 a rule that lets 443 through from another source fails cloudflare' \
  "$(goal cloudflare 's/-s 103.21.244.0\/22/-s 198.51.100.0\/24/')" 'failed cloudflare'
check '5-6 a rule that lets everything through before the drop fails cloudflare' \
  "$(goal cloudflare '/--ctstate/s/.*/docker_user ipv4 -j RETURN/')" 'failed cloudflare'
check '5-6 no rule that drops 80 and 443 fails cloudflare' "$(goal cloudflare '/ipv4 -p tcp -m multiport --dports 80,443 -j DROP/d')" 'failed cloudflare'
check '5-6 IPv6 without the drop fails cloudflare' "$(goal cloudflare '/ipv6 -p tcp -m multiport --dports 80,443 -j DROP/d')" 'failed cloudflare'
check '5-6 IPv6 without the chain meets cloudflare' "$(goal cloudflare '/docker_user.* ipv6 /d; $a\
docker_user ipv6 none')" 'ok cloudflare'
check '5-6 an inactive ufw fails ufw' "$(goal ufw 's/ufw active/ufw inactive/; /ufw_default/d')" 'failed ufw'
check '5-6 incoming allowed by default fails ufw' "$(goal ufw 's/incoming=deny/incoming=allow/')" 'failed ufw'
check '5-6 a user outside the list fails users' "$(goal users 's/user deployer/user intruder/')" 'failed users'
check '5-6 a user with a password fails users' "$(goal users 's/user deployer password=no/user deployer password=yes/')" 'failed users'
check '5-6 root login by key only meets ssh' "$(goal ssh 's/permitrootlogin no/permitrootlogin prohibit-password/')" 'ok ssh'
check '5-6 root login by key only, by its old name, meets ssh' "$(goal ssh 's/permitrootlogin no/permitrootlogin without-password/')" 'ok ssh'
check '5-6 root login with a password fails ssh' "$(goal ssh 's/permitrootlogin no/permitrootlogin yes/')" 'failed ssh'
check '5-6 root login only for forced commands fails ssh' "$(goal ssh 's/permitrootlogin no/permitrootlogin forced-commands-only/')" 'failed ssh'
check '5-6 password login allowed fails ssh' "$(goal ssh 's/passwordauthentication no/passwordauthentication yes/')" 'failed ssh'
check '5-6 a missing setting of SSH fails ssh' "$(goal ssh '/kbdinteractiveauthentication/d')" 'failed ssh'
check '5-6 a stopped fail2ban fails fail2ban' "$(goal fail2ban 's/fail2ban running/fail2ban stopped/; /fail2ban_jail/d')" 'failed fail2ban'
check '5-6 fail2ban without a jail for sshd fails fail2ban' "$(goal fail2ban 's/fail2ban_jail sshd/fail2ban_jail recidive/')" 'failed fail2ban'
check '5-6 Docker unavailable fails the goals of Docker' \
  "$(sed -E '/^(docker_disk|image |container)/d; $a\
docker_disk unavailable' "$work/goals/report" >"$work/goals/variant"; goals "$work/goals/variant" | grep -E 'logs|old-images|services|restarts|only-ours' | tr '\n' ' ')" \
  'failed logs failed old-images failed services failed restarts failed only-ours '
check '5-6 an unavailable group fails its goal' "$(goal ssh '/^ssh /d; $a\
ssh unavailable')" 'failed ssh'

if [ "$failures" -gt 0 ]; then
  echo "$failures failed"
  exit 1
fi
