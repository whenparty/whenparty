#!/bin/sh
set -eu

repo=$1
allowed_users=$2
cloudflare_ranges=$3

expected=$(find "$repo" \( -name node_modules -o -name .git -o -name .claude \) -prune -o \
  \( -name compose.yml -o -name docker-compose.yml \) -type f -exec awk '$1 == "container_name:" { print $2 }' {} + |
  tr -d "\"'" | sort -u | tr '\n' ' ')

awk -v expected="$expected" -v allowed="$allowed_users" '
  function value(name,   i) {
    for (i = 2; i <= NF; i++) if (index($i, name "=") == 1) return substr($i, length(name) + 2)
    return ""
  }
  function bytes(size,   number, unit) {
    number = size
    sub(/[A-Za-z]+$/, "", number)
    unit = substr(size, length(number) + 1)
    if (number !~ /^[0-9]+(\.[0-9]+)?$/) return -1
    if (unit == "B") return number + 0
    if (unit == "kB" || unit == "KB") return number * 1000
    if (unit == "MB") return number * 1000000
    if (unit == "GB") return number * 1000000000
    if (unit == "TB") return number * 1000000000000
    return -1
  }
  function covers(ports, port,   list, count, i, range) {
    if (ports == "") return 1
    count = split(ports, list, ",")
    for (i = 1; i <= count; i++) {
      if (split(list[i], range, ":") == 2) { if (port >= range[1] + 0 && port <= range[2] + 0) return 1 }
      else if (list[i] + 0 == port) return 1
    }
    return 0
  }
  function docker_rule(family,   i, negate, source, ports, states, target, drops) {
    seen[family] = 1
    if ($3 == "none") { empty[family] = 1; return }
    if ($3 == "unavailable") { broken[family] = 1; return }
    negate = 0; source = ""; ports = ""; states = ""; target = ""
    for (i = 3; i <= NF; i++) {
      if ($i == "!") { negate = 1; continue }
      if ($i == "-s") { if (!negate) source = $(i + 1); i++ }
      else if ($i == "--dport" || $i == "--dports") { ports = $(i + 1); i++ }
      else if ($i == "--ctstate" || $i == "--state") { states = $(i + 1); i++ }
      else if ($i == "-j" || $i == "-g") { target = $(i + 1); i++ }
      negate = 0
    }
    if ((target == "DROP" || target == "REJECT") && source == "") {
      if (covers(ports, 80)) dropped80[family] = 1
      if (covers(ports, 443)) dropped443[family] = 1
      return
    }
    if (target != "RETURN" && target != "ACCEPT") return
    if (!((covers(ports, 80) && !dropped80[family]) || (covers(ports, 443) && !dropped443[family]))) return
    if (states ~ /^(ESTABLISHED|RELATED)(,(ESTABLISHED|RELATED))*$/) return
    if (!(source in cloudflare)) open_to_all[family] = 1
  }
  function cloudflare_only(family) {
    if (!seen[family] || broken[family]) return 0
    if (empty[family]) return family == "ipv6"
    return dropped80[family] && dropped443[family] && !open_to_all[family]
  }
  BEGIN {
    count = split(expected, names, " ")
    for (i = 1; i <= count; i++) ours[names[i]] = 1
    count = split(allowed, names, " ")
    for (i = 1; i <= count; i++) permitted[names[i]] = 1
    split("22 80 443 3478", names, " ")
    for (i in names) open_port[names[i]] = 1
    ok["logs"] = ok["restarts"] = ok["only-ours"] = ok["open-ports"] = ok["users"] = 1
  }
  FILENAME == ARGV[1] { if (NF) cloudflare[$1] = 1; next }
  $1 == "packages" { ok["security-updates"] = value("security") == "0"; age = value("lists_age_days"); ok["package-lists"] = age ~ /^[0-9]+$/ && age + 0 <= 2 }
  $1 == "auto_updates" {
    ok["auto-updates"] = value("unattended_upgrades") == "installed" && value("enable") != "0" &&
      value("update_package_lists") !~ /^(0|unset)$/ && value("unattended_upgrade") !~ /^(0|unset)$/ &&
      value("update_timer") == "enabled" && value("upgrade_timer") == "enabled"
  }
  $1 == "reboot_required" { ok["no-reboot"] = $2 == "no" }
  $1 == "memory" { total = value("total_mb") + 0; ok["memory"] = total > 0 && value("available_mb") * 5 >= total }
  $1 == "load" { ok["load"] = $4 ~ /^[0-9.]+$/ && $4 + 0 <= value("cpus") + 0 }
  $1 == "disk" { ok["disk"] = value("available_mb") + 0 >= 3072 }
  $1 == "docker_disk" && $2 == "unavailable" { docker_broken = 1 }
  $1 == "docker_disk" && $2 == "images" { size = bytes(value("reclaimable")); ok["old-images"] = size >= 0 && size <= 2000000000 }
  $1 == "container" {
    if (value("restarts") != "0") ok["restarts"] = 0
    if (!($2 in ours)) ok["only-ours"] = 0
    if (value("state") == "running" && value("health") ~ /^(healthy|none)$/) healthy[$2] = 1
  }
  $1 == "container_log" { size = value("bytes"); if (size != "none" && !(size ~ /^[0-9]+$/ && size + 0 <= 104857600)) ok["logs"] = 0 }
  $1 == "port" {
    if ($2 == "unavailable") { ports_broken = 1; next }
    address = $3; port = address; sub(/:[^:]*$/, "", address); sub(/^.*:/, "", port)
    if (address ~ /^(127\.|\[::1\]|localhost)/) next
    if (!(port in open_port) && !(port + 0 >= 49152 && port + 0 <= 49407)) ports[port] = 1
  }
  $1 == "ufw" { ufw = $2 }
  $1 == "ufw_default" { incoming = value("incoming") }
  $1 == "docker_user" { docker_rule($2) }
  $1 == "ssh" {
    if ($2 == "unavailable") { ssh_broken = 1; next }
    if ($2 == "port") open_port[$3] = 1
    else ssh[$2] = $3
  }
  $1 == "fail2ban" { fail2ban = $2 }
  $1 == "fail2ban_jail" && $2 == "sshd" { sshd_jail = 1 }
  $1 == "traffic" { ok["traffic"] = $2 == "ok" }
  $1 == "user" { if (!($2 in permitted) || value("password") != "no") ok["users"] = 0 }
  END {
    for (port in ports) if (!(port in open_port)) ok["open-ports"] = 0
    if (ports_broken) ok["open-ports"] = 0
    if (docker_broken) ok["logs"] = ok["old-images"] = ok["restarts"] = ok["only-ours"] = 0
    ok["services"] = !docker_broken
    count = split(expected, names, " ")
    for (i = 1; i <= count; i++) if (!(names[i] in healthy)) ok["services"] = 0
    ok["cloudflare"] = cloudflare_only("ipv4") && cloudflare_only("ipv6")
    ok["ufw"] = ufw == "active" && incoming == "deny"
    ok["ssh"] = !ssh_broken && ssh["permitrootlogin"] ~ /^(no|prohibit-password|without-password)$/ && ssh["passwordauthentication"] == "no" &&
      ssh["kbdinteractiveauthentication"] == "no"
    ok["fail2ban"] = fail2ban == "running" && sshd_jail
    count = split("security-updates package-lists auto-updates no-reboot memory load disk logs old-images services restarts only-ours open-ports cloudflare ufw users ssh fail2ban traffic", goals, " ")
    for (i = 1; i <= count; i++) {
      print (ok[goals[i]] ? "ok" : "failed"), goals[i]
      if (!ok[goals[i]]) failed = 1
    }
    exit failed
  }' "$cloudflare_ranges" -
