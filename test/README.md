# The harness

The module's own scripts, run in Node against stand-ins for Foundry VTT 14 and Midi-QOL and against
dnd5e's real dice classes: 54 harnesses, 130 runs of them in `harness-all.sh`. No Foundry, no
browser and no network: `fvtt/stub.mjs` stands in for Foundry's core and replaces `fetch`, so every
post the module makes lands in the harness, and the stand-in app answers it. None of this is part of
the module: Foundry reads `module.json` only, and the release workflow leaves `test/`, the package
files, `node_modules` and `.cache` out of `module.zip`.

## Set-up

Node 22 (`.nvmrc`), POSIX `sh`, coreutils' `timeout` and git. From the module's checkout:

    npm ci
    npm run test:setup

`npm ci` installs jsdom, handlebars and showdown, pinned exactly. `npm run test:setup` fetches what the harness
loads but this repository doesn't hold (`pins.env`):

- **dnd5e 5.3.3 and 6.0.5** (`dnd5e.sh`): a shallow, sparse clone of
  https://github.com/foundryvtt/dnd5e at each release's tag, into `.cache/dnd5e/<tag>`, holding only
  `module/`, `lang/` and `templates/` in dnd5e's own layout. It is refused unless its HEAD is the pinned
  SHA and its `system.json` names the version. To use checkouts you already have instead, set
  `DND5E5_DIR` and `DND5E6_DIR` to their roots (absolute paths of the folders holding `module/`) for
  `npm run test:setup` and `npm test` alike: `dnd5e.sh` then fetches neither release, and only checks
  that each checkout's `system.json` names its version (not its SHA), never changing it.
- **The module's own 0.29.0 and 0.30.0** (`old-module.sh`): extracted from this checkout's history by
  SHA (`git archive`) into `.cache/module-<version>`, for `groups.mjs` (a character's hash, byte for
  byte as 0.29.0 made it) and `outcomes.mjs` (chat data as 0.30.0 sent it). `harness-all.sh` extracts
  them itself when they're missing. A shallow clone needs `git fetch --tags` first.

## Running

    npm test                                    # the guard on imports, then every run: sh test/harness-all.sh
    npm run harness:one -- rolls BREAK_ROLL=1   # one harness, one variant: sh test/run.sh …

Each run prints one line, `name variables oks=N exit=C`: how many `ok` lines it printed, and its exit
code. A failed run also prints up to 15 of its lines that aren't `ok`, and `npm test` exits 1 when any
run failed. A full pass takes about seven minutes.

Before the runs, `npm test` runs `node test/import-layers.mjs`, the guard on the scripts' imports
(below). It is not one of the runs: where nothing is wrong it prints nothing, and the runs follow;
where something is, it says what and what to do about it, `npm test` exits 1, and no harness runs.

`MODULE_DIR` is the module under test: this checkout unless set. The variables the harnesses read:

| variable | does |
|---|---|
| `X=1` | nothing: a placeholder for the plain run |
| `MIDI=1` | Midi-QOL's stand-ins (`midi-fake.mjs`, `midi-saves.mjs`, `midi-critical.mjs`) active |
| `OLD_MIDI=1` | a Midi-QOL that lacks what the module's Midi prompts need |
| `LIBWRAPPER=1` | libWrapper present, the module wrapping through it |
| `OMIT_ROOT=1` | Foundry's dice without `_root` on a roll's own dice |
| `DND5E6=1` | dnd5e 6.0.5's stand-ins and dice, rather than 5.3.3's |
| `BREAK_ROLL=1`, `BREAK_MIN=1`, `BREAK_REROLL=1` | dice that don't go through `_roll`, a `min` modifier that does nothing, a reroll or explosion thrown as a first roll: each makes the module's dice self-test fail, as it should |
| `BREAK_ASK=1` | since module 0.44.0, `later-dice.mjs`: a die that doesn't wait for the value its `_roll` promises (`dice-core.mjs`'s `unawaitedRoll`), which makes the later dice's self-test fail, as it should |
| `OLD_APP=1` | since module 0.44.0, `later-dice.mjs`: an app that doesn't say it reads dice asks, as one before them |
| `SLIM_CHECK=1` | preloads `slim-check.mjs`: every full sheet posted must slim and expand back to itself |
| `SLIM_DUMP=file` | with `SLIM_CHECK=1`, keeps the sheet that failed |
| `SLIM_FIXTURE=file` | with `SLIM_CHECK=1`, adds each actor's widest sheet to the file (`npm run fixture:slim`) |
| `DEBUG=1` | `midi-prompts.mjs` prints what didn't settle |

