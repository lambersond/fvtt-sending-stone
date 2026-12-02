/**
 * Shared identifiers used across the module.
 */

/**
 * The module id. Must match both the manifest "id" and the folder name under Data/modules.
 * @type {string}
 */
export const MODULE_ID = "sending-stone";

/**
 * The version of the event envelope and payload shapes. Incremented only for changes a listener
 * must adapt to; adding a field is not one of them. Version 2 sends each event to campaigns.
 * @type {number}
 */
export const PROTOCOL_VERSION = 2;

/**
 * Where events are posted, under the destination the Gamemaster sets.
 * @type {string}
 */
export const EVENTS_PATH = "/api/events";

/**
 * Where what players ask the game to do, such as their rolls, is fetched, under the destination.
 * Fetched only from an app that says it has them, in its answer to a hello or heartbeat.
 * @type {string}
 */
export const COMMANDS_PATH = "/api/bridge/commands";

/**
 * Where a new issue is opened on the module's repository, since 0.39.0: its bug and feature forms,
 * which the settings window and the Help menu link to (issue-links.mjs).
 * @type {string}
 */
export const ISSUES = "https://github.com/lambersond/fvtt-sending-stone/issues/new";

/**
 * Keys for the settings and setting menus this module registers.
 * @type {Readonly<Record<string, string>>}
 */
export const SETTINGS = Object.freeze({
  /** World-scope destination: the origin of the app events are posted to. The key is from when
   *  this held a full listener URL; only the origin of what it holds is used. */
  DESTINATION: "listenerUrl",

  /** Client-scope secret of each campaign, by campaign id, sent as a bearer token with its events.
   *  Client scope so that it never leaves the Gamemaster's browser: world settings are readable
   *  by every connected user. */
  CAMPAIGN_SECRETS: "campaignSecrets",

  /** Client-scope secret from before each campaign had its own. Sent for a campaign that has
   *  none. */
  SECRET: "secret",

  /** World-scope switch for chat message events. */
  CHAT_EVENTS: "chatEvents",

  /** World-scope choice of which chat messages are sent. One of CHAT_SCOPES. */
  CHAT_SCOPE: "chatScope",

  /** World-scope switch for combat tracker events. */
  COMBAT_EVENTS: "combatEvents",

  /** World-scope switch for sending information only a Gamemaster can see. */
  GM_CONTENT: "gmContent",

  /** World-scope choice of whether players are told hit/miss and save results whatever Foundry
   *  shows them. One of RESULTS_MODES. */
  CHAT_RESULTS: "chatResults",

  /** World-scope switch for making players' attacks from the app through Midi-QOL's workflow.
   *  Shown only while Midi-QOL is active. */
  MIDI_INTEGRATION: "midiIntegration",

  /** World-scope switch for letting players' attacks and spells through Midi-QOL be made at
   *  targets the Gamemaster's canvas doesn't show, such as on another level. Shown only while
   *  Midi-QOL is active. */
  OFF_CANVAS_TARGETS: "offCanvasTargets",

  /** World-scope wait, in milliseconds, before Midi-QOL's own way is taken with a save asked in
   *  the app (see midi-prompts.mjs). Never shown: only tests shorten it. */
  MIDI_PROMPT_WAIT: "midiPromptWait",

  /** World-scope wait, in milliseconds, since 0.44.0, before Foundry's computer dice roll the dice
   *  asked of a player typing theirs (see later-dice.mjs). Never shown: only tests shorten it. */
  DICE_ASK_WAIT: "diceAskWait",

  /** Setting menu key for the settings window, where every setting is edited. The key is from when
   *  it held the campaigns alone. */
  CAMPAIGNS_MENU: "campaignsMenu",

  /** Setting menu key, since 0.39.0, for the window with the links to the module's bug and feature
   *  forms, which any user may open. */
  HELP_MENU: "helpMenu",

  /** World-scope list of campaigns: {id, title, characters, groups, rolls, attacks, prompts,
   *  manualDice, transfers, dishes, effects, wildShape, wildShapePacks, summonPacks, hitPoints,
   *  coins, coinChange, companionInitiative}, characters and groups being actor ids, since 0.40.0
   *  the Beasts' packs by collection, since 0.44.0 `hitPoints`, a missing one read as on, since
   *  0.49.0 `coins` and `coinChange`, each read as on where missing, and since 0.58.0 the summoned
   *  creatures' packs by collection. */
  CAMPAIGNS: "campaigns",

  /** World-scope list of the dish cards deleted undecided, since 0.38.0, so that their app hears of
   *  it after a reload: {app, campaignId, data, at}, ids and the Gamemaster's name alone, never the
   *  dish; and of those deleted decided, with their `state`, so the same dish handed over again
   *  posts no card. Written by the bridge. */
  DISH_TOMBSTONES: "dishTombstones",

  /** World-scope set of the actor ids of connected characters, from before campaigns. Read once,
   *  to move them into a campaign. */
  CHARACTERS: "characters"
});

