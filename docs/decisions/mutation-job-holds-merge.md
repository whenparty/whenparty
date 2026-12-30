# Mutation tests hold the merge

## Context

The `changed-code` job of `check-games.yml` runs the [mutation tests](/docs/mutation-tests.md) of the lines that a pull request adds or changes, apart from new files in new folders, as [mutation-tests-new-folders.md](/docs/decisions/mutation-tests-new-folders.md) decides, and lists in its summary the faults that no test caught; such a fault does not fail it. The run takes minutes. The `result` check of `ci.yml`, which the rulesets of `main` require, waits for the job. An agent watches a pull request until its checks end, and then takes their result as final.

## Options

- The job is part of the checks that `result` waits for. A pull request merges only after the run ends, minutes later than without it. The agent sees the run's faults before its pull request merges.
- The job runs apart from the checks that `result` waits for. A pull request merges as soon as the other checks pass. The agent sees green checks and stops watching, so it never reads the faults that the run lists after that.

## Decision

The job stays part of the checks that `result` waits for, because the run is worth only the faults that the agent reads and resolves before its pull request merges. A faster run of the job is a change of CI, not of this decision.

## Consequences

- [checks.md](/.github/docs/checks.md#the-checks) and [check-games.yml](/.github/workflows/check-games.yml).
- [Code](/docs/conventions/workflow-checks.md#code), on the problems that a check shows.
