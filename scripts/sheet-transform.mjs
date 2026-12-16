import { isMidiActivity } from "./midi-economy.mjs";
import { isMadeCreature } from "./pack-creatures.mjs";
import { availableProfiles, castAt } from "./sheet-summon.mjs";
import { finite, leveled } from "./sheet-values.mjs";

/**
 * What a character's sheet says of transformations with a choice, since 0.59.0, for an app that
 * reads them (`transforms`): which may be cast from the app, a transformation by Challenge Rating,
 * such as Polymorph, or into one of several set creatures, such as Shapes of the Pack, and under
 * Midi-QOL its own; the profiles each offers, labelled at each level as dnd5e's usage dialog labels
 * them; the most Challenge Rating a profile transforms into at the level it's cast at, and whether a
 * compendium's creature fits a profile, as dnd5e's compendium browser filters it; since 0.62.0,
 * which are into set creatures and the one creature a transformation used as it is turns into; and
 * which apps read them, at which format. Nothing is transformed from the app under dnd5e: the
 * Gamemaster presses the card's Transform (command-transform.mjs); under Midi-QOL, Midi transforms
 * the targets as it's cast.
 *
 * A script of its own, as sheet-summon.mjs is for summonings: the Sheets and the Commands both ask
 * it what a transformation offers at the level it's cast at, and it keeps which apps read them,
 * which character-sync.mjs, creature-sync.mjs and command-uses.mjs read.
 */

/**
 * How many profiles a transformation's sheet lists at most.
 * @type {number}
 */
const MOST_TRANSFORMS = 20;

/**
 * The highest spell level, to which a leveled spell's labels are worked out.
 * @type {number}
 */
const TOP_LEVEL = 9;

/**
 * The format of transformations a campaign's sheet is built with at which its player chooses the
 * creature of one by Challenge Rating (`choosable`): a character's own sheet, for an app that reads
 * them; a companion's is built at 1.
 * @type {number}
 */
export const CHOOSE_TRANSFORM = 2;

/**
 * The format of transformations a campaign's app reads, since 0.62.0, at which it's told which are
 * into set creatures (`set`) and the one creature a transformation used as it is turns into
 * (`form`): `transforms` 2 or later. Not a level a sheet is built at, as `CHOOSE_TRANSFORM` is.
 * @type {number}
 */
export const SET_FORMAT = 2;

/**
 * The campaigns whose app reads transformations with a choice, by id, each with the format its
 * latest answer to a hello or heartbeat said: `transforms` 1 or later, since 0.59.0; since 0.62.0
 * kept as the number.
 * @type {Map<string, number>}
 */
const readers = new Map();

/**
 * Note which transformations a campaign's app reads, from what it said in answer to its hello or
 * heartbeat: `features.transforms`, an integer, 1 or more; none where it said anything else, or
 * nothing. The one writer of the readers.
 * @param {string} campaignId
 * @param {object|null} features
 * @returns {number}   The format it read before, 0 for none.
 */
export function noteTransformFormat(campaignId, features) {
  const was = readers.get(campaignId) ?? 0;
  const format = features?.transforms;
  if ( Number.isInteger(format) && (format >= 1) ) readers.set(campaignId, format);
  else readers.delete(campaignId);
  return was;
}

/**
 * Does a campaign's app read transformations with a choice, as its latest answer said?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function transformReader(campaignId) {
  return transformFormat(campaignId) >= 1;
}

/**
 * The format of transformations a campaign's app reads, as its latest answer said, since 0.62.0: 0
 * for none, 1 since 0.59.0, 2 or more where it's told `set` and `form`.
 * @param {string} campaignId
 * @returns {number}
 */
export function transformFormat(campaignId) {
  return readers.get(campaignId) ?? 0;
}

/* -------------------------------------------- */

/**
 * A transformation's mode, as dnd5e keeps it: `""` into a set creature, `"cr"` by Challenge Rating
 * (dnd5e's default), and under dnd5e 6 `"form"`, effects put on its user.
 * @param {Activity} activity
 * @returns {string}
 */
