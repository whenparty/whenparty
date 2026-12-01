# Weekly mutation run

## Context

On a pull request, CI runs the [mutation tests](/docs/mutation-tests.md) only on the lines that it adds or changes. A test of older code can grow weaker, such as when a change rewrites it, and no run on a pull request sees the faults that it no longer catches. A full run of the mutation tests on the tests of tic-tac-toe found 67 faults that no test caught. A fault that no test catches needs work to resolve it: a check in a test, a reason why it changes no behaviour, or a fix of the code.

## Options

- A scheduled workflow in CI that runs Stryker on every package each week and publishes its report. It runs without the Mac of the person who works in the repository and costs no tokens of a model. Nobody has to read its report, so the faults that it lists stay as they are.
- A session that a scheduled task of the desktop app starts each week. It needs the app open and the Mac awake and costs tokens. It resolves the faults itself and brings them to the user in one pull request.

## Decision

A session runs the full mutation tests each week, because the run is worth only the faults that get resolved, and a report of CI that nobody must read resolves none.

## Consequences

- The [`mutation-weekly` skill](/.claude/skills/mutation-weekly/SKILL.md) and [mutation-weekly-setup.md](/.claude/docs/mutation-weekly-setup.md).
