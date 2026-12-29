/**
 * Which generation of dnd5e the world runs, by the first number of the system's version, and whether
 * it's one this module's own rolls were tried on.
 *
 * Every script that asks it does so here, from Ground up, target-counts.mjs among them. So it's a
 * file of its own, a leaf importing nothing, as check-abilities.mjs is.
 */

/**
 * dnd5e's generation, as its version's first number has it: 5 for 5.3.3, 6 for 6.1.2.
 * @returns {number}
 */
export function dnd5eGeneration() {
  return Number.parseInt(String(game.system?.version ?? ""));
}

/**
 * Is the world's game a dnd5e this module's own rolls were tried on, 6? Asked by what writes dnd5e's
 * own data itself, or reads an effect's by its names: effects' dice, a description's rolls, an item's
 * checks, dishes and the dice asked later. None of them is done under a dnd5e 7, whose names nobody
 * has read yet, and which drops the old names effects still go by; the hello and the app say so.
 * @returns {boolean}
 */
export function dnd5eTried() {
  return (game.system?.id === "dnd5e") && (dnd5eGeneration() === 6);
}
