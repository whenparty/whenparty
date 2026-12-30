#!/bin/sh
set -eu

base=$1
shift
if [ "$*" = all ]; then
  set -- $(cd games && ls -d index platform/*/ titles/*/ | sed 's#/$##')
fi

for package in "$@"; do
  folder=games/$package
  [ -d "$folder/src" ] || continue
  files_of_new_folders=$(
    git diff --name-only --diff-filter=A "$base" HEAD | grep "^$folder/src/" | while read -r file; do
      git cat-file -e "$base:$(dirname "$file")" 2> /dev/null || echo ":!$file"
    done
  )
  ranges=$(
    git diff -U0 "$base" HEAD -- . $files_of_new_folders | awk -v prefix="$folder/" '
      /^\+\+\+ / {
        file = substr($0, 7)
        is_in_package = index(file, prefix "src/") == 1
        file = substr(file, length(prefix) + 1)
        code = is_in_package && file ~ /\.(ts|mjs)$/ && file !~ /(^|\/)tests\// && file !~ /\.test\.(ts|mjs)$/
        next
      }
      /^@@/ && code {
        split(substr($3, 2), added, ",")
        count = added[2] == "" ? 1 : added[2] + 0
        if (count > 0) printf "%s%s:%d-%d", (listed++ ? "," : ""), file, added[1], added[1] + count - 1
      }
    '
  )
  [ -n "$ranges" ] || continue
  echo "::group::$folder"
  pnpm mutate "$folder" --mutate "$ranges"
  echo "::endgroup::"
done
