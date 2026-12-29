import {
  ALONE_KINDS, ATTACK_KINDS, CHARGE_KINDS, COMPANION_UNTAKEN, CONCENTRATION_KINDS, DICE_KINDS, ENCHANT_KINDS, EVENTS,
  MODULE_ID, PREPARE_KINDS, PROTOCOL_VERSION, ROLL_KINDS, SUMMON_KINDS, TURN_KINDS
} from "./constants.mjs";
import { canSend } from "./bridge-role.mjs";
import { describeCampaign, getCampaigns, manualDiceOn, prompting } from "./campaigns.mjs";
import { commandsUrl, getDestination, getSecret, parseDestination } from "./config.mjs";
import { noteFetched, noteFetchFailed, noteQuietEnded } from "./delivery-status.mjs";
import { runItemDamageCommand, runRechargeCommand } from "./command-alone.mjs";
import { runEndEnchantmentCommand } from "./command-enchant.mjs";
import { runEndConcentrationCommand } from "./command-concentration.mjs";
import { runInspirationCommand, runRestoreCommand, runSpellSlotCommand, runSpendCommand } from "./command-charges.mjs";
import { coinReader, coinsOn, noteCoinReader, runCoinsCommand } from "./command-coins.mjs";
import { favoriteReader, favoritesOn, noteFavoriteReader, runFavoriteCommand } from "./command-favorites.mjs";
import { dishesOn, dishInFlight, runDishCommand } from "./command-dishes.mjs";
import { effectReader, effectsOn, noteEffectReader, runEffectCommand } from "./command-effects.mjs";
import { hitPointReader, hitPointsOn, noteHitPointReader, runHitPointsCommand } from "./command-hit-points.mjs";
import { runPlainRollCommand } from "./command-plain.mjs";
import { runWildShapeCommand } from "./command-wildshape.mjs";
import { runSummonCreaturesCommand } from "./command-summon.mjs";
import { runPrepareCommand } from "./command-prepare.mjs";
import { runEndTurnCommand, runUndoTurnCommand } from "./command-turn.mjs";
import {
  noteRemovalReader, noteTransferReader, removalReader, removalsOn, runRemoveCommand, runTransferCommand,
  transferReader, transfersOn
} from "./command-transfers.mjs";
import { noteInFlight, runNoteCommand } from "./command-notes.mjs";
import { runDamageCommand, runUseCommand } from "./command-uses.mjs";
import { isId } from "./command-checks.mjs";
import { attacksUnavailable, errorText, failedResult, HIT_DICE_KINDS, runRollCommand } from "./command-rolls.mjs";
import { runAskCommand, runTextDamageCommand, runTextRollCommand, textKinds } from "./command-texts.mjs";
import {
  noteAloneReader, noteAnyAbilityReader, noteFeatureSlotReader, noteHeldAtReader, noteInFoundryReader,
  noteMoreTargetReader, noteSummonReader, noteTransformReader
} from "./character-sync.mjs";
import { gmRollOf } from "./chat-data.mjs";
import { healthReader, noteHealthReader } from "./creature-health.mjs";
import { noteCompanionReader } from "./creature-sync.mjs";
import { diceStatus } from "./dice-plan.mjs";
import { dishReader, noteDishReader } from "./dish-card.mjs";
import { noteSettingsReader } from "./foundry-settings.mjs";
import { noteGroupReader } from "./groups.mjs";
import { healthWanted } from "./health-sync.mjs";
import {
  answersDiceAsk, beginRun, checkAsks, diceAskFeatures, endRun, heldFor, noteDiceAskReader, runDiceAnswer
} from "./later-dice.mjs";
import { noteNotesReader, notesOn, notesReader } from "./journals.mjs";
import { answersMidiPrompt, midiPromptsOffered, noteMidiReader, noteOpen } from "./midi-prompts.mjs";
import { effectDiceSystem } from "./sheet-effect-dice.mjs";
import { checksOffered } from "./sheet-rolls.mjs";
import { noteTidyReader } from "./tidy-journal.mjs";
import { currentSession, DeliveryError, refusalError, send } from "./transport.mjs";
import { noteWildShapeReader, wildShapeOn, wildShapeReader } from "./wild-shape.mjs";

/**
 * Fetching what players ask the game to do from the Sending Stone app: their rolls, their attacks,
 * their spells and features, and what the links in their descriptions do.
 *
 * The app can't reach the Gamemaster's browser, so the bridge fetches from it instead, for each
 * campaign that lets its players roll from the app. While a player has their table open, the app
 * holds each fetch open until a roll comes, so it reaches the game at once; otherwise it answers
 * at once, saying how long to wait before fetching again. Only an app that says, in its answer to
 * a campaign's hello or heartbeat, that it has commands is fetched from: an older one would refuse
 * the fetch in a way a browser can't tell from the app being unreachable.
 *
 * A fetch the app refuses as the campaign is set up, as for a wrong secret or one it couldn't
 * read, isn't made again until the settings change or the campaign's hello is sent; one that may
 * work later, as with the app unreachable, is, after a while. Since 0.23.0 the Gamemaster is told
 * of either, as delivery-status.mjs tells them of a post's failure.
 *
 * Since 0.50.0, while nobody is in a campaign's app, as its answers say (`quiet`), it is looked at
 * about every 20 seconds, a look asking whether there is anything to fetch, and fetched in full at
 * least every five minutes: never in the two minutes after its hello is answered, nor while a
 * command is being made here, nor after an answer that says nothing of quiet; and the fetch after a
 * failed one, its back-off waited, is in full, quiet again once an answer says so.
 */

/**
 * How long a fetch may take before it is given up on, in milliseconds: longer than the app holds
 * one open.
 * @type {number}
 */
const FETCH_TIMEOUT = 35_000;

/**
 * How long to wait before fetching again after each failure in a row, in milliseconds.
 * @type {number[]}
 */
const BACKOFF = [2_000, 4_000, 8_000, 16_000, 32_000, 60_000];

/**
 * The longest wait the app may ask for, in milliseconds.
 * @type {number}
 */
const MAX_WAIT = 300_000;

/**
 * How long a roll may take to make before the app is told it took too long, in milliseconds. A
 * module may stop it to ask the Gamemaster something, as Midi-QOL can for an optional bonus.
 * @type {number}
 */
const WATCHDOG = 60_000;

/**
 * How often a roll whose run waits on a dice ask looks again whether it still waits, in
 * milliseconds, since 0.44.0: its watchdog doesn't count the time its asks waited.
 * @type {number}
 */
const HELD_CHECK = 1_000;

