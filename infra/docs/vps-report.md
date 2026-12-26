# VPS report

`scripts/vps-report.sh` prints the state of the VPS that [5-report.md](specs/5-report.md) lists, so that an agent reads it without a person copying the output of commands. It collects the data only when it runs, and nothing on the VPS keeps a history of it. The history of traffic is in Cloudflare's analytics of each zone, and that of CPU, memory, disk and network in the BinaryLane panel of the server. [vps-state-access.md](decisions/vps-state-access.md) explains why the report works this way.

## The user on the VPS

The report is read with `ssh` as the user `whenparty-report`. Each machine that reads it, such as the user's Mac and the runner of the [weekly check](#weekly-check) and the [traffic check](#traffic-check), has a key of its own. On every VPS that the deploy of `infra/` reaches, this user keeps these properties:

- It logs in only with a key and has no password.
- It runs only the report: a `Match User whenparty-report` block in the config of the SSH server forces the report command, whatever key and command the client sends, with no terminal and no forwarding, as for `blogaudio` in [audio.md](/blog/docs/audio.md#the-upload-user).
- `sudo` lets it run `/opt/services/whenparty/infra/scripts/vps-report.sh` as root, only without arguments, and nothing else.
- It is in no group that gives rights, such as `docker`.
- It cannot change its own keys, because it can run nothing but the report.

## Questions and goals

Each key of `5-1` of [5-report.md](specs/5-report.md) serves a question about the VPS, and each goal of `5-6` says what a good answer is.

| Question                                                                     | What to do when the answer is bad                                                                                                      | Keys of `5-1`                                                      | Goals of `5-6`                                                   |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Are known holes open on the VPS?                                             | update the packages, reboot, turn on automatic updates                                                                                 | `os`, `packages`, `auto_updates`, `reboot_required`, `uptime_days` | `security-updates`, `package-lists`, `auto-updates`, `no-reboot` |
| Do memory and CPU suffice for the running services to work without failures? | limit a container, move a service, take a larger plan                                                                                  | `memory`, `swap`, `load`, `container_usage`, `container`           | `memory`, `load`, `restarts`                                     |
| Does the disk have room for the deploy of a new version?                     | remove old images and cache before the deploy                                                                                          | `disk`, `docker_disk`, `image`                                     | `disk`, `old-images`                                             |
| What grows on the disk without a limit?                                      | turn on the rotation of logs, prune old images                                                                                         | `container_log`, `image`                                           | `logs`, `old-images`                                             |
| Do all our services run and pass their health checks?                        | restart or fix the service                                                                                                             | `container`                                                        | `services`, `restarts`                                           |
| Does anything run that we did not deploy?                                    | stop it and find where it came from                                                                                                    | `container`, `port`                                                | `only-ours`, `open-ports`                                        |
| Which ports are open to the internet, and which programs listen on them?     | close the port                                                                                                                         | `port`                                                             | `open-ports`                                                     |
| Do requests to the sites reach the VPS around Cloudflare?                    | let only Cloudflare's ranges reach 80 and 443                                                                                          | `docker_user`, `docker_user_blocked_sources`                       | `cloudflare`                                                     |
| What does the firewall let in on the other ports, such as SSH and TURN?      | close or narrow a rule                                                                                                                 | `ufw`, `ufw_default`, `ufw_rule`, `ufw_blocked_sources`            | `ufw`                                                            |
| Who can log in to the VPS?                                                   | remove a user or a key                                                                                                                 | `user`                                                             | `users`                                                          |
| Can anyone log in over SSH with a password, or root other than by key?       | forbid it in the settings of SSH                                                                                                       | `ssh`                                                              | `ssh`                                                            |
| Are guesses of passwords blocked?                                            | turn on or set up fail2ban                                                                                                             | `fail2ban`, `fail2ban_jail`                                        | `fail2ban`                                                       |
| Is enough of the month's traffic left?                                       | find in Cloudflare's analytics who takes it and block them, or find why nothing counts it, as [traffic.md](traffic.md#on-the-vps) says | `traffic`                                                          | `traffic`                                                        |

## Weekly check

Each Monday, [health.yml](/.github/workflows/health.yml) reads the report and runs `scripts/check-vps-report.sh` on it, with the users of the secret `VPS_REPORT_USERS` of [github-setup.md](/.github/docs/github-setup.md#secrets) and Cloudflare's ranges. It prints nothing, because the logs of a public repository are public: the run fails when a goal fails, and GitHub then mails the user. To see which goals fail, run the same on the Mac, with the names of the users who may log in in place of `<users>`:

```bash
{ curl -fsS https://www.cloudflare.com/ips-v4; echo; curl -fsS https://www.cloudflare.com/ips-v6; echo; } > /tmp/cloudflare-ranges
```

```bash
ssh whenparty-report | sh infra/scripts/check-vps-report.sh . '<users>' /tmp/cloudflare-ranges
```

## Traffic check

Every 3 hours, `health.yml` reads the report and looks only at the line `traffic`, because someone who downloads on purpose can use up the balance of [7-traffic.md](specs/7-traffic.md) in less than a day. The run, named "Health, traffic", fails at once when the line gives `low`, and after three reads a minute apart when it gives neither `low` nor `ok`. After a failed run, the later ones of the same day in UTC check nothing and pass, so this check mails the user at most once a day; on a Monday the weekly check can mail as well. When the cause is gone, run the failed run again: once it passes, the later runs of that day check again.

## Review of the list

The next review of the questions, the goals and the keys is on 2027-01-04. At a review, the agent and the user go through each question: whether it still matters, whether its goals and keys answer it, and which question about the VPS has none. A change of them changes `5-1`, `5-6`, the table above, the test and the scripts together. Each review writes the date of the next one here. A one-time scheduled task `vps-report-review` of the Claude desktop app on the user's Mac starts the review on its date, and each review moves the task to the next date.
