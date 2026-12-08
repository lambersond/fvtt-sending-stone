import { FORM_UUID, MODULE_ID } from "./constants.mjs";
import { getCampaigns } from "./campaigns.mjs";
import { isId, isObject } from "./command-checks.mjs";
import { commandRefusal, failedResult, given, isKey } from "./command-rolls.mjs";
import { commandActor } from "./creatures.mjs";
import { CREATURE_INDEX_FIELDS, creaturesIn, isMadeCreature, packEntryOf, summonPoolOf } from "./pack-creatures.mjs";
import { listTransformCreatures } from "./command-transform.mjs";
import { asksOnCard, bandOf, castAt, offeredProfiles, summonInPlay, summonLabel } from "./sheet-summon.mjs";
import { offeredTransforms, transformInPlay, transformMode, transformReader } from "./sheet-transform.mjs";
import { finite, leveled } from "./sheet-values.mjs";

/**
 * Summoning from the app, since 0.54.0: the creature, creature type and size a use names, checked
 * at the level the summon activity is cast at; written on its card where dnd5e's card would ask,
 * which nothing places from the app; and chosen beforehand in dnd5e's own dialog when that card's
 * Summon button is clicked. The Gamemaster places the creature from the card in Foundry, as when a
 * player casts it there, and may change the choice in the dialog.
 *
 * And since 0.58.0, for a summoning by Challenge Rating, the creatures it may summon, listed from the
 * campaign's compendiums (`summonCreatures`), for its player to choose one before it's cast; and the
 * one chosen placed from its card: the card's Summon button has dnd5e place that creature, as many
 * as the profile summons, without its compendium browser, which a Shift-click opens as before. Since
 * 0.59.0 the same listing serves a transformation by Challenge Rating, as command-transform.mjs lists
 * its creatures.
 *
 * A script of its own beside command-uses.mjs, which casts the activity, for what a summoning alone
 * asks: its check, the flag its card carries, dnd5e's hooks, and the notes kept between a click on
 * a card's Summon button and the dialog it opens, or since 0.58.0 the placing it begins.
 */

/**
 * The player's choice of creature for a summon activity's use, as its card notes it, or why the use
 * is refused, spending nothing: it's cast at no one, so any target, or the user, is `"target"`; it
 * must summon something at the level it's cast at, a creature dnd5e offers there that can be found,
 * or dnd5e would spend the slot and post a card with no Summon button, `"creature"`; and the
 * creature, type and size named must be among those offered there, a type or size only where it
 * offers more than one, else `"creature"`, as only a sheet out of date sends. Without `summon` it's
 * cast as dnd5e casts it, nothing chosen beforehand; and where dnd5e's card would ask nothing, as
 * for one creature and no choice, nothing is noted. Since 0.58.0, for a summoning by Challenge
 * Rating, the creature itself, a compendium Actor's uuid, checked again as it's cast, as
 * `chosenCreature` has it, else `"creature"`; noted on the card with its name even where dnd5e's
 * card would ask nothing.
 * @param {object} command
 * @param {Activity} activity   The activity used, its item the one the card is of.
 * @param {Activity} scaled     The activity as it's cast, at the level it's cast at.
 * @param {object} [options]
 * @param {Campaign|null} [options.campaign]   Whose compendiums the creature is of.
 * @param {boolean} [options.through]          Is it used through another activity, a forward or a
 *                                             Cast, whose player chooses no creature?
 * @returns {Promise<{refusal: string}|{item: string, activity: string, profile: string, label: string,
 *   type?: string, size?: string, creature?: {uuid: string, name: string}}|null>}
 */
