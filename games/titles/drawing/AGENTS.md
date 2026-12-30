# Drawing

`drawing/` is Drawing for Kids, a [title](../AGENTS.md) with several ways to draw on a touch screen. It runs on one device, plays through no module of the platform and is one [deployment](/docs/glossary.md#deployment).

- [docs/specs/](docs/specs/): the specification. [1-page.md](docs/specs/1-page.md) holds the menu, the two languages, the voice, the fingers and the work without a network, [2-road.md](docs/specs/2-road.md) the roads with their stories and free play, [3-scribble.md](docs/specs/3-scribble.md) the scribbles that come alive and [4-paint.md](docs/specs/4-paint.md) the pictures to colour in.
- [docs/architecture.md](docs/architecture.md): what the parts of `src/` hold, what a new activity needs, how the page works without a network, and where the pictures and the font come from. Read it before changing code in `src/` or adding an activity, one way to draw.
- [docs/verification.md](docs/verification.md): the commands that test and typecheck the game, what the tests check and what to check by hand.
