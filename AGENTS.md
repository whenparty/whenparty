# WhenParty

This repository holds everything that runs on the WhenParty VPS. Its top-level folders, apart from `docs/`, [`.github/`](/.github/AGENTS.md) (CI workflows) and [`.claude/`](/.claude/AGENTS.md) (Claude Code settings, hooks, skills and subagents), are [projects](/docs/glossary.md#project):

- [`infra/`](/infra/AGENTS.md): the nginx proxy that terminates TLS for every site, the report of the VPS's state, and the balance that keeps the VPS's traffic within its plan.
- [`www/`](/www/AGENTS.md): the When Party site at `www.when.party`.
- [`blog/`](/blog/AGENTS.md): the When Party blog at `blog.when.party`.
- [`books/`](/books/AGENTS.md): the voiced fairy tales of When Party at `books.when.party`.
- [`nii-au/`](/nii-au/AGENTS.md): the site at `www.nii.au`.
- [`temp-sites/`](/temp-sites/AGENTS.md): temporary sites on `*.when.party` and the Traefik router that serves them.
- [`games/`](/games/AGENTS.md): browser games, most of them peer-to-peer, and the platform that those share.

## Documents

- This file maps the repository and its [documents](/docs/glossary.md#document).
- Every project and [module](/docs/glossary.md#module) that has or needs a [specification](/docs/conventions/specs.md) has an `AGENTS.md`, and other folders may have one. The [folder document rules](/docs/conventions/folder-docs.md) say what every `AGENTS.md`, this file included, holds and when another folder gets one.
- A `README.md` is for people. The root and every project on the map above have one; a [subproject](/docs/glossary.md#subproject) or another folder may have one. It follows the folder document rules.
- A project's or module's specification lives in its `docs/specs/`. Its `docs/PLANNED.md` lists accepted changes that are not in the specification yet. Both follow the [specification rules](/docs/conventions/specs.md).
- A decision record explains why a choice was made. The [decision record rules](/docs/conventions/decisions.md) say when one is written and where it lives.
- Other documents of a folder with an `AGENTS.md` live in or below its `docs/` folder, apart from skills and subagents, which live where the next bullet says. They hold how to work there, and anything else that its specification and the decision records about it do not hold.
- A skill in `.claude/skills/` holds the steps of a task that the rules call for. A subagent in `.claude/agents/` holds the instructions and tools of an agent that the rules call for. [`.claude/AGENTS.md`](/.claude/AGENTS.md) maps them and the hooks.
- The conventions files in `docs/conventions/`, listed below, hold the rules for each kind of file and for how to work.
- The [glossary](/docs/glossary.md) defines the terms that documents use and that can be read in more than one way.
- [Open questions](/docs/open-questions.md) lists undecided questions. The [workflow rules](/docs/conventions/workflow.md) say when a question is added and deleted.
- [mutation-tests.md](/docs/mutation-tests.md) says how `pnpm mutate` runs Stryker Mutator on a package to find faults that its tests miss.
- [pnpm-deps-check.md](/docs/decisions/pnpm-deps-check.md) says why the root [pnpm-workspace.yaml](/pnpm-workspace.yaml) sets `verifyDepsBeforeRun` to `warn`. Read it before changing that file.

## Conventions files

- [writing.md](/docs/conventions/writing.md): every document, including when and where it links, and responses where its rules say so. The other conventions files add rules for the kinds of files they cover.
- [link-paths.md](/docs/conventions/link-paths.md): how the links in every document write their paths.
- [folder-docs.md](/docs/conventions/folder-docs.md): every `AGENTS.md` and `README.md`, the documents on how to work in a folder, and where what code cannot express goes.
- [specs.md](/docs/conventions/specs.md): specifications, `docs/PLANNED.md` and the part of a project's `AGENTS.md` that says which parts of the project need a specification.
- [decisions.md](/docs/conventions/decisions.md): decision records.
- [tests.md](/docs/conventions/tests.md): test files, the fakes in tests, and what the document on checks of a project or module lists: its risks, fakes, checks by hand and WCAG criteria.
- [code.md](/docs/conventions/code.md): source code and test code, the files code loads, such as styles and assets, and configs and scripts, including `.github/workflows`.
- [serving.md](/docs/conventions/serving.md): how the files that the repository serves reach browsers and which browsers they work in, for those files and the builds and configs that produce and serve them.
- [workflow.md](/docs/conventions/workflow.md): how to use the three workflow files and which rules hold in every case, how to start a task, cut it into pieces and lead them, what the user decides, how to ask the user and what messages to the user and the lead say, how to learn from the user's corrections, when to write a decision record, how a change of a rule of work waits in a queue, and when to commit and merge.
- [workflow-specs.md](/docs/conventions/workflow-specs.md): how specifications and code change, and when to stop and ask about them.
- [workflow-checks.md](/docs/conventions/workflow-checks.md): what to check in documents and code while working on a change, how the findings of a review are classed, how a review ends, when to ask Codex, and how a change and its report are read once more before the user sees them.

A rule lives in the file that covers what the rule constrains. Rules about how to work anywhere in the repository, such as the order of steps or when to ask, live in the workflow files, or in a skill or subagent that a workflow file names for that task, apart from the conditions under [Stopping](#stopping).

Before any change, read the three workflow files and the writing rules. The workflow files are a working hypothesis of how to work, not rules for every case: [How to use these files](/docs/conventions/workflow.md#how-to-use-these-files) says how to use them and which rules hold in every case.

## Stopping

During any work, including work that edits no file, stop and ask the user before a choice that would:

- change, weaken or put off an [agreed point](/docs/conventions/workflow.md#decisions) of the task, such as a metric of its [task table](/docs/conventions/workflow.md#decisions) that the user approved, or its threshold, other than an acceptance case marked as yours, or break what already works;
- go beyond what the task may touch, such as functionality that its request does not ask for, a rule of work beyond its agreed points, or a live server or a check, such as a limit in a config, that the request does not ask to change;
- not be undone, such as deleting data on the VPS or pushing a secret or personal data to this public repository.

[Decisions](/docs/conventions/workflow.md#decisions) says how to ask and which other cases stop the work.
