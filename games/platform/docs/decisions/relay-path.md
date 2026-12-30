# Path through a relay candidate that has not arrived

## Context

The transport tells the module whether the path of a peer connection is direct or through the TURN server (`4-6` of [4-delivery.md](../../transport/docs/specs/4-delivery.md)). A side reads this from its browser, which gives each candidate of the chosen pair a type. When only the other side's candidate is a relay candidate, a side can connect through it before it arrives through the transport server. Its browser then knows the address only from the packets that came from it: Chromium gives the candidate the type `prflx`, hides its address and, once the candidate arrives, gives it a new ID and the type `relay`.

Candidates other than relay candidates wait up to 250 ms for a batch. In the browser tests, pages connect through coturn soon after its allocation: in 80 runs in Chromium, relay candidates that waited for a batch too arrived 1 to 5 ms before the channel opened, and in 80 others, those sent at once 64 to 150 ms before it. In CI, on 2026-12-26, a side without TURN servers was told that its path was direct, and the browser test of `8-5` of [8-turn.md](../../transport/docs/specs/8-turn.md) failed.

The rooms module passes the path on (`1-10` of [1-room.md](../../rooms/docs/specs/1-room.md)), and the netcode passes it to no game.

## Options

- Send every candidate in a batch, and state that the path can be direct at first. No code changes. A side can read the path before the relay candidate arrives, by the milliseconds above, and then tells the wrong one until a later reading.
- Send a relay candidate at once, with the candidates that wait. The candidate then usually arrives before the channel opens. It costs at most 8 more messages for each side of an attempt, within the limit of `7-3` of [7-server.md](../../transport/docs/specs/7-server.md). When the transport server is slower than the opening of the channel, the side still tells direct first.
- Each side tells the other on the channel that its own candidate is a relay candidate. The path is right from the start. It needs a new message of the transport, and a side would have to wait for its browser's reading before it says that it is ready, for a value that no game shows.
- Count `prflx` as through the TURN server. It needs no message, and a relayed path is right from the start. But a direct path through some NATs also has a `prflx` candidate, so it would be told as through the TURN server.
- Compare the address of the candidate with that of the TURN server. It would tell a relayed `prflx` candidate from that of a NAT. But Chromium hides the address of a `prflx` candidate.
- Open only when the other side's candidate has arrived. The path is right from the start without a new message. But a direct connection through a `prflx` candidate whose own candidate never arrives would wait for a time limit.

## Decision

Send a relay candidate at once, and count the path as direct until the other side's candidate arrives. It costs a few messages, and a path that is still wrong is corrected once the candidate arrives, as `4-6` says; without its arrival it stays direct. Telling the other side on the channel is worth its message and its wait only when a game shows the path or acts on it.

## Consequences

- The transport specification: `4-6` of [4-delivery.md](../../transport/docs/specs/4-delivery.md).
- [peer.ts](../../transport/src/peer.ts), which sends the candidates and reads the path, and the test of the sending in [peer.test.ts](../../transport/src/tests/peer.test.ts).
- [browser-page-late-relay.browser.test.ts](../../transport/src/tests/browser-page-late-relay.browser.test.ts), which holds a relay candidate back.
