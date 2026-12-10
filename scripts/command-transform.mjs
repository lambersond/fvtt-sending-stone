import { FORM_UUID, MODULE_ID } from "./constants.mjs";
import { isId, isObject } from "./command-checks.mjs";
import { given } from "./command-rolls.mjs";
import { isMidiActivity } from "./midi-economy.mjs";
import { CREATURE_INDEX_FIELDS, creaturesIn, packEntryOf, summonPoolOf } from "./pack-creatures.mjs";
import { fitsTransform, offeredTransforms, transformBandOf, transformLabel, transformMode } from "./sheet-transform.mjs";

/**
 * Transformations from the app with a choice, since 0.59.0, for an app that reads them: the profile
 * and creature a use names, checked at the level the activity is cast at; the creature answered as
 * it's cast in place of dnd5e's compendium browser, so that it's flagged on the card as dnd5e flags
 * the browser's pick, or no browser opens where none was chosen; the line its card carries; and a
 * Shift-click on the card's Transform, which opens dnd5e's browser to pick another. Under dnd5e the
 * Gamemaster transforms from the card, as when a player casts it in Foundry; under Midi-QOL, Midi
 * transforms the targets as it's cast.
 *
 * A script of its own beside command-uses.mjs, which casts the activity, as command-summon.mjs is
 * for summonings: what a transformation alone asks, its check, the flag its card carries, its hooks
 * and the creatures it may become, listed for the app through command-summon.mjs's listing; and
 * whether a card names a creature, which a summoning's card asks too.
 */

/**
 * The player's choice for a transformation's use, as it's cast, or why the use is refused, spending
 * nothing: the profile named, else the first offered at the level it's cast at, as dnd5e's usage
 * dialog would offer it there, one offered there or `"activity"`; for one by Challenge Rating the
 * creature named, a compendium Actor's uuid, checked again as `chosenTransform` has it, else
 * `"creature"`. Under Midi-QOL, which transforms its targets as it's cast, one by Challenge Rating
 * with no creature is refused `"creature"`, as Midi would stop the use to open dnd5e's browser on the
 * Gamemaster's client. The card notes the choice only where it names a creature or the level offered
 * more than one profile.
 * @param {object} command
 * @param {Activity} activity   The activity used, its item the one the card is of.
 * @param {Activity} scaled     The activity as it's cast, at the level it's cast at.
 * @param {object} [options]
 * @param {Campaign|null} [options.campaign]   Whose compendiums the creature is of.
 * @param {boolean} [options.through]          Is it used through another activity, a forward or a
 *                                             Cast, whose player chooses no creature?
 * @returns {Promise<{refusal: string}|{profile: string, creature: string|null, card: object|null}>}
 */
export async function transformChoice(command, activity, scaled, { campaign=null, through=false }={}) {
  const offered = offeredTransforms(scaled);
  const chosen = command.transform;
  const profile = given(chosen?.profile) ? offered.find(each => each._id === chosen.profile) : offered[0];
  if ( !profile ) return { refusal: "activity" };
  const creature = given(chosen?.creature)
    ? await chosenTransform(chosen.creature, scaled, profile, { campaign, through: through || given(command.of) }) : null;
  if ( given(chosen?.creature) && !creature ) return { refusal: "creature" };
  if ( isMidiActivity(activity) && (transformMode(scaled) === "cr") && !creature ) return { refusal: "creature" };
  const noted = Boolean(creature) || (offered.length > 1);
  return {
    profile: profile._id,
    creature: creature?.uuid ?? null,
    card: noted ? {
      item: activity.item.id, activity: activity.id, profile: profile._id, label: transformLabel(scaled, profile),
      ...(creature && { creature })
    } : null
  };
}

/**
 * The creature the player chose for a transformation by Challenge Rating, as its card notes it,
 * `{uuid, name}`, checked as it's cast: of one of the campaign's compendiums, still in its index, and
 * one the profile may become at the level it's cast at, as the app was told (`fitsTransform`). Null
 * where it can't be chosen so: through another activity or for a companion, whose player chooses
 * none, or for a transformation not by Challenge Rating.
 * @param {string} uuid
 * @param {Activity} scaled     The activity as it's cast.
 * @param {object} profile
 * @param {object} options
 * @param {Campaign|null} options.campaign
 * @param {boolean} options.through
 * @returns {Promise<{uuid: string, name: string}|null>}
 */
async function chosenTransform(uuid, scaled, profile, { campaign, through }) {
  if ( through || (transformMode(scaled) !== "cr") ) return null;
  const found = packEntryOf(uuid);
  const pack = found ? summonPoolOf(campaign).find(each => each.collection === found.collection) : null;
  if ( !pack ) return null;
  const index = await pack.getIndex({ fields: CREATURE_INDEX_FIELDS });
  const entry = index?.get?.(found.id) ?? null;
  const band = transformBandOf(scaled, profile);
  if ( (band === undefined) || !fitsTransform(entry, pack, profile, band) ) return null;
  return { uuid, name: String(entry.name ?? "").slice(0, 200) };
}

