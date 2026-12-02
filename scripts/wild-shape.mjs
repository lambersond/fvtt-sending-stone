import { ENDING_STATUSES, EVENTS, FORM_GONE_SETTLE, MODULE_ID, MOST_FORMS, NOT_FORM_FOLDERS } from "./constants.mjs";
import { canSend } from "./bridge-role.mjs";
import { getCampaigns } from "./campaigns.mjs";
import { recheckCombats } from "./campaign-combats.mjs";
import { characterPlayers, endedForms, madeForm, originalOf, playerOwners, transformed } from "./characters.mjs";
import { traitsOf } from "./sheet-details.mjs";
import { damageOf, toHitOf } from "./sheet-rolls.mjs";
import { finite, localize } from "./sheet-values.mjs";
import {
  begunInForm, chainedBaseline, changedInForm, dependentChanges, expiredOf, formEffectsOf, gainedOf, heldOf, isConcentration,
  isStatusEffect, keptStatusOf, ridersOf, tieOf, timingChanges
} from "./wild-shape-effects.mjs";

/**
 * Wild Shape from the Sending Stone app, since module 0.40.0, by the 2024 rules: a druid of level 2
 * or more changes into one of the Beasts she knows, a use of her Wild Shape each time, for half her
 * druid level in hours, and back; she knows 4, 6 or 8 Beasts by her level, up to a Challenge Rating
 * her level (or Circle of the Moon) allows, none with a Fly Speed before level 8, and replaces one
 * after each Long Rest. Wild Shape ends as the rules end it: its hours of world time run out, or the
 * form drops to 0 hit points or is Incapacitated.
 *
 * dnd5e does the change itself, with its Wild Shape preset (`transformInto`), and the return
 * (`revertOriginalForm`), and keeps a druid's known forms where it built a place for them: her Wild
 * Shape's Transform activity's linked forms ("By Direct Link", one profile each), so dnd5e's sheet,
 * Tidy 5e and the app offer one list. What dnd5e leaves out this adds: the known forms' count, Challenge
 * Rating and Fly Speed checked, and the Beasts to learn read from the campaign's compendiums; the use
 * spent on her own feature; a record on the form of what it is, when it began and what she had going
 * in (`flags.sending-stone.form`); her tokens switched and put back on every scene, not only the one
 * the Gamemaster is viewing; its endings; and on every return, what she spent or gained in form, which
 * dnd5e's return would lose, carried back onto her own actor, added to anything done to her meanwhile.
 * Since module 0.49.0 effects too: those others put on the form are kept on her, and those of hers
 * taken off it are taken off her; wild-shape-effects.mjs says which, and the writes are here. Since
 * module 0.58.0 what she began in form comes back too: a concentration of hers, with its time left,
 * and what it keeps up, on her or on others, tied to her own copy; an effect of hers changed on the
 * form comes back as changed; and the two copies of her concentration end together.
 *
 * A transformation made in Foundry, Wild Shape or not, is recorded the same way on the client that
 * makes it, so the app follows it; a 2024 Wild Shape made there is timed and ended as one from the
 * app, while the campaign's switch is on.
 *
 * Since module 0.54.0 a known form from anywhere else, another Actor compendium or a world actor, is
 * used from the app too where each of the druid's players could use it in Foundry (`foundryOnlyWhy`),
 * for an app that says `wildShape` 2 or more.
 */

/**
 * The fields of a compendium's index a Beast is judged and listed by.
 * @type {string[]}
 */
const INDEX_FIELDS = [
  "system.details.cr", "system.details.type", "system.traits.size", "system.attributes.movement",
  "system.attributes.ac", "system.abilities.dex.value", "img", "folder"
];

/**
 * The world settings, by their keys, whose change may change whether a known form from anywhere
 * else is used from the app, since 0.54.0: dnd5e's Allow Transformation, and the world's compendium
 * configuration, which keeps each compendium's sharing.
 * @type {string[]}
 */
const FORM_SETTINGS = ["dnd5e.allowPolymorphing", "core.compendiumConfiguration"];

/**
 * What a write of the module's own Wild Shape carries, so its hooks know it.
 * @type {string}
 */
const OWN = "wildShape";

/**
 * The partial token data dnd5e built for each change the app asked for, by the command's id: what
 * `switchTokens` writes on every scene, dropped once used.
 * @type {Map<string, object>}
 */
const tokenData = new Map();

/**
 * The forms this client is returning, by id, and each earlier form of their chains: their deletions
 * are a return's, which the deletion safety net leaves be.
 * @type {Set<string>}
 */
const returning = new Set();

/**
 * The characters whose Wild Shape this client is ending now, by id: one at a time each.
 * @type {Set<string>}
 */
export const ending = new Set();

/**
 * The forms of the module's record deleted lately, on the bridge, by id, each with the earlier
 * forms of its chain it names, its kind, and whether its return copies spell slots, kept a while
 * past FORM_GONE_SETTLE: a chain's earlier form, which a later one carries on from, is never
 * carried back on its own (the deletion safety net).
 * @type {Map<string, {previous: string[], kind: string|null, slots: boolean}>}
 */
const gone = new Map();

/**
 * Each known form loaded, by uuid, as the sheet summarises it: null for one that can't be loaded, a
 * promise while it loads.
 * @type {Map<string, object|null|Promise<void>>}
 */
const summaries = new Map();

/**
 * The characters waiting on a form's summary, by its uuid: each sent again once it's loaded.
 * @type {Map<string, Set<string>>}
 */
const waiting = new Map();

/**
 * The format of Wild Shape each campaign's app takes, by id, as its latest answer to a hello or
 * heartbeat said: since 0.54.0 the number, not only whether.
 * @type {Map<string, number>}
 */
const readers = new Map();

/**
 * The format from which an app takes known forms from anywhere their players could use in Foundry,
 * since 0.54.0.
 * @type {number}
 */
const ANYWHERE_FORMAT = 2;

/**
 * What notes that a character may have changed, and sends it once its changes settle:
 * character-sync.mjs's `characterChanged`, once module.mjs hands it over as it loads
 * (`registerSheetSenders`), so that this file never imports character-sync.mjs, which imports it.
 * It does nothing until then, as `characterChanged` itself does while this client can't send.
 * @type {(actor: Actor|null, changes?: object) => void}
 */
let characterChanged = () => {};

/**
 * What sends a campaign whose app has started or stopped taking Wild Shape, or since 0.54.0 changed
 * the format it takes, every character again: character-sync.mjs's `wildShapeTermsChanged`, handed
 * over with `characterChanged`, for the same reason. It does nothing until then, as
 * `wildShapeTermsChanged` itself does while this client can't send.
 * @type {(campaignId: string) => void}
 */
let wildShapeTermsChanged = () => {};

/**
 * Let module.mjs hand over the two functions of character-sync.mjs this file calls: registered
 * once, as it loads.
 * @param {object} senders
 * @param {(actor: Actor|null, changes?: object) => void} senders.characterChanged
 * @param {(campaignId: string) => void} senders.wildShapeTermsChanged
 * @returns {void}
 */
export function registerSheetSenders(senders) {
  characterChanged = senders.characterChanged;
  wildShapeTermsChanged = senders.wildShapeTermsChanged;
}

/**
 * May a campaign's players use Wild Shape from the app: by its own switch, under dnd5e.
 * @param {Campaign} campaign
 * @returns {boolean}
 */
export function wildShapeOn(campaign) {
  return (campaign?.wildShape === true) && (game.system?.id === "dnd5e");
}

/**
 * Note the format a campaign's app takes Wild Shape in: `features.wildShape`, 1 or later. One that
 * says nothing of it, as an older or rolled back app, is fetched from for it no longer, and is sent
 * its characters' own sheets. An answer to a heartbeat that changes it, since 0.54.0 the format as
 * well as whether, sends the campaign's sheets again, with or without their forms, and with or
 * without known forms from anywhere; a hello's are sent after it anyway.
 * @param {string} campaignId
 * @param {object|null} features
 * @param {string} [type]   The event answered.
 * @returns {void}
 */
export function noteWildShapeReader(campaignId, features, type) {
  const format = features?.wildShape;
  const was = readers.get(campaignId) ?? 0;
  if ( Number.isInteger(format) && (format >= 1) ) readers.set(campaignId, format);
  else readers.delete(campaignId);
  if ( (was !== (readers.get(campaignId) ?? 0)) && (type !== EVENTS.HELLO) ) wildShapeTermsChanged(campaignId);
}

/**
 * Does a campaign's app take Wild Shape, and a shaped character's sheet?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function wildShapeReader(campaignId) {
  return readers.has(campaignId);
}

/**
 * Does a campaign's app take known forms from anywhere, since 0.54.0: its latest answer said
 * `wildShape` 2 or more?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function anywhereReader(campaignId) {
  return (readers.get(campaignId) ?? 0) >= ANYWHERE_FORMAT;
}

/* -------------------------------------------- */
/*  The rules                                   */
/* -------------------------------------------- */

/**
 * A druid's Wild Shape: her feature with the identifier `wild-shape` and its Transform activity, on
 * her own actor; the first by sort, where a homebrew copy makes two.
 * @param {Actor|null|undefined} actor
 * @returns {{item: Item, activity: object}|null}
 */
export function wildShapeItemOf(actor) {
  const items = Array.from(actor?.items ?? [])
    .filter(item => (item.type === "feat") && (item.system?.identifier === "wild-shape"))
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  for ( const item of items ) {
    const activity = Array.from(item.system?.activities ?? []).find(each => each.type === "transform");
    if ( activity ) return { item, activity };
  }
  return null;
}

/**
 * What the 2024 rules allow a druid now, from her own class and scale values: null for an actor
 * with no 2024 Wild Shape. Moon by her subclass's identifier, `moon`, as dnd5e's preset reads it.
 * @param {Actor|null|undefined} actor
 * @returns {{item: Item, activity: object, level: number, moon: boolean, cr: number, count: number,
 *   fly: boolean, hours: number, temp: number, acFloor: number|null}|null}
 */
export function wildShapeRules(actor) {
  const found = wildShapeItemOf(actor);
  const scale = actor?.system?.scale?.druid ?? {};
  const level = actor?.classes?.druid?.system?.levels ?? 0;
  if ( !found || !(level >= 2) || !Number.isFinite(scale["known-forms"]?.value) ) return null;
  const moon = (actor.getRollData().subclasses?.moon?.levels ?? 0) > 0;
  const cr = Math.max(scale["wild-shape"]?.value ?? 0, moon && (level >= 3) ? Math.floor(level / 3) : 0);
  const wis = actor.system.abilities?.wis?.mod ?? 0;
  return {
    ...found, level, moon, cr, count: scale["known-forms"].value, fly: level >= 8,
    hours: Math.floor(level / 2), temp: moon ? 3 * level : level, acFloor: moon ? 13 + wis : null
  };
}

/**
 * A druid's known forms: her Wild Shape's profiles that name a creature, in their order, while it
 * links forms (`transform.mode` ""); none while it's as dnd5e ships it, by Challenge Rating.
 * @param {object|null|undefined} activity   Her Wild Shape's Transform activity.
 * @returns {object[]}
 */