export async function summonChoice(command, activity, scaled, { campaign=null, through=false }={}) {
  if ( (Array.isArray(command.targets) && command.targets.length) || (command.self === true) ) return { refusal: "target" };
  const offered = offeredProfiles(scaled);
  if ( !offered.length ) return { refusal: "creature" };
  const summon = command.summon;
  if ( (summon === undefined) || (summon === null) ) return null;
  const profile = offered.find(each => each._id === summon.profile);
  if ( !profile ) return { refusal: "creature" };
  if ( !offers(scaled.creatureTypes, summon.type) || !offers(scaled.creatureSizes, summon.size) ) return { refusal: "creature" };
  const creature = given(summon.creature)
    ? await chosenCreature(summon.creature, scaled, profile, { campaign, through: through || given(command.of) }) : null;
  if ( given(summon.creature) && !creature ) return { refusal: "creature" };
  if ( !asksOnCard(scaled) && !creature ) return null;
  return {
    item: activity.item.id,
    activity: activity.id,
    profile: profile._id,
    label: summonLabel(scaled, profile),
    ...(given(summon.type) && { type: summon.type }),
    ...(given(summon.size) && { size: summon.size }),
    ...(creature && { creature })
  };
}

/**
 * The creature the player chose for a summoning by Challenge Rating, since 0.58.0, as its card notes
 * it, `{uuid, name}`, checked as it's cast: of one of the campaign's compendiums, still in its index,
 * and one the profile may summon at the level it's cast at, as the app was told (`fitsBand`). Null
 * where it can't be summoned so: through another activity or for a companion, whose player chooses
 * none, or for a summoning not by Challenge Rating.
 * @param {string} uuid
 * @param {Activity} scaled     The activity as it's cast.
 * @param {object} profile
 * @param {object} options
 * @param {Campaign|null} options.campaign
 * @param {boolean} options.through
 * @returns {Promise<{uuid: string, name: string}|null>}
 */
async function chosenCreature(uuid, scaled, profile, { campaign, through }) {
  if ( through || (scaled?.summon?.mode !== "cr") ) return null;
  const found = packEntryOf(uuid);
  const pack = found ? summonPoolOf(campaign).find(each => each.collection === found.collection) : null;
  if ( !pack ) return null;
  const index = await pack.getIndex({ fields: CREATURE_INDEX_FIELDS });
  const entry = index?.get?.(found.id) ?? null;
  const band = bandOf(scaled, profile);
  if ( (band === null) || !fitsBand(entry, pack, band, Array.from(profile.types ?? [])) ) return null;
  return { uuid, name: String(entry.name ?? "").slice(0, 200) };
}

/**
 * Does a summon activity offer this creature type or size: none named, or one of more than one?
 * @param {Set<string>|undefined} keys
 * @param {string|undefined|null} key
 * @returns {boolean}
 */
function offers(keys, key) {
  if ( !given(key) ) return true;
  return ((keys?.size ?? 0) > 1) && keys.has(key);
}

/**
 * What a summon activity's card carries of the player's choice, beside the app's own flags: the
 * choice `summonChoice` noted, where it noted one.
 * @param {object} use   What the use is made with.
 * @returns {{summon?: object}}
 */
export function summonFlag(use) {
  return use?.summoning ? { summon: use.summoning } : {};
}

/* -------------------------------------------- */
/*  The creatures a summoning may summon        */
/* -------------------------------------------- */

/**
 * May a compendium's creature be summoned by a profile at its Challenge Rating, since 0.58.0, as
 * dnd5e's compendium browser offers it for a summoning (summon.mjs's `queryActor`): an NPC of a
 * Challenge Rating up to the profile's, of one of its creature types where it names any; and not a
 * spell's, an item's or a summon's own creature, as its compendium's folders say. Read of an index
 * entry.
 * @param {object|null} entry
 * @param {CompendiumCollection} pack
 * @param {number} band          The most Challenge Rating it may be.
 * @param {string[]} types       Its creature types, as the profile names them; none for any.
 * @returns {boolean}
 */