/**
 * Which chat messages are sent while chat events are on.
 * @type {Readonly<Record<string, string>>}
 */
export const CHAT_SCOPES = Object.freeze({
  /** Every message, subject to the Gamemaster-only rule. */
  ALL: "all",

  /** Only messages spoken by one of a campaign's characters. */
  CONNECTED: "connected"
});

/**
 * Whether players are told hit/miss and save results in the app: since 0.31.0, as Foundry shows
 * them, or always, armor class and DCs aside.
 * @type {Readonly<Record<string, string>>}
 */
export const RESULTS_MODES = Object.freeze({
  /** Where Foundry shows players them, by dnd5e's and Midi-QOL's settings, as 0.30.0 did. */
  FOUNDRY: "foundry",

  /** For every target, save and check, whatever those settings show players. */
  ALWAYS: "always"
});

/**
 * The type of every event this module sends. The listener routes on these, so they are part of
 * the protocol: renaming one is a breaking change.
 * @type {Readonly<Record<string, string>>}
 */
export const EVENTS = Object.freeze({
  /** The full current state. Sent when a client becomes the bridge and when configuration changes. */
  HELLO: "bridge.hello",

  /** A connection test from the configuration dialog. Carries no game data. */
  PING: "bridge.ping",

  /** The bridge is still connected. Sent to a campaign that has been sent nothing else lately. */
  HEARTBEAT: "bridge.heartbeat",

  /** One of a campaign's characters changed, such as taking damage or gaining a condition. */
  CHARACTER_UPDATED: "character.updated",

  /** Descriptions that characters' sheets refer to by hash. Sent before the sheets that refer to
   *  them, and only those the campaign has not been sent since its last hello. */
  CHARACTER_TEXTS: "character.texts",

  /** One of a campaign's Group actors, its party, changed, as its sheet or who may see it: sent
   *  only to an app that says it reads them, `features.groups`. */
  GROUP_UPDATED: "group.updated",

  /** One of a campaign's Group actors was deleted. */
  GROUP_REMOVED: "group.removed",

  /** A character's or a party's journal of notes as Foundry holds it, whole, since 0.34.0: sent
   *  only to an app that says it reads them, `features.notes`. */
  JOURNAL_UPDATED: "journal.updated",

  /** The journal Tidy 5e Sheets keeps on one of a campaign's characters, whole, read only, since
   *  0.44.0: sent only to an app that says it reads it, `features.notes` 3 or more. */
  JOURNAL_TIDY: "journal.tidy",

  /** The campaign's characters' companions, whole, since 0.36.0: sent only to an app that says it
   *  reads them, `features.companions`, whenever they change. */
  COMPANIONS_LISTED: "companions.listed",

  /** One of a campaign's characters' companions' sheets, since 0.36.0: to such an app alone. */
  COMPANION_UPDATED: "companion.updated",

  /** What the world's settings that decide what players see now are, for the campaign's
   *  Gamemaster: sent only to an app that says it reads them, `features.settings`. */
  BRIDGE_SETTINGS: "bridge.settings",

  CHAT_CREATED: "chat.message.created",
  CHAT_UPDATED: "chat.message.updated",
  CHAT_DELETED: "chat.message.deleted",

  /** The whole chat log was cleared. Sent once in place of a deletion per message. */
  CHAT_CLEARED: "chat.cleared",

  COMBAT_CREATED: "combat.created",
  COMBAT_STARTED: "combat.started",
  COMBAT_TURN: "combat.turn",
  COMBAT_UPDATED: "combat.updated",
  COMBAT_ENDED: "combat.ended",

  COMBATANT_ADDED: "combat.combatant.added",
  COMBATANT_UPDATED: "combat.combatant.updated",
  COMBATANT_REMOVED: "combat.combatant.removed",

  /** The game asks one of a campaign's characters for a saving throw that its player rolls, such
   *  as a concentration check: on a chat card, where Foundry waits for the player's click. */
  PROMPT_OPENED: "roll.prompt.opened",

  /** A saving throw the game asked for no longer waits on its player: they rolled it, here or from
   *  the app, its card was deleted, or it was left too long. */
  PROMPT_CLOSED: "roll.prompt.closed",

  /** Since 0.44.0, a roll in the run of a player's typed roll waits for its dice, or a die of it
   *  thrown again for its value: asked of an app that reads them (later-dice.mjs). */
  DICE_ASKED: "roll.dice.asked",

  /** Since 0.44.0, such an ask no longer waits: answered or skipped from the app, rolled by the
   *  Gamemaster, left past its wait, or called off. */
  DICE_CLOSED: "roll.dice.closed",

  /** A Gamemaster served a dish from the Magical Recipe Book, since 0.38.0: everyone it was
   *  served to so far. Sent only to an app that says it reads dishes, `features.dishes`. */
  DISH_APPLIED: "dish.applied",

  /** A Gamemaster set a dish aside, or its undecided card was deleted, since 0.38.0: to such an
   *  app alone. */
  DISH_DISMISSED: "dish.dismissed",

  /** What became of a command fetched from the app, such as a player's roll. Not part of the event
   *  stream. */
  COMMAND_RESULT: "command.result"
});

