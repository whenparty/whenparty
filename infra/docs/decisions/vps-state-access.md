# How agents read the state of the VPS

## Context

Agents need the state of the VPS, such as its updates, firewall, open ports, containers and disk, to answer whether it is protected and healthy.

- The VPS has 1 vCPU and 1 GB of memory, of which about 650 MB is in use.
- The deploy user is in the group `docker`, and that group is as good as root: a member can start a container that mounts `/`. Its key is a secret of GitHub, as [github-setup.md](/.github/docs/github-setup.md#secrets) says.
- Much of the state needs root to read, such as the rules of ufw and iptables, the programs behind the ports, the effective config of sshd and the jails of fail2ban.
- Root can read what must not leave the VPS, such as the environment of the containers, `.env` files with secrets, logs with the addresses of visitors, and the addresses that fail2ban bans.
- An agent acts on text that it reads, and a prompt injection can make it run a command that it can run.
- Cloudflare's analytics keep the history of each zone's traffic, and the BinaryLane panel keeps that of the server's CPU, memory, disk and network.

## Options

- A person runs commands on the VPS and copies their output to the agent. Nothing to set up, and the person sees each command. Each look at the VPS waits for the person, and the agent cannot check a fix on its own.
- The agent uses the deploy key. Nothing to set up. The agent can do anything as root, and the key would have to leave GitHub's secrets.
- A user in the group `docker` with a shell. Reads the containers. It is root in all but name, and it reads neither ufw nor sshd's config.
- A user with a shell and sudo rules for a list of reading commands, such as `ufw status` and `ss -p`. Flexible. Each allowed command prints all it knows, such as the banned addresses in `iptables -S`, so nobody can check what the user reads, and a command with options can often write, such as `docker` or `iptables`.
- A user whose key runs only one script under root, through `command=` and `restrict` in `authorized_keys` and a rule of sudo for the script without arguments. The script prints a fixed list of keys, which a test checks, and nothing else; a new question needs a change of the script. The deploy user, who can change the script, is already root through `docker`, so the rule gives nobody more power.
- A monitoring agent on the VPS, such as Netdata or Prometheus's node exporter, with its own history and graphs. Keeps a history and can alert. It takes memory that the VPS lacks, adds a service that listens on a port, and repeats the history that Cloudflare and BinaryLane keep.

## Decision

A user whose key runs only the script. It is the only option in which what leaves the VPS is a fixed list that a test checks, and in which a prompt injection can at worst print that list. The list is reviewed on a date, as [vps-report.md](../vps-report.md#review-of-the-list) says, so a question that it lacks costs a change of the script, not a wider access. The report runs only when an agent or [Health](../vps-report.md#weekly-check) reads it, because the history that a monitoring agent would keep already exists outside the VPS.

## Consequences

- [5-report.md](../specs/5-report.md) and [vps-report.sh](../../scripts/vps-report.sh).
- [vps-report.md](../vps-report.md#the-user-on-the-vps).