export function fitsBand(entry, pack, band, types) {
  if ( !entry || (entry.type !== "npc") ) return false;
  const details = entry.system?.details ?? {};
  if ( !Number.isFinite(details.cr) || (details.cr > band) ) return false;
  if ( types.length && !types.includes(details.type?.value) ) return false;
  return !isMadeCreature(entry, pack);
}

/**
 * The creatures a profile may summon at a Challenge Rating, since 0.58.0, from the campaign's
 * compendiums, for the app's list, as `creaturesIn` lists them, with the Challenge Rating.
 * @param {Campaign} campaign
 * @param {number} band
 * @param {string[]} types
 * @returns {Promise<{creatures: object[], more: boolean, cr: number}>}
 */
async function creaturesFor(campaign, band, types) {
  const listed = await creaturesIn(summonPoolOf(campaign), (entry, pack) => fitsBand(entry, pack, band, types));
  return { ...listed, cr: band };
}

/**
 * List the creatures a summoning by Challenge Rating of a character's may summon, fetched from the
 * app, since 0.58.0: the campaign read again, as a queue's wait may leave the one passed stale;
 * refused as a use is, then where the item's activity isn't such a summoning the app may cast
 * (`"activity"`), where `level` isn't the level a leveled spell may be cast at, its own to the 9th, or
 * null for anything else (`"invalid"`), and where the profile isn't one offered there (`"creature"`).
 * Since 0.59.0, for an app that reads them, a transformation by Challenge Rating's too, as
 * `listTransformCreatures` lists them, `cr` null for one with no limit; an older app's is refused
 * `"activity"`. Writes nothing and posts nothing.
 * @param {object} command      `{summonCreatures: {item, activity, profile, level}}`, as fetched.
 * @param {Campaign} passed     The campaign as it was when fetched.
 * @returns {Promise<CommandResult>}
 */
export async function runSummonCreaturesCommand(command, passed) {
  const failed = (reason, error=null) => failedResult(command, reason, error);
  const campaign = getCampaigns().find(({ id }) => id === passed?.id);
  if ( !campaign ) return failed("off");
  const refusal = commandRefusal(command, campaign);
  if ( refusal ) return failed(refusal.reason, refusal.error ?? null);
  const found = commandActor(command, campaign);
  if ( !found ) return failed("unknown");
  const { item: itemId, activity: activityId, profile: profileId, level } = command.summonCreatures;
  const activity = found.actor.items?.get?.(itemId)?.system?.activities?.get?.(activityId) ?? null;
  const transforms = (activity?.type === "transform") && transformReader(campaign.id);
  const listable = transforms ? (transformInPlay(activity, { choosable: true }) && (transformMode(activity) === "cr"))
    : (summonInPlay(activity) && (activity.summon?.mode === "cr"));
  if ( !listable ) return failed("activity");
  const spell = leveled(activity.item);
  const own = finite(activity.item.system?.level) ?? 0;
  if ( spell ? !(Number.isInteger(level) && (level >= own) && (level <= 9)) : (level !== null) ) {
    return failed("invalid", "summonCreatures");
  }
  const scaled = spell ? castAt(activity, level) : activity;
  const listed = transforms ? await transformCreaturesOf(campaign, scaled, profileId)
    : await summonCreaturesOf(campaign, scaled, profileId);
  if ( !listed ) return failed("creature");
  return {
    id: command.id, status: "done", reason: null, error: null, messageId: null, visible: true, rolls: [],
    summonCreatures: listed
  };
}

/**
 * The creatures a summoning's profile offered at the level it's cast at may summon, with the most
 * Challenge Rating; null for a profile not offered there.
 * @param {Campaign} campaign
 * @param {Activity} scaled      The summoning as it's cast.
 * @param {string} profileId
 * @returns {Promise<{creatures: object[], more: boolean, cr: number}|null>}
 */
async function summonCreaturesOf(campaign, scaled, profileId) {
  const profile = offeredProfiles(scaled).find(each => each._id === profileId);
  const band = profile ? bandOf(scaled, profile) : null;
  if ( band === null ) return null;
  return creaturesFor(campaign, band, Array.from(profile.types ?? []));
}

