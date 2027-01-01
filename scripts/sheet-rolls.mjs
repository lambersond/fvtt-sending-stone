import { MOST_ALONE_CHOICES } from "./constants.mjs";
import { describeEnchant, enchantInPlay } from "./sheet-enchant.mjs";
import { availableProfiles, castAt, CHOOSE_FORMAT, describeSummon, summonInPlay } from "./sheet-summon.mjs";
import { CHOOSE_TRANSFORM, describeTransform, setCreatureOf, transformInPlay } from "./sheet-transform.mjs";
import { formulaRoll } from "./dice-plan.mjs";
import { dnd5eTried } from "./dnd5e-generation.mjs";
import {
  aloneSubject, challenge, checkOptions, criticalAdditions, DND5E_ACTIVITIES, eligibleSlots, ownDamageConfig,
  previewDamage, readsLevel, slotChoice
} from "./sheet-links.mjs";
import { midiCard } from "./midi-card.mjs";
import { isMidiActivity } from "./midi-economy.mjs";
import { ANY_KIND, TARGET_NEEDED } from "./in-foundry.mjs";
import { SLOT_BACK } from "./feature-slots.mjs";
import { HELD_LEVEL } from "./held-at.mjs";
import { castCopy, countedUses, finite, limitedUses, localize, RESOURCES } from "./sheet-values.mjs";
import { midiHoldsCount, midiTransformsTargets } from "./target-counts.mjs";

/**
 * What an item rolls, or is used through, as the sheet tells the app: its bonus to hit and the
 * attack it's for, the saving throw it calls for, its damage or healing, the checks it calls for,
 * and the activity it's otherwise used through. Actions carry them, and so do the spells, features
 * and inventory items that have any, so that the app can roll them, or have them made in the game,
 * from any tab.
 *
 * An item's own are its first activity's, in dnd5e's order, as `visibleActivities` has it: for a
 * spell, how it's cast, never a check called for once it's cast. An item with more than one
 * activity, such as Hex, with its Bonus Hex Damage, or a weapon that also grapples, lists each of
 * them besides, so that the app can roll or use each. A forward, such as a spell's free casting, is
 * used as the activity it names, for what the forward spends. An enchant activity says what it may
 * enchant, and with what; and since 0.54.0, to an app that reads them, a summon activity what it
 * may summon, as sheet-summon.mjs has it; and since 0.59.0, to an app that reads them, a
 * transformation with a choice what it may transform into, as sheet-transform.mjs has it.
 */

/**
 * The kinds of activity a player can use from the app other than an attack: a saving throw, damage,
 * healing, a check, an enchantment, or anything else, such as an effect; and since 0.54.0 a
 * summoning, cast as dnd5e casts it, its creature placed by the Gamemaster from its card.
 */
export const USES = new Set(["save", "damage", "heal", "utility", "check", "enchant", "summon"]);

/**
 * The kinds of activity the app may have used in Foundry as they are, since 0.58.0, dnd5e's own use
 * with nothing chosen, its card left for the Gamemaster to finish, as `usedAsIs` has it: a summoning
 * whose creature isn't found, and a transformation into one set creature. No others: a check, an
 * enchantment or an Order activity left to Foundry would be rolled with Foundry's dice for whoever
 * clicks, or take a choice dnd5e asks of the one who uses it, and another module's kind does what
 * the module can't know. Since 0.61.0 it holds for format 1 and for features alone: at format 2
 * (`ANY_KIND`) a spell's activity is marked by its structure, as `marksAnyKind` has it, whatever its
 * kind, since a player asks to cast any spell from the app and have the Gamemaster finish it.
 * @type {Set<string>}
 */
const AS_IS_KINDS = new Set(["summon", "transform"]);

/**
 * The kinds of activity never marked at format 2, since 0.61.0, as `marksAnyKind` has it: by their
 * structure, not by what they do. An attack, which the app makes; a forward, marked where the
 * activity it names is (`forwardRolls`); and a Cast, the nested casting, which is used as its
 * spell's lead, and carries its mark where that lead is marked.
 * @type {Set<string>}
 */
const NOT_AS_IS = new Set(["attack", "cast", "forward"]);

/**
 * The kinds of activity a forward may be used through from the app: an attack, and those used
 * otherwise; not a Cast, a transformation or an enchantment, which are left to Foundry. Since
 * 0.54.0 a summoning, cast as dnd5e casts it, its creature placed by the Gamemaster from its card,
 * for an app that reads summons; for any other, a forward to one rolls nothing, as its activity is
 * none.
 * @type {Set<string>}
 */
export const FORWARDED = new Set(["attack", "save", "damage", "heal", "utility", "check", "summon"]);

/**
 * The most forwards followed, one naming the next, to the activity they're used through.
 * @type {number}
 */
const MOST_FORWARDS = 10;

/** The activations Midi-QOL counts as using a reaction, besides dnd5e's own. */
export const REACTIONS = new Set(["reaction", "reactiondamage", "reactionmanual", "reactionpreattack"]);

/** The kinds of action the Actions tab has a section for, in Tidy 5e's order. */
export const ACTION_KINDS = ["action", "bonus", "reaction", "legendary", "mythic", "lair", "crew", "special"];

/* -------------------------------------------- */

/**
 * An item's activities that its player can see and use, in dnd5e's order: but for a spell, after
 * its other activities, the checks it calls for once it's cast, as `isFollowUp` has them, such as
 * the 2014 Entangle's Escape Plants, which dnd5e may list first, so that the spell leads with how
 * it's cast. A forward that repeats an earlier one, used through the same activity, activated the
 * same and for the same cost, of uses they share, as the free castings dnd5e gives a spell granted
 * more than once are, is left out: it would be the same row again, though it's still used by its id.
 * @param {Item} item
 * @returns {Activity[]}
 */
export function visibleActivities(item) {
  const shown = Array.from(item.system?.activities ?? []).filter(shownActivity);
  const ordered = (item.type === "spell")
    ? [...shown.filter(activity => !isFollowUp(activity)), ...shown.filter(isFollowUp)]
    : shown;
  return ordered.reduce((kept, activity) => {
    if ( (activity.type !== "forward") || !kept.some(earlier => repeatsForward(activity, earlier)) ) {
      kept.push(activity);
    }
    return kept;
  }, []);
}

/**
 * Can its player see and use an activity: dnd5e 6 hides those that don't apply; dnd5e 5 says they
 * can't be used.
 * @param {Activity} activity
 * @returns {boolean}
 */
export function shownActivity(activity) {
  if ( !activity ) return false;
  return ("isHidden" in activity) ? !activity.isHidden : (activity.canUse !== false);
}

/**
 * Is this a check activity with no activation of its own, as a spell's check called for once it's
 * cast is, such as the 2014 Entangle's Escape Plants or Silent Image's check to see through it?
 * @param {Activity} activity
 * @returns {boolean}
 */
function isFollowUp(activity) {
  return (activity?.type === "check") && !activity.activation?.type;
}

/**
 * Is this a spell's check activity called for once it's cast, as `isFollowUp` has it, but for one
 * that leads the spell, where it has no other activity a player sees? It doesn't cast the spell.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {boolean}
 */
export function followUpCheck(item, activity) {
  if ( (item?.type !== "spell") || !isFollowUp(activity) ) return false;
  return activity.id !== visibleActivities(item)[0]?.id;
}

/**
 * Does a forward repeat an earlier one: used through the same activity, activated the same, for
 * the same cost, and letting the level be chosen, or not, alike? One used through nothing never
 * does, nor one that spends uses of its own, which dnd5e spends from that forward's alone, so that
 * another with the same cost has its own still to spend.
 * @param {Activity} forward
 * @param {Activity} earlier
 * @returns {boolean}
 */
function repeatsForward(forward, earlier) {
  if ( earlier.type !== "forward" ) return false;
  const target = forwardTarget(forward);
  if ( !target || (forwardTarget(earlier)?.id !== target.id) ) return false;
  if ( (forward.activation?.type ?? "") !== (earlier.activation?.type ?? "") ) return false;
  const scaling = activity => activity.consumption?.scaling?.allowed === true;
  if ( scaling(forward) !== scaling(earlier) ) return false;
  const targets = activity => Array.from(activity.consumption?.targets ?? []);
  if ( targets(forward).some(({ type }) => type === "activityUses") ) return false;
  const costs = activity => JSON.stringify(targets(activity)
    .map(({ type, target, value }) => [type ?? null, target ?? null, String(value ?? "")]));
  return costs(forward) === costs(earlier);
}

/** What an activity rolls, when it rolls nothing, or isn't to be told. */
const NO_ROLLS = Object.freeze({
  toHit: null, attackId: null, activity: null, attackModes: null, ammunition: null, save: null, damage: [],
  tableDamage: null
});

/**
 * The dice each activity's damage on its own throws, by its uuid, while one sheet is built, so that
 * an activity listed in more than one place is worked out once.
 * @type {Map<string, object|null>|null}
 */
let tabled = null;

/**
 * Does the sheet being built carry, since 0.41.0, each row's damage on its own's plans at its other
 * levels, modes and ammunition, and what it would spend, for an app that reads them?
 * @type {boolean}
 */
let tablingChoices = false;

/**
 * Does the sheet being built offer, since 0.52.0, check activities on any ability the game has,
 * for an app that reads them? Else only on the six.
 * @type {boolean}
 */
let tablingAbilities = false;

/**
 * Does the sheet being built carry, since 0.54.0, the summon activities the app may cast, for an
 * app that reads them? Since 0.58.0 the format it reads them in: 0 for none, 1, or 2 or more, where
 * its player chooses a summoning's creature.
 * @type {number}
 */
let tablingSummons = 0;

/**
 * Does the sheet being built mark, since 0.56.0, each use the game holds to its count (`capped`),
 * for an app that sends more?
 * @type {boolean}
 */
let tablingCapped = false;

/**
 * Does the sheet being built mark, since 0.58.0, the activities the app may use as they are, its
 * card finished in Foundry (`inFoundry`), for an app that reads them? The format it reads them in:
 * 0 for none, 1, or since 0.61.0 2 or more (`ANY_KIND`), where any spell's activity the app doesn't
 * use itself is marked, and since 0.62.0 3 or more (`TARGET_NEEDED`), where one the game makes only
 * at someone says so.
 * @type {number}
 */
let tablingInFoundry = 0;

/**
 * Does the sheet being built name, since 0.59.0, the spell slot an activity of anything but a spell
 * spends (`spellSlot`), with the levels it may spend, for an app that reads it? The format it reads
 * it in: 0 for none, 1, or since 0.61.0 2 or more (`SLOT_BACK`), where one that gives a slot back is
 * named too (`slotBack`).
 * @type {number}
 */
let tablingFeatureSlots = 0;

/**
 * Does the sheet being built carry, since 0.59.0, the transformations with a choice the app may cast
 * (`transform`), for an app that reads them? The format it reads them in: 0 for none, 1, or 2 or more,
 * where its player chooses a transformation's creature, as a character's own sheet is built.
 * @type {number}
 */
let tablingTransforms = 0;

/**
 * Does the sheet being built say, since 0.61.0, which transformations are into set creatures (`set`)
 * and the one creature a transformation used as it is turns into (`form`), for an app that reads
 * them? Its own term, not worked out from `tablingTransforms`: a companion's sheet, built at 1, and a
 * Cast row are told them too.
 * @type {boolean}
 */
let tablingNamedTransforms = false;

/**
 * Does the sheet being built name, since 0.61.0, the level a held spell's later parts are used at
 * (`heldAt`), for an app that reads it? The format it reads it in: 0 for none, 1, or since 0.63.0 2
 * or more (`HELD_LEVEL`), for which what the character concentrates on says it too, as
 * `heldSpellOf` has it.
 * @type {number}
 */
let tablingHeldAt = 0;