export function knownProfiles(activity) {
  if ( (activity?.transform?.mode ?? "cr") !== "" ) return [];
  return Array.from(activity.profiles ?? []).filter(profile => (typeof profile?.uuid === "string") && profile.uuid);
}

/* -------------------------------------------- */
/*  The pool                                    */
/* -------------------------------------------- */

/**
 * The compendium and entry a uuid names, if it names an Actor in one: `Compendium.<package>.<pack>.Actor.<id>`.
 * @param {unknown} uuid
 * @returns {{collection: string, id: string}|null}
 */
function packOf(uuid) {
  const parts = String(uuid ?? "").split(".");
  if ( (parts.length !== 5) || (parts[0] !== "Compendium") || (parts[3] !== "Actor") || !parts[4] ) return null;
  return { collection: `${parts[1]}.${parts[2]}`, id: parts[4] };
}

/**
 * Does a uuid name a Beast in one of the campaign's compendiums?
 * @param {unknown} uuid
 * @param {Campaign} campaign
 * @returns {boolean}
 */
export function inPool(uuid, campaign) {
  const found = packOf(uuid);
  return Boolean(found) && (campaign?.wildShapePacks ?? []).includes(found.collection);
}

/**
 * The campaign's compendiums its druids learn Beasts from, those of Actors the world has.
 * @param {Campaign} campaign
 * @returns {CompendiumCollection[]}
 */
export function poolOf(campaign) {
  return (campaign?.wildShapePacks ?? []).map(id => game.packs?.get(id)).filter(pack => pack?.documentName === "Actor");
}

/* -------------------------------------------- */
/*  Known forms from anywhere                   */
/* -------------------------------------------- */

/**
 * The id of the world actor a uuid names, exactly `Actor.<id>`; null for any other.
 * @param {unknown} uuid
 * @returns {string|null}
 */
function worldActorId(uuid) {
  const [kind, id, ...rest] = String(uuid ?? "").split(".");
  return ((kind === "Actor") && id && !rest.length) ? id : null;
}

/**
 * Has a user this level of permission on a document or a compendium, as core tests it? One that
 * can't be read is not held, never a throw: a throw would drop the druid's whole Wild Shape block.
 * @param {object|null|undefined} document   An actor, or a compendium.
 * @param {User} user
 * @param {string} level   "OBSERVER", "OWNER" and the like.
 * @returns {boolean}
 */
function hasLevel(document, user, level) {
  try {
    return document?.testUserPermission?.(user, level) === true;
  } catch {
    return false;
  }
}

/**
 * Where a known form comes from, by its uuid, since 0.54.0: a world actor (`Actor.<id>`), or an
 * Actor compendium (`Compendium.<package>.<pack>.Actor.<id>`), the document null where it isn't there
 * or, for a compendium, isn't one of Actors; null for a uuid of any other shape.
 * @param {unknown} uuid
 * @returns {{kind: "actor"|"pack", document: Actor|CompendiumCollection|null}|null}
 */
function sourceOf(uuid) {
  const id = worldActorId(uuid);
  if ( id ) return { kind: "actor", document: game.actors?.get?.(id) ?? null };
  const found = packOf(uuid);
  if ( !found ) return null;
  const pack = game.packs?.get?.(found.collection) ?? null;
  return { kind: "pack", document: (pack?.documentName === "Actor") ? pack : null };
}

/**
 * Is dnd5e's Allow Transformation on (`allowPolymorphing`), which lets players transform their own
 * actors? One that can't be read is off.
 * @returns {boolean}
 */
function isTransformationAllowed() {
  try {
    return game.settings.get("dnd5e", "allowPolymorphing") === true;
  } catch {
    return false;
  }
}

/**
 * May a user create actors, core's Create New Actors (`ACTOR_CREATE`), as a player's own
 * transformation makes one? False where it can't be told.
 * @param {User} user
 * @returns {boolean}
 */
function mayCreateActors(user) {
  try {
    return user?.hasPermission?.("ACTOR_CREATE") === true;
  } catch {
    return false;
  }
}

/**
 * May each of a character's players observe a known form, since 0.54.0: the world actor, or the
 * compendium it's in, at Observer or more? Limited or None is not shared. False where she has no
 * player (`characterPlayers`), or the form's source isn't there or is of another shape.
 * @param {unknown} uuid
 * @param {Actor} original   The character, herself.
 * @returns {boolean}
 */
export function canPlayersSee(uuid, original) {
  const document = sourceOf(uuid)?.document;
  const players = characterPlayers(original);
  return Boolean(document) && (players.length > 0) && players.every(user => hasLevel(document, user, "OBSERVER"));
}

/**
 * Why a known form from anywhere else is used only in Foundry, since 0.54.0; null where each of the
 * character's players could use it there, as dnd5e lets a player: its `transformInto` refuses one
 * without Allow Transformation and makes the new actor as them, which core allows only with Create
 * New Actors, and its Transform activity's `canTransform` asks both. Each of her players is asked,
 * since a command names no Foundry user. The first reason that holds, from the form's own to the
 * table's: "source", its uuid names neither a world actor nor an Actor compendium's entry; "gone",
 * the world actor isn't there, or the compendium isn't, or isn't one of Actors; "owner", she has no
 * player, or one isn't her Owner; "permission", one may not observe the world actor or the
 * compendium; "transformation", Allow Transformation is off; "create", one lacks Create New Actors.
 * A compendium's entry isn't looked for here, so one hidden is never told apart from one gone: a
 * usable form whose entry is gone is listed `found: false` once its load fails, and a change into
 * it is refused "gone". Never throws.
 * @param {unknown} uuid
 * @param {Actor} original   The character, herself.
 * @returns {"source"|"gone"|"owner"|"permission"|"transformation"|"create"|null}
 */
export function foundryOnlyWhy(uuid, original) {
  const source = sourceOf(uuid);
  if ( !source ) return "source";
  if ( !source.document ) return "gone";
  const players = characterPlayers(original);
  if ( !players.length || !players.every(user => hasLevel(original, user, "OWNER")) ) return "owner";
  if ( !canPlayersSee(uuid, original) ) return "permission";
  if ( !isTransformationAllowed() ) return "transformation";
  if ( !players.every(user => mayCreateActors(user)) ) return "create";
  return null;
}

/**
 * The campaigns' characters, once each, with a known form for which `test` holds, whatever their
 * campaign's switch, as their sheets' Wild Shape block is sent whatever it.
 * @param {(profile: object, campaign: Campaign) => boolean} test
 * @returns {Actor[]}
 */
function knowingCharacters(test) {
  const found = new Map();
  for ( const campaign of getCampaigns() ) {
    for ( const id of campaign.characters ) {
      const actor = found.has(id) ? null : game.actors.get(id);
      if ( !actor ) continue;
      if ( knownProfiles(wildShapeItemOf(actor)?.activity).some(profile => test(profile, campaign)) ) found.set(id, actor);
    }
  }
  return Array.from(found.values());
}

/**
 * A world actor made, changed or deleted, since 0.54.0: each campaign character with a known form
 * it is sent again, on the bridge, as whether her players could use it in Foundry, or what it is,
 * may have changed. A compendium's actor is left be: a form from a compendium is loaded once a
 * session. `characterChanged` posts only a sheet that changed.
 * @param {Actor|null|undefined} actor
 * @returns {void}
 */
export function formSourceChanged(actor) {
  if ( !canSend() || !actor?.id || actor.compendium ) return;
  for ( const character of knowingCharacters(profile => profile.uuid === actor.uuid) ) characterChanged(character);
}

/**
 * A world setting stored or changed, since 0.54.0: where it's one that decides whether a known form
 * from anywhere else is used from the app (`FORM_SETTINGS`), each campaign character with such a form
 * is sent again, on the bridge. Core's roles' permissions, a user's, and a character's ownership
 * send every character already (character-sync.mjs).
 * @param {Setting} setting
 * @returns {void}
 */
export function formSettingChanged(setting) {
  if ( !FORM_SETTINGS.includes(setting?.key) || !canSend() ) return;
  for ( const character of knowingCharacters((profile, campaign) => !inPool(profile.uuid, campaign)) ) characterChanged(character);
}

/**
 * A known form's entry, with the fields it's judged by, read now: a compendium's index entry, or
 * since 0.54.0 a world actor as it stands; null where it's gone, or its compendium is.
 * @param {string} uuid
 * @returns {Promise<{entry: object, pack: CompendiumCollection|null}|null>}
 */
export async function entryOf(uuid) {
  const id = worldActorId(uuid);
  if ( id ) {
    const actor = game.actors?.get?.(id) ?? null;
    return actor ? { entry: actor, pack: null } : null;
  }
  const found = packOf(uuid);
  const pack = found ? game.packs?.get(found.collection) : null;
  if ( !pack ) return null;
  const index = await pack.getIndex({ fields: INDEX_FIELDS });
  const entry = index?.get?.(found.id) ?? null;
  return entry ? { entry, pack } : null;
}

/**
 * May a druid learn, or change into, this Beast now, by the 2024 rules: a stat block of type Beast,
 * not a swarm, with a Challenge Rating within hers, no Fly Speed before level 8 (in dnd5e 5's shape
 * or 6's), and not a spell's, an item's or a summon's creature, as a pack folder (or one within
 * one) named so says, or since 0.54.0 a world folder for a world actor. Read the same of an index
 * entry and of a loaded document.
 * @param {object|null} entry
 * @param {object|null} rules    wildShapeRules'.
 * @param {CompendiumCollection|null} [pack]   Its compendium, whose folders it's in; none for a
 *                                             world actor, whose folder is its own document.
 * @returns {boolean}
 */
export function eligible(entry, rules, pack=null) {
  if ( !entry || !rules || (entry.type !== "npc") ) return false;
  const details = entry.system?.details ?? {};
  if ( (details.type?.value !== "beast") || details.type?.swarm ) return false;
  if ( !Number.isFinite(details.cr) || (details.cr > rules.cr) ) return false;
  if ( !rules.fly && flies(entry.system?.attributes?.movement) ) return false;
  return !inNotFormFolder(entry, pack);
}

/**
 * Has a creature a Fly Speed: under `movement.fly`, as dnd5e 5 keeps it and dnd5e 6's prepared
 * documents read it, or `movement.speeds.fly`, as dnd5e 6 saves it, which an index entry holds as
 * saved; either, as dnd5e 6's own Compendium Browser asks.
 * @param {object} [movement]
 * @returns {boolean}
 */
function flies(movement) {
  return [movement?.fly, movement?.speeds?.fly].some(speed => Number(speed) > 0);
}

/**
 * Is an entry in a pack folder whose creatures are no form, or in a folder within one? Since 0.54.0
 * a world actor too, by its folder's document and that folder's own.
 * @param {object} entry
 * @param {CompendiumCollection|null} pack
 * @returns {boolean}
 */
function inNotFormFolder(entry, pack) {
  const folders = pack?.folders;
  const folderOf = value => ((typeof value === "string") ? (folders?.get?.(value) ?? null) : (value ?? null));
  let folder = folderOf(entry.folder ?? entry._source?.folder);
  for ( let depth = 0; folder && (depth < 32); depth++ ) {
    if ( NOT_FORM_FOLDERS.includes(folder.name) ) return true;
    folder = folderOf(folder.folder);
  }
  return false;
}

