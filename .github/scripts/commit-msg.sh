#!/bin/sh
set -e
written_text() {
  if [ "$GIT_EDITOR" = : ]; then
    cat "$1"
  else
    LC_ALL=C sed '/^# -* >8 -*$/,$d' "$1" | git stripspace --strip-comments
  fi
}

not_english=$(cat "$(dirname "$0")/not-english.txt")
lines=$(written_text "$1" | jq -Rr --arg not_english "$not_english" 'select(test($not_english))')
[ -z "$lines" ] && exit 0
printf 'The commit message has a character, or the code of one, that .github/scripts/not-english.txt does not allow. It may be a letter that looks English or a space that cannot be seen. Write it in English:\n%s\n' "$lines" >&2
exit 1
