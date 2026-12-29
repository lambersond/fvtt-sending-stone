import { MODULE_ID, ROLL_TAG, SETTINGS } from "./constants.mjs";
import { cardTargetAcs, damageRolledFrom } from "./chat-data.mjs";
import {
  appFlags, authorFor, commandRefusal, describeResult, errorText, failedResult, findMessage, given, PUBLIC
} from "./command-rolls.mjs";
import {
  checkedUntilSpent, costCheck, matchesDice, modifiedDice, readModifiers, takesAway, unmaximizable, withPlan
} from "./dice-plan.mjs";
import { applyChosen, enchantChoice, enchantedOf, enchantResult, endAll, notApplied } from "./command-enchant.mjs";
import { summonChoice, summonFlag } from "./command-summon.mjs";
import { answerCreature, transformChoice, transformFlag } from "./command-transform.mjs";
import { midiIntegration, resultsAlways } from "./config.mjs";
import { commandActor } from "./creatures.mjs";
import { bindWorkflow, midiAverages } from "./later-dice.mjs";
import {
  fightOf, isMidiActivity, markMidiBonusAction, markMidiReaction, midiActivities, midiBonusActionUsed,
  midiReactionUsed
} from "./midi-economy.mjs";
import { midiPromptWaits } from "./midi-prompts.mjs";
import { outcomeOf } from "./results.mjs";
import { eligibleSlots, previewDamage, slotChoice } from "./sheet-links.mjs";
import { effectsOf, enchantInPlay, originOf } from "./sheet-enchant.mjs";
import { availableProfiles, summonFormat, summonInPlay } from "./sheet-summon.mjs";
import { CHOOSE_TRANSFORM, transformInPlay, transformReader } from "./sheet-transform.mjs";
import {
  castSpellOf, checkUsable, followUpCheck, forwardTarget, FORWARDED, freeCheck, heldLevelOf, neverSpendsSlot,
  offeredLevels, slotBackOf, slotSteps, spentSlotOf, usedAsIs, USES
} from "./sheet-rolls.mjs";
import { castCopy, finite } from "./sheet-values.mjs";
import { midiRequiresTargets, midiScalesCount, midiTransformsTargets, moreTargetReader } from "./target-counts.mjs";
import { ANY_KIND, inFoundryFormat } from "./in-foundry.mjs";
import { featureSlotFormat, SLOT_BACK } from "./feature-slots.mjs";
import { dnd5eGeneration } from "./dnd5e-generation.mjs";

/**
 * Making a player's attack, spell or feature from the Sending Stone app: using the item as in
 * Foundry, spending what it spends, at the targets the player picked, with the spell slot,
 * ammunition and attack mode they chose; for an attack, rolling it with the d20s they rolled; and
 * once they roll it, its damage or healing, on the same use, with their dice.
 *
 * Where Midi-QOL's activities make every use of an item a workflow, the use goes through that
 * workflow, as if the player had used it in Foundry: Midi checks the hit, has the targets roll their
 * saving throws and, once the damage is rolled, applies it, as the Gamemaster has it set up. An
 * area around its user that Midi would target itself is used at the targets picked, put back as
 * Midi confirms them, its template still placed where Midi places one. Otherwise dnd5e's own cards
 * are posted, for the Gamemaster to apply what they show. What would open a dialog on the
 * Gamemaster's screen is refused beforehand, where it can be known.
 *
 * A spell an item casts, such as a staff's Silvery Barbs, is cast from the item by its Cast
 * activity: through the activity of the copy of the spell dnd5e keeps for it, as dnd5e's Cast
 * activity would cast it, which spends the item's uses rather than a spell slot; at the level the
 * player chose, where the Cast activity lets it be cast higher for more of them, as a wand of magic
 * missiles does.
 *
 * Since 0.56.0, for an app that says it sends them, a use or an area attack is made at more targets
 * than its count, as Foundry takes any number, but where Midi-QOL would refuse them.
 *
 * Since 0.57.0, under Midi-QOL, an area whose Auto Target, as it's cast, would make whoever is in a
 * template placed from its card its targets has no Place Template on its card; and an area's damage,
 * where Midi takes its targets from the Gamemaster's as it's rolled, waits while a target it was
 * used at is off their canvas.
 *
 * Since 0.58.0, for an app that reads them, an activity the app doesn't use itself that it may use
 * as it is (sheet-rolls.mjs's `usedAsIs`) is used so: dnd5e's own use, at no one, with nothing
 * chosen, its card left for the Gamemaster to finish, a summoning's creature placed by their hand,
 * a transformation's Transform pressed by them. Since 0.61.0, for an app that reads format 2, a
 * spell's activity of any kind so, and one through a forward; its card keeps its Place Template;
 * and one used as it is is used at the targets the player picked, as any use is.
 *
 * Since 0.61.0, under dnd5e 6 without Midi-QOL, a use's card, an attack's roll and the damage
 * rolled later name the player's picks in dnd5e 6's own `system.targets`, which dnd5e 6 would fill
 * with the Gamemaster's targets of the moment, as well as in the flags dnd5e 5 reads.
 *
 * Since 0.61.0, without Midi-QOL, an area's card has no Place Template either, unless it's used as
 * it is: area-check.mjs gives the Gamemaster Place area on it, which checks who the area catches,
 * from what is kept here, each pick's token among it.
 */

/**
 * How long a Midi-QOL use may take, in milliseconds, before it's given up on: until its attack is
 * rolled, it waits for its damage, or it ends. Midi waits on the Gamemaster when it asks them
 * something, such as a target's reaction, and on players rolling their targets' saving throws.
 * @type {number}
 */
const USE_WITHIN = 300_000;

/**
 * How long, at most, the Gamemaster's targets stay a Midi-QOL use's while its damage is rolled into
 * its workflow, in milliseconds: Midi takes an area's targets from them once the damage is rolled,
 * after the Gamemaster has confirmed it, where they're asked to.
 * @type {number}
 */
const TARGETS_HELD = 60_000;

/**
 * How often a Midi-QOL workflow is looked at while it's under way, in milliseconds.
 * @type {number}
 */
const CHECK_EVERY = 100;

/**
 * The activations Midi-QOL counts as using a reaction.
 * @type {Set<string>}
 */
const REACTIONS = new Set(["reaction", "reactiondamage", "reactionmanual", "reactionpreattack"]);

/**
 * The kinds of target Midi-QOL won't use an activity without, where it needs targets.
 * @type {Set<string>}
 */
const CREATURES = new Set(["creature", "enemy", "ally", "willing"]);

/**
 * The states of a Midi-QOL workflow through which it may still take an area's targets from the
 * Gamemaster's, once its damage is rolled.
 * @type {string[]}
 */
const TAKING_TARGETS = [
  "WorkflowState_WaitForDamageRoll", "WorkflowState_ConfirmRoll", "WorkflowState_RollConfirmed",
  "WorkflowState_DamageRollStarted"
];

/**
 * Since 0.57.0, dnd5e's Place Template button in a usage card's content, one tag whose action is
 * placeTemplate, its attributes on one line or several, never reaching into another tag.
 * @type {RegExp}
 */
const PLACE_TEMPLATE_BUTTON = /<button\b[^>]*\bdata-action="placeTemplate"[^>]*>[\s\S]*?<\/button>/;

/**
 * The latest Midi-QOL use, which the next waits for: each sets the Gamemaster's targets.
 * @type {Promise<unknown>}
 */
let midiQueue = Promise.resolve();

/* -------------------------------------------- */
/*  Availability                                */
/* -------------------------------------------- */

// Since 0.41.0 in midi-economy.mjs, which the uses, Wild Shape and damage on its own share; still
// exported from here, where the harness imports it.
export { midiActivities };

/**
 * Does the Gamemaster let a Midi-QOL use be made at targets their canvas doesn't draw, such as on
 * another level, leaving those to be applied from its card?
 * @returns {boolean}
 */
function offCanvasTargets() {
  return game.settings.get(MODULE_ID, SETTINGS.OFF_CANVAS_TARGETS) === true;
}

/* -------------------------------------------- */
/*  Uses                                        */
/* -------------------------------------------- */

/**
 * Make a player's attack, or their use of a spell or feature, for their character, if the campaign
 * takes them and the character can make it now: use the item, then, for an attack, attack, and for
 * an enchantment, apply it. Since 0.36.0 one of a companion of theirs, named by `of`, on its live
 * actor, as their character's player, what it found carried in the use as `character` and
 * `companion`, and since 0.53.0 a druid's Wild Shape form as `form`.
 * @param {object} command      The player's attack or use, as fetched from the app.
 * @param {Campaign} campaign   The campaign it was fetched for.
 * @param {object} [options]
 * @param {AbortSignal} [options.signal]   Aborted once the app has been told it took too long: a use
 *                                         not yet begun then isn't made at all.
 * @returns {Promise<CommandResult>}
 */
export async function runUseCommand(command, campaign, { signal }={}) {
  const refusal = commandRefusal(command, campaign);
  if ( refusal ) return failedResult(command, refusal.reason, refusal.error);
  const found = commandActor(command, campaign);
  if ( !found ) return failedResult(command, "unknown");
  const { actor } = found;
  const use = await prepareUse(command, actor, {
    pastCount: moreTargetReader(campaign.id), inFoundry: inFoundryFormat(campaign.id),
    featureSlots: featureSlotFormat(campaign.id), transforms: transformReader(campaign.id),
    summonsFormat: summonFormat(campaign.id), campaign
  });
  if ( use.refusal ) return failedResult(command, use.refusal, use.error ?? null);
  use.character = found.character;
  use.companion = found.companion;
  use.form = found.form;
  if ( !isMidiActivity(use.activity) ) {
    if ( use.enchanting ) return dnd5eEnchant(command, campaign, actor, use);
    return use.attack ? dnd5eAttack(command, campaign, actor, use) : dnd5eUse(command, campaign, actor, use);
  }
  if ( !midiIntegration() ) return failedResult(command, "midi-off");
  return midiUse(command, campaign, actor, use, signal);
}

/**
 * What a use needs, and whether it can be made, as dnd5e's usage dialog would have it used: with
 * the spell slot, ammunition and attack mode the player chose, or else the dialog's own, at the
 * targets they picked, and at its user too where they chose, counted among them, and with what it
 * consumes. A forward is used through the activity it names, spending what the forward spends
 * rather than that activity's own, and never a slot: at the level dnd5e casts it at by default,
 * whatever slot the player chose. An enchant activity is used with the profile and item the player
 * chose, as `enchantChoice` has them. Since 0.54.0 a summon activity is cast with nothing placed,
 * the creature, type and size the player chose noted where dnd5e would ask, as `summonChoice` has
 * them. Since 0.56.0, for an app that says it sends them, at more targets than it takes. Since
 * 0.58.0, for an app that reads them, one the app may use only as it is, as `usedAsIs` has it, never
 * through a forward: at no one, with no creature or enchantment chosen, its summon placing nothing,
 * a transformation into the one creature offered at the level it's cast at. Since 0.59.0, for an app
 * that reads it, an activity of anything but a spell that spends a spell slot, used directly, as
 * it is too, is used at the level of the slot the player chose, as `featureScaling` has it. Since
 * 0.59.0, for an app that reads them, a transformation with a choice, as `transformInPlay` has it, at
 * the targets picked, with the profile and creature the player chose, as `transformChoice` has them;
 * under Midi-QOL one on its user alone at their token, as Midi transforms only those it's given.
 * Since 0.61.0, for an app that reads format 2 (`ANY_KIND`), a spell's activity of any kind the app
 * may use only as it is, as `usedAsIs` has it at the formats its sheet was built with, through a
 * forward too, with nothing chosen: an enchantment with dnd5e's first, a transformation into the
 * first creature offered, as dnd5e would take them unasked. Since 0.61.0 too, one used as it is, of
 * any format, takes the player's targets and `self`, as any use does: the hello says so,
 * `asIsTargets`. And since 0.61.0, while its character concentrates on its spell, a spell's activity
 * after the first, used directly, as `heldLevelOf` has it, is used at the level the spell was cast
 * at, whatever slot the player chose, spending none and beginning no concentration. And since
 * 0.61.0, for an app that reads `featureSlots` 2, one that gives a slot back, as Font of Magic's
 * Regain Spell Slot, used directly, at the level of the slot the player chose, as `featureScaling`
 * has it, what else it spends checked at that level, as dnd5e spends it. And since 0.62.0, under
 * Midi-QOL, its own transformation used as it is on its user alone, of any mode, at their token, as
 * one chosen as it's cast is. And since 0.64.0, where the app says that it counts on the spell
 * being held (`held`), a later part whose spell no longer is, its concentration just ended in
 * Foundry, is refused where it would cast the spell anew, an at-will or an innate spell's too; one
 * that never spends a slot, as `neverSpendsSlot` has it, is made, beginning no concentration either.
 * @param {object} command
 * @param {Actor} actor
 * @param {object} [options]
 * @param {boolean} [options.pastCount]   Since 0.56.0: more targets than it takes are taken, for an
 *                                        app that says it sends them.
 * @param {number} [options.inFoundry]    Since 0.58.0: one the app may use only as it is is taken,
 *                                        for an app that reads them, at the format it reads, 0 for
 *                                        none; since 0.61.0 2 or more, any spell's activity.
 * @param {number} [options.featureSlots]   Since 0.59.0: the slot chosen for an activity of
 *                                        anything but a spell is taken, for an app that reads it,
 *                                        at the format it reads, 0 for none; since 0.61.0 2 or more
 *                                        (`SLOT_BACK`), of one that gives a slot back too.
 * @param {boolean} [options.transforms]  Since 0.59.0: a transformation with a choice is taken, for
 *                                        an app that reads them.
 * @param {number} [options.summonsFormat]   Since 0.61.0: the format of the summon activities the
 *                                        app may cast, 0 for none, as its sheet was built with.
 * @param {Campaign|null} [options.campaign]   Since 0.58.0: the campaign, whose compendiums a
 *                                        summoning's creature the player chose is checked against,
 *                                        and since 0.59.0 a transformation's.
 * @returns {Promise<object>}   `{refusal, error}`, or what the use is made with: since 0.56.0 with
 *                              `most`, how many it takes at the level it's cast at; since 0.62.0
 *                              with `atUser`, whether it's Midi-QOL's own transformation on its
 *                              user alone, cast at their token; since 0.64.0 with `keeps`, whether
 *                              it begins and ends no concentration, as a held spell's later part.
 */
