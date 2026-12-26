#!/bin/sh
set -uf
export LC_ALL=C
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
if [ "$(id -u)" != 0 ]; then
  echo 'vps-report.sh needs root' >&2
  exit 1
fi
exec 2>/dev/null
tab=$(printf '\t')

has() {
  command -v "$1" >/dev/null
}

run() {
  timeout 10 "$@"
}

print_system() {
  name=$(sed -n 's/^PRETTY_NAME=//p' /etc/os-release | tr -d "\"'")
  printf 'os %s\n' "${name:-unknown}"
  awk '{ print "uptime_days", int($1 / 86400) }' /proc/uptime
  if [ -e /var/run/reboot-required ]; then echo 'reboot_required yes'; else echo 'reboot_required no'; fi
}

print_packages() {
  if ! has apt || ! upgradable=$(run apt list --upgradable); then
    echo 'packages unavailable'
    return
  fi
  newest=$(find /var/lib/apt/lists -maxdepth 1 -type f -name '*Release' -printf '%T@\n' | sort -n | tail -n 1)
  printf '%s\n' "$upgradable" | awk -v newest="$newest" -v now="$(date +%s)" '
    $1 ~ /\// { all++; split($1, name, "/"); if (name[2] ~ /-security/) security++ }
    END {
      age = newest == "" ? "none" : int((now - newest) / 86400)
      printf "packages upgradable=%d security=%d lists_age_days=%s\n", all, security, age
    }'
}

print_auto_updates() {
  if ! has apt-config || ! config=$(run apt-config dump); then
    echo 'auto_updates unavailable'
    return
  fi
  installed=missing
  if [ "$(run dpkg-query -W -f='${db:Status-Status}' unattended-upgrades)" = installed ]; then installed=installed; fi
  update_timer=$(run systemctl is-enabled apt-daily.timer)
  upgrade_timer=$(run systemctl is-enabled apt-daily-upgrade.timer)
  printf '%s\n' "$config" | awk -v installed="$installed" -v update_timer="${update_timer:-unknown}" -v upgrade_timer="${upgrade_timer:-unknown}" '
    function value(name) { return name in values && values[name] != "" ? values[name] : "unset" }
    { v = $2; gsub(/^"|";$/, "", v); values[$1] = v }
    END {
      printf "auto_updates unattended_upgrades=%s enable=%s update_package_lists=%s unattended_upgrade=%s update_timer=%s upgrade_timer=%s\n",
        installed, value("APT::Periodic::Enable"), value("APT::Periodic::Update-Package-Lists"),
        value("APT::Periodic::Unattended-Upgrade"), update_timer, upgrade_timer
    }'
}

print_resources() {
  awk -v cpus="$(nproc)" '{ print "load", $1, $2, $3, "cpus=" cpus }' /proc/loadavg
  awk '
    $1 == "MemTotal:" { memory = $2 } $1 == "MemAvailable:" { available = $2 }
    $1 == "SwapTotal:" { swap = $2 } $1 == "SwapFree:" { free = $2 }
    END {
      printf "memory total_mb=%d available_mb=%d\n", memory / 1024, available / 1024
      printf "swap total_mb=%d free_mb=%d\n", swap / 1024, free / 1024
    }' /proc/meminfo
  df -Pm / | awk 'NR == 2 { printf "disk total_mb=%d used_mb=%d available_mb=%d\n", $2, $3, $4 }'
}