/**
 * How long a prompt waits for its player, in milliseconds.
 * @type {number}
 */
export const PROMPT_LIFETIME = 10 * 60_000;

/**
 * The rolls a player can have made here from the app, with the dice they rolled there: a skill
 * check, a tool check, an ability check, a saving throw, a death saving throw, or initiative; a hit
 * die spent, or several, of one size or more, at once, offered once the self-test has checked a hit
 * die; a utility's own roll, such as a d4 of luck; or since 0.44.0 a plain roll of dice from the
 * app's dice tray, such as 2d6 + 1d8 + 2, for what the Gamemaster asks.
 * @type {readonly string[]}
 */
export const ROLL_KINDS = Object.freeze([
  "skill", "tool", "ability", "save", "death", "initiative", "hitDie", "hitDice", "formula", "plainRoll"
]);

/**
 * The most hit dice a player can spend at once from the app: a character of 20th level's.
 * @type {number}
 */
export const MOST_HIT_DICE = 20;

/**
 * The most dice a plain roll from the app's dice tray throws, since 0.44.0, as many as hit dice
 * spent at once; and the largest number it may add or take away, as a die a player adds may.
 * @type {number}
 */
export const MOST_PLAIN_DICE = 20;
export const MOST_PLAIN_BONUS = 100;

/**
 * What a player can have made here from the app by using an item, as in Foundry: an attack, with the
 * dice they rolled there; the use of a spell or feature, such as one that calls for a saving throw
 * or heals; then the damage or healing of either, on the same use, with their dice. Offered only
 * for a campaign whose Gamemaster lets its players attack and cast from the app.
 * @type {readonly string[]}
 */
export const ATTACK_KINDS = Object.freeze(["attack", "use", "damage"]);

/**
 * What a player can have done here from the app to an enchantment of theirs: end it, as the ⟲ on
 * dnd5e's card does. Offered where `ATTACK_KINDS` are, as the enchantments are applied by uses.
 * @type {readonly string[]}
 */
export const ENCHANT_KINDS = Object.freeze(["endEnchantment"]);

/**
 * What a player can have listed here from the app for a summoning by Challenge Rating of their own
 * character's, since 0.58.0: the creatures of the campaign's compendiums it may summon at the level
 * it would be cast at, to choose one before it's cast. Offered where `ATTACK_KINDS` are, as the
 * summoning is cast by a use; it throws no dice and writes nothing.
 * @type {readonly string[]}
 */
export const SUMMON_KINDS = Object.freeze(["summonCreatures"]);

/**
 * What a player can have done here from the app to a concentration of their character's: end it,
 * as dnd5e's Break Concentration does, with what depends on it, such as Bless on their allies.
 * Offered wherever their rolls are made, as their concentration checks are: it throws no dice and
 * uses nothing.
 * @type {readonly string[]}
 */
export const CONCENTRATION_KINDS = Object.freeze(["endConcentration"]);

/**
 * What a player, or their Gamemaster as them, can have done here from the app to what their
 * character spends: spend charges of a feature, an item, an activity or a resource directly, as
 * they would on dnd5e's sheet, such as two Sorcery Points; and use or gain Heroic Inspiration;
 * and since 0.42.1 spend or restore one of their spell slots; and since 0.58.0 restore so many of a
 * counter's uses spent. Each posts a line in chat saying so.
 * Offered wherever the Gamemaster lets the campaign's players attack and cast from the app, whether
 * or not those can be made here now: none throws dice or goes through Midi-QOL.
 * @type {readonly string[]}
 */
