import { hitPoints } from "./characters.mjs";
import { enchantingSheet } from "./sheet-enchant.mjs";
import { criticalRule } from "./dice-plan.mjs";
import { actionSections } from "./sheet-actions.mjs";
import { creatureOf, deathSavesOf, describeTool, detailsOf, traitsOf } from "./sheet-details.mjs";
import { concentrationOf, conditionsOf, effectSections } from "./sheet-effects.mjs";
import { effectDiceField } from "./sheet-effect-dice.mjs";
import { favoritesOf } from "./sheet-favorites.mjs";
import { classesOf, featureSections } from "./sheet-features.mjs";
import { inventoryOf } from "./sheet-inventory.mjs";
import { heldSpellOf, tablingSheet } from "./sheet-rolls.mjs";
import { spellbookOf, spellcastingOf } from "./sheet-spells.mjs";
import { SheetTexts } from "./sheet-texts.mjs";
import { combinedMode, finite, localize, rollMode } from "./sheet-values.mjs";

/**
 * Character sheets: what a campaign's player sees of their own character in the listener, and
 * rolls from. D&D Fifth Edition only; under another system a character has no sheet.
 *
 * Every number is the one dnd5e itself shows on its sheet, already including proficiency and
 * fixed bonuses. Bonuses that are dice, such as Bless or Guidance, are not in the totals: dnd5e
 * adds them only when it rolls. Since 0.42.0 the dice effects add are listed apart, `effectDice`,
 * for a player typing in their dice, and since 0.42.1 a die the character may add, as Bardic
 * Inspiration's, `offer`.
 *
 * Descriptions are not in the sheet itself: it refers to each by hash, and they are sent apart.
 * See sheet-texts.mjs.
 */

/**
 * A campaign character's sheet, or null if its system doesn't model one the way dnd5e does.
 * Works with dnd5e 5.x and 6.x, which name some of the derived values differently. What each of
 * its enchant activities may enchant is worked out once, however often the sheet lists it. Since
 * 0.36.0 a companion's too, an NPC's sheet carrying its `creature` block; one none of whose players
 * owns it in Foundry goes without its secrets (`secrets: false`), its biography the public one, its
 * texts collected without them. Since 0.39.0 each effect says what its player may do to it from the
 * app, but on a companion's sheet (`ops: false`), whose effects take no commands. Since 0.41.0, for
 * an app that reads them (`aloneChoices`), each row's damage on its own carries its plans at its
 * other levels, modes and ammunition, and what it would spend. Since 0.52.0, for an app that reads
 * them (`anyAbility`), check activities on any ability the game has. Since 0.54.0, for an app that
 * reads them (`summons`), the summon activities it may cast. Since 0.56.0, for an app that sends
 * more targets than a count (`capped`), each use the game holds to its count says so. Since 0.58.0,
 * for an app that reads them (`inFoundry`), the uses it may use as they are are marked; and since
 * 0.59.0, for an app that reads it (`featureSlots`), the spell slot a feature spends is named, and
 * for an app that reads them (`transforms`), the transformations with a choice it may cast. Since
 * 0.61.0, for an app that reads them (`namedTransforms`), which are into set creatures and the
 * creature of one used as it is; for an app that reads `inFoundry` 2, any spell's activity it
 * doesn't use itself is marked; for an app that reads it (`heldAt`), the level a held spell's
 * later parts are used at named; and for an app that reads `featureSlots` 2, a slot a feature gives
 * back is named too. Since 0.63.0, for an app that reads `heldAt` 2, what the character
 * concentrates on says the level a spell was cast at, where it's known, and which of its later
 * parts spend a slot while it isn't held.
 * @param {Actor} actor
 * @param {SheetTexts} [texts]  Collects the descriptions the sheet refers to.
 * @param {object} [options]
 * @param {boolean} [options.secrets]       Is it described with its secrets, as for its owner?
 * @param {boolean} [options.ops]           Does each effect say what its player may do to it?
 * @param {boolean} [options.aloneChoices]  Does each row's `tableDamage` carry `choices` and `spends`?
 * @param {boolean} [options.anyAbility]    Are its check activities' checks on any ability?
 * @param {number} [options.summons]        The format of the summon activities it may cast it carries:
 *                                          0 for none; since 0.58.0, 2 or more marks those whose
 *                                          creature its player chooses.
 * @param {boolean} [options.capped]        Does each use the game holds to its count say so?
 * @param {number} [options.inFoundry]      Since 0.58.0, the format of the uses the app may use as they
 *                                          are, marked: 0 for none, 1, or since 0.61.0 2 or more, any
 *                                          spell's activity it doesn't use itself among them.
 * @param {number} [options.featureSlots]   Since 0.59.0, the format of the spell slot a feature
 *                                          spends named: 0 for none, 1, or since 0.61.0 2 or more,
 *                                          a slot one gives back named too.
 * @param {number} [options.transforms]     Since 0.59.0, the format of the transformations with a
 *                                          choice the app may cast: 0 for none, 1, or 2, its player
 *                                          choosing a transformation's creature.
 * @param {boolean} [options.namedTransforms] Since 0.61.0, are the transformations into set
 *                                          creatures, and the creature of one used as it is, said?
 * @param {number} [options.heldAt]         Since 0.61.0, is the level a held spell's later parts
 *                                          are used at named? The format its app reads it in: 0 for
 *                                          none, 1, or since 0.63.0 2 or more, for which what's
 *                                          concentrated on says it too, where it's known.
 * @returns {object|null}
 */
