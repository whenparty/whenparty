#!/bin/sh
written_text() {
  if [ "$GIT_EDITOR" = : ]; then
    cat "$1"
  else
    LC_ALL=C sed '/^# -* >8 -*$/,$d' "$1" | git stripspace --strip-comments
  fi
}

lines=$(written_text "$1" | jq -Rr 'select(test("\\p{Cyrillic}"))')
[ -z "$lines" ] && exit 0
printf 'The commit message has Cyrillic letters. Write it in English:\n%s\n' "$lines" >&2
exit 1