export function transformMode(activity) {
  const mode = activity?.transform?.mode;
  return (typeof mode === "string") ? mode : "cr";
}

/**
 * A transformation's profiles that can be used: by Challenge Rating, every one, as dnd5e's
 * compendium browser finds the creature; else one whose creature can be found, as dnd5e's card's
 * Transform fetches it.
 * @param {Activity} activity
 * @returns {object[]}
 */
function usableTransforms(activity) {
  try {
    const profiles = Array.from(activity?.profiles ?? []).filter(profile => typeof profile?._id === "string");
    if ( transformMode(activity) === "cr" ) return profiles;
    return profiles.filter(profile => profile.uuid && globalThis.fromUuidSync?.(profile.uuid, { strict: false }));
  } catch {
    return [];
  }
}

/**
 * The usable profiles dnd5e offers at an activity's level now, in its order: for a leveled spell
 * as it's cast, the level it's cast at.
 * @param {Activity} activity
 * @returns {object[]}
 */
export function offeredTransforms(activity) {
  const usable = new Set(usableTransforms(activity).map(profile => profile._id));
  return availableProfiles(activity).filter(profile => usable.has(profile._id));
}

/**
 * How many usable profiles a transformation offers at each level it may be used at, as dnd5e's
 * `availableProfiles` has them: a leveled spell at each level from its own to the 9th, by each
 * profile's level limits; anything else at its level now.
 * @param {Activity} activity
 * @returns {number[]}
 */
function offeredCounts(activity) {
  if ( !leveled(activity.item) ) return [offeredTransforms(activity).length];
  const usable = usableTransforms(activity);
  const own = finite(activity.item.system?.level) ?? 0;
  const counts = [];
  for ( let level = own; level <= TOP_LEVEL; level++ ) {
    counts.push(usable.filter(profile => ((finite(profile.level?.min) ?? -Infinity) <= level)
      && (level <= (finite(profile.level?.max) ?? Infinity))).length);
  }
  return counts;
}

/**
 * Can a transformation be cast from the app with a choice, since 0.59.0: a Transform activity, not
 * of Wild Shape's preset and not dnd5e 6's `"form"`, with a profile offered at some level it's used
 * at (any level for a leveled spell), each set creature found; and of dnd5e's own, one by Challenge
 * Rating, or one into a set creature that offers more than one at some level, as Shapes of the Pack
 * does at the 3rd. Midi-QOL's own, which transforms its targets as it's cast (transform-Q1), into a
 * set creature, one or several; and by Challenge Rating only where its player chooses the creature
 * (`choosable`), as Midi would otherwise stop the use to open dnd5e's compendium browser on the
 * Gamemaster's client; one on its user alone, its target Self, is cast at the user's own token
 * (command-uses.mjs). Any other stays as it was: one into one set creature dnd5e's own
 * `usedAsIs`.
 * @param {Activity} activity
 * @param {object} [options]
 * @param {boolean} [options.choosable]   May its player choose the creature: a character's own use,
 *                                        not a companion's, a Cast's or a forward's?
 * @returns {boolean}
 */
export function transformInPlay(activity, { choosable=false }={}) {
  if ( activity?.type !== "transform" ) return false;
  const mode = transformMode(activity);
  if ( (activity.transform?.preset === "wildshape") || !["", "cr"].includes(mode) ) return false;
  const counts = offeredCounts(activity);
  if ( !counts.some(count => count > 0) ) return false;
  if ( isMidiActivity(activity) ) return (mode === "") || choosable;
  return (mode === "cr") || counts.some(count => count > 1);
}

/**
 * The most Challenge Rating a profile of a transformation by Challenge Rating transforms into at the
 * level the activity is cast at, since 0.59.0, as dnd5e's `queryActor` works it out for its
 * compendium browser: the profile's formula simplified with the activity's deterministic roll data;
 * a formula that can't be worked out comes to 0, as dnd5e's does. Null for one with none (`""`), which
 * dnd5e's browser lists every NPC for; undefined only where dnd5e's `simplifyBonus` isn't there.
 * @param {Activity} activity   As it's cast.
 * @param {object} profile
 * @returns {number|null|undefined}
 */