docker_lines() {
  usage=$(run docker system df --format '{{.Type}}\t{{.TotalCount}}\t{{.Active}}\t{{.Size}}\t{{.Reclaimable}}') || return 1
  images=$(run docker image ls --format '{{.Repository}}:{{.Tag}}\t{{.CreatedAt}}\t{{.Size}}') || return 1
  usages=$(run docker stats --no-stream --format '{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}') || return 1
  containers=$(run docker ps -aq) || return 1
  details=''
  if [ -n "$containers" ]; then
    details=$(run docker inspect --format '{{.Name}}{{"\t"}}{{.Config.Image}}{{"\t"}}{{.State.Status}}{{"\t"}}{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}{{"\t"}}{{.State.StartedAt}}{{"\t"}}{{.RestartCount}}{{"\t"}}{{.LogPath}}' $containers) || return 1
  fi
  printf '%s\n' "$usage" | awk -F '\t' 'NF > 0 {
    type = tolower($1); gsub(/ /, "_", type); split($5, reclaimable, " ")
    printf "docker_disk %s total=%s active=%s size=%s reclaimable=%s\n", type, $2, $3, $4, reclaimable[1]
  }'
  printf '%s\n' "$images" | awk -F '\t' 'NF > 0 {
    split($2, created, " ")
    printf "image %s created=%s size=%s\n", $1, created[1], $3
  }'
  printf '%s\n' "$usages" | awk -F '\t' 'NF > 0 {
    split($3, memory, " ")
    printf "container_usage %s cpu=%s memory=%s\n", $1, $2, memory[1]
  }'
  printf '%s\n' "$details" | while IFS="$tab" read -r name image state health started restarts log; do
    [ -n "$name" ] || continue
    name=${name#/}
    started=$(printf '%s' "$started" | sed 's/\.[0-9]*//')
    bytes=none
    if [ -n "$log" ] && [ -f "$log" ]; then
      bytes=$(find "${log%/*}" -maxdepth 1 -type f -name "${log##*/}*" -printf '%s\n' | awk '{ sum += $1 } END { print sum + 0 }')
    fi
    printf 'container %s image=%s state=%s health=%s started=%s restarts=%s\n' "$name" "$image" "$state" "$health" "$started" "$restarts"
    printf 'container_log %s bytes=%s\n' "$name" "$bytes"
  done
}

print_docker() {
  if has docker && lines=$(docker_lines); then
    printf '%s\n' "$lines"
  else
    echo 'docker_disk unavailable'
  fi
}

print_ports() {
  if ! has ss || ! sockets=$(run ss -H -tulpn); then
    echo 'port unavailable'
    return
  fi
  printf '%s\n' "$sockets" | awk 'NF > 0 {
    programs = ""; rest = $0
    while (match(rest, /\("[^"]*"/)) {
      program = substr(rest, RSTART + 2, RLENGTH - 3); rest = substr(rest, RSTART + RLENGTH)
      if (index("," programs ",", "," program ",") == 0) programs = programs (programs == "" ? "" : ",") program
    }
    printf "port %s %s %s\n", $1, $5, programs == "" ? "unknown" : programs
  }'
}

