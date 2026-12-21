/**
 * Which campaigns' apps read the level a held spell's later parts are used at, since 0.61.0: while a
 * character concentrates on a spell, each of its activities after the first is free, used at the
 * level the spell was cast at, and named so on the sheet (`heldAt`). A script of its own, as
 * feature-slots.mjs is: the Sheets name the level for these apps; character-sync.mjs and
 * creature-sync.mjs read it.
 */

/**
 * The campaigns whose app reads the level a held spell's later parts are used at, by id, as their
 * latest answer to a hello or heartbeat said: `heldAt` 1 or later, since 0.61.0.
 * @type {Set<string>}
 */
const readers = new Set();

/**
 * Note whether a campaign's app reads the level a held spell's later parts are used at, from what it
 * said in answer to its hello or heartbeat: `features.heldAt`, an integer, 1 or more; not where it
 * said anything else, or nothing. The one writer of the readers.
 * @param {string} campaignId
 * @param {object|null} features
 * @returns {boolean}   Did it read it before?
 */
export function noteHeldAtFormat(campaignId, features) {
  const was = readers.has(campaignId);
  const format = features?.heldAt;
  if ( Number.isInteger(format) && (format >= 1) ) readers.add(campaignId);
  else readers.delete(campaignId);
  return was;
}

/**
 * Does a campaign's app read the level a held spell's later parts are used at, as its latest answer
 * said?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function heldAtReader(campaignId) {
  return readers.has(campaignId);
}