async function prepareUse(command, actor, {
  pastCount=false, inFoundry=0, featureSlots=0, transforms=false, summonsFormat=0, campaign=null
}={}) {
  const attack = command.kind === "attack";
  const named = actor.items.get(command.item);
  if ( !named || (named.system?.identified === false) || (named.system?.quantity === 0) ) return { refusal: "item" };
  const chosen = named.system.activities?.get(command.activity);
  const forward = (chosen?.type === "forward") ? chosen : null;
  // A spell cast from the item is cast through its copy's activity, as dnd5e's Cast activity casts it.
  const cast = forward ? forwardTarget(forward) : chosen;
  // Since 0.61.0, at format 2, a forward through one the app may use only as it is, marked as it is
  // on the sheet, never through a choosable transformation, as a forward's never is one.
  const forwardAsIs = Boolean(forward) && !attack && (inFoundry >= ANY_KIND) && Boolean(cast)
    && usedAsIs(named, cast, inFoundry, { summons: summonsFormat, transforms: transforms ? 1 : 0 });
  if ( forward && !forwardable(named, forward, cast, forwardAsIs) ) return { refusal: "activity" };
  const linked = (cast?.type === "cast") ? castSpellOf(cast) : null;
  if ( (cast?.type === "cast") && !linked ) return { refusal: "activity" };
  const item = linked?.spell ?? named;
  const activity = linked?.lead ?? cast;
  if ( !castable(item) ) return { refusal: "item" };
  // Since 0.59.0 a transformation with a choice, for an app that reads them, never a forward's: its
  // player chooses the creature for their own use alone, not a companion's or a Cast's.
  const choosable = !linked && !given(command.of);
  const transformable = transforms && !attack && !forward && (activity?.type === "transform")
    && transformInPlay(activity, { choosable });
  // Since 0.58.0 one the app may use only as it is, for an app that reads them; since 0.61.0 at the
  // formats its sheet was built with, which say what it uses itself, as `usableHere` reads them.
  const here = { summons: summonsFormat, transforms: transforms ? (choosable ? CHOOSE_TRANSFORM : 1) : 0 };
  const asIs = forward ? forwardAsIs
    : (!attack && !transformable && (inFoundry >= 1) && usedAsIs(item, activity, inFoundry, here));
  const usable = attack ? (activity?.type === "attack") : (USES.has(activity?.type) || asIs || transformable);
  if ( !usable || !activity.canUse ) return { refusal: "activity" };
  // A legendary or mythic action its creature hasn't enough of its pool left for, as dnd5e would
  // refuse it, after warning the Gamemaster, or Midi-QOL would ask them in a dialog.
  const legendary = legendaryRefusal(activity, actor);
  if ( legendary ) return { refusal: legendary };
  // Since 0.61.0 neither of these refuses one used as it is: its card is finished in Foundry.
  if ( (activity.type === "check") && !asIs && !checkUsedHere(item, activity) ) return { refusal: "activity" };
  // An enchant activity the sheet leaves to Foundry, as a magic item's template or a choice made
  // once, is used there alone, as only one the sheet offers is ended from here.
  if ( (activity.type === "enchant") && !asIs && !enchantInPlay(activity) ) return { refusal: "activity" };
  // Since 0.54.0 a summon activity with a creature to summon, as the sheet offers it.
  if ( (activity.type === "summon") && !summonInPlay(activity) && !asIs ) return { refusal: "activity" };
  // A spell an item casts is cast at a level its Cast activity offers, whether through the Cast
  // activity or through the spell's copy, as the spellbook casts it.
  const castBy = linked ? cast : ((castCopy(item) && !forward) ? (item.system.linkedActivity ?? null) : null);
  const level = castBy ? castLevel(command, castBy, item, activity) : null;
  if ( level?.refusal ) return level;
  // As dnd5e's Cast activity lets other modules know, or stop it, before anything is worked out,
  // with the level it's cast at: what they change of how it's used holds.
  const usage = level?.usage ?? {};
  if ( linked && (Hooks.call("dnd5e.preUseLinkedSpell", cast, usage, { configure: false }, {}) === false) ) {
    return { refusal: "cancelled" };
  }
  // An area attack is made at those the player picked in its area, rather than a template's.
  const area = Boolean(activity.target?.template?.type);
  if ( attack && !area && (command.targets !== undefined) && (command.targets !== null) ) return { refusal: "target" };

  // A forward is cast at the slot dnd5e works out with the forward as its cause, which it doesn't
  // spend, whatever slot the player chose: a free casting is never cast higher. A check called for
  // once its spell is cast is used at the level the player chose, spending none. Since 0.61.0 a held
  // spell's later part is used at the level the spell was cast at, whatever slot the player chose,
  // spending none.
  const freeOf = forward ? forwardUsage(forward) : null;
  const held = (!forward && !linked) ? heldLevelOf(item, activity) : null;
  // Since 0.64.0, where the app counts on the spell being held and it has ended meanwhile, a later
  // part that would cast the spell anew, an at-will or an innate spell's too, is refused here,
  // before anything is spent or posted. One that never spends a slot is made, and begins no
  // concentration either.
  const asHeld = (command.held === true) && !forward && !linked;
  if ( asHeld && (held === null) && !neverSpendsSlot(item, activity) ) return { refusal: "concentration" };
  const keeps = asHeld || (held !== null);
  const unslotted = freeCheck(item, activity) || (held !== null);
  const slot = forward ? (activity._prepareUsageConfig(freeOf).spell?.slot ?? null)
    : (held !== null) ? `spell${held}`
    : unslotted ? followUpSlot(command, activity)
    : castBy ? (usage.spell?.slot ?? defaultSlot(activity)) : slotFor(command, activity);
  if ( slot === false ) return { refusal: "slot" };
  // Since 0.59.0 an activity of anything but a spell, used directly, at the level of the slot chosen;
  // since 0.61.0, at format 2, one that gives a slot back too.
  const scaled = ((featureSlots >= 1) && !attack && !forward && !linked)
    ? featureScaling(command, item, activity, featureSlots) : null;
  if ( scaled === false ) return { refusal: "slot" };
  // A transformation used as it is turns into the one creature dnd5e offers at the level it's cast
  // at, named for it, as dnd5e would otherwise take the first it offers at the spell's own level;
  // one that offers more there is refused, as dnd5e would ask which in its window (since 0.58.0).
  // Since 0.61.0, at format 2, into the first it offers there, as dnd5e would unasked; refused only
  // where it offers none.
  const forms = (asIs && (activity.type === "transform")) ? availableProfiles(scaledActivity(activity, slot)) : null;
  if ( forms && (forms.length !== 1) && ((inFoundry < ANY_KIND) || !forms.length) ) return { refusal: "activity" };
  const weapon = attack ? weaponChoices(command, item, activity) : {};
  if ( weapon.refusal ) return weapon;
  // An enchantment is used at no one, with the profile and item the player chose, as dnd5e's usage
  // dialog would have them chosen, at the level it's cast at; nothing else is used with one. Since
  // 0.61.0 one used as it is chooses none: dnd5e takes its first.
  const enchants = (activity.type === "enchant") && !asIs;
  if ( !enchants && (command.enchant !== undefined) && (command.enchant !== null) ) {
    return { refusal: "invalid", error: "enchant" };
  }
  // Its user, where the player chose them beside those they picked (module 0.22.0); one used on its
  // user alone is used at them all the same, and an enchantment at no one.
  const self = (command.self === true) && (mostTargets(activity) > 0);
  if ( self && enchants ) return { refusal: "target" };
  const enchanting = enchants ? enchantChoice(command, actor, activity, scaledActivity(activity, slot)) : null;
  if ( enchanting?.refusal ) return enchanting;
  if ( enchanting ) usage.enchantmentProfile = enchanting.profile;
  // A summoning is cast at no one with nothing placed, the player's choice noted for its card at the
  // level it's cast at; nothing else is used with one (since 0.54.0).
  // One used as it is chooses none (since 0.58.0).
  const summons = (activity.type === "summon") && !asIs;
  if ( !summons && given(command.summon) ) return { refusal: "invalid", error: "summon" };
  const summoning = summons ? await summonChoice(command, activity, scaledActivity(activity, slot), {
    campaign, through: Boolean(forward || linked)
  }) : null;
  if ( summoning?.refusal ) return summoning;
  // Since 0.59.0 a transformation with a choice is cast at the targets picked, the profile and
  // creature the player chose taken at the level it's cast at; nothing else is used with one.
  if ( !transformable && given(command.transform) ) return { refusal: "invalid", error: "transform" };
  const transforming = transformable ? await transformChoice(command, activity, scaledActivity(activity, slot), {
    campaign, through: Boolean(linked)
  }) : null;
  if ( transforming?.refusal ) return transforming;

  // Since 0.59.0 Midi-QOL's own transformation on its user alone is cast at them, by their token: Midi
  // transforms only the targets it's given. They aren't counted among those it takes, none. Since
  // 0.62.0 one used as it is too, of any mode, as one chosen as it's cast is.
  const atUser = (Boolean(transforming) || (asIs && (activity.type === "transform")))
    && isMidiActivity(activity) && (mostTargets(activity) === 0);
  const targets = (self || atUser) ? [{ ...selfTarget(actor), picked: { self: true } }] : [];
  for ( const picked of ((attack && !command.targets) ? [command.target] : (command.targets ?? [])) ) {
    if ( !picked ) continue;
    const target = targetOf(picked);
    if ( !target || targets.some(other => other.token?.id === target.token.id) ) return { refusal: "target" };
    targets.push({ ...target, picked: { combatId: picked.combatId, combatantId: picked.combatantId } });
  }
  // As many as it takes at the level it's cast at, as a spell may take more for each level higher,
  // its user among them; since 0.56.0 more, for an app that says it sends them, as Foundry takes
  // any number; never any for one used on its user alone. An attack at one target isn't counted.
  const most = (!attack || area) ? mostTargets(scaledActivity(activity, slot)) : Infinity;
  if ( ((targets.length - Number(atUser)) > most) && (!pastCount || (most === 0)) ) return { refusal: "target" };

  Object.assign(usage, {
    create: { ...usage.create, measuredTemplate: false, ...((activity.type === "summon") && { summons: false }) },
    ...(forms && { transform: { ...usage.transform, profile: forms[0]._id } }),
    ...(transforming && { transform: { ...usage.transform, profile: transforming.profile } }),
    subsequentActions: false,
    ...((slot && !forward) ? { spell: { ...usage.spell, slot } } : {}),
    ...(Number.isInteger(scaled) && { scaling: scaled }),
    ...(unslotted ? { consume: { ...usage.consume, spellSlot: false } } : {}),
    // Since 0.61.0 a held spell's later part begins no concentration, ending none: its spell's is
    // held still, or, since 0.64.0, has just ended, where the app counted on it.
    ...(keeps && { concentration: { begin: false, end: null } }),
    // Since 0.44.0 dnd5e's spending for it names the roll it's made for: a typed roll's run's
    // dice costs are told by it (later-dice.mjs).
    [ROLL_TAG]: command.id
  });
  // What using it would spend, worked out without spending it, at the level dnd5e will scale it to
  // once it's used: anything it can't spend is said here, rather than on the Gamemaster's screen. A
  // forward's is what the forward spends, as dnd5e works it out with the forward as its cause. Since
  // 0.44.0 a dice cost rolled for it is Foundry's computer dice, asked of no one, as it's thrown away.
  // Since 0.61.0 one of anything but a spell at a slot above its own is worked out on its copy scaled
  // to it, as dnd5e spends it, whose numbers, as `@scaling`, a cost may read: Font of Magic's points.
  const checked = (Number.isInteger(scaled) && (scaled > 0)) ? scaledAt(activity, scaled) : activity;
  const prepared = checked._prepareUsageConfig(forward
    ? foundry.utils.mergeObject(freeOf, usage, { inplace: false })
    : usage);
  scaleAsUsed(prepared, checked);
  try {
    const updates = await costCheck(prepared, () => checked._prepareUsageUpdates(prepared, { returnErrors: true }));
    if ( Array.isArray(updates) && updates.length ) return { refusal: "consume", error: updates[0]?.message ?? null };
  } catch (err) {
    return { refusal: "consume", error: errorText(err) };
  }

  return {
    attack, area, item, activity, targets, most, usage, prepared, attackMode: weapon.attackMode,
    ammunition: weapon.ammunition, cast: linked ? cast : null, forward, enchanting, summoning, transforming, asIs,
    keeps, atUser
  };
}