/**
 * The Beasts a druid may learn now, from the campaign's compendiums, for the app's list: each with
 * what its index says, sorted by Challenge Rating then name, at most MOST_FORMS, with whether there
 * were more, and her limits. Nothing is loaded but the indexes.
 * @param {Campaign} campaign
 * @param {Actor} character
 * @returns {Promise<{forms: object[], more: boolean, limits: {count: number, cr: number, fly: boolean}}>}
 */
export async function beastsFor(campaign, character) {
  const rules = wildShapeRules(character);
  const known = new Set(knownProfiles(rules?.activity).map(profile => profile.uuid));
  const found = [];
  for ( const pack of poolOf(campaign) ) {
    const index = await pack.getIndex({ fields: INDEX_FIELDS });
    for ( const entry of index ?? [] ) {
      if ( !eligible(entry, rules, pack) ) continue;
      const uuid = entry.uuid ?? `Compendium.${pack.collection}.Actor.${entry._id}`;
      found.push({
        uuid, name: entry.name, img: entry.img ?? null, size: sizeLabel(entry), cr: entry.system.details.cr,
        ac: indexAc(entry), speeds: speedsOf(entry.system?.attributes?.movement), known: known.has(uuid)
      });
    }
  }
  found.sort((a, b) => (a.cr - b.cr) || a.name.localeCompare(b.name, game.i18n.lang));
  return {
    forms: found.slice(0, MOST_FORMS),
    more: found.length > MOST_FORMS,
    limits: { count: rules?.count ?? 0, cr: rules?.cr ?? 0, fly: rules?.fly ?? false }
  };
}

/**
 * A Beast's armor class as its index has it: its flat one where it's natural or flat, ten and its
 * Dexterity modifier where it's worked out by default, as a stat block's is with no armour; else null.
 * @param {object} entry
 * @returns {number|null}
 */
function indexAc(entry) {
  const ac = entry.system?.attributes?.ac ?? {};
  if ( ["natural", "flat"].includes(ac.calc) ) return finite(Number(ac.flat));
  const dex = entry.system?.abilities?.dex?.value;
  return ((ac.calc ?? "default") === "default") && Number.isFinite(dex) ? 10 + Math.floor((dex - 10) / 2) : null;
}

/**
 * A creature's size, as dnd5e labels it.
 * @param {object} creature   An actor or an index entry.
 * @returns {string|null}
 */
export function sizeLabel(creature) {
  const size = CONFIG.DND5E?.actorSizes?.[creature?.system?.traits?.size];
  return size ? (localize(size.label ?? size) || null) : null;
}

/**
 * Speeds, as the sheet labels them: "Walk 40 ft". Read from a loaded document, prepared, or from an
 * index entry, which holds them as saved: dnd5e 5 and 6 save each speed as a formula, "40", and the
 * units as null for the world's default, which only a prepared document has as its number and "ft".
 * So a speed saved as a plain number is read as one, any other formula left out, and missing units
 * are the world's default length, as dnd5e prepares them.
 * @param {object} [movement]
 * @returns {string[]}
 */
function speedsOf(movement) {
  if ( !movement ) return [];
  const asSaved = speeds => {
    if ( !speeds || (typeof speeds !== "object") ) return speeds;
    const read = { ...speeds };
    for ( const key of Object.keys(CONFIG.DND5E?.movementTypes ?? {}) ) {
      if ( typeof read[key] === "string" ) read[key] = /^\s*\d+(\.\d+)?\s*$/.test(read[key]) ? Number(read[key]) : null;
    }
    return read;
  };
  const read = asSaved(movement);
  if ( movement.speeds ) read.speeds = asSaved(movement.speeds);
  read.units ??= defaultLength();
  return traitsOf({ system: { attributes: { movement: read } } }).find(trait => trait.id === "speeds")?.values ?? [];
}

/**
 * The world's default unit of length, as dnd5e prepares a creature's speeds with it: "ft", or "m"
 * where the world uses metric lengths; null where dnd5e can't say.
 * @returns {string|null}
 */
function defaultLength() {
  try {
    return globalThis.dnd5e?.utils?.defaultUnits?.("length") ?? null;
  } catch {
    return null;
  }
}

/* -------------------------------------------- */
/*  Known forms' summaries                      */
/* -------------------------------------------- */

/**
 * A known form's summary: a compendium's loaded once on this client and kept for the session,
 * undefined while it loads, which sends the character's sheet again once it's done, null where it
 * can't be loaded; since 0.54.0 a world actor's read as it stands, never kept, null where it's gone.
 * @param {string} uuid
 * @param {Actor} original   Whose sheet waits on it.
 * @returns {object|null|undefined}
 */
export function formSummary(uuid, original) {
  const id = worldActorId(uuid);
  if ( id ) {
    const actor = game.actors?.get?.(id) ?? null;
    return actor ? summarise(actor) : null;
  }
  const held = summaries.get(uuid);
  if ( (held !== undefined) && !(held instanceof Promise) ) return held;
  if ( !waiting.has(uuid) ) waiting.set(uuid, new Set());
  if ( original?.id ) waiting.get(uuid).add(original.id);
  if ( !held ) summaries.set(uuid, load(uuid));
  return undefined;
}

/**
 * Load a compendium form and summarise it, then send again each character waiting on it.
 * @param {string} uuid
 * @returns {Promise<void>}
 */
async function load(uuid) {
  let document = null;
  try {
    document = await fromUuid(uuid);
  } catch {
    document = null;
  }
  summaries.set(uuid, (document?.documentName === "Actor") ? summarise(document) : null);
  const ids = waiting.get(uuid) ?? new Set();
  waiting.delete(uuid);
  for ( const id of ids ) characterChanged(game.actors.get(id) ?? null);
}

/**
 * What a known form's sheet entry says of it, from the prepared document: its name, portrait, size,
 * Challenge Rating, armor class, speeds and first attack, and what it's judged by.
 * @param {Actor} source
 * @returns {object}
 */
function summarise(source) {
  const system = source.system ?? {};
  return {
    name: source.name,
    img: source.img ?? null,
    size: sizeLabel(source),
    cr: finite(system.details?.cr),
    ac: finite(system.attributes?.ac?.value),
    speeds: speedsOf(system.attributes?.movement),
    attack: attackOf(source),
    facts: {
      type: source.type,
      system: {
        details: { cr: system.details?.cr, type: { value: system.details?.type?.value, swarm: system.details?.type?.swarm } },
        attributes: { movement: { fly: system.attributes?.movement?.fly, speeds: { fly: system.attributes?.movement?.speeds?.fly } } }
      },
      folder: source.folder?.id ?? source._source?.folder ?? source.folder ?? null
    }
  };
}

/**
 * A creature's first attack, its items in their sort order: its name, bonus to hit and damage.
 * @param {Actor} source
 * @returns {{name: string, toHit: number|null, damage: string|null}|null}
 */
function attackOf(source) {
  const items = Array.from(source.items ?? []).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  for ( const item of items ) {
    const activity = Array.from(item.system?.activities ?? []).find(each => each.type === "attack");
    if ( activity ) return { name: item.name, toHit: toHitOf(activity), damage: damageOf(activity)[0]?.formula ?? null };
  }
  return null;
}

/**
 * A known form's name for the app: its profile's own, which dnd5e leaves blank for a form added by
 * a drop on its sheet, using the source's name instead; else, never loading it, the name the
 * character's players could see already: a pool form's from its compendium's index, another
 * compendium's where each of them may observe that compendium, a world actor's where each may
 * observe the actor; else the words for a form from Foundry, a bare name as any other, which the
 * app gives "a" or "an" as it does a Beast's.
 * @param {object} profile
 * @param {Actor} original
 * @param {Campaign} campaign
 * @returns {string}
 */
export function formName(profile, original, campaign) {
  if ( String(profile?.name ?? "").trim() ) return profile.name;
  const players = playerOwners(original);
  const seenBy = document => Boolean(players.length) && players.every(user => document?.testUserPermission?.(user, "OBSERVER"));
  const found = packOf(profile?.uuid);
  let name = null;
  if ( found ) {
    const pack = game.packs?.get(found.collection);
    if ( pack && (inPool(profile.uuid, campaign) || seenBy(pack)) ) name = pack.index?.get?.(found.id)?.name ?? null;
  } else {
    const id = worldActorId(profile?.uuid);
    const actor = id ? game.actors.get(id) : null;
    if ( actor && seenBy(actor) ) name = actor.name;
  }
  return name || localize("SENDINGSTONE.WildShape.FromFoundry");
}

/**
 * Does a known form fit a druid now: a compendium's by its loaded document where it has been, else
 * by its pack's index as it stands, false where neither says; since 0.54.0 a world actor's as it
 * stands, false where it's gone.
 * @param {string} uuid
 * @param {object|null|undefined} summary
 * @param {object} rules
 * @returns {boolean}
 */
export function fitsNow(uuid, summary, rules) {
  const id = worldActorId(uuid);
  if ( id ) {
    const actor = game.actors?.get?.(id) ?? null;
    return actor ? eligible(actor, rules) : false;
  }
  const found = packOf(uuid);
  const pack = found ? (game.packs?.get(found.collection) ?? null) : null;
  if ( summary?.facts ) return eligible(summary.facts, rules, pack);
  const entry = pack?.index?.get?.(found.id);
  return entry?.system ? eligible(entry, rules, pack) : false;
}

/* -------------------------------------------- */
/*  The record                                  */
/* -------------------------------------------- */

/**
 * The profile of a druid's known forms that names this creature, if one does.
 * @param {Actor} original
 * @param {string} uuid
 * @returns {string|null}
 */
function profileOf(original, uuid) {
  return knownProfiles(wildShapeItemOf(original)?.activity).find(profile => profile.uuid === uuid)?._id ?? null;
}

/**
 * Write the record into a form's creation data, before dnd5e creates it, whoever transforms and from
 * wherever: what it is, when it began, how long the rules give it where they time it, the profile
 * and command it was made for, and what she had going in, which a form made from a form inherits;
 * since module 0.49.0 with `formEffects`, the effects the form is made with that aren't hers, each
 * later creature's own added along a chain (`chainedBaseline`), and `expired`, those of her effects
 * it carries that had already run out. A form made from a form that has no record gets her baseline
 * as it stands, with neither. Since module 0.58.0 a form made from a form keeps the earlier's
 * `changed`, the fields of her effects changed on it (`noteChangedInForm`).
 * @param {Actor} host       The actor transformed: she, or a form of hers.
 * @param {Actor} source     What it's transformed into.
 * @param {object} data      The creation data, mutated.
 * @param {object} settings  dnd5e's TransformationSetting.
 * @param {object} options   The creation's options, `sendingStone` the app's.
 * @returns {void}
 */