/**
 * Build a sheet, working out each activity's damage on its own once; since 0.41.0 with its choices
 * where asked, since 0.52.0 its check activities on any ability where asked, since 0.54.0 its
 * summon activities where asked, and since 0.56.0 each use the game holds to its count marked where
 * asked, and since 0.58.0 the activities the app may use as they are marked where asked, and since
 * 0.59.0 the spell slot a feature spends named where asked, and its transformations with a choice
 * where asked, and since 0.61.0 which are into set creatures and the creature of one used as it is
 * where asked, and the level a held spell's later parts are used at named where asked. A sheet built
 * within another on other terms works out its own damage; its checks, summons, marks, slots,
 * transformations and held levels, which aren't kept, need not.
 * @template T
 * @param {() => T} build
 * @param {object} [options]
 * @param {boolean} [options.choices]      With `choices` and `spends`?
 * @param {boolean} [options.anyAbility]   With checks on any ability the game has?
 * @param {number} [options.summons]       The format of the summon activities the app may cast: 0 for
 *                                         none, 1, or since 0.58.0 2 or more, its player choosing a
 *                                         summoning's creature.
 * @param {boolean} [options.capped]       With each use the game holds to its count marked?
 * @param {number} [options.inFoundry]     The format of the activities the app may use as they are,
 *                                         marked: 0 for none, 1, or since 0.61.0 2 or more, any
 *                                         spell's activity the app doesn't use itself among them.
 * @param {number} [options.featureSlots]  The format of the spell slot an activity of anything but a
 *                                         spell spends named, with the levels it may spend: 0 for
 *                                         none, 1, or since 0.61.0 2 or more, a slot one gives back
 *                                         named too.
 * @param {number} [options.transforms]    Since 0.59.0, the format of the transformations with a
 *                                         choice the app may cast: 0 for none, 1, or 2 or more, its
 *                                         player choosing a transformation's creature.
 * @param {boolean} [options.namedTransforms] Since 0.61.0, with which transformations are into set
 *                                         creatures, and the creature of one used as it is, said?
 * @param {number} [options.heldAt]        Since 0.61.0, with the level a held spell's later parts
 *                                         are used at named? The format its app reads it in: 0 for
 *                                         none, 1, or since 0.63.0 2 or more, for which what's
 *                                         concentrated on says it too, where it's known.
 * @returns {T}
 */
export function tablingSheet(build, {
  choices=false, anyAbility=false, summons=0, capped=false, inFoundry=0, featureSlots=0, transforms=0,
  namedTransforms=false, heldAt=0
}={}) {
  const outer = tabled;
  const outerChoices = tablingChoices;
  const outerAbilities = tablingAbilities;
  const outerSummons = tablingSummons;
  const outerCapped = tablingCapped;
  const outerInFoundry = tablingInFoundry;
  const outerFeatureSlots = tablingFeatureSlots;
  const outerTransforms = tablingTransforms;
  const outerNamedTransforms = tablingNamedTransforms;
  const outerHeldAt = tablingHeldAt;
  tabled = (outer && (outerChoices === choices)) ? outer : new Map();
  tablingChoices = choices;
  tablingAbilities = anyAbility;
  tablingSummons = Number(summons) || 0;
  tablingCapped = capped;
  tablingInFoundry = Number(inFoundry) || 0;
  tablingFeatureSlots = Number(featureSlots) || 0;
  tablingTransforms = Number(transforms) || 0;
  tablingNamedTransforms = namedTransforms;
  tablingHeldAt = Number(heldAt) || 0;
  try {
    return build();
  } finally {
    tabled = outer;
    tablingChoices = outerChoices;
    tablingAbilities = outerAbilities;
    tablingSummons = outerSummons;
    tablingCapped = outerCapped;
    tablingInFoundry = outerInFoundry;
    tablingFeatureSlots = outerFeatureSlots;
    tablingTransforms = outerTransforms;
    tablingNamedTransforms = outerNamedTransforms;
    tablingHeldAt = outerHeldAt;
  }
}

/**
 * What an item rolls, as its first activity does: an attack's bonus to hit and the attack's id,
 * with its modes and ammunition, and its area, if any, or else the activity it's used through, such
 * as a save or healing; the saving throw it calls for; its damage or healing; and a utility's own
 * roll, if it has one. An item with more than one activity lists each, as `describeActivity`
 * describes it, with its id, name and kind. An item not identified yet keeps them all to itself.
 *
 * An action lists only some of an item's activities, those activated as its section of the
 * Actions tab has it, and rolls as the first of them; it lists them even when there's one, where
 * the item is listed in other sections too, so that the item can be put together again.
 *
 * Given the sheet's descriptions, a spell cast from the item carries its description, and under
 * dnd5e 6 each activity listed its own, as `describeActivity` has them.
 * @param {Item} item
 * @param {Activity[]} [activities]   Those to list; all its player can see, by default.
 * @param {object} [options]
 * @param {boolean} [options.list]        List them even when there's only one.
 * @param {SheetTexts} [options.texts]    Collects the descriptions they refer to.
 * @returns {{toHit: number|null, attackId: string|null, activity: object|null,
 *   attackModes: object[]|null, ammunition: object[]|null, save: object|null, damage: object[],
 *   attackArea?: object, rollFormula?: object, consumesSlot?: false, heldAt?: number, cast?: object,
 *   spellId?: string, activities?: object[]}}
 */
export function rollsOf(item, activities=visibleActivities(item), { list=false, texts }={}) {
  if ( item.system?.identified === false ) return { ...NO_ROLLS, damage: [] };
  return {
    ...activityRolls(item, activities[0], texts),
    ...(((activities.length > 1) || (list && activities.length))
      && { activities: activities.map(activity => activityEntry(item, activity, texts)) })
  };
}

/**
 * What a spell, feature or inventory item rolls, where it, or any of its activities, rolls or is
 * used through anything; the app takes one with none as nothing to roll. The descriptions it refers
 * to are collected only for one that rolls, so that none is sent that nothing refers to.
 * @param {Item} item
 * @param {SheetTexts} [texts]    Collects the descriptions it refers to.
 * @returns {object|null}   As `rollsOf`, or null.
 */
export function rollsIfAny(item, texts) {
  const rolls = rollsOf(item);
  if ( !(rollsAnything(rolls) || rolls.activities?.some(rollsAnything)) ) return null;
  return texts ? rollsOf(item, undefined, { texts }) : rolls;
}

/**
 * One of an item's activities on its own, as a player made it a favorite, and as an item with more
 * than one lists each: how it's activated, its range and target, how long what it does lasts, what
 * a reaction is taken in answer to, its bonus to hit, the saving throw it calls for, its damage or
 * healing, and its uses; for a Cast, the spell's copy and how it's cast. A forward, which dnd5e
 * gives no range, target or duration of its own, has those of the activity it's used through, and
 * its own activation. Given the sheet's descriptions, a Cast carries its spell's, and under
 * dnd5e 6, which gives an activity a description of its own, the activity carries that. An item not
 * identified yet keeps them all to itself.
 * @param {Item} item
 * @param {Activity} activity
 * @param {SheetTexts} [texts]    Collects the descriptions it refers to.
 * @returns {object}
 */
export function describeActivity(item, activity, texts) {
  const identified = item.system?.identified !== false;
  const rolls = identified ? activityRolls(item, activity, texts) : { ...NO_ROLLS, damage: [] };
  const shown = ((activity.type === "forward") && forwardTarget(activity)) || activity;
  const duration = identified ? durationOf(shown) : null;
  const trigger = identified ? (activity.activation?.condition?.trim?.() || null) : null;
  // dnd5e 5 gives an activity no description of its own, only a line of chat flavor.
  const text = (identified && texts) ? texts.add({ html: activity.description?.value, relativeTo: item }) : null;
  return {
    activation: activity.labels?.activation || null,
    activationType: activationTypeOf(activity),
    range: rangeOf(item, shown),
    target: shown.labels?.target || null,
    ...(duration && { duration }),
    ...(trigger && { trigger }),
    ...(text && { text }),
    ...rolls,
    uses: identified ? activityUses(item, activity) : null
  };
}

/**
 * How an item is used, as an action's is: its activation, range and target, as its first activity
 * labels them, and whether it takes concentration.
 * @param {Item} item
 * @returns {{activation: string|null, range: string|null, target: string|null, concentration: boolean}}
 */
export function usageOf(item) {
  const [first] = visibleActivities(item);
  return {
    activation: first?.labels?.activation || item.labels?.activation || null,
    range: rangeOf(item, first),
    target: first?.labels?.target || item.labels?.target || null,
    concentration: (item.system?.properties?.has?.("concentration") ?? false)
      || (first?.duration?.concentration === true)
  };
}

/* -------------------------------------------- */

/**
 * What an activity rolls, or is used through: an attack's bonus to hit, by the attack's id, with
 * its weapon's attack modes and ammunition, and whom it's made at, for one at an area; or else the
 * activity itself, such as a save or healing; the saving throw it calls for; its damage or
 * healing; a utility's own roll, such as a d4 of luck; and the checks a check activity calls for.
 * A spell's activity that spends no spell slot, as one used after the spell is cast does, such as
 * Hex's Bonus Hex Damage, says so. A forward rolls as the activity it's used through. Since 0.32.0
 * an attack dnd5e would give Elven Accuracy says so, for its player to type in a third d20. Since
 * 0.61.0, while its character concentrates on its spell, a spell's activity after the first spends
 * no slot either, and names the level it's used at, the spell's as it was cast, for an app that
 * reads it (`heldAt`); and to every app its damage or healing is at that level since 0.62.0, and a
 * utility's own roll since 0.63.0, as `atRollLevel` has it for the command that makes that roll;
 * through a forward, at the level the forward casts it at. Since 0.64.0 any other utility's own
 * roll is at the level it was last used at, as `usedLevelOf` has it.
 * @param {Item} item
 * @param {Activity} [activity]
 * @param {SheetTexts} [texts]    Collects the description of a spell it casts.
 * @param {number|null} [forwardLevel]  The level a forward casts its spell at, for the activity
 *                                       it's used through: its damage and own roll at that level,
 *                                       not the held.
 * @returns {object}
 */
function activityRolls(item, activity, texts, forwardLevel=null) {
  if ( !activity ) return { ...NO_ROLLS, damage: [] };
  if ( activity.type === "cast" ) return castRolls(item, activity, texts);
  if ( activity.type === "forward" ) return forwardRolls(item, activity, texts);
  const attack = activity.type === "attack";
  const area = attack ? attackAreaOf(item, activity) : null;
  const check = checkOf(item, activity, { anyAbility: tablingAbilities });
  const held = heldLevelOf(item, activity);
  // As it is at the level held, a forward's cast or a utility's last use: one copy of its item, for
  // both its damage and its own roll; itself at its own level, or where the copy can't be had.
  const atLevel = castAt(activity, forwardLevel ?? held ?? usedLevelOf(item, activity));
  const roll = formulaRoll(atLevel);
  return {
    toHit: attack ? toHitOf(activity) : null,
    // The attack the bonus is for, so the app can have it made here.
    attackId: attack ? activity.id : null,
    // A third d20 with advantage, which the player types in where they type their dice.
    ...(attack && elvenAccuracyOf(item, activity) && { elvenAccuracy: true }),
    // What else it's used through, such as a save or healing, so the app can have it used here.
    activity: useOf(item, activity),
    attackModes: attack ? attackModesOf(item) : null,
    ammunition: attack ? ammunitionOf(item) : null,
    save: saveOf(activity),
    // At the level held, for every app, as its plan is, or a forward's cast (since 0.62.0).
    damage: damageOf(atLevel),
    tableDamage: tableDamageOf(item, activity),
    ...(area && { attackArea: area }),
    // With the character's numbers in it, so the app can roll its dice and have it made here; at
    // the level held or a forward's cast (since 0.63.0), or the one it was last used at (since
    // 0.64.0), for every app, as it's made here.
    ...(roll && { rollFormula: { formula: roll.formula, name: activity.roll.name || null } }),
    // The checks it calls for, which the app can have the table asked for, or the player roll.
    ...(check && { check }),
    ...(spendsNoSlot(item, activity) && { consumesSlot: false }),
    // The level it's used at while its spell is held, the spell's as it was cast (since 0.61.0).
    ...(held && tablingHeldAt && { heldAt: held })
  };
}

/**
 * An activity at the level its damage and its own roll are at on the sheet, as `activityRolls` has
 * them, since 0.63.0, for the command that makes a utility's own roll: a held spell's later part at
 * the level held, as `heldLevelOf` has it; one used through a forward at the level the forward
 * casts it at, never the level held; since 0.64.0 any other utility at the level it was last used
 * at, as `usedLevelOf` has it; and one with none of these, or whose copy can't be had, as it is.
 * @param {Activity|null} activity
 * @param {Activity|null} [forward]   The forward it's used through, or null.
 * @returns {Activity|null}
 */
