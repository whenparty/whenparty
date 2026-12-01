# Tests on the code of the base

## Context

The [testing rules](/docs/conventions/tests.md#when-a-test-is-added) add a test only when a fault of the code makes it fail, and [Code](/docs/conventions/workflow-checks.md#code) has the agent run each test before the code that it checks: the test must fail there. The agent's report shows that run. CI can show it in a pull request of `games/`, in the `changed-code` job of `check-games.yml`, which also runs the mutation tests of the changed lines, as [checks.md](/.github/docs/checks.md#the-checks) says.

A test of behaviour that already works passes on the code of the base by design, and so does a test whose code the pull request changes without changing what it checks, such as a loop over the cells of a state table that gains a branch for a new event.

The tests of `games/` import helpers, fakes and state tables from their `tests` folders, and packages that `pnpm install` puts in `node_modules`. A helper may import the code of its package. A pull request may add or change any of them together with its tests.

A test stops at its first failing check. A test in a browser is a path with many checks. Playwright waits 5 seconds for a check before it fails it, and CI runs each browser test in Google Chrome and, apart from those tagged `@chromium`, in WebKit, with servers that [browser-tests.md](/games/docs/browser-tests.md) describes. The tests in Node of `games/` pass in seconds; a test that waits for an event that the code of the base never sends runs until its time limit.

## Options

How the code of the base is put under the new tests:

- A checkout of the base with the test files of the pull request copied into it. The code and the packages are exactly those of the base. It needs a second install, and a helper, fake or package that the pull request adds is missing, so a test fails to load for a cause other than its code.
- The checkout of the pull request with the files of `games/` that it adds, changes or deletes taken back to the base, apart from tests, the files in or below `tests` folders and the files of the install. One install, and the helpers, fakes and packages are those that the tests were written with. The code of the base runs with the pull request's packages and helpers, so a test can fail there because a package or a helper changed, such as a helper that imports code that the pull request adds. A file that the step takes back must be put back before the next step.

What a test that passes on the base does:

- Fails the job. Each test that the pull request adds must fail on the base before the pull request can reach `main`, but a right test of behaviour that already works blocks it.
- Is listed in the job's summary. A right test of behaviour that already works does not block the pull request, and nothing stops one that passes there for a wrong reason.

Which tests run on the base:

- The tests in Node and in a browser. CI shows for each browser test that the pull request adds that it fails before its code, at least at its first check, without the agent's report. A browser test shows only the first of its checks that fails, while Code asks that each check that a test gains fails. Each test that fails there waits 5 seconds at its first failing check, in each browser, and the job starts the servers of the browser tests once more.
- The tests in Node only. They add seconds to the job, and up to 10 seconds for each test that waits on the base. The agent's run before the code stays the only proof for a check in a browser.

## Decision

The `changed-code` job runs the tests in Node that the pull request adds or changes on its checkout with the code of `games/` taken back to the base, because one install gives the tests the helpers and packages that they were written with; the summary gives the first line of each error, so a test that fails on the base because it imports a file that only the pull request has names that file. A failure through a helper or package that the pull request changes can still look like a failure of the code of the base. The job lists how each added or changed test ends there and does not fail on what they do, because a test that passes on the base can be right. Browser tests stay out: a run on the base would show one check of each path and add minutes, while the agent's run before the code already shows each check.

## Consequences

- [tests-on-base.mjs](/.github/scripts/tests-on-base.mjs) and [test-events.mjs](/.github/scripts/test-events.mjs), which [check-games.yml](/.github/workflows/check-games.yml) runs.
- [checks.md](/.github/docs/checks.md#the-checks).