export function record(host, source, data, settings, options) {
  const original = originalOf(host) ?? host;
  const wild = (settings?.preset === "wildshape") && Boolean(original.classes?.druid);
  const rules = wild ? wildShapeRules(original) : null;
  const chained = transformed(host);
  const earlier = chained ? host.getFlag(MODULE_ID, "form") : null;
  const now = game.time?.worldTime ?? 0;
  let baseline = null;
  if ( chained ) baseline = earlier?.baseline ? chainedBaseline(earlier.baseline, host, data) : baselineOf(original, data);
  else {
    const hers = baselineOf(original, data);
    const ranOut = new Set(expiredOf(original));
    baseline = { ...hers, formEffects: formEffectsOf(host, data), expired: hers.effects.filter(id => ranOut.has(id)) };
  }
  data.flags ??= {};
  data.flags[MODULE_ID] = { ...(data.flags[MODULE_ID] ?? {}), form: {
    kind: wild ? "wildShape" : "other",
    uuid: source.uuid, name: source.name, img: source.img ?? null,
    cr: finite(source.system?.details?.cr), type: source.system?.details?.type?.label || null,
    size: sizeLabel(source), startedAt: now,
    hours: rules ? rules.hours : null, endsAt: rules ? now + (rules.hours * 3600) : null,
    profile: options?.sendingStone?.profile ?? profileOf(original, source.uuid),
    request: options?.sendingStone?.request ?? null,
    baseline,
    ...(earlier?.changed ? { changed: earlier.changed } : {})
  } };
  if ( options?.sendingStone?.request ) tokenData.set(options.sendingStone.request, foundry.utils.deepClone(data.prototypeToken));
}

/**
 * What she had going in, for the carry-back's sums: her hit points and temporary ones; each of her
 * items the form keeps, its uses spent and each activity's; each class's hit dice spent; her Heroic
 * Inspiration, exhaustion and death saves; which of her own effects the form carries; and each of
 * her spell slot pools' value. `record` adds `formEffects` and `expired` to it, since module 0.49.0.
 * @param {Actor} original
 * @param {object} data   The form's creation data.
 * @returns {object}
 */
function baselineOf(original, data) {
  const kept = new Set((data.items ?? []).map(item => item?._id));
  const carried = new Set((data.effects ?? []).map(effect => effect?._id));
  const attributes = original.system?.attributes ?? {};
  const items = {};
  for ( const item of original.items ?? [] ) {
    if ( kept.has(item.id) ) items[item.id] = countsOf(item);
  }
  return {
    hp: finite(attributes.hp?.value) ?? 0,
    temp: finite(attributes.hp?.temp) ?? 0,
    items,
    hd: hitDiceOf(original),
    inspiration: attributes.inspiration === true,
    exhaustion: finite(attributes.exhaustion) ?? 0,
    death: { success: finite(attributes.death?.success) ?? 0, failure: finite(attributes.death?.failure) ?? 0 },
    effects: ownEffects(original).map(effect => effect.id).filter(id => carried.has(id)),
    spells: slotsOf(original)
  };
}

/**
 * Each spell slot pool's value, of those with a maximum, as dnd5e's return copies them.
 * @param {Actor} actor
 * @returns {Record<string, number>}
 */
function slotsOf(actor) {
  return Object.fromEntries(Object.entries(actor?.system?.spells ?? {})
    .filter(([, pool]) => finite(pool?.max)).map(([key, pool]) => [key, finite(pool.value) ?? 0]));
}

/**
 * An item's uses spent, and each of its activities'.
 * @param {Item} item
 * @returns {{spent: number, activities: Record<string, number>}}
 */
function countsOf(item) {
  const activities = {};
  for ( const activity of item.system?.activities ?? [] ) {
    if ( Number.isFinite(activity?.uses?.spent) ) activities[activity.id] = activity.uses.spent;
  }
  return { spent: finite(item.system?.uses?.spent) ?? 0, activities };
}

/**
 * Each class's hit dice spent, by the class item's id.
 * @param {Actor} actor
 * @returns {Record<string, number>}
 */
function hitDiceOf(actor) {
  return Object.fromEntries(Array.from(actor.items ?? []).filter(item => item.type === "class")
    .map(item => [item.id, finite(item.system?.hd?.spent) ?? 0]));
}

/**
 * An actor's own effects, not its items'.
 * @param {Actor} actor
 * @returns {ActiveEffect[]}
 */
function ownEffects(actor) {
  return Array.from(actor?.effects ?? []);
}

/**
 * One of an actor's own effects, by its id, as it stands now.
 * @param {Actor} actor
 * @param {string} id
 * @returns {ActiveEffect|null}
 */
function ownEffect(actor, id) {
  return actor?.effects?.get?.(id) ?? null;
}

/* -------------------------------------------- */
/*  Tokens                                      */
/* -------------------------------------------- */

/**
 * The token's own props dnd5e keeps on a change: its bars, name display, link and disposition, and
 * where it stands; under dnd5e 6 its level too.
 * @returns {string[]}
 */
function selfKeys() {
  return [...FROM_SELF, ...standingKeys()];
}

/**
 * Where a token stands, as it's left on a return: its rotation, elevation and visibility, and under
 * dnd5e 6 its level.
 * @returns {string[]}
 */
function standingKeys() {
  const keys = ["rotation", "elevation", "hidden"];
  return String(game.system?.version ?? "").startsWith("6") ? [...keys, "level"] : keys;
}

/** The token's own props dnd5e keeps on a change and puts back on a return. */
const FROM_SELF = ["bar1", "bar2", "displayBars", "displayName", "actorLink", "disposition"];

/** The token props and texture props dnd5e takes from the creature changed into. */
const SOURCE_KEYS = ["width", "height", "alpha", "lockRotation", "ring"];
const TEXTURE_KEYS = ["offsetX", "offsetY", "scaleX", "scaleY", "src", "tint"];

/**
 * Switch a character's linked tokens to her form on every scene, by dnd5e's own recipe, from
 * exactly the partial token data dnd5e built for the change: where each stands left as it is. What
 * it was is kept for its return, but where it stands, as dnd5e 6 keeps it, so a token the
 * Gamemaster hid or turned while she was shaped stays so.
 * @param {Actor} original
 * @param {Actor} form
 * @param {string} request   The command's id, which the token data was kept by.
 * @returns {Promise<void>}
 */
export async function switchTokens(original, form, request) {
  const data = tokenData.get(request);
  tokenData.delete(request);
  if ( !data ) return;
  const name = form.getFlag(MODULE_ID, "form")?.name ?? form.name;
  const keys = selfKeys();
  for ( const scene of game.scenes ?? [] ) {
    const tokens = Array.from(scene.tokens ?? []).filter(token => token.actorLink && (token.actorId === original.id));
    if ( !tokens.length ) continue;
    const updates = tokens.map(token => {
      const update = foundry.utils.deepClone(data);
      update._id = token.id;
      update.actorId = form.id;
      update.actorLink = true;
      for ( const key of keys ) update[key] = token[key];
      update.name = `${token.name} (${name})`;
      foundry.utils.setProperty(update, "flags.dnd5e.originalActor", original.id);
      foundry.utils.setProperty(update, "flags.dnd5e.isPolymorphed", true);
      if ( !token.flags?.dnd5e?.previousTokenData ) {
        const previous = { texture: {} };
        for ( const key of [...SOURCE_KEYS, ...FROM_SELF, "name"] ) previous[key] = token[key];
        for ( const key of TEXTURE_KEYS ) previous.texture[key] = token.texture?.[key];
        foundry.utils.setProperty(update, "flags.dnd5e.previousTokenData", previous);
      }
      return update;
    });
    await scene.updateEmbeddedDocuments("Token", updates);
  }
}

/**
 * Forget the token data kept for a change that didn't happen.
 * @param {string} request
 * @returns {void}
 */
export function forgetTokenData(request) {
  tokenData.delete(request);
}

/**
 * Put back on every scene each token still naming one of these forms, as dnd5e's return puts back
 * the viewed scene's: her own token data, with what the token was before it changed, where it
 * stands and its own elevation, visibility and rotation (and level) left as they are now, over what
 * was kept of them at the change (as dnd5e 6 does): a token hidden while she was shaped stays
 * hidden.
 * @param {string[]} ids   The forms, a chain's earlier ones among them.
 * @param {Actor} original
 * @returns {Promise<void>}
 */
export async function restoreTokens(ids, original) {
  const named = new Set(ids);
  let base = null;
  for ( const scene of game.scenes ?? [] ) {
    const tokens = Array.from(scene.tokens ?? []).filter(token => named.has(token.actorId));
    if ( !tokens.length ) continue;
    base ??= (await original.getTokenDocument()).toObject();
    const updates = tokens.map(token => {
      const update = foundry.utils.deepClone(base);
      update._id = token.id;
      foundry.utils.mergeObject(update, foundry.utils.deepClone(token.flags?.dnd5e?.previousTokenData ?? {}));
      for ( const key of ["elevation", "hidden", "rotation", "level"] ) {
        if ( token[key] !== undefined ) update[key] = token[key];
        else delete update[key];
      }
      delete update.x;
      delete update.y;
      return update;
    });
    await scene.updateEmbeddedDocuments("Token", updates, { diff: false, recursive: false });
  }
}

/* -------------------------------------------- */
/*  What comes back                             */
/* -------------------------------------------- */

/**
 * What the carry-back reads, taken from the form and from her before anything changes: the form's
 * counts, conditions, effects and spell slots, her own hit points and spell slots now, the record's
 * baseline, whether dnd5e's return copies the form's slots over hers, and the forms whose tokens go
 * back: this one, and each earlier form of its chain, live or noted as hers when it was deleted.
 * Since module 0.49.0 the effects gained in form too (`gained`, each as the data to put on her),
 * those of them that couldn't be read (`unread`, each by its name, with what it threw) and those run
 * out on it (`expired`), as plain data: the form is gone when a deletion by hand reads it. Since
 * module 0.58.0, of a Wild Shape, the concentrations begun in form (`moved`, each as the data to put
 * on her), what they keep up elsewhere (`dependents`, `dependentsOf`'s), and her effects changed on
 * it (`changed`, `changedInForm`'s).
 * @param {Actor} form
 * @param {Actor} original
 * @returns {object}
 */
export function snapshot(form, original) {
  const record = form.getFlag(MODULE_ID, "form") ?? {};
  const attributes = form.system?.attributes ?? {};
  const items = {};
  for ( const item of form.items ?? [] ) items[item.id] = countsOf(item);
  const effects = ownEffects(form);
  const chain = id => (id !== original.id) && (game.actors.get(id) ? madeForm(game.actors.get(id), original) : (endedForms.get(id) === original.id));
  const ids = [form.id, ...(form.getFlag("dnd5e", "previousActorIds") ?? []).filter(id => id && chain(id))];
  const begun = (record.kind === "wildShape") ? begunInForm(form, record.baseline ?? null, ids, original) : { moved: [], unread: [] };
  const { gained, unread } = gainedOf(form, record.baseline ?? null, ids, original, begun.moved);
  const changed = (record.kind === "wildShape") ? changedInForm(form, record, ids, original) : { changed: [], unread: [] };
  return {
    formId: form.id,
    name: record.name ?? form.name,
    hours: Number.isFinite(record.hours) ? record.hours : null,
    ids,
    baseline: record.baseline ?? null,
    slotsCopied: copiesSlots(form),
    form: {
      hp: finite(attributes.hp?.value) ?? 0,
      temp: finite(attributes.hp?.temp) ?? 0,
      items,
      hd: hitDiceOf(form),
      inspiration: attributes.inspiration === true,
      exhaustion: finite(attributes.exhaustion) ?? 0,
      death: { success: finite(attributes.death?.success) ?? 0, failure: finite(attributes.death?.failure) ?? 0 },
      effects: effects.map(effect => effect.id),
      conditions: effects.map(effect => ({ id: effect.id, status: keptStatusOf(effect), name: effect.name })).filter(each => each.status),
      gained,
      unread: [...begun.unread, ...unread, ...changed.unread],
      moved: begun.moved,
      changed: changed.changed,
      dependents: dependentsOf(form, begun.moved, ids, original),
      expired: expiredOf(form),
      spells: slotsOf(form)
    },
    own: ownOf(original)
  };
}