export function atRollLevel(activity, forward=null) {
  if ( !activity ) return null;
  const { item } = activity;
  return castAt(activity, forward ? forwardLevelOf(item, forward, activity)
    : (heldLevelOf(item, activity) ?? usedLevelOf(item, activity)));
}

/**
 * Does a chat card say what a character last did, since 0.64.0, as `usedLevelOf` reads them: dnd5e's
 * of a use, and of a rest; and since 0.65.0 Midi-QOL's of a use, whatever its type? character-sync.mjs
 * sends their sheet again as one comes or goes.
 * @param {ChatMessage} message
 * @returns {boolean}
 */
export function saysLastDone(message) {
  return ["usage", "rest"].includes(message.type) || midiCard(message);
}

/**
 * The level a utility was last used at, since 0.64.0, where its own roll reads one, as the 2014
 * Sleep's does, which throws more dice cast with a higher slot: as far above its item's own as its
 * use's chat card says, as the button on that card rolls it. Null once its character has used
 * anything else, or rested, whose card is then the newest, or once the card is deleted: such dice
 * are rolled once, as part of the use, so a level kept any longer would be wrong the next time. A
 * Wild Shape made from the app posts neither kind of card, so it doesn't end it.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {number|null}   Null too for a card that can't be read, as one may be whose item its use
 *                          used up, which dnd5e makes again from what the card stored.
 */
function usedLevelOf(item, activity) {
  if ( (activity.type !== "utility") || !readsLevel(activity) ) return null;
  try {
    // A character's token that isn't linked to them is the character too, by their id, as
    // characters.mjs's `campaignCharacterId` has it; any other's is a creature of its own.
    const whose = (item.actor.type === "character") ? "id" : "uuid";
    // The newest by its time, as dnd5e finds one, whatever order the log is in. Each is asked whose
    // it is from the newest back, and none older than theirs: a log may hold thousands. One whose
    // token is another actor's isn't asked: Foundry builds an unlinked token's creature to answer.
    const speakerOf = ({ scene, token, actor }) => game.scenes?.get(scene)?.tokens.get(token)?.actorId ?? actor;
    const card = game.messages.contents.filter(saysLastDone)
      .sort((one, other) => one.timestamp - other.timestamp)
      .findLast(message => (speakerOf(message.speaker ?? {}) === item.actor.id)
        && (message.getAssociatedActor()?.[whose] === item.actor[whose]));
    const used = card?.getAssociatedActivity();
    if ( (used?.id !== activity.id) || (used.item.id !== item.id) ) return null;
    return (finite(item.system.level) ?? 0) + (finite(card.system.scaling) ?? 0);
  } catch {
    return null;
  }
}

/**
 * The dice an activity's damage or healing throws on its own, since 0.36.0, for the app to roll and
 * send with no attack or use made, as `itemDamage`: as the module will make it up, with no attack
 * mode and no ammunition, at the spell's own level, as dnd5e's own damage configuration for its kind
 * of activity has it; and a critical hit's, where the activity allows one, as dnd5e makes one, never
 * a heal's. None for an item's own activity of another item, as a spell's copy cast from an item, an
 * item not identified yet, an activity that isn't an attack, save, damage or heal, one with no
 * damage, or one whose dice can't be planned; nor for one dnd5e or a module can't work out.
 *
 * Since 0.41.0, in a sheet built for an app that reads them (round 0.41.0 §2.2, §2.11), also
 * `choices`, the plans that differ from these at a spell slot's level above the spell's own, in one
 * of a weapon's attack modes, with one of its ammunition, or in a mode with an ammunition, each named
 * by what it picks, `{level?, attackMode?, ammunition?, normal, critical}`, left out where there would
 * be more than `MOST_ALONE_CHOICES`; and `spends`, what spending its use would spend: `"slot"`,
 * `"uses"`, `"ammunition"`, `"thrown"`. Each is left out where dnd5e or a module can't work it out,
 * so that the row rolls as it would without them, its own plan kept, and the sheet is still sent.
 *
 * Since 0.61.0, to every app, a held spell's later part's, as `heldLevelOf` has it, at the level
 * the spell was cast at, as its use is made: its own plan and each of its `choices`, none of them
 * by a slot's level, the level being the one held.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {{normal: object, critical: object|null, choices?: object[], spends?: string[]}|null}
 */
function tableDamageOf(item, activity) {
  if ( !activity || (activity.item?.id !== item.id) || (item.system?.identified === false) ) return null;
  if ( !DND5E_ACTIVITIES[activity.type] ) return null;
  const key = activity.uuid;
  if ( tabled?.has(key) ) return tabled.get(key);
  const held = heldLevelOf(item, activity);
  const scaling = (held === null) ? 0 : Math.max(0, held - (finite(item.system?.level) ?? 0));
  let rolls = null;
  try {
    rolls = alonePlanOf(activity, { scaling });
  } catch {
    rolls = null;
  }
  if ( rolls && tablingChoices ) {
    // Each asks dnd5e how the activity would be used, which a module's wrapper or odd data can make
    // throw: that one is left out, never the row's own plan or the whole sheet.
    let choices = null;
    try {
      choices = aloneChoicesOf(item, activity, rolls, held);
    } catch {
      choices = null;
    }
    let spends = null;
    try {
      spends = aloneSpendsOf(item, activity);
    } catch {
      spends = null;
    }
    rolls = { ...rolls, ...(choices && { choices }), ...(spends && { spends }) };
  }
  if ( key ) tabled?.set(key, rolls);
  return rolls;
}

/**
 * Damage on its own's plan, its dice and a critical hit's where the activity allows one, never a
 * heal's, as `previewDamage` makes them: at its own level, or a spell slot's `scaling` levels above
 * it, or since 0.61.0 a held spell's, in an attack mode, with ammunition, as dnd5e would roll it
 * there. Null for dice that can't be planned.
 * @param {Activity} activity
 * @param {object} [pick]
 * @param {number} [pick.scaling]
 * @param {string} [pick.attackMode]
 * @param {Item} [pick.ammunition]
 * @returns {{normal: object, critical: object|null}|null}
 */
function alonePlanOf(activity, { scaling=0, attackMode, ammunition }={}) {
  const { subject, config } = aloneSubject(activity, scaling);
  const options = { ...config, ...(attackMode && { attackMode }), ...(ammunition && { ammunition }) };
  const normal = previewDamage(subject, options);
  if ( !normal?.plannable ) return null;
  const process = ownDamageConfig(subject, options);
  const allowed = (activity.type !== "heal") && criticalAdditions(process, process?.rolls?.length ?? 0).allowed;
  return { normal, critical: allowed ? previewDamage(subject, { ...options, isCritical: true }) : null };
}

/**
 * Damage on its own's plans that differ from its own, since 0.41.0: at each level of the spell slots
 * dnd5e offers above the spell's own; and of a weapon's attack, in each of its modes, where it has
 * more than one, as the app picks one only then, with each of its ammunition, and in each mode with
 * each. Since 0.61.0, of a held spell's later part, none by level, as it's rolled only at the level
 * held, and each of the rest at that level. One that's the same as its own is left out, as is one
 * that fails to be worked out; and all of them where there would be more than `MOST_ALONE_CHOICES`,
 * as null.
 * @param {Item} item
 * @param {Activity} activity
 * @param {{normal: object, critical: object|null}} base
 * @param {number|null} [held]    The level a held spell's later part is used at, since 0.61.0.
 * @returns {object[]|null}
 */
function aloneChoicesOf(item, activity, base, held=null) {
  const own = JSON.stringify([base.normal, base.critical]);
  const choices = [];
  for ( const { keys, pick } of alonePicksOf(item, activity, held) ) {
    let plan = null;
    try {
      plan = alonePlanOf(activity, pick);
    } catch {
      plan = null;
    }
    if ( !plan || (JSON.stringify([plan.normal, plan.critical]) === own) ) continue;
    choices.push({ ...keys, ...plan });
    if ( choices.length > MOST_ALONE_CHOICES ) return null;
  }
  return choices;
}

/**
 * What damage on its own may be picked by, each as the app names it and as it's previewed: each
 * spell slot level above the spell's own; and of an attack, each mode, each ammunition, and each mode
 * with each ammunition. Since 0.61.0, of a held spell's later part, no level, and each of the rest
 * at the level held.
 * @param {Item} item
 * @param {Activity} activity
 * @param {number|null} [held]    The level a held spell's later part is used at (`heldLevelOf`).
 * @returns {{keys: object, pick: object}[]}
 */
function alonePicksOf(item, activity, held=null) {
  const spellLevel = finite(item.system?.level) ?? 0;
  const scaling = (held === null) ? 0 : Math.max(0, held - spellLevel);
  const levels = (held !== null) ? [] : [...new Set((eligibleSlots(activity) ?? []).map(slot => slot.level))]
    .filter(level => Number.isInteger(level) && (level > spellLevel))
    .sort((a, b) => a - b);
  const picks = levels.map(level => ({ keys: { level }, pick: { scaling: level - spellLevel } }));
  if ( activity.type !== "attack" ) return picks;
  const modes = Array.from(item.system?.attackModes ?? []).filter(mode => mode?.value).map(mode => mode.value);
  const ammunition = Array.from(item.system?.ammunitionOptions ?? [])
    .map(option => item.actor?.items?.get(option.value) ?? option.item)
    .filter(Boolean);
  const shown = (modes.length > 1) ? modes : [];
  for ( const attackMode of shown ) picks.push({ keys: { attackMode }, pick: { scaling, attackMode } });
  for ( const ammo of ammunition ) picks.push({ keys: { ammunition: ammo.id }, pick: { scaling, ammunition: ammo } });
  for ( const attackMode of shown ) {
    for ( const ammo of ammunition ) {
      picks.push({ keys: { attackMode, ammunition: ammo.id }, pick: { scaling, attackMode, ammunition: ammo } });
    }
  }
  return picks;
}

/**
 * What spending damage on its own's use would spend, since 0.41.0, in this order, each where it
 * applies: a spell slot that casting it spends; its consumption targets, its own or its item's uses,
 * a consumable's quantity, a resource; the ammunition an attack's weapon fires; and the weapon itself,
 * where it has a thrown mode and doesn't return.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {string[]}
 */
function aloneSpendsOf(item, activity) {
  const spends = [];
  if ( (slotChoice(activity)?.consumes === true) && !spendsNoSlot(item, activity) ) spends.push("slot");
  if ( Array.from(activity.consumption?.targets ?? []).length ) spends.push("uses");
  if ( activity.type === "attack" ) {
    if ( Array.from(item.system?.ammunitionOptions ?? []).length ) spends.push("ammunition");
    const thrown = Array.from(item.system?.attackModes ?? []).some(mode => String(mode?.value ?? "").startsWith("thrown"));
    if ( thrown && !item.system?.properties?.has?.("ret") ) spends.push("thrown");
  }
  return spends;
}

/**
 * Would dnd5e give this attack Elven Accuracy with advantage: its actor has the flag, and it's
 * made with an ability the flag is for, as dnd5e's attack activity decides it.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {boolean}
 */
function elvenAccuracyOf(item, activity) {
  const actor = activity.actor ?? item.actor;
  const abilities = CONFIG.DND5E.characterFlags?.elvenAccuracy?.abilities ?? [];
  return Boolean(actor?.getFlag?.("dnd5e", "elvenAccuracy")) && abilities.includes(activity.ability);
}

/**
 * What an activity is used through from the app, as `describeUse` describes it: one the app uses,
 * as `usedHere` has it; or since 0.58.0, for an app that reads them, one it may use as it is, as
 * `usedAsIs` has it at the format the app reads, marked so; none otherwise.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {object|null}
 */
function useOf(item, activity) {
  if ( usedHere(item, activity) ) return describeUse(item, activity);
  if ( tablingInFoundry && usedAsIs(item, activity, tablingInFoundry, tablingFormats()) ) {
    return describeUse(item, activity, { asIs: true });
  }
  return null;
}

/**
 * The formats of the sheet being built that say what's used from the app, as `usableHere` reads
 * them.
 * @returns {{summons: number, transforms: number}}
 */
function tablingFormats() {
  return { summons: tablingSummons, transforms: tablingTransforms };
}

