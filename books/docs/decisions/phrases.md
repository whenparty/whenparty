# Phrases of the interface

## Context

The buttons and hints of the shelf and the books stand in the templates, which Eleventy turns into pages, and in the scripts, which run in the browser. Each has its words in Russian and in English, in one place for the whole project, as [phrases-by-module.md](/docs/decisions/phrases-by-module.md#decision) decides. Five of them hold a value, such as the number of a page. Russian changes a word with the number before it and has three forms where English has two: one after 1, one after 2 and one after 5. No phrase has such a word now.

## Options

- A function in TypeScript for each phrase and language. The compiler checks each key and each value in the scripts, and the forms of a word are plain code. The words lie in code, so a change of the words is a change of a script.
- JSON files, one for each language, and a function of our own that puts the values in. The words are data. The compiler checks the keys in the scripts, and a test compares the files with each other and with the code. The first phrase whose word changes with a number holds its forms in the same files, under the names that the `Intl.PluralRules` of the browser gives them, such as `one` and `few`, and the function needs a few lines more to pick one.
- The same JSON files with a library, such as [i18next](https://www.i18next.com/translation-function/plurals). It picks the form of a word, through the same `Intl.PluralRules`, and has much else, such as loading a language later. It goes into every script that shows a phrase and into the build, and has to be kept up to date.
- `Intl.MessageFormat` of the browser, which would read phrases in a format of Unicode without a library. It is a [proposal at stage 1](https://github.com/tc39/proposal-intl-messageformat), and no browser has it.

## Decision

JSON files and a function of our own. Against TypeScript, whoever corrects the words opens a file with nothing but words, at the price of a test in place of the compiler for the values. Against a library, all that the phrases need today is a few lines of code. The files keep their keys when a library or `Intl.MessageFormat` takes the place of the function.

## Consequences

- [phrase.ts](../../src/translations/phrase.ts), [ru.json](../../src/translations/ru.json) and [en.json](../../src/translations/en.json).
- [phrase.test.ts](../../src/tests/phrase.test.ts).
- [site.md](../site.md#phrases).
