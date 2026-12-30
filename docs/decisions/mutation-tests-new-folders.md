# Mutation tests leave out new folders

## Context

The `changed-code` job of `check-games.yml` runs the [mutation tests](/docs/mutation-tests.md) of the lines that a pull request adds or changes, and the merge waits for it, as [mutation-job-holds-merge.md](/docs/decisions/mutation-job-holds-merge.md) decides. The job stops and fails after 15 minutes. Every line of a new title or [module](/docs/glossary.md#module) is an added line: Drawing for Kids alone gives about 6,600 faults, and 1,656 of them took 52 minutes on a Mac. The author of a change shows for each new test a fault that it catches, as [Code](/docs/conventions/workflow-checks.md#code) says.

## Options

- The job takes every added line. It lists the faults in new code that no test catches, but a new title cannot merge.
- The job takes every added line, with a longer limit or on several machines. It lists the same faults, and the merge of a new title waits for hours or takes many machines.
- The job leaves out new files in a folder that the base does not have, such as a new title, a new package of the platform or a new part of a title. A new title merges as soon as its tests pass, and a change of older code is checked as before. The job does not list the faults in the new folder that no test catches, nor those in code that the change takes out of an older file into it. The [weekly run](/docs/decisions/weekly-mutation-run.md) leaves the same files out, and lists the faults of such a file when it changes again after that run.
- The job leaves out every new file. It is as fast for a new title, but a helper that a change adds beside older code is not checked either, though its few lines take seconds.

## Decision

The job leaves out new files in a folder that the base does not have, because the run is there to find where a change of code that already works is not tested, a new folder has no such code, and a run on a whole new title costs hours.

## Consequences

- [mutate-changed.sh](/.github/scripts/mutate-changed.sh) and [checks.md](/.github/docs/checks.md#the-checks).
- [mutate-week.mjs](/.claude/skills/mutation-weekly/mutate-week.mjs) of the weekly run.
- The mutation tests that [Code](/docs/conventions/workflow-checks.md#code) asks of the author of a change.