export function transformBandOf(activity, profile) {
  if ( (profile?.cr ?? "") === "" ) return null;
  const simplify = globalThis.dnd5e?.utils?.simplifyBonus;
  if ( !simplify ) return undefined;
  try {
    return finite(Number(simplify(profile.cr, activity.getRollData({ deterministic: true })))) ?? 0;
  } catch {
    return 0;
  }
}

/**
 * Does a creature move in a way, as dnd5e's compendium browser tests a speed: more than 0.
 * @param {unknown} speed
 * @returns {boolean}
 */
function moves(speed) {
  return Number(speed) > 0;
}

/**
 * May a compendium's creature be transformed into by a profile, since 0.59.0, as dnd5e's compendium
 * browser offers it for a transformation (transform.mjs's `queryActor`, the NPC filters of
 * data/actor/npc.mjs): an NPC of a Challenge Rating up to the profile's where it has a limit, of one
 * of its sizes and creature types where it names any, and moving in none of its movement types, by
 * `system.attributes.movement` and, as dnd5e 6 keeps them, its `speeds`; and not a spell's, an item's
 * or a summon's own creature, as its compendium's folders say. Read of an index entry.
 * @param {object|null} entry
 * @param {CompendiumCollection} pack
 * @param {object} profile
 * @param {number|null} band   The most Challenge Rating it may be; null for no limit.
 * @returns {boolean}
 */
export function fitsTransform(entry, pack, profile, band) {
  if ( !entry || (entry.type !== "npc") ) return false;
  const details = entry.system?.details ?? {};
  if ( !Number.isFinite(details.cr) || ((band !== null) && (details.cr > band)) ) return false;
  const types = Array.from(profile?.types ?? []);
  if ( types.length && !types.includes(details.type?.value) ) return false;
  const sizes = Array.from(profile?.sizes ?? []);
  if ( sizes.length && !sizes.includes(entry.system?.traits?.size) ) return false;
  const movement = entry.system?.attributes?.movement ?? {};
  if ( Array.from(profile?.movement ?? []).some(kind => moves(movement[kind]) || moves(movement.speeds?.[kind])) ) return false;
  return !isMadeCreature(entry, pack);
}

/**
 * A profile's name, as dnd5e's usage dialog writes it (transform-usage-dialog.mjs's
 * `getProfileLabel`), with the activity's roll data, the level it's cast at among them: its own name,
 * else by Challenge Rating dnd5e's "Challenge Rating of 4 or lower", else its creature's, else "—".
 * @param {Activity} activity
 * @param {object} profile
 * @returns {string}
 */
export function transformLabel(activity, profile) {
  let name = profile?.name ? String(profile.name) : "";
  if ( !name && (transformMode(activity) === "cr") ) name = challengeLabel(activity, profile.cr);
  if ( !name ) {
    try {
      name = String(globalThis.fromUuidSync?.(profile?.uuid, { strict: false })?.name ?? "");
    } catch {
      name = "";
    }
  }
  return (name || "—").slice(0, 200);
}

/**
 * dnd5e's label of a transformation by Challenge Rating: the most it may be, at the level it's cast at.
 * @param {Activity} activity
 * @param {string} formula
 * @returns {string}
 */
function challengeLabel(activity, formula) {
  const { formatCR, simplifyBonus } = globalThis.dnd5e?.utils ?? {};
  try {
    const rollData = activity.getRollData?.() ?? {};
    const cr = simplifyBonus ? simplifyBonus(formula, rollData) : (Number(formula) || 0);
    return game.i18n.format("DND5E.TRANSFORM.Profile.ChallengeRatingLabel", { cr: formatCR ? formatCR(cr) : String(cr) });
  } catch {
    return "";
  }
}

