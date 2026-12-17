# Container memory limits

## Context

The VPS has 1 vCPU, 960 MiB of memory and no swap. A container without a memory limit can take all of it, through a leak or an attack, such as the memory-exhaustion fault of `ws` 8.22.0 in the signaling server. When the VPS runs out, the kernel's OOM killer kills the process with the highest share of memory, in any container, as the kernel's [proc.rst](https://www.kernel.org/doc/html/latest/filesystems/proc.html) says. When a container reaches its limit, the kernel first takes back memory from that container, the file cache with the code of its programs included, and kills a process of that container only when that is not enough. When that process is the container's main process, the container stops and Docker starts it again, as `restart: unless-stopped` says. Without `memswap_limit`, Docker lets a container use as much swap again as its limit once the VPS has swap.

The load that the limits must carry:

- An interesting post of the blog read by 10,000 people in an hour. Each page view sends its HTML, 40.8 KB on a post of 2026-12-03, to the VPS, because Cloudflare does not cache HTML. Cloudflare caches the post's styles, pictures and audio and asks the VPS for each once from each of its data centers; 36 of them served `when.party` in the 24 hours before 2026-12-03. So the VPS gets 10,000 / 3,600 ≈ 2.8 requests a second, about 3 of them in progress at once, as each takes up to 1.2 seconds (`originResponseDurationMsP95` of Cloudflare's analytics API). Cloudflare keeps its connections to the VPS open and uses them again ([HTTP/2 to origin](https://developers.cloudflare.com/speed/optimization/protocol/http2-to-origin/)), so the proxy holds tens of connections, not one for each request.
- Bots at 10 requests a second from one address, which the proxy allows each address (`limit_req` in [default.conf](/infra/nginx/conf.d/default.conf)). It leaves room for people behind one address and for the checks of the live site after a deploy.
- The games at the most their configuration allows: 10 rooms of 12 players, 120 players (`12-1` and `12-2` of rooms' [12-server-answers.md](/games/platform/rooms/docs/specs/12-server-answers.md)), and 125 TURN allocations ([deployment.md](/games/platform/turn/docs/deployment.md#constraints)).

## Options

- No limits, the previous state. One container can take the memory of all the others.
- The memory left on the VPS split among the containers. Each limit then depends on what else runs on the VPS, not on what the container serves.
- Limits from the memory that each container holds under the load above, measured. A leak stops soon after the container leaves that use. A load above it can restart the container, and with the proxy every site goes down for that moment.

## Decision

Limits from the measured memory under the load above, rounded up to a multiple of 8 MiB, with `memswap_limit` equal to `mem_limit`. The containers ran on Docker on a Mac, each on one CPU, as on the VPS, with the configs of production. A limit counts the code of the programs in the file cache, which `docker stats` leaves out, so each limit was checked by a run at it: under the load, the kernel took no memory back from the container and killed nothing in it. The Dockerfiles of the seven static nginx containers set `worker_processes 1`, so that they start one worker on any host, as on the VPS: on a CI runner with 4 CPUs, 4 workers left no room in 8 MiB for the health check, which the kernel killed.

| Container                                                                                 | Run at the limit                                                                                                                                                     | Limit, MiB |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `nginx`, the proxy                                                                        | 1,000 open TLS connections and 18 requests in progress, more than the load above needs; nothing taken back                                                           | 48         |
| `signaling`                                                                               | 20 WebSockets: nothing taken back at 64, while 56 was not enough; 100 more players add 100 × 26 KiB ≈ 2.6 MiB                                                        | 72         |
| `traefik-tempsites`                                                                       | 18 requests in progress from the proxy and its open connections; at 64 taken back 15 times in the first of two runs and never in the second, while 56 was not enough | 64         |
| `turn`                                                                                    | 15 allocations: nothing taken back; 128 allocations without a limit held 9.2 MiB                                                                                     | 32         |
| `turn-traffic-limit`                                                                      | no connections; nothing taken back                                                                                                                                   | 8          |
| `www`, `blog`, `nii-au`, `index`, `games-tictactoe`, `games-calisthenics`, `dtm-cleaning` | the proxy's requests, which it takes from them at once, and 18 requests a second to `nii-au`; nothing taken back                                                     | 8          |

The buffers that `7-4` and `7-5` of [7-server.md](/games/platform/transport/docs/specs/7-server.md) allow each signaling connection, up to 64 + 256 KiB, fill only when a page stops reading or many large messages wait at once. The load above leaves them out, so a page that fills them on many connections meets the limit, as an attack should.

## Consequences

- Every compose file sets `mem_limit` and `memswap_limit` on each service, and [check-memory-limits.sh](/.github/scripts/check-memory-limits.sh) checks it, as [checks.md](/.github/docs/checks.md#the-checks) says.
- The compose file of a temporary site sets the limit, as [sites.md](/temp-sites/docs/sites.md#composeyml) says, and [site.md](/blog/docs/site.md) lists it among the limits that the blog's container runs with.