/**
 * Since 0.50.0, how long after a campaign's fetching starts, or its hello is answered, it keeps its
 * usual pace whatever the app says of quiet, in milliseconds.
 * @type {number}
 */
const QUIET_AFTER = 120_000;

/**
 * Since 0.50.0, while quiet, the longest between two full fetches, in milliseconds, so that a note
 * handed over and never answered is handed over again.
 * @type {number}
 */
const FULL_EVERY = 300_000;

/**
 * How many of the latest commands are remembered, so that one fetched twice is made once.
 * @type {number}
 */
const REMEMBERED = 200;

/**
 * The campaigns the app said it has commands for, in its last answer to their hello or heartbeat.
 * @type {Set<string>}
 */
const offered = new Set();

/**
 * Since 0.50.0, the campaigns whose app said, in its last answer to their hello or heartbeat, that it
 * answers fetches quietly while nobody is in it: `quiet` of 1 or more.
 * @type {Set<string>}
 */
const quietReaders = new Set();

/**
 * Since 0.53.0, the campaigns whose app said, in its last answer to their hello or heartbeat, that
 * it reads every message a Gamemaster's command makes, up to MOST_MESSAGES_KEPT: `gmRollMessages`
 * of 1 or more.
 * @type {Set<string>}
 */
const messageReaders = new Set();

/**
 * Campaigns whose fetch the app refused, as for a wrong secret, until the settings change.
 * @type {Set<string>}
 */
const refused = new Set();

/**
 * The reasons a fetch fails for that may not last, after which it's made again, after a while.
 * @type {Set<string>}
 */
const PASSING = new Set(["unreachable", "timeout", "unavailable", "rateLimited"]);

/**
 * Each campaign's poller, while it runs, by campaign id.
 * @type {Map<string, Poller>}
 */
const pollers = new Map();

/**
 * The ids of the latest commands taken, oldest first.
 * @type {string[]}
 */
const taken = [];

/**
 * The latest roll of each character, which its next roll waits for, by actor id; since 0.31.0 a
 * move of items and coins too, under each of its ends, a party's among them.
 * @type {Map<string, Promise<void>>}
 */
const queues = new Map();

/**
 * The most chat messages a Gamemaster's roll's result lists to an app that doesn't say it reads
 * more, as one before v0.53.0, which drops a longer list whole.
 * @type {number}
 */
const MOST_MESSAGES = 20;

/**
 * The most chat messages kept and listed for one of the Gamemaster's commands, since 0.53.0, to an
 * app that reads them (`gmRollMessages` 1): a hand-out to MOST_AMONG (20) characters and parties,
 * one each, and the Gamemasters' own; any made after are left out. It is the protocol's number, so
 * it doesn't follow MOST_AMONG: a longer hand-out needs a new format.
 * @type {number}
 */
const MOST_MESSAGES_KEPT = 21;

/**
 * The chat messages each of the Gamemaster's rolls being made has made, by the roll's id, in the
 * order made: the messages flagged as theirs that this client created for it, or marked for it.
 * @type {Map<string, string[]>}
 */
const made = new Map();

/* -------------------------------------------- */

/**
 * What a campaign tells the app of its players' rolls in its hello: whether they're made here,
 * which, and if not, why not. A hit die, and several spent at once, are among them once the
 * self-test has shown a hit die takes the player's die. Attacks, the uses of spells and features,
 * and their damage are among them when the Gamemaster lets the campaign's players attack and cast
 * from the app too, and they can be made here, and ending an enchantment of theirs with them; and
 * then that an area attack is made at the targets they pick. The links in their descriptions are
 * among them too: a description's own roll, asking the table for a save, where dnd5e's card for it
 * can be made, and a description's damage or healing, where players may attack and damage takes
 * their dice. Where their damage is, an attack's or a description's, whether players may change it
 * in the app, as the self-test found. Whether its players are asked in the app for the saves the
 * game asks of them. And whether a check their check activities call for, such as Fast Hands'
 * Sleight of Hand, may be rolled for the activity, against its DC, under dnd5e 5.x, where check
 * activities are made here. And, from module 0.21.0, that more dice and another die change only a
 * die the damage adds, never one it takes away, which previews mark (`signedDice`); from 0.22.0,
 * that a use may be made at its user, `self`, beside those picked, wherever uses are made
 * (`selfTargets`); and from 0.23.0, that a command may say it's the Gamemaster's, `by`, made as
 * the character's and marked as theirs, wherever rolls are made (`gmRolls`); from 0.25.0, that
 * the result of such a command lists the chat messages it made (`gmRollMessages`), so that only
 * those are taken as the Gamemaster's; from 0.26.0, whether its players may enter their own dice
 * results in the app, with Manual Dice (`manualDice`), as from 0.32.0 each character's player
 * may where its own `manualDice` says so too; from
 * 0.27.0, whether the saves Midi-QOL asks of them are asked in the app too (`midiPrompts`); and
 * from 0.29.0, among the kinds, ending a concentration of theirs, wherever their rolls are made,
 * and spending their charges directly and using or gaining Heroic Inspiration, wherever the
 * Gamemaster lets them attack and cast from the app, whether or not those can be made here now,
 * as neither throws dice or goes through Midi-QOL. Since 0.36.0, among the kinds, an action's damage
 * or healing on its own and a spent recharge rolled, where players may attack and damage takes
 * their dice, as a description's damage is offered, under dnd5e 5.x and 6, Midi-QOL or not; and
 * that players may change damage there too; and ending the current turn, their character's or one
 * of its companions', wherever their rolls are made, as ending a concentration is. And from 0.41.0,
 * that damage on its own may name its level, attack mode and ammunition and spend what it uses
 * (`aloneChoices`), wherever it's offered; and that companions' saves are asked of an app that reads
 * them (`companionPrompts`), wherever its players are asked for theirs. And from 0.42.0, whether a
 * typed roll's effects' dice are its player's (`effectDice`), under dnd5e 5, and whether its rerolls
 * may be (`keptRerolls`): each wherever its players may type in their dice and its self-test passed.
 * And since 0.42.1, among the kinds right after the charges and wherever they are, one of their
 * spells prepared or unprepared, which throws no dice either. And since 0.44.0, right after a
 * utility's roll and wherever it is, a plain roll of the app's dice tray; and, last,
 * whether its players typing in their dice are asked for the dice the game rolls later
 * (`diceAsks`), under dnd5e 5 wherever they type them and the self-test passed, and if not, why not
 * (`diceAsksReason`); with it, the answer to such an ask, `"dice"`, last among the kinds. And
 * since 0.52.0 `anyAbility`, true whatever the rolls, as descriptions and request cards carry
 * checks whatever they are: checks on any ability the game has are sent to an app that answers
 * `anyAbility` 1 or later. And since 0.54.0, last, `summons`, true whatever the rolls: a summon
 * activity is cast from the app, its creature placed by the Gamemaster from its card, by an app
 * that answers `summons` 1 or later, whose sheets carry them. And since 0.56.0, last,
 * `moreTargets`, wherever `"use"` is among the kinds: a use or an area attack is made at more
 * targets than its count, from an app that answers `moreTargets` 1 or later, but where Midi-QOL
 * would refuse them, and that app's sheets mark the uses Midi holds to their count. And since 0.58.0,
 * right after `"endEnchantment"` and wherever it is, `"summonCreatures"`: the creatures a summoning by
 * Challenge Rating may summon listed, for an app that answers `summons` 2 or later, whose sheets mark
 * such a summoning `choosable`. And since 0.59.0 `transforms`, always true, as `summons` is: a
 * transformation with a choice is cast from the app, its creature listed by `"summonCreatures"`, for
 * an app that answers `transforms` 1 or later. And since 0.61.0 `gmCreatures`, always true, as
 * `transforms` is: the creatures of a summoning or transformation by Challenge Rating are listed for
 * the Gamemaster's seat too, and the creature chosen there taken. And since 0.61.0 `asIsTargets`,
 * always true, as `transforms` is: a use finished in Foundry takes the player's targets, and `self`,
 * as any use does. And since 0.61.0 `areaCheck`, always true: an area use's card from the app gets
 * Place area for the Gamemaster. And since 0.64.0, last, `heldUses`, always true, as `transforms`
 * is: an attack or a use may say, with `held`, that it counts on its spell being held.
 * @param {Campaign} campaign
 * @returns {{enabled: boolean, kinds: string[], reason: string|null, modifiers: boolean,
 *   areaAttacks: boolean, prompts: boolean, activityChecks: boolean, signedDice: boolean,
 *   selfTargets: boolean, gmRolls: boolean, gmRollMessages: boolean, manualDice: boolean,
 *   midiPrompts: boolean, aloneChoices: boolean, companionPrompts: boolean, effectDice: boolean,
 *   keptRerolls: boolean, diceAsks: boolean, diceAsksReason: string|null, anyAbility: boolean,
 *   summons: boolean, moreTargets: boolean, transforms: boolean, gmCreatures: boolean,
 *   asIsTargets: boolean, areaCheck: boolean, heldUses: boolean}}
 */
