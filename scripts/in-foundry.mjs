/**
 * Which campaigns' apps read uses finished in Foundry, since 0.58.0: an activity the app doesn't use
 * itself that it may use as it is, dnd5e's own use on the Gamemaster's client with nothing chosen,
 * its card left for the Gamemaster to finish, as a summoning whose creature isn't found or a
 * transformation into one set creature (`inFoundry`). Since 0.61.0, at format 2, any spell's
 * activity the app doesn't use itself, read by its structure, not its kind; and since 0.62.0, at
 * format 3, which of those the game makes only at someone (`someone`). A script of its own, as
 * target-counts.mjs is: the Sheets mark those uses for these apps, and the Commands take them from
 * them; sheet-rolls.mjs, character-sync.mjs, creature-sync.mjs and command-uses.mjs read it.
 */

/**
 * The format of `inFoundry` at which any spell's activity the app doesn't use itself is marked, not
 * only a summoning's or a transformation's, since 0.61.0.
 * @type {number}
 */
export const ANY_KIND = 2;

/**
 * The format of `inFoundry` at which a use the app may make only as it is says where the game makes
 * it only at someone (`someone`), so that the app asks for a target before it's sent, since 0.62.0.
 * @type {number}
 */
export const TARGET_NEEDED = 3;

/**
 * The format of uses finished in Foundry each campaign's app reads, by id, as its latest answer to a
 * hello or heartbeat said: `inFoundry` 1 or later, since 0.58.0. A campaign that reads none has no
 * entry.
 * @type {Map<string, number>}
 */
const readers = new Map();

/**
 * Note which format of uses finished in Foundry a campaign's app reads, from what it said in answer
 * to its hello or heartbeat: `features.inFoundry`, an integer, 1 or more; none where it said
 * anything else, or nothing. The one writer of the readers.
 * @param {string} campaignId
 * @param {object|null} features
 * @returns {number}   The format it read before, 0 for none.
 */
export function noteInFoundryFormat(campaignId, features) {
  const was = inFoundryFormat(campaignId);
  const format = features?.inFoundry;
  if ( Number.isInteger(format) && (format >= 1) ) readers.set(campaignId, format);
  else readers.delete(campaignId);
  return was;
}

/**
 * Which format of uses finished in Foundry a campaign's app reads, as its latest answer said.
 * @param {string} campaignId
 * @returns {number}   0 for none.
 */
export function inFoundryFormat(campaignId) {
  return readers.get(campaignId) ?? 0;
}

/**
 * Does a campaign's app read uses finished in Foundry, as its latest answer said?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function inFoundryReader(campaignId) {
  return inFoundryFormat(campaignId) >= 1;
}
