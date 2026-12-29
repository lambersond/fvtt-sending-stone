#!/bin/sh
# Every module harness and variant: "name variant oks status". From the module's checkout: npm test.
# dnd5e comes from DND5E5_DIR and DND5E6_DIR when they are set, else from the pinned copies (their tags
# in pins.env) that npm run test:setup fetched into .cache/dnd5e (fvtt/paths.mjs); the module's own
# 0.29.0 and 0.30.0 are extracted from its history into .cache when missing (old-module.sh). MODULE_DIR
# is the module under test: this checkout unless set. test/run.sh runs one line of these with this
# file's own run(). Since module 0.60.0 (item 157) pins-check.sh first checks that this file's set-up
# and fvtt/paths.mjs follow a tag moved in pins.env: silent when they do, a failure otherwise.
T=$(cd "$(dirname "$0")" && pwd)
R=$(dirname "$T")
. "$T/pins.env"
MODULE_DIR=${MODULE_DIR:-$R}
for dir in "${DND5E5_DIR:-$R/.cache/dnd5e/$DND5E5_TAG}" "${DND5E6_DIR:-$R/.cache/dnd5e/$DND5E6_TAG}"; do
  [ -f "$dir/module/dice/d20-roll.mjs" ] || { echo "no dnd5e at $dir: run npm run test:setup, or set DND5E5_DIR and DND5E6_DIR" >&2; exit 2; }
