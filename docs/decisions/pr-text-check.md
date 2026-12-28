# Checking that pull requests are in English

## Context

The repository is in English, its commit messages and pull requests included, apart from the texts that a site shows in another language. Agents write the commit messages and pull requests. Of the first 154 pull requests, 14 had Cyrillic letters, 8 of them in commit messages, mostly in names of buttons and tales and in quotes of the user. A squashed commit on `main` carries the commit messages of its pull request. A pull request merges only when the `result` check of `ci.yml` passes, on the pull request and again in the merge queue, as [main-branch-protection.md](/docs/decisions/main-branch-protection.md#decision) decides. Agents pass most commit messages to git in a file, not in the command.

## Options

This decision has three parts.

What makes the check in CI:

- A step of our own that reads the title, the description and the commit messages through the GitHub API. It works in the merge queue and reads the text as it is at that moment. The code is ours to keep.
- The action [commit-message-checker](https://github.com/GsActions/commit-message-checker). Almost no code. It does not support the event of the merge queue, reads the text from the event that started the run, and its last release is of October 2022.
- The [metadata restrictions](https://docs.github.com/en/enterprise-cloud@latest/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#metadata-restrictions) of GitHub's rulesets. No code. They need the Enterprise plan and do not see descriptions.

What the check looks for:

- Cyrillic letters. No false alarms on the 154 pull requests. Russian in Latin letters and other languages pass.
- Any character outside the first 256 of Unicode and emoji, as [Hippy](https://github.com/Tencent/Hippy/blob/main/commitlint.config.js) does. Every alphabet other than Latin fails too. It would also refuse 17 pull requests in English, for characters such as `…` and `–`.

Where a commit message is checked:

- Only in CI. Nothing to set up. A wrong message is found after the push, and the commit has to be rewritten and pushed with force.
- Also in a `commit-msg` hook of git, which gets the message whether the command or a file held it. It refuses the commit at once. Each clone has to turn it on, and git does not run it for the commits that a plain rebase, a cherry-pick or a revert makes, so [it cannot replace CI](https://git-scm.com/book/en/v2/Customizing-Git-Git-Hooks). Two settings turn it on:
  - `hook.<name>.command` runs it next to the hooks that the clone has. It needs Git 2.54.
  - `core.hooksPath` works in older versions of Git too. It turns off the hooks in `.git/hooks`, those of Git LFS included, which upload the source video of `nii-au/` that [media.md](/nii-au/docs/media.md) describes.
- Also in a hook of Claude Code that reads the `git commit` command. The repository's settings register it. It has to parse the command and misses a message in a file whose path is in a variable.

## Decision

A step of our own in CI, because the ready-made ways do not work in the merge queue or on the plan of the organization. It looks for Cyrillic letters, because Russian is the only other language that agents here write in, and a check that refuses good English gets in the way.

The `commit-msg` hook runs as well, because rewriting a pushed commit costs more than turning the hook on once. `hook.<name>.command` turns it on, because a source video that Git LFS did not upload would be missing for everyone else, while an older Git only leaves the check to CI.

## Consequences

- [check-pr-text.yml](/.github/workflows/check-pr-text.yml) and [commit-msg.sh](/.github/scripts/commit-msg.sh).
- [checks.md](/.github/docs/checks.md#the-checks).
