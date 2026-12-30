# Games

Browser games at [games.when.party](https://games.when.party), most of which people play together, each on their own device. The [page at the root](index/AGENTS.md) lists the games, and each game lives under a [path of its own](titles/docs/hosting.md), such as `games.when.party/tictactoe/`. They include [tic-tac-toe](titles/tictactoe/AGENTS.md) for two players and [Calisthenics](titles/calisthenics/AGENTS.md), a street workout championship. [Drawing for Kids](titles/drawing/AGENTS.md) is for one device: it needs no room and works without a network.

In a game that people play together, one player's page creates a room, and the others join it with its code or an invite link. The page of the player who created the room is the [host](platform/netcode/docs/specs/2-page.md): it keeps the game's state and sends it to the other pages. The pages send game data to each other over WebRTC. The [signaling server](platform/signaling/AGENTS.md) at `signaling.when.party` helps them find each other, and when two browsers cannot connect directly, they relay through the [TURN server](platform/turn/docs/deployment.md) at `turn.when.party`, which players reach without Cloudflare or nginx.

```mermaid
flowchart LR
  host["host's page"] <-->|"WebRTC, direct or through TURN"| others["other players' pages"]
  host --> signaling["signaling server"]
  others --> signaling
```

The games that people play together use a shared [platform](platform/README.md): rooms, seats and connections come from it, and each game keeps its own rules and results. Tic-tac-toe and Calisthenics play through the platform's layers transport, rooms and netcode. A change [goes live](/.github/docs/deploys.md) when it reaches `main`, the games' [tests pass](/.github/docs/checks.md#the-checks) and their images build and start.
