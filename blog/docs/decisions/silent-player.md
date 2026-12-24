# The player without a network

## Context

The audio of a post is not stored on the device, as [offline-texts.md](offline-texts.md) decides, so without a network the player cannot play it. Safari then says "Error" in the player. A browser tells a page whether the device is connected, not whether the internet answers: on the Wi-Fi of a plane without internet, it says that there is a network.

## Options

- Leave the player as it is. No code. The reader does not learn why the audio fails.
- Remove the player when the browser says that there is no network. Nothing invites a press that fails. The sign is wrong on a network without internet, so the player would stay there and fail without a word.
- Say under the player that the audio needs an internet connection, once it has not loaded after a press. It is right for every cause, and a screen reader can say it. The reader learns it only after a press.

## Decision

The line after a press. It relies on what happened to the audio and not on a sign that can be wrong.

## Consequences

- [page.js](../../src/page.js), [post.njk](../../src/_includes/post.njk) and [offline.md](../offline.md).