export function rollFeatures(campaign) {
  const asks = diceAskFeatures(campaign);
  const off = {
    enabled: false, kinds: [], modifiers: false, areaAttacks: false, prompts: false, activityChecks: false,
    signedDice: false, selfTargets: false, gmRolls: false, gmRollMessages: false, manualDice: false,
    midiPrompts: false, aloneChoices: false, companionPrompts: false, effectDice: false, keptRerolls: false,
    diceAsks: false, diceAsksReason: asks.diceAsksReason, anyAbility: true, summons: true, moreTargets: false,
    transforms: true, gmCreatures: true, asIsTargets: true, areaCheck: true, heldUses: true
  };
  if ( !campaign.rolls ) return { ...off, reason: "off" };
  if ( !diceStatus.ready ) return { ...off, reason: diceStatus.reason };
  const attacks = campaign.attacks && !attacksUnavailable();
  const texts = textKinds(campaign);
  const alone = campaign.attacks && diceStatus.attacks;
  return {
    enabled: true,
    kinds: [
      ...ROLL_KINDS.filter(kind => !HIT_DICE_KINDS.includes(kind) || diceStatus.hitDice),
      ...CONCENTRATION_KINDS,
      ...TURN_KINDS,
      ...(attacks ? [...ATTACK_KINDS, ...ENCHANT_KINDS, ...SUMMON_KINDS] : []),
      ...(campaign.attacks ? [...CHARGE_KINDS, ...PREPARE_KINDS] : []),
      ...texts,
      ...(alone ? ALONE_KINDS : []),
      ...(asks.diceAsks ? DICE_KINDS : [])
    ],
    reason: null,
    modifiers: (attacks || texts.includes("textDamage") || alone) && diceStatus.modifiers,
    areaAttacks: attacks,
    prompts: prompting(campaign),
    activityChecks: checksOffered(),
    signedDice: true,
    selfTargets: attacks,
    gmRolls: true,
    gmRollMessages: true,
    manualDice: manualDiceOn(campaign),
    midiPrompts: midiPromptsOffered(campaign),
    aloneChoices: alone === true,
    companionPrompts: prompting(campaign),
    effectDice: manualDiceOn(campaign) && diceStatus.effectDice && effectDiceSystem(),
    keptRerolls: manualDiceOn(campaign) && diceStatus.keptRerolls,
    diceAsks: asks.diceAsks,
    diceAsksReason: asks.diceAsksReason,
    anyAbility: true,
    summons: true,
    moreTargets: attacks,
    transforms: true,
    gmCreatures: true,
    asIsTargets: true,
    areaCheck: true,
    heldUses: true
  };
}

/**
 * What a campaign's hello says of its companions' rolls, `features.companions`: the kinds a
 * companion's command may be, as the campaign takes them now, those of its rolls but what an NPC
 * has none of, what isn't asked and what edits it; none where its rolls are off. And since the
 * Gamemaster chooses it per campaign, how its companions enter initiative, whether or not its rolls
 * are made here: each its own roll, or right after its character (creature-initiative.mjs). And
 * since 0.51.0 `away`, that it lists companions on every scene, each saying whether it's away, to
 * an app that answers `companions` 3 (creatures.mjs); and since 0.54.0 `constant`, that it lists the
 * Gamemaster's constant companions to an app that answers 4.
 * @param {Campaign} campaign
 * @returns {{kinds: string[], initiative: string, away: boolean, constant: boolean}}
 */
export function companionFeatures(campaign) {
  return {
    kinds: rollFeatures(campaign).kinds.filter(kind => !COMPANION_UNTAKEN.includes(kind)),
    initiative: campaign.companionInitiative,
    away: true,
    constant: true
  };
}

/**
 * Register the hooks that note which chat messages the Gamemaster's rolls make.
 * @returns {void}
 */