done
sh "$T/old-module.sh" > /dev/null || exit 2
cd "$T/fvtt"
fail=0
# SLIM_CHECK=1 preloads slim-check.mjs: every full sheet posted must slim and expand back to itself.
run() {
  h=$1; shift
  pre=; case " $* " in *" SLIM_CHECK=1 "*) pre="--import ./slim-check.mjs";; esac
  out=$(env "$@" MODULE_DIR="$MODULE_DIR" timeout 300 node --import ./unref-timers.mjs --import ./dnd5e-register.mjs $pre $h.mjs 2>&1)
  code=$?
  echo "$h ${*:-plain} oks=$(echo "$out" | grep -c '^ok') exit=$code"
  [ $code -ne 0 ] && { fail=1; echo "$out" | grep -v '^ok' | head -15; }
}
sh "$T/pins-check.sh" || fail=1
for h in favorites sheet step2 step3; do run $h X=1 SLIM_CHECK=1; done
for h in features links scenario resend heartbeat dialog sync; do run $h X=1; done
run rolls X=1; run rolls LIBWRAPPER=1; run rolls OMIT_ROOT=1; run rolls LIBWRAPPER=1 OMIT_ROOT=1; run rolls BREAK_ROLL=1; run rolls BREAK_MIN=1; run rolls BREAK_REROLL=1
for v in X=1 MIDI=1 LIBWRAPPER=1 OMIT_ROOT=1; do run attacks $v; done
run uses X=1 SLIM_CHECK=1; run uses MIDI=1 SLIM_CHECK=1; run uses LIBWRAPPER=1; run uses OMIT_ROOT=1
for v in X=1 MIDI=1; do run prompts $v; done
# Midi-QOL's own saves asked in the app (module 0.27.0): through libWrapper too, with a Midi that
# lacks what they need, and with no Midi.
for v in MIDI=1 "MIDI=1 LIBWRAPPER=1" "MIDI=1 OLD_MIDI=1" X=1; do run midi-prompts $v; done
for v in X=1 MIDI=1; do run texts $v; done
# Each roll's marks in chat messages and command.result (module 0.28.0): dnd5e's, and Midi-QOL's card.
for v in X=1 MIDI=1; do run chat-rolls $v; done
run activities X=1 SLIM_CHECK=1; run activities MIDI=1 SLIM_CHECK=1; run activities LIBWRAPPER=1; run activities OMIT_ROOT=1
for v in X=1 MIDI=1; do run enchant $v SLIM_CHECK=1; done
run errors X=1
# Module 0.60.0: each kind that isn't a roll, the plain roll and a dice answer refused for any field a
# roll or another kind names. dnd5e 5.3.3 alone: the checks read nothing of dnd5e but its coins.
run checks X=1
# Module 0.50.0: quiet looks while nobody is in the app, its usual pace for two minutes after a hello,
# while a command is made or after an answer without quiet, a full fetch after a failed one, and the
# settings window's line. dnd5e 5.3.3 alone: the fetcher reads nothing of dnd5e.
run quiet X=1
# Ending a concentration, spending charges and Heroic Inspiration, and hits, misses and saves in chat
# (module 0.29.0), and since 0.42.1 spell slots spent and restored: dnd5e's alone, and with Midi-QOL's
# stand-ins.
for v in X=1 MIDI=1; do run concentration $v SLIM_CHECK=1; run charges $v SLIM_CHECK=1; run outcomes $v; done
# Module 0.58.0: charges restored from the app, under dnd5e 6 too, which keeps activities' uses as its own.
run charges X=1 DND5E6=1 SLIM_CHECK=1
# Module 0.30.0: party sheets (dnd5e 5.3.3 and 6.0.5 stand-ins), the Foundry settings field and its
# verdict against every gate, and chat results matching what Foundry shows players.
for v in X=1 "X=1 DND5E6=1"; do run groups $v SLIM_CHECK=1; done
for v in X=1 MIDI=1; do run foundry-settings $v; run verdict $v; done
for v in X=1 MIDI=1; do run outcomes $v; done          # existing run, cases extended
for v in X=1 MIDI=1; do run gmrolls $v; done           # §3.7 F6: a Gamemaster's rolls on Midi's cards
run chat6 X=1 DND5E6=1   # Since module 0.62.0, the module's own attacks and damage by their kind
# Module 0.31.0: moving items and coins (dnd5e 5.3.3 and 6.0.5 stand-ins), and Hit/miss and save
# results in the app, Always.
for v in X=1 "X=1 DND5E6=1"; do run transfers $v SLIM_CHECK=1; done
# Module 0.32.0: players type in what their own dice show (dnd5e 5.3.3 and 6.0.5 stand-ins, and Midi-QOL's),
# and an app roll's critical damage as dnd5e makes it, whatever Midi-QOL's rules for critical hits say;
# and since 0.42.0, the dice effects add, typed or skipped, and rerolls kept; and since 0.42.1, the
# Bardic Inspiration an effect offers.
for v in X=1 "X=1 DND5E6=1" MIDI=1; do run typed $v SLIM_CHECK=1; done
for v in X=1 "X=1 DND5E6=1" MIDI=1 "MIDI=1 DND5E6=1"; do run crit-rules $v; done
# Module 0.32.0: a party's things sent elsewhere by its Owner, party to party, and a party's coin
# distributed among its characters (dnd5e 5.3.3 and 6.0.5 stand-ins).
for v in X=1 "X=1 DND5E6=1"; do run sends $v SLIM_CHECK=1; done
# Module 0.33.0: an item removed from a character (dnd5e 5.3.3 and 6.0.5 stand-ins), fetched with
# rolls and moves off.
for v in X=1 "X=1 DND5E6=1"; do run removals $v SLIM_CHECK=1; done
# Module 0.34.0: journal notes, personal and party, chapters, kept in step with Foundry (dnd5e 5.3.3 and
# 6.0.5 stand-ins), fetched with rolls, moves and removals off.
for v in X=1 "X=1 DND5E6=1"; do run notes $v; done
# Module 0.44.0: Tidy 5e Sheets' journal, read only, in journal.tidy: Tidy 13.10.5's flags under
# dnd5e 5.3.3, Tidy 14.4.1's under 6.0.5, both deletes, the Classic sheet's boxes, secrets, Tidy off
# and uninstalled, older apps; and Tidy in the settings window's Works with and the hello's modules.
for v in X=1 "X=1 DND5E6=1"; do run tidy-journal $v; done
# Module 0.36.0: companions (the creatures a character summons, and the NPCs its player owns),
# found, sent and commanded on their own tokens (dnd5e 5.3.3 and 6.0.5 stand-ins, and Midi-QOL's);
# and damage on its own and recharges. Module 0.41.0: damage on its own at the level, in the mode and
# with the ammunition chosen, spending what its use would, Midi's Bonus Action or reaction counted.
# Module 0.51.0: on every scene, each saying whether it's away, to an app at 3. Module 0.61.0:
# damage on its own of a held spell's later part at the level held, Midi-QOL's as its card names it.
# Since module 0.62.0, such a part's row damage at the level held too, a forward's at its cast's.
# Since module 0.62.0 too, to an app at 4, a constant companion's other tokens folded into its one
# tab for the characters it's marked for, another player's token its copy last. Since module 0.63.0,
# its kin's too: the NPC dnd5e's marked copy was made from, and its copy for an item granted again.
# Since module 0.63.0 too, a held spell's later part's own roll at the level held, as its damage is;
# and damage or healing that is a number alone made on its own, with no dice. Since module 0.64.0, a
# number of dice written as a sum worked out, in a utility's own roll and in damage, on the row and
# as it's rolled. Since module 0.64.0 too, a utility's own roll at the level it was last used at, by
# its card, until something else is used; and a use's own damage or healing, refused where it was
# rolled from the use's card in Foundry first, by dnd5e's cards and Midi-QOL's.
for v in "X=1 SLIM_CHECK=1" MIDI=1 "X=1 DND5E6=1"; do run companions $v; done
for v in X=1 MIDI=1 "X=1 DND5E6=1"; do run alone $v; done
# Module 0.41.0: the saves the game asks of companions, by dnd5e's cards and Midi-QOL's (dnd5e 5.3.3 and 6.0.5).
for v in X=1 MIDI=1 "X=1 DND5E6=1"; do run companion-saves $v; done
# Module 0.36.0: ending a turn from the app, the character's or a companion's, by Foundry's Next Turn.
for v in X=1 MIDI=1 "X=1 DND5E6=1"; do run turns $v; done
# Module 0.37.0: favorites added and removed from the app by dnd5e's own methods (dnd5e 5.3.3 and
# 6.0.5 stand-ins), fetched with rolls, moves, removals and notes off.
for v in X=1 "X=1 DND5E6=1"; do run favoriting $v SLIM_CHECK=1; done
# Module 0.42.1: spells prepared and unprepared from the app (dnd5e 5.3.3 and 6.0.5 stand-ins).
for v in X=1 "X=1 DND5E6=1"; do run preparing $v SLIM_CHECK=1; done
# Module 0.38.0: dishes from the Magical Recipe Book, a card for the Gamemaster and an effect on
# each character chosen (dnd5e 5.3.3), and off under dnd5e 6.0.5.
for v in X=1 "X=1 DND5E6=1"; do run dishes $v SLIM_CHECK=1; done
# Module 0.39.0: a player's own effects turned off, on and deleted from the app, by the campaign's
# switch (dnd5e 5.3.3 and 6.0.5 stand-ins), fetched with every other switch off.
for v in X=1 "X=1 DND5E6=1"; do run effects $v SLIM_CHECK=1; done
# Module 0.40.0: Wild Shape from the app, a 2024 druid's known forms, the shaped seat followed, its
# endings (dnd5e 5.3.3 and 6.0.5 stand-ins), and Midi-QOL's saves asked of and answered for a form.
# Module 0.41.0: under MIDI=1, a change and a return refused and marked by Midi-QOL's Bonus Actions.
# Module 0.49.0: the effects gained in form kept on the druid and those taken off it taken off, in
# all three; under MIDI=1 with Midi-QOL's own hook on a caster's concentration.
# Module 0.58.0: section 11f, what she began in form, an effect of hers changed on it, and the status
# effects kept as conditions.
# Module 0.59.0: section 11g, a spell's card from Wild Shape pointed at her own copy.
for v in "X=1 SLIM_CHECK=1" MIDI=1 "X=1 DND5E6=1"; do run wildshape $v; done
# Module 0.44.0: hit points and temporary hit points set from the app, the character's and a
# companion's, by the campaign's own switch, on by default, fetched with every other switch off, and
# what dnd5e does around them (hp-core.mjs; dnd5e 5.3.3 and 6.0.5, and Midi-QOL's stand-ins); a form's,
# and its end at 0, in wildshape. And a plain roll of the dice tray, made with the player's dice under
# dnd5e 5.3.3 and 6.0.5, with Midi-QOL's stand-ins and through libWrapper.
for v in "X=1 SLIM_CHECK=1" MIDI=1 "X=1 DND5E6=1"; do run hitpoints $v; done
for v in X=1 "X=1 DND5E6=1" MIDI=1 LIBWRAPPER=1; do run plain $v; done
# Module 0.44.0: the dice the game rolls later, asked of a player typing theirs, under dnd5e 5.3.3 and
# Midi-QOL's stand-ins (dnd5e's Ice Knife's 2d6, deferred other damage and its cost, bonus damage
# macros, dice a use spends, a die thrown again), through libWrapper, off under dnd5e 6.0.5, an app
# before them asked nothing, and a core whose die doesn't await its fulfillment failing the self-test,
# with dnd5e alone and Midi-QOL's stand-ins, whose own check of a use's cost stays on computer dice.
# Since module 0.64.0, a utility's number of dice written as a sum, worked out before it's asked.
for v in X=1 "X=1 DND5E6=1" MIDI=1 "MIDI=1 DND5E6=1" "MIDI=1 LIBWRAPPER=1" OLD_APP=1 BREAK_ASK=1 "MIDI=1 BREAK_ASK=1"; do run later-dice $v; done
# Module 0.49.0: coins added to a character and taken away, the rule of paying in coins by worked and
# random cases, fetched with every other switch off (dnd5e 5.3.3 and 6.0.5 stand-ins).
for v in X=1 "X=1 DND5E6=1"; do run coins $v SLIM_CHECK=1; done
# Module 0.49.0: a character's coins handed out to the characters picked, each whispered what they
# received and the Gamemasters all of it, and what a failure part way leaves (dnd5e 5.3.3 and 6.0.5
# stand-ins).
for v in X=1 "X=1 DND5E6=1"; do run handouts $v SLIM_CHECK=1; done
# Module 0.50.0: other creatures' health in the app: who is shown, dnd5e's bands under 5.3.3 and
# 6.0.5, the watch that follows hit points between combat events, and older apps sent nothing new.
for v in X=1 "X=1 DND5E6=1"; do run health $v; done
# Module 0.54.0: summon activities on the sheets of an app that reads them, and none to an older app:
# the creatures, types and sizes each offers at each level, labelled as dnd5e's usage dialog labels
# them; cast from the app, nothing placed, the player's choice on the card and chosen in dnd5e's
# dialog when its Summon button is clicked (dnd5e 5.3.3 and 6.0.5 stand-ins, with and without
# Midi-QOL's). Since module 0.58.0, a summoning by Challenge Rating's creatures listed from the
# campaign's compendiums, the one a use names on its card and placed without dnd5e's browser. Since
# module 0.61.0, listed for the Gamemaster too, and the creature chosen there placed from its card.
for v in "X=1 SLIM_CHECK=1" "MIDI=1 SLIM_CHECK=1" "X=1 DND5E6=1 SLIM_CHECK=1" "MIDI=1 DND5E6=1"; do run summons $v; done
# Module 0.55.0: dnd5e's own Bless, its count on the spell, takes one more a level, said to the app and
# taken at a higher slot; and a spell's area used at those picked, through dnd5e alone and Midi-QOL's
# stand-ins, taught Midi's area around its user (dnd5e 5.3.3 and 6.0.5). Since module 0.61.0, under
# dnd5e 6 without Midi-QOL, a use's card, an attack's roll and the damage rolled later name the
# player's picks in dnd5e 6's own system.targets, whoever the Gamemaster targets; none under dnd5e 5.
for v in "X=1 SLIM_CHECK=1" "MIDI=1 SLIM_CHECK=1" "X=1 DND5E6=1 SLIM_CHECK=1" "MIDI=1 DND5E6=1"; do run targets $v; done
# Module 0.58.0: uses finished in Foundry, to an app that reads them and none to an older one: a
# summoning whose creature isn't found and a transformation into one set creature marked, a Cast of
# one and a druid's form's too; no transformation that is Midi-QOL's own (its Replace dnd5e
# activities on), dnd5e's own marked with it off; resent as a heartbeat's answer turns them on or
# off (dnd5e 5.3.3 and 6.0.5 stand-ins, with and without Midi-QOL's). Since module 0.61.0, to an app
# that reads format 2, any kind of spell's activity the app doesn't use itself, another module's, an
# enchantment and a forward to one among them, marked and posted as it is, stored asIs, its card
# keeping Place Measured Template; and any such use made at the player's picks. And a held spell's
# later parts, free and used at the level it was cast at, beginning no concentration (heldAt).
# Since module 0.62.0, under Midi-QOL, its own transformation refused at no one only where Midi
# makes it only at its targets: dnd5e 6's mode "form" posted at no one as any use, refused under
# dnd5e 5; one on its user alone, made as it is, of any mode, cast at its user's token. And to an
# app that reads format 3, such a use says so (someone), as the refusal at no one has it, never on
# its user alone, never what Requires Targets alone refuses, never without Midi-QOL. Since module
# 0.63.0, to an app that reads heldAt 2, what's concentrated on says the level it was cast at, where
# it's known, and which of its later parts spend a slot while it isn't held; one that reads 1, or
# none, as before. And the sheet sent again as the casting's card comes to name what's concentrated
# on, or is deleted, where that card alone says the level. Since module 0.64.0, from an app that
# says it counts on the spell being held (held), a later part that would spend a slot refused once
# its spell has ended, never cast anew.
for v in "X=1 SLIM_CHECK=1" "MIDI=1 SLIM_CHECK=1" "X=1 DND5E6=1 SLIM_CHECK=1" "MIDI=1 DND5E6=1"; do run in-foundry $v; done
# Module 0.59.0: the spell slot a feature's activity spends, named to an app that reads it with the
# levels dnd5e's usage dialog lets it spend, and none to an older app; resent as a heartbeat's answer
# turns it on or off; used from the app at the level chosen, its card scaled to it, or refused, and a
# slot given back never named (dnd5e 5.3.3 and 6.0.5 stand-ins, with and without Midi-QOL's). Since
# module 0.61.0, a slot given back is named at format 2, with the levels the character has slots of
# and what each costs, resent as an answer changes the format, and used from the app at the level
# chosen, what else it spends worked out there, or refused; "never named" holds at format 1 alone.
for v in "X=1 SLIM_CHECK=1" "MIDI=1 SLIM_CHECK=1" "X=1 DND5E6=1 SLIM_CHECK=1" "MIDI=1 DND5E6=1"; do run feature-slots $v; done
# Module 0.59.0: transformations with a choice, to an app that reads them and none to an older one:
# Polymorph by Challenge Rating, its creature chosen on the character's own sheet and listed from the
# Gamemaster's compendiums, and Shapes of the Pack's profiles by level; the card's flags and line, its
# Transform into the creature chosen and Shift-click's browser; refusals; under Midi-QOL transformed
# as it's cast (dnd5e 5.3.3 and 6.0.5 stand-ins, with and without Midi-QOL's). Since module 0.61.0,
# to an app that reads them at 2, which are into set creatures (`set`) and the creature of one used
# as it is (`form`), resent as a heartbeat's answer turns 2 on or off; and a transformation's
# creatures listed for the Gamemaster too, and Polymorph cast by them with the creature chosen.
for v in "X=1 SLIM_CHECK=1" "MIDI=1 SLIM_CHECK=1" "X=1 DND5E6=1 SLIM_CHECK=1" "MIDI=1 DND5E6=1"; do run transforms $v; done
# Module 0.61.0: Place area on an area use's card from the app, its check and its line, and none where
# it mustn't be (dnd5e 5.3.3 and 6.0.5 stand-ins, with and without Midi-QOL's). Since module 0.62.0,
# under dnd5e 6, the card as the app was told it by its kind, its targets the module's own picks.
for v in "X=1 SLIM_CHECK=1" "MIDI=1 SLIM_CHECK=1" "X=1 DND5E6=1 SLIM_CHECK=1" "MIDI=1 DND5E6=1"; do run area-check $v; done
exit $fail