print_ufw() {
  if ! has ufw || ! status=$(run ufw status verbose); then
    echo 'ufw unavailable'
    return
  fi
  printf '%s\n' "$status" | awk '
    function trim(text) { gsub(/^ +| +$/, "", text); return text }
    /^Status: / { active = $2 == "active"; print "ufw", $2; next }
    !active { next }
    /^Default: / {
      n = split(substr($0, 10), policies, /, /); line = "ufw_default"
      for (i = 1; i <= n; i++) { split(policies[i], parts, " "); gsub(/[()]/, "", parts[2]); line = line " " parts[2] "=" parts[1] }
      print line; next
    }
    /^--/ { rules = 1; next }
    rules {
      at = 0; rest = $0
      while (match(rest, / (ALLOW|DENY|REJECT|LIMIT)( IN| OUT| FWD)? /)) { at += RSTART; size = RLENGTH; rest = substr($0, at + 1) }
      if (!at) next
      to = trim(substr($0, 1, at - 1)); action = trim(substr($0, at, size)); from = trim(substr($0, at + size))
      if (match(from, / +# /)) from = substr(from, 1, RSTART - 1)
      if (action ~ /^(DENY|REJECT)/ && from !~ /^Anywhere/) { blocked++; next }
      print "ufw_rule " to " | " action " | " from
    }
    END { if (active) print "ufw_blocked_sources", blocked + 0 }'
}

print_docker_user() {
  family=$1
  program=$2
  if ! has "$program" || ! rules=$(run "$program" -S); then
    echo "docker_user $family unavailable"
    return
  fi
  printf '%s\n' "$rules" | awk -v family="$family" '
    $1 == "-N" && $2 == "DOCKER-USER" { chain = 1 }
    $1 == "-A" && $2 == "DOCKER-USER" {
      rule = $0; sub(/^-A DOCKER-USER /, "", rule)
      gsub(/(-m comment )?--comment ("[^"]*"|[^ ]+) ?/, "", rule)
      n = split(rule, word, " "); source = 0; target = ""
      for (i = 1; i <= n; i++) {
        if ((word[i] == "-s" || word[i] == "--src-range" || word[i] == "--ctorigsrc") && (i == 1 || word[i - 1] != "!")) source = 1
        if (word[i] == "-j" || word[i] == "-g") target = word[i + 1]
      }
      if (source && target != "ACCEPT" && target != "RETURN") { blocked++; next }
      print "docker_user", family, rule; printed++
    }
    END {
      if (!printed) print "docker_user", family, "none"
      if (chain) print "docker_user_blocked_sources", family, blocked + 0
    }'
}

print_ssh() {
  if ! has sshd || ! config=$(run sshd -T); then
    echo 'ssh unavailable'
    return
  fi
  printf '%s\n' "$config" | awk '
    $1 == "port" || $1 == "permitrootlogin" || $1 == "passwordauthentication" || $1 == "kbdinteractiveauthentication" { print "ssh", $1, $2 }'
}

jail_lines() {
  for jail in $(printf '%s\n' "$1" | sed -n 's/.*Jail list:[[:space:]]*//p' | tr ',' ' '); do
    banned=$(run fail2ban-client status "$jail" | sed -n 's/.*Currently banned:[[:space:]]*//p')
    case "$banned" in '' | *[!0-9]*) return 1 ;; esac
    printf 'fail2ban_jail %s banned=%s\n' "$jail" "$banned"
  done
}

print_fail2ban() {
  if ! has fail2ban-client; then
    echo 'fail2ban unavailable'
  elif ! status=$(run fail2ban-client status 2>&1); then
    case "$status" in
      *'Failed to access socket path'*) echo 'fail2ban stopped' ;;
      *) echo 'fail2ban unavailable' ;;
    esac
  elif jails=$(jail_lines "$status"); then
    echo 'fail2ban running'
    [ -z "$jails" ] || printf '%s\n' "$jails"
  else
    echo 'fail2ban unavailable'
  fi
}

print_users() {
  awk -F: '
    FILENAME == "/etc/shadow" { hash[$1] = $2; next }
    $7 ~ /(nologin|false)$/ { next }
    { print $1, (!($1 in hash) || hash[$1] ~ /^[!*]/ ? "no" : hash[$1] == "" ? "empty" : "yes"), $6 }' /etc/shadow /etc/passwd |
    while read -r name password home; do
      keys=0
      for file in "$home/.ssh/authorized_keys" "$home/.ssh/authorized_keys2"; do
        if [ -f "$file" ]; then keys=$((keys + $(run ssh-keygen -lf "$file" | grep -c .))); fi
      done
      if [ "$password" != no ] || [ "$keys" -gt 0 ]; then
        printf 'user %s password=%s keys=%s\n' "$name" "$password" "$keys"
      fi
    done
}

print_traffic() {
  if has docker && level=$(run docker exec traffic-limit sh /etc/traffic-limit/traffic-limit.sh level); then
    printf 'traffic %s\n' "$level"
  else
    echo 'traffic unavailable'
  fi
}

print_system
print_packages
print_auto_updates
print_resources
print_docker
print_ports
print_ufw
print_docker_user ipv4 iptables
print_docker_user ipv6 ip6tables
print_ssh
print_fail2ban
print_users
print_traffic
exit 0
