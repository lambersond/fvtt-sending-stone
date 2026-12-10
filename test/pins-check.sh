#!/bin/sh
# Since module 0.60.0 (item 157): the readers of pins.env follow its dnd5e tags, so that a pin moves
# there alone. harness-all.sh's set-up (which run.sh takes too) and fvtt/paths.mjs are each copied
# beside a pins.env whose two tags are moved, and run with DND5E5_DIR and DND5E6_DIR unset: the set-up
# stops on each moved release while it's missing, naming it, and runs once both are there; paths.mjs
# names both, and throws on a pins.env without either tag. Silent when all is well, as the guard is;
# harness-all.sh runs it before the harnesses. (The app's e2e/env.sh reads the tags in module_ready.)
T=$(cd "$(dirname "$0")" && pwd)
S=$(mktemp -d) || exit 2
trap 'rm -rf "$S"' EXIT
mkdir -p "$S/test/fvtt"
sed -n '1,/^done$/p' "$T/harness-all.sh" > "$S/test/set-up.sh"
cp "$T/fvtt/paths.mjs" "$S/test/fvtt/paths.mjs"
fail=0
no() { echo "pins-check: $*" >&2; fail=1; }
setUp() { env -u DND5E5_DIR -u DND5E6_DIR sh "$S/test/set-up.sh" 2>&1; }
paths() { env -u DND5E5_DIR -u DND5E6_DIR node -e "import('$S/test/fvtt/paths.mjs').then(p => console.log(p.DND5E5, p.DND5E6))" 2>&1; }
release() { mkdir -p "$S/.cache/dnd5e/$1/module/dice" && : > "$S/.cache/dnd5e/$1/module/dice/d20-roll.mjs"; }

sed -e 's/^DND5E5_TAG=.*/DND5E5_TAG=release-5.0.0-moved/' -e 's/^DND5E6_TAG=.*/DND5E6_TAG=release-6.0.0-moved/' \
  "$T/pins.env" > "$S/test/pins.env"
# harness-all.sh's set-up: stopped by each moved release missing, by name; let by once both are there.
out=$(setUp) && no "harness-all.sh's set-up ran with no dnd5e at the moved 5.x tag"
case $out in *"/.cache/dnd5e/release-5.0.0-moved:"*) ;; *) no "harness-all.sh's set-up didn't name the moved 5.x tag: $out";; esac
release release-5.0.0-moved
out=$(setUp) && no "harness-all.sh's set-up ran with no dnd5e at the moved 6.x tag"
case $out in *"/.cache/dnd5e/release-6.0.0-moved:"*) ;; *) no "harness-all.sh's set-up didn't name the moved 6.x tag: $out";; esac
release release-6.0.0-moved
out=$(setUp) || no "harness-all.sh's set-up stopped with both moved releases there: $out"
# fvtt/paths.mjs: both roots at the moved tags; a tag gone, a throw naming pins.env.
out=$(paths) || no "paths.mjs failed on the moved tags: $out"
case $out in *"/.cache/dnd5e/release-5.0.0-moved "*"/.cache/dnd5e/release-6.0.0-moved") ;; *) no "paths.mjs didn't follow the moved tags: $out";; esac
for tag in DND5E5_TAG DND5E6_TAG; do
  grep -v "^$tag=" "$T/pins.env" > "$S/test/pins.env"
  out=$(paths) && no "paths.mjs loaded with no $tag in pins.env"
  case $out in *"test/pins.env names no dnd5e tag"*) ;; *) no "paths.mjs didn't throw for pins.env without $tag: $out";; esac
done
exit $fail