/**
 * What the concentrations begun in form keep up elsewhere, since module 0.58.0, each with what ties
 * it to her own copy: for each one moved, each copy of it on the form and on each earlier form of the
 * chain still in the world (a Wolf's and the Bear's made from it), each document its
 * `getDependents()` gives that can be written, isn't on her or on a form of the chain (carried with
 * what was gained), and still depends on that copy by its own `flags.dnd5e.dependentOn`, as dnd5e's
 * registry of dependents may list one tied elsewhere since; once each. One that can't be read is left
 * out, and logged by its name.
 * @param {Actor} form
 * @param {object[]} moved     `begunInForm`'s.
 * @param {string[]} ids       The form's id, and each earlier form's of its chain.
 * @param {Actor} original
 * @returns {{uuid: string, name: string, movedId: string, key: string, to: string, changes: object, undo: object}[]}
 */
function dependentsOf(form, moved, ids, original) {
  if ( !moved.length ) return [];
  const held = heldOf(original, moved.map(data => data._id));
  const actors = [...new Set([form, ...ids.slice(1).map(id => game.actors.get(id))])].filter(Boolean);
  const found = new Map();
  for ( const { _id: movedId } of moved ) {
    const to = `${original.uuid}.ActiveEffect.${movedId}`;
    for ( const actor of actors ) {
      const copy = ownEffect(actor, movedId);
      if ( !copy ) continue;
      const key = copy.uuid;
      let dependents = [];
      try {
        dependents = Array.from(copy.getDependents?.() ?? []);
      } catch (err) {
        console.error(`${MODULE_ID} | Could not keep ${copy.name} tied to ${original.name}`, err);
      }
      for ( const doc of dependents ) {
        try {
          if ( !doc?.uuid || found.has(doc.uuid) || (typeof doc.update !== "function") ) continue;
          const holder = (doc.parent?.documentName === "Item") ? doc.parent.parent : doc.parent;
          if ( (holder?.documentName === "Actor") && ((holder.id === original.id) || ids.includes(holder.id)) ) continue;
          if ( doc.flags?.dnd5e?.dependentOn !== key ) continue;
          found.set(doc.uuid, {
            uuid: doc.uuid, name: doc.name ?? doc.uuid, movedId, key, to, ...dependentChanges(doc.toObject(), key, to, ids, original.uuid, held)
          });
        } catch (err) {
          console.error(`${MODULE_ID} | Could not keep ${doc?.name} tied to ${original.name}`, err);
        }
      }
    }
  }
  return Array.from(found.values());
}

/**
 * What she has of her own now that dnd5e's return copies the form's over: her hit points and
 * temporary ones, and her spell slots.
 * @param {Actor} original
 * @returns {{hp: number, temp: number, spells: Record<string, number>}}
 */
function ownOf(original) {
  const hp = original.system?.attributes?.hp ?? {};
  return { hp: finite(hp.value) ?? 0, temp: finite(hp.temp) ?? 0, spells: slotsOf(original) };
}

/**
 * Has her own hit points, temporary ones or a spell slot pool changed while she was shaped?
 * @param {object} kept   snapshot's.
 * @returns {boolean}
 */
function ownChanged(kept) {
  const b = kept?.baseline;
  if ( !b ) return false;
  if ( (kept.own.hp !== b.hp) || (kept.own.temp !== b.temp) ) return true;
  return Object.entries(b.spells ?? {}).some(([key, value]) => (key in kept.own.spells) && (kept.own.spells[key] !== value));
}

/**
 * Within a field's range.
 * @param {number} value
 * @param {number} min
 * @param {number} [max]
 * @returns {number}
 */
const clamp = (value, min, max=Infinity) => Math.min(Math.max(value, min), Number.isFinite(max) ? max : Infinity);

/**
 * Carry back what changed in form, added to what changed on her own actor meanwhile, so neither is
 * lost: her items' and their activities' uses, hit dice, exhaustion and death saves, as sums within
 * each field's range; Heroic Inspiration the form's where it changed in form; conditions gained in
 * form put on her, one effect each; and conditions and concentration that ended in form taken off
 * her. Each written only where it differs from what she has.
 *
 * Since module 0.49.0 effects too. Those gained in form are put on her first (`putGained`), with
 * nothing awaited before that write is sent: on a return made in Foundry this runs in dnd5e's own
 * hook, and the write must go ahead of dnd5e's deletion of the form, so that a caster's
 * concentration never finds itself keeping nothing up. And each of her effects the form carried
 * that is gone from it, or has run out on it, is deleted from her, where before only a condition or
 * a concentration was, which are still taken off only where gone: but a status effect's own that
 * comes back as no condition, Exhaustion's, which is counted, Bloodied's and Encumbered's, which
 * dnd5e keeps from her own numbers, or one put on by hand, as Burrowing's, Flying's, Hovering's or
 * another module's, which stays on her as it was. Since module 0.58.0 Dodging, Ethereal, Hiding,
 * Marked, Sleeping, Stable and the covers come back, and are taken off her where gone, as conditions
 * are (`keptStatusOf`). Run out on it means in form: one that had already run out as the form
 * was made, which the baseline's `expired` names, is left as it was, nothing having happened to it;
 * and where a baseline has no such list, as one recorded before 0.49.0, none is deleted for having
 * run out, as which ran out in form can't be told. Each is read again as its turn comes, as ending
 * a concentration deletes what it kept up on her, and deleted on its own, so one that can't be
 * never stops the next.
 *
 * Since module 0.58.0 too, each of her effects changed on the form (snapshot's `changed`) is written
 * back as the form left it, before the conditions, where she holds it still and it is neither gone
 * from the form nor run out on it, which take it off her instead; one that can't be written is logged
 * by its name, and never stops the rest. And a condition dnd5e brings as another's rider is left to
 * dnd5e (`putConditions`), and each condition put on or taken off, and each concentration ended, is
 * written alone, as the deletions are: one that can't be is logged by its name, and never stops the
 * rest of the return. Her concentrations gone from the form are ended before any condition is put
 * on her, so that dnd5e 6 never asks her to end one that is ending.
 * @param {object} kept       snapshot's.
 * @param {Actor} original
 * @param {object} [options]
 * @param {boolean} [options.gained]   Are the effects gained in form still to be put on her? Not
 *                                     where `endWildShape` put them on before dnd5e's return.
 * @returns {Promise<void>}
 */
export async function carryBack(kept, original, { gained=true }={}) {
  const b = kept?.baseline;
  if ( !b || !original ) return;
  if ( gained ) await putGained(kept, original);
  const f = kept.form;
  const options = { sendingStone: OWN };
  const sum = (h, fv, bv, max) => clamp((finite(h) ?? 0) + ((finite(fv) ?? 0) - (finite(bv) ?? 0)), 0, max);

  const updates = [];
  for ( const [id, base] of Object.entries(b.items ?? {}) ) {
    const item = original.items?.get?.(id);
    const inForm = f.items?.[id];
    if ( !item || !inForm ) continue;
    const update = {};
    const uses = item.system?.uses;
    if ( uses ) {
      const spent = sum(uses.spent, inForm.spent, base.spent, finite(Number(uses.max)) ?? Infinity);
      if ( spent !== (finite(uses.spent) ?? 0) ) update["system.uses.spent"] = spent;
    }
    for ( const activity of item.system?.activities ?? [] ) {
      if ( !Number.isFinite(activity?.uses?.spent) || !(activity.id in (base.activities ?? {})) ) continue;
      const spent = sum(activity.uses.spent, inForm.activities?.[activity.id], base.activities[activity.id],
        finite(Number(activity.uses.max)) ?? Infinity);
      if ( spent !== activity.uses.spent ) update[`system.activities.${activity.id}.uses.spent`] = spent;
    }
    if ( Object.keys(update).length ) updates.push({ _id: id, ...update });
  }
  for ( const [id, base] of Object.entries(b.hd ?? {}) ) {
    const item = original.items?.get?.(id);
    if ( !item || !(id in (f.hd ?? {})) ) continue;
    const spent = sum(item.system?.hd?.spent, f.hd[id], base, finite(item.system?.levels) ?? Infinity);
    if ( spent !== (finite(item.system?.hd?.spent) ?? 0) ) updates.push({ _id: id, "system.hd.spent": spent });
  }
  if ( updates.length ) await original.updateEmbeddedDocuments("Item", updates, options);

  const attributes = original.system?.attributes ?? {};
  const changes = {};
  const exhaustion = sum(attributes.exhaustion, f.exhaustion, b.exhaustion, 6);
  if ( exhaustion !== (finite(attributes.exhaustion) ?? 0) ) changes["system.attributes.exhaustion"] = exhaustion;
  for ( const key of ["success", "failure"] ) {
    const value = sum(attributes.death?.[key], f.death?.[key], b.death?.[key], 3);
    if ( value !== (finite(attributes.death?.[key]) ?? 0) ) changes[`system.attributes.death.${key}`] = value;
  }
  const inspiration = (f.inspiration !== b.inspiration) ? f.inspiration : (attributes.inspiration === true);
  if ( inspiration !== (attributes.inspiration === true) ) changes["system.attributes.inspiration"] = inspiration;
  if ( Object.keys(changes).length ) await original.update(changes, options);

  // Since module 0.58.0, her effects changed in form, each as the form left it, where she holds it
  // still and it is neither gone from the form nor run out on it (taken off below).
  const still = new Set(f.effects ?? []);
  const before = Array.isArray(b.expired) ? new Set(b.expired) : null;
  const ranOut = new Set(before ? Array.from(f.expired ?? []).filter(id => !before.has(id)) : []);
  const changedBack = Array.from(f.changed ?? []).filter(each => ownEffect(original, each?._id) && still.has(each._id) && !ranOut.has(each._id));
  await eachOrAll(original, changedBack,
    batch => original.updateEmbeddedDocuments("ActiveEffect", batch.map(each => ({ _id: each._id, ...each.changes })), options), "keep");

  // Each taken off her alone, since module 0.58.0 a condition and a concentration as well as the
  // rest: one that can't be is logged by its name, and never stops the next, nor the rest of the
  // return.
  const takeOff = async (effect, write) => {
    try {
      await write();
    } catch (err) {
      console.error(`${MODULE_ID} | Could not take ${effect.name} off ${original.name}`, err);
    }
  };
  // Her concentrations gone from the form ended first, through dnd5e's own, with what they keep up:
  // since module 0.58.0 before any condition is put on her, so that dnd5e 6 never asks her to end
  // one that is ending as an Incapacitating condition comes back (Q2 b's endings among them).
  for ( const id of b.effects ?? [] ) {
    const effect = ownEffect(original, id);
    if ( effect?.statuses?.has?.("concentrating") && !still.has(id) ) await takeOff(effect, () => original.endConcentration(effect));
  }
  await putConditions(original, f.conditions);
  // Her other effects taken off in form: those the form had from her and has no longer, or that ran
  // out on it, which one that had already run out as the form was made did not.
  for ( const id of b.effects ?? [] ) {
    const effect = ownEffect(original, id);
    if ( !effect || effect.statuses?.has?.("concentrating") ) continue;
    const gone = !still.has(id);
    const status = keptStatusOf(effect);
    if ( status ) {
      if ( gone ) await takeOff(effect, () => original.toggleStatusEffect(status, { active: false }));
    } else if ( !isStatusEffect(effect) && (gone || ranOut.has(id)) ) {
      await takeOff(effect, () => effect.delete(options));
    }
  }
}

