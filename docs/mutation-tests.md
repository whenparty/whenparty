# Mutation tests

`pnpm mutate <folder of a package>` from the root of the repository runs Stryker Mutator on that package, such as `pnpm mutate games/titles/tictactoe`. It makes small faults in the code of `src/`, apart from the tests, one at a time, runs the package's tests in Node against each fault and reports each fault that no test caught. Arguments after the folder go to `stryker run`, such as `--mutate src/page.ts:40-80` for some lines of one file.

- [stryker.config.json](/stryker.config.json) holds the settings for every package. A package has something to run only when it has tests in Node; browser tests do not run. They look for code and tests in TypeScript or `.mjs` in `src/`, so neither they nor the weekly run cover `blog/`, whose [tests.md](/blog/docs/tests.md) says how to run them there.
- The TAP runner runs each test file with Node and reads its TAP output, so each fault runs only the test files that reach its code.
- `tsconfigFile` names a file that no package has, so that Stryker does not rewrite a `tsconfig.json`: it reads one with the JavaScript API of TypeScript, which TypeScript 7 of `games/` does not have.
- On a pull request, CI runs them on the lines of code of `games/` that the pull request adds or changes, apart from new files in new folders, as [checks.md](/.github/docs/checks.md#the-checks) says. [mutate-changed.sh](/.github/scripts/mutate-changed.sh) passes those lines to `--mutate`.
- Once a week, the [`mutation-weekly` skill](/.claude/skills/mutation-weekly/SKILL.md) runs them on what changed since its last run and resolves the faults that no test caught.
- The run keeps its results in `stryker-report/stryker-incremental.json` and reuses those of the faults whose code and tests have not changed since, so a second run on the same lines takes seconds instead of minutes. It does not see a change of another file that the tests read, such as a [state table](/docs/conventions/tests.md#what-the-code-keeps-between-events); `--force` runs every fault again. CI keeps that file between the runs of one pull request until a push changes such a file.
- The time goes to starting Node with the test files that reach each fault, about a second for a fault in a page of a title whose tests run on jsdom.
- The report is `stryker-report/mutation.html` in the package's folder. Git ignores it, the file of results and the sandbox `.stryker-tmp/`.