/**
 * What a transformation's card carries of the player's choice, beside the app's own flags: the
 * choice `transformChoice` noted, where it noted one.
 * @param {object} use   What the use is made with.
 * @returns {{transform?: object}}
 */
export function transformFlag(use) {
  return use?.transforming?.card ? { transform: use.transforming.card } : {};
}

/**
 * Answer a transformation's creature as it's cast, in place of dnd5e's compendium browser: while the
 * use is made, the activity dnd5e posts this command's card from (`dnd5e.preCreateUsageMessage`,
 * acting only on the message flagged with its command's id, as one character's queue runs beside
 * another's), the very one whose `_finalizeUsage` asks `queryActor` next, is given its own
 * `queryActor`, which answers the creature the player chose; with none, null, as a browser closed,
 * so that nothing opens on the Gamemaster's screen as it's cast and the card's Transform asks. It
 * answers for the whole use, as Midi-QOL asks again where dnd5e 5 hasn't yet written the flag. Does
 * nothing for any other use.
 * @param {object} command
 * @param {object} use   What the use is made with.
 * @returns {() => void}   Takes the hook off, and the answer from the activity given it.
 */
export function answerCreature(command, use) {
  if ( !use?.transforming ) return () => {};
  const uuid = use.transforming.creature ?? null;
  const answered = new Set();
  const answer = (activity, message) => {
    if ( (message?.data?.flags?.[MODULE_ID]?.use !== command.id) || (activity?.type !== "transform") ) return;
    activity.queryActor = async () => uuid;
    answered.add(activity);
  };
  Hooks.on("dnd5e.preCreateUsageMessage", answer);
  return () => {
    Hooks.off("dnd5e.preCreateUsageMessage", answer);
    for ( const activity of answered ) delete activity.queryActor;
  };
}

/* -------------------------------------------- */
/*  The creatures a transformation may become   */
/* -------------------------------------------- */

/**
 * The creatures a profile of a transformation by Challenge Rating may become at the level it's cast
 * at, from the campaign's compendiums, for the app's list, as `creaturesIn` lists them, with the most
 * Challenge Rating, null for no limit. Null where the most can't be worked out, as without dnd5e's
 * `simplifyBonus`.
 * @param {Campaign} campaign
 * @param {Activity} scaled     The activity as it's cast.
 * @param {object} profile
 * @returns {Promise<{creatures: object[], more: boolean, cr: number|null}|null>}
 */
export async function listTransformCreatures(campaign, scaled, profile) {
  const band = transformBandOf(scaled, profile);
  if ( band === undefined ) return null;
  const listed = await creaturesIn(summonPoolOf(campaign), (entry, pack) => fitsTransform(entry, pack, profile, band));
  return { ...listed, cr: band };
}

/* -------------------------------------------- */
/*  The card                                    */
/* -------------------------------------------- */

/**
 * A card's choice, as `transformChoice` wrote it, where it can be read: its item, activity and
 * profile ids, its label, and the creature where chosen, a compendium Actor's uuid and its name. Null
 * for anything else.
 * @param {unknown} flag
 * @returns {{item: string, activity: string, profile: string, label: string,
 *   creature?: {uuid: string, name: string}}|null}
 */
function cardChoice(flag) {
  if ( !isObject(flag) ) return null;
  const { item, activity, profile, label, creature } = flag;
  if ( !isId(item) || !isId(activity) || !isId(profile) || (typeof label !== "string") || !label ) return null;
  if ( given(creature) && !isCreature(creature) ) return null;
  return { item, activity, profile, label, ...(given(creature) && { creature: { uuid: creature.uuid, name: creature.name } }) };
}

/**
 * Is this a card's creature, a compendium Actor's uuid and a name of 1 to 200 characters: a
 * summoning's card's, as `chosenCreature` noted it since 0.58.0, or a transformation's, as
 * `chosenTransform` did?
 * @param {unknown} creature
 * @returns {boolean}
 */
export function isCreature(creature) {
  return isObject(creature) && (typeof creature.uuid === "string") && FORM_UUID.test(creature.uuid)
    && (typeof creature.name === "string") && (creature.name.length >= 1) && (creature.name.length <= 200);
}

/**
 * The Transform buttons a listener has been added to, so that a card drawn again keeps one.
 * @type {WeakSet<HTMLElement>}
 */
const listening = new WeakSet();

/**
 * A transformation's card, as any client draws it (`dnd5e.renderChatMessage`): on a card the app
 * cast with a choice, the line that says it, "Chosen on Sending Stone: Wolf for Challenge Rating of 4
 * or lower", or "Chosen on Sending Stone: Riding Horse", once, before the card's buttons, or at the
 * end of the card where a viewer is shown none. Where it names the player's creature, which dnd5e's
 * Transform then becomes without its compendium browser: for whoever may press Transform
 * (`canTransform`), a second sentence, that a Shift-click picks another; and on the Transform button a
 * listener that takes a Shift-click from dnd5e, which hears the click on the message's element after
 * the button, and opens the browser (`transformPicked`). Every other click is dnd5e's.
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 * @returns {void}
 */