export function characterSheet(actor, texts=new SheetTexts(), {
  secrets=true, ops=true, aloneChoices=false, anyAbility=false, summons=0, capped=false, inFoundry=0, featureSlots=0,
  transforms=0, namedTransforms=false, heldAt=0
}={}) {
  return enchantingSheet(() => tablingSheet(() => sheetOf(actor, texts, { secrets, ops }),
    { choices: aloneChoices, anyAbility, summons, capped, inFoundry, featureSlots, transforms, namedTransforms,
      heldAt }));
}

/**
 * A campaign character's sheet, as `characterSheet` builds it.
 * @param {Actor} actor
 * @param {SheetTexts} texts
 * @param {object} [options]
 * @param {boolean} [options.secrets]
 * @param {boolean} [options.ops]
 * @returns {object|null}
 */
function sheetOf(actor, texts, { secrets=true, ops=true }={}) {
  const system = actor?.system;
  if ( !system?.abilities || !system.skills ) return null;
  const attributes = system.attributes ?? {};
  const details = system.details ?? {};
  return {
    img: actor.img ?? null,
    rules: rulesOf(),
    critical: criticalRule(),
    level: finite(details.level),
    classes: classesOf(actor),
    species: nameOf(details.race ?? details.species),
    background: nameOf(details.background),
    hp: hitPoints(actor),
    ac: finite(attributes.ac?.value),
    proficiency: finite(attributes.prof),
    initiative: finite(attributes.init?.total),
    speed: speedOf(attributes.movement),
    inspiration: attributes.inspiration === true,
    abilities: Object.entries(system.abilities).map(([id, ability]) => describeAbility(id, ability)),
    skills: Object.entries(system.skills)
      .map(([id, skill]) => describeSkill(actor, id, skill))
      .sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang)),
    tools: Object.entries(system.tools ?? {})
      .map(([id, tool]) => describeTool(actor, id, tool))
      .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang)),
    conditions: conditionsOf(actor, texts),
    concentration: concentrationOf(actor, heldSpellOf),
    features: featureSections(actor, texts),
    effects: effectSections(actor, texts, { ops }),
    inventory: inventoryOf(actor, texts),
    spellcasting: spellcastingOf(actor),
    spells: spellbookOf(actor, texts),
    traits: traitsOf(actor),
    deathSaves: deathSavesOf(actor),
    details: detailsOf(actor, texts, { secrets }),
    creature: creatureOf(actor),
    actions: actionSections(actor, texts),
    favorites: favoritesOf(actor, texts),
    ...effectDiceField(actor)
  };
}