/**
 * The creatures a transformation's profile offered at the level it's cast at may become, since
 * 0.59.0, with the most Challenge Rating, null for no limit; null for a profile not offered there.
 * @param {Campaign} campaign
 * @param {Activity} scaled      The transformation as it's cast.
 * @param {string} profileId
 * @returns {Promise<{creatures: object[], more: boolean, cr: number|null}|null>}
 */
async function transformCreaturesOf(campaign, scaled, profileId) {
  const profile = offeredTransforms(scaled).find(each => each._id === profileId);
  return profile ? listTransformCreatures(campaign, scaled, profile) : null;
}

/* -------------------------------------------- */
/*  The card and dnd5e's dialog                 */
/* -------------------------------------------- */

/**
 * The choice of the Summon button last clicked on this client, as its card carries it, for the
 * dialog that click opens to take as it's first drawn: `{item, activity, profile, label, type?,
 * size?}`; null for a card with none, so that a Foundry card's click never takes an app card's
 * choice. Cleared as the dialog takes it, as dnd5e begins to place what it summons, and as the same
 * activity is used by hand in Foundry, whose own dialog it would otherwise fill.
 * @type {object|null}
 */
let clicked = null;

/**
 * Since 0.58.0, the choice of the card whose Summon button was last clicked here where it names the
 * creature the player chose, for dnd5e to place without its compendium browser; null after a
 * Shift-click, which opens the browser to pick another, or a click on a card that names none.
 * Cleared as dnd5e begins to place what it summons, and as the same activity is used again,
 * whatever its dialog, so that a click whose dialog was closed answers nothing later.
 * @type {object|null}
 */
let placing = null;

/**
 * Since 0.58.0, the activities given the player's creature (an own `queryActor`, which answers once),
 * until the next summoning begins: one whose summoning another module stopped after this module
 * answered keeps it no longer than that.
 * @type {Set<Activity>}
 */
const answering = new Set();

/**
 * A card's choice, as `summonChoice` wrote it, where it can be read: its item, activity and profile
 * ids, its label, the type and size keys where chosen, and since 0.58.0 the creature where chosen,
 * a compendium Actor's uuid and its name. Null for anything else.
 * @param {unknown} flag
 * @returns {{item: string, activity: string, profile: string, label: string, type?: string,
 *   size?: string, creature?: {uuid: string, name: string}}|null}
 */
function cardChoice(flag) {
  if ( !flag || (typeof flag !== "object") ) return null;
  const { item, activity, profile, label, type, size, creature } = flag;
  if ( !isId(item) || !isId(activity) || !isId(profile) || (typeof label !== "string") || !label ) return null;
  if ( (given(type) && !isKey(type)) || (given(size) && !isKey(size)) ) return null;
  if ( given(creature) && !isCreature(creature) ) return null;
  return {
    item, activity, profile, label, ...(given(type) && { type }), ...(given(size) && { size }),
    ...(given(creature) && { creature: { uuid: creature.uuid, name: creature.name } })
  };
}

/**
 * Is this a card's creature, as `chosenCreature` noted it, since 0.58.0: a compendium Actor's uuid
 * and a name of 1 to 200 characters?
 * @param {unknown} creature
 * @returns {boolean}
 */
function isCreature(creature) {
  return isObject(creature) && (typeof creature.uuid === "string") && FORM_UUID.test(creature.uuid)
    && (typeof creature.name === "string") && (creature.name.length >= 1) && (creature.name.length <= 200);
}

/**
 * A card's choice, from the message as the chat log holds it now.
 * @param {ChatMessage} message
 * @returns {object|null}
 */
function choiceOf(message) {
  const current = game.messages?.get?.(message?.id) ?? message;
  return cardChoice(current?.flags?.[MODULE_ID]?.summon);
}