## The files

`fvtt/` holds the harnesses (one per area of the module, named in `harness-all.sh`) and what they share;
the last row's file is beside `harness-all.sh`, not in `fvtt/`:

| file | what it is |
|---|---|
| `stub.mjs` | Foundry core: users, actors, since module 0.46.0 with their `ownership` as core keeps it, Owner by id for each of their owners unless a harness sets it whole, which their `testUserPermission` reads, combats, since module 0.57.0 their `combats`, those for the scene the Gamemaster's canvas shows (`canvas.scene.id`, 'scene' as midi-fake.mjs has it) and those linked to none, as Foundry v14's API describes them, settings and setting menus, hooks, chat messages; `game.i18n`, whose `localize` and `format` read `this` as core's do, whatever a harness puts in their place, so one called apart from it throws; replaces `fetch`; since module 0.54.0 a user's `can`, core's `User#can`, answering as `hasPermission` does |
| `dice-core.mjs` | Foundry v14's core dice; since module 0.41.0 a parenthesised number of dice, as `(1)d8` from `(@item.level)d8`, read as that number [core, unverified]; since module 0.42.0 three faults for the typed self-tests, a die that keeps applying a modifier taken off it (`core.staleModifiers`), a lone negative die after `+` nested as `(1d4 * -1)` (`core.nestNegative`) and a roll that throws copies of the dice it adds after `+` (`core.freshTerms`); since module 0.44.0 a die that doesn't wait for a value its `_roll` promises (`core.unawaitedRoll`), for `BREAK_ASK=1`; since module 0.54.0 Foundry's `Set#first`, which dnd5e's use reads for the concentration a second concentration spell ends; and since module 0.55.0 dnd5e's `getAssociatedItem` on a message, by its item's uuid or the actor's item of its id, else the item data it stored, put on every message only by a harness or suite that calls `associateItems` (`chat-rolls.mjs`, the app's midi e2e): the module's harnesses but `chat-rolls.mjs` read its messages with no item found, and the app's e2e world (`world-030.mjs`'s `foundryWorld()`) finds one by its own patch, by the item's id on the actor |
| `token-core.mjs` | Foundry v14's scenes, tokens and synthetic actors, with their deltas and hooks as a fault picks them, a world actor's item changed as core passes it on to its tokens' creatures, companions' world actors with their `ownership` by user id (as `actor5e.mjs`'s actors have theirs since module 0.45.0) and since module 0.54.0 a world actor's `_stats`, and combats whose initiative and flags are written as core writes them, and whose turns move as Next Turn moves them, or as core's update writes them, its turn events on or off; and since module 0.51.0 a scene made with its tokens, as one duplicated, firing `createScene` alone (`createScene`): what `companions.mjs`, `alone.mjs`, `turns.mjs`, since module 0.41.0 `companion-saves.mjs`, and the app's e2e (through `e2e/fvtt`) keep companions and combats on |
| `journal-core.mjs` | Foundry v14's journals, folders and pages, with their ownership, `_stats` and hooks, its showdown and `cleanHTML`: what `notes.mjs` and the app's e2e (through `e2e/fvtt`) keep journal notes in |
| `tidy-core.mjs` | Tidy 5e Sheets' journal on a character (module 0.44.0), from Tidy 13.10.5's and 14.4.1's source: its current sheet's `document-journal` and its Classic sheet's five boxes, and Tidy's own writes of them (an add, an edit, a drag, Tidy 13's `-=<key>` and Tidy 14's `_del` deletes, a box written); with Foundry 14's actor update as far as those need, and an early Foundry 14 that keeps a `-=<key>` as a stray key (`foundry.strayDelete`) [core, unverified]: what `tidy-journal.mjs` reads Tidy's journal from |
| `actor5e.mjs`, `activity5e.mjs`, `enchant5e.mjs` | dnd5e 5.3.3's actor rolls, items and activities, and enchantments, ported as far as the module uses them; since module 0.41.0 a damage part's custom formula as `{ enabled, formula }`, consumption targets spent only in combat (`combatOnly`) left out of a use outside one, a scroll's spell level from its flag, and an off-hand attack's damage without its ability modifier unless negative; since module 0.42.0 an attack's `actorBonus`, its actor's bonus to its kind of attack, which `equip` leaves empty; since module 0.44.0 a dice cost rolled as dnd5e's `BasicRoll`, where dnd5e's is loaded, carrying what it spends from (`delta`), by the consumption target's own `resolveCost`, unless told not to evaluate it, as dnd5e's, whose class a harness may hand the module as dnd5e's `ConsumptionTargetData` (`ConsumptionTarget`); since module 0.45.0 an actor's `ownership` as core keeps it, Owner by id for each of its `owners` unless a harness sets it whole (a character shared through `default`), which its `testUserPermission` reads as core's does; since module 0.53.0 an actor's `inCombat` as core's reads it, the combat viewed (`game.combat`) alone: a token's creature by its token and scene, any other by its combatant's actor now, or with `port.storedActorId` by the actor id it stored, as `transform5e.mjs`'s [core, unverified]; since module 0.54.0 dnd5e's summon activity ported where the module meets it (`SummonActivity`): its profiles, creature types and sizes, with defaults so that a bare `{ type: 'summon' }` summons nothing, `availableProfiles` by the level it's cast at, `canSummon` by core's `User#can`, its usage config, its card with the Summon button as 5.3.3 draws it, or under `DND5E6=1` as 6.0.5 does, and `placeSummons` to `dnd5e.preSummon`, keeping what it would place in `screen.placed`; its usage dialog (`SummonUsageDialog`), drawn in core's order with its `preRender` hooks before the form is built from its `config`, listed in `screen.summonDialogs`; and dnd5e's click on a card's Summon button (`clickSummon`), the same action with no click (`summonFromCard`) and the card as a viewer's client draws it (`summonCardHtml`); since module 0.55.0 each kind's dnd5e title (`static title`, the Enchant activity's in `enchant5e.mjs` too), an activity with no name of its own, or a blank one, named by it as dnd5e prepares one, its source keeping the name it was given (`_source.name`), and a Cast named for its spell's copy, which `equip` finds wherever it's listed by preparing each item again once all are on the actor; and an item's data as stored (`system._source`), an activity's kind and number of targets taken from its item's unless it overrides them (`targetOverride`), as dnd5e merges them, with Midi-QOL's "-self" in its `special`, and under `DND5E6=1` a use's card naming the Gamemaster's targets in `system.targets`, by dnd5e 6's `TargetsField`, set up where dnd5e keeps it (`targetsField`) |
| `favorites-core.mjs` | dnd5e 5.3.3's favorites (`hasFavorite`, `addFavorite`, `removeFavorite`), for a stand-in character: what `favoriting.mjs` and the app's e2e (through `e2e/fvtt`) add favorites with |
| `dish-core.mjs` | Dishes from the Magical Recipe Book (module 0.38.0): a character's Active Effects as Foundry v14 keeps them, created and deleted through the actor, each firing its hook; what dnd5e prepares of a dish's changes on hit points, traits and senses; world time; a chat card drawn for a Gamemaster or a player; chat messages deleted as core deletes them; dnd5e's rest hook; since module 0.39.0, a DialogV2 drawn as core draws one, its content copied or adopted (`drawnDialogs`); written from their behaviour, not ported, on `dnd5e-cards.mjs`'s characters: what `dishes.mjs` and the app's e2e (through `e2e/fvtt`) serve dishes with |
| `effects-core.mjs` | A player's own effects (module 0.39.0): Active Effects on a character and on its items as Foundry v14 keeps them, updated and deleted as Foundry does, the pre-hook first, which may stop the write or add to it, then the hook; dnd5e's `isTemporary`; what a concentration keeps up, those listed for it and, as dnd5e's registry of dependents has them, every world actor's own effect whose `flags.dnd5e.dependentOn` names it; an effect's `origin` prepared as dnd5e 6 prepares it, from `system.origin` (`effect`, `behavior`, `activity`, `item`, `actor`) where it has one; who put an effect there, by a fromUuidSync over the world's actors, items and effects; faults that make a write throw or stop; and the contract's fixtures, the party's effects and others': on `dish-core.mjs`'s `withDishes`, for `effects.mjs` and the app's e2e (through `e2e/fvtt`) |
| `transform5e.mjs` | dnd5e's transformation (module 0.40.0): Actor5e#transformInto and #revertOriginalForm ported from dnd5e 5.3.3, its Wild Shape and Polymorph presets, TransformationSetting and the Transform activity; actors made from dnd5e's own source data and prepared from it (a druid's scale values by druid level), created, updated and deleted as Foundry does, each firing its hooks, `preUpdateItem` first; conditions toggled by their status's static id, with the statuses they imply; scenes' token batches; compendiums with their indexes, folders and documents, holding dnd5e 5.3.3's own 2024 Beasts and a Gamemaster's own; the contract's druids, a rest and a party's rest on dish-core's clock; faults that make a change, a token batch or a return fail; since module 0.41.0 each actor's `inCombat`, from `game.combat`'s combatants, by their actor or, with `port.faults.storedActorId`, by the actor id they store, as a form's combatant keeps its druid's; since module 0.49.0 an actor's own effects created in a batch, each with a new id unless `keepId` as Foundry gives one, each batch noted in `port.effectWrites`, with dnd5e's rider conditions made a turn after an effect created active (`flags.dnd5e.riders.statuses` under dnd5e 5, `system.rider.statuses` under 6; a status's own riders aren't modelled), and updated in a batch, each through its effect's update; and the faults `cascadeEffects` (an actor's deletion fires `deleteActiveEffect` for each of its own effects first, core's other reading), `refuseEffect` (a name whose creation throws, alone or in a batch), `resetEffectStart` (creating an effect and turning one on write its `start` anew, and dnd5e 6 gives one created with a duration and no expiry `turnStart`), `slowEffects` (the turns more a creation waits), `throwOnRevert` (the next return throws, where `refuseRevert` makes it do nothing) and `noCanvas` (the canvas not ready, so that dnd5e's return writes no token and goes from its hook to the forms' deletion with nothing awaited between); since module 0.54.0 a world actor's folder from `game.folders`; since module 0.55.0 the Transform activity named by its dnd5e title as any other kind is, its name no longer given it: for `wildshape.mjs` and the app's e2e (through `e2e/fvtt`) |
| `hp-core.mjs` | dnd5e's handling of a change of hit points (module 0.44.0), ported from 5.3.3's and 6.0.5's `preUpdateHP` and `onUpdateHP`, with 6.0.5's `updateDowned`: death saves reset on the way up from 0, the token's floating numbers, a concentration challenged where they go down, the damage and healing hooks, and dnd5e 6's downed conditions, noted in `hpLog`; around an actor's own update, with core's `preUpdateActor` and `updateActor` for a world actor: what `hitpoints.mjs` sets hit points on |
| `dnd5e-cards.mjs` | dnd5e's concentration and chat cards, and Midi-QOL's concentration card; since module 0.41.0 a companion's concentration check and dnd5e's card for it (`withConcentrationChecks`, `concentrationCardOf`), for `companion-saves.mjs` and the app's e2e (through `e2e/fvtt`); since module 0.46.0 Midi's card with a player as its author (`midiConcentrationCard`'s `author`), as `saveCard`'s may be |
| `midi-fake.mjs`, `midi-saves.mjs`, `midi-critical.mjs` | Midi-QOL 14's workflow, its Gamemaster's confirmation of damage where asked for and its release of their targets when the turn changes, 13's saving throws, and its rules for critical hits; since module 0.41.0 its `setBonusActionUsed` and `setReactionUsed`, marking only under the Enforce settings Midi marks under, `"all"`, `"displayOnly"` or the actor's type (`midi.bonusMarks`, `midi.reactionMarks`, by actor id; `midi.noMarker`, a world with no marker effect, where neither marks), and its activities' `createDamageRollModifiers`, called by their `getDamageConfig` (`midi.modifiersMade`); since module 0.44.0 an attack activity paired with its item's one other activity where Midi's *Default other activity* is "auto" (`midi.settings.defaultOtherActivity`, "none" unless a harness sets it), that activity's damage rolled through dnd5e's `rollDamage` with a copy of the damage call's settings, or deferred, where it spends something, until saves are checked, its cost checked and thrown away first, then spent (`midi.otherConsumed`), bonus damage macros' formulas rolled by `rollBonusDamage` once `callMacros` returns, one after another, with a moment before each for a test's own roll (`midi.beforeBonusRoll`), a moment as the workflow finishes its roll, where Midi calls its `postActiveEffects` macros, for a test's own macro (`midi.postActiveEffects`), and, where `midi.ammunitionActivities` is on, an attack's loaded ammunition's own activity rolled with its damage; a use's check of what it would spend, thrown away before dnd5e spends it, where it consumes without its dialog by the workflow's `autoConsumeResource` or `midi.settings.gmConsumeResource` (Midi's default "none") (`midi.consumeChecks`), and a bonus macro's type read as Midi reads it, "none" where it names none; since module 0.49.0 its look for reactions among an attack's targets, as each is attacked, then hit or missed, working out what each reaction would spend and keeping only whether it could be paid, off unless a harness sets `midi.settings.gmDoReactions` (`midi.reactionChecks`; `midi.reactions`, the one a target takes), and its Cast activity as far as how Midi reads its activation (`MidiCastActivity`, which a harness puts in `activityTypes` itself); since module 0.53.0 its `removeBonusActionUsed` and `removeReactionUsed`, forced, noted in `midi.bonusRemovals` and `midi.reactionRemovals`, and, for an actor a harness gives Midi's most a round (`flags.midi-qol.actions.bonusActionsMax`, `reactionsMax`), Midi's own count of those used, which its markers raise (`bonusActionsUsed`, `reactionsUsed`), a forced take-off sets to 0, and its `hasUsedBonusAction` and `hasUsedReaction` read against the most; and since module 0.54.0 its summon activity, `activity5e.mjs`'s port of dnd5e's, its card, Summon button and dialog alike, as Midi keeps dnd5e's; since module 0.55.0 its activities' titles, Midi's "Midi Attack" and the like while its Activity Prefix is on (`midi.settings.activityNamePrefix`, off unless a harness sets it, before it builds its items), dnd5e's beside them as `metadata.dnd5eTitle`, and an activity with no name of its own named by the title as it's built (`midiTitled`), its Cast and forward among them; and Midi's area around its user: a Self radius or squareRadius placed as it's used (`midi.templates`) and targeted, every token in it (`midi.inArea`, every one on the canvas unless a harness says), through Midi's own Auto Target where its workflow isn't found, filed by the activity dnd5e's preUseActivity gives and under `DND5E6=1` by the scaled one too, or where the activity's own isn't "none"; an emanation with no template targeted by disposition, so many as it takes; the targeting after the card; no wait for a template it places; each state's `midi-qol.pre<State>` hook, a false stopping the workflow; `setTargets` clearing the saves and hits; `midi.keepsTargets`, a supposed build that keeps the workflow's targets as Midi confirms them, off; `midi.retargetsTemplate`, a supposed path that targets everyone in a template Midi placed again as its workflow reaches TemplatePlaced, by Midi's own Auto Target, as a refresh of the template or a TemplatePlaced macro might, off (`midi.templateRetargets`, how many times); and `midi.beforeSaves`, a test's own moment as the saves are asked; and since module 0.56.0 the count of targets as Midi enforces it: past a count written as a formula, as Midi reads one (the activity's own where it overrides its item's target, else the item's), at AoETargetConfirmation, whatever *Requires Targets* says; and, where *Requires Targets* applies (`"always"`, `"combat"` with the actor in any encounter Foundry has for the scene the Gamemaster views, those linked to none among them, as Midi's `isInCombat` reads it, since module 0.57.0, `"tokens"` with tokens on the scene), past a plain count, refused before the card where Midi refuses after it |
| `crit-parentheticals.mjs` | Foundry's parenthetical dice terms |
| `settings-app.mjs` | ApplicationV2 and Handlebars, enough to draw and use the module's settings window in jsdom; and since module 0.54.0 an actor dropped on it from the Actors sidebar (`drop`), read by Foundry's own `getDragEventData`, saying whether the drag and the drop were taken |
| `results-world.mjs` | the world `verdict`, `gmrolls`, `chat6` and `foundry-settings` share |
| `slim-check.mjs`, `slim-expand.mjs` | the slim-sheet check, and the app's expansion of a slim sheet, ported; since module 0.41.0 with damage on its own's choices put back from their row's own plan |
| `texts-hooks.mjs` | a loader that wraps `command-links.mjs`'s `findLink` for made-up descriptions |
| `dnd5e-hooks.mjs`, `dnd5e-register.mjs` | a loader that stubs the roll dialogs dnd5e's dice import, for files under `/module/dice/` |
| `unref-timers.mjs` | lets Node exit with the module's timers still set |
| `paths.mjs` | dnd5e's two roots and `oldModule(version)` |
| `THIRD-PARTY.md` | dnd5e's MIT notice and the Midi-QOL attribution |
| `../import-layers.mjs` | no harness: the guard on the scripts' imports, in Node alone. It holds the one list of the layers the module's scripts stand in, bottom to top (`LAYERS`), and exits 1, naming the script and the line, on scripts that import one another in a loop, by `import`, `export … from` or `import()` alike, which it prints with one way round it; on an import of a script in a higher layer; on a script that is in no layer, or in two, and a listed script that isn't there; and on an import it can't follow to one of the module's `.mjs` scripts. Each failure says what to do about it. It reads text, not a syntax tree, so an import written in a comment or a string can count as one. `node test/import-layers.mjs <dir>` checks another checkout of the module |

Every run is `node --import ./unref-timers.mjs --import ./dnd5e-register.mjs <harness>.mjs`, from
`fvtt/`, with `--import ./slim-check.mjs` under `SLIM_CHECK=1`.

## Adding a harness

Start it with `import … from './stub.mjs'` (before any of the module's scripts), take dnd5e's paths
from `./paths.mjs`, print one `ok - …` line per check, and exit non-zero on the first failure
(`node:assert` does). Add its runs to `harness-all.sh`, with `SLIM_CHECK=1` when it posts sheets.

## Moving a pin

Change the tag and SHA together in `pins.env` (from `git ls-remote https://github.com/foundryvtt/dnd5e`)
and run `npm run test:setup` (with `DND5E5_DIR` and `DND5E6_DIR` unset), which fetches the new release
and refuses a checkout at any other SHA.
dnd5e 6.0.5 stays the 6.x pin until the module's 6.x support plans otherwise.

## The app's e2e uses these stand-ins

The app's `e2e/` suites import `fvtt/` through a link (`e2e/fvtt`) to this folder, from a checkout of
this repository beside the app's (`SENDING_STONE_MODULE`). Changing a stand-in here can break the app's
e2e: run both, and keep the two repositories' branches in step.

## Third-party code

See `fvtt/THIRD-PARTY.md`: five stand-ins are ported from dnd5e (MIT, its notice there); three are
modelled on Midi-QOL (CC BY 3.0), with no Midi-QOL file copied or run; no Foundry VTT file is used.
dnd5e itself is fetched at set-up and never committed.