export function registerCommandHooks() {
  Hooks.on("createChatMessage", (message, _options, userId) => noteMessageMade(message, userId));
  // dnd5e 5.3's message of a death save's outcome is marked as the Gamemaster's once made.
  Hooks.on("updateChatMessage", (message, changed, _options, userId) => {
    if ( changed?.flags?.[MODULE_ID] ) noteMessageMade(message, userId);
  });
}

/**
 * Note what the app said it does beyond taking events, answering a campaign's hello or heartbeat:
 * since 0.27.0, whether it reads Midi-QOL's prompts too; and since 0.30.0, whether it reads groups
 * and what the world's settings are, each of which is sent at once where it starts to in a
 * heartbeat's answer; and since 0.31.0, whether it takes moves of items and coins, for which it's
 * fetched from even while its players' rolls aren't made here; and since 0.33.0, whether it takes
 * removals of characters' items, for which it's fetched from even while its players' rolls and
 * moves aren't made here; and since 0.34.0, whether it takes journal notes, for which it's fetched
 * from under any system, and which are sent at once where it starts to in a heartbeat's answer; and
 * since 0.36.0, whether it reads companions, which are sent at once where it starts to in a
 * heartbeat's answer; and since 0.37.0, whether it takes favorites added and removed, for which it's
 * fetched from under dnd5e, wherever its app takes them, with everything else off; and since 0.38.0,
 * whether it takes dishes from the Magical Recipe Book, for which it's fetched from where the
 * campaign's Gamemaster takes them, under dnd5e 5, with everything else off, and to which the
 * campaign's decided dishes are sent at once where it starts to in a heartbeat's answer; and since
 * 0.39.0, whether it takes a player's own effects turned off, on and deleted, for which it's fetched
 * from where the campaign's Gamemaster lets its players, under dnd5e, with everything else off; and
 * since 0.40.0, whether it takes Wild Shape, for which it's fetched from where the campaign's
 * Gamemaster lets its players, under dnd5e, with everything else off, and to which the campaign's
 * sheets are sent again where it starts or stops in a heartbeat's answer; and since 0.41.0, whether it
 * reads damage on its own's choices, `aloneChoices`, to which the campaign's sheets, its companions'
 * too, are sent again where it starts or stops in a heartbeat's answer, and whether it reads what the
 * game asks of companions, `companions` 2, to which their open prompts are sent again where it first
 * says so (creature-sync.mjs); and since 0.44.0, whether it takes hit points set, for which it's
 * fetched from where the campaign's Gamemaster lets its players, under dnd5e, with everything else
 * off; and whether it reads Tidy 5e Sheets' journal, `notes` 3, which is sent at once
 * where it starts to in a heartbeat's answer (tidy-journal.mjs), and whether it reads dice asks,
 * `diceAsks`, the dice the game rolls later asked of a player typing theirs; and since 0.49.0,
 * whether it takes coins added and taken away, for which it's fetched from where the campaign's
 * Gamemaster lets its players, under dnd5e, with everything else off; and since 0.50.0, whether it
 * reads how hurt other creatures are, `health`, to which its combats are sent again where it first
 * says so (health-sync.mjs), and whether it answers fetches quietly while nobody is in it, `quiet`;
 * and since 0.52.0, whether it reads checks on any ability the game has, `anyAbility`, to which the
 * campaign's sheets, its companions' too, are sent again where it starts or stops in a heartbeat's
 * answer (character-sync.mjs); since 0.53.0 whether it reads every message a Gamemaster's
 * command makes, `gmRollMessages`; and since 0.54.0 whether it reads summon activities, `summons`,
 * to which the campaign's sheets, its companions' too, are sent again where it starts or stops in a
 * heartbeat's answer (character-sync.mjs); and since 0.56.0 whether it sends a use more targets
 * than its count and reads which counts the game holds, `moreTargets` (target-counts.mjs), to which
 * the campaign's sheets, its companions' too, are sent again where it starts or stops in a
 * heartbeat's answer; and since 0.59.0 whether it reads the spell slot a feature spends and sends a
 * higher one, `featureSlots` (feature-slots.mjs), and whether it reads transformations with a choice,
 * `transforms` (sheet-transform.mjs), to which they're sent again alike; and since 0.61.0 whether it
 * reads the level a held spell's later parts are used at, `heldAt` (held-at.mjs), read after
 * `inFoundry`, to which they're sent again alike, and whether it reads, at `featureSlots` 2, a slot
 * a feature gives back, sent again where the number changes. A hello's
 * answer wakes the campaign's fetching, which may be waiting as an answer given before the hello
 * was taken asked; since 0.50.0 it fetches in full at its usual pace again, for two minutes at
 * least.
 * @param {string} campaignId
 * @param {object|null} features   Such as `{commands: true}`; null when it said nothing.
 * @param {string} [type]          The event answered, a hello or a heartbeat.
 * @returns {void}
 */
export function noteListenerFeatures(campaignId, features, type) {
  if ( features?.commands === true ) offered.add(campaignId);
  else offered.delete(campaignId);
  noteMidiReader(campaignId, features);
  noteGroupReader(campaignId, features, type);
  noteSettingsReader(campaignId, features, type);
  noteTransferReader(campaignId, features);
  noteRemovalReader(campaignId, features);
  noteFavoriteReader(campaignId, features);
  noteDishReader(campaignId, features, type);
  noteEffectReader(campaignId, features);
  noteWildShapeReader(campaignId, features, type);
  noteHitPointReader(campaignId, features);
  noteCoinReader(campaignId, features);
  noteAloneReader(campaignId, features, type);
  noteAnyAbilityReader(campaignId, features, type);
  noteSummonReader(campaignId, features, type);
  noteMoreTargetReader(campaignId, features, type);
  noteInFoundryReader(campaignId, features, type);
  noteHeldAtReader(campaignId, features, type);
  noteFeatureSlotReader(campaignId, features, type);
  noteTransformReader(campaignId, features, type);
  noteNotesReader(campaignId, features, type);
  noteTidyReader(campaignId, features, type);
  noteCompanionReader(campaignId, features, type);
  noteDiceAskReader(campaignId, features);
  // The hello this answers, or the combats told before, were described without health.
  const healthWas = healthReader(campaignId);
  noteHealthReader(campaignId, features);
  if ( !healthWas && healthReader(campaignId) ) healthWanted(campaignId);
  noteQuietReader(campaignId, features);
  noteGmRollMessageReader(campaignId, features);
  syncPollers();
  if ( type === EVENTS.HELLO ) pollers.get(campaignId)?.rouse();
}

