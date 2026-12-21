/**
 * Which campaigns' apps read the spell slot a feature's activity spends, since 0.59.0: an activity
 * of anything but a spell with one spell-slot consumption target, such as Wild Companion's "Summon
 * with Spell Slot", named on the sheet (`spellSlot`), with the levels it may spend where its activity
 * scales by the slot's level, and a use's `slot` taken for it, spent at that level as dnd5e's usage
 * dialog would. Since 0.61.0, at format 2, one that gives a slot back, such as Font of Magic's
 * "Regain Spell Slot", is named too (`slotBack`), with the levels it may give back and what each
 * costs, and a use's `slot` taken for it. A script of its own, as in-foundry.mjs is: the Sheets name
 * the slot for these apps, and the Commands take the level chosen from them; sheet-rolls.mjs,
 * character-sync.mjs, creature-sync.mjs and command-uses.mjs read it.
 */

/**
 * The format of `featureSlots` at which an activity that gives a spell slot back is named, and its
 * use's `slot` taken, since 0.61.0.
 * @type {number}
 */
export const SLOT_BACK = 2;

/**
 * The format of the spell slot a feature spends each campaign's app reads, by id, as its latest
 * answer to a hello or heartbeat said: `featureSlots` 1 or later, since 0.59.0. A campaign that reads
 * none has no entry.
 * @type {Map<string, number>}
 */
const readers = new Map();

/**
 * Note which format of the spell slot a feature spends a campaign's app reads, from what it said in
 * answer to its hello or heartbeat: `features.featureSlots`, an integer, 1 or more; none where it
 * said anything else, or nothing. The one writer of the readers.
 * @param {string} campaignId
 * @param {object|null} features
 * @returns {number}   The format it read before, 0 for none.
 */
export function noteFeatureSlotFormat(campaignId, features) {
  const was = featureSlotFormat(campaignId);
  const format = features?.featureSlots;
  if ( Number.isInteger(format) && (format >= 1) ) readers.set(campaignId, format);
  else readers.delete(campaignId);
  return was;
}

/**
 * Which format of the spell slot a feature spends a campaign's app reads, as its latest answer said.
 * @param {string} campaignId
 * @returns {number}   0 for none.
 */
export function featureSlotFormat(campaignId) {
  return readers.get(campaignId) ?? 0;
}

/**
 * Does a campaign's app read the spell slot a feature spends, as its latest answer said?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function featureSlotReader(campaignId) {
  return featureSlotFormat(campaignId) >= 1;
}
