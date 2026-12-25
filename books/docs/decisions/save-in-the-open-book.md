# «Сохранить» in the open book

## Context

In the [app](../site.md#the-app-on-the-home-screen), a parent saves a tale before a flight with a button, as [save-by-press.md](save-by-press.md) decides. Several books will stand side by side on the shelf.

## Options

- A button under each book on the shelf. The shelf shows what is saved. With several books side by side, it is unclear which one a button saves.
- An icon in the open book, and a tick on the cover of a saved book. It is clear which tale the icon saves, and the shelf shows what is saved. Every saved cover carries a mark over its picture.
- The icon alone. It is clear which tale it saves. The shelf does not show what is saved: before a flight, the parent opens each book to see.

## Decision

The icon alone. Against a button under each book, it can only mean the tale that is open. Against the tick, the covers stay without a mark, at the price of opening each book to see what is saved.

## Consequences

- [save-button.ts](../../src/scripts/save/save-button.ts).
- [site.md](../site.md#a-saved-tale).