/**
 * Can a forward be used from the app, through the activity it names: one the app uses, since 0.54.0
 * a summoning among them, not a Cast, a transformation or an enchantment, nor a spell's check called
 * for once it's cast, as `followUpCheck` has it, which a free casting would spend its use on for
 * nothing; both of them usable, as dnd5e requires of each as it uses it; and not one that lets the
 * level be chosen, which is left to Foundry. One the sheet leaves out as a repeat of another is used
 * as any other. Since 0.61.0, for an app that reads format 2, one through an activity of any kind
 * the app may use only as it is, as the sheet marks it.
 * @param {Item} item
 * @param {Activity} forward
 * @param {Activity|null} target   The activity it's used through, as `forwardTarget` finds it.
 * @param {boolean} [asIs]         Is that activity one the app may use only as it is, at format 2?
 * @returns {boolean}
 */
function forwardable(item, forward, target, asIs=false) {
  if ( !target || (!FORWARDED.has(target.type) && !asIs) || followUpCheck(item, target) ) return false;
  if ( !forward.canUse || !target.canUse ) return false;
  return forward.consumption?.scaling?.allowed !== true;
}

/**
 * How dnd5e's forward has the activity it names used: with the forward as its cause, which spends
 * the forward's own consumption, and none of the activity's, nor a slot. The use's own usage is
 * merged into it.
 * @param {Activity} forward
 * @returns {object}
 */
function forwardUsage(forward) {
  return { cause: { activity: forward.relativeUUID }, consume: { resources: false, spellSlot: false } };
}

/**
 * Is a check activity used from the app: one made here, as `checkUsable` has it; and under
 * Midi-QOL, not one Midi has its user make at themselves, as for a check of their own tool, which
 * it would roll with Foundry's dice rather than the player's.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {boolean}
 */
function checkUsedHere(item, activity) {
  if ( !checkUsable(item, activity) ) return false;
  if ( !midiActivities() ) return true;
  const affects = activity.target?.affects?.type || "";
  return (affects !== "self") && !((item.type === "tool") && !affects);
}

/**
 * Can an item be cast: anything but a spell an item casts, which can be cast while the item's Cast
 * activity can be used, attuned to, if it must be, as dnd5e lists it in the spellbook only then.
 * @param {Item} item
 * @returns {boolean}
 */
function castable(item) {
  if ( !(item.getFlag?.("dnd5e", "cachedFor") ?? item.flags?.dnd5e?.cachedFor) ) return true;
  return item.system?.linkedActivity?.canUse !== false;
}

/**
 * Let other modules know a spell was cast from an item, as dnd5e's Cast activity does once it's
 * cast.
 * @param {object} use          What `prepareUse` found.
 * @param {object} [results]    What using the spell's activity came to.
 */
function castFromItem(use, results) {
  if ( use.cast && results ) Hooks.callAll("dnd5e.postUseLinkedSpell", use.cast, use.usage, results);
}

/**
 * The level a spell an item casts is cast at, as dnd5e's usage dialog offers it for the item's Cast
 * activity: the one the player chose, as the slot of that level, if the dialog offers it, or is the
 * one the dialog would choose itself; otherwise the lowest it offers, never below the spell's own.
 * The use is then told the slot and how many levels above the spell's own that is, as the dialog
 * tells it; it spends the item's uses for it, scaled, not a slot. Where the dialog offers no choice,
 * as for a Cast activity that doesn't scale, or a cantrip, which has no slot, the use is told none.
 * @param {object} command
 * @param {Activity} cast       The item's Cast activity.
 * @param {Item} spell          The spell's copy.
 * @param {Activity} activity   Its activity used.
 * @returns {{usage: object}|{refusal: "slot"}}
 */
function castLevel(command, cast, spell, activity) {
  let offered;
  try {
    offered = offeredLevels(cast, { spell, lead: activity });
  } catch {
    offered = [];
  }
  const own = offered.length ? `spell${offered[0]}` : defaultSlot(activity);
  const slots = [...offered.map(level => `spell${level}`), own];
  if ( command.slot && !slots.includes(command.slot) ) return { refusal: "slot" };
  if ( !offered.length ) return { usage: {} };
  const slot = command.slot ?? own;
  const base = finite(spell.system?.level) ?? 0;
  return { usage: { spell: { slot }, scaling: Math.max(0, Number(slot.slice("spell".length)) - base) } };
}

/**
 * Scale how a use is worked out as dnd5e scales it once it's made, before it spends anything: by
 * the level of the spell slot it's cast with, above the spell's own, or a scroll's spell's fixed
 * level, so that what it spends is what dnd5e will spend, such as a wand's charges for a spell it
 * casts above its own level. Exported since 0.41.0 for damage on its own.
 * @param {object} config        As `_prepareUsageConfig` gave it, changed in place.
 * @param {Activity} activity
 */
export function scaleAsUsed(config, activity) {
  const fixed = activity.item.getFlag?.("dnd5e", "spellLevel");
  if ( fixed ) config.scaling = Math.max(0, fixed.value - fixed.base);
  else if ( activity.isSpell ) {
    const level = activity.actor?.system.spells?.[config.spell?.slot]?.level;
    if ( level ) config.scaling = level - activity.item.system.level;
  }
}

/**
 * The spell slot a spell is cast with: the one the player chose, if dnd5e's usage dialog offers it
 * and it has one left; otherwise the dialog's own choice. A slot chosen for anything cast without
 * one, such as a spell cast at will, is left out: dnd5e would cast it at that slot's level without
 * spending it. A spell an item casts is cast at a level its Cast activity offers instead, as
 * `castLevel` has it.
 * @param {object} command
 * @param {Activity} activity
 * @returns {string|null|false}   False when the chosen slot can't cast it.
 */
function slotFor(command, activity) {
  const slots = eligibleSlots(activity);
  if ( !command.slot || !slots ) return defaultSlot(activity);
  const chosen = slots.find(slot => slot.key === command.slot);
  return chosen?.available ? chosen.key : false;
}

/**
 * The scaling an activity of anything but a spell that spends a spell slot is used at, since 0.59.0,
 * for an app that reads it, as dnd5e's usage dialog's "Scaling Value" would have it: none for a use
 * that names no slot, or null, which dnd5e uses at its own level; for one of the levels the sheet
 * names (`spentSlotOf`), as `spell` and the level, the step that spends it (`slotSteps`); false for
 * any other, which is refused. Since 0.61.0, for an app that reads format 2 (`SLOT_BACK`), one that
 * gives a slot back alike, at the levels the sheet names it gives one back at (`slotBackOf`). Null
 * too for an activity whose sheet names no slot, of which a slot is ignored, as before: at format 1,
 * one that gives a slot back, which gives it back at its own level.
 * @param {object} command
 * @param {Item} item
 * @param {Activity} activity
 * @param {number} format   The format of the spell slot a feature spends the app reads, 1 or more.
 * @returns {number|null|false}
 */
function featureScaling(command, item, activity, format) {
  const levels = spentSlotOf(item, activity) ? slotSteps(item, activity).map(step => step.level)
    : (format >= SLOT_BACK) ? slotBackOf(item, activity)?.levels : null;
  if ( !levels ) return null;
  if ( !command.slot ) return null;
  const level = Number(/^spell([1-9])$/.exec(String(command.slot))?.[1]);
  const step = levels.includes(level) ? slotSteps(item, activity).find(each => each.level === level) : null;
  return step ? step.scaling : false;
}

/**
 * The spell slot a leveled spell's check called for once it's cast, as `freeCheck` has it, is used
 * at: the one the player chose, if dnd5e's usage dialog offers it, whether any is left or not, since
 * none is spent, as a player in Foundry unticking the slot still has it used at the level they
 * chose, which its card names and its targets may scale with; otherwise none, so that dnd5e uses it
 * at the spell's own level, as by default. Of a spell an item casts, none: it's used at the level
 * the item's Cast activity casts it at.
 * @param {object} command
 * @param {Activity} activity
 * @returns {string|null|false}   False when the chosen slot isn't one the dialog offers.
 */
function followUpSlot(command, activity) {
  const slots = eligibleSlots(activity);
  if ( !command.slot || !slots ) return null;
  return slots.some(slot => slot.key === command.slot) ? command.slot : false;
}

/**
 * The spell slot a spell is cast with, as dnd5e's usage dialog picks it: its own level's, if any
 * are left; otherwise the first pool with any left, at or above its level, that its kind of
 * spellcasting may use. Nothing for a cantrip or a spell cast without slots.
 * @param {Activity} activity
 * @returns {string|null}
 */
export function defaultSlot(activity) {
  const choice = slotChoice(activity);
  if ( !choice ) return null;
  const { configured, consumes, slots } = choice;
  if ( !slots || !consumes || activity.actor.system.spells?.[configured]?.value ) return configured;
  // None is left; the consumption check then says so.
  return slots.find(slot => slot.available)?.key ?? configured;
}

/**
 * The attack mode and ammunition an attack is made with: those the player chose, if they're the
 * weapon's, otherwise those last used.
 * @param {object} command
 * @param {Item} item
 * @param {Activity} activity
 * @returns {{attackMode?: string, ammunition?: string, refusal?: string}}
 */
function weaponChoices(command, item, activity) {
  const modes = Array.from(item.system.attackModes ?? []).filter(mode => mode.value);
  if ( command.attackMode && !modes.some(mode => mode.value === command.attackMode) ) return { refusal: "mode" };
  const attackMode = command.attackMode || defaultAttackMode(item, activity);
  let ammunition;
  if ( command.ammunition ) {
    const option = (item.system.ammunitionOptions ?? []).find(each => each.value === command.ammunition);
    if ( !option || option.disabled ) return { refusal: "ammo" };
    ammunition = option.value;
  }
  else ammunition = defaultAmmunition(item, activity);
  if ( item.system.properties?.has?.("amm") && !ammunition ) return { refusal: "ammo" };
  return { attackMode, ammunition };
}

/**
 * The attack mode an attack is made in: the one last used, if it's still one of the weapon's,
 * otherwise its first. Given always, so that nothing asks for one.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {string|undefined}
 */
function defaultAttackMode(item, activity) {
  const modes = (item.system.attackModes ?? []).filter(mode => mode.value);
  const last = item.getFlag("dnd5e", `last.${activity.id}.attackMode`);
  return (modes.find(mode => mode.value === last) ?? modes[0])?.value;
}

/**
 * The ammunition an attack uses: the one last used, if any is left, otherwise the first with any
 * left. dnd5e's own choice would take an empty one, or none at all for one used up.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {string|undefined}   The ammunition item's id.
 */
function defaultAmmunition(item, activity) {
  const options = (item.system.ammunitionOptions ?? []).filter(option => !option.disabled);
  const last = item.getFlag("dnd5e", `last.${activity.id}.ammunition`);
  return (options.find(option => option.value === last) ?? options[0])?.value;
}

/**
 * An activity as it is with a spell slot above its spell's level, with what scales with it, such as
 * how many it targets: as dnd5e has it once it's cast with that slot.
 * @param {Activity} activity
 * @param {string|null} slot
 * @returns {Activity}
 */
function scaledActivity(activity, slot) {
  const level = slot ? activity.actor?.system.spells?.[slot]?.level : null;
  const scaling = ((activity.item.type === "spell") && level) ? (level - (activity.item.system.level ?? 0)) : 0;
  if ( scaling <= 0 ) return activity;
  return scaledAt(activity, scaling);
}

/**
 * An activity as dnd5e uses it at a step of its scaling: on a copy of its item scaled to it, as
 * `_prepareUsageScaling` scales the use before it spends anything, its numbers, as `@scaling`, the
 * copy's. A spell's above its level (`scaledActivity`), and since 0.61.0 one of anything but a
 * spell's at the slot chosen, its cost checked there.
 * @param {Activity} activity
 * @param {number} scaling   The step, above its own.
 * @returns {Activity}
 */