export const CHARGE_KINDS = Object.freeze(["spend", "inspiration", "spellSlot", "restore"]);

/**
 * What a player, or their Gamemaster, can have done here from the app with what their character
 * carries, since module 0.31.0: move items and coins between the character and a party of the
 * campaign's, or to another of its characters. Each posts a line in chat saying so. Offered wherever
 * the Gamemaster lets the campaign's players move items and coins, apart from their rolls: it
 * throws no dice.
 * @type {readonly string[]}
 */
export const TRANSFER_KINDS = Object.freeze(["transfer"]);

/**
 * What a player, or their Gamemaster, can have done here from the app with what their character
 * carries, since module 0.33.0: remove one of its items, or part of a stack. It posts a line in chat
 * saying so. Offered wherever the system is D&D Fifth Edition, with no switch of its own, apart from
 * the rolls and the moves: it throws no dice.
 * @type {readonly string[]}
 */
export const REMOVE_KINDS = Object.freeze(["remove"]);

/**
 * What a player can have done here from the app to their character's favorites, since module
 * 0.37.0: add one, or remove one, by dnd5e's own `addFavorite` and `removeFavorite`, as its sheet's
 * menus do. Offered wherever the system is D&D Fifth Edition, with no switch of its own, apart from
 * the rolls: it throws no dice and posts nothing.
 * @type {readonly string[]}
 */
export const FAVORITE_KINDS = Object.freeze(["favorite"]);

/** What a favorite may be, as dnd5e keeps them, since 0.37.0. */
export const FAVORITE_TYPES = Object.freeze(["item", "activity", "effect", "skill", "tool", "slots"]);

/** What may be done to one, since 0.37.0. */
export const FAVORITE_OPS = Object.freeze(["add", "remove"]);

/**
 * Since 0.47.0, the op that puts a character's favorites in the order the app sends, as dnd5e's
 * sheet does when one is dragged among them.
 * @type {string}
 */
export const FAVORITE_ORDER = "order";

/** Since 0.47.0, the most favorites an order names. */
export const MOST_FAVORITE_ORDER = 400;

/**
 * What a player can have done here from the app with a dish they cooked in the Magical Recipe Book,
 * since module 0.38.0: a card the Gamemasters and the campaign's players see, from which only
 * Gamemasters choose who ate it. Offered under dnd5e 5 where the campaign's Gamemaster turns dishes
 * on: it throws no dice.
 * @type {readonly string[]}
 */
export const DISH_KINDS = Object.freeze(["dish"]);

/** The cookbook body versions this module reads, since 0.38.0. */
export const DISH_VERSIONS = Object.freeze([1]);

/**
 * What a player can have done here from the app to their own character's effects, since module
 * 0.39.0: one turned off, turned back on or deleted, as `opsOf` says they may (sheet-effects.mjs).
 * Offered under D&D Fifth Edition where the campaign's Gamemaster lets its players, apart from the
 * rolls: it throws no dice and posts nothing.
 * @type {readonly string[]}
 */
export const EFFECT_KINDS = Object.freeze(["effect"]);

/**
 * What a player can have done here from the app to their own character's hit points, since module
 * 0.44.0: its hit points and temporary hit points set, its Wild Shape form's while shaped, or a
 * companion's, as they could on dnd5e's sheet. Offered under D&D Fifth Edition where the campaign's
 * Gamemaster lets its players, by its own switch, on until turned off, apart from the rolls: it throws
 * no dice and posts nothing.
 * @type {readonly string[]}
 */
export const HIT_POINT_KINDS = Object.freeze(["hitPoints"]);

/** The most hit points, or temporary hit points, a player may set from the app, since 0.44.0. */
export const MOST_HIT_POINTS = 9999;

/** What may be done to hit points, since 0.44.0: set, to the numbers wanted, never by an amount. */
export const HIT_POINT_OPS = Object.freeze(["set"]);

/**
 * What a player, or their Gamemaster, can have done here from the app to a character's coins, since
 * module 0.49.0: so many of each added, or taken away, as when the character is paid or buys
 * something. Each posts a line in chat saying so. Offered under D&D Fifth Edition where the campaign's
 * Gamemaster lets its players, by its own switch, on until turned off, apart from the rolls and the
 * moves: it throws no dice.
 * @type {readonly string[]}
 */
export const COIN_KINDS = Object.freeze(["coins"]);

