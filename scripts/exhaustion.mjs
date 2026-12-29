/**
 * Setting a character's exhaustion, since module 0.65.0. dnd5e 6 keeps it twice: the condition's level,
 * which counts, and a number stored on the actor. Writing the number changes the condition with it,
 * but a click on the condition changes its level alone, and leaves the number. So the number is
 * written; and where it is the level wanted already, as writing it again would change nothing, the
 * condition is changed instead. The condition changed alone each time would leave the number behind:
 * a long rest writes one less than the level, and where that's stored already it takes nothing off
 * (D6 documents/actor/actor.mjs:2424-2429, :3688-3693).
 *
 * A script of its own, as a dish's levels (dish-card.mjs) and those a druid brings back from a form
 * (wild-shape.mjs) are set alike. It imports nothing.
 */

/**
 * Set a character's exhaustion to a level; nothing where it's at that level.
 * @param {Actor} actor
 * @param {number} level
 * @param {object} [options]   The update's, where the number is written.
 * @returns {Promise<void>}
 */
export async function setExhaustion(actor, level, options={}) {
  const change = level - (actor.system.attributes?.exhaustion ?? 0);
  if ( !change ) return;
  if ( actor._source.system.attributes.exhaustion === level ) await actor.toggleStatusEffect("exhaustion", { levels: change });
  else await actor.update({ "system.attributes.exhaustion": level }, options);
}
