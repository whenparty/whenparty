# Firewall of the containers

- `6-1` `scripts/cloudflare-firewall.sh [<ranges>]` sets the chain `DOCKER-USER` of iptables, and of ip6tables when ip6tables has that chain, to these rules, in this order, where `<interface>` is the interface of the default route:
  1. a connection that is established, or related to one, and comes in through `<interface>` goes on;
  2. a new connection that comes in through `<interface>` from a range of Cloudflare to the TCP port 80 or 443 goes on, with one rule for each range;
  3. every other new connection that comes in through `<interface>` is dropped;
  4. every other packet goes on.

  The ranges of Cloudflare are the addresses of the `set_real_ip_from` lines in the file `<ranges>`, `/opt/services/whenparty/infra/nginx/conf.d/cloudflare_real_ip.conf` by default: those of IPv4 for iptables and those of IPv6 for ip6tables.

- `6-2` When a chain already holds the rules of `6-1`, the script leaves it as it is.
- `6-3` When `<ranges>` is missing or holds no range of a family, the script leaves the chain of that family as it is, sets the other family's chain as `6-1` says, and exits with 1.