function drawTransformChoice(message, html) {
  if ( typeof html?.querySelectorAll !== "function" ) return;
  const current = game.messages?.get?.(message?.id) ?? message;
  const choice = cardChoice(current?.flags?.[MODULE_ID]?.transform);
  if ( !choice ) return;
  const buttons = Array.from(html.querySelectorAll('[data-action="transformActor"]'));
  if ( choice.creature ) {
    for ( const button of buttons ) {
      if ( listening.has(button) ) continue;
      listening.add(button);
      button.addEventListener("click", event => {
        if ( !event?.shiftKey ) return;
        event.stopPropagation();
        event.preventDefault();
        transformPicked(game.messages?.get?.(message.id) ?? message, button);
      });
    }
  }
  if ( html.querySelector(".sending-stone-transform-choice") ) return;
  const line = html.ownerDocument.createElement("p");
  line.className = "sending-stone-transform-choice";
  line.textContent = choice.creature
    ? game.i18n.format("SENDINGSTONE.Roll.TransformCreatureChoice", { creature: choice.creature.name, choice: choice.label })
    : game.i18n.format("SENDINGSTONE.Roll.TransformChoice", { choice: choice.label });
  if ( choice.creature && mayTransform(current) ) {
    const shift = html.ownerDocument.createElement("span");
    shift.className = "sending-stone-transform-shift";
    shift.textContent = game.i18n.localize("SENDINGSTONE.Roll.TransformCreatureShift");
    line.append(" ", shift);
  }
  const row = buttons[0]?.closest(".card-buttons, .icon-row");
  if ( row ) {
    row.before(line);
    return;
  }
  const content = html.querySelector(".message-content");
  (content?.querySelector(".chat-card") ?? content ?? html).append(line);
}

/**
 * May this client press a card's Transform, as dnd5e shows it (`canTransform`)?
 * @param {ChatMessage} message
 * @returns {boolean}
 */
function mayTransform(message) {
  try {
    return message?.getAssociatedActivity?.()?.canTransform === true;
  } catch {
    return false;
  }
}

/**
 * A Shift-click on a card's Transform: what dnd5e's own action does with no creature flagged
 * (5.3.3 transform.mjs's `#transformActor`, 6.0.5's alike), its compendium browser asked for
 * another, on the card's activity as dnd5e's card has it (mixin.mjs's `onChatAction`): a clone of its
 * item with what it spent and its scaling, the button off while it runs. The clicker's controlled
 * tokens, else their own character's on the scene (`getSceneTargets`), else that character, become
 * the creature picked, with the activity's settings; with none, or none picked, dnd5e's warnings.
 * @param {ChatMessage} message
 * @param {HTMLButtonElement} button
 * @returns {Promise<void>}
 */
async function transformPicked(message, button) {
  button.disabled = true;
  try {
    const used = message.getAssociatedActivity?.();
    if ( !used ) return;
    const consumed = used.createConsumedFlag?.(message.getAssociatedActor?.(), message.system?.deltas);
    const scaling = message.system?.scaling ?? 0;
    const item = (consumed || scaling)
      ? used.item.clone({ "flags.dnd5e": { consumed, scaling } }, { keepId: true }) : used.item;
    const activity = item.system.activities.get(used.id) ?? used;
    const targets = Array.from(globalThis.dnd5e?.utils?.getSceneTargets?.() ?? []);
    if ( !targets.length && game.user?.character ) targets.push(game.user.character);
    if ( !targets.length ) {
      ui.notifications?.warn("DND5E.ActionWarningNoToken", { localize: true });
      return;
    }
    const profileId = message.getFlag?.("dnd5e", "transform.profile");
    const profile = activity.profiles.find(each => each._id === profileId) || activity.profiles[0];
    const uuid = await activity.queryActor(profile);
    const source = uuid ? await fromUuid(uuid) : null;
    if ( !source ) {
      ui.notifications?.warn("DND5E.TRANSFORM.Warning.SourceActor", { localize: true });
      return;
    }
    for ( const target of targets ) {
      const actor = (typeof target?.transformInto === "function") ? target : target?.actor;
      await actor?.transformInto(source, activity.settings);
    }
  } catch (err) {
    console.error(`${MODULE_ID} | A transformation couldn't be made from its card's Transform:`, err);
  } finally {
    button.disabled = false;
  }
}

/**
 * Listen for transformations' cards, on every client.
 * @returns {void}
 */
export function registerTransformHooks() {
  Hooks.on("dnd5e.renderChatMessage", drawTransformChoice);
}
