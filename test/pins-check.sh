#!/bin/sh
# Since module 0.60.0 (item 157): the readers of pins.env follow its dnd5e tag, so that a pin moves
# there alone. harness-all.sh's set-up (which run.sh takes too) and fvtt/paths.mjs are each copied
# beside a pins.env whose tag is moved, and run with DND5E_DIR unset: the set-up stops on the moved
# release while it's missing, naming it, and once it's there runs and says its version; paths.mjs names
# it, with the version its own system.json has, and throws on a pins.env without the tag. Silent when
# all is well, as the guard is; harness-all.sh runs it before the harnesses. (The app's e2e/env.sh reads
# the tag in module_ready.)
T=$(cd "$(dirname "$0")" && pwd)
S=$(mktemp -d) || exit 2
trap 'rm -rf "$S"' EXIT
mkdir -p "$S/test/fvtt"
sed -n '1,/^echo "dnd5e /p' "$T/harness-all.sh" > "$S/test/set-up.sh"
cp "$T/fvtt/paths.mjs" "$S/test/fvtt/paths.mjs"
fail=0
no() { echo "pins-check: $*" >&2; fail=1; }
setUp() { env -u DND5E_DIR sh "$S/test/set-up.sh" 2>&1; }
paths() { env -u DND5E_DIR node -e "import('$S/test/fvtt/paths.mjs').then(p => console.log(p.DND5E, p.DND5E_VERSION))" 2>&1; }

sed 's/^DND5E_TAG=.*/DND5E_TAG=release-9.9.9-moved/' "$T/pins.env" > "$S/test/pins.env"
# harness-all.sh's set-up: stopped by the moved release missing, by name; let by once it's there.
out=$(setUp) && no "harness-all.sh's set-up ran with no dnd5e at the moved tag"
case $out in *"/.cache/dnd5e/release-9.9.9-moved:"*) ;; *) no "harness-all.sh's set-up didn't name the moved tag: $out";; esac
mkdir -p "$S/.cache/dnd5e/release-9.9.9-moved/module/dice"
: > "$S/.cache/dnd5e/release-9.9.9-moved/module/dice/d20-roll.mjs"
printf '{\n  "version": "9.9.9",\n  "id": "dnd5e"\n}\n' > "$S/.cache/dnd5e/release-9.9.9-moved/system.json"
out=$(setUp) || no "harness-all.sh's set-up stopped with the moved release there: $out"
case $out in "dnd5e 9.9.9: "*) ;; *) no "harness-all.sh's set-up didn't say the moved release's version: $out";; esac
# fvtt/paths.mjs: the root at the moved tag, and its version; the tag gone, a throw naming pins.env.
out=$(paths) || no "paths.mjs failed on the moved tag: $out"
case $out in *"/.cache/dnd5e/release-9.9.9-moved 9.9.9") ;; *) no "paths.mjs didn't follow the moved tag: $out";; esac
grep -v '^DND5E_TAG=' "$T/pins.env" > "$S/test/pins.env"
out=$(paths) && no "paths.mjs loaded with no DND5E_TAG in pins.env"
case $out in *"test/pins.env names no dnd5e tag"*) ;; *) no "paths.mjs didn't throw for pins.env without DND5E_TAG: $out";; esac
exit $fail