function scaledAt(activity, scaling) {
  const item = activity.item.clone({ "flags.dnd5e.scaling": scaling }, { keepId: true });
  return item.system.activities?.get(activity.id) ?? activity;
}

/**
 * The most targets an activity is used at: none for one used on its user alone, the number it
 * affects, or any number.
 * @param {Activity} activity
 * @returns {number}
 */
function mostTargets(activity) {
  const { affects, template } = activity.target ?? {};
  const area = Boolean(template?.type);
  if ( (affects?.type === "self") || (!area && !affects?.type && (activity.range?.units === "self")) ) return 0;
  const count = Number(affects?.count);
  return (Number.isInteger(count) && (count > 0)) ? count : Infinity;
}

/**
 * The combatant a use is made at, with its token and the token's actor.
 * @param {{combatId: string, combatantId: string}} target
 * @returns {{combatant: Combatant, token: TokenDocument, actor: Actor}|null}
 */
function targetOf({ combatId, combatantId }) {
  const combatant = game.combats?.get(combatId)?.combatants.get(combatantId);
  const token = combatant?.token;
  if ( !token?.actor || combatant.hidden ) return null;
  return { combatant, token, actor: token.actor };
}

/**
 * The character as a target of their own use: by their token, their combatant's in the combat the
 * Gamemaster has up, else their own on the scene the Gamemaster views; else, since 0.53.0, its
 * combatant's token in an encounter begun elsewhere (`fightOf`), named on the card, which Midi can't
 * target; else by no token, the actor alone, which the card names all the same, but Midi-QOL can't
 * target. A token the Gamemaster's canvas has is never passed over for one it hasn't. Since 0.36.0 a
 * token's creature, as a companion's, is its own token, and its own combatant, by its token and
 * scene, wherever the Gamemaster's canvas is.
 * @param {Actor} actor
 * @returns {{combatant: Combatant|null, token: TokenDocument|null, actor: Actor}}
 */
function selfTarget(actor) {
  if ( actor.isToken && actor.token ) {
    const { token } = actor;
    const combatant = game.combat?.combatants?.find?.(each => (each.tokenId === token.id)
      && (each.sceneId === token.parent?.id)) ?? null;
    return { combatant, token, actor };
  }
  const combatant = game.combat?.combatants?.find?.(each => (each.actor?.id ?? each.actorId) === actor.id) ?? null;
  const elsewhere = (combatant || actor.getActiveTokens?.(true, true)?.length) ? null : fightOf(actor);
  const token = combatant?.token ?? actor.getActiveTokens?.(true, true)?.[0] ?? elsewhere?.combatant?.token ?? null;
  return { combatant: combatant ?? elsewhere?.combatant ?? null, token, actor: token?.actor ?? actor };
}

/**
 * Why a legendary or mythic action can't be used now, if it can't, as dnd5e's own test has it:
 * where its kind of activation spends a pool of the creature's, as a legendary action spends its
 * legendary actions, the creature has that pool, and nothing it consumes already spends it, the use
 * is refused with none left, even for one that costs none, or with fewer left than it costs, a cost
 * of none counted as none. dnd5e would abort the use after warning the Gamemaster; under Midi-QOL a
 * consumption that fails opens a usage dialog on their screen.
 * @param {Activity} activity
 * @param {Actor} actor
 * @returns {"legendary"|null}
 */
function legendaryRefusal(activity, actor) {
  const consume = CONFIG.DND5E?.activityActivationTypes?.[activity.activation?.type]?.consume;
  const property = consume?.property;
  if ( !property || (consume.canConsume?.(activity) === false) ) return null;
  const current = foundry.utils.getProperty(actor.system ?? {}, property);
  if ( !current || !Number.isFinite(current.value) ) return null;
  const spends = Array.from(activity.consumption?.targets ?? [])
    .some(target => (target.type === "attribute") && (target.target === `${property}.value`));
  if ( spends ) return null;
  const count = Number(activity.activation?.value ?? 1);
  return ((current.value < 1) || (count > current.value)) ? "legendary" : null;
}

/**
 * A target as dnd5e describes it on a card, as its own `getTargetDescriptors` would from the
 * Gamemaster's targets. Total cover leaves it no armor class to hit.
 * @param {{token: TokenDocument|null, actor: Actor}} target
 * @returns {{name: string, img: string, uuid: string, ac: number|null}}
 */
function targetDescriptor({ token, actor }) {
  const ac = actor.statuses?.has("coverTotal") ? null : (actor.system?.attributes?.ac?.value ?? null);
  return { name: token?.name ?? actor.name, img: actor.img, uuid: actor.uuid, ac };
}

/**
 * The targets a use's card names, which dnd5e's damage, healing and effects apply to: those the
 * player picked; or its user, for one used on its user alone.
 * @param {object} use    What `prepareUse` found.
 * @param {Actor} actor
 * @returns {object[]}
 */
function cardTargets(use, actor) {
  return namedTargets(use, actor).map(targetDescriptor);
}

/**
 * The targets a use's card names, as tokens and actors: those the player picked, in their order;
 * or its user, by no token, for one used on its user alone.
 * @param {object} use    What `prepareUse` found.
 * @param {Actor} actor
 * @returns {{token: TokenDocument|null, actor: Actor}[]}
 */
function namedTargets({ activity, targets }, actor) {
  if ( targets.length ) return targets;
  return (mostTargets(activity) === 0) ? [{ token: null, actor }] : [];
}

/**
 * Since 0.61.0, the targets a card names as dnd5e 6 keeps them in its own `system.targets`, in
 * order: one with a token as dnd5e 6's TargetsField describes it; any other by its actor, with no
 * token, which dnd5e 6 resolves to the actor's token on the scene viewed, or the actor alone. Its
 * armor class is read as `targetDescriptor` reads it, none under total cover. (Each token given has
 * its actor, as `targetOf` and `selfTarget` find it, so TargetsField, which skips a token with none,
 * describes each.)
 * @param {{token: TokenDocument|null, actor: Actor}[]} targets
 * @returns {{ac: number|null, actor: string, img: string, name: string, token: string|null}[]}
 */
function sixthTargets(targets) {
  const field = globalThis.dnd5e?.dataModels?.chatMessage?.fields?.TargetsField;
  return targets.map(({ token, actor }) => {
    const [described] = (token && field) ? field.getDescriptors([token]) : [];
    if ( described ) return described;
    const { ac } = targetDescriptor({ token: null, actor });
    return { ac, actor: actor.uuid, img: actor.img, name: actor.name, token: null };
  });
}

/**
 * Since 0.61.0, under dnd5e 6, a card's or roll's own data naming the targets given, which dnd5e 6
 * would otherwise fill with the Gamemaster's targets of the moment; nothing under dnd5e 5.
 * @param {{token: TokenDocument|null, actor: Actor}[]} targets
 * @returns {{system?: {targets: object[]}}}
 */
function sixthData(targets) {
  return (dnd5eGeneration() >= 6) ? { system: { targets: sixthTargets(targets) } } : {};
}

/**
 * Since 0.61.0, each pick's token, by uuid, in the order the player picked them, or null for one
 * with none; none for a use at no one picked.
 * @param {object} use    What `prepareUse` found.
 * @returns {(string|null)[]}
 */
function pickTokensOf(use) {
  return use.targets.map(target => target.token?.uuid ?? null);
}

/* -------------------------------------------- */

/**
 * Make an attack through dnd5e: use the item, posting its card, then roll the attack, linked to
 * the card, with the player's dice.
 * @param {object} command
 * @param {Campaign} campaign
 * @param {Actor} actor
 * @param {object} use   What `prepareUse` found.
 * @returns {Promise<CommandResult>}
 */
async function dnd5eAttack(command, campaign, actor, use) {
  const { activity, usage, attackMode, ammunition } = use;
  const author = authorFor(actor, use.character);
  const targets = use.targets.map(targetDescriptor);
  // Since 0.61.0, under dnd5e 6, the picks in its own shape too, on the card and the roll alike.
  const sixth = sixthData(use.targets);
  // Since 0.61.0 an area's card has Place area for the Gamemaster in place of dnd5e's Place Template,
  // as dnd5eUse's has.
  const noPlaceTemplate = placeTemplateOff(command);
  if ( use.area && !use.asIs ) Hooks.on("dnd5e.preCreateUsageMessage", noPlaceTemplate);
  // A forward has the activity it names used, as dnd5e's forward does; the attack is that activity's.
  const results = await (use.forward ?? activity).use(usage, { configure: false }, {
    rollMode: PUBLIC,
    data: { author: author.id, ...sixth, flags: { dnd5e: { targets }, [MODULE_ID]: appFlags(command, "use") } }
  }).finally(() => Hooks.off("dnd5e.preCreateUsageMessage", noPlaceTemplate));
  castFromItem(use, results);
  const card = results?.message;
  if ( !card ) return failedResult(command, "cancelled");

  const rolls = await withPlan(command, () => activity.rollAttack(
    {
      attackMode,
      ammunition,
      // The target's armor class, or none, rather than the Gamemaster's own target's; none for an
      // area's targets, as dnd5e gives none for more than one.
      target: (targets.length === 1) ? targets[0].ac : null,
      rolls: [{ options: { [ROLL_TAG]: command.id } }]
    },
    { configure: false },
    {
      rollMode: PUBLIC,
      data: {
        author: author.id,
        // Since 0.64.0, under dnd5e 6, its card in `system.origin` too, by which alone dnd5e 6
        // finds a card's attack: Damage pressed there rolls a critical hit's dice, with its mode
        // and ammunition.
        ...(sixth.system && { system: { ...sixth.system, origin: card.id } }),
        flags: { dnd5e: { originatingMessage: card.id, targets }, [MODULE_ID]: appFlags(command) }
      }
    }
  ));
  const [roll] = rolls ?? [];
  const message = roll?.parent;
  if ( !roll || !message ) return failedResult(command, "no-attack");

  const critical = roll.isCritical === true;
  const ammo = ammunitionOf(message, actor);
  const preview = previewDamage(cardActivity(card), { attackMode, ammunition: ammo, isCritical: critical });
  await storeUse(card, {
    path: "dnd5e", type: "attack", attackMode: attackMode ?? null, ammunition: ammo?.id ?? null, critical, targets,
    preview, actor: actor.uuid, pickTokens: pickTokensOf(use)
  });
  // As dnd5e shows players on the card whether an attack hit each target, if the world lets it, or
  // since 0.31.0 the Gamemaster has players told always.
  const shown = targets.length && ((game.settings.get("dnd5e", "attackRollVisibility") !== "none") || resultsAlways());
  return attackResult(command, message, use.character ?? actor, campaign, rolls, {
    critical,
    fumble: roll.isFumble === true,
    ...hits(use, (target, index) => (shown ? outcomeOf(roll, targets[index]) : null))
  }, preview);
}

/**
 * Use a spell or feature through dnd5e, posting its card, which names the targets the player
 * picked: the Gamemaster has them roll their saving throws, and applies the damage, healing and
 * effects, from it, as in Foundry. Its damage or healing is rolled once the player rolls it. Since
 * 0.61.0 one used as it is has nothing of the player's to follow: its card is finished in Foundry,
 * and it's kept so (`asIs`), its Place Measured Template left on its card.
 * @param {object} command
 * @param {Campaign} campaign
 * @param {Actor} actor
 * @param {object} use   What `prepareUse` found.
 * @returns {Promise<CommandResult>}
 */
async function dnd5eUse(command, campaign, actor, use) {
  const { activity, usage } = use;
  const author = authorFor(actor, use.character);
  const targets = cardTargets(use, actor);
  // Since 0.61.0, under dnd5e 6, the same targets in its own shape too.
  const sixth = sixthData(namedTargets(use, actor));
  // A forward has the activity it names used, as dnd5e's forward does: the card is that activity's.
  // Since 0.54.0 a summoning's carries the player's choice, where dnd5e's would ask; since 0.59.0 a
  // transformation's too, its creature answered as it's cast in place of dnd5e's browser.
  const unanswer = answerCreature(command, use);
  // Since 0.61.0 an area's card has Place area for the Gamemaster in place of dnd5e's Place Template,
  // but one used as it is, which the Gamemaster finishes from its card.
  const noPlaceTemplate = placeTemplateOff(command);
  if ( use.area && !use.asIs ) Hooks.on("dnd5e.preCreateUsageMessage", noPlaceTemplate);
  const results = await (use.forward ?? activity).use(usage, { configure: false }, {
    rollMode: PUBLIC,
    data: {
      author: author.id,
      ...sixth,
      flags: { dnd5e: { targets }, [MODULE_ID]: { ...appFlags(command, "use"), ...summonFlag(use), ...transformFlag(use) } }
    }
  }).finally(() => {
    unanswer();
    Hooks.off("dnd5e.preCreateUsageMessage", noPlaceTemplate);
  });
  castFromItem(use, results);
  const card = results?.message;
  if ( !card ) return failedResult(command, "cancelled");

  const preview = use.asIs ? null : previewDamage(cardActivity(card), { isCritical: false });
  await storeUse(card, {
    path: "dnd5e", type: activity.type, attackMode: null, ammunition: null, critical: false, targets, preview,
    actor: actor.uuid, pickTokens: pickTokensOf(use), ...(use.asIs && { asIs: true })
  });
  return useResult(command, card, use.character ?? actor, campaign, activity, preview);
}