/**
 * Is this an activity the app may use as it is, since 0.58.0, dnd5e's own use on the Gamemaster's
 * client with nothing chosen, its card left for the Gamemaster to finish: a summoning whose
 * creature isn't found, as `summonInPlay` has it, which dnd5e's Summon button can't find either,
 * while dnd5e offers a profile at its level; or a transformation into a set creature, one offered,
 * not by Challenge Rating, not of Wild Shape's preset, and not Midi-QOL's own, which transforms the
 * targets it's used at as it's used (dnd5e's own where Midi's Replace dnd5e activities is off). It
 * reads none of the sheet being built: the Commands ask it the same of a use. Since 0.59.0, to an app
 * that reads them, a transformation with a choice is used from the app (`usedHere`), asked first, and
 * so is never marked. Since 0.61.0, to an app that reads format 2 (`ANY_KIND`), a spell's activity
 * the app doesn't use itself, of any kind, as `marksAnyKind` has it, at the formats given; a
 * feature's still as at format 1.
 * @param {Item} item
 * @param {Activity} activity
 * @param {number} [format]   The format of uses finished in Foundry the app reads, 1 or more.
 * @param {{summons?: number, transforms?: number}} [here]   The formats that say what the app uses
 *                                                           itself, as `usableHere` reads them.
 * @returns {boolean}
 */
export function usedAsIs(item, activity, format=1, here={}) {
  if ( (format >= ANY_KIND) && (item?.type === "spell") ) return marksAnyKind(item, activity, here);
  if ( !AS_IS_KINDS.has(activity?.type) ) return false;
  if ( activity.type === "summon" ) return !summonInPlay(activity) && (availableProfiles(activity).length > 0);
  return (activity.transform?.mode === "") && (activity.transform?.preset !== "wildshape") && !isMidiActivity(activity)
    && (availableProfiles(activity).length === 1);
}

/**
 * Is this a spell's activity of any kind the app may use as it is, since 0.61.0, at format 2
 * (`ANY_KIND`): one its player sees and may use, but doesn't use from the app, as `usableHere` has
 * it at the formats given. Read by its structure, never by a list of kinds, so that another module's
 * kind is marked as dnd5e's are: never an attack, a forward or a Cast (`NOT_AS_IS`), nor Midi-QOL's
 * own transformation by Challenge Rating, which waits for a creature while the Commands hold Midi's
 * queue, and so stays in Foundry.
 * @param {Item} item
 * @param {Activity} activity
 * @param {{summons?: number, transforms?: number}} here
 * @returns {boolean}
 */
function marksAnyKind(item, activity, here) {
  if ( !shownActivity(activity) || (activity.canUse === false) ) return false;
  if ( NOT_AS_IS.has(activity.type) ) return false;
  if ( isMidiActivity(activity) && (activity.type === "transform")
    && (activity.transform?.mode === "cr") ) return false;
  return !usableHere(item, activity, here);
}

/**
 * Is this an activity a player can use from the app, other than an attack, as `usableHere` has it
 * at the formats of the sheet being built?
 * @param {Item} item
 * @param {Activity} activity
 * @returns {boolean}
 */
function usedHere(item, activity) {
  return usableHere(item, activity, tablingFormats());
}

/**
 * Is this an activity a player can use from the app, other than an attack: a saving throw, damage,
 * healing, an effect, a check that's made here, as `checkUsable` has it, or an enchantment that
 * is, as `enchantInPlay` has it; or since 0.54.0, to an app that reads them, a summoning, as
 * `summonInPlay` has it; or since 0.59.0, to an app that reads them, a transformation with a choice,
 * as `transformInPlay` has it, its player choosing the creature on a character's own sheet? Since
 * 0.61.0 at the formats given, so that the Commands ask it the same of a use the sheet asked it of.
 * @param {Item} item
 * @param {Activity} activity
 * @param {object} [formats]
 * @param {number} [formats.summons]      The format of the summon activities the app may cast, 0
 *                                        for none.
 * @param {number} [formats.transforms]   The format of the transformations with a choice the app may
 *                                        cast, 0 for none, 2 or more where its player chooses the
 *                                        creature.
 * @returns {boolean}
 */
function usableHere(item, activity, { summons=0, transforms=0 }={}) {
  if ( activity?.type === "summon" ) return (summons >= 1) && summonInPlay(activity);
  if ( activity?.type === "transform" ) {
    return (transforms >= 1) && transformInPlay(activity, { choosable: transforms >= CHOOSE_TRANSFORM });
  }
  if ( !USES.has(activity?.type) ) return false;
  if ( activity.type === "enchant" ) return enchantInPlay(activity);
  return (activity.type !== "check") || checkUsable(item, activity);
}

/**
 * One of an item's activities, as an item with more than one lists it: its id, its name, such as
 * "Bonus Hex Damage", or else its kind's, such as "Attack", its kind, and what it does.
 * @param {Item} item
 * @param {Activity} activity
 * @param {SheetTexts} [texts]    Collects the descriptions it refers to.
 * @returns {object}
 */
function activityEntry(item, activity, texts) {
  return {
    id: activity.id,
    name: activityName(activity),
    type: activity.type,
    ...describeActivity(item, activity, texts)
  };
}

/**
 * An activity's name, such as "Bonus Hex Damage", or else its kind's as dnd5e names it, such as
 * "Attack": since 0.55.0 dnd5e's own word even where Midi-QOL's Activity Prefix titles the kind
 * "Midi Attack", by the title Midi keeps beside its own (`metadata.dnd5eTitle`). A Cast activity
 * is named for its spell.
 * @param {Activity} activity
 * @returns {string}
 */
export function activityName(activity) {
  return ownActivityName(activity) || localize(activity.metadata?.dnd5eTitle ?? activity.metadata?.title)
    || activity.type;
}

/**
 * An activity's name of its own, since 0.55.0: null where there's no activity, or where it's named
 * only by its kind, as dnd5e names one it stores no name for (base-activity.mjs), by its kind's
 * title, Midi-QOL's or dnd5e's. A name stored on the item is its own, whatever it says, one typed
 * by hand as "Midi Use" and dnd5e's 2014 "Cast" among them; but a free casting's that dnd5e built
 * from Midi's title is given dnd5e's in its place, as `freeCastingName` has it. An unnamed Cast,
 * named for its spell, keeps that name.
 * @param {Activity} [activity]
 * @returns {string|null}
 */
export function ownActivityName(activity) {
  if ( !activity ) return null;
  const stored = activity._source?.name;
  if ( (typeof stored === "string") && stored.trim() ) return freeCastingName(activity) ?? (activity.name || stored);
  const titles = [activity.metadata?.title, activity.metadata?.dnd5eTitle].filter(Boolean).map(localize);
  if ( !activity.name || titles.includes(activity.name) ) return null;
  return activity.name;
}

/**
 * A free casting's stored name as dnd5e would have built it without Midi-QOL's Activity Prefix,
 * since 0.55.0: dnd5e's spell-config advancement names a forward for each activity that spends a
 * slot by that activity's name, or its kind's title, and " (free casting)", and a forward of a
 * forward by that one's name and the same again; so that with Midi's prefix on, the stored name
 * reads "Midi Use (free casting)". Where the name is the title Midi gives the activity at the end
 * of its chain (`forwardTarget`) followed by one or more of that suffix, the title is put back as
 * dnd5e's: "Use (free casting) (free casting)". Null for any other name, any other activity, and
 * while Midi's title and dnd5e's are one, as without Midi or with its prefix off.
 * @param {Activity} activity
 * @returns {string|null}
 */
function freeCastingName(activity) {
  const stored = activity._source?.name;
  if ( (activity.type !== "forward") || (typeof stored !== "string") ) return null;
  const root = forwardTarget(activity);
  const title = localize(root?.metadata?.title);
  const dnd5eTitle = localize(root?.metadata?.dnd5eTitle);
  if ( !title || !dnd5eTitle || (title === dnd5eTitle) || !stored.startsWith(title) ) return null;
  const suffix = ` (${localize("DND5E.ADVANCEMENT.SPELLCONFIG.FreeCasting").toLowerCase()})`;
  const rest = stored.slice(title.length);
  const times = rest.length / suffix.length;
  if ( !rest || !Number.isInteger(times) || (rest !== suffix.repeat(times)) ) return null;
  return `${dnd5eTitle}${rest}`;
}

/**
 * The kind of action an activity is activated with, such as "action", "bonus" or "reaction", as the
 * Actions tab heads its sections, where it takes just one of them; null for any other, such as two
 * actions, a Legendary Action that costs two, or a minute. Midi-QOL's kinds of reaction are
 * reactions.
 * @param {Activity} [activity]
 * @returns {string|null}
 */
export function activationTypeOf(activity) {
  const { type, value } = activity?.activation ?? {};
  const kind = REACTIONS.has(type) ? "reaction" : type;
  if ( !ACTION_KINDS.includes(kind) ) return null;
  return ([undefined, null, ""].includes(value) || (Number(value) === 1)) ? kind : null;
}

/**
 * Are an item's own labels, such as its activation and range, this activity's? dnd5e gives an
 * item the labels of its first activity with an activation that can be used, and a spell has its
 * own, its first activity's.
 * @param {Item} item
 * @param {Activity} [activity]
 * @returns {boolean}
 */
export function ownLabels(item, activity) {
  if ( !activity ) return true;
  if ( item.type === "spell" ) return activity.id === visibleActivities(item)[0]?.id;
  const labelled = Array.from(item.system?.activities ?? [])
    .find(other => other.activation?.type && (other.canUse !== false));
  return activity.id === labelled?.id;
}

/**
 * An activity's uses, or for a Cast activity, those casting its spell spends, such as the item's
 * charges, as dnd5e's sheet shows them by the spell; for a forward, those it spends, such as a
 * spell's own once a day. Since 0.29.0 an activity's own say they're its, and whether its player
 * may spend them directly, as `countedUses` has it; those a Cast or forward spends say neither,
 * being another counter's, shown by it.
 * @param {Item} item
 * @param {Activity} [activity]
 * @returns {{value: number, max: number, recovery: string|null, counter?: object, spendable?: true}|null}
 */
export function activityUses(item, activity) {
  if ( !activity ) return null;
  const cost = (activity.type === "cast") ? castCost(item, activity)
    : (activity.type === "forward") ? forwardCost(item, activity) : null;
  return cost?.uses || countedUses(limitedUses(activity.uses, activity.labels), { item, activity });
}

/* -------------------------------------------- */

/**
 * The spell a Cast activity casts, as dnd5e keeps a copy of it on the actor, and the activity of
 * that spell casting it from the item uses: the spell's first its player can see, as dnd5e would
 * use it. Nothing while the item can't cast it, such as one that needs attuning and isn't, or
 * dnd5e hasn't made the spell's copy yet.
 * @param {Activity} cast
 * @returns {{spell: Item, lead: Activity}|null}
 */
export function castSpellOf(cast) {
  if ( (cast?.type !== "cast") || !cast.canUse ) return null;
  const spell = cast.cachedSpell;
  const [lead] = spell ? visibleActivities(spell) : [];
  return lead ? { spell, lead } : null;
}

/**
 * What a Cast activity rolls, or is used through: its spell's, as the spell's own activity has
 * them, but by the Cast activity's id, through which the app has it cast from the item; and how
 * it's cast: the level it's cast at, whether it takes concentration, and how many of the item's
 * uses it spends, and whether there are that many left, and the levels it may be cast at above
 * that, where it may; and, given the sheet's descriptions, the spell's, the same the Spells tab
 * refers to for its copy. How many more it targets for each level higher is as many as its copy
 * targets for each level above the one it's cast at.
 *
 * Wherever dnd5e keeps a copy of the spell, its id, by which the Spells tab lists it under the item,
 * goes with it, even while the item can't cast it or it rolls nothing here, so that the app can
 * show the spell's details.
 * @param {Item} item
 * @param {Activity} cast
 * @param {SheetTexts} [texts]    Collects the spell's description.
 * @returns {object}
 */
