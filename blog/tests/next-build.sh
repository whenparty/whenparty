#!/bin/sh
set -eu
blog=$(cd "$(dirname "$0")/.." && pwd)
next=$1
posts=$next/src/posts

mkdir -p "$next"
tar -C "$blog" --exclude node_modules --exclude _site --exclude tests -cf - . | tar -C "$next" -xf -

influence=$posts/influence-without-authority
printf '\nChanged in the next build.\n' >> "$influence/index.md"
cp "$influence/influence-new-sponsor.webp" "$influence/influence-amy-at-retro.webp"
printf '\n.next-build {\n  color: inherit;\n}\n' >> "$next/src/styles.css"

number=10
while [ $number -lt 50 ]; do
  post=$posts/later-post-$number
  mkdir "$post"
  cp "$posts/speaking-the-stakeholders-language/stakeholders-cover.webp" "$post/cover.webp"
  cat > "$post/index.md" <<END
---
title: Later post $number
description: A post of the next build.
date: 2027-01-$(printf '%02d' $((number % 28 + 1)))
cover: cover.webp
coverAlt: A cover
---

Text of the later post $number.
END
  number=$((number + 1))
done
rm -r "$posts/speaking-the-stakeholders-language"