/**
 * Fetch for each campaign that lets its players roll from the app, or since 0.31.0 move items and
 * coins from it, or since 0.33.0 remove their characters' items, under dnd5e, wherever its app
 * takes them, or since 0.34.0 keep journal notes, under any system, wherever its app takes them, or
 * since 0.37.0 add and remove their characters' favorites, under dnd5e, wherever its app takes them,
 * or since 0.38.0 take their dishes from the Magical Recipe Book, where its Gamemaster takes them,
 * under dnd5e 5, wherever its app takes them, or since 0.39.0 change their own effects, where its
 * Gamemaster lets them, under dnd5e, wherever its app takes them, or since 0.40.0 use Wild Shape, where
 * its Gamemaster lets them, under dnd5e, wherever its app takes it, or since 0.44.0 set their hit
 * points, where its Gamemaster lets them, under dnd5e, wherever its app takes them, or since 0.49.0
 * add and take away their coins, where its Gamemaster lets them, under dnd5e, wherever its app takes
 * them, and that the app has commands for, while this client is the bridge; and for no other.
 * @param {object} [options]
 * @param {boolean} [options.retry]   Try again the campaigns whose fetch the app refused, as after
 *                                    a change to the settings.
 * @returns {void}
 */
export function syncPollers({ retry=false }={}) {
  if ( retry ) refused.clear();
  const wanted = new Set();
  if ( canSend() ) {
    for ( const campaign of getCampaigns() ) {
      if ( fetchesFor(campaign) && offered.has(campaign.id) && !refused.has(campaign.id) ) wanted.add(campaign.id);
    }
  }
  for ( const [id, poller] of pollers ) {
    if ( !wanted.has(id) ) poller.stop();
  }
  for ( const id of wanted ) {
    if ( !pollers.has(id) ) new Poller(id).start();
  }
}

/**
 * Is anything fetched for a campaign: its players' rolls, made here once the self-test has passed;
 * or since 0.31.0, their moves of items and coins, where they may make them and its app takes them,
 * whether or not their rolls are made here; or since 0.33.0 removals of their items, under dnd5e,
 * wherever its app takes them, with rolls and moves off too; or since 0.34.0 journal notes, under
 * any system, wherever its app takes them; or since 0.37.0 favorites added and removed, under dnd5e,
 * wherever its app takes them, with rolls, moves, removals and notes off too; or since 0.38.0 dishes
 * from the Magical Recipe Book, by the campaign's own switch, under dnd5e 5, wherever its app takes
 * them, with rolls, moves, removals, notes and favorites off too; or since 0.39.0 a player's own effects
 * turned off, on and deleted, by the campaign's own switch, under dnd5e, wherever its app takes them,
 * with everything else off too; or since 0.40.0 Wild Shape, by the campaign's own switch, under dnd5e,
 * wherever its app takes it, with everything else off too; or since 0.44.0 hit points set, by the
 * campaign's own switch, on until turned off, under dnd5e, wherever its app takes them, with
 * everything else off too; or since 0.49.0 coins added and taken away, by the campaign's own switch,
 * on until turned off, under dnd5e, wherever its app takes them, with everything else off too. A
 * roll fetched while only moves, removals, notes, favorites, dishes, effects, Wild Shape, hit points
 * or coins are is refused as one fetched while rolls are off.
 * @param {Campaign} campaign
 * @returns {boolean}
 */
function fetchesFor(campaign) {
  return (campaign.rolls && diceStatus.ready) || (transfersOn(campaign) && transferReader(campaign.id))
    || (removalsOn() && removalReader(campaign.id)) || (notesOn() && notesReader(campaign.id))
    || (favoritesOn() && favoriteReader(campaign.id)) || (dishesOn(campaign) && dishReader(campaign.id))
    || (effectsOn(campaign) && effectReader(campaign.id)) || (wildShapeOn(campaign) && wildShapeReader(campaign.id))
    || (hitPointsOn(campaign) && hitPointReader(campaign.id))
    || (coinsOn(campaign) && coinReader(campaign.id));
}

/**
 * Did the app say, in its last answer to a campaign's hello or heartbeat, that it has commands for
 * it? Since 0.31.0, for Manage Campaigns to say so where it has them but takes no moves.
 * @param {string} campaignId
 * @returns {boolean}
 */
export function commandsOffered(campaignId) {
  return offered.has(campaignId);
}

/**
 * Note whether a campaign's app answers fetches quietly while nobody is in it, since 0.50.0:
 * `features.quiet`, 1 or later. One that says nothing of it, as an older or rolled back app, is
 * fetched from as before.
 * @param {string} campaignId
 * @param {object|null} features
 * @returns {void}
 */
function noteQuietReader(campaignId, features) {
  const format = features?.quiet;
  if ( Number.isInteger(format) && (format >= 1) ) quietReaders.add(campaignId);
  else quietReaders.delete(campaignId);
}

/**
 * Note whether a campaign's app reads every message a Gamemaster's command makes, up to
 * MOST_MESSAGES_KEPT, since 0.53.0: `features.gmRollMessages`, 1 or later. One that says nothing of
 * it, as an older or rolled back app, is listed the first MOST_MESSAGES alone.
 * @param {string} campaignId
 * @param {object|null} features
 * @returns {void}
 */
function noteGmRollMessageReader(campaignId, features) {
  const format = features?.gmRollMessages;
  if ( Number.isInteger(format) && (format >= 1) ) messageReaders.add(campaignId);
  else messageReaders.delete(campaignId);
}

/**
 * Does a campaign's app read every message a Gamemaster's command makes, up to MOST_MESSAGES_KEPT?
 * @param {string} campaignId
 * @returns {boolean}
 */
function gmRollMessageReader(campaignId) {
  return messageReaders.has(campaignId);
}

/**
 * Does a campaign's app answer fetches quietly while nobody is in it?
 * @param {string} campaignId
 * @returns {boolean}
 */
function quietReader(campaignId) {
  return quietReaders.has(campaignId);
}

/**
 * Stop fetching, as when this client is no longer the bridge.
 * @returns {void}
 */
export function stopPollers() {
  for ( const poller of pollers.values() ) poller.stop();
}

/**
 * Does a fetch that failed for this reason stop fetching for its campaign? Every refusal does
 * that isn't retried, until the settings change or its hello is sent: as it's set up, the next
 * fetch would be refused too.
 * @param {string} reason   One of delivery-status.mjs's REASONS.
 * @returns {boolean}
 */
export function stopsFetching(reason) {
  return !PASSING.has(reason);
}

/* -------------------------------------------- */

/**
 * Fetches one campaign's commands from the app, one fetch after another, until stopped.
 */
