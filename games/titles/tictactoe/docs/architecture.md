# Architecture

[src/tictactoe.ts](../src/tictactoe.ts) holds the game's rules, [src/page.ts](../src/page.ts) its page, [src/status.ts](../src/status.ts) the texts of its status, [src/focus.ts](../src/focus.ts) where the keyboard focus moves when the page changes, and [src/document.ts](../src/document.ts) binds the page to the document of a window and to a netcode. [src/main.ts](../src/main.ts) runs `bindDocument` with the browser's window and the platform's netcode.