/** What may be done to a character's coins, since 0.49.0: some added, or some taken away. */
export const COIN_OPS = Object.freeze(["add", "remove"]);

/** What may be done to an effect, as the state wanted, never a toggle, since 0.39.0. */
export const EFFECT_OPS = Object.freeze(["disable", "enable", "delete"]);

/**
 * An effect's id as the sheet names it: its own, on the character, or its item's and its own.
 * @type {RegExp}
 */
export const EFFECT_ID = /^[A-Za-z0-9]{1,64}(\.[A-Za-z0-9]{1,64})?$/;

/**
 * What a player can have done here from the app to one of their character's spells, since module
 * 0.42.1: prepared or unprepared, as dnd5e's sheet's menu does. Offered where the charge kinds are,
 * wherever the Gamemaster lets the campaign's players attack and cast from the app: it throws no dice
 * and posts nothing.
 * @type {readonly string[]}
 */
export const PREPARE_KINDS = Object.freeze(["prepare"]);

/** What may be done to a spell's preparation, as the state wanted, never a toggle, since 0.42.1. */
export const PREPARE_OPS = Object.freeze(["prepare", "unprepare"]);

/**
 * What a player can have done here from the app with their druid's Wild Shape, since module 0.40.0:
 * a change into one of the Beasts she knows, a return, a Beast learned in an empty place or in place
 * of one, and the Beasts she may learn listed. Offered under D&D Fifth Edition where the campaign's
 * Gamemaster lets its players, apart from the rolls: it throws no dice.
 * @type {readonly string[]}
 */
export const WILD_SHAPE_KINDS = Object.freeze(["wildShape"]);

/** What a Wild Shape command does, since 0.40.0, by its `op`. */
export const WILD_SHAPE_OPS = Object.freeze(["transform", "revert", "learn", "forms"]);

/**
 * A known form, as the druid's Wild Shape names it: its profile's id, as dnd5e makes one, since 0.40.0.
 * @type {RegExp}
 */
export const PROFILE_ID = /^[A-Za-z0-9]{16}$/;

/**
 * A Beast to learn, by its uuid in an Actor compendium, since 0.40.0: never a world actor's.
 * @type {RegExp}
 */
export const FORM_UUID = /^Compendium\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.Actor\.[A-Za-z0-9]{16}$/;

/**
 * The most Beasts a list of those to learn holds, since 0.40.0, and since 0.58.0 the most creatures a
 * summoning's list holds; past it, it says there are more.
 */
export const MOST_FORMS = 200;

/** The compendiums a campaign's druids learn Beasts from until its Gamemaster chooses, since 0.40.0: dnd5e's 2024 Actors. */
export const WILD_SHAPE_PACKS = Object.freeze(["dnd5e.actors24"]);

/**
 * The compendiums a campaign's players choose summoned creatures from until its Gamemaster chooses,
 * since 0.58.0: dnd5e's Monsters (SRD) and its 2024 Actors.
 * @type {readonly string[]}
 */
export const SUMMON_PACKS = Object.freeze(["dnd5e.monsters", "dnd5e.actors24"]);

/**
 * The statuses that end a Wild Shape as Incapacitated does, since 0.40.0: Incapacitated, and each
 * condition dnd5e gives it with (Unconscious, Paralyzed, Petrified, Stunned, Sleeping).
 * @type {readonly string[]}
 */
export const ENDING_STATUSES = Object.freeze(["incapacitated", "unconscious", "paralyzed", "petrified", "stunned", "sleeping"]);

/**
 * The folders, within a pack or since 0.54.0 the world's, whose creatures are no Wild Shape form,
 * since 0.40.0, wherever they are within it: a spell's or an item's creatures, as the Phantom Steed
 * and the Goat of Traveling, and summons.
 * @type {readonly string[]}
 */
export const NOT_FORM_FOLDERS = Object.freeze(["Conjurations", "Magic Items", "Summons"]);

/**
 * How long after a form is deleted it's taken to have been deleted by hand, unless a return said
 * otherwise, in milliseconds, since 0.40.0: the return's own mark reaches the bridge first.
 * @type {number}
 */
export const FORM_GONE_SETTLE = 2000;

/** A dish's outcomes, as the cookbook sends them, since 0.38.0. */
export const DISH_OUTCOMES = Object.freeze(["boon", "bane", "standard"]);

/** The most a dish's body holds, and its events carry, since 0.38.0. */
export const MOST_DISH_INGREDIENTS = 20;
export const MOST_DISH_CHANGES = 100;
export const MOST_DISH_TEXT = 200;
export const MOST_DISH_CHARACTERS = 200;
export const MOST_DISH_LIST = 100;