/**
 * Use an enchant activity through dnd5e, posting its card, then apply its enchantment, as the
 * card's tray would, to the item the player chose, or as dnd5e applies it to its own item: tied to
 * the concentration the card names, in place of what goes as it's used. With no item chosen, the
 * card is left with its tray, as for an ally's weapon. With no card, as a module may stop dnd5e
 * posting one, nothing is applied: the riders an enchantment adds are found from its card.
 * @param {object} command
 * @param {Campaign} campaign
 * @param {Actor} actor
 * @param {object} use   What `prepareUse` found.
 * @returns {Promise<CommandResult>}
 */
async function dnd5eEnchant(command, campaign, actor, use) {
  const { activity, usage } = use;
  const author = authorFor(actor, use.character);
  const results = await activity.use(usage, { configure: false }, {
    rollMode: PUBLIC,
    data: { author: author.id, flags: { dnd5e: { targets: [] }, [MODULE_ID]: appFlags(command, "use") } }
  });
  castFromItem(use, results);
  if ( !results ) return failedResult(command, "cancelled");
  const card = results.message?.id ? results.message : null;
  if ( !card ) return notApplied(command, null, actor, campaign, "enchant", use);

  // As dnd5e's tray has it: one whose card names a concentration that has since ended is applied no
  // more, nor can it be from the card, which then shows no tray; one whose names none is applied
  // with no concentration.
  const named = card.system?.concentration;
  const concentration = named ? (actor.effects?.get(named) ?? null) : null;
  if ( named && !concentration ) return notApplied(command, null, actor, campaign, "enchant", use);
  return applyChosen(command, campaign, actor, use, card, concentration);
}

/**
 * Whether an attack hit, as the app is told: at its target, if it has one; and for an area attack,
 * at each target in the order the player picked them, there being no one outcome for several.
 * @param {object} use                                What `prepareUse` found.
 * @param {(target: object, index: number) => ("hit"|"miss"|null)} outcome   A target's, or null
 *   where its player isn't to know.
 * @returns {{outcome: string|null, targets?: object[]}}
 */
function hits(use, outcome) {
  const targets = use.targets.map((target, index) => ({ ...target.picked, outcome: outcome(target, index) }));
  return {
    outcome: (targets.length === 1) ? targets[0].outcome : null,
    ...(use.area && { targets })
  };
}

/**
 * The ammunition an attack used, as dnd5e's Damage button finds it: as it was, if it was used up
 * and deleted, otherwise the item.
 * @param {ChatMessage|null} message   The attack's message.
 * @param {Actor} actor
 * @returns {Item|null}
 */
function ammunitionOf(message, actor) {
  const stored = message?.getFlag?.("dnd5e", "roll.ammunitionData");
  if ( stored ) return new Item.implementation(stored, { parent: actor });
  const id = message?.getFlag?.("dnd5e", "roll.ammunition");
  return id ? (actor.items.get(id) ?? null) : null;
}

/**
 * An activity as its card has it used, as dnd5e's card does for its buttons: with what it
 * consumed, and the scaling of the spell slot it was cast with.
 * @param {ChatMessage} card   The use's card.
 * @returns {Activity|null}
 */
export function cardActivity(card) {
  const activity = card.getAssociatedActivity?.();
  if ( !activity ) return null;
  const consumed = activity.createConsumedFlag?.(card.getAssociatedActor?.(), card.system?.deltas);
  const scaling = card.system?.scaling ?? 0;
  const item = (consumed || scaling)
    ? activity.item.clone({ "flags.dnd5e": { consumed, scaling } }, { keepId: true })
    : activity.item;
  return item.system.activities.get(activity.id) ?? null;
}

/**
 * What a use's card keeps of how it was made (`storeUse`), or null on a card that keeps none.
 * @param {ChatMessage} card
 * @returns {object|null}
 */
export function storedUseOf(card) {
  return card.getFlag(MODULE_ID, "usage") ?? null;
}

/**
 * Keep what a use's damage needs on its card, so that it can be rolled later, even after the game
 * is reloaded, and only once. Since 0.36.0 with the uuid of the actor that used it, `actor`, so that
 * its damage is its own, whatever the card's speaker names: two tokens of one actor share its id.
 * @param {ChatMessage} card
 * @param {object} use   How it was made: `{path, type, attackMode, ammunition, critical, targets,
 *                       preview, actor}`, and on Midi-QOL's, the targets' `tokenIds`, since 0.57.0
 *                       the `sceneId` they're on, and whether it's an `area`'s; since 0.61.0 `asIs`
 *                       on one used as it is, its card finished in Foundry, and on no other; and
 *                       `pickTokens`, each pick's token uuid or null, in the order of `targets`
 *                       wherever there are picks, none for a use at no one picked: on dnd5e's, what
 *                       the damage reads it by, and on both, who area-check.mjs checks an area for.
 * @returns {Promise<void>}
 */
async function storeUse(card, use) {
  await card.setFlag(MODULE_ID, "usage", use);
}

/**
 * What the app is told of an attack made: its roll, and what came of it, if its player may see
 * them; and the dice its damage will throw, for its player to roll.
 * @param {object} command
 * @param {ChatMessage} message    The attack's message.
 * @param {Actor} actor
 * @param {Campaign} campaign
 * @param {Roll[]} rolls
 * @param {object} attack          Whether it was a critical hit or a fumble, and hit its target, or
 *                                 each of an area's.
 * @param {object|null} damage     What `previewDamage` gave.
 * @returns {CommandResult}
 */
function attackResult(command, message, actor, campaign, rolls, attack, damage) {
  const result = describeResult(command, message, actor, campaign, { rolls, extra: { attack, damage } });
  if ( !result.visible ) result.attack = null;
  return result;
}

/**
 * What the app is told of a spell or feature used: the kind of activity it was, and the dice its
 * damage or healing will throw, for its player to roll. A use rolls none of the player's dice.
 * @param {object} command
 * @param {ChatMessage} card       The use's card.
 * @param {Actor} actor
 * @param {Campaign} campaign
 * @param {Activity} activity
 * @param {object|null} damage     What `previewDamage` gave.
 * @returns {CommandResult}
 */
function useResult(command, card, actor, campaign, activity, damage) {
  return describeResult(command, card, actor, campaign, { rolls: [], extra: { use: { type: activity.type }, damage } });
}

/* -------------------------------------------- */
/*  Midi-QOL                                    */
/* -------------------------------------------- */

/**
 * Make a use through Midi-QOL's workflow, one at a time: each sets the Gamemaster's targets while
 * it's made. A use still waiting its turn when the app is told it took too long isn't made at all.
 * @param {object} command
 * @param {Campaign} campaign
 * @param {Actor} actor
 * @param {object} use            What `prepareUse` found.
 * @param {AbortSignal} [signal]
 * @returns {Promise<CommandResult>}
 */
function midiUse(command, campaign, actor, use, signal) {
  const refusal = midiRefusal(use, actor);
  if ( refusal ) return Promise.resolve(failedResult(command, refusal));
  return midiQueued(() => {
    if ( signal?.aborted ) return failedResult(command, "timeout");
    return use.enchanting ? midiEnchantNow(command, campaign, actor, use) : midiUseNow(command, campaign, actor, use);
  });
}

/**
 * Do something that sets the Gamemaster's targets for Midi-QOL once whatever else does has done.
 * @template T
 * @param {() => T|Promise<T>} run
 * @returns {Promise<T>}
 */
export function midiQueued(run) {
  const next = midiQueue.then(run);
  midiQueue = next.catch(() => null);
  return next;
}

/**
 * Settled once every Midi-QOL use from the app on its way now has done with the Gamemaster's
 * targets, any player's: its attack rolled or the use ended, and an area's damage past where Midi
 * may take them. At once where none is. It never rejects. Since 0.36.0, what an end of a turn waits
 * for, as Midi releases the Gamemaster's targets when the turn changes.
 * @returns {Promise<unknown>}
 */
export function midiSettled() {
  return midiQueue;
}

/**
 * Why Midi-QOL would stop to ask the Gamemaster something about this use, or not make it, if it
 * would: Active Defence, which has an attack's target roll instead; an area attack whose targets
 * Midi picks itself; an activity that always opens Midi's dialogs, asks which of its effects to
 * apply, or prompts for its roll; a target that can't be targeted; a target the Gamemaster's canvas
 * doesn't draw, unless they allow it, though never its user; since 0.56.0, more targets than its
 * count where Midi would refuse them; none Midi can target where one is needed; or a reaction or
 * bonus action already used this round, where they're enforced, in the encounter the creature
 * fights in (`midiEconomyOf`).
 * @param {object} use   What `prepareUse` found, with its character and form.
 * @param {Actor} actor
 * @returns {string|null}
 */
function midiRefusal(use, actor) {
  const { activity, targets, attack, area } = use;
  const MidiQOL = globalThis.MidiQOL;
  if ( !MidiQOL?.Workflow ) return "midi";
  const settings = MidiQOL.configSettings?.() ?? {};
  if ( attack && MidiQOL.checkRule?.("activeDefence") ) return "active-defence";
  if ( attack && area && midiPicksTargets(activity, settings) ) return "area";
  const properties = activity.midiProperties ?? {};
  const always = (properties.forceRollDialog === "always") || (properties.forceConsumeDialog === "always")
    || ((properties.forceDamageDialog === "always") && rollsDamage(activity));
  const prompts = (activity.type === "utility") && activity.roll?.formula && activity.roll?.prompt;
  if ( always || properties.chooseEffects || prompts ) return "midi-dialog";

  // Midi targets only tokens the Gamemaster's canvas draws: those on the level and scene they view.
  // Its user with none drawn, or none at all, as out of a fight in the theatre of the mind, is named
  // on the card alone and the use made at the others, or at no one, as before a player could pick
  // themselves: refused only where Midi needs a target anyway, below.
  const drawn = targets.filter(target => target.token?.object);
  const unseen = targets.filter(target => !target.token?.object && !target.picked?.self);
  if ( unseen.length && !offCanvasTargets() ) return "scene";
  for ( const target of drawn ) {
    if ( MidiQOL.isTargetable && !MidiQOL.isTargetable(target.token.object) ) return "target";
  }
  // Since 0.56.0, more targets than it takes where Midi-QOL refuses them itself: past a count written
  // as a formula, always (its AoETargetConfirmation), and past any count while its Requires Targets
  // applies (its postChatCardChecks). The sheet marks those it can tell beforehand. Since 0.62.0
  // its own transformation on its user alone isn't held to its none by its user's token, which
  // `prepareUse` gives it (`atUser`) and doesn't count either.
  const counted = drawn.filter(target => !(use.atUser && target.picked?.self)).length;
  if ( (counted > use.most) && (midiScalesCount(activity) || midiRequiresTargets(actor, settings)) ) {
    return "target";
  }
  if ( !drawn.length && midiNeedsTargets(activity, actor, settings) ) return targets.length ? "scene" : "target";

  const economy = midiEconomyOf(use, actor, settings);
  if ( economy?.reaction && midiReactionUsed(actor) ) return "reaction";
  if ( economy?.bonus && midiBonusActionUsed(actor) ) return "bonus-action";
  return null;
}

/**
 * A use's reaction or Bonus Action as Midi-QOL counts it, since 0.41.0, in the encounter the
 * creature fights in (since 0.53.0 `fightOf`, one begun elsewhere too; a druid's form by her own
 * combatant where core matches it to her): a reaction by its activation, or an attack out of the
 * creature's turn where Midi records opportunity attacks; a Bonus Action by its own. `seen` where
 * Midi finds the creature in the fight itself (`Actor#inCombat`), so that Midi checks and marks it;
 * else the module marks it. Null out of every fight.
 * @param {object} use   What `prepareUse` found, with its character and form.
 * @param {Actor} actor
 * @param {object} settings   Midi's settings.
 * @returns {{reaction: boolean, bonus: boolean, seen: boolean, fight: object}|null}
 */