/**
 * Put on her the conditions gained in form, each by its own condition, never the statuses it
 * implies, through core's toggle as the token's menu puts one on. Since module 0.58.0 never one that
 * another of them brings as dnd5e's rider (`ridersOf`: Unconscious's Prone, and so Sleeping's):
 * dnd5e makes that one itself as the other is created, on this client and without anyone waiting on
 * it, and the module's own would race it, one of the two creations of its id failing. So those no
 * other brings go first, then one that is a rider, only where nothing put on before it brings it.
 * Each alone: one that can't be put on is logged by its name, unless she holds it by then, as when
 * dnd5e's rider was made first, and never stops the next, nor the rest of the return.
 * @param {Actor} original
 * @param {{id: string, status: string, name?: string}[]} [conditions]   snapshot's.
 * @returns {Promise<void>}
 */
async function putConditions(original, conditions) {
  const hers = () => new Set(ownEffects(original).map(effect => effect.id));
  const wanted = Array.from(conditions ?? []).filter(each => !hers().has(each.id));
  const ridden = new Set(wanted.flatMap(each => ridersOf(each.status)));
  const brought = new Set();
  for ( const each of [...wanted.filter(one => !ridden.has(one.status)), ...wanted.filter(one => ridden.has(one.status))] ) {
    if ( brought.has(each.status) || hers().has(each.id) ) continue;
    try {
      await original.toggleStatusEffect(each.status, { active: true });
      for ( const rider of ridersOf(each.status) ) brought.add(rider);
    } catch (err) {
      if ( !hers().has(each.id) ) console.error(`${MODULE_ID} | Could not keep ${each.name ?? each.status} on ${original.name}`, err);
    }
  }
}

/**
 * Has the concentration an effect's data is tied to gone: it names one (`tieOf`), and nothing is
 * found there. Such an effect ended with its concentration, and is never put on her. One whose tie
 * can't be read is taken as still tied.
 * @param {object} data   An effect's source data.
 * @returns {boolean}
 */
function untied(data) {
  const tie = tieOf(data);
  if ( !tie ) return false;
  try {
    return !fromUuidSync(tie, { strict: false });
  } catch {
    return false;
  }
}

/**
 * Write a batch of her own effects, and where the batch throws, each alone: one that can't be
 * written is logged by its name, and never costs the rest.
 * @param {Actor} original
 * @param {object[]} list                                   Each with its `_id` and `name`.
 * @param {(batch: object[]) => Promise<unknown[]>} write   Writes a batch of them.
 * @param {string} failed                                   What couldn't be done: "keep", or "take".
 * @returns {Promise<unknown[]>}   What the writes returned.
 */
async function eachOrAll(original, list, write, failed) {
  if ( !list.length ) return [];
  try {
    return Array.from(await write(list) ?? []);
  } catch {
    const done = [];
    for ( const each of list ) {
      try {
        done.push(...Array.from(await write([each]) ?? []));
      } catch (err) {
        const words = (failed === "keep") ? `Could not keep ${each.name} on ${original.name}` : `Could not take ${each.name} off ${original.name}`;
        console.error(`${MODULE_ID} | ${words}`, err);
      }
    }
    return done;
  }
}

/**
 * Put on her the effects gained in form, each as it was on the form, with its id: its origin and
 * duration, its changes, statuses and flags, dnd5e's `dependentOn` among them, so one a caster's
 * concentration keeps up still ends with it. Never one she holds by that id already, so a second
 * pass writes nothing; nor one whose concentration is gone (`untied`). Three writes at most:
 *
 * 1. Created turned off, in one batch, with its id kept. Both dnd5e releases add an effect's rider
 *    conditions, and dnd5e 6 its prompt to end a concentration, only as an active effect is created:
 *    the form's conditions come back by their own path, as they stood at the end, so a rider cured
 *    in form must not return; and the prompt was answered in form.
 * 2. Turned on, in one batch, those that were on on the form.
 * 3. Its time put right: each copy read back, and its `start` and `duration` written again where
 *    creating it or turning it on changed them, so the time left goes on as it was.
 *
 * The second and third name only those of them she holds as each is sent. One that couldn't be made
 * is not among them; and one may be gone again by then, ended with its caster's concentration,
 * which is nothing to write and no failure. The first write is sent before anything is awaited, as
 * `carryBack` needs of it. One that couldn't be read on the form (snapshot's `unread`) is logged
 * here by its name, as one that can't be made is: once for an ending, by whoever keeps the rest.
 *
 * Since module 0.58.0 the concentrations begun in form first, in the same writes (snapshot's
 * `moved`), and an effect tied to one of them, though her copy isn't made yet; and, on a
 * Gamemaster's client, what they keep up elsewhere tied to her copies (`retieDependents`), sent
 * straight after the first write, before anything is awaited. Where her copy of one couldn't be made,
 * what was tied to it is deleted, as its end would, and what was gained tied to it taken off her.
 * @param {object} kept       snapshot's.
 * @param {Actor} original
 * @returns {Promise<{made: string[], retied: object[]}>}   The ids of the effects it made, and what
 *                                                         it tied to her copies.
 */
async function putGained(kept, original) {
  for ( const { name, err } of kept?.form?.unread ?? [] ) console.error(`${MODULE_ID} | Could not keep ${name} on ${original.name}`, err);
  const moved = Array.from(kept?.form?.moved ?? []);
  const hers = new Set(moved.map(data => `${original.uuid}.ActiveEffect.${data._id}`));
  const wanted = [...moved, ...Array.from(kept?.form?.gained ?? [])]
    .filter(data => data?._id && !ownEffect(original, data._id) && (!untied(data) || hers.has(tieOf(data))));
  const creating = eachOrAll(original, wanted.map(data => ({ ...data, disabled: true })),
    batch => original.createEmbeddedDocuments("ActiveEffect", batch, { keepId: true, sendingStone: OWN }), "keep");
  const retying = game.user?.isGM ? retieDependents(kept?.form?.dependents ?? [], original) : Promise.resolve([]);
  const made = await creating;
  const update = async batch => {
    const held = batch.filter(each => ownEffect(original, each._id));
    if ( !held.length ) return [];
    return original.updateEmbeddedDocuments("ActiveEffect", held.map(({ name, ...changes }) => changes), { sendingStone: OWN });
  };
  await eachOrAll(original, wanted.filter(data => data.disabled !== true).map(data => ({ _id: data._id, name: data.name, disabled: false })), update, "keep");
  const timing = wanted.map(data => ({ _id: data._id, name: data.name, ...timingChanges(ownEffect(original, data._id)?.toObject(), data) }))
    .filter(each => each.start || each.duration);
  await eachOrAll(original, timing, update, "keep");
  const retied = await retying;
  for ( const { _id: id } of moved ) {
    if ( ownEffect(original, id) ) continue;
    for ( const entry of retied.filter(each => each.movedId === id) ) {
      const doc = fromUuidSync(entry.uuid, { strict: false });
      try {
        await doc?.delete();
      } catch (err) {
        console.error(`${MODULE_ID} | Could not end ${entry.name} on ${doc?.parent?.name ?? original.name}`, err);
      }
    }
    const tied = new Set([id, `${original.uuid}.ActiveEffect.${id}`]);
    await takeBack(original, Array.from(kept?.form?.gained ?? []).filter(data => tied.has(data?.flags?.dnd5e?.dependentOn)).map(data => data._id));
  }
  return { made: made.map(effect => effect?.id).filter(Boolean), retied };
}

/**
 * Tie what the concentrations begun in form keep up elsewhere to her own copies, or, `back`, to the
 * form's again, since module 0.58.0, on a Gamemaster's client: each still there read again, and
 * written (`dependentChanges`), each write sent before any is awaited; as each lands, dnd5e's
 * registry of dependents on this client is told it no longer depends on the copy it was tied to,
 * which it would list it under until it is deleted. One that can't be written is logged by its name,
 * and never stops the next.
 * @param {object[]} list      snapshot's `dependents`, or what was tied.
 * @param {Actor} original
 * @param {object} [options]
 * @param {boolean} [options.back]   Tie them to the form's copy again.
 * @returns {Promise<object[]>}   Those written.
 */
async function retieDependents(list, original, { back=false }={}) {
  const sent = [];
  for ( const entry of list ?? [] ) {
    let doc = null;
    try {
      doc = fromUuidSync(entry.uuid, { strict: false });
    } catch {
      doc = null;
    }
    if ( !doc ) continue;
    let writing;
    try {
      writing = Promise.resolve(doc.update(back ? entry.undo : entry.changes, { sendingStone: OWN }));
    } catch (err) {
      writing = Promise.reject(err);
    }
    sent.push(writing.then(written => {
      if ( !written ) return null;
      dnd5e.registry?.dependents?.untrack?.(back ? entry.to : entry.key, doc);
      return entry;
    }, err => {
      console.error(`${MODULE_ID} | Could not keep ${entry.name} tied to ${original.name}`, err);
      return null;
    }));
  }
  return (await Promise.all(sent)).filter(Boolean);
}

/**
 * Undo what `putGained` did for a return that didn't happen, since module 0.58.0: what it tied to her
 * copies tied to the form's again, then what it made taken off her. In that order, so that her
 * copy's deletion, which deletes what it keeps up on the active Gamemaster's client, finds nothing.
 * @param {Actor} original
 * @param {{made: string[], retied: object[]}} put   `putGained`'s.
 * @returns {Promise<void>}
 */
async function undoPut(original, put) {
  await retieDependents(put?.retied ?? [], original, { back: true });
  await takeBack(original, put?.made ?? []);
}

/**
 * Delete from her those of these effects she still holds, each one alone where the batch can't be:
 * what `putGained` made for a return that didn't happen, and what `dropUntied` finds.
 * @param {Actor} original
 * @param {string[]} ids
 * @returns {Promise<void>}
 */
async function takeBack(original, ids) {
  const held = ids.map(id => ownEffect(original, id)).filter(Boolean).map(effect => ({ _id: effect.id, name: effect.name }));
  await eachOrAll(original, held,
    batch => original.deleteEmbeddedDocuments("ActiveEffect", batch.map(each => each._id), { sendingStone: OWN }), "take");
}

/**
 * Delete from her each effect gained in form that she holds and whose concentration has gone since:
 * on the bridge, once a return's deletion of the form has settled. On a return made in Foundry her
 * copy is created by the client that returns her, as dnd5e deletes the form; where that write lost
 * the race, the caster's concentration may have ended with the form's copy, under Midi-QOL, leaving
 * hers tied to nothing.
 * @param {Actor} original
 * @param {object} kept       snapshot's.
 * @returns {Promise<void>}
 */
