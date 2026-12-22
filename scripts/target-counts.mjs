import { isMidiActivity } from "./midi-economy.mjs";
import { dnd5eGeneration } from "./dnd5e-generation.mjs";

/**
 * How many targets a use is made at past its count, since 0.56.0: which campaigns' apps send a use,
 * or an area attack, more targets than its count, and read which counts the game holds
 * (`moreTargets`); and where Midi-QOL holds a use to its count, as its own checks read it, which the
 * sheets mark for those apps (`capped`) and the uses refuse past; and, since 0.57.0, whether Midi
 * reads a creature as in a fight for its Requires Targets "combat" (`isInMidiFight`), as its own
 * `isInCombat` does; and, since 0.62.0, which transformations Midi makes only at their targets
 * (`midiTransformsTargets`), which the uses refuse at no one, dnd5e's generation read from
 * dnd5e-generation.mjs. A script of its own, as check-abilities.mjs is: the Sheets and the Commands
 * both ask it, and it keeps which apps send more, which character-sync.mjs, creature-sync.mjs and
 * command-uses.mjs read.
 */

/**
 * The campaigns whose app sends a use, or an area attack, more targets than its count and reads
 * `capped`, by id, as their latest answer to a hello or heartbeat said: `moreTargets` 1 or later,
 * since 0.56.0.
 * @type {Set<string>}
 */
const readers = new Set();

/**
 * Note whether a campaign's app sends a use, or an area attack, more targets than its count, from
 * what it said in answer to its hello or heartbeat: `features.moreTargets`, an integer, 1 or more;
 * not where it said anything else, or nothing. The one writer of the readers.
 * @param {string} campaignId
 * @param {object|null} features
 * @returns {boolean}   Did it send them before?
 */
export function noteMoreTargetFormat(campaignId, features) {
  const was = readers.has(campaignId);
  const format = features?.moreTargets;
  if ( Number.isInteger(format) && (format >= 1) ) readers.add(campaignId);
  else readers.delete(campaignId);
  return was;
}

/**
 * Does a campaign's app send a use, or an area attack, more targets than its count, as its latest
 * answer said?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function moreTargetReader(campaignId) {
  return readers.has(campaignId);
}

/**
 * Is an activity's count of targets a formula, as Midi-QOL reads one (its
 * activityHasScaledTargetCount, v14 activityHelpers.ts:176-188, which midi-dnd6 imports too)? The
 * count as typed: the activity's own where it overrides its item's target (`target.override`), else
 * its item's (`system._source`), with no fallback to the activity's own; a string, not empty, with a
 * character outside 0-9 and ".". Midi refuses more targets than such a count, at its scaled value,
 * as it confirms the workflow's targets, whatever its other settings. Not sheet-rolls.mjs's
 * `countPerLevel`, which falls back to the activity's count and lets a space by: this predicts Midi.
 * @param {Activity} activity
 * @returns {boolean}
 */
export function midiScalesCount(activity) {
  const typed = activity?.target?.override
    ? activity._source?.target?.affects?.count
    : activity?.item?.system?._source?.target?.affects?.count;
  return (typeof typed === "string") && (typed !== "") && /[^0-9.]/.test(typed);
}

/**
 * Is this actor in a fight as Midi-QOL reads one for its Requires Targets "combat", since 0.57.0:
 * as its isInCombat does (v14 utils.ts:7172-7187; midi-dnd6 imports it, MidiActivityMixin.ts:57,
 * its body taken to be the v14 build's), on this, the Gamemaster's, client. A combatant for it in
 * any encounter Foundry has for the scene they view (`game.combats.combats`: those linked to it
 * and those linked to none), up or not, begun or not: a token's own creature, its uuid a token's,
 * by that token's id alone; any other, a Wild Shape form among them, by the actor id its
 * combatant stored. Not Foundry's `Actor#inCombat`, the encounter up alone, which Midi reads for
 * reactions and Bonus Actions (midi-economy.mjs). Midi's API doesn't offer its own.
 * @param {Actor|null|undefined} actor
 * @returns {boolean}
 */
function isInMidiFight(actor) {
  if ( !actor ) return false;
  const actorUuid = actor.uuid ?? "";
  const tokenId = actorUuid.startsWith("Scene") ? actorUuid.split(".")[3] : null;
  const holds = actorUuid.startsWith("Scene")
    ? combatant => combatant?.tokenId === tokenId
    : combatant => combatant?.actorId === actor.id;
  return (game.combats?.combats ?? []).some(combat => combat.combatants?.some(holds) ?? false);
}

/**
 * Does Midi-QOL's *Requires Targets* apply to a use by this actor now, as its postChatCardChecks
 * reads it (v14 MidiActivityMixin.ts:1761-1764, midi-dnd6 :1784-1787): "always"; "tokens" with
 * tokens on the Gamemaster's scene; "combat" with the actor in a fight as Midi reads one
 * (`isInMidiFight`, since 0.57.0; before it, Foundry's `Actor#inCombat`). Where it applies, Midi
 * refuses a use at no one that needs a target, and more targets than a plain count.
 * @param {Actor} actor
 * @param {object} settings   Midi's settings.
 * @returns {boolean}
 */
export function midiRequiresTargets(actor, settings) {
  const rule = settings?.requiresTargets;
  return (rule === "always") || ((rule === "combat") && isInMidiFight(actor))
    || ((rule === "tokens") && ((canvas?.scene?.tokens?.size ?? 0) > 0));
}

/**
 * Does Midi-QOL hold this activity's use to its count, whatever the fight or the scene: one of its
 * activities (`isMidiActivity`) whose count is a formula as it reads one (`midiScalesCount`), or any
 * while its Requires Targets is "always". Its other settings hang on the fight and the scene as it's
 * used, and are read then (`midiRequiresTargets`). With Midi off, or its activities not replacing
 * dnd5e's, no activity is Midi's, and it's never true.
 * @param {Activity} activity
 * @param {object} [settings]   Midi's settings.
 * @returns {boolean}
 */
export function midiHoldsCount(activity, settings=globalThis.MidiQOL?.configSettings?.() ?? {}) {
  return isMidiActivity(activity) && (midiScalesCount(activity) || (settings.requiresTargets === "always"));
}

/**
 * Does Midi-QOL make this transformation only at its targets, since 0.62.0: one of its own
 * activities (`isMidiActivity`) of type "transform", as Midi transforms only the targets it's
 * given; but, under dnd5e 6, not one of mode "form", which dnd5e 6 puts on its user whoever is
 * targeted (6.0.5 transform.mjs:216-225, reached from its card's Transform), Midi leaving it to
 * dnd5e. Under dnd5e 5.3.3 a mode "form" is nothing of its own: a creature's, as any mode but "" is,
 * which Midi transforms its targets into. The mode is read from the activity itself. The uses refuse
 * one at no one ("target"); dnd5e's own, where Midi's activities don't replace dnd5e's, is never
 * Midi's.
 * @param {Activity} activity
 * @returns {boolean}
 */
export function midiTransformsTargets(activity) {
  if ( !isMidiActivity(activity) || (activity.type !== "transform") ) return false;
  return !((dnd5eGeneration() >= 6) && (activity.transform?.mode === "form"));
}
