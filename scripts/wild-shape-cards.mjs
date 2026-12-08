import { MODULE_ID } from "./constants.mjs";
import { dnd5eGeneration } from "./dnd5e-generation.mjs";
import { heldOf, hersIn } from "./wild-shape-effects.mjs";

/**
 * A Wild Shape form's chat cards of the druid's own items, pointed at her own copy as the form goes,
 * since module 0.59.0. dnd5e's card names its item and activity by uuid: cast as a beast, the form's
 * copy of her spell, which is deleted with the form, so its buttons from before the return, a later
 * save or damage, find no spell, and the effects it applies tie to no one's concentration. As each
 * form dnd5e made of her is deleted, on the bridge, every card naming one of the form's items she
 * holds by its id is written as a card she made as herself: dnd5e's item and activity uuids, its
 * speaker's actor, and the app's use's `usage.actor`, but a Midi-QOL workflow's, which was the form's
 * and goes with it. A card of the form's own items, as the Wolf's Bite, is left as it is.
 *
 * A script of its own as the one part of Wild Shape that writes chat messages: wild-shape.mjs calls
 * it as a form is deleted (`formDeleted`).
 */

/**
 * Where dnd5e keeps the uuids of a card's item and activity: dnd5e 6's `system`, and dnd5e 5's
 * flags, which a card made under it keeps in a world now on dnd5e 6.
 * @type {string[]}
 */
const UUID_PATHS = ["system.item.uuid", "system.activity.uuid", "flags.dnd5e.item.uuid", "flags.dnd5e.activity.uuid"];

/**
 * What a chat message stores at a path of `UUID_PATHS`: `system`'s under dnd5e 6 alone. Under dnd5e
 * 5 a usage card's `system.item` and `system.activity` are getters, its `getAssociatedItem` and
 * `getAssociatedActivity` (5.3.3 data/chat-message/usage-message-data.mjs:48-50, :68-70), stored
 * nowhere: read, each would look its item up again, and an item rebuilt from the data a card stored,
 * where its use deleted it, would name another uuid than the card's.
 * @param {ChatMessage} message
 * @param {string} path
 * @returns {unknown}
 */
function storedAt(message, path) {
  if ( path.startsWith("system.") && !(dnd5eGeneration() >= 6) ) return undefined;
  return foundry.utils.getProperty(message, path);
}

/**
 * The id of the form's item a chat message names, by dnd5e's item uuid on it, `system.item.uuid` or
 * else `flags.dnd5e.item.uuid`, as dnd5e reads them, where stored (`storedAt`):
 * `Actor.<the form's id>.Item.<id>`; null where it names no item of the form's.
 * @param {ChatMessage} message
 * @param {Actor} form
 * @returns {string|null}
 */
function formItemOf(message, form) {
  const uuid = storedAt(message, "system.item.uuid") ?? storedAt(message, "flags.dnd5e.item.uuid");
  if ( typeof uuid !== "string" ) return null;
  const prefix = `Actor.${form.id}.Item.`;
  const id = uuid.startsWith(prefix) ? uuid.slice(prefix.length) : null;
  return (id && /^[A-Za-z0-9]+$/.test(id)) ? id : null;
}

/**
 * What a chat message of a deleted form's is written with to name the druid's own copy, flat, with
 * its `_id`: only for one whose dnd5e item uuid names one of the form's items she holds by its id
 * (`heldOf`); each change only where the message stores the field (`storedAt`) and it differs.
 * dnd5e's item and activity uuids, in `system` and in its flags, each
 * `Actor.<the form's id>.Item.<id>` written as hers, what follows it kept, as an activity's
 * (`hersIn`); the speaker's actor, her id where it is the form's, its alias, token and scene kept,
 * so that a card spoken with no token is hers once the form is gone; and the app's use's
 * `usage.actor`, her uuid where it is the form's, but where the use was Midi-QOL's (`usage.path`
 * `"midi"`), whose workflow was the form's. Null where nothing changes.
 * @param {ChatMessage} message
 * @param {Actor} form       The form being deleted.
 * @param {Actor} original   The druid.
 * @param {Set<string>} held   `heldOf`'s, of the druid.
 * @returns {object|null}
 */
export function cardChanges(message, form, original, held) {
  const id = formItemOf(message, form);
  if ( !id || !held.has(id) ) return null;
  const changes = {};
  for ( const path of UUID_PATHS ) {
    const value = storedAt(message, path);
    if ( typeof value !== "string" ) continue;
    const hers = hersIn(value, [form.id], original.uuid, held);
    if ( hers !== value ) changes[path] = hers;
  }
  if ( message.speaker?.actor === form.id ) changes["speaker.actor"] = original.id;
  const usage = message.flags?.[MODULE_ID]?.usage;
  if ( (usage?.actor === form.uuid) && (usage.path !== "midi") ) changes[`flags.${MODULE_ID}.usage.actor`] = original.uuid;
  return Object.keys(changes).length ? { _id: message.id, ...changes } : null;
}

/**
 * Point a deleted form's chat cards of the druid's own items at her own copy (`cardChanges`), on the
 * bridge, as the form goes: every chat message read, and those changed written in one update, none
 * where none changed. Where that throws, each is written alone, and one that can't be is logged by
 * its item's name, the rest written. It never throws.
 * @param {Actor} form       The form being deleted.
 * @param {Actor} original   The druid.
 * @returns {Promise<void>}
 */
export async function pointCards(form, original) {
  const held = heldOf(original);
  const changes = [];
  for ( const message of game.messages?.contents ?? [] ) {
    const change = cardChanges(message, form, original, held);
    if ( change ) changes.push({ change, message });
  }
  if ( !changes.length ) return;
  try {
    await ChatMessage.implementation.updateDocuments(changes.map(each => each.change));
    return;
  } catch {
    // Written one by one below, so that one that can't be never costs the rest.
  }
  for ( const { change, message } of changes ) {
    try {
      await ChatMessage.implementation.updateDocuments([change]);
    } catch (err) {
      const item = formItemOf(message, form);
      console.error(`${MODULE_ID} | Could not point the card of ${original.items?.get?.(item)?.name ?? item} at ${original.name}`, err);
    }
  }
}
