# Firewall of the VPS

Two parts guard the VPS. On every VPS that the deploy of `infra/` reaches, they keep these properties:

- ufw is active. It drops incoming connections by default, lets outgoing ones out, and lets in only `22/tcp` for SSH, `3478` over TCP and UDP for TURN, and `49152:49407/udp`, the relay ports of TURN that [deployment.md](/games/platform/turn/docs/deployment.md#constraints) names. It does not open 80 and 443: Docker publishes them past ufw, and the rules of `6-1` of [6-firewall.md](specs/6-firewall.md) guard them.
- The systemd timer `whenparty-cloudflare-firewall.timer` runs `scripts/cloudflare-firewall.sh` as root one minute after boot and every 5 minutes after that. So the rules of `6-1` come back within 5 minutes after a reboot or a restart of Docker, and they follow the list of Cloudflare's ranges that [cloudflare-ip-list.md](cloudflare-ip-list.md) refreshes each hour.

The deploy owns the script, so whoever can change it runs code as root through the timer. That is the deploy user, who is root through the group `docker` already.

The goals `cloudflare`, `ufw` and `open-ports` of the [weekly check](vps-report.md#weekly-check) check these properties.
