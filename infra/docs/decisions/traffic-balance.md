# Balance of traffic

## Context

The VPS must never send more than its plan at BinaryLane includes, 1,000 GB of outgoing traffic a month: BinaryLane charges for each GB above it, never slows the server down and offers no cap, as [turn-traffic-limit.md](/games/platform/docs/decisions/turn-traffic-limit.md#context) says with its sources. The port of the VPS carries 1 Gbit/s ([port speed](https://support.binarylane.com.au/support/solutions/articles/11000138619)), so 1,000 GB can leave in 2.4 hours.

- Visitors take little. The sites took about 0.48 GB from the VPS in the 30 days before 2026-12-26, by Cloudflare's analytics of both zones, and [Cloudflare keeps the large files of the books](/books/docs/decisions/voice-storage.md).
- Someone who wants to can take much. Cloudflare passes a request on to the VPS when its address has a query that Cloudflare has not seen, and the [check after a deploy of the games](/docs/decisions/deploy-checks.md) relies on that; the 1 MB model of an athlete in `games/` it does not keep at all. At the 10 requests a second of `2-4` of [2-headers.md](../specs/2-headers.md), one address takes the 1,000 GB in about 30 hours.
- Everything that the VPS sends counts: the sites, TURN within its own limit, answers to ping, SSH and downloads of packages.
- BinaryLane's alerts by mail compare an average once in 4 hours ([usage alerts](https://support.binarylane.com.au/support/solutions/articles/11000128300)). Its API tokens have no narrower rights ([API tokens](https://support.binarylane.com.au/support/solutions/articles/11000137421)), so a token that reads the traffic can also delete the server. The day on which its month starts is only in its panel, which a person reads.
- The repository changes the VPS through `docker`, `docker compose` and `crontab`, as a user that is not root ([github-setup.md](/.github/docs/github-setup.md#secrets)). The rules of the kernel need root: a container with `NET_ADMIN` has it for them, and so has a service that a person with root sets up once on each VPS, such as the timer of the [firewall](../firewall.md).
- `docker compose -f infra/docker-compose.yml config --images` must print one image: five scripts take the image of the proxy from it.

## Options

- Alerts of BinaryLane alone. Nothing to build. They stop nothing, and the whole plan can leave between two of them.
- A script that reads BinaryLane's own count and stops the sites. It uses the number that the bill uses. It needs a token that can delete the server to lie on that server, and it learns of the traffic late.
- A token bucket in the kernel for everything that the containers send, as for TURN. It keeps no value that can be lost, and the sites slow down and never stop. The kernel holds a burst of less than 4 GiB and cuts a larger one without an error, so after 4 GiB, minutes of such a download, all sites together share less than 400 KB a second.
- A limit for each day alone, 32 GB, so 992 GB in 31 days. The simplest rule. A day with a spike of visitors stops the sites at 32 GB, also when the days before it used almost nothing.
- A count for a calendar month. The full plan is there at its start. A count that starts on another day than BinaryLane's month lets up to two limits into one month of BinaryLane. One download can use it up in the first days, and the sites then stay stopped until the month ends.
- A balance that grows every day and falls by what the interface has sent, kept by a container that gives the kernel the bytes that are left. It holds in any 31 days, so the day on which the month starts does not matter. One such download runs about 10 hours before the sites stop. It keeps a value on the VPS that can be lost, the sites then stop for every visitor, and Docker starts the container some seconds after the network.
- The same rules set by a service of the system that starts before the network. No seconds without a limit after a start. A person with root sets it up on each VPS, and a VPS on which nobody did has no limit.

## Decision

The balance in a container, in GB of 1,073,741,824 bytes: at most 360 GB, 20 GB more each day, so at most 980 GB in any 31 days. Against the token bucket, the sites work at full speed for hours of such a download and not for minutes. It comes with the deploy, without a step by hand, and what the sites send in the seconds after a start is counted afterwards.

- The 20 GB a day are the limit, and the 360 GB are a buffer, because spikes of traffic are expected now and then. After a spike has used the buffer up, the limit of 20 GB a day stays, so the sites come back without waiting for the end of a month. A larger buffer would take a longer spike and leave less for each day after it, because the two share the 980 GB.
- The surcharge of 5 % and 20 bytes for each packet covers what BinaryLane might count and the interface does not, down to the shortest Ethernet frame of 64 bytes.
- The sites stop at 10 GB and not at 0, because TURN and the programs of the VPS go on, and their bursts need what is left.
- Each count leaves the kernel at most 10 GB, so a container that dies stops the sites after 10 GB and not after 350 GB. The 10 GB last visitors for months.
- The balance is counted once a minute. The kernel stops the sites between two counts, so the promise does not need a quick count. A slower one than 86 seconds would hold back sites at the 1 Gbit/s of the port, which send the 10 GB in that time.
- [Health](../vps-report.md#traffic-check) warns by a red run. The VPS judges its balance itself and hands out only `ok` or `low`. It is low below 180 GB, half of the capacity: visitors never bring it there, and the download above takes about 5 hours more to stop the sites, so Health looks every 3 hours. GitHub starts scheduled runs late, by 7 to 17 hours in December 2026, so the warning can come after the sites have stopped; the plan holds without it.
- A lost value starts at 30 GB, the most with which 31 days in which it is lost once stay within 1,000 GB.
- Ping and the other programs of the VPS have separate limits, so that a flood of pings does not cut off SSH. A flood of connections to the port of SSH from forged addresses can cut it off until the flood ends.
- The container has a folder, image and Compose file of its own, so the proxy's Compose file keeps its one image.

## Consequences

- [7-traffic.md](../specs/7-traffic.md), [traffic.md](../traffic.md), [traffic-limit.sh](../../traffic/traffic-limit.sh), [traffic-limit.conf](../../traffic/traffic-limit.conf) and [compose.yml](../../traffic/compose.yml).
- [health.yml](/.github/workflows/health.yml), [vps-report.sh](../../scripts/vps-report.sh) and [check-vps-report.sh](../../scripts/check-vps-report.sh), which warn.
- [infra.yml](/.github/workflows/infra.yml), which deploys the container, and [ci.yml](/.github/workflows/ci.yml), which runs the tests of `infra/` when the limit of TURN changes.