/**
 * The words a card's choice is written in: its label, then in brackets its type's and size's, as
 * dnd5e labels them, where chosen, such as "Owl (Fey)" or "Wolf (Beast, Large)".
 * @param {{label: string, type?: string, size?: string}} choice
 * @returns {string}
 */
function choiceWords(choice) {
  const name = (key, table) => (key ? game.i18n.localize(table?.[key]?.label ?? key) : null);
  const kinds = [name(choice.type, CONFIG.DND5E?.creatureTypes), name(choice.size, CONFIG.DND5E?.actorSizes)].filter(Boolean);
  return kinds.length ? `${choice.label} (${kinds.join(", ")})` : choice.label;
}

/**
 * A summon activity's card, as any client draws it (`dnd5e.renderChatMessage`): each Summon button
 * on it noted as clicked, with the card's choice, before dnd5e's own listener, which is the
 * message's and runs as the click bubbles, opens its dialog; and on a card the app cast with a
 * choice, the line that says it, "Chosen on Sending Stone: Owl (Fey)", once, before the card's
 * buttons, or at the end of the card where a viewer is shown none. Since 0.58.0 a creature chosen
 * leads it: "Chosen on Sending Stone: Wolf for 2 × Challenge Rating of 1 or lower", and on a
 * Gamemaster's client a second sentence says that a Shift-click on Summon picks another.
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 * @returns {void}
 */
export function drawSummonChoice(message, html) {
  if ( typeof html?.querySelectorAll !== "function" ) return;
  const buttons = Array.from(html.querySelectorAll('[data-action="placeSummons"]'));
  for ( const button of buttons ) {
    if ( listening.has(button) ) continue;
    listening.add(button);
    button.addEventListener("click", event => {
      clicked = choiceOf(message);
      placing = (event?.shiftKey || !clicked?.creature) ? null : clicked;
    });
  }
  const choice = choiceOf(message);
  if ( !choice || html.querySelector(".sending-stone-summon-choice") ) return;
  const line = html.ownerDocument.createElement("p");
  line.className = "sending-stone-summon-choice";
  line.textContent = choice.creature
    ? game.i18n.format("SENDINGSTONE.Roll.SummonCreatureChoice", { creature: choice.creature.name, choice: choiceWords(choice) })
    : game.i18n.format("SENDINGSTONE.Roll.SummonChoice", { choice: choiceWords(choice) });
  if ( choice.creature && game.user?.isGM ) {
    const shift = html.ownerDocument.createElement("span");
    shift.className = "sending-stone-summon-shift";
    shift.textContent = game.i18n.localize("SENDINGSTONE.Roll.SummonCreatureShift");
    line.append(" ", shift);
  }
  const row = buttons[0]?.closest(".card-buttons, .icon-row");
  if ( row ) {
    row.before(line);
    return;
  }
  const content = html.querySelector(".message-content");
  (content?.querySelector(".chat-card") ?? content ?? html).append(line);
}

/**
 * The Summon buttons a listener has been added to, so that a card drawn again keeps one.
 * @type {WeakSet<HTMLElement>}
 */
const listening = new WeakSet();

/**
 * dnd5e's summoning dialog, as it's first drawn (`preRenderSummonUsageDialog`), for the card whose
 * Summon button was just clicked here: the player's creature, type and size set on the dialog's
 * own configuration, which dnd5e draws its fields from and places from, as it sets them itself on
 * any change, each only where the dialog offers it at the level the card was cast at. The note is
 * taken whatever it holds; nothing is drawn again. The Gamemaster may change any of them.
 * @param {Application} app
 * @param {object} context
 * @param {object} options
 * @returns {void}
 */