/* -------------------------------------------- */

/**
 * The rules the world is played by, as dnd5e's setting has them: "modern", the 2024 rules, or
 * "legacy", the 2014 rules, under which a hit die can heal nothing. Null where that can't be read.
 * @returns {"modern"|"legacy"|null}
 */
function rulesOf() {
  try {
    const rules = game.settings.get("dnd5e", "rulesVersion");
    return ["modern", "legacy"].includes(rules) ? rules : null;
  } catch {
    return null;
  }
}

/**
 * An ability: its score and modifier, and the modifiers for its check and its saving throw.
 * @param {string} id       Such as "str".
 * @param {object} ability  The prepared ability data.
 * @returns {object}
 */
function describeAbility(id, ability) {
  const config = CONFIG.DND5E?.abilities?.[id] ?? {};
  return {
    id,
    label: localize(config.label) || id,
    abbreviation: localize(config.abbreviation) || id,
    score: finite(ability.value),
    mod: finite(ability.mod) ?? 0,
    check: abilityCheck(ability),
    save: finite(ability.save?.value) ?? finite(ability.save) ?? finite(ability.mod) ?? 0,
    saveProficient: (ability.proficient ?? 0) >= 1,
    checkMode: rollMode(ability.check?.roll?.mode),
    saveMode: rollMode(ability.save?.roll?.mode)
  };
}

/**
 * The modifier for an ability check. dnd5e 6 works it out; dnd5e 5 leaves it to its sheet, which
 * adds the check bonus and any proficiency, as from Jack of All Trades, to the modifier.
 * @param {object} ability
 * @returns {number}
 */
function abilityCheck(ability) {
  const value = finite(ability.check?.value);
  if ( value !== null ) return value;
  const prof = ability.checkProf;
  const flat = isNumeric(prof?.term) ? (finite(prof.flat) ?? 0) : 0;
  return (finite(ability.mod) ?? 0) + (finite(ability.checkBonus) ?? 0) + flat;
}

/**
 * A skill: its modifier, passive score and proficiency, and whether its checks are rolled with
 * advantage or disadvantage, combining its own and its ability's, as dnd5e does.
 * @param {Actor} actor
 * @param {string} id       Such as "prc".
 * @param {object} skill    The prepared skill data.
 * @returns {object}
 */
function describeSkill(actor, id, skill) {
  return {
    id,
    label: localize(CONFIG.DND5E?.skills?.[id]?.label) || id,
    ability: skill.ability,
    total: finite(skill.total) ?? 0,
    passive: finite(skill.passive),
    proficiency: finite(skill.prof?.multiplier) ?? finite(skill.value) ?? 0,
    mode: combinedMode(actor, [`abilities.${skill.ability}.check.roll.mode`, `skills.${id}.roll.mode`])
  };
}

/* -------------------------------------------- */

/**
 * The walking speed, which dnd5e 5 and 6 both work out as movement.speed, in its units.
 * @param {object} [movement]
 * @returns {{value: number, units: string|null}|null}
 */
function speedOf(movement) {
  const value = finite(movement?.speed) ?? finite(movement?.walk) ?? finite(movement?.speeds?.walk);
  return value === null ? null : { value, units: movement.units ?? null };
}

/**
 * The name of an item the actor links to, such as its species or background, which older data
 * may hold as plain text.
 * @param {unknown} value
 * @returns {string|null}
 */
function nameOf(value) {
  if ( typeof value === "string" ) return value || null;
  return value?.name ?? null;
}

/**
 * Is a proficiency term a plain number, rather than a die as under the proficiency dice rule?
 * @param {unknown} term
 * @returns {boolean}
 */
function isNumeric(term) {
  return (term !== "") && (term !== null) && (term !== undefined) && Number.isFinite(Number(term));
}
