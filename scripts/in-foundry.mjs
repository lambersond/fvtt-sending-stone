/**
 * Which campaigns' apps read uses finished in Foundry, since 0.58.0: an activity the app doesn't use
 * itself that it may use as it is, dnd5e's own use on the Gamemaster's client with nothing chosen,
 * its card left for the Gamemaster to finish, as a summoning whose creature isn't found or a
 * transformation into one set creature (`inFoundry`). A script of its own, as target-counts.mjs is:
 * the Sheets mark those uses for these apps, and the Commands take them from them;
 * character-sync.mjs, creature-sync.mjs and command-uses.mjs read it.
 */

/**
 * The campaigns whose app reads uses finished in Foundry, by id, as their latest answer to a hello
 * or heartbeat said: `inFoundry` 1 or later, since 0.58.0.
 * @type {Set<string>}
 */
const readers = new Set();

/**
 * Note whether a campaign's app reads uses finished in Foundry, from what it said in answer to its
 * hello or heartbeat: `features.inFoundry`, an integer, 1 or more; not where it said anything else,
 * or nothing. The one writer of the readers.
 * @param {string} campaignId
 * @param {object|null} features
 * @returns {boolean}   Did it read them before?
 */
export function noteInFoundryFormat(campaignId, features) {
  const was = readers.has(campaignId);
  const format = features?.inFoundry;
  if ( Number.isInteger(format) && (format >= 1) ) readers.add(campaignId);
  else readers.delete(campaignId);
  return was;
}

/**
 * Does a campaign's app read uses finished in Foundry, as its latest answer said?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function inFoundryReader(campaignId) {
  return readers.has(campaignId);
}