function castRolls(item, cast, texts) {
  const copy = cast.cachedSpell?.id ? { spellId: cast.cachedSpell.id } : {};
  const found = castSpellOf(cast);
  if ( !found ) return { ...NO_ROLLS, damage: [], ...copy };
  const { spell, lead } = found;
  // Cast from the item, a spell's activity spends the item's uses, not a slot. Since 0.59.0 one that
  // needs its player's creature, Midi-QOL's own transformation by Challenge Rating, stays Foundry's:
  // a Cast's player chooses none.
  const { consumesSlot, heldAt, ...rolls } = activityRolls(spell, lead);
  if ( needsCreature(rolls.activity) ) rolls.activity = null;
  if ( !rollsAnything(rolls) ) return { ...NO_ROLLS, damage: [], ...copy };
  const cost = castCost(item, cast);
  const levels = castLevels(item, cast, found);
  return {
    ...rolls,
    attackId: rolls.attackId && cast.id,
    // Its damage on its own would be the copy's: cast it from the item, as its slot and charges are.
    tableDamage: null,
    // What it spends is the Cast activity's, of the item, never the spell's copy's. Since 0.58.0 a
    // summoning cast from an item asks how many only, and since 0.59.0 a transformation its profile
    // only: its player chooses no creature.
    activity: rolls.activity && withSpends({ ...rolls.activity, id: cast.id, ...unchosen(rolls.activity) },
      (lead.consumption?.spellSlot === false) ? [] : spendsOf(item, cast)),
    ...copy,
    cast: {
      level: Math.max(finite(spell.system?.level) ?? 0, finite(cast.spell?.level) ?? 0),
      concentration: (spell.system?.properties?.has?.("concentration") ?? false)
        || (lead.duration?.concentration === true),
      charges: cost?.amount ?? null,
      short: cost?.short ?? false,
      ...(levels && { levels }),
      // A spell cast from the item opens to the spell's description.
      ...(texts && { text: texts.add({ html: spell.system?.description?.value, relativeTo: spell }) })
    }
  };
}

/**
 * A use's summon block without `choosable`, since 0.58.0, for a use made through another activity, as
 * a Cast is: its player chooses no creature there; and since 0.59.0 its transform block so too.
 * Nothing for a use with neither.
 * @param {object} use   As `describeUse` has it.
 * @returns {{summon?: object, transform?: object}}
 */
function unchosen(use) {
  const without = block => {
    const { choosable, ...rest } = block;
    return rest;
  };
  return {
    ...(use?.summon?.choosable && { summon: without(use.summon) }),
    ...(use?.transform?.choosable && { transform: without(use.transform) })
  };
}

/**
 * Does a use need its player's creature to be made, since 0.59.0: Midi-QOL's own transformation by
 * Challenge Rating, which Midi transforms its targets into as it's cast, its player choosing it
 * (`choosable` and `atOnce`)? Made through another activity, as a Cast is, it can't be: no creature
 * is chosen there.
 * @param {object|null} use   As `describeUse` has it.
 * @returns {boolean}
 */
function needsCreature(use) {
  return Boolean(use?.transform?.atOnce && use.transform.choosable);
}

/**
 * The levels a spell can be cast at from an item, each with what it costs, as `castCost` has it:
 * the level it's cast at first, then each higher one its Cast activity offers, as `offeredLevels`
 * has them, but for those it costs more of the item's uses to cast at than the item ever has, such
 * as a 2014 wand's eighth and ninth with seven charges. Null where there are fewer than two, or
 * they can't be worked out.
 * @param {Item} item
 * @param {Activity} cast
 * @param {{spell: Item, lead: Activity}} found   The spell's copy, and its activity cast.
 * @returns {{level: number, charges: number|null, short: boolean}[]|null}
 */
function castLevels(item, cast, found) {
  try {
    const offered = offeredLevels(cast, found);
    const levels = offered.flatMap(level => {
      const cost = castCost(item, cast, level);
      if ( (level > offered[0]) && cost?.never ) return [];
      return [{ level, charges: cost?.amount ?? null, short: cost?.short ?? false }];
    });
    return (levels.length > 1) ? levels : null;
  } catch {
    return null;
  }
}

/**
 * The levels a spell can be cast at from an item, as dnd5e's usage dialog offers them for its Cast
 * activity: from the level the Cast activity casts it at, never below the spell's own, up to as
 * many levels as its scaling allows, the most it allows worked out from the item's numbers, such as
 * a wand's `min(@item.uses.value, 3)` from its charges left, or otherwise up to 9th; none for a
 * spell that's cast at one level, such as a cantrip, or from a Cast activity that doesn't scale.
 * @param {Activity} cast
 * @param {{spell: Item, lead: Activity}} found   The spell's copy, and its activity used.
 * @returns {number[]}   In order, lowest first.
 */
export function offeredLevels(cast, found) {
  if ( !found || (found.lead.requiresSpellSlot !== true) ) return [];
  const scaling = cast.consumption?.scaling;
  if ( scaling?.allowed !== true ) return [];
  const base = finite(found.spell.system?.level) ?? 0;
  const lowest = Math.max(finite(cast.spell?.level) ?? base, base);
  const highest = Math.min(scaling.max
    ? lowest + simplifyBonus(scaling.max, cast.getRollData?.({ deterministic: true }) ?? {}) - 1
    : 9, 9);
  const levels = [];
  for ( let level = lowest; level <= highest; level++ ) levels.push(level);
  return levels;
}

/**
 * The highest spell level, as dnd5e keeps a spell-slot target's level within its spell levels.
 * @type {number}
 */
const HIGHEST_SLOT = 9;

/**
 * The spell levels an activity of anything but a spell spends a slot at, since 0.59.0, as dnd5e's
 * usage dialog reaches them (activity-usage-dialog.mjs's "Scaling Value"), each with the use's
 * `scaling` that spends it: its one spell-slot target's level at no scaling; and where its activity
 * allows scaling, the target scales by the slot's level ("Slot Level") and the item isn't a scroll
 * at a fixed level, each step on up to its most, `consumption.scaling.max` worked out from the
 * item's numbers, or on to the 9th, as `consumeSpellSlots` works out the level (`resolveLevel`),
 * held to the 1st to the 9th. The first step of each level is kept, lowest first. An item at a fixed
 * level, as a scroll written above its spell's own, has its one step at the level dnd5e spends: the
 * target's level raised as dnd5e raises it once it's used (`fixedScaling`), whatever its activity
 * allows, its `scaling` still 0, as no other is chosen for it. Null for a spell, a Cast or a forward,
 * for an activity with no spell-slot target or more than one, and where a level can't be worked
 * out, as of a formula that throws dice.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {{level: number, scaling: number}[]|null}
 */
export function slotSteps(item, activity) {
  if ( (item?.type === "spell") || !activity || ["cast", "forward"].includes(activity.type) ) return null;
  const targets = Array.from(activity.consumption?.targets ?? []).filter(target => target.type === "spellSlots");
  if ( targets.length !== 1 ) return null;
  const [target] = targets;
  const scaling = activity.consumption?.scaling;
  const scales = (scaling?.allowed === true) && (target.scaling?.mode === "level") && !item.getFlag?.("dnd5e", "spellLevel");
  // As the dialog offers it: steps to its most, none above the first where that's 1 or less; past
  // the 9th, every step holds there, so the 9th's is the last kept.
  const most = scales ? (scaling.max ? simplifyBonus(scaling.max, activity.getRollData?.({ deterministic: true }) ?? {}) : Infinity) : 1;
  const last = (most > 1) ? Math.min(most - 1, HIGHEST_SLOT - 1) : 0;
  const fixed = fixedScaling(item);
  const steps = new Map();
  try {
    for ( let step = 0; step <= last; step++ ) {
      const level = target.resolveLevel({ config: { scaling: step + fixed } });
      if ( !Number.isInteger(level) ) return null;
      const held = Math.clamp(level, 1, HIGHEST_SLOT);
      if ( !steps.has(held) ) steps.set(held, step);
    }
  } catch {
    return null;
  }
  return [...steps].map(([level, step]) => ({ level, scaling: step })).sort((a, b) => a.level - b.level);
}

/**
 * How far dnd5e scales the use of an item at a fixed spell level, as a scroll written above its
 * spell's own (`flags.dnd5e.spellLevel`, its `value` and its spell's `base`), once it's used and
 * before it spends anything, as `_prepareUsageScaling` scales it: by its level above its spell's,
 * none below; 0 for any other item, and for a flag whose levels aren't numbers, which dnd5e scales
 * by nothing. Since 0.59.0.
 * @param {Item} item
 * @returns {number}
 */
function fixedScaling(item) {
  const fixed = item.getFlag?.("dnd5e", "spellLevel");
  return fixed ? Math.max(0, finite(fixed.value - fixed.base) ?? 0) : 0;
}

/**
 * The spell slot an activity of anything but a spell spends, as the sheet names it since 0.59.0
 * (`spellSlot`), for an app that reads it: the level it spends at with no scaling chosen, how many,
 * a whole number, 1 or more, and where it may spend more than one level, as `slotSteps` has them,
 * those levels. Of an item at a fixed level, as a scroll's, the level and how many dnd5e spends once
 * it raises its use (`fixedScaling`): its target's level raised where that scales by the slot's
 * level, or how many where by amount. Null where `slotSteps` has none, and for a cost that's a
 * formula, or below 1, as a slot given back is, such as Font of Magic's Regain Spell Slot.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {{level: number, amount: number, levels?: number[]}|null}
 */
export function spentSlotOf(item, activity) {
  const steps = slotSteps(item, activity);
  if ( !steps ) return null;
  const target = Array.from(activity.consumption.targets).find(each => each.type === "spellSlots");
  const amount = scaledCost(target, fixedScaling(item));
  if ( (amount === null) || (amount < 1) ) return null;
  const own = steps.find(step => step.scaling === 0);
  return {
    level: own.level,
    amount,
    ...((steps.length > 1) && { levels: steps.map(step => step.level) })
  };
}

/**
 * The spell slot an activity of anything but a spell gives back, as Font of Magic's Regain Spell Slot
 * gives one for Sorcery Points, as the sheet names it since 0.61.0 (`slotBack`) for an app that
 * reads `featureSlots` 2: the levels it may give back, as `slotSteps` has them, those the character
 * has slots of, lowest first; and where its activity spends one other thing, what that costs at
 * each level, `costs`, as `stepCost` works it out, left out where every level costs the same whole
 * number. Null where `slotSteps` has none, for a spell-slot target that gives nothing back or whose
 * value is a formula, and where the character has slots of none of its levels. The levels are those
 * a use from the app may give it back at, as `command-uses.mjs` takes them.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {{levels: number[], costs?: (number|null)[]}|null}
 */
export function slotBackOf(item, activity) {
  const steps = slotSteps(item, activity);
  if ( !steps ) return null;
  const targets = Array.from(activity.consumption.targets);
  const amount = scaledCost(targets.find(each => each.type === "spellSlots"), fixedScaling(item));
  if ( (amount === null) || (amount >= 0) ) return null;
  const pools = item.actor?.system?.spells ?? {};
  const kept = steps.filter(step => Number(pools[`spell${step.level}`]?.max) > 0);
  if ( !kept.length ) return null;
  const others = targets.filter(each => each.type !== "spellSlots");
  const costs = (others.length === 1)
    ? kept.map(step => stepCost(item, activity, targets.indexOf(others[0]), step.scaling))
    : null;
  const same = costs?.every(cost => Number.isInteger(cost) && (cost === costs[0]));
  return { levels: kept.map(step => step.level), ...(costs && !same && { costs }) };
}

/**
 * What an activity's consumption target costs at a step of its scaling, as dnd5e works it out once
 * the activity is used at that step: on a copy of its item scaled to it, as `_prepareUsageScaling`
 * scales the use (raised as `fixedScaling` raises it), its numbers the copy's, as `@scaling`; a whole
 * number, or null for one that throws dice, isn't a whole number, or can't be worked out. Since
 * 0.61.0.
 * @param {Item} item
 * @param {Activity} activity
 * @param {number} index     The target's place among the activity's consumption targets.
 * @param {number} scaling   The step.
 * @returns {number|null}
 */
function stepCost(item, activity, index, scaling) {
  const at = scaling + fixedScaling(item);
  try {
    const scaled = item.clone({ "flags.dnd5e.scaling": at }, { keepId: true });
    const target = Array.from(scaled.system.activities.get(activity.id).consumption.targets)[index];
    const roll = target.resolveCost({ config: { scaling: at }, evaluate: false });
    if ( !roll.isDeterministic ) return null;
    const total = roll.evaluateSync().total;
    return Number.isInteger(total) ? total : null;
  } catch {
    return null;
  }
}