/** How many decided dishes go again after each hello, newest first, and how far back, in ms. */
export const MOST_DISH_RESENDS = 50;
export const DISH_DECISIONS_RESENT_FOR = 30 * 24 * 60 * 60 * 1000;

/**
 * What a player, or their Gamemaster, can have done here from the app with journal notes, since
 * module 0.34.0: a note or chapter added to a journal, changed, or a note deleted. Offered under any
 * system, with no switch of its own: it throws no dice.
 * @type {readonly string[]}
 */
export const NOTE_KINDS = Object.freeze(["note"]);

/** The journals notes are kept in, since 0.34.0: a character's own, and a party's. */
export const NOTE_BOOKS = Object.freeze(["personal", "party"]);

/** The most a note's title, body and a journal may hold, since 0.34.0 (round 0.34.0 §5.4). */
export const MOST_NOTE_TITLE = 200;
export const MOST_NOTE_BODY = 20_000;
export const MOST_NOTE_TEXT = 100_000;
export const MOST_ENTRIES = 300;
export const MOST_CHAPTERS = 50;
export const MOST_BOOK_TEXT = 1_000_000;
export const MOST_NOTES = 400;

/** The most companions a campaign's list holds, and a character's, since 0.36.0 (round 0.36.0 §2.1). */
export const MOST_COMPANIONS = 50;
export const MOST_COMPANIONS_EACH = 20;

/**
 * The kinds a companion's command is never, since 0.36.0: what an NPC has none of, what isn't asked,
 * and what edits it rather than acting, as charges spent by hand, or its favorites, which an NPC has
 * none of, or a dish, which no companion eats (round 0.36.0 §2.5), or a change to its effects, which
 * only a character's player makes (round 0.39.0 §1.1), or Wild Shape, which only a character uses, or a
 * spell slot, which an NPC's sheet changes in Foundry (round 0.42.1 §U.1), or since 0.42.1 a spell
 * prepared, which an NPC's sheet has prepared already, and what's its character's to do, as ending a
 * turn or taking one back, which the character's command does for the companion's turn too (round
 * 0.36.0 §2.8), or since 0.44.0 a plain roll of the dice tray, which is the character's player's and
 * names no one's sheet, or since 0.49.0 coins added or taken away, which are a character's own, or
 * since 0.58.0 charges restored, as charges spent are, and a summoning's creatures listed, which only
 * a character's player chooses. But not hit points, which since 0.44.0 a player sets for their
 * companion as they could on its sheet.
 */
export const COMPANION_UNTAKEN = Object.freeze([
  "inspiration", "hitDie", "hitDice", "spend", "restore", "spellSlot", "transfer", "remove", "favorite", "dish",
  "effect", "wildShape", "prepare", "note", "endTurn", "undoEndTurn", "plainRoll", "coins", "summonCreatures"
]);

/**
 * What a player can have made here from the app from a row of their sheet, since 0.36.0, offered
 * where `textDamage` is: an action's damage or healing on its own, with no attack or use, for the
 * Gamemaster to apply from dnd5e's card; and a spent recharge rolled.
 * @type {readonly string[]}
 */
export const ALONE_KINDS = Object.freeze(["itemDamage", "recharge"]);

/**
 * The kinds of a player's typed roll whose item's later rolls are asked of them, since 0.44.0: its
 * run (later-dice.mjs). A die of any typed roll's thrown again is asked too.
 * @type {readonly string[]}
 */
export const RUN_KINDS = Object.freeze([
  "attack", "use", "damage", "itemDamage", "formula", "textRoll", "textDamage", "recharge"
]);

/**
 * The answer to a dice ask, since 0.44.0, last among the kinds wherever its players are asked for
 * their later dice: not a roll of its own.
 * @type {readonly string[]}
 */
export const DICE_KINDS = Object.freeze(["dice"]);

/**
 * The most plans of damage on its own a row is sent beside its own, since 0.41.0: past it, none, and
 * the row's damage on its own is rolled as before, with nothing to choose.
 * @type {number}
 */
export const MOST_ALONE_CHOICES = 64;

/**
 * How a campaign's characters' companions enter initiative, as its Gamemaster chooses in Manage
 * Campaigns, since 0.36.0: each its own roll, or right after its character (round 0.36.0 §2.7).
 * @type {Readonly<{OWN: "own", AFTER: "after"}>}
 */
export const COMPANION_INITIATIVE = Object.freeze({ OWN: "own", AFTER: "after" });

