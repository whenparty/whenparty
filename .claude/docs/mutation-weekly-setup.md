# Weekly mutation run setup

The [`mutation-weekly` skill](/.claude/skills/mutation-weekly/SKILL.md) runs once a week from a scheduled task of the Claude desktop app on the Mac of the person who works in this repository. Its prompt only starts the skill, so the steps of the run change with the skill.

Set up the task as [rules-queue-merge-setup.md](/.claude/docs/rules-queue-merge-setup.md) says for its own, with these values in place of its name, schedule and prompt:

- name `mutation-weekly`;
- schedule: weekly, Wednesday at 10:00;
- prompt: `Run the mutation-weekly skill of this repository: read .claude/skills/mutation-weekly/SKILL.md and follow it.`

A weekly run that the task misses in the last seven days starts once when the app opens or the Mac wakes.