async function dropUntied(original, kept) {
  await takeBack(original, Array.from(kept?.form?.gained ?? []).filter(data => data?._id && untied(data)).map(data => data._id));
}

/**
 * Her hit points, where her own changed while she was shaped (she was rested, healed or hurt on her
 * own actor): what the form took added to what she has, within her maximum; and her own temporary hit
 * points where they changed (a Long Rest's clearing, a dish's), else the form's. Once dnd5e has copied
 * the form's onto her (`copied`), only where her own changed; for a form deleted by hand, which copied
 * nothing, always, as dnd5e's return would have copied them.
 * @param {object} kept       snapshot's.
 * @param {Actor} original
 * @param {object} [options]
 * @param {boolean} [options.copied]   Has dnd5e copied the form's onto her?
 * @returns {Promise<void>}
 */
export async function correctHp(kept, original, { copied=true }={}) {
  const b = kept?.baseline;
  if ( !b || !original ) return;
  const { own: h, form: f } = kept;
  if ( copied && (h.hp === b.hp) && (h.temp === b.temp) ) return;
  const hp = original.system?.attributes?.hp ?? {};
  const max = finite(hp.effectiveMax) ?? finite(hp.max) ?? Infinity;
  const value = clamp(h.hp + (f.hp - b.hp), 0, max);
  const temp = (h.temp !== b.temp) ? h.temp : f.temp;
  const changes = {};
  if ( value !== hp.value ) changes["system.attributes.hp.value"] = value;
  if ( temp !== (finite(hp.temp) ?? 0) ) changes["system.attributes.hp.temp"] = temp;
  if ( Object.keys(changes).length ) {
    await original.update(changes, { sendingStone: OWN, dnd5e: { concentrationCheck: false } });
  }
}

/**
 * Her spell slots, where her own changed while she was shaped (a Long Rest on her own actor, as a
 * party's rest makes): what the form spent added to what she has, each pool within its maximum.
 * dnd5e's return copies each of the form's pools over hers where the change kept her spells or a
 * spell list, as every Wild Shape does (its preset's Circle of the Moon list); once it has
 * (`copied`), only where her own changed; for a form deleted by hand, which copied nothing,
 * wherever the form's differs, as dnd5e's return would have copied them. Nothing where dnd5e
 * doesn't copy them.
 * @param {object} kept       snapshot's.
 * @param {Actor} original
 * @param {object} [options]
 * @param {boolean} [options.copied]   Has dnd5e copied the form's onto her?
 * @returns {Promise<void>}
 */
export async function correctSlots(kept, original, { copied=true }={}) {
  const b = kept?.baseline?.spells;
  if ( !b || !original || !kept.slotsCopied ) return;
  const changes = {};
  for ( const [key, base] of Object.entries(b) ) {
    const h = kept.own?.spells?.[key];
    const f = kept.form?.spells?.[key];
    if ( !Number.isFinite(h) || !Number.isFinite(f) || (copied && (h === base)) ) continue;
    const pool = original.system?.spells?.[key] ?? {};
    const value = clamp(h + (f - base), 0, finite(pool.max) ?? Infinity);
    if ( value !== finite(pool.value) ) changes[`system.spells.${key}.value`] = value;
  }
  if ( Object.keys(changes).length ) await original.update(changes, { sendingStone: OWN });
}

/**
 * Note a change to one of her own effects on her form, since module 0.58.0, on the client that made
 * it, so that her copy comes back as the form left it: re-applied for longer, turned off, edited.
 * Only a Wild Shape's, only one of her own effects the form carries (`baseline.effects`) and no
 * status effect's own, whose conditions come back by their own path; never the module's own write
 * (`sendingStone`). The form's making creates its copies and changes none, so nothing is noted then.
 * The top-level fields the change names (never `_id` or `_stats`) are noted in the record's
 * `changed`, by the effect's id, each as a key set true, where that adds one; one that can't be
 * noted is logged by its name.
 * @param {ActiveEffect} effect
 * @param {object} changed   The change, as the hook gives it.
 * @param {object} options
 * @param {string} userId    Who made it.
 * @returns {void}
 */
export function noteChangedInForm(effect, changed, options, userId) {
  if ( (userId !== game.user?.id) || options?.sendingStone ) return;
  const form = effect?.parent;
  if ( (form?.documentName !== "Actor") || !transformed(form) ) return;
  const record = form.getFlag(MODULE_ID, "form");
  if ( (record?.kind !== "wildShape") || !(record.baseline?.effects ?? []).includes(effect.id) || isStatusEffect(effect) ) return;
  const had = record.changed?.[effect.id] ?? {};
  const added = Object.keys(changed ?? {}).filter(key => !["_id", "_stats"].includes(key) && (had[key] !== true));
  if ( !added.length ) return;
  // Each field its own flag, so that two notes on their way at once never write over each other.
  const update = Object.fromEntries(added.map(key => [`flags.${MODULE_ID}.form.changed.${effect.id}.${key}`, true]));
  void Promise.resolve()
    .then(() => form.update(update, { sendingStone: OWN }))
    .catch(err => console.error(`${MODULE_ID} | Could not note ${effect.name} changed on ${form.name}`, err));
}

/* -------------------------------------------- */
/*  Ending it                                   */
/* -------------------------------------------- */

/**
 * The endings at which every concentration on the form ends with it, since module 0.58.0, by the 2024
 * rules: knocked out of the form at 0 hit points or Incapacitated, she can't keep one up.
 * @type {readonly string[]}
 */
const CONCENTRATION_ENDINGS = Object.freeze(["hp", "incapacitated"]);

/**
 * End every concentration on a form, since module 0.58.0, each through dnd5e's own, with what it
 * keeps up (on the bridge, its active Gamemaster's client, dnd5e deletes that too): one begun in
 * form, and one of hers the form carried, which then ends on her as gone from the form. Each alone;
 * one that can't be ended is logged by its name, and never stops the next.
 * @param {Actor} form
 * @returns {Promise<void>}
 */
async function endConcentrations(form) {
  for ( const effect of Array.from(form.effects ?? []).filter(isConcentration) ) {
    try {
      await form.endConcentration(effect);
    } catch (err) {
      console.error(`${MODULE_ID} | Could not end ${effect.name} on ${form.name}`, err);
    }
  }
}

/**
 * End the copy left of a concentration of hers the form carried, since module 0.58.0, on the bridge
 * while she is shaped: where one has ended on one side, on the form or on her own actor, the other is
 * ended too, through dnd5e's own, with what it keeps up, so that she never keeps up a spell on one
 * actor that she dropped on the other. The watch that calls it never does while she is being ended,
 * nor while a command of hers is on its way, as End from the app, which ends both copies itself.
 * Each alone; one that can't be ended is logged by its name.
 * @param {Actor} form
 * @param {Actor} original
 * @returns {Promise<void>}
 */
export async function endLoneCopies(form, original) {
  for ( const id of form.getFlag(MODULE_ID, "form")?.baseline?.effects ?? [] ) {
    const [hers, its] = [ownEffect(original, id), ownEffect(form, id)];
    const [actor, lone] = (hers && !its) ? [original, hers] : ((its && !hers) ? [form, its] : [null, null]);
    if ( !lone || !isConcentration(lone) ) continue;
    try {
      await actor.endConcentration(lone);
    } catch (err) {
      console.error(`${MODULE_ID} | Could not end ${lone.name} on ${actor.name}`, err);
    }
  }
}

/**
 * End a Wild Shape as the rules end it, on the bridge: dnd5e's own return, told why, then what
 * dnd5e's return doesn't do: what she spent or gained in form carried back, her tokens put back on
 * every scene, and her hit points and spell slots where her own changed meanwhile. One at a time
 * for each character; a second call while one is on its way does nothing, as does one for a form
 * dnd5e didn't make of her (`madeForm`). Since module 0.49.0 the effects gained in form are put on
 * her before dnd5e's return, so that a caster's concentration always has her copy to keep up when
 * the form's goes with the form (Midi-QOL ends one left keeping nothing up); and taken off her
 * again where the return throws, is refused, or is stopped. Since module 0.58.0 a concentration begun
 * in form with them, and what it keeps up elsewhere tied to her copy first, tied back to the form's
 * on such a return; and at 0 hit points or Incapacitated (`CONCENTRATION_ENDINGS`) every
 * concentration on the form ended first, so that she comes back concentrating on nothing. Whatever is
 * thrown here, the reading of the form before anything is written too, she is never left marked as
 * ending.
 * @param {Actor} form
 * @param {"app"|"change"|"time"|"hp"|"incapacitated"} why
 * @returns {Promise<boolean>}   Is the form gone?
 */
export async function endWildShape(form, why) {
  const original = originalOf(form);
  // Never a form dnd5e didn't make, as a player's own actor flagged as hers: nothing is returned,
  // deleted or carried back as a Gamemaster on what a player wrote.
  if ( !original || !madeForm(form, original) || ending.has(original.id) ) return false;
  ending.add(original.id);
  try {
    if ( CONCENTRATION_ENDINGS.includes(why) ) await endConcentrations(form);
    const kept = snapshot(form, original);
    for ( const id of kept.ids ) returning.add(id);
    const put = await putGained(kept, original);
    try {
      await form.revertOriginalForm({ renderSheet: false, sendingStone: why });
    } catch (err) {
      console.error(`${MODULE_ID} | Could not end the Wild Shape of ${original.name}`, err);
      for ( const id of kept.ids ) returning.delete(id);
      await undoPut(original, put);
      return false;
    }
    // A return dnd5e refused, or a module's hook stopped: nothing more is written, and what was
    // put on her for it is taken off again.
    if ( game.actors.get(form.id) ) {
      for ( const id of kept.ids ) returning.delete(id);
      await undoPut(original, put);
      return false;
    }
    await carryBack(kept, original, { gained: false });
    await restoreTokens(kept.ids, original);
    await correctHp(kept, original);
    await correctSlots(kept, original);
    recheckCharacter(original);
    return true;
  } finally {
    ending.delete(original.id);
  }
}

/**
 * Why a character's active form is due to end now, by the 2024 rules, if it is: at 0 hit points or
 * dead, Incapacitated (or a condition that gives it), or its hours of world time run out.
 * @param {Actor} form
 * @param {object} record
 * @returns {"hp"|"incapacitated"|"time"|null}
 */
export function dueWhy(form, record) {
  const statuses = form.statuses ?? new Set();
  if ( ((form.system?.attributes?.hp?.value ?? 1) <= 0) || statuses.has("dead") ) return "hp";
  if ( ENDING_STATUSES.some(status => statuses.has(status)) ) return "incapacitated";
  if ( Number.isFinite(record?.endsAt) && (record.endsAt <= (game.time?.worldTime ?? 0)) ) return "time";
  return null;
}

/**
 * The characters of the campaigns whose switch is on, once each.
 * @returns {Actor[]}
 */
export function switchedOnCharacters() {
  const ids = new Set(getCampaigns().filter(campaign => wildShapeOn(campaign)).flatMap(campaign => Array.from(campaign.characters)));
  return Array.from(ids, id => game.actors.get(id)).filter(Boolean);
}

