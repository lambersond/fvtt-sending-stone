/**
 * Which campaigns' apps read the level a held spell's later parts are used at, since 0.61.0: while
 * a character concentrates on a spell, each of its activities after the first is free, used at the
 * level the spell was cast at, and named so on the sheet (`heldAt`). Since 0.63.0, at format 2, the
 * sheet's `concentration` says that level too, where it's known (`level`), and which of those
 * activities spend a slot while the spell isn't held (`spendsSlot`). A script of its own, as
 * feature-slots.mjs is: the Sheets name these for these apps; sheet-rolls.mjs, character-sync.mjs
 * and creature-sync.mjs read it.
 */

/**
 * The format of `heldAt` at which each held spell in the sheet's `concentration` says the level it
 * was cast at, where it's known (`level`), and which of its later parts spend a slot while it isn't
 * held (`spendsSlot`), since 0.63.0.
 * @type {number}
 */
export const HELD_LEVEL = 2;

/**
 * The format of the level a held spell's later parts are used at each campaign's app reads, by id,
 * as its latest answer to a hello or heartbeat said: `heldAt` 1 or later, since 0.61.0. A campaign
 * that reads none has no entry.
 * @type {Map<string, number>}
 */
const readers = new Map();

/**
 * Note which format of the level a held spell's later parts are used at a campaign's app reads,
 * from what it said in answer to its hello or heartbeat: `features.heldAt`, an integer, 1 or more;
 * none where it said anything else, or nothing. The one writer of the readers.
 * @param {string} campaignId
 * @param {object|null} features
 * @returns {number}   The format it read before, 0 for none.
 */
export function noteHeldAtFormat(campaignId, features) {
  const was = heldAtFormat(campaignId);
  const format = features?.heldAt;
  if ( Number.isInteger(format) && (format >= 1) ) readers.set(campaignId, format);
  else readers.delete(campaignId);
  return was;
}

/**
 * Which format of the level a held spell's later parts are used at a campaign's app reads, as its
 * latest answer said.
 * @param {string} campaignId
 * @returns {number}   0 for none.
 */
export function heldAtFormat(campaignId) {
  return readers.get(campaignId) ?? 0;
}

/**
 * Does a campaign's app read the level a held spell's later parts are used at, as its latest answer
 * said?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function heldAtReader(campaignId) {
  return heldAtFormat(campaignId) >= 1;
}
