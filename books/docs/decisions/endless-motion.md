# Endless motion

## Context

On the shelf and on the page of a tale, some things move by themselves for as long as the page is open: the clouds drift, snow falls from the book, and on the page of a tale the sleeping mouse breathes. A press on a book makes it fly from the shelf and open into a paper theatre, an [accordion](accordion.md) or a [movie](movies.md), where the figures, the camera and the light move with the voice until the tale ends.

WCAG 2.2 success criterion 2.2.2, Pause, Stop, Hide, at level A, asks that motion which starts by itself, lasts more than 5 seconds and is shown beside other content can be paused, stopped or hidden, or ends within 5 seconds. In the open book, the button that pauses the tale stops the voice, the pictures and the clouds, so the open book meets it. A reader who asks the device for reduced motion sees no motion on the shelf, and a paper tale or an accordion then opens, turns its pages and ends at once, with its figures or drawings standing in their places, while a movie opens at once and [plays](../site.md#a-movie); that setting serves another criterion, 2.3.3, Animation from Interactions.

The main site made the same choice for its balloons, as its [endless-bob.md](/www/docs/decisions/endless-bob.md) records.

## Options

| Option                                                       | Advantages                                                                                                     | Drawbacks                                                                                                                                                                                       |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Move without end, with no control on the shelf               | The shelf is alive while the page is open. No control promises to stop a motion that the book then brings back | The shelf and the page of a tale do not meet 2.2.2 for readers who have not asked their device for reduced motion                                                                               |
| The covers also open a little by themselves, every 7 seconds | Shows, also on a phone, that a book can be opened                                                              | The jerks of the covers draw the eye from the book that the reader looks at, and a half-turned book that opens looks as if it stretched                                                         |
| A button in the header that stops the motion of the shelf    | Meets 2.2.2                                                                                                    | It stops only what moves at rest: after it, the book still flies from the shelf and the whole tale moves, so the button says more than it does. The header is out of reach while a book is open |
| A button that also takes the motion out of the book          | Meets 2.2.2, and the button does what it says                                                                  | The tale becomes still pictures with a voice. The section exists to show tales that move, and the device’s setting for reduced motion already gives this to the readers who need it             |
| Nothing moves on the shelf by itself                         | Meets 2.2.2 without a control                                                                                  | The shelf is a still picture until a pointer comes over a book, and on a phone until the press                                                                                                  |

## Decision

Move without end, with no control on the shelf, and with covers that never open by themselves, because a cover that does looks like a fault of the page sooner than like a hint. The section is a book of moving pictures: what a reader comes for moves from the press to the last page, so a control over the motion at rest changes little for a reader whom motion troubles, and a control over all motion leaves no tale. Such a reader asks the device for reduced motion, which stops the shelf and stills a paper tale and an accordion, and in the open book the pause stops everything. That outweighs meeting 2.2.2 on the shelf with a button that stops the least of the motion or with a shelf that stands still.

## Consequences

- [motion.css](../../src/styles/motion.css): what moves on the shelf by itself, and the rule that stops it for reduced motion.
- [motion.ts](../../src/scripts/motion.ts): how the scripts learn that the reader asked for reduced motion.
- [tests.md](../tests.md#wcag-22): the row of 2.2.2.