/**
 * The profiles a transformation offers, in dnd5e's order, at most twenty, each with its id, its name
 * as dnd5e's dialog writes it, the spell levels it's offered at and how its name changes higher: for
 * a leveled spell every usable one, its name at the spell's own level, `min` and `max` its level
 * limits, either null for none, and `higher` each level above its own, up to the 9th and within
 * them, at which its name differs, worked out only for one by Challenge Rating with no name of its
 * own and a formula; for anything else those offered at its level now, `min` and `max` null,
 * `higher` empty.
 * @param {Activity} activity
 * @returns {{id: string, name: string, min: number|null, max: number|null,
 *   higher: {level: number, name: string}[]}[]}
 */
function transformProfiles(activity) {
  const spell = leveled(activity.item);
  const usable = new Set(usableTransforms(activity).map(profile => profile._id));
  const profiles = (spell ? Array.from(activity.profiles ?? []) : availableProfiles(activity))
    .filter(profile => usable.has(profile._id)).slice(0, MOST_TRANSFORMS);
  const own = finite(activity.item?.system?.level) ?? 0;
  const varies = (transformMode(activity) === "cr")
    && profiles.some(profile => !profile.name && /[^\d\s.]/.test(String(profile.cr ?? "")));
  const scaled = (spell && varies)
    ? Array.from({ length: Math.max(TOP_LEVEL - own, 0) }, (_, i) => castAt(activity, own + i + 1)) : [];
  return profiles.map(profile => {
    const name = transformLabel(activity, profile);
    const min = spell ? finite(profile.level?.min) : null;
    const max = spell ? finite(profile.level?.max) : null;
    const higher = scaled.flatMap((at, i) => {
      const level = own + i + 1;
      if ( ((min !== null) && (level < min)) || ((max !== null) && (level > max)) ) return [];
      const label = transformLabel(at, profile);
      return (label === name) ? [] : [{ level, name: label }];
    });
    return { id: profile._id, name, min, max, higher };
  });
}

/**
 * What a transformation the app may cast offers, as the sheet tells it, since 0.59.0: its profiles,
 * as `transformProfiles` has them; where asked and it's one by Challenge Rating, `choosable`, its
 * player choosing the creature; since 0.62.0, where asked and it's into set creatures (dnd5e's mode
 * `""`), `set`; and for Midi-QOL's own, `atOnce`: Midi transforms the targets as it's cast.
 * @param {Activity} activity
 * @param {object} [options]
 * @param {boolean} [options.choosable]   May its player choose the creature?
 * @param {boolean} [options.set]         Is the app told which are into set creatures?
 * @returns {{profiles: object[], choosable?: true, set?: true, atOnce?: true}}
 */
export function describeTransform(activity, { choosable=false, set=false }={}) {
  const mode = transformMode(activity);
  return {
    profiles: transformProfiles(activity),
    ...((choosable && (mode === "cr")) && { choosable: true }),
    ...((set && (mode === "")) && { set: true }),
    ...(isMidiActivity(activity) && { atOnce: true })
  };
}

/**
 * The one creature a transformation into set creatures turns into, whatever level it's cast at, by
 * name, since 0.62.0: where its mode is `""`, every profile it has with an id names a uuid, all the
 * same one, and that creature can be found, its name, at most 200 characters; else null. Every
 * profile, not only those offered at some level, so that no level could make it another.
 * @param {Activity} activity
 * @returns {string|null}
 */
export function setCreatureOf(activity) {
  try {
    if ( transformMode(activity) !== "" ) return null;
    const profiles = Array.from(activity?.profiles ?? []).filter(profile => typeof profile?._id === "string");
    const uuids = new Set(profiles.map(profile => profile.uuid));
    const [uuid] = uuids;
    if ( (uuids.size !== 1) || !uuid || (typeof uuid !== "string") ) return null;
    const name = globalThis.fromUuidSync?.(uuid, { strict: false })?.name;
    return name ? String(name).slice(0, 200) : null;
  } catch {
    return null;
  }
}