function midiEconomyOf({ activity, attack, character, form }, actor, settings) {
  const fight = fightOf(actor) ?? (form ? fightOf(character) : null);
  if ( !fight ) return null;
  const enforced = setting => (settings[setting] === "all") || (settings[setting] === actor.type);
  const type = activity.effectiveActivationType ?? activity.activation?.type ?? "";
  const ownTurn = Boolean(fight.combatant) && (fight.combat.combatant?.id === fight.combatant.id);
  const opportunity = Boolean(attack) && !ownTurn && enforced("recordAOO") && (type !== "special");
  const reaction = (REACTIONS.has(type) && ((activity.activation?.cost ?? 1) > 0)) || opportunity;
  return { reaction, bonus: type === "bonus", seen: actor.inCombat === true, fight };
}

/**
 * Mark, since 0.53.0, the reaction or Bonus Action a use from the app spent where Midi-QOL doesn't
 * find the creature in its fight, as Midi marks one once its use has its card; where it does,
 * Midi's own mark stands. One in an encounter the Gamemaster doesn't have up is taken off at the
 * creature's next turn there (midi-economy.mjs).
 * @param {{reaction: boolean, bonus: boolean, seen: boolean, fight: object}|null} economy
 * @param {Actor} actor
 * @returns {Promise<void>}
 */
async function markUnseenEconomy(economy, actor) {
  if ( !economy || economy.seen ) return;
  if ( economy.reaction ) {
    try {
      await markMidiReaction(actor, economy.fight);
    } catch (err) {
      console.error(`${MODULE_ID} | Could not mark ${actor.name}'s reaction for Midi-QOL`, err);
    }
  }
  if ( economy.bonus ) {
    try {
      await markMidiBonusAction(actor, economy.fight);
    } catch (err) {
      console.error(`${MODULE_ID} | Could not mark ${actor.name}'s Bonus Action for Midi-QOL`, err);
    }
  }
}

/**
 * Since 0.55.0, the area around its user that Midi-QOL targets itself as the activity is used:
 * "template", a Self radius or squareRadius, which Midi places around its user and targets those in
 * (its activityHasAutoPlaceTemplate); "range", its own emanation with no template, whose user's
 * surroundings it targets; or null, any other.
 * @param {Activity} activity
 * @returns {"template"|"range"|null}
 */
export function midiAreaAroundUser(activity) {
  const type = activity.target?.template?.type;
  if ( type === "emanationNoTemplate" ) return "range";
  const placed = ["self", undefined].includes(activity.range?.units) && ["radius", "squareRadius"].includes(type);
  return placed ? "template" : null;
}

/**
 * Since 0.57.0, a usage card's data without dnd5e's Place Template, changed in place: out of its
 * content, where dnd5e 5 draws it, and out of `system.buttons`, where dnd5e 6 lists it, by its
 * action as midi-dnd6 reads one (`action`, else `dataset.action`, MidiActivityMixin.ts:1883).
 * @param {object} data   The card's data, as dnd5e.preCreateUsageMessage is given it.
 */
function withoutPlaceTemplate(data) {
  if ( typeof data.content === "string" ) data.content = data.content.replace(PLACE_TEMPLATE_BUTTON, "");
  const buttons = data.system?.buttons;
  if ( Array.isArray(buttons) ) {
    data.system.buttons = buttons.filter(button => (button?.action ?? button?.dataset?.action) !== "placeTemplate");
  }
}

/**
 * A dnd5e.preCreateUsageMessage hook that takes dnd5e's Place Template off one use's card alone: since
 * 0.57.0 under Midi-QOL, where the template would retarget its workflow, and since 0.61.0 without
 * it, an area's, for area-check.mjs's Place area in its place.
 * @param {object} command   The use from the app.
 * @returns {(used: Activity, message: {data: object}) => void}
 */
function placeTemplateOff(command) {
  return (used, message) => {
    if ( message?.data?.flags?.[MODULE_ID]?.use === command.id ) withoutPlaceTemplate(message.data);
  };
}

/**
 * Since 0.57.0, an activity's Auto Target as Midi-QOL reads it (getActivityAutoTargetAction,
 * utils.ts:9240-9246): its own, unless unset or "default", else Midi's setting, "none" where none.
 * @param {Activity} activity
 * @param {object} settings   Midi's settings.
 * @returns {string}
 */
export function midiAutoTargetOf(activity, settings) {
  const own = activity?.midiProperties?.autoTargetAction;
  return (!own || (own === "default")) ? (settings.autoTarget ?? "none") : own;
}

/**
 * Since 0.57.0, does Midi-QOL take an area's targets from the Gamemaster's as its damage is
 * rolled, as its DamageRollStarted does (Workflow.ts:2326): under Auto Target "none", for an area
 * that isn't an attack? Elsewhere it keeps those it took as the activity was used. Read as the
 * damage comes in, as Midi reads it then.
 * @param {Activity} activity   The workflow's.
 * @param {object} settings     Midi's settings.
 * @returns {boolean}
 */
function midiTakesTargetsAtDamage(activity, settings) {
  return (midiAutoTargetOf(activity, settings) === "none") && Boolean(activity?.target?.template?.type)
    && !activity?.attack;
}

/**
 * Does Midi-QOL pick an area's targets itself, as it uses the activity, in place of the player's:
 * an area around its user, which Midi places and targets those in, unless it's told not to target
 * them, or one with no template, whose user's surroundings it targets.
 * @param {Activity} activity
 * @param {object} settings   Midi's settings.
 * @returns {boolean}
 */
function midiPicksTargets(activity, settings) {
  const around = midiAreaAroundUser(activity);
  if ( around === "range" ) return true;
  return (around === "template") && (midiAutoTargetOf(activity, settings) !== "none");
}

/**
 * Would Midi-QOL refuse to use this activity at no one, as its *Requires Targets* setting has it:
 * one with targets of its own to pick, not its user or an area, that does something to them? Since
 * 0.59.0 a transformation, whatever that setting says: Midi transforms only the targets it's given,
 * and at none would spend it for nothing. Since 0.62.0 only one Midi makes only at its targets, as
 * `midiTransformsTargets` has it: under dnd5e 6 one of mode "form", which dnd5e puts on its user
 * whoever is targeted, is asked as any use is.
 * @param {Activity} activity
 * @param {Actor} actor
 * @param {object} settings   Midi's settings.
 * @returns {boolean}
 */
function midiNeedsTargets(activity, actor, settings) {
  // Since 0.59.0 a transformation, whatever Requires Targets says: Midi transforms only its
  // targets; since 0.62.0 one Midi makes only at them.
  if ( midiTransformsTargets(activity) ) return true;
  const needed = midiRequiresTargets(actor, settings);
  const affects = activity.target?.affects?.type ?? "";
  if ( !needed || !affects || (affects === "self") || activity.target?.template?.type ) return false;
  return CREATURES.has(affects) || (activity.type === "attack") || rollsDamage(activity) || (activity.type === "save")
    || (activity.type === "check");
}

/**
 * Does an activity roll damage or healing?
 * @param {Activity} activity
 * @returns {boolean}
 */
function rollsDamage(activity) {
  return ((activity.damage?.parts?.length ?? 0) > 0) || Boolean(activity.healing?.formula);
}

/**
 * Use the item through Midi-QOL, at the targets the player picked, and wait for its workflow: for an
 * attack, until the attack it rolls with the player's dice is rolled; then until it waits for the
 * damage or healing, or ends; or, with no attack, damage or healing, until it waits on the app for
 * a target's save asked there, since 0.27.0. Since 0.44.0 the workflow is the use's run
 * (later-dice.mjs), as soon as Midi puts it on the usage.
 * @param {object} command
 * @param {Campaign} campaign
 * @param {Actor} actor
 * @param {object} use   What `prepareUse` found.
 * @returns {Promise<CommandResult>}
 */
async function midiUseNow(command, campaign, actor, use) {
  const { activity, usage, prepared, attackMode, ammunition, attack } = use;
  const settings = globalThis.MidiQOL?.configSettings?.() ?? {};
  // Since 0.53.0 its reaction or Bonus Action, read as Midi reads it, inside the queue: marked once
  // the use has its card, where Midi doesn't find the creature in its fight.
  const economy = midiEconomyOf(use, actor, settings);
  // Where Midi averages this creature's damage, it rolls it itself, as a utility's roll: nothing of
  // its damage waits for the player's dice, so its target never takes it twice.
  const averaged = midiAverages(actor);
  // Midi works on the targets the Gamemaster's canvas draws; any other, where they allow it, and its
  // user with no token drawn, is only named on the card, for them to apply what it does.
  const tokens = use.targets.map(target => target.token?.object).filter(Boolean);
  // Since 0.57.0, the scene those are drawn on, read with them: the Gamemaster may move to another
  // before the use is made.
  const sceneId = canvas?.scene?.id ?? null;
  const targets = use.targets.map(targetDescriptor);
  const offCanvas = tokens.length < use.targets.length;
  if ( attack && ammunition ) await fireAmmunition(activity, ammunition);
  // Midi sets the Gamemaster's targets to the workflow's, and takes theirs for an area, or where it
  // has none.
  const saved = currentTargets();
  setTargets(tokens.map(token => token.id));
  try {
    const workflowOptions = {
      autoRollAttack: true,
      fastForwardAttack: true,
      autoFastAttack: true,
      // The damage waits for the player's dice; a utility's own roll is Midi's, and damage Midi averages.
      autoRollDamage: (rollsFormula(activity) || averaged) ? "always" : "none",
      fastForwardDamage: true,
      targetConfirmation: "none",
      forceCompletion: true,
      autoConsumeResource: "both",
      // The targets roll their saving throws as the player picked them, not as the Gamemaster's are.
      ignoreUserTargets: true,
      attackMode,
      preSelectedTargetUuids: tokens.map(token => token.document.uuid),
      // Dice So Nice holds Midi's workflow until a hidden tab is shown again.
      attackRollDSN: !document.hidden,
      damageRollDSN: !document.hidden,
      [ROLL_TAG]: command.id
    };
    const midiUsage = {
      ...usage,
      // Midi puts concentration off until its checks pass, then ends only what it's told to. Since
      // 0.61.0 a held spell's later part tells it to end none.
      ...midiConcentration(use, prepared),
      midiOptions: { targetsToUse: new Set(tokens), configureDialog: false, workflowOptions }
    };
    // A forward has the activity it names used as dnd5e's forward has it used, made here rather than
    // through Midi-QOL's own forward, whose source isn't to be had: so that what Midi writes the
    // workflow on is what's given.
    // Since 0.44.0 Midi's own check of what it would spend, worked out from it and thrown away
    // before dnd5e spends it, is Foundry's computer dice, as the module's own check is (dice-plan.mjs).
    const midiCall = checkedUntilSpent(use.forward
      ? foundry.utils.mergeObject(forwardUsage(use.forward), midiUsage, { inplace: false })
      : midiUsage);

    let card = null;
    let workflow = null;
    // Since 0.55.0 an area around its user that Midi targets itself, as it places it or by its
    // user's surroundings, at its own level or higher, is used at those picked.
    const around = midiAreaAroundUser(activity);
    // Since 0.57.0, an area Midi neither places nor targets itself as it's used, whose Auto Target
    // would make whoever is in a template placed from its card the workflow's targets, none of them
    // hit: its card has no Place Template. This use's card alone, as Auto Target is now. Since 0.61.0
    // one used as it is keeps it: the Gamemaster finishes it from its card.
    const templateRetargets = Boolean(activity.target?.template?.type) && !around && !use.asIs
      && (midiAutoTargetOf(activity, settings) !== "none");
    const noPlaceTemplate = placeTemplateOff(command);
    // Midi names the workflow's targets on the card, which can't hold one the canvas lacks; the card
    // names every target, for the Gamemaster to apply what Midi can't. Since 0.55.0 so does the card
    // of an area Midi targets by its user's surroundings as the card is made; and where dnd5e 6
    // names the targets on it, there too, in dnd5e 6's shape, as Midi writes them.
    const ownCard = (used, message) => {
      if ( message?.data?.flags?.[MODULE_ID]?.use !== command.id ) return;
      foundry.utils.setProperty(message.data, "flags.dnd5e.targets", targets);
      const field = globalThis.dnd5e?.dataModels?.chatMessage?.fields?.TargetsField;
      if ( (around === "range") && Array.isArray(message.data.system?.targets) && field ) {
        message.data.system.targets = field.getDescriptors(tokens.map(token => token.document));
      }
    };
    // Since 0.55.0, the picks put back as Midi confirms an area's targets, the last before it takes
    // them, the Gamemaster's and the workflow's alike: whatever Midi targeted as it placed its
    // template, after the card, by its user's surroundings or as anything targets its template again
    // before then, and a build that keeps the workflow's. Only this use's workflow, which Midi puts
    // on the usage; never one stopped.
    const putBack = midiWorkflow => {
      if ( midiWorkflow !== midiCall.workflow ) return;
      setTargets(tokens.map(token => token.id));
      midiWorkflow.setTargets(new Set(tokens));
    };
    if ( offCanvas || (around === "range") ) Hooks.on("dnd5e.preCreateUsageMessage", ownCard);
    if ( templateRetargets ) Hooks.on("dnd5e.preCreateUsageMessage", noPlaceTemplate);
    if ( around ) Hooks.on("midi-qol.preAoETargetConfirmation", putBack);
    // Since 0.59.0 a transformation's creature, answered as Midi asks it, which transforms the
    // targets as it's cast.
    const unanswer = answerCreature(command, use);
    const state = await withPlan(command, async () => {
      // Since 0.61.0 a held spell's later part begins no concentration of Midi's own.
      const unrefuse = refuseHeldConcentration(use, actor);
      const using = activity.use(midiCall, { configure: false }, {
        rollMode: PUBLIC,
        data: { flags: { [MODULE_ID]: { ...appFlags(command, "use"), ...summonFlag(use), ...transformFlag(use) } } }
      }).finally(() => {
        unrefuse();
        unanswer();
        Hooks.off("dnd5e.preCreateUsageMessage", ownCard);
        Hooks.off("dnd5e.preCreateUsageMessage", noPlaceTemplate);
        Hooks.off("midi-qol.preAoETargetConfirmation", putBack);
      });
      // Since 0.44.0 its rolls are its run's: the dice they throw later are asked of a typing player.
      bindWorkflow(command.id, midiCall.workflow);
      // A use with nothing more of the player's to roll that has its workflow wait on a save asked in
      // the app is made: the rest goes on without holding the uses after it.
      const asking = (!attack && !rollsDamage(activity)) ? await askingSaves(using, midiCall) : null;
      if ( asking ) {
        using.then(results => castFromItem(use, results)).catch(err => {
          console.error(`${MODULE_ID} | Midi-QOL's use of ${activity.item?.name} from Sending Stone failed`, err);
        });
        workflow = asking;
        bindWorkflow(command.id, workflow);
        card = workflow.chatCard ?? null;
        return card ? "saves" : "aborted";
      }
      const results = await using;
      castFromItem(use, results);
      card = results?.message ?? null;
      if ( !card ) return "aborted";
      workflow = midiCall.workflow ?? globalThis.MidiQOL.Workflow.getWorkflow(card.uuid);
      if ( !workflow ) return "aborted";
      bindWorkflow(command.id, workflow);
      return workflowSettled(workflow);
    });

    if ( card ) await markUnseenEconomy(economy, actor);
    if ( (state === "aborted") || !card || !workflow ) return failedResult(command, "midi");
    if ( attack && !workflow.attackRoll ) return failedResult(command, (state === "late") ? "timeout" : "no-attack");

    const critical = attack && (workflow.isCritical === true);
    const ammo = attack ? (workflow.ammunition ?? null) : null;
    const mode = attack ? (workflow.attackMode ?? attackMode ?? null) : null;
    // Since 0.61.0 none for one used as it is, as through dnd5e: its card is finished in Foundry,
    // and the app rolls none of its damage. Asked here, not left to `previewDamage`'s kinds.
    const preview = (!use.asIs && (state === "waiting") && !averaged)
      ? previewDamage(workflow.activity, { attackMode: mode ?? undefined, ammunition: ammo, isCritical: critical })
      : null;
    await storeUse(card, {
      path: "midi", type: activity.type, attackMode: mode, ammunition: ammo?.id ?? null, critical, targets,
      tokenIds: tokens.map(token => token.id), sceneId,
      area: Boolean(activity.target?.template?.type), preview, actor: actor.uuid, pickTokens: pickTokensOf(use),
      ...(use.asIs && { asIs: true })
    });
    if ( !attack ) return useResult(command, card, use.character ?? actor, campaign, activity, preview);

    // As Midi shows players whether an attack hit each target: only those the Gamemaster's canvas
    // draws, which Midi checks. Since 0.31.0, with players told always, whatever Midi whispers; and
    // where it checks none, each target by the armor class it writes on its card, as chat has it.
    const always = resultsAlways();
    const shown = (tokens.length > 0) && (always || ((settings.autoCheckHit === "all") && !workflow.whisperAttackCard));
    const acs = (always && (settings.autoCheckHit === "none")) ? cardTargetAcs(card) : null;
    const outcome = target => {
      if ( acs ) {
        const uuid = target.token?.actor?.uuid;
        return acs.has(uuid) ? outcomeOf(workflow.attackRoll, { ac: acs.get(uuid) }) : null;
      }
      const token = target.token?.object;
      if ( !shown || !token ) return null;
      return (workflow.hitTargets?.has(token) || workflow.hitTargetsEC?.has(token)) ? "hit" : "miss";
    };
    // Midi writes its card after its rolls, so they're taken from the workflow.
    return attackResult(command, card, use.character ?? actor, campaign, [workflow.attackRoll], {
      critical,
      fumble: workflow.isFumble === true,
      ...hits(use, outcome)
    }, preview);
  } finally {
    setTargets(saved);
  }
}

