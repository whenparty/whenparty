# The balance of traffic

The container `traffic-limit` of `infra/traffic/` keeps the balance of [7-traffic.md](specs/7-traffic.md). [traffic-balance.md](decisions/traffic-balance.md) explains why it works this way. `infra/traffic/` is a [deployment](/docs/glossary.md#deployment) of its own, which [infra.yml](/.github/docs/deploys.md#infrayml) deploys.

## Changing the numbers

`traffic-limit.conf` holds the numbers of the balance. They depend on each other, and `7-traffic.smoke.sh` computes these sums from it:

- The capacity and 31 days of growth stay at 980 GB, 20 GB below the 1,000 GB of the plan.
- The value with which a lost balance starts, less the 10 GB at which the sites stop, stays within those 20 GB.
- The 10 GB that a count leaves the sites take longer to send at the 1 Gbit/s of the port than the minute between two counts, so sites do not wait for a count while the balance is above 22 GB.
- What TURN, the answers to ping and the programs of the VPS may send in a day stays below the growth of a day. Otherwise they could use up the balance alone. TURN's part comes from the [limit of TURN](/games/platform/turn/docs/deployment.md#constraints), so raising that limit can fail this test.

## On the VPS

`docker exec traffic-limit cat /state/balance` prints the balance in bytes, the ID of the current start of the VPS, the seconds since it, and the bytes and packets that the interface had counted at the last count, which comes every minute.

- When Health fails, `ssh whenparty-report | grep '^traffic'` on the Mac says whether the balance is `low` or `unavailable`. When it is `unavailable`, `docker logs traffic-limit` says why nothing counts.
- To write another balance, such as 360 GB, run this and then print the balance to check it, because a count at the same moment can undo it:

  ```bash
  docker exec traffic-limit sed -i "s/^[^ ]*/$((360 * 1073741824))/" /state/balance
  ```

  The promise of `7-1` of [7-traffic.md](specs/7-traffic.md) then holds for BinaryLane's current month only when the new balance, what the panel of BinaryLane shows as used, and 20 GB for each day left in that month stay within 1,000 GB together.

- After the first deploy, the balance starts at 30 GB and is full after 17 days, unless a person writes the full balance. Until it reaches 180 GB, the [weekly check](vps-report.md#weekly-check) and the [traffic check](vps-report.md#traffic-check) of Health fail.
- The file is in `/opt/services/whenparty/infra/traffic/state/`. When `infra/traffic/` moves in the repository, the balance starts at 30 GB again.
- A balance far below zero, after a time in which nothing limited the containers, grows by only 20 GB a day. Write another one by hand.
