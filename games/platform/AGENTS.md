# Platform

`platform/` is the [subproject](/docs/glossary.md#subproject) of `games/` that the games for several devices play through. Three of its [modules](/docs/glossary.md#module) form layers, each relying only on the layer below: transport connects pages, rooms gathers them into rooms, and netcode runs a game in a room. The platform's servers run in two [deployments](/docs/glossary.md#deployment), signaling and turn, which are not modules of their own; `turn/` belongs to transport.

- [transport/AGENTS.md](transport/AGENTS.md): the transport module, which also spans `turn/`.
- [rooms/AGENTS.md](rooms/AGENTS.md): the rooms module, on transport.
- [netcode/AGENTS.md](netcode/AGENTS.md): the netcode module, on rooms, which [tictactoe](../titles/tictactoe/AGENTS.md) and [calisthenics](../titles/calisthenics/AGENTS.md) play through.
- [signaling/AGENTS.md](signaling/AGENTS.md): the deployment at `signaling.when.party`, which runs the transport server, with the rooms server in it.
- [turn/AGENTS.md](turn/AGENTS.md): the deployment of coturn at `turn.when.party`, part of the transport module.
- [docs/decisions/layers.md](docs/decisions/layers.md): why the platform is these three modules and why its servers run in deployments that are not modules of their own. Read it before moving code or rules between the modules.
- [docs/decisions/relay-path.md](docs/decisions/relay-path.md): why a page sends a relay candidate at once, and why a side counts a path as direct until the other side's relay candidate arrives.
- [docs/decisions/room-storage.md](docs/decisions/room-storage.md): why rooms live only in the memory of the rooms server.
- [docs/decisions/turn-credentials-limit.md](docs/decisions/turn-credentials-limit.md): why the platform gives TURN credentials without a limit.
- [docs/decisions/turn-traffic-limit.md](docs/decisions/turn-traffic-limit.md): why a limit in the kernel of the VPS bounds the traffic that coturn sends.
- [docs/decisions/websocket-library.md](docs/decisions/websocket-library.md): why the signaling deployment, not the transport package, depends on `ws` and completes the upgrades that the transport server accepts.
- [hosting.md](../titles/docs/hosting.md): the storage keys of the platform and of the titles, which share one origin. Read it before the platform stores anything in the browser.

The transport, rooms and netcode modules need a [specification](/docs/conventions/specs.md). The platform itself and the code in `signaling/` need none.