/**
 * How far below its character's initiative a companion's is set to come right after it, since
 * 0.36.0: less than the hundredths dnd5e's Dexterity tiebreaker adds, so nothing dnd5e rolls falls
 * between them (round 0.36.0 §2.7).
 * @type {number}
 */
export const FOLLOW_GAP = 0.001;

/**
 * What a player can have done here from the app to a combat, since 0.36.0: end the current turn,
 * their character's or one of its companions', as Foundry's Next Turn does, and take back the one
 * they just ended. Offered wherever their rolls are made, as ending a concentration is: it throws no
 * dice (round 0.36.0 §2.8).
 * @type {readonly string[]}
 */
export const TURN_KINDS = Object.freeze(["endTurn", "undoEndTurn"]);

/**
 * The longest an end of a turn waits for a Midi-QOL use already on its way, which may hold the
 * Gamemaster's targets for its damage, before it ends the turn all the same, in milliseconds,
 * since 0.36.0 (round 0.36.0 §6.13).
 * @type {number}
 */
export const TURN_MIDI_WAIT = 10_000;

/**
 * How long after it ended a turn an End Turn from the app may be taken back, in milliseconds, since
 * 0.36.0: the app offers Undo for 8 seconds, and a command may wait half a minute to be fetched
 * (round 0.36.0 §6.14).
 * @type {number}
 */
export const TURN_UNDO_WITHIN = 60_000;

/** A note's id, as the app makes it and Foundry makes a page's: 16 letters and digits. */
export const NOTE_ID = /^[A-Za-z0-9]{16}$/;

/** The listener's notes format, `features.notes`, from which it's told who changed a journal in Foundry (`journal.changed`), since 0.35.0. */
export const NOTES_CHANGES = 2;

/** The listener's notes format from which it's sent Tidy 5e Sheets' journal (`journal.tidy`), since 0.44.0. */
export const NOTES_TIDY = 3;

/**
 * Tidy 5e Sheets' id, the scope of its flags: its Actions tab's sections, and since 0.44.0 the
 * journal it keeps on a character.
 * @type {string}
 */
export const TIDY = "tidy5e-sheet";

/** A Tidy journal entry's key in its flag, as the app takes one, since 0.44.0: Tidy makes 16 letters and digits. */
export const TIDY_ID = /^[A-Za-z0-9]{1,64}$/;

/**
 * The boxes of Tidy's Classic sheet's Journal tab, in its order, since 0.44.0: Persons of Interest,
 * Locations of Interest, Quests and Miscellaneous, each `{name, value}`, then Journal Entries,
 * `{value}`.
 * @type {readonly string[]}
 */
export const TIDY_CLASSIC = Object.freeze(["notes1", "notes2", "notes3", "notes4", "notes"]);

/** The most entries a character's Tidy journal is sent with, since 0.44.0: past it, it's withheld. */
export const MOST_TIDY_ENTRIES = 400;

/**
 * The options the module's own writes of journals and pages carry, since 0.35.0, so that the hooks
 * that hear them never take one for a change made in Foundry.
 * @type {Readonly<object>}
 */
export const OWN_WRITE = Object.freeze({ [MODULE_ID]: true });

/**
 * The most charges a player can spend at once from the app.
 * @type {number}
 */
export const MOST_SPENT = 999;

/**
 * What a spell slot's command does to one of the character's spell slots, since 0.42.1: spends one,
 * or restores one, as dnd5e's sheet's pips do.
 * @type {readonly string[]}
 */
export const SPELL_SLOT_OPS = Object.freeze(["spend", "restore"]);

/**
 * The most of an item, or of a coin, a player can move at once from the app.
 * @type {number}
 */
export const MOST_MOVED = 10_000_000;

/**
 * The most items, and the most kinds of coin, one move from the app names.
 * @type {number}
 */
export const MOST_MOVED_ITEMS = 10;

/**
 * The most characters one distribution shares a coin among.
 * @type {number}
 */
export const MOST_AMONG = 20;

/**
 * The roll option naming the player's roll a roll is made for, so that its dice can be the ones
 * the player rolled.
 * @type {string}
 */
export const ROLL_TAG = "sendingStone";

/**
 * The roll option marking a damage roll this module builds to plan or preview a player's damage
 * from the app, never posted, whose critical hit is made as dnd5e makes one, as the player's own
 * roll is, since 0.32.0.
 * @type {string}
 */
export const CRITICAL_AS_DND5E = "sendingStoneCritical";

