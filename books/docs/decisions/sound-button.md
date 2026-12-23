# Sound button

## Context

In the open book, «Текст» shows each sentence as the voice says it, and «Пауза» stops the voice together with the pictures and the pages. Neither turns the voice off while the tale goes on.

The pictures and the pages follow the recording: `voice.json` of a tale gives the seconds of its pages and of its spoken words, as [tales.md](../tales.md) says.

## Options

| Option                                                                     | Advantages                                                                                              | Drawbacks                                                                                                          |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| No button                                                                  | The open book keeps five buttons                                                                        | A reader who wants no voice must mute the device or the tab, and the page does not say so                          |
| A toggle «Звук» beside «Текст»                                             | One press turns the voice off and the text on. The recording plays on, so nothing else changes its pace | A sixth button. The pages turn at the pace of the recording, not of the reader                                     |
| A reading mode, in which the voice is off and each page waits for «Дальше» | The reader sets the pace                                                                                | The pictures follow the words of the recording, so a page that waits needs a pace of its own: a much larger change |

## Decision

The toggle «Звук». It gives the open book the missing way to turn the voice off, at the cost of one button, and the reading mode can still be added later.

## Consequences

- [site.md](../site.md): what «Звук» does.
- [tests.md](../tests.md#what-the-tests-protect): the risk that the reader cannot turn the voice off, and the row of 1.4.2 under [WCAG 2.2](../tests.md#wcag-22).
- [player.ts](../../src/scripts/player.ts) and [voice.ts](../../src/scripts/theatre/voice.ts).