/* -------------------------------------------- */
/*  Hooks                                       */
/* -------------------------------------------- */

/**
 * On the client that returns her, from wherever: what comes back, unless the module is returning her
 * itself, which carries it back once dnd5e is done (the effects gained in form first, since module
 * 0.49.0, sent from this hook ahead of dnd5e's deletion of the form: see `carryBack`; since 0.58.0
 * a concentration begun in form with them, and on a Gamemaster's client what it keeps up tied to her
 * copy, sent with them, while a player's return leaves that to the bridge, `leftover`); and the
 * ending noted on her Wild Shape, before
 * dnd5e deletes the form, for the app's banner and the deletion safety net. Only where this user owns
 * her, and the form is a Wild Shape's.
 * @param {Actor} form
 * @param {object} [options]   The return's, `sendingStone` the module's reason.
 * @returns {void}
 */
export function returned(form, options={}) {
  const record = form?.getFlag?.(MODULE_ID, "form");
  const original = originalOf(form);
  if ( (record?.kind !== "wildShape") || !original?.isOwner || !madeForm(form, original) ) return;
  const why = options?.sendingStone ?? null;
  if ( !why ) {
    const kept = snapshot(form, original);
    void carryBack(kept, original);
    if ( ownChanged(kept) ) afterCopy(original, kept);
  }
  if ( why === "change" ) return;
  const found = wildShapeRules(original);
  if ( !found ) return;
  void found.item.update({
    [`flags.${MODULE_ID}.wildShape.ended`]: { form: record.name, why: why ?? "foundry", at: Date.now(), formId: form.id }
  }, { sendingStone: OWN });
}

/**
 * Correct her hit points and spell slots once dnd5e's own update of her lands on this client: its
 * copy of the form's, made without a concentration check.
 * @param {Actor} original
 * @param {object} kept
 * @returns {void}
 */
function afterCopy(original, kept) {
  const listener = Hooks.on("updateActor", (actor, _changes, options) => {
    if ( (actor?.id !== original.id) || (options?.dnd5e?.concentrationCheck !== false) || options?.sendingStone ) return;
    Hooks.off("updateActor", listener);
    void correctHp(kept, original).then(() => correctSlots(kept, original));
  });
  // A copy that changed nothing is never heard of: let the listener go after a while.
  setTimeout(() => Hooks.off("updateActor", listener), 60_000);
}

/**
 * A Long Rest's replacement: one known form may be replaced after it, for a druid of a campaign whose
 * switch is on with at least one known form, on the client that rested, by its owner. Never saved up.
 * @param {Actor} actor   She, or her form.
 * @param {object} [result]
 * @returns {void}
 */
export function rested(actor, result) {
  if ( !result?.longRest ) return;
  const original = originalOf(actor) ?? actor;
  if ( !original?.isOwner || !getCampaigns().some(campaign => campaign.characters.has(original.id) && wildShapeOn(campaign)) ) return;
  const rules = wildShapeRules(original);
  if ( !rules || !knownProfiles(rules.activity).length ) return;
  if ( rules.item.getFlag(MODULE_ID, "wildShape")?.swap === true ) return;
  void rules.item.update({ [`flags.${MODULE_ID}.wildShape.swap`]: true }, { sendingStone: OWN });
}

/**
 * A form deleted, on the bridge: its tokens put back where a return isn't putting them back,
 * whatever its kind; and for a Wild Shape the rules time, once FORM_GONE_SETTLE has passed, unless
 * a return made it (this client's own, or one noted on her Wild Shape by the client that returned
 * her), what dnd5e's return would have done and the ending noted, as Foundry's. Only for a form
 * dnd5e made of her (`madeForm`).
 * @param {Actor} form
 * @returns {void}
 */
export function formDeleted(form) {
  const record = form?.getFlag?.(MODULE_ID, "form");
  const original = game.actors.get(form?.getFlag?.("dnd5e", "originalActor"));
  if ( !record || !original || !canSend() || !madeForm(form, original) ) return;
  const ours = returning.has(form.id);
  setTimeout(() => returning.delete(form.id), FORM_GONE_SETTLE);
  gone.set(form.id, { previous: Array.from(form.getFlag("dnd5e", "previousActorIds") ?? []), kind: record.kind ?? null, slots: copiesSlots(form) });
  setTimeout(() => gone.delete(form.id), 2 * FORM_GONE_SETTLE);
  if ( !ending.has(original.id) ) void restoreTokens([form.id], original);
  if ( !Number.isFinite(record.hours) ) return;
  const kept = snapshot(form, original);
  setTimeout(() => void byHand(form, original, kept, ours), FORM_GONE_SETTLE);
}

/**
 * A form's deletion, as it settled: one no return made gets what dnd5e's return would have given
 * her, and its ending noted. An earlier form of a chain (dnd5e's Wild Shape or Polymorph made from
 * a form) carries on in the later one that names it, which was built from it, live or deleted with
 * it: a later Wild Shape holds what it spent and is carried back itself, by its return or deleted
 * so, so nothing more; under a later form of another kind, which keeps none of her features, what
 * it spent is carried back here, and no hit points, which dnd5e's return of that one copies, nor
 * spell slots where that return copies them too. Since module 0.49.0 effects with the rest, but one
 * whose concentration went with the form (`putGained`'s rule); and where a return made the
 * deletion, an effect that return put on her whose concentration has gone since is taken off her
 * (`dropUntied`).
 * @param {Actor} form
 * @param {Actor} original
 * @param {object} kept
 * @param {boolean} ours
 * @returns {Promise<void>}
 */
async function byHand(form, original, kept, ours) {
  const found = wildShapeRules(original);
  if ( !game.actors.get(original.id) ) return;
  if ( ours || returning.has(form.id) || (found?.item.getFlag(MODULE_ID, "wildShape")?.ended?.formId === form.id) ) {
    await dropUntied(original, kept);
    return;
  }
  const later = laterForm(form.id, original);
  if ( later?.kind === "wildShape" ) return;
  // Her own hit points and spell slots now, as dnd5e would have copied the form's over them.
  kept.own = ownOf(original);
  await carryBack(kept, original);
  if ( !later ) await correctHp(kept, original, { copied: false });
  if ( !later?.slots ) await correctSlots(kept, original, { copied: false });
  await found?.item.update({
    [`flags.${MODULE_ID}.wildShape.ended`]: { form: kept.name, why: "foundry", at: Date.now(), formId: form.id }
  }, { sendingStone: OWN });
}

/**
 * The later form of her chain that names this one among its earlier forms, if one does, a live form
 * of hers or one deleted lately: its record's kind ("other" where it has none), and whether its
 * return copies spell slots.
 * @param {string} id
 * @param {Actor} original
 * @returns {{kind: string, slots: boolean}|null}
 */
function laterForm(id, original) {
  const live = game.actors.find(actor => transformed(actor) && madeForm(actor, original)
    && (actor.getFlag("dnd5e", "previousActorIds") ?? []).includes(id));
  if ( live ) return { kind: live.getFlag(MODULE_ID, "form")?.kind ?? "other", slots: copiesSlots(live) };
  const deleted = Array.from(gone.values()).find(each => each.previous.includes(id));
  return deleted ? { kind: deleted.kind ?? "other", slots: deleted.slots } : null;
}

/**
 * Does dnd5e's return of a form copy its spell slots over hers: where the change kept her spells or
 * a spell list, as every Wild Shape does.
 * @param {Actor} form
 * @returns {boolean}
 */
function copiesSlots(form) {
  const options = form.getFlag("dnd5e", "transformOptions") ?? {};
  return Array.from(options.keep ?? []).includes("spells") || (Array.from(options.spellLists ?? []).length > 0);
}

/**
 * A player's own return in Foundry leaves her forms unflagged in the world: the bridge deletes one
 * carrying the module's record once dnd5e's return has unflagged it, as a Gamemaster's return
 * deletes it, its id first among those being returned. Only one dnd5e made of her (`madeForm`): a
 * player may write the same flags on an actor of their own. Since module 0.58.0 what a concentration
 * begun in it keeps up is seen to first (`keepBegun`), and a second update of it before it is gone
 * deletes nothing more; where seeing to that throws, it is logged and the form deleted all the same.
 * @param {Actor} actor
 * @returns {void}
 */
export function leftover(actor) {
  if ( !canSend() || !actor?.getFlag?.(MODULE_ID, "form") || transformed(actor) ) return;
  const originalId = actor.getFlag("dnd5e", "originalActor");
  if ( (typeof originalId !== "string") || (originalId === actor.id) || !game.actors.get(actor.id) ) return;
  const original = game.actors.get(originalId);
  if ( !madeForm(actor, original) || returning.has(actor.id) ) return;
  returning.add(actor.id);
  // Deleted whatever seeing to what began in it does, as before 0.58.0; one deleted meanwhile, as by
  // its owner, is gone all the same.
  void keepBegun(actor, original)
    .catch(err => console.error(`${MODULE_ID} | Could not keep what ${original.name} began as ${actor.name}`, err))
    .then(() => actor.delete())
    .catch(() => returning.delete(actor.id));
}

/**
 * On the bridge, before a player's leftover form is deleted, since module 0.58.0: her player's client
 * made her copy of each concentration begun in it, and couldn't tie to it what it keeps up elsewhere,
 * which a Gamemaster's write must; so that is tied to her copy here (`retieDependents`); and each one
 * she has no copy of is ended on the form, through dnd5e's own, with what it keeps up, which would
 * otherwise be left tied to a form that is gone. One that can't be ended is logged by its name.
 * @param {Actor} form
 * @param {Actor} original
 * @returns {Promise<void>}
 */
async function keepBegun(form, original) {
  const kept = snapshot(form, original);
  const holds = new Set(kept.form.moved.filter(data => ownEffect(original, data._id)).map(data => data._id));
  await retieDependents(kept.form.dependents.filter(entry => holds.has(entry.movedId)), original);
  for ( const data of kept.form.moved ) {
    if ( holds.has(data._id) ) continue;
    try {
      await form.endConcentration(data._id);
    } catch (err) {
      console.error(`${MODULE_ID} | Could not end ${data.name} on ${form.name}`, err);
    }
  }
}

/**
 * Delete each leftover form a player's return left while no Gamemaster was connected, as `leftover`
 * would have once the bridge heard it unflagged: on the bridge, when a client becomes it. Deleting
 * it puts back its tokens on every scene (`formDeleted`).
 * @returns {void}
 */
export function deleteLeftovers() {
  if ( !canSend() ) return;
  for ( const actor of game.actors?.filter?.(each => !transformed(each) && each.getFlag?.(MODULE_ID, "form")) ?? [] ) leftover(actor);
}

/* -------------------------------------------- */
/*  Combats                                     */
/* -------------------------------------------- */

/**
 * Send each campaign a character is in its combats again where a combatant is hers, as her form's or
 * her own: at a change and a return, so the app learns the combatant is hers before the next turn.
 * @param {Actor} character
 * @returns {void}
 */
export function recheckCharacter(character) {
  for ( const campaign of getCampaigns() ) {
    if ( !campaign.characters.has(character.id) ) continue;
    recheckCombats(campaign, combatant => (originalOf(combatant.actor)?.id === character.id)
      || (combatant.actorId === character.id));
  }
}