/**
 * A formula of the item's numbers as a number, as dnd5e's `simplifyBonus` works it out: 0 for one
 * that throws dice, can't be read, or comes to anything but a finite number.
 * @param {string|number} bonus
 * @param {object} [data]   The roll data its numbers come from.
 * @returns {number}
 */
function simplifyBonus(bonus, data={}) {
  if ( !bonus ) return 0;
  if ( (typeof bonus === "number") || ((String(bonus).trim() !== "") && Number.isFinite(Number(bonus))) ) {
    return finite(Number(bonus)) ?? 0;
  }
  try {
    const roll = new foundry.dice.Roll(String(bonus), data);
    return roll.isDeterministic ? (finite(roll.evaluateSync().total) ?? 0) : 0;
  } catch {
    return 0;
  }
}

/**
 * How long what an activity does lasts, as dnd5e labels it, such as "1 Minute", or "Concentration,
 * up to 1 minute" for one that takes it; for a Cast, as its spell's copy has it, as the Spells tab
 * shows the spell. Null for one that's instantaneous, or has no duration.
 * @param {Activity} activity
 * @returns {string|null}
 */
function durationOf(activity) {
  const copy = (activity.type === "cast") ? activity.cachedSpell : null;
  const units = copy ? copy.system?.duration?.units : activity.duration?.units;
  if ( units === "inst" ) return null;
  const labels = (copy ? copy.labels : activity.labels) ?? {};
  return labels.concentrationDuration || labels.duration || null;
}

/**
 * What casting a spell from an item spends, as its Cast activity has it: so many of the item's
 * uses, or another item's, or the activity's own; the first of them, and those uses, whether any of
 * them hasn't that many left, and whether any of them never has that many. A spell cast above its
 * own level spends more, where its cost scales with the level, as dnd5e scales it. Nothing where it
 * spends no uses, only a number that's a formula, or where its spell's activity spends nothing, as
 * one used after the spell is cast does, for which dnd5e spends nothing of the item's either.
 * @param {Item} item
 * @param {Activity} cast
 * @param {number} [level]   The level it's cast at; by default, the Cast activity's own.
 * @returns {{amount: number, uses: {value: number, max: number, recovery: string|null},
 *   short: boolean, never: boolean}|null}
 */
function castCost(item, cast, level) {
  const found = castSpellOf(cast);
  if ( !found || (found.lead.consumption?.spellSlot === false) ) return null;
  const base = finite(found.spell.system?.level) ?? 0;
  // dnd5e casts a leveled spell from the item at its Cast activity's level, or the one chosen, and
  // scales its cost by how far above the spell's own that is.
  const above = (base > 0) ? Math.max((level ?? finite(cast.spell?.level) ?? base) - base, 0) : 0;
  return usesCost(item, cast, above);
}

/**
 * What using an activity spends of uses, as its consumption targets have it: so many of the item's
 * uses, or another item's, or the activity's own; the first of them, and those uses, whether any of
 * them hasn't that many left, and whether any of them never has that many. Each cost is scaled by
 * amount for a spell cast so many levels higher, as dnd5e's resolveCost scales it. Nothing where it
 * spends no uses, or only a number that's a formula.
 * @param {Item} item
 * @param {Activity} activity
 * @param {number} [above]   How many levels above its own a spell is cast at.
 * @returns {{amount: number, uses: {value: number, max: number, recovery: string|null},
 *   short: boolean, never: boolean}|null}
 */
function usesCost(item, activity, above=0) {
  const costs = consumedBy(item, activity, above).flatMap(({ amount, uses }) => {
    if ( uses === undefined ) return [];
    return ((amount !== null) && (amount > 0) && uses) ? [{ amount, uses }] : [];
  });
  if ( !costs.length ) return null;
  return {
    ...costs[0],
    short: costs.some(({ amount, uses }) => uses.value < amount),
    never: costs.some(({ amount, uses }) => uses.max < amount)
  };
}

/**
 * What an activity's consumption targets spend, each as its counter, as the sheet names counters:
 * the uses of the item, or of another it names, `{item}`, with that item, `source`; the activity's
 * own, `{item, activity}`; or since 0.29.0 one of the old-style resources, `{resource}`, as an
 * attribute target of its value, which has no `uses` here. Each with how much it spends, scaled for
 * a spell cast so many levels higher, as `scaledCost` has it, null for a formula. Other kinds of
 * target are left out.
 * @param {Item} item
 * @param {Activity} activity
 * @param {number} [above]   How many levels above its own a spell is cast at.
 * @returns {{counter: object, amount: number|null, source?: Item|null,
 *   uses?: {value: number, max: number, recovery: string|null}|null}[]}
 */
function consumedBy(item, activity, above=0) {
  return Array.from(activity.consumption?.targets ?? []).flatMap(target => {
    const amount = scaledCost(target, above);
    if ( target.type === "itemUses" ) {
      const source = (target.target ? item.actor?.items?.get(target.target) : item) ?? null;
      const uses = limitedUses(source?.system?.uses, source?.labels);
      return [{ counter: { item: target.target || item.id }, amount, source, uses }];
    }
    if ( target.type === "activityUses" ) {
      const uses = limitedUses(activity.uses, activity.labels);
      return [{ counter: { item: item.id, activity: activity.id }, amount, source: item, uses }];
    }
    const resource = (target.type === "attribute") ? /^resources\.(\w+)\.value$/.exec(target.target ?? "")?.[1] : null;
    return RESOURCES.includes(resource) ? [{ counter: { resource }, amount }] : [];
  });
}

/**
 * What using an activity spends, as the sheet tells the app since 0.29.0: each counter it spends,
 * as `consumedBy` finds them, with how much, null for a formula, at the level it's cast at now;
 * never an item's not identified yet, which keeps its uses to itself.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {{counter: object, amount: number|null}[]}
 */
function spendsOf(item, activity) {
  return consumedBy(item, activity)
    // A resource has no item; another item gone, or not identified, is left out.
    .filter(({ source }) => (source === undefined) || (Boolean(source) && (source.system?.identified !== false)))
    .map(({ counter, amount }) => ({ counter, amount }));
}

/**
 * An activity as the app is told it, with what it spends, `spends`, where it spends anything.
 * @param {object} described   As `describeUse` has it.
 * @param {{counter: object, amount: number|null}[]} spends
 * @returns {object}
 */
function withSpends(described, spends) {
  const shown = { ...described };
  delete shown.spends;
  if ( spends.length ) shown.spends = spends;
  return shown;
}

/**
 * How much a consumption target spends, as a whole number, its scaling by amount for a spell cast
 * that many levels higher added, as dnd5e's resolveCost adds it; null for a formula.
 * @param {object} target
 * @param {number} above
 * @returns {number|null}
 */
function scaledCost(target, above) {
  const amount = Number(target.value);
  if ( !Number.isInteger(amount) ) return null;
  if ( !above || (target.scaling?.mode !== "amount") ) return amount;
  const formula = target.scaling.formula;
  if ( !formula ) return amount + ((amount > 0) ? above : 0);
  const step = Number(formula);
  return Number.isInteger(step) ? amount + (step * above) : null;
}

/**
 * Does anything roll, or is anything used through, as `activityRolls` tells it?
 * @param {object} rolls
 * @returns {boolean}
 */
function rollsAnything(rolls) {
  return (rolls.toHit !== null) || Boolean(rolls.attackId || rolls.activity || rolls.save || rolls.damage?.length);
}

/**
 * Is this one of a spell's activities that's used without spending a spell slot: one that never
 * spends any, as `neverSpendsSlot` has it; or since 0.61.0, while its character concentrates on its
 * spell, any of its activities after the first, as `heldLevelOf` has it.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {boolean}
 */
function spendsNoSlot(item, activity) {
  return neverSpendsSlot(item, activity) || (heldLevelOf(item, activity) !== null);
}

/**
 * Is this one of a spell's activities that never spends a spell slot, whether the spell is held or
 * not, as one used after the spell is cast, such as Spirit Guardians' save each turn? dnd5e still
 * asks the level it's used at, which its damage may scale with. Of the copy of a spell an item
 * casts, a cantrip's too: it spends none of the item's uses either. A forward, such as a spell's
 * free casting, spends what the forward spends instead, never a slot; a Cast casts the copy of a
 * spell dnd5e keeps for it, spending none; and a check called for once the spell is cast, as
 * `freeCheck` has it, spends none.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {boolean}
 */
export function neverSpendsSlot(item, activity) {
  if ( item.type !== "spell" ) return false;
  if ( ["forward", "cast"].includes(activity.type) || freeCheck(item, activity) ) return true;
  if ( activity.consumption?.spellSlot !== false ) return false;
  return ((finite(item.system?.level) ?? 0) > 0) || castCopy(item);
}

/**
 * The level a held spell's later part is used at, since 0.61.0: while its character concentrates on
 * a leveled spell, each of its activities after the first the sheet lists, as `visibleActivities`
 * has them, is used at the level the spell was cast at, as `spellHeldAt` has it, spending no slot
 * and beginning nothing, as Moonbeam's damage each turn or a summoning's save while its creatures
 * fight. Null for a cantrip, a spell's copy an item casts, the first activity, or a spell not held.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {number|null}
 */
export function heldLevelOf(item, activity) {
  if ( (item?.type !== "spell") || (visibleActivities(item)[0]?.id === activity?.id) ) return null;
  return spellHeldAt(item)?.level ?? null;
}

/**
 * What the sheet's `concentration` says of a held spell, since 0.63.0, to an app that reads it
 * (`HELD_LEVEL`): the level it was cast at, as `spellHeldAt` has it, left out where that isn't
 * known, for the app to ask; and the ids of its activities after the first that are free only
 * because it's held, such as Wall of Fire's Create Ring, another way to cast it, not of those that
 * never spend a slot, as `neverSpendsSlot` has them: held, the sheet sends the two alike, and
 * nothing else on it tells them apart. Null for an app that doesn't read it, and for anything but a
 * leveled spell of the character's own, held.
 * @param {Item} item
 * @returns {{level?: number, spendsSlot: string[]}|null}
 */
export function heldSpellOf(item) {
  const held = (tablingHeldAt >= HELD_LEVEL) ? spellHeldAt(item) : null;
  if ( !held ) return null;
  const later = visibleActivities(item).slice(1);
  return {
    ...(held.known && { level: held.level }),
    spendsSlot: later.filter(activity => !neverSpendsSlot(item, activity)).map(({ id }) => id)
  };
}

/**
 * The level a spell its character concentrates on was cast at: the spell's own level and the
 * casting's scaling, as `castScalingOf` has it; and whether that's `known`. Where nothing says the
 * scaling it isn't, and the level is the spell's own, at which its later parts are used, though it
 * may have been cast higher. Read from the concentration alone, never a list of spells; null for a
 * cantrip, a spell's copy an item casts, anything but a spell, or one not held.
 * @param {Item} item
 * @returns {{level: number, known: boolean}|null}
 */
function spellHeldAt(item) {
  if ( (item?.type !== "spell") || castCopy(item) ) return null;
  const level = finite(item.system?.level) ?? 0;
  if ( level < 1 ) return null;
  const itemOf = effect => effect.getFlag?.("dnd5e", "item") ?? effect.flags?.dnd5e?.item;
  const held = Array.from(item.actor?.concentration?.effects ?? []).find(effect => itemOf(effect)?.id === item.id);
  if ( !held ) return null;
  const scaling = castScalingOf(held);
  return { level: level + Math.max(0, scaling ?? 0), known: scaling !== null };
}

/**
 * How much higher than its own level a held spell was cast, since 0.61.0: as dnd5e notes it on the
 * concentration effect, `false` for a spell that can't be cast higher; where the effect has none,
 * as Midi-QOL begins one, as the card of its casting has it, the newest message that names the
 * effect, as dnd5e and Midi-QOL name it, which has none at the spell's own level. Null where
 * nothing says it: under Midi-QOL until its card names the effect and once that card is deleted,
 * each of which has the sheet built again (character-sync.mjs), or for a concentration begun by
 * hand that notes none.
 * @param {ActiveEffect} effect
 * @returns {number|null}
 */
function castScalingOf(effect) {
  const noted = effect.getFlag?.("dnd5e", "scaling") ?? effect.flags?.dnd5e?.scaling;
  if ( noted === false ) return 0;
  if ( finite(noted) !== null ) return noted;
  const card = game.messages?.contents?.findLast(message => message.system?.concentration === effect.id);
  return card ? (finite(card.system.scaling) ?? 0) : null;
}