class Poller {
  /**
   * @param {string} campaignId
   */
  constructor(campaignId) {
    this.campaignId = campaignId;
    this.stopped = false;

    /**
     * Gives up the fetch under way.
     * @type {AbortController|null}
     */
    this.controller = null;

    /**
     * Ends the wait under way.
     * @type {(() => void)|null}
     */
    this.wake = null;

    /**
     * Since 0.50.0, the `quiet` of the last answer, in milliseconds: 0 where it said none, handed
     * anything over, or the fetch failed.
     * @type {number}
     */
    this.quiet = 0;

    /**
     * Since 0.50.0, when fetching started, or the campaign's hello was last answered.
     * @type {number}
     */
    this.since = Date.now();

    /**
     * Since 0.50.0, when the last full fetch was answered; 0 before the first.
     * @type {number}
     */
    this.fullAt = 0;
  }

  /** @returns {void} */
  start() {
    pollers.set(this.campaignId, this);
    void this.#run();
  }

  /**
   * Stop fetching; since 0.50.0 the settings window says nothing of quiet fetches no longer made.
   * @returns {void}
   */
  stop() {
    this.stopped = true;
    this.controller?.abort();
    this.wake?.();
    if ( pollers.get(this.campaignId) !== this ) return;
    pollers.delete(this.campaignId);
    noteQuietEnded(this.campaignId);
  }

  /**
   * Since 0.50.0, fetch in full at the usual pace again, at once and for two minutes at least: the
   * campaign's hello has been answered.
   * @returns {void}
   */
  rouse() {
    this.quiet = 0;
    this.since = Date.now();
    noteQuietEnded(this.campaignId);
    this.wake?.();
  }

  /**
   * Since 0.50.0, is the campaign fetched quietly now? Where its app said, in its last answer, that
   * nobody is in it, says it answers quietly, two minutes after its hello was answered, while no
   * command is being made here.
   * @returns {boolean}
   */
  #quietNow() {
    return (this.quiet > 0) && quietReader(this.campaignId) && ((Date.now() - this.since) >= QUIET_AFTER)
      && !isMakingCommands();
  }

  /**
   * Fetch until stopped, waiting as the app asks, and longer after each failure in a row; since
   * 0.50.0, while quiet, as its answer's `quiet` asks.
   * @returns {Promise<void>}
   */
  async #run() {
    let failures = 0;
    while ( !this.stopped ) {
      const campaign = getCampaigns().find(({ id }) => id === this.campaignId);
      if ( !campaign || !fetchesFor(campaign) || !canSend() ) break;
      let answer;
      try {
        answer = await this.#fetch(campaign);
        failures = 0;
        if ( !answer.looked ) this.fullAt = Date.now();
        // Never quiet after a hand-over: whoever sent it may send more.
        this.quiet = answer.commands.length ? 0 : answer.quiet;
        noteFetched(campaign.id, { quiet: this.#quietNow() ? this.quiet : 0 });
      } catch (err) {
        if ( this.stopped ) break;
        failures++;
        // The first fetch after any failure is a full one.
        this.quiet = 0;
        // The app won't take this campaign's fetch as it's set up: not until the settings change.
        const stop = stopsFetching(err?.reason);
        noteFetchFailed(campaign, err, { stopped: stop, failures });
        if ( stop ) {
          console.warn(`${MODULE_ID} | The app refused to send ${campaign.title}'s rolls: ${err?.message ?? err}`);
          refused.add(this.campaignId);
          break;
        }
        await this.#pause(BACKOFF[Math.min(failures - 1, BACKOFF.length - 1)]);
        continue;
      }
      // Which of its characters the app has open decides whether Midi-QOL's saves wait on it.
      noteOpen(this.campaignId, answer.open);
      // Since 0.44.0, so do the dice asked of a player typing theirs.
      checkAsks();
      // The Gamemaster may have changed the campaign while the fetch was held open: its commands are
      // made as it now is.
      const current = getCampaigns().find(({ id }) => id === this.campaignId) ?? campaign;
      for ( const command of answer.commands ) take(command, current);
      const pause = this.#quietNow() ? this.quiet : answer.wait;
      if ( pause > 0 ) await this.#pause(Math.min(pause, MAX_WAIT));
    }
    this.stop();
  }

  /**
   * Fetch the campaign's commands once, and since 0.27.0 which of its characters the app has open,
   * `open`, as it lists them; none where it lists none, as an older app. Since 0.50.0, to an app that
   * answers quietly, the fetch says whether it is a quiet look, `quiet`, which it is while the
   * campaign is fetched quietly but for a full fetch at least every five minutes; and what's
   * returned says how long its answer asked to wait while nobody is in the app, `quiet`, 0 where it
   * asked nothing or the app doesn't answer quietly, and whether it was a look, `looked`.
   * @param {Campaign} campaign
   * @returns {Promise<{commands: object[], wait: number, quiet: number, open: unknown, looked: boolean}>}
   * @throws {DeliveryError}   Saying why, as a post's does.
   */
  async #fetch(campaign) {
    const reads = quietReader(this.campaignId);
    const looked = reads && this.#quietNow() && ((Date.now() - this.fullAt) < FULL_EVERY);
    const destination = parseDestination(getDestination());
    const network = (key, reason, cause) => new DeliveryError(game.i18n.localize(`SENDINGSTONE.Error.${key}`), {
      retryable: true, reason, cause
    });
    if ( !destination ) throw network("InvalidDestination", "unreachable");
    const headers = { "Content-Type": "application/json" };
    const secret = getSecret(campaign.id);
    if ( secret ) headers.Authorization = `Bearer ${secret}`;

    const controller = new AbortController();
    this.controller = controller;
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
    try {
      let response;
      try {
        response = await fetch(commandsUrl(destination), {
          method: "POST",
          headers,
          body: JSON.stringify({
            protocol: PROTOCOL_VERSION,
            session: currentSession(),
            campaign: describeCampaign(campaign),
            ...(reads ? { quiet: looked } : {})
          }),
          mode: "cors",
          credentials: "omit",
          cache: "no-store",
          signal: controller.signal
        });
      } catch (err) {
        // Given up on after 35 seconds, unless it was stopped, which is no failure.
        const timeout = ["AbortError", "TimeoutError"].includes(err?.name);
        throw network(timeout ? "Timeout" : "Network", timeout ? "timeout" : "unreachable", err);
      }
      if ( !response.ok ) throw await refusalError(response, { secret });
      let answer;
      try {
        answer = await response.json();
      } catch (err) {
        // Something other than the app answered, as at a wrong address.
        throw network("Network", "unreachable", err);
      }
      const commands = Array.isArray(answer?.commands) ? answer.commands : [];
      return {
        commands: commands.filter(command => command && (typeof command === "object")),
        wait: Number.isFinite(answer?.wait) ? answer.wait : 0,
        quiet: (reads && Number.isFinite(answer?.quiet) && (answer.quiet > 0)) ? answer.quiet : 0,
        open: answer?.open,
        looked
      };
    } finally {
      clearTimeout(timer);
      if ( this.controller === controller ) this.controller = null;
    }
  }

  /**
   * Wait this long, or until stopped.
   * @param {number} ms
   * @returns {Promise<void>}
   */
  #pause(ms) {
    return new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        if ( this.wake === done ) this.wake = null;
        resolve();
      };
      const timer = setTimeout(done, ms);
      this.wake = done;
    });
  }
}

