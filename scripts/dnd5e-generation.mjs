/**
 * Which generation of dnd5e the world runs: 5 or 6, by the first number of the system's version.
 *
 * Every script that asks it does so here: since module 0.60.0 (item 158) twelve, from the game's
 * layer up, among them damage on its own, a plain roll, the dishes, how hurt a creature is and a
 * form's chat cards, where seven read the version by hand; and since module 0.62.0
 * target-counts.mjs in Ground too, for the transformations Midi-QOL makes only at their targets. So
 * it's a file of its own, a leaf importing nothing, as check-abilities.mjs is.
 */

/**
 * dnd5e's generation, as its version's first number has it: 5 for 5.3.3, 6 for 6.0.5.
 * @returns {number}
 */
export function dnd5eGeneration() {
  return Number.parseInt(String(game.system?.version ?? ""));
}
