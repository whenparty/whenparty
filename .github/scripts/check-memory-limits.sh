#!/bin/sh
set -eu
export LC_ALL=C

program='
  (.services // {}) | to_entries[]
  | if ((.value.mem_limit // "0") | tonumber) <= 0 then "The service \(.key) sets no mem_limit; docs/decisions/container-memory-limits.md says how to choose one"
    elif .value.memswap_limit != .value.mem_limit then "The memswap_limit of the service \(.key) is not its mem_limit"
    else empty end
'

status=0
for file in $(git ls-files | grep -E '(^|/)(docker-)?compose\.ya?ml$' || true); do
  json=$(docker compose -f "$file" config --format json)
  errors=$(printf '%s' "$json" | jq -r "$program")
  if [ -n "$errors" ]; then
    printf '%s\n' "$errors" | sed "s|^|::error file=$file::|"
    status=1
  fi
done
exit "$status"
