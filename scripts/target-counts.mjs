/**
 * How many targets a use is made at past its count, since 0.56.0: which campaigns' apps send a use,
 * or an area attack, more targets than its count (`moreTargets`); and where Midi-QOL holds a use to
 * its count, as its own checks read it, which the uses refuse past. A script of its own, as
 * check-abilities.mjs is: the uses ask it, and the sheets will, and it keeps which apps send more,
 * which character-sync.mjs and command-uses.mjs read.
 */

/**
 * The campaigns whose app sends a use, or an area attack, more targets than its count, by id, as
 * their latest answer to a hello or heartbeat said: `moreTargets` 1 or later, since 0.56.0.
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
 * Does Midi-QOL's *Requires Targets* apply to a use by this actor now, as its postChatCardChecks
 * reads it (v14 MidiActivityMixin.ts:1762-1764, midi-dnd6 :1785-1787): "always"; "combat" with the
 * actor in a fight; "tokens" with tokens on the Gamemaster's scene. Where it applies, Midi refuses a
 * use at no one that needs a target, and more targets than a plain count.
 * @param {Actor} actor
 * @param {object} settings   Midi's settings.
 * @returns {boolean}
 */
export function midiRequiresTargets(actor, settings) {
  const rule = settings?.requiresTargets;
  return (rule === "always") || ((rule === "combat") && Boolean(actor?.inCombat))
    || ((rule === "tokens") && ((canvas?.scene?.tokens?.size ?? 0) > 0));
}
