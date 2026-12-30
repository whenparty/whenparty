# Checking that pull requests are in English

## Context

The repository is in English, its commit messages and pull requests included, apart from the texts that a site shows in another language. Agents write the commit messages and pull requests. Of the first 154 pull requests, 14 had Cyrillic letters, 8 of them in commit messages, mostly in names of buttons and tales and in quotes of the user. A squashed commit on `main` carries the commit messages of its pull request. The `format` check looks for the same characters in the files of the repository. A pull request merges only when the `result` check of `ci.yml` passes, on the pull request and again in the merge queue, as [main-branch-protection.md](/docs/decisions/main-branch-protection.md#decision) decides. Agents pass most commit messages to git in a file, not in the command.

## Options

This decision has four parts.

What makes the check in CI:

- A step of our own that reads the title, the description and the commit messages through the GitHub API. It works in the merge queue and reads the text as it is at that moment. The code is ours to keep.
- The action [commit-message-checker](https://github.com/GsActions/commit-message-checker). Almost no code. It does not support the event of the merge queue, reads the text from the event that started the run, and its last release is of October 2022.
- The [metadata restrictions](https://docs.github.com/en/enterprise-cloud@latest/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#metadata-restrictions) of GitHub's rulesets. No code. They need the Enterprise plan and do not see descriptions.

What the check looks for:

- Cyrillic letters. No false alarms on the 154 pull requests. Russian in Latin letters or in codes of characters passes, and so does any other alphabet.
- Any character outside the first 256 of Unicode and emoji, as [Hippy](https://github.com/Tencent/Hippy/blob/main/commitlint.config.js) does. Every alphabet other than Latin fails too. It would also refuse 17 pull requests in English, for characters such as `…` and `–`, and let the letters of Western European languages, such as French and German, pass.
- Any character outside a list of our own: the letters a to z, digits, the signs of a keyboard, the typographic signs that the repository uses, such as `…` and `–`, and the letter `é`, with which tests of `games/` measure sizes. The codes of letters of other alphabets, such as `\u` with a number, fail too. It would refuse none of the titles and descriptions of the first 164 pull requests that are in English, and one of the 300 commit messages on `main` that are in English, which quotes five rare signs. Russian in Latin letters passes. A new sign fails until somebody adds it to the list.

What finds these characters in names of files, commit messages and texts of pull requests:

- [jq](https://jqlang.org), a program of about 2 MB that filters text and JSON. One short filter reads all three. A machine that commits needs it: without it, the hook refuses every commit. macOS has it from Apple, and the runners of GitHub have it too.
- `git grep` and the filter inside `gh`. No program beyond those that the check needs anyway. The names of files have to go through a temporary file, and two filters have to be kept alike.

Where a commit message is checked:

- Only in CI. Nothing to set up. A wrong message is found after the push, and the commit has to be rewritten and pushed with force.
- Also in a `commit-msg` hook of git, which gets the message whether the command or a file held it. It refuses the commit at once. Each clone has to turn it on, and git does not run it for the commits that a plain rebase, a cherry-pick or a revert makes, so [it cannot replace CI](https://git-scm.com/book/en/v2/Customizing-Git-Git-Hooks). Two settings turn it on:
  - `hook.<name>.command` runs it next to the hooks that the clone has. It needs Git 2.54.
  - `core.hooksPath` works in older versions of Git too. It turns off the hooks in `.git/hooks`, those of Git LFS included, which upload the source video of `nii-au/` that [media.md](/nii-au/docs/media.md) describes.
- Also in a hook of Claude Code that reads the `git commit` command. The repository's settings register it. It has to parse the command and misses a message in a file whose path is in a variable.

## Decision

A step of our own in CI, because the ready-made ways do not work in the merge queue or on the plan of the organization. It allows only the characters of our list, because a check for Cyrillic letters lets every other language pass. The list keeps the check from refusing good English, and one more sign costs one edit. `é` stays in it, because no language can be written with that letter alone, and a change of the tests that use it would deploy the games again and, by [check-test-code.py](/.github/scripts/check-test-code.py), need a description of every fake in them.

`jq` finds the characters, because it is small and solves one clear task here: it keeps the lines that the list does not allow, wherever they come from. That is worth one more program.

The `commit-msg` hook runs as well, because rewriting a pushed commit costs more than turning the hook on once. `hook.<name>.command` turns it on, because a source video that Git LFS did not upload would be missing for everyone else, while an older Git only leaves the check to CI.

## Consequences

- [check-pr-text.yml](/.github/workflows/check-pr-text.yml), [commit-msg.sh](/.github/scripts/commit-msg.sh), [check-english.sh](/.github/scripts/check-english.sh), which looks for the same characters in the files of the repository, and [not-english.txt](/.github/scripts/not-english.txt), the list.
- [checks.md](/.github/docs/checks.md#the-checks).
