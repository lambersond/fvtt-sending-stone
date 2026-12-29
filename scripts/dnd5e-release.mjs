import { MODULE_ID } from "./constants.mjs";

/**
 * Whether the world runs a dnd5e older than the first this module works under, and what it does then:
 * nothing but tell its Gamemasters, once as the world loads. module.json names the same release, by
 * which Foundry keeps the module off such a world itself; this is for wherever it's loaded all the same.
 */

/** The first dnd5e the module works under. */
const FIRST = "6.1.0";

/**
 * Is the world's dnd5e older than that? Never under another system.
 * @returns {boolean}
 */
export function dnd5eTooOld() {
  return (game.system.id === "dnd5e") && foundry.utils.isNewerVersion(FIRST, game.system.version);
}

/**
 * Tell a Gamemaster what to do about it. It stays until it's closed, as nothing else says why the app
 * hears nothing.
 * @returns {void}
 */
export function tellDnd5eTooOld() {
  if ( !game.user.isGM ) return;
  const said = game.i18n.format("SENDINGSTONE.Notify.OldDnd5e", { version: game.system.version });
  console.warn(`${MODULE_ID} | ${said}`);
  ui.notifications.warn(said, { permanent: true });
}