/* -------------------------------------------- */

/**
 * Take a command to make: once, however often it's fetched, and after the same character's
 * earlier rolls, in the order they were made. An answer to a save Midi-QOL asked is made at once:
 * Midi waits on it, perhaps inside one of those earlier rolls, as a player's spell from the app
 * that asks them for a save. Since 0.31.0 a move of items and coins waits for the rolls of both its
 * ends too, as a potion drunk at the moment it's given, and their next rolls wait for it; since
 * 0.32.0 a distribution for every character it shares among, and theirs for it. Since 0.33.0 a
 * removal waits for its character's earlier rolls and moves, as a roll does, and their next ones for
 * it. Since 0.34.0 a note command waits only for earlier ones of its journal, and is made again when
 * handed over again after it's been answered, as each is made once in effect: one is skipped only
 * while the same command is being made, until its run settles, however long after its answer. Since
 * 0.36.0 a companion's command waits for its character's earlier ones, and its character's next for
 * it, one player making them one at a time; two companions of one actor, as two wolves, have keys of
 * their own. An end of a turn waits too for every earlier end of a turn of its combat, any
 * character's: two players ending the turn of a companion they share would otherwise both find it
 * current, where the later should find it ended and end nothing more. Taking a turn back waits so
 * too, for the end of the turn it takes back and any other of its combat. Since 0.37.0 a favorite
 * added or removed, under dnd5e, wherever its app takes them, waits for its character's earlier
 * commands, as a removal does, a removal of the same item among them, and their next ones for it.
 * Since 0.38.0 a dish from the Magical Recipe Book is made again when handed over again, as a note
 * is, and skipped only while the same one is being made; it waits only for earlier dishes, never for
 * its cook's rolls, so a card reaches the Gamemaster whatever their character is doing. Since 0.39.0
 * an effect turned off, on or deleted waits for its character's earlier commands, as a favorite does,
 * and their next ones for it. Since 0.40.0 Wild Shape waits for its character's earlier commands, as an
 * effect does, but for a list of Beasts, which writes nothing, and waits on a queue of its own; and a
 * queue settling checks whether a Wild Shape of that character's is due to end (wild-shape-hooks.mjs).
 * Since 0.44.0 hit points set, and a plain roll of the dice tray, wait for their character's earlier
 * commands, as a roll does, a companion's hit points its character's too, and their next ones for
 * them: so a form set to 0 hit points ends once the setting is done. Since 0.44.0 an answer to a
 * dice ask is made at once, as a Midi prompt's answer is: the roll it answers is waiting on it.
 * Since 0.49.0 coins added or taken away wait for their character's earlier commands, as a removal
 * does, and their next ones for them; and a character's coins handed out wait for every character
 * given them, and since 0.51.0 every party, as a distribution does, and theirs for it. Since 0.58.0 a
 * summoning's creatures listed, which writes nothing, on a queue of its own, as Beasts are.
 * @param {object} command
 * @param {Campaign} campaign
 * @returns {void}
 */
function take(command, campaign) {
  if ( typeof command.id !== "string" ) return;
  const note = command.kind === "note";
  const dish = command.kind === "dish";
  if ( note || dish ) {
    if ( note ? noteInFlight(command.id) : dishInFlight(command.id) ) return;
  } else {
    if ( taken.includes(command.id) ) return;
    taken.push(command.id);
    if ( taken.length > REMEMBERED ) taken.shift();
  }
  if ( !note && !dish && (answersMidiPrompt(command) || answersDiceAsk(command)) ) {
    void make(command, campaign).catch(err => {
      console.error(`${MODULE_ID} | Could not report a roll from Sending Stone`, err);
    });
    return;
  }

  const keyOf = value => ((typeof value === "string") && value) ? value : null;
  let keys = [String(command.actorId)];
  if ( isId(command.of) ) keys = [String(command.actorId), command.of];
  if ( note ) keys = [`note:${command.actorId}`];
  else if ( dish ) keys = ["dish"];
  else if ( TURN_KINDS.includes(command.kind) ) {
    if ( isId(command.turn?.combatId) ) keys = [...keys, `turn:${command.turn.combatId}`];
  } else if ( command.kind === "transfer" ) {
    keys = [...new Set([String(command.actorId), keyOf(command.transfer?.from), keyOf(command.transfer?.to),
      ...(Array.isArray(command.transfer?.among) ? command.transfer.among.map(keyOf) : []),
      ...(Array.isArray(command.transfer?.each) ? command.transfer.each.map(keyOf) : [])].filter(Boolean))];
  } else if ( (command.kind === "wildShape") && (command.wildShape?.op === "forms") ) {
    keys = [`forms:${command.actorId}`];
  } else if ( command.kind === "summonCreatures" ) {
    keys = [`summons:${command.actorId}`];
  }
  const made = Promise.all(keys.map(key => queues.get(key) ?? Promise.resolve()))
    .then(() => make(command, campaign))
    .catch(err => console.error(`${MODULE_ID} | Could not report a roll from Sending Stone`, err));
  for ( const key of keys ) queues.set(key, made);
  void made.finally(() => {
    for ( const key of keys ) {
      if ( queues.get(key) !== made ) continue;
      queues.delete(key);
      onQueueSettled(key);
    }
  });
}

/**
 * What's told when a queue settles, its last command made: since 0.40.0, Wild Shape's check of
 * whether a form of that character's is due to end, which waits while a command of hers is on its way.
 * @type {((key: string) => void)[]}
 */
const settledListeners = [];

/**
 * Be told of each queue as it settles, by its key: a character's actor id, among others.
 * @param {(key: string) => void} fn
 * @returns {void}
 */
export function registerQueueSettled(fn) {
  settledListeners.push(fn);
}

