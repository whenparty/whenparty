# VPS report

`scripts/vps-report.sh` prints the state of the VPS that [5-report.md](specs/5-report.md) lists, so that an agent reads it without a person copying the output of commands. It collects the data only when it runs, and nothing on the VPS keeps a history of it. The history of traffic is in Cloudflare's analytics of each zone, and that of CPU, memory, disk and network in the BinaryLane panel of the server. [vps-state-access.md](decisions/vps-state-access.md) explains why the report works this way.

## Running it

On a machine set up as [Setup on the agent's machine](#setup-on-the-agents-machine) says, `ssh whenparty-report` prints the report.

## Setup on the VPS

The deploy of `infra/` copies the script to `/opt/services/whenparty/infra/scripts/vps-report.sh`, as [deploys.md](/.github/docs/deploys.md#infrayml) says. Once, as root, create the user `whenparty-report`, with no password, and give it the public key of the agent's machine:

```bash
useradd --system --home-dir /home/whenparty-report --shell /bin/sh whenparty-report
install -d -m 755 -o root -g root /home/whenparty-report/.ssh
echo 'restrict,command="sudo -n /opt/services/whenparty/infra/scripts/vps-report.sh" <public key>' > /home/whenparty-report/.ssh/authorized_keys
chmod 644 /home/whenparty-report/.ssh/authorized_keys
printf '%s\n' 'Defaults:whenparty-report env_reset, !requiretty' \
  'whenparty-report ALL=(root) NOPASSWD: /opt/services/whenparty/infra/scripts/vps-report.sh ""' > /etc/sudoers.d/whenparty-report
chmod 440 /etc/sudoers.d/whenparty-report
visudo -c
```

- `command=` runs the report in place of any command that the client sends, so `ssh whenparty-report id` prints the report too. `restrict` turns off forwarding, the terminal and `~/.ssh/rc` for the key.
- Root owns the home folder, `~/.ssh` and `authorized_keys`, so the user could not change its key even with a shell.
- The `""` at the end of the rule of sudo lets the user run the script only without arguments, and no other command. `env_reset` keeps the client's environment away from the script, and `!requiretty` lets sudo run without the terminal that `restrict` turns off.
- The shell stays `/bin/sh`, because sshd runs `command=` through it.
- When `sshd_config` limits who logs in, such as with `AllowUsers`, add the user there.

`sudo -l -U whenparty-report` then lists only the rule of the script.

## Setup on the agent's machine

Create a key without a passphrase, which can only print the report, and give its public half to the setup on the VPS:

```bash
ssh-keygen -t ed25519 -N '' -C whenparty-report -f ~/.ssh/whenparty-report
```

Add the host to `~/.ssh/config`, with the address of the VPS:

```text
Host whenparty-report
  HostName <address of the VPS>
  User whenparty-report
  IdentityFile ~/.ssh/whenparty-report
  IdentitiesOnly yes
```

## Review of the list

The next review of the list in `5-1` of [5-report.md](specs/5-report.md) is on 2027-01-04. Each key answers the question in this table. At a review, the agent and the user go through each key: whether its question still matters and whether its fields answer it, and which question about the VPS no key answers. A change of the list changes `5-1`, this table, the test and the script together. Each review writes the date of the next one here.

| Key                           | Question it answers                                                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `os`                          | whether the system still gets security updates                                                                         |
| `uptime_days`                 | how long a fixed kernel can have waited for a reboot                                                                   |
| `reboot_required`             | whether installed updates, such as a kernel, wait for a reboot                                                         |
| `packages`                    | whether known holes stay open, and whether the lists that say so are fresh                                             |
| `auto_updates`                | whether security updates install themselves                                                                            |
| `load`                        | whether the CPU keeps up                                                                                               |
| `memory`                      | whether the kernel can run out of memory and kill processes                                                            |
| `swap`                        | the same, with the swap that can delay it                                                                              |
| `disk`                        | whether the root disk fills up                                                                                         |
| `docker_disk`                 | how much Docker takes and how much of it can be freed                                                                  |
| `image`                       | whether old images pile up                                                                                             |
| `container`                   | whether a container fails or restarts, and whether an unknown one runs                                                 |
| `container_log`               | whether a log grows without limit                                                                                      |
| `port`                        | what can be reached from the internet, and by which program                                                            |
| `ufw`                         | whether the firewall is on                                                                                             |
| `ufw_default`                 | what the firewall does with traffic that no rule names                                                                 |
| `ufw_rule`                    | what the firewall lets in, such as whether 80 and 443 are open only to Cloudflare                                      |
| `ufw_blocked_sources`         | that the report leaves out rules that block sources                                                                    |
| `docker_user`                 | what reaches the ports that Docker publishes, which bypass ufw, such as whether 80 and 443 are open only to Cloudflare |
| `docker_user_blocked_sources` | that the report leaves out rules that block sources                                                                    |
| `ssh`                         | whether root and a password can log in over SSH, and on which port                                                     |
| `fail2ban`                    | whether repeated failed logins get blocked                                                                             |
| `fail2ban_jail`               | whether each jail works                                                                                                |
| `user`                        | that only known users can log in, and how                                                                              |

A one-time scheduled task of the Claude desktop app on the user's Mac reminds of the review. Create it, as its [scheduled tasks](https://code.claude.com/docs/en/desktop-scheduled-tasks) page describes, when this document gets a new date:

- name `vps-report-review`;
- folder: the main checkout of the repository;
- run once, at 09:00 on the date of the next review;
- prompt: `Review the list of the VPS report with me, as the section "Review of the list" of infra/docs/vps-report.md says.`