/**
 * Is this a leveled spell's check called for once it's cast, as `followUpCheck` has it, such as the
 * 2014 Silent Image's check to see through the illusion? It doesn't cast the spell, so it's used
 * without spending a slot, as a Foundry player would use it, unticking the slot dnd5e's dialog
 * would otherwise spend, at the level chosen there.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {boolean}
 */
export function freeCheck(item, activity) {
  return ((finite(item?.system?.level) ?? 0) > 0) && followUpCheck(item, activity);
}

/* -------------------------------------------- */
/*  Checks                                      */
/* -------------------------------------------- */

/**
 * Are check activities made here: under a dnd5e whose card for one this module posts and rolls from?
 * @returns {boolean}
 */
export function checksOffered() {
  return dnd5eTried();
}

/**
 * Is a check activity one a player can use from the app: not one that scales, whose DC is worked out
 * from the level it's used at, or which an item lets be used at a level chosen, such as the Hat of
 * Many Spells' check, which are left to Foundry.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {boolean}
 */
export function checkUsable(item, activity) {
  if ( !checksOffered() ) return false;
  if ( /@scaling\b/.test(String(activity.check?.dc?.formula ?? "")) ) return false;
  return (item.type === "spell") || (activity.consumption?.scaling?.allowed !== true);
}

/**
 * The checks a check activity calls for, as dnd5e's card for it offers them, a button each: one
 * of each skill or tool it names, or of the tool a tool item is, made with the ability dnd5e makes
 * it with; or else an ability check of the ability it names. A key that's neither a skill nor a
 * tool is an ability check, as dnd5e's card makes it. Each kind of check once, as a description's
 * checks are: since 0.52.0 on an ability the campaign's app is sent checks on, whole or not at
 * all, none where one is on another (`checkOptions`). A tool item's check of its own tool adds
 * the item's bonus, as the card's button does; one whose bonus throws dice, which the app can't
 * add, is left out. Since 0.65.0 each has the activity's own bonus too, which dnd5e 6 lets it give,
 * and none is offered of an activity whose button dnd5e 6 keeps to the Gamemaster. With its DC, and
 * whether the character makes it: not a spell's, whose target makes it, such as Maze's. Null for a
 * check activity not used here, or one with no check the app can roll, such as one that names none.
 * @param {Item} item
 * @param {Activity} activity
 * @param {object} [options]
 * @param {boolean} [options.anyAbility]   Does the campaign's app read checks on any ability?
 * @returns {{checks: {type: string, ability: string, key?: string, bonus?: number}[], dc: number|null,
 *   own: boolean}|null}
 */
export function checkOf(item, activity, { anyAbility=false }={}) {
  if ( (activity?.type !== "check") || !checkUsable(item, activity) ) return null;
  if ( activity.check?.visible === false ) return null;
  const given = checkBonus(activity);
  if ( given === null ) return null;
  const skills = CONFIG.DND5E?.skills ?? {};
  const tools = CONFIG.DND5E?.tools ?? {};
  const associated = Array.from(activity.check?.associated ?? []);
  if ( !associated.length && (item.type === "tool") ) associated.push(item.system?.type?.baseItem);
  // dnd5e leaves the caster's own ability as it's written, "spellcasting".
  const named = ability => ((ability === "spellcasting") ? activity.spellcastingAbility : ability) || null;
  const called = associated.length
    ? associated.map(key => ({
      type: Object.hasOwn(skills, key ?? "") ? "skill" : Object.hasOwn(tools, key ?? "") ? "tool" : "check",
      ability: named(activity.getAbility?.(key)),
      key
    }))
    : [{ type: "check", ability: named(activity.check?.ability) }];
  const baseItem = (item.type === "tool") ? (item.system?.type?.baseItem || null) : undefined;
  const checks = (checkOptions(called, { anyAbility }) ?? []).flatMap(check => {
    // As dnd5e's button adds it: to a tool item's own tool, or any tool of one that's of none.
    const own = (check.type === "tool") && (baseItem !== undefined) && (!baseItem || (check.key === baseItem));
    const bonus = own ? wholeBonus(item.system?.bonus, item) : 0;
    if ( bonus === null ) return [];
    return [(bonus + given) ? { ...check, bonus: bonus + given } : check];
  });
  if ( !checks.length ) return null;
  return { checks, dc: challenge(activity.check?.dc?.value), own: item.type !== "spell" };
}

/**
 * A check activity's own bonus, which dnd5e 6 lets it give, as its card's button adds it: worked out
 * from the activity's numbers, but for a check made with the caster's own ability with that ability's
 * modifier as its "@mod" (D6 documents/activity/check.mjs:110-114).
 * @param {Activity} activity
 * @returns {number|null}   As `wholeBonus` says.
 */
export function checkBonus(activity) {
  const mod = activity.actor?.system?.abilities?.[activity.spellcastingAbility]?.mod ?? 0;
  const own = { getRollData: () => ({ ...activity.getRollData?.(), mod }) };
  return wholeBonus(activity.check?.bonus, (activity.ability === "spellcasting") ? own : activity);
}

/**
 * A bonus to checks as dnd5e adds it to one rolled from a check activity's card, a tool item's own or
 * since dnd5e 6 the activity's: a whole number, or one worked out from the character's; null for one
 * that throws dice, or isn't a whole number, which the app can't add.
 * @param {unknown} bonus
 * @param {Item|Activity} owner   Whose numbers it's worked out from.
 * @returns {number|null}
 */
function wholeBonus(bonus, owner) {
  if ( (bonus === undefined) || (bonus === null) || (String(bonus).trim() === "") ) return 0;
  let total = Number(bonus);
  if ( !Number.isFinite(total) ) {
    try {
      const roll = new foundry.dice.Roll(String(bonus), owner.getRollData?.() ?? {});
      if ( !roll.isDeterministic ) return null;
      total = roll.evaluateSync().total;
    } catch {
      return null;
    }
  }
  return Number.isInteger(total) ? total : null;
}

/* -------------------------------------------- */
/*  Forwards                                    */
/* -------------------------------------------- */

/**
 * The activity a forward is used through: the one it names, or for a chain of forwards, the one
 * the last names, as each of dnd5e's forwards uses the next. Null where one is missing, or one
 * along the way, or the activity, isn't one its player can see, as `shownActivity` has it, or the
 * chain goes round, or goes on too long.
 * @param {Activity} forward
 * @returns {Activity|null}
 */
export function forwardTarget(forward) {
  const activities = forward?.item?.system?.activities;
  const seen = new Set([forward?.id]);
  let next = forward;
  for ( let hop = 0; hop < MOST_FORWARDS; hop++ ) {
    next = activities?.get?.(next.activity?.id);
    if ( !next || seen.has(next.id) || !shownActivity(next) ) return null;
    if ( next.type !== "forward" ) return next;
    seen.add(next.id);
  }
  return null;
}

/**
 * What a forward rolls, or is used through: what the activity it's used through does, as
 * `activityRolls` tells it, but by the forward's id, through which the app has it used. A spell's
 * spends no slot: dnd5e casts it at the level it would by default, its own, or for a warlock's spell
 * its Pact Magic's, so it targets as many as it does at that level, and no more for one higher. And
 * what the forward spends, such as a spell's own once a day, and whether there's that much left:
 * none, where it spends nothing. Nothing where it's used through anything the app doesn't use, such
 * as a Cast, or a check called for once the spell is cast, as `followUpCheck` has it, which a free
 * casting would spend the day's use on for nothing; or lets the level be chosen, which is left to
 * Foundry. Since 0.54.0 a summoning is sent, to an app that reads them, what it summons at the
 * level the forward casts it at, which is never another. Since 0.61.0, to an app that reads format 2
 * (`ANY_KIND`), one used through an activity the app may use only as it is, of any kind, as
 * `usedAsIs` has it, is marked as that activity is, `inFoundry`, by the forward's id, at its count;
 * at format 1 none is. Since 0.62.0 its damage, and since 0.63.0 a utility's own roll, is at the
 * level it casts the spell at, its own or a warlock's Pact Magic's, never the level the spell is
 * held at.
 * @param {Item} item
 * @param {Activity} forward
 * @param {SheetTexts} [texts]
 * @returns {object}
 */
function forwardRolls(item, forward, texts) {
  const target = forwardTarget(forward);
  if ( !target || !forwardsTo(item, target) || followUpCheck(item, target)
    || (forward.consumption?.scaling?.allowed === true) ) return { ...NO_ROLLS, damage: [] };
  const level = forwardLevelOf(item, forward, target);
  // Never held: a forward spends its own, never a slot (since 0.61.0, `heldAt` too), and its damage
  // (since 0.62.0) and own roll (since 0.63.0) are at the level it casts at, with no copy of its
  // item made for another level.
  const { consumesSlot, heldAt, ...rolls } = activityRolls(item, target, texts, level);
  // Since 0.58.0 none used through one the app may use only as it is, at format 1: a forward never
  // is. Since 0.61.0 one is at format 2, marked as the activity it's used through.
  if ( !rolls.attackId && !rolls.activity ) return { ...NO_ROLLS, damage: [] };
  if ( rolls.activity?.inFoundry && (tablingInFoundry < ANY_KIND) ) return { ...NO_ROLLS, damage: [] };
  // A summoning offers what it summons at the level the forward casts it at, and no other.
  if ( rolls.activity?.summon ) {
    rolls.activity = { ...rolls.activity, summon: describeSummon(castAt(target, level), { fixed: true }) };
  }
  const count = forwardCount(item, forward, target);
  const atLevel = targets => (targets && { ...targets, count: (count ?? targets.count), perLevel: null });
  const cost = forwardCost(item, forward, target);
  // What it spends is the forward's, in place of the activity's, as dnd5e spends it: since 0.59.0
  // never the spell slot the activity spends.
  const spends = forwardSpendsNothing(item, forward, target) ? [] : spendsOf(item, forward);
  if ( rolls.activity?.spellSlot ) {
    const { spellSlot, ...used } = rolls.activity;
    rolls.activity = used;
  }
  return {
    ...rolls,
    attackId: rolls.attackId && forward.id,
    // A forward is used as the activity it names, for what the forward spends; never on its own.
    tableDamage: null,
    activity: rolls.activity
      && withSpends({ ...rolls.activity, id: forward.id, targets: atLevel(rolls.activity.targets) }, spends),
    ...(rolls.attackArea && { attackArea: atLevel(rolls.attackArea) }),
    ...(spendsNoSlot(item, forward) && { consumesSlot: false }),
    forward: {
      charges: forwardSpendsNothing(item, forward, target) ? 0 : (cost?.amount ?? null),
      short: cost?.short ?? false
    }
  };
}

/**
 * May a forward be used from the app through this activity, as the sheet being built has it: one of
 * a kind it may be used through (`FORWARDED`), or since 0.61.0, to an app that reads format 2
 * (`ANY_KIND`), one the app may use only as it is, as `usedAsIs` has it, of any kind?
 * @param {Item} item
 * @param {Activity} target    The activity the forward is used through.
 * @returns {boolean}
 */
function forwardsTo(item, target) {
  if ( FORWARDED.has(target.type) ) return true;
  return (tablingInFoundry >= ANY_KIND) && usedAsIs(item, target, tablingInFoundry, tablingFormats());
}

/**
 * What using a forward spends, as `usesCost` has it, of the forward's own consumption: dnd5e spends
 * it in place of the activity's, but none of it for a spell's activity that spends no slot.
 * @param {Item} item
 * @param {Activity} forward
 * @param {Activity|null} [target]   The activity it's used through.
 * @returns {{amount: number, uses: object, short: boolean, never: boolean}|null}
 */
function forwardCost(item, forward, target=forwardTarget(forward)) {
  if ( !target || forwardSpendsNothing(item, forward, target) ) return null;
  return usesCost(item, forward);
}

/**
 * Does using a forward spend nothing: it has nothing to spend, or it's used through a spell's
 * activity that spends no slot, for which dnd5e spends none of the forward's either?
 * @param {Item} item
 * @param {Activity} forward
 * @param {Activity} target   The activity it's used through.
 * @returns {boolean}
 */
function forwardSpendsNothing(item, forward, target) {
  if ( !Array.from(forward.consumption?.targets ?? []).length ) return true;
  return (item.type === "spell") && (target.consumption?.spellSlot === false);
}