export function preselectSummon(app, context, options) {
  if ( !options?.isFirstRender || !clicked ) return;
  const choice = clicked;
  clicked = null;
  try {
    const activity = app.activity;
    if ( (app.item?.id !== choice.item) || (activity?.id !== choice.activity) ) return;
    const summons = app.config?.summons;
    if ( !summons || (typeof summons !== "object") ) return;
    if ( Array.from(activity.availableProfiles ?? []).some(profile => profile._id === choice.profile) ) {
      summons.profile = choice.profile;
    }
    if ( choice.type && activity.creatureTypes?.has?.(choice.type) ) summons.creatureType = choice.type;
    if ( choice.size && activity.creatureSizes?.has?.(choice.size) ) summons.creatureSize = choice.size;
  } catch (err) {
    console.warn(`${MODULE_ID} | The player's choice of creature couldn't be set in dnd5e's dialog:`, err);
  }
}

/**
 * dnd5e begins to place what a summoning summons (`dnd5e.preSummon`): any note of a click is spent,
 * whether its dialog took it or none was opened. Since 0.58.0, first, every activity given the
 * player's creature for an earlier summoning loses it; then, where the card last clicked here names
 * the creature the player chose for this very activity, by Challenge Rating, with the profile it
 * named still chosen, and the creature can still be found, the activity is given it: its own
 * `queryActor`, which dnd5e asks before its class's compendium browser (summon.mjs's
 * `placeSummons`), answers that creature once, as the browser would, and is taken off again. Any
 * other summoning, a Shift-click, another profile picked in dnd5e's dialog, or a creature no longer
 * found opens the browser as before. Stops nothing.
 * @param {Activity} activity
 * @param {object} profile
 * @param {object} options   dnd5e's summoning options, its profile chosen among them.
 * @returns {void}
 */
export function placeChosenCreature(activity, profile, options) {
  for ( const answered of answering ) delete answered.queryActor;
  answering.clear();
  const chosen = placing;
  clicked = null;
  placing = null;
  try {
    if ( !chosen || (activity?.item?.id !== chosen.item) || (activity?.id !== chosen.activity) ) return;
    if ( (activity.summon?.mode !== "cr") || (options?.profile !== chosen.profile) ) return;
    const uuid = chosen.creature.uuid;
    if ( !globalThis.fromUuidSync?.(uuid, { strict: false }) ) return;
    activity.queryActor = async () => {
      delete activity.queryActor;
      answering.delete(activity);
      return uuid;
    };
    answering.add(activity);
  } catch (err) {
    console.warn(`${MODULE_ID} | The player's creature couldn't be placed without dnd5e's compendium browser:`, err);
  }
}

/**
 * An activity is used (`dnd5e.preUseActivity`): the note of a click is forgotten where it's the very
 * activity noted, used by hand in Foundry, whose own dialog is the only other summoning dialog the
 * note could fill. The app's uses, made with no dialog, and any other activity's leave it. Since
 * 0.58.0 the creature to place is forgotten on any use of the very activity noted, whatever its
 * dialog: a click whose dialog was closed places nothing later. Stops nothing.
 * @param {Activity} activity
 * @param {object} usage
 * @param {object} dialog
 * @returns {void}
 */
export function forgetSummonUse(activity, usage, dialog) {
  const same = noted => Boolean(noted) && (activity?.item?.id === noted.item) && (activity?.id === noted.activity);
  if ( same(placing) ) placing = null;
  if ( !clicked || (dialog?.configure === false) ) return;
  if ( same(clicked) ) clicked = null;
}

/**
 * Listen for summon activities' cards and dnd5e's summoning dialog, on every client, since 0.54.0;
 * since 0.58.0 dnd5e's summoning begun, to place the creature the player chose.
 * @returns {void}
 */
export function registerSummonHooks() {
  Hooks.on("dnd5e.renderChatMessage", drawSummonChoice);
  Hooks.on("preRenderSummonUsageDialog", preselectSummon);
  Hooks.on("dnd5e.preSummon", placeChosenCreature);
  Hooks.on("dnd5e.preUseActivity", forgetSummonUse);
}