/**
 * The concentration a use through Midi-QOL's workflow is given, which Midi puts off until its checks
 * pass, then begins and ends only what it's told to: begun, ending what dnd5e would end at the
 * character's limit. Since 0.61.0 a held spell's later part ends none, never what dnd5e would, as it
 * begins none (`refuseHeldConcentration`); nor, since 0.64.0, does one whose spell has just ended,
 * where the app counted on it being held (`keeps`).
 * @param {object} use        What `prepareUse` found.
 * @param {object} prepared   Its usage, as dnd5e prepared it.
 * @returns {object}   `{ concentration }`, or nothing where the activity takes none.
 */
function midiConcentration(use, prepared) {
  if ( use.keeps ) return { concentration: { begin: false, end: null } };
  return prepared.concentration ? { concentration: { begin: true, end: prepared.concentration.end ?? null } } : {};
}

/**
 * Since 0.61.0, keep Midi-QOL from beginning a concentration for a held spell's later part: Midi
 * begins the concentration of any activity that requires it once its checks pass, whatever the
 * usage said, and a held part's spell is held already, or, since 0.64.0, has just ended, where the
 * app counted on it. dnd5e asks `dnd5e.preBeginConcentrating` before it makes one, and makes none
 * where it's answered false; with none made, Midi ends nothing. For the use's own item on its actor
 * alone, and once: it comes off at its first refusal.
 * Nothing for any other use, nor for a part that takes no concentration, which Midi begins none
 * for: a hook on for the whole use would refuse the spell's concentration begun meanwhile, as the
 * Gamemaster might cast it again in Foundry while the workflow waits. Both ways off are kept: the
 * first refusal takes it off at Midi's one beginning, before the saves the workflow may wait
 * minutes on; what this returns, called as the use ends however it ends, takes it off where Midi
 * began none, its use stopped before its checks pass.
 * @param {object} use    What `prepareUse` found.
 * @param {Actor} actor
 * @returns {() => void}   What takes it off again.
 */
function refuseHeldConcentration(use, actor) {
  if ( !use.keeps || !use.activity.requiresConcentration ) return () => {};
  const refuse = (concentrating, item) => {
    const ours = (concentrating === actor) || (Boolean(actor.uuid) && (concentrating?.uuid === actor.uuid));
    if ( !ours || (item?.id !== use.item.id) ) return true;
    Hooks.off("dnd5e.preBeginConcentrating", refuse);
    return false;
  };
  Hooks.on("dnd5e.preBeginConcentrating", refuse);
  return () => Hooks.off("dnd5e.preBeginConcentrating", refuse);
}

/**
 * Use an enchant activity through Midi-QOL's workflow, at no one, and once it has settled, apply its
 * enchantment as through dnd5e, tied to the concentration Midi began once its checks passed; unless
 * Midi applied it itself, which is then reported as it is. One Midi stopped before beginning the
 * concentration it needs, which would then never end, or whose card it deleted, is used but not
 * applied.
 * @param {object} command
 * @param {Campaign} campaign
 * @param {Actor} actor
 * @param {object} use   What `prepareUse` found.
 * @returns {Promise<CommandResult>}
 */
async function midiEnchantNow(command, campaign, actor, use) {
  const { activity, usage, prepared, enchanting } = use;
  // Since 0.53.0 its Bonus Action or reaction, as a use's, marked once it has its card.
  const economy = midiEconomyOf(use, actor, globalThis.MidiQOL?.configSettings?.() ?? {});
  const saved = currentTargets();
  setTargets([]);
  try {
    const workflowOptions = {
      autoRollAttack: true,
      fastForwardAttack: true,
      autoFastAttack: true,
      autoRollDamage: "none",
      fastForwardDamage: true,
      targetConfirmation: "none",
      forceCompletion: true,
      autoConsumeResource: "both",
      ignoreUserTargets: true,
      preSelectedTargetUuids: [],
      attackRollDSN: !document.hidden,
      damageRollDSN: !document.hidden,
      [ROLL_TAG]: command.id
    };
    const midiUsage = {
      ...usage,
      // Midi puts concentration off until its checks pass, then ends only what it's told to. Since
      // 0.61.0 a held spell's later part tells it to end none.
      ...midiConcentration(use, prepared),
      midiOptions: { targetsToUse: new Set(), configureDialog: false, workflowOptions }
    };
    // Since 0.44.0 Midi's own check of what it would spend, worked out from it and thrown away
    // before dnd5e spends it, is Foundry's computer dice, as the module's own check is (dice-plan.mjs).
    // Since 0.61.0 a held spell's later part begins no concentration of Midi's own.
    const unrefuse = refuseHeldConcentration(use, actor);
    const results = await activity.use(checkedUntilSpent(midiUsage), { configure: false }, {
      rollMode: PUBLIC,
      data: { flags: { dnd5e: { targets: [] }, [MODULE_ID]: appFlags(command, "use") } }
    }).finally(unrefuse);
    castFromItem(use, results);
    if ( !results ) return failedResult(command, "midi");
    const card = results.message?.id ? results.message : null;
    if ( !card ) return notApplied(command, null, actor, campaign, "midi", use);
    await markUnseenEconomy(economy, actor);
    const workflow = midiUsage.workflow ?? globalThis.MidiQOL?.Workflow?.getWorkflow(card.uuid);
    if ( !workflow ) return notApplied(command, card, actor, campaign, "midi", use);
    const state = await workflowSettled(workflow);
    if ( state === "aborted" ) return notApplied(command, card, actor, campaign, "midi", use);
    if ( state === "late" ) return failedResult(command, "timeout");

    // Midi begins the concentration it put off once its checks pass, and names it on the card; it
    // may stop before then, having spent what the use spends, the card's tray left for the
    // Gamemaster. One whose card names a concentration that has since ended has no tray, as
    // dnd5e's.
    const named = card.system?.concentration;
    const concentration = named ? (actor.effects?.get(named) ?? null) : null;
    if ( named && !concentration ) return notApplied(command, null, actor, campaign, "midi", use);
    if ( prepared.concentration?.begin && !named ) return notApplied(command, card, actor, campaign, "midi", use);

    // Applied by Midi itself, as it may be: not again.
    const self = activity.enchant?.self === true;
    const target = self ? activity.item : enchanting.target;
    const { before, profile } = enchanting;
    const applied = effectsOf(target).find(effect => !before.has(effect.id) && (originOf(effect) === activity.uuid)
      && (effect.getFlag?.("dnd5e", "enchantmentProfile") === profile));
    if ( applied ) {
      const ended = await endAll(target, enchanting.prior.filter(effect => effect.id !== applied.id));
      return enchantResult(command, card, actor, campaign, { enchanted: enchantedOf(target, applied, profile), ended }, use);
    }
    return applyChosen(command, campaign, actor, use, card, concentration);
  } finally {
    setTargets(saved);
  }
}

/**
 * Have an attack made through Midi-QOL fire this ammunition: Midi fires the ammunition its activity
 * names, and dnd5e the ammunition last fired, as each keeps it once its own dialog has been used.
 * @param {Activity} activity
 * @param {string} ammunition   The ammunition item's id.
 * @returns {Promise<void>}
 */
async function fireAmmunition(activity, ammunition) {
  const key = `last.${activity.id}.ammunition`;
  if ( activity.item.getFlag("dnd5e", key) !== ammunition ) await activity.item.setFlag("dnd5e", key, ammunition);
  if ( ("ammunition" in activity) && (activity.ammunition !== ammunition) ) await activity.update?.({ ammunition });
}

/**
 * Does Midi-QOL roll this activity's own formula, as a utility's?
 * @param {Activity} activity
 * @returns {boolean}
 */
function rollsFormula(activity) {
  return (activity.type === "utility") && Boolean(activity.roll?.formula);
}

/**
 * Wait for a Midi-QOL workflow to settle: until it waits for its damage, ends, or is aborted, as it
 * can be with no change of state, as for a weapon with no ammunition left. One waiting for a
 * template to be placed goes on without one: its targets are the player's.
 * @param {Workflow} workflow
 * @returns {Promise<"waiting"|"ended"|"aborted"|"late">}
 */
