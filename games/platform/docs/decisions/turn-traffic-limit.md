# Limit on TURN traffic

## Context

The VPS's plan at BinaryLane includes 1,000 GB of outgoing traffic a month, in GB of 1,073,741,824 bytes. BinaryLane counts only outgoing traffic, charges $0.01 for each GB above the plan, never slows the server down and offers no cap ([data in both directions](https://support.binarylane.com.au/support/solutions/articles/11000037696-is-network-data-in-both-directions-counted-), [excess data](https://support.binarylane.com.au/support/solutions/articles/11000130052-can-i-pay-for-additional-network-transfer-data-), [throttling](https://support.binarylane.com.au/support/solutions/articles/11000060080-is-network-speed-throttled-if-my-server-exceeds-its-quota-)). Its pages say neither on which day its month starts nor whether it counts the bytes of IP packets or of Ethernet frames, which carry 18 bytes more for each packet.

Anyone can get TURN credentials and relay through coturn within its quotas ([turn-credentials-limit.md](turn-credentials-limit.md)). In a flood test in Docker on 2026-12-02, 160 allocations with the quotas of [turnserver.conf](../../turn/turnserver.conf) got 6.2 MB a second out of coturn: coturn applies the limit of each allocation to each direction on its own and lets about a quarter more through. A month of that is about 15,600 GB. coturn has no limit on the bytes of a day or a month.

A match of tic-tac-toe in which both players relay through coturn made it send about 13 KB for connecting, five moves and leaving, and then 328 bytes in 2.9 packets a second while the players stayed in the room.

coturn runs in the network of the VPS ([deployment.md](../../turn/docs/deployment.md#constraints)), so the kernel of the VPS sees every packet that it sends. The deploys reach the VPS only through `docker` and `docker compose` ([github-setup.md](/.github/docs/github-setup.md#secrets)).

## Options

- Token buckets in the kernel of the VPS, in nftables, on the bytes and the packets that coturn sends from its ports, set by a container of the turn deployment that has `NET_ADMIN`. In any window of T seconds they let through at most their bursts plus their rates times T, whatever coturn counts and whatever a client does, and the limit on packets bounds the 18 bytes that each frame adds. Players get the full speed of coturn until a burst is spent, and after it everyone shares the rates, an attacker included. The deployment gets an image of its own and a container with `NET_ADMIN`, and each start of the VPS starts with full bursts and with the seconds before Docker starts the container.
- The same buckets set up by hand on the VPS as a service of the system. They hold from the start of the VPS, without a container. The repository can neither deploy nor test the rules that run, which drift from its copy, and a change needs root on the VPS.
- Lower `max-bps` and `bps-capacity` of coturn. A change of two numbers. The bound rests on how coturn counts, which lets more through than it is set to, and fits the plan only at about 2 KB a second for each of about 37 allocations, which delays a large snapshot by seconds. The replies to STUN requests stay outside it.
- A limit for a month: coturn's traffic is dropped for the rest of the month once a count reaches its limit. Players get the full speed of coturn until then. An attacker spends the limit in less than a day, and players who need TURN then cannot connect until the next month. The count must start at the start of BinaryLane's month, which its pages do not give, and survive a restart of the VPS; a count that starts on another day lets up to two limits into one month of BinaryLane.
- No TURN. No traffic, and players behind a strict NAT cannot connect.

## Decision

Token buckets in a container of the turn deployment: 170,000 bytes a second with a burst of 1 GB, and 500 packets a second with a burst of 800,000 packets, enough for the burst of bytes in full packets. In any 31 days, in Ethernet frames, they let through at most (170,000 + 18 × 500) × 2,678,400 bytes plus the bursts, about 448 GB, and each start of the VPS adds at most 1.2 GB: the bursts again and the seconds before the container sets the rules. With 20 starts that is about 472 GB, under the 500 GB that leave the other 500 GB of the plan to the sites. It is the only option whose bound follows from its own numbers, whatever coturn counts and whatever a client does. It keeps the full speed of coturn on a normal day: the rates carry about 175 rooms of tic-tac-toe in which both players relay at once, around the clock. The repository builds, tests and deploys its image like the other images of `games/`, which rules set by hand cannot have.

## Consequences

- [deployment.md](../../turn/docs/deployment.md#constraints), [verification.md](../../turn/docs/verification.md), [Dockerfile](../../turn/Dockerfile), [traffic-limit.sh](../../turn/traffic-limit.sh), [traffic-limit.conf](../../turn/traffic-limit.conf) and [compose.yml](../../turn/compose.yml) of the turn deployment.