/**
 * The key of a use's configuration marking, since 0.44.0, a check of what the use would spend,
 * worked out and thrown away, the module's own or Midi-QOL's of a use the module hands it until
 * dnd5e begins spending it: a dice cost dnd5e rolls for it is Foundry's computer dice, never asked
 * of anyone (dice-plan.mjs's `costCheck` and `checkedUntilSpent`).
 * @type {string}
 */
export const COST_CHECK = "sendingStoneCheck";

/**
 * The key of a use's configuration naming, since 0.44.0, the run whose spending dnd5e is working
 * out, from `dnd5e.preActivityConsumption` until `dnd5e.activityConsumption`: a dice cost it rolls
 * is asked as that run's (later-dice.mjs). dnd5e passes it on to a linked activity's spending.
 * @type {string}
 */
export const COST_SPENDING = "sendingStoneSpending";

/**
 * The key of a use's configuration saying, since 0.49.0, that dnd5e has begun spending it, from
 * `dnd5e.preActivityConsumption` until `dnd5e.activityConsumption`: a dice cost dnd5e rolls with it
 * is the use's own, never Midi-QOL's check of a reaction it looks for (dice-plan.mjs's
 * `isReactionLookup`). dnd5e passes it on to a linked activity's spending.
 * @type {string}
 */
export const COST_BEGUN = "sendingStoneBegun";

/**
 * The dice a player can roll in the app.
 * @type {ReadonlySet<number>}
 */
export const DIE_FACES = Object.freeze(new Set([4, 6, 8, 10, 12, 20, 100]));

/**
 * The dice a player can make a die of damage in the app, such as a versatile weapon's d10 for its
 * d8.
 * @type {ReadonlySet<number>}
 */
export const DAMAGE_FACES = Object.freeze(new Set([4, 6, 8, 10, 12]));

/**
 * The kinds of a player's roll that may send the dice their character's effects add to it, since
 * 0.42.0: the d20 rolls, a check, a saving throw, a death save, initiative and an attack.
 * @type {readonly string[]}
 */
export const EFFECT_DICE_KINDS = Object.freeze(["skill", "tool", "ability", "save", "death", "initiative", "attack"]);

/**
 * The most dice effects add that a character's sheet lists, and that a roll may send, since 0.42.0.
 * @type {number}
 */
export const MOST_EFFECT_DICE = 10;

/**
 * The name of the hook this module calls whenever delivery status changes. Called with the status
 * object.
 * @type {string}
 */
export const STATUS_HOOK = "sendingStone.status";

/**
 * The name of the hook called when the listener asks for a campaign's full state again, answering
 * an event for it with `{"resend": "hello"}`. Called with the campaign's id.
 * @type {string}
 */
export const HELLO_WANTED_HOOK = "sendingStone.helloWanted";

/**
 * The name of the hook called with what the listener does beyond taking events, as it answers a
 * campaign's hello or heartbeat: such as `{commands: true}`, or null when it says nothing. Called
 * with the campaign's id and that, and since 0.30.0 the type of the event answered.
 * @type {string}
 */
export const LISTENER_FEATURES_HOOK = "sendingStone.listenerFeatures";

/**
 * The name of the hook called when a campaign's bridge.hello is answered with a 2xx, for its
 * characters' sheets to follow it, each in a post of its own. Called with the campaign's id, and
 * since 0.30.0 the hello's envelope.
 * @type {string}
 */
export const HELLO_DELIVERED_HOOK = "sendingStone.helloDelivered";

/**
 * The name of the hook called when what the listener takes of a campaign's sheets changes, as an
 * answer says it: the slim format it expands, or the largest post it takes. Called with the
 * campaign's id.
 * @type {string}
 */
export const SHEET_TERMS_HOOK = "sendingStone.sheetTerms";

/**
 * The name of the hook called when an event is dropped: called with its envelope and
 * `{temporary}`, whether it was lost to failures that might not last, such as the app being
 * unreachable for a while, rather than refused.
 * @type {string}
 */
export const EVENT_DROPPED_HOOK = "sendingStone.eventDropped";

/**
 * The slim format of sheets this module sends to a listener that says it expands it, in its
 * answers' `features.slimSheets`: see sheet-slim.mjs.
 * @type {number}
 */
export const SLIM_SHEETS = 1;

/**
 * The largest post a listener takes, in bytes, until it says otherwise in its answers'
 * `features.maxBytes`: the least the protocol asks of one.
 * @type {number}
 */
export const DEFAULT_MAX_BYTES = 1_000_000;