async function workflowSettled(workflow) {
  const until = Date.now() + USE_WITHIN;
  let released = false;
  for ( ;; ) {
    if ( workflow.aborted || (workflow.currentAction === workflow.WorkflowState_Abort) ) return "aborted";
    if ( workflow.suspended && (workflow.currentAction === workflow.WorkflowState_WaitForDamageRoll) ) return "waiting";
    if ( !released && workflow.suspended && (workflow.currentAction === workflow.WorkflowState_AwaitTemplate) ) {
      released = true;
      Promise.resolve(workflow.unSuspend({ itemUseComplete: true })).catch(() => null);
    }
    if ( [workflow.WorkflowState_Completed, workflow.WorkflowState_RollFinished, workflow.WorkflowState_Cleanup]
      .includes(workflow.currentAction) ) return "ended";
    if ( Date.now() >= until ) return "late";
    await new Promise(resolve => setTimeout(resolve, CHECK_EVERY));
  }
}

/**
 * Wait for a Midi-QOL use to return, or for its workflow to wait on the app for a save it asked
 * there, whichever is first. Midi's use returns once its workflow waits for its damage or ends:
 * through its targets' saves, where it has no damage to wait for; and a save asked in the app may
 * wait a minute, every Midi use from the app waiting behind this one meanwhile. Its targets are
 * the workflow's by then.
 * @param {Promise<object>} using   The use.
 * @param {object} usage            What it's used with, on which Midi puts its workflow.
 * @returns {Promise<Workflow|null>}   The workflow, waiting on the app; or null, the use returned.
 */
async function askingSaves(using, usage) {
  let returned = false;
  const used = using.then(() => { returned = true; }, () => { returned = true; });
  while ( !returned ) {
    if ( midiPromptWaits(usage.workflow) ) return usage.workflow;
    await Promise.race([used, new Promise(resolve => setTimeout(resolve, CHECK_EVERY))]);
  }
  return null;
}

/**
 * The Gamemaster's targets.
 * @returns {string[]}   Tokens' ids.
 */
export function currentTargets() {
  return Array.from(game.user.targets ?? []).map(token => token.id);
}

/**
 * Set the Gamemaster's targets, as Midi-QOL does.
 * @param {string[]} ids   Tokens' ids, on the scene the Gamemaster is viewing.
 */
export function setTargets(ids) {
  if ( typeof canvas?.tokens?.setTargets === "function" ) canvas.tokens.setTargets(ids);
  else game.user?.updateTokenTargets?.(ids);
}

/* -------------------------------------------- */
/*  Damage                                      */
/* -------------------------------------------- */

/**
 * Roll a player's damage or healing, with their dice, on the use it follows: once, only with the
 * dice the use said it would throw, changed as they chose, and at its highest only where it takes
 * no die away and has no die Foundry would roll again, as one that explodes, and as the kinds of
 * damage they chose.
 * Damage that, once built and changed, can't take every die they rolled, as where a die more was
 * chosen of a part whose only dice are its critical damage's, or a module changed it since its
 * preview, is refused as the dice not its own, and nothing is rolled, so they may roll it again.
 * Since 0.36.0 a companion's, named by `of`, on its own use alone: by the actor the use kept, two
 * tokens of one actor sharing its id; a card from before, by its speaker's actor, as before.
 * @param {object} command      The player's damage, as fetched from the app.
 * @param {Campaign} campaign
 * @returns {Promise<CommandResult>}
 */
export async function runDamageCommand(command, campaign) {
  const refusal = commandRefusal(command, campaign);
  if ( refusal ) return failedResult(command, refusal.reason, refusal.error);
  const found = commandActor(command, campaign);
  if ( !found ) return failedResult(command, "unknown");
  const { actor, character } = found;
  const card = game.messages.contents.findLast(message => message.flags?.[MODULE_ID]?.use === command.use);
  const flags = card?.flags?.[MODULE_ID];
  // Module 0.11.0 kept an attack's as `attack`.
  const stored = (card && storedUseOf(card)) ?? flags?.attack;
  if ( !card || !stored ) return failedResult(command, "gone");
  if ( stored.actor ? (stored.actor !== actor.uuid) : (card.getAssociatedActor?.()?.id !== actor.id) ) {
    return failedResult(command, "unknown");
  }
  if ( flags.damage ) return failedResult(command, "damaged");
  if ( !stored.preview ) return failedResult(command, "not-waiting");
  const modifiers = readModifiers(command.modifiers);
  if ( modifiers === null ) return failedResult(command, "invalid", "modifiers");
  // At its highest, damage that takes a die away would take the most away, and a die Foundry rolls
  // again, as one that explodes, wouldn't be at its highest.
  const formulas = stored.preview.rolls.map(roll => roll.formula);
  if ( modifiers?.maximize && (takesAway(stored.preview) || unmaximizable(formulas)) ) {
    return failedResult(command, "invalid", "modifiers");
  }
  const expected = modifiedDice(stored.preview, modifiers);
  if ( !expected || !matchesDice(command.dice, expected) ) return failedResult(command, "invalid", "dice");
  if ( !offersTypes(command.types, stored.preview) ) return failedResult(command, "type");

  const made = { plan: null };
  const rolls = (stored.path === "midi")
    ? await midiDamage(command, card, stored, made)
    : await dnd5eDamage(command, card, stored, actor, made, character);
  if ( typeof rolls === "string" ) return failedResult(command, rolls);
  if ( !rolls?.length ) {
    return (made.plan?.refusal === "dice") ? failedResult(command, "invalid", "dice") : failedResult(command, "cancelled");
  }
  await card.setFlag(MODULE_ID, "damage", command.id);
  // Midi-QOL rolls damage onto its card; dnd5e posts it on its own.
  return describeResult(command, rolls[0].parent ?? card, character, campaign, { rolls });
}

/**
 * Is each kind of damage the player chose, by roll, one that roll offers? A roll they chose none
 * for is rolled as dnd5e would, as the kind last rolled.
 * @param {(string|null)[]|undefined} types
 * @param {object} preview
 * @returns {boolean}
 */
export function offersTypes(types, preview) {
  if ( !Array.isArray(types) ) return true;
  if ( types.length > preview.rolls.length ) return false;
  return types.every((type, index) => (type === null)
    || (preview.rolls[index].types ?? []).some(choice => choice.key === type));
}

/**
 * Roll damage through dnd5e, as its card's Damage or Healing button would: for the activity as the
 * card used it, in an attack's mode, with its ammunition, a critical hit's if the attack was one.
 * Since 0.61.0, under dnd5e 6, at the targets its card names in dnd5e 6's own shape, which the
 * module wrote there, rather than the Gamemaster's of the moment; a card from before, which kept no
 * `pickTokens`, as before. Since 0.64.0 `"not-waiting"` where it was rolled from that card in
 * Foundry meanwhile, as `midiDamage` has it once Midi's workflow waits no more.
 * @param {object} command
 * @param {ChatMessage} card
 * @param {object} stored   What the use kept on the card.
 * @param {Actor} actor
 * @param {{plan: DicePlan|null}} made   Given the roll's plan, for why it was called off, if it was.
 * @param {Actor} [character]   Whose player rolls it.
 * @returns {Promise<Roll[]|string|undefined>}   The rolls, or why not.
 */
async function dnd5eDamage(command, card, stored, actor, made, character=actor) {
  const activity = cardActivity(card);
  if ( !activity ) return "gone";
  if ( damageRolledFrom(card, command.use) ) return "not-waiting";
  const ammunition = ammunitionOf(findMessage(command.use), actor)
    ?? (stored.ammunition ? actor.items.get(stored.ammunition) : null);
  const author = authorFor(actor, character);
  const named = card.system?.targets;
  const sixth = (dnd5eGeneration() >= 6) && Array.isArray(stored.pickTokens) && Array.isArray(named);
  return withPlan(command, plan => {
    made.plan = plan;
    return activity.rollDamage(
      { attackMode: stored.attackMode ?? undefined, ammunition: ammunition ?? undefined, isCritical: stored.critical,
        [ROLL_TAG]: command.id },
      { configure: false },
      {
        rollMode: PUBLIC,
        data: {
          author: author.id,
          ...(sixth && { system: { targets: named.map(target => ({ ...target })) } }),
          flags: { dnd5e: { originatingMessage: card.id, targets: stored.targets }, [MODULE_ID]: appFlags(command) }
        }
      }
    );
  });
}

/**
 * Roll damage into the Midi-QOL workflow waiting for it, as Midi rolls it itself, so that the
 * workflow goes on to apply it. The targets go in the roll's message rather than as the
 * Gamemaster's; but an area's are the Gamemaster's again while Midi may take them from theirs.
 * Since 0.44.0 the workflow is the damage's run from then on (later-dice.mjs), so that Midi's other
 * damage, rolled with it or once saves are checked, is asked of a typing player. Since 0.57.0
 * `"scene"` where Midi would take an area's targets from the Gamemaster's and one it was used at
 * isn't drawn.
 * @param {object} command
 * @param {ChatMessage} card
 * @param {object} stored   What the use kept on the card.
 * @param {{plan: DicePlan|null}} made   Given the roll's plan, for why it was called off, if it was.
 * @returns {Promise<Roll[]|string|undefined>}   The rolls, or why not.
 */
async function midiDamage(command, card, stored, made) {
  const workflow = globalThis.MidiQOL?.Workflow?.getWorkflow(card.uuid);
  if ( !workflow ) return "gone";
  if ( !waitingForDamage(workflow) ) return "not-waiting";
  // Since 0.44.0 the workflow is this damage's run from now on: Midi's other damage among its rolls.
  bindWorkflow(command.id, workflow);
  const roll = () => {
    workflow.workflowOptions.damageRollDSN = !document.hidden;
    return withPlan(command, plan => {
      made.plan = plan;
      return workflow.activity.rollDamage(
        {
          workflow,
          ammunition: workflow.ammunition ?? undefined,
          midiOptions: {
            ...workflow.rollOptions,
            isCritical: workflow.isCritical,
            fastForwardDamage: true,
            workflowOptions: workflow.workflowOptions
          },
          [ROLL_TAG]: command.id
        },
        { configure: false },
        { create: false, data: { flags: { dnd5e: { targets: stored.targets } } } }
      );
    });
  };
  if ( !stored.area ) return roll();

  return midiQueued(async () => {
    if ( !waitingForDamage(workflow) ) return "not-waiting";
    // Since 0.57.0, not while a target it was used at is off the Gamemaster's canvas, where Midi
    // takes the area's targets from theirs as its damage is rolled, unless they let uses be made at
    // such targets: Midi would leave it out of the saves and the damage. Nothing is rolled.
    const settings = globalThis.MidiQOL?.configSettings?.() ?? {};
    const undrawn = midiTakesTargetsAtDamage(workflow.activity, settings) && !offCanvasTargets()
      && (undrawnPicksOf(stored).length > 0);
    if ( undrawn ) return "scene";
    const saved = currentTargets();
    setTargets(stored.tokenIds ?? []);
    try {
      const rolls = await roll();
      if ( rolls?.length ) await pastTargeting(workflow);
      return rolls;
    } finally {
      setTargets(saved);
    }
  });
}

/**
 * Since 0.57.0, the targets an area was used at that the Gamemaster's canvas no longer draws: on
 * the scene it was used on, which they've left, or on a level of it they aren't viewing. None for
 * a card from before 0.57.0, which kept no scene, or for a scene since deleted; a target since
 * deleted is gone, not undrawn.
 * @param {{sceneId?: string|null, tokenIds?: string[]}} stored   What the use kept on its card.
 * @returns {TokenDocument[]}
 */
function undrawnPicksOf({ sceneId, tokenIds }) {
  const scene = sceneId ? game.scenes?.get(sceneId) : null;
  if ( !scene || !Array.isArray(tokenIds) ) return [];
  const away = canvas?.scene?.id !== sceneId;
  return tokenIds.map(id => scene.tokens.get(id)).filter(token => token && (away || !token.object));
}

/**
 * Is a Midi-QOL workflow waiting for its damage?
 * @param {Workflow} workflow
 * @returns {boolean}
 */
function waitingForDamage(workflow) {
  return workflow.suspended && (workflow.currentAction === workflow.WorkflowState_WaitForDamageRoll);
}

/**
 * Wait for a Midi-QOL workflow, its damage rolled, to go past where it may take an area's targets
 * from the Gamemaster's, for a minute at most: it may wait for the Gamemaster to confirm the damage.
 * @param {Workflow} workflow
 * @returns {Promise<void>}
 */
async function pastTargeting(workflow) {
  const until = Date.now() + TARGETS_HELD;
  while ( Date.now() < until ) {
    if ( workflow.aborted ) return;
    if ( !TAKING_TARGETS.some(state => workflow.currentAction === workflow[state]) ) return;
    await new Promise(resolve => setTimeout(resolve, CHECK_EVERY));
  }
}
