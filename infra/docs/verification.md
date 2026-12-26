# Verification

Each test `tests/<n>-<topic>.smoke.sh` checks the requirements of `docs/specs/<n>-<topic>.md`. [check-nginx.yml](/.github/workflows/check-nginx.yml) runs them after `nginx -t`, as [checks.md](/.github/docs/checks.md#the-checks) says, and [proxy-tests.md](decisions/proxy-tests.md) explains why the deploy waits for them. [nginx-configs.md](nginx-configs.md#checking-a-change) says how to run `nginx -t` alone.

To run them locally, with Docker running and `curl` and `openssl` installed, from the repository root:

```bash
for test in infra/tests/*.smoke.sh; do sh "$test"; done
```

Run one test at a time: each test of the proxy removes the containers that the others start. A test prints one line per check, `ok` or `not ok`, that starts with the ID of the requirement, and exits with an error when a check fails. The four tests of the proxy, `1` to `4`, take a little over a minute, and `7-traffic.smoke.sh` takes about half a minute.

- [tests/proxy.sh](../tests/proxy.sh), which every test of the proxy sources, and `7-traffic.smoke.sh` for its stubs and checks, runs nginx from the image in `docker-compose.yml` with a copy of `nginx/conf.d/` without [`cloudflare_real_ip.conf`](cloudflare-ip-list.md). It creates its own certificates for `when.party` and `nii.au`, and a certificate authority that stands in for Cloudflare's, so the test's requests carry a client certificate. It reaches the proxy on `127.0.0.1:18443` and `127.0.0.1:18080`, so those ports must be free. Once the proxy answers `/health`, it waits a second more: nginx resolves the names of the sites only after it starts, and answers 502 until then.
- The sites are stubs from the same image, on a network of their own, `proxy-test`. They carry the [names that the configs use](sites.md), such as `www`, `index` or `traefik-tempsites`, and answer with the host, path and headers they got. So a test stops when a container with the name of a stub exists that it did not start, such as on the VPS. It removes only the containers that carry its label, `whenparty.proxy-test`, also when it fails or is interrupted.
- After it stops a stub, `4-games.smoke.sh` restarts nginx, which forgets the stub's address at once instead of after the `valid` time of its resolver.
- `2-headers.smoke.sh` holds requests in progress with slow downloads, so it takes about half a minute. Its checks of the rate accept a range of answers, because a runner takes time to send a burst.
- For `2-5` of [2-headers.md](specs/2-headers.md), the test checks that the configs set 90 seconds and nothing else, then sets 1 second in its copy and checks the behaviour against a stub that pauses as its path says. The stub is a shell script behind BusyBox `nc` in the same image, and the test opens its WebSockets with `openssl s_client`. nginx moves a running timer only when the new deadline differs by 300 ms or more, so a timeout much shorter than 1 second would close a request that keeps sending.
- For `2-7` of [2-headers.md](specs/2-headers.md), the test checks that the configs set 2 seconds and nothing else, then stops a stub and points its upstream in the copy at the stub's former address, which nobody answers, with the timeout at 1 second. With the name, nginx would answer 502 once it asks Docker's DNS again, up to 5 seconds later, so the copy names the address.
- For `2-8` and `2-9` of [2-headers.md](specs/2-headers.md), each echo stub also serves a file of 204,800 bytes at `/file` with `Cache-Control: public, max-age=60`, so the test can compare the answers through the proxy with what the stub sends. It checks a range, the validators and `Cache-Control` on `www.when.party`, `blog.when.party`, `books.when.party`, `www.nii.au`, `signaling.when.party`, a title on `games.when.party` and, at its end, through the router of the temporary sites, whose pause stub of `2-5` it replaces with an echo stub. It compares `ETag` and `Last-Modified` with what the stub itself answers, and checks `If-Range` and 416 on `blog.when.party` only. It does not check the games' index page, whose paths of one segment [go to the titles](specs/4-games.md), nor `gzip`: `request` sends no `Accept-Encoding`, and `/file` is not of a type that `gzip` compresses.
- A request through the proxy uses HTTP/2 unless the test asks for `--http1.1`, which a WebSocket upgrade needs.

## The report

`5-report.smoke.sh` checks [5-report.md](specs/5-report.md) on real programs: it builds the image `whenparty-report-test` from `ubuntu:24.04` with ufw, iptables, fail2ban, sshd, systemd, unattended-upgrades and the Docker CLI, and runs [vps-report.sh](../scripts/vps-report.sh) in a container of it, which sees the Docker of the machine through `/var/run/docker.sock` and the logs of its containers in `/var/lib/docker/containers`. It reads the keys of `5-1` of [5-report.md](specs/5-report.md) from the specification, so the table and what the script prints stay the same.

- The container gets `NET_ADMIN`, so that ufw, iptables and fail2ban change the rules of its own network only.
- It sets up rules, a ban, users with valid and invalid keys, programs that listen on TCP and UDP, and containers of the same image: one with a secret in its environment, its arguments and its log, and one that has exited without a log. The checks of `5-2` of [5-report.md](specs/5-report.md) look for these secrets and the blocked addresses in the report, on standard output and standard error.
- The checks of `5-4` of [5-report.md](specs/5-report.md) compare the rules, bans, containers, images, volumes, packages and timers before and after the first run. For `5-3`, the test then renames some programs to `.off` and puts the fakes below in place of others, and runs the report again. Last, it stops fail2ban, sshd and the listening programs, turns ufw off, disables a timer, ages apt's lists by 10 days and puts in a fake of `apt`, runs the report a third time, and runs it once as `nobody` for `5-5`.
- The first run builds the image, which takes about half a minute and needs the network; later runs take about 20 seconds, 10 of them for the fake `docker` that hangs. The test removes only the containers that carry its label, `whenparty.report-test`. It starts the container of [the balance](#the-balance-of-traffic) as `traffic-limit`, the name by which the report asks it, so no other container of that name may run.

| Fake                                                         | What it imitates                                                                                       | Checked by                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `FakeApt`, a script in place of `apt`                        | `apt list --upgradable` with a package whose name holds `-security` and one from a security suite      | the first run, with the real `apt`                           |
| `FakeDocker`, a script in place of `docker`                  | `docker system df` through the real CLI, a failure of `docker exec`, and a hang of every other command | the first run, with the real `docker`                        |
| `FakeSshd`, a script in place of `sshd`                      | a failure with a message on standard error                                                             | the first run, with the real `sshd`                          |
| `FakeFail2banClient`, a script in place of `fail2ban-client` | a failure other than a server that does not answer                                                     | the first run and the third, with the real client and server |

## The firewall

`6-firewall.smoke.sh` checks [6-firewall.md](specs/6-firewall.md): it runs `scripts/cloudflare-firewall.sh` in a container of `ubuntu:24.04` with `NET_ADMIN` and with the chains `DOCKER-USER` that Docker makes, against files of ranges that the test writes. It compares the rules with those that `6-1` lists, and runs `check-vps-report.sh` on them, so that the rules meet the goal `cloudflare` of [5-report.md](specs/5-report.md). It installs iptables from Ubuntu's archive, so it needs the network and takes about half a minute. It checks the rules, not packets: whether the VPS drops a connection from outside Cloudflare shows when a request to its address times out.

## The balance of traffic

`7-traffic.smoke.sh` checks [7-traffic.md](specs/7-traffic.md) with small numbers in place of the real ones, so that it sends megabytes and not gigabytes, and computes the sums of [traffic.md](traffic.md#changing-the-numbers) from the real configs. It builds the image of `infra/traffic/` as `whenparty-traffic-limit-test`.

- `7-traffic.states.sh` is the state table of the balance, with the states "on" and "stop" of the sites and "none" before there is a value, and `7-traffic.sums.sh` lists sums of `7-1` and `7-4` of [7-traffic.md](specs/7-traffic.md) and what the container says for `7-6`. `7-traffic.cells.sh` runs both in one container: for each cell it writes the record of the balance and the limit of the kernel, runs the script and reads the limit, with a GB of 1,000,000 bytes.
- For `7-2` and `7-3` of [7-traffic.md](specs/7-traffic.md), a container stands in for the VPS: it passes port 443 on to a stub of a site, as Docker does on the VPS, and the container of the balance runs in its network with the memory limit of production and a GB of 100,000 bytes. A client loads files until the site stops, and the test compares the bytes that the interface has sent with what the balance allows, and prints both.
- The test cannot show that the kernel of the VPS has the `quota` of nftables. The health check of the container looks for it, so the deploy of the balance fails when it is missing.

| Fake                                  | What it imitates                | Checked by                           |
| ------------------------------------- | ------------------------------- | ------------------------------------ |
| `FakeNft`, a script in place of `nft` | a kernel that refuses new rules | the other cells, with the real `nft` |
