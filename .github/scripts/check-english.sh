#!/bin/sh
set -eu
export LC_ALL=C

cd "$(dirname "$0")/../.."
not_english=$(cat .github/scripts/not-english.txt)
set -- ':(top,exclude,glob)books/src/andrew/*/**' ':(top,exclude,glob)**/translations/ru.json'

lines=$(git grep --untracked --full-name -nIP "(*NO_JIT)(*UTF)$not_english" -- ':(top)' "$@") || [ $? = 1 ] || {
  echo '::error::git grep stopped, as it does on a text file that is not in UTF-8.'
  exit 1
}
names=$(git -c core.quotePath=false ls-files --full-name --cached --others --exclude-standard -- ':(top)' "$@" | jq -Rr --arg not_english "$not_english" 'select(test($not_english))')

[ -z "$lines$names" ] && exit 0
printf '%s\n' "$lines" "$names" | sed '/^$/d'
echo '::error::The lines and file names above have a character, or the code of one, that .github/scripts/not-english.txt does not allow. It may be a letter that looks English or a space that cannot be seen. Write them in English. Another language belongs in the folder of a tale in books/src/andrew/ and in translations/ru.json of a project or module.'
exit 1