/**
 * How many levels above its own a spell used through a forward is cast at, with no slot spent:
 * worked out as dnd5e works out the slot, with the forward as what it's used for, so that a
 * warlock's spell is cast at its Pact Magic's level. 0 where that's its own level, or it can't be
 * worked out, or it's no spell.
 * @param {Item} item
 * @param {Activity} forward
 * @param {Activity} target
 * @returns {number}
 */
function forwardScaling(item, forward, target) {
  if ( (item.type !== "spell") || (typeof target._prepareUsageConfig !== "function") ) return 0;
  try {
    const prepared = target._prepareUsageConfig({
      cause: { activity: forward.relativeUUID }, consume: { resources: false, spellSlot: false }
    });
    const level = finite(item.actor?.system?.spells?.[prepared?.spell?.slot]?.level);
    return Math.max((level ?? 0) - (finite(item.system?.level) ?? 0), 0);
  } catch {
    return 0;
  }
}

/**
 * The level dnd5e casts a spell at through a forward, its own or a warlock's Pact Magic's, as
 * `forwardScaling` has it, never the level it's held at.
 * @param {Item} item
 * @param {Activity} forward
 * @param {Activity} target
 * @returns {number}
 */
function forwardLevelOf(item, forward, target) {
  return (finite(item.system?.level) ?? 0) + forwardScaling(item, forward, target);
}

/**
 * How many a spell used through a forward targets, at the level dnd5e casts it at with no slot
 * spent, as `forwardScaling` has it. Null where that's its own level, or it can't be worked out.
 * @param {Item} item
 * @param {Activity} forward
 * @param {Activity} target
 * @returns {number|null}
 */
function forwardCount(item, forward, target) {
  const scaling = forwardScaling(item, forward, target);
  if ( scaling <= 0 ) return null;
  try {
    const scaled = item.clone({ "flags.dnd5e.scaling": scaling }, { keepId: true });
    const count = finite(scaled.system?.activities?.get(target.id)?.target?.affects?.count);
    return (count > 0) ? count : null;
  } catch {
    return null;
  }
}

/**
 * An activity a player can use from the app, by its id, with whom it's used at: its user alone, an
 * area, or a number of targets, and of what kind, such as allies or enemies; whether its range is
 * Self, as a potion's or Wild Shape's, which may still name a creature, for the app to offer its
 * user among them; for an enchant activity, what it may enchant, and with what, as
 * `describeEnchant` has it; since 0.29.0, what using it spends, `spends`, as `spendsOf` has it,
 * where it spends anything, so that the app can tell a count it shows is the one using it spends;
 * since 0.54.0, for a summon activity, what it may summon, as `describeSummon` has it, since 0.58.0
 * with `choosable` to an app that says `summons` 2 or more; and since
 * 0.56.0, to an app that sends more targets than a count, `capped` where Midi-QOL holds it to its
 * count (`midiHoldsCount`), left out otherwise, never false. Since 0.58.0, one the app may use only
 * as it is, as `usedAsIs` has it, says so, `inFoundry`, with no `enchant` or `summon`: nothing is
 * chosen of it. Since 0.59.0, to an app that reads it, the spell slot an activity of anything but a
 * spell spends, `spellSlot`, as `spentSlotOf` has it, never among `spends`; and to an app that reads
 * them, a transformation with a choice what it may transform into, `transform`, as
 * `describeTransform` has it, with `choosable` on a character's own sheet; since 0.61.0, to an app
 * that reads them, with `set` on one into set creatures, and on a transformation used as it is the
 * one creature it turns into, `form`, as `setCreatureOf` has it, where there's one; and to an app
 * that reads `featureSlots` 2, the spell slot one of anything but a spell gives back, `slotBack`, as
 * `slotBackOf` has it, never with `spellSlot`. Since 0.62.0, to an app that reads `inFoundry` 3
 * (`TARGET_NEEDED`), one used as it is that the game makes only at someone says so, `someone`:
 * under Midi-QOL, its own transformation, as `midiTransformsTargets` has it, not on its user alone,
 * which is used at them; left out otherwise, never false, and always without Midi-QOL. The uses
 * refuse it at no one ("target"), asking the same.
 * @param {Item} item
 * @param {Activity} activity
 * @param {object} [options]
 * @param {boolean} [options.asIs]   Used as it is, its card finished in Foundry?
 * @returns {{id: string, type: string, targets: {self: boolean, area: boolean, count: number|null,
 *   perLevel: number|null, affects: string|null, fromSelf: boolean, capped?: true, someone?: true},
 *   inFoundry?: true, form?: string, spellSlot?: {level: number, amount: number, levels?: number[]},
 *   slotBack?: {levels: number[], costs?: (number|null)[]}, enchant?: object,
 *   summon?: object, transform?: object, spends?: {counter: object, amount: number|null}[]}}
 */
function describeUse(item, activity, { asIs=false }={}) {
  const slotSpent = tablingFeatureSlots ? spentSlotOf(item, activity) : null;
  const slotBack = (tablingFeatureSlots >= SLOT_BACK) ? slotBackOf(item, activity) : null;
  const target = activity.target ?? {};
  const affects = target.affects?.type || null;
  const area = Boolean(target.template?.type);
  const count = finite(target.affects?.count);
  const self = (affects === "self") || (!area && !affects && (activity.range?.units === "self"));
  const form = (asIs && tablingNamedTransforms && (activity.type === "transform")) ? setCreatureOf(activity) : null;
  return {
    id: activity.id,
    type: activity.type,
    targets: {
      self,
      area,
      count: (count > 0) ? count : null,
      perLevel: (count > 0) ? countPerLevel(item, activity, count) : null,
      affects,
      fromSelf: activity.range?.units === "self",
      ...((tablingCapped && !self && (count > 0) && midiHoldsCount(activity)) && { capped: true }),
      ...(asIs && !self && (tablingInFoundry >= TARGET_NEEDED) && midiTransformsTargets(activity) && { someone: true })
    },
    ...(asIs && { inFoundry: true }),
    ...(form && { form }),
    ...(slotSpent && { spellSlot: slotSpent }),
    ...(slotBack && { slotBack }),
    ...((activity.type === "enchant") && !asIs && { enchant: describeEnchant(item, activity) }),
    ...((activity.type === "summon") && !asIs && { summon: describeSummon(activity, { choosable: tablingSummons >= CHOOSE_FORMAT }) }),
    ...((activity.type === "transform") && !asIs
      && { transform: describeTransform(activity, {
        choosable: tablingTransforms >= CHOOSE_TRANSFORM,
        set: tablingNamedTransforms
      }) }),
    ...withSpends({}, spendsOf(item, activity))
  };
}

/**
 * Whom an attack at an area, such as a breath weapon's cone, is made at, as a use's targets are
 * told: as many as it takes, or any number, and more for each level a spell is cast above its own;
 * and since 0.56.0, to an app that sends more targets than a count, `capped` where Midi-QOL holds
 * it to its count, as a use's are. Null for an attack at one target.
 * @param {Item} item
 * @param {Activity} activity
 * @returns {{count: number|null, perLevel: number|null, affects: string|null, capped?: true}|null}
 */
function attackAreaOf(item, activity) {
  if ( !activity.target?.template?.type ) return null;
  const { count, perLevel, affects, capped } = describeUse(item, activity).targets;
  return { count, perLevel, affects, ...(capped && { capped }) };
}

/**
 * How many more targets a spell takes for each level it's cast above the one it's cast at now, as
 * Bless or Hold Person do: its number of targets is a formula of the spell's scaling, or its level.
 * A spell an item casts above its own level is cast that much higher already, as dnd5e scales its
 * copy, so it's counted from there: dnd5e grows a count of its level with each level more, but not
 * one of its scaling, which stays at the Cast activity's. Null for none.
 * @param {Item} item
 * @param {Activity} activity
 * @param {number} count   How many it takes at the level it's cast at now.
 * @returns {number|null}
 */
function countPerLevel(item, activity, count) {
  if ( (item.type !== "spell") || !((finite(item.system?.level) ?? 0) > 0) ) return null;
  // The formula as typed: the activity's own, or the spell's, which it takes unless it overrides it.
  const typed = activity.target?.override
    ? activity._source?.target?.affects?.count
    : (item.system._source?.target?.affects?.count ?? activity._source?.target?.affects?.count);
  if ( (typeof typed !== "string") || !/[^\d\s.]/.test(typed) ) return null;
  try {
    const scaling = finite(item.flags?.dnd5e?.scaling) ?? finite(item.system?.scalingIncrease) ?? 0;
    const countAt = more => {
      const scaled = item.clone({ "flags.dnd5e.scaling": scaling + more }, { keepId: true });
      return finite(scaled.system.activities?.get(activity.id)?.target?.affects?.count) ?? count;
    };
    const more = countAt(1) - countAt(0);
    return (more > 0) ? more : null;
  } catch {
    return null;
  }
}

/**
 * The ways a weapon attacks, when there's more than one, such as one- or two-handed, or thrown.
 * @param {Item} item
 * @returns {{value: string, label: string}[]|null}
 */
export function attackModesOf(item) {
  const modes = Array.from(item.system?.attackModes ?? []).filter(mode => mode.value);
  if ( modes.length < 2 ) return null;
  return modes.map(({ value, label }) => ({ value, label: localize(label) || value }));
}

/**
 * The ammunition a weapon fires, with how much of each is left.
 * @param {Item} item
 * @returns {{id: string, name: string, quantity: number}[]|null}
 */
function ammunitionOf(item) {
  if ( !item.system?.properties?.has?.("amm") ) return null;
  return Array.from(item.system.ammunitionOptions ?? []).map(option => ({
    id: option.value,
    name: option.item?.name ?? option.label,
    quantity: finite(option.item?.system?.quantity) ?? 0
  }));
}

/**
 * Where an item reaches, as dnd5e's sheet puts it: for a weapon, its reach or range, such as
 * "reach 5 ft" or "range 20/60 ft"; otherwise its activity's range, such as "30 ft" or "Self".
 * @param {Item} item
 * @param {Activity} [activity]
 * @returns {string|null}
 */
export function rangeOf(item, activity) {
  try {
    const label = activity?.getRangeLabel?.();
    if ( label ) return label;
  } catch {
    // Fall back on the labels.
  }
  // dnd5e gives the item one activity's labels, which aren't another activity's.
  return activity?.labels?.range || (ownLabels(item, activity) && item.labels?.range) || null;
}

/**
 * An attack's bonus to hit, as a number. Bonuses that are dice, such as +1d4, are left out, as
 * dnd5e's sheets leave them out of the number they show.
 * @param {Activity} [attack]
 * @returns {number|null}
 */
export function toHitOf(attack) {
  const value = Number.parseInt(attack?.labels?.modifier);
  return Number.isFinite(value) ? value : null;
}

/**
 * The saving throw an activity calls for: the ability's abbreviation, or "DC" when the target
 * chooses between several, and the DC.
 * @param {Activity} [activity]
 * @returns {{ability: string, dc: number|null}|null}
 */
function saveOf(activity) {
  if ( !activity?.save ) return null;
  const abilities = Array.from(activity.save.ability ?? []);
  if ( !abilities.length ) return null;
  const ability = (abilities.length === 1)
    ? (localize(CONFIG.DND5E?.abilities?.[abilities[0]]?.abbreviation) || abilities[0])
    : localize("DND5E.AbbreviationDC");
  return { ability, dc: finite(activity.save.dc?.value) };
}

/**
 * An activity's damage or healing, in parts as dnd5e labels them, each with its formula, such as
 * "1d8 + 4", and its kind.
 * @param {Activity} [activity]
 * @returns {{formula: string, type: string|null, healing: boolean}[]}
 */
export function damageOf(activity) {
  const healingTypes = CONFIG.DND5E?.healingTypes ?? {};
  return Array.from(activity?.labels?.damage ?? []).flatMap(part => {
    const formula = String(part.formula ?? "").trim();
    if ( !formula ) return [];
    let type = localize(CONFIG.DND5E?.damageTypes?.[part.damageType]?.label ?? healingTypes[part.damageType]?.label) || null;
    // A part of several kinds has none of its own; its label names them after the formula.
    if ( !type && part.label?.startsWith(formula) ) type = part.label.slice(formula.length).trim() || null;
    return [{ formula, type, healing: part.damageType in healingTypes }];
  });
}
