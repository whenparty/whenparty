# Weekly mutation run

## Context

On a pull request, CI runs the [mutation tests](/docs/mutation-tests.md) only on the lines of `games/` that it adds or changes. A test of older code can grow weaker, such as when a change rewrites it, and no run on a pull request sees the faults that it no longer catches. A fault that no test catches needs work to resolve it: a check in a test, a reason why it changes no behaviour, or a fix of the code. A run on every package takes hours, since Calisthenics alone has 4,271 faults and its tests take 14 seconds to run once. The result of a package changes only when its code, its tests or a package that they use changes. The run of 2026-12-03 left about 2,200 faults that no test catches, and each group of them has a task card.

## Options

Who runs them:

- A scheduled workflow in CI that publishes its report. It runs without the Mac of the person who works in the repository and costs no tokens of a model. Nobody has to read its report, so the faults that it lists stay as they are.
- A session that a scheduled task of the desktop app starts each week. It needs the app open and the Mac awake and costs tokens. It resolves the faults itself and brings them to the user in one pull request.

What they run on:

- Every package, from the beginning each week. It finds a weaker test of any code, but it spends hours on code that did not change and lists the known faults again.
- Every package once, then only the faults whose code or tests changed. It also finds a weaker test of any code, but the first run takes hours and lists the known faults at once.
- The files of code that changed since the last run, apart from new files in [new folders](/docs/decisions/mutation-tests-new-folders.md), and those that an earlier run checked, when anything in their package changed. The kept results grow with the changes, so a week without changes ends in seconds, a package that did not change is left alone, and a fault is mostly listed once, when its file is first checked. It does not see a test grow weaker while no run has checked the code that it protects, nor when only another package or a file outside `tests/` changed.
- Nothing. It costs nothing, and no one sees a test of older code grow weaker.

## Decision

A session runs the mutation tests each week, because the run is worth only the faults that get resolved, and a report of CI that nobody must read resolves none. It runs them on what changed since the last run, because the faults of old code are known and have their cards, and checking them again each week costs hours. The weaker tests that go unseen are the price.

## Consequences

- The [`mutation-weekly` skill](/.claude/skills/mutation-weekly/SKILL.md) with its [mutate-week.mjs](/.claude/skills/mutation-weekly/mutate-week.mjs), and [mutation-weekly-setup.md](/.claude/docs/mutation-weekly-setup.md).