/**
 * Tell what listens that a queue has settled.
 * @param {string} key
 * @returns {void}
 */
function onQueueSettled(key) {
  for ( const fn of settledListeners ) fn(key);
}

/**
 * Is a command of this queue's on its way, made or waiting?
 * @param {string} key   A character's actor id, among others.
 * @returns {boolean}
 */
export function queueBusy(key) {
  return queues.has(key);
}

/**
 * Is any command being made here, or waiting its turn, for any campaign? Since 0.50.0, while one is,
 * fetching keeps its usual pace, whatever the app says of quiet.
 * @returns {boolean}
 */
function isMakingCommands() {
  return queues.size > 0;
}

/**
 * Make a command, and tell the app what became of it. One that takes too long is reported as such,
 * and the character's next roll goes ahead; if it's made after all, as once the Gamemaster has
 * answered what a module asked them, the app is told so too; and so it is of hit dice spent at
 * once, some of which were spent before they stopped for it. A Gamemaster's roll's result lists
 * the chat messages it has made, by then. Since 0.44.0 a player's typed roll opens its run
 * (later-dice.mjs), and its minute doesn't count the time its dice asks waited: while one waits,
 * it isn't timed out.
 * @param {object} command
 * @param {Campaign} campaign
 * @returns {Promise<void>}
 */
async function make(command, campaign) {
  if ( command.by === "gm" ) made.set(command.id, []);
  let timer;
  const watchdog = new AbortController();
  const started = Date.now();
  const timeout = new Promise(resolve => {
    const fire = () => {
      const { held, waiting } = heldFor(command.id);
      if ( waiting ) {
        timer = setTimeout(fire, HELD_CHECK);
        return;
      }
      // A command none of whose asks waited times out now, as before 0.44.0.
      const left = held ? (started + WATCHDOG + held - Date.now()) : 0;
      if ( left > 0 ) {
        timer = setTimeout(fire, left);
        return;
      }
      watchdog.abort();
      resolve(failedResult(command, "timeout"));
    };
    timer = setTimeout(fire, WATCHDOG);
  });
  const run = beginRun(command, campaign);
  const running = runCommand(command, campaign, watchdog.signal).catch(err => {
    console.error(`${MODULE_ID} | Could not make a roll from Sending Stone`, err);
    return failedResult(command, "error", errorText(err));
  });
  void running.finally(() => endRun(run));
  try {
    const result = await Promise.race([running, timeout]);
    send(EVENTS.COMMAND_RESULT, withMessages(command, result, campaign.id), campaign, { sequenced: false });
    if ( watchdog.signal.aborted ) {
      void running.then(late => {
        if ( (late.status === "done") || (late.spent?.made > 0) ) {
          send(EVENTS.COMMAND_RESULT, withMessages(command, late, campaign.id), campaign, { sequenced: false });
        }
      });
    }
  } finally {
    clearTimeout(timer);
    // One that took too long may make more messages, for its late result; after that, none.
    void running.finally(() => made.delete(command.id));
  }
}

/**
 * A result as the app is told it: a Gamemaster's roll's with the ids of the chat messages it has
 * made, in the order made, at most MOST_MESSAGES_KEPT; the first MOST_MESSAGES to an app that
 * doesn't say it reads more; none if it made none; a player's as it is.
 * @param {object} command
 * @param {CommandResult} result
 * @param {string} campaignId
 * @returns {CommandResult}
 */
function withMessages(command, result, campaignId) {
  if ( command.by !== "gm" ) return result;
  const list = made.get(command.id) ?? [];
  return { ...result, messages: gmRollMessageReader(campaignId) ? [...list] : list.slice(0, MOST_MESSAGES) };
}

/**
 * Note a chat message as made by the Gamemaster's roll it's flagged for, while that roll is being
 * made: only one this client created or marked, as the module does, never one a player's browser
 * did, as their own message with a roll's flags copied onto it. A module that creates messages on
 * this client for players, as Midi-QOL's createChatMessage socket does, could have such a copy
 * listed while the roll is made. Its speaker can't narrow it: dnd5e posts a utility's formula with
 * none.
 * @param {ChatMessage} message
 * @param {string} userId   Who created or changed it.
 * @returns {void}
 */
function noteMessageMade(message, userId) {
  if ( userId !== game.user?.id ) return;
  const list = made.get(gmRollOf(message).gmRoll);
  if ( list && !list.includes(message.id) && (list.length < MOST_MESSAGES_KEPT) ) list.push(message.id);
}

/**
 * Make a command of whichever kind it is.
 * @param {object} command
 * @param {Campaign} campaign
 * @param {AbortSignal} signal   Aborted once the app has been told the command took too long.
 * @returns {Promise<CommandResult>}
 */
function runCommand(command, campaign, signal) {
  switch ( command.kind ) {
    case "attack":
    case "use": return runUseCommand(command, campaign, { signal });
    case "damage": return runDamageCommand(command, campaign);
    case "endEnchantment": return runEndEnchantmentCommand(command, campaign);
    case "endConcentration": return runEndConcentrationCommand(command, campaign);
    case "endTurn": return runEndTurnCommand(command, campaign);
    case "undoEndTurn": return runUndoTurnCommand(command, campaign);
    case "spend": return runSpendCommand(command, campaign);
    case "inspiration": return runInspirationCommand(command, campaign);
    case "spellSlot": return runSpellSlotCommand(command, campaign);
    case "restore": return runRestoreCommand(command, campaign);
    case "ask": return runAskCommand(command, campaign);
    case "textDamage": return runTextDamageCommand(command, campaign);
    case "textRoll": return runTextRollCommand(command, campaign);
    case "itemDamage": return runItemDamageCommand(command, campaign);
    case "recharge": return runRechargeCommand(command, campaign);
    case "transfer": return runTransferCommand(command, campaign);
    case "remove": return runRemoveCommand(command, campaign);
    case "favorite": return runFavoriteCommand(command, campaign);
    case "dish": return runDishCommand(command, campaign);
    case "effect": return runEffectCommand(command, campaign);
    case "wildShape": return runWildShapeCommand(command, campaign);
    case "summonCreatures": return runSummonCreaturesCommand(command, campaign);
    case "prepare": return runPrepareCommand(command, campaign);
    case "hitPoints": return runHitPointsCommand(command, campaign);
    case "coins": return runCoinsCommand(command, campaign);
    case "plainRoll": return runPlainRollCommand(command, campaign);
    case "note": return runNoteCommand(command, campaign);
    case "dice": return runDiceAnswer(command, campaign);
    default: return runRollCommand(command, campaign, { signal });
  }
}
