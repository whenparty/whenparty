# Phrases by module

## Context

The words of the buttons and hints that a site has in more than one language are phrases in files, one file for each language, as [phrases.md](/books/docs/decisions/phrases.md#decision) decides for [`books/`](/books/AGENTS.md). A script that shows a phrase carries the whole file.

Each game in [`games/titles/`](/games/titles/AGENTS.md) is a [subproject](/docs/glossary.md#subproject) with its own [deployment](/docs/glossary.md#deployment). Drawing for Kids is in English and Russian, and the other two in English only. Most of the words of a game are its own, such as “Let in” in one and “Shorts” in another. About 30 phrases about the room and the connection, such as “Copy invite link”, stand in the code of both tictactoe and calisthenics.

`books/` has no subproject and no [module](/docs/glossary.md#module). The shelf, the open book and the page of a tale share buttons, such as “Shelf”. The text of a tale stays in the language of the tale, in the folder of the tale.

## Options

- One pair of files for the repository. Each phrase is written once. Every site carries the words of all the others, and a change of a word in one game changes the scripts of all.
- One pair for each top-level [project](/docs/glossary.md#project). A phrase that two games share is written once. Each game carries the words of the others, and people who work on different games edit the same files.
- One pair for each page. A page carries only its own words. A phrase of several pages, such as “Shelf”, is written several times, and one copy can change without the others.
- One pair for each subproject or module that has words of its own. The words lie beside the code that shows them, and change and go with it. A phrase that two games share is written in each, as it is in their code now, and one copy can change without the other.

## Decision

One pair for each subproject or module that has words of its own, and one at the top of a project for the words of the rest of it. A game that is translated gets a pair in its folder: its words change and go with it, at the price of the shared phrases standing in each game. `books/` has one pair, at its top, because it has no subproject or module: what lies in a folder of `src/scripts/`, such as the saving of a tale, shows its words on the same pages.

## Consequences

- [ru.json](/books/src/translations/ru.json) and [en.json](/books/src/translations/en.json) of `books/`, and [site.md](/books/docs/site.md#phrases).
- The [translations](/games/titles/drawing/src/translations/) of Drawing for Kids, and its [architecture.md](/games/titles/drawing/docs/architecture.md).
- [check-english.sh](/.github/scripts/check-english.sh), which lets Russian stand in `translations/ru.json` of any folder.
