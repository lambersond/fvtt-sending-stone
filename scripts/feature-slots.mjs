/**
 * Which campaigns' apps read the spell slot a feature's activity spends, since 0.59.0: an activity
 * of anything but a spell with one spell-slot consumption target, such as Wild Companion's "Summon
 * with Spell Slot", named on the sheet (`spellSlot`), with the levels it may spend where its activity
 * scales by the slot's level, and a use's `slot` taken for it, spent at that level as dnd5e's usage
 * dialog would. A script of its own, as in-foundry.mjs is: the Sheets name the slot for these apps,
 * and the Commands take the level chosen from them; character-sync.mjs, creature-sync.mjs and
 * command-uses.mjs read it.
 */

/**
 * The campaigns whose app reads the spell slot a feature spends, by id, as their latest answer to a
 * hello or heartbeat said: `featureSlots` 1 or later, since 0.59.0.
 * @type {Set<string>}
 */
const readers = new Set();

/**
 * Note whether a campaign's app reads the spell slot a feature spends, from what it said in answer
 * to its hello or heartbeat: `features.featureSlots`, an integer, 1 or more; not where it said
 * anything else, or nothing. The one writer of the readers.
 * @param {string} campaignId
 * @param {object|null} features
 * @returns {boolean}   Did it read them before?
 */
export function noteFeatureSlotFormat(campaignId, features) {
  const was = readers.has(campaignId);
  const format = features?.featureSlots;
  if ( Number.isInteger(format) && (format >= 1) ) readers.add(campaignId);
  else readers.delete(campaignId);
  return was;
}

/**
 * Does a campaign's app read the spell slot a feature spends, as its latest answer said?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function featureSlotReader(campaignId) {
  return readers.has(campaignId);
}
