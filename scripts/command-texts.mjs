import { MODULE_ID, ROLL_TAG } from "./constants.mjs";
import { askFlavor } from "./chat-data.mjs";
import { anyAbilityReader } from "./check-abilities.mjs";
import { findLink } from "./command-links.mjs";
import { appFlags, authorFor, checkCommand, describeResult, failedResult, PUBLIC } from "./command-rolls.mjs";
import { commandActor, ownedByPlayers } from "./creatures.mjs";
import {
  changesDamage, damageRollsFor, diceStatus, matchesDice, modifiedDice, plannedDamage, plannedDice, readModifiers,
  takesAway, unmaximizable, withPlan
} from "./dice-plan.mjs";
import { dnd5eGeneration } from "./dnd5e-generation.mjs";
import { linkCritical } from "./sheet-links.mjs";

/**
 * Acting from the Sending Stone app on the links in a character's descriptions: asking the table
 * for the saving throw or check a description calls for, on dnd5e's own roll request card; and
 * rolling a description's damage, healing or other roll with the player's dice, on a card naming
 * where it comes from.
 *
 * A command names a link by its description's hash and the link's number in it, and the link is
 * read from the description as this module sent it, from the character's sheet as it is now. So a
 * player never sends a formula or a DC of their own: only what a description on their sheet says,
 * as its owner may write it, as in Foundry. Since 0.36.0 a companion's, named by `of`, from its own
 * sheet, as it was sent: without the Gamemaster's secrets where none of its players owns it.
 */

/**
 * How long a character waits after asking the table before asking again, in milliseconds.
 * @type {number}
 */
const ASK_EVERY = 10_000;

/**
 * How long the same link waits after being asked before it can be asked again, in milliseconds.
 * @type {number}
 */
const ASK_AGAIN = 30_000;

/**
 * When each character last asked the table, by its actor's uuid, and when each link was last asked,
 * by that, hash and number, in milliseconds: a uuid, so that two tokens of one actor, as two
 * companions, are apart.
 * @type {Map<string, number>}
 */
const asked = new Map();

/* -------------------------------------------- */

/**
 * What a campaign's players can do from the app with the links in their descriptions, for its
 * hello, where its players' rolls are made here, under dnd5e 5.x: roll a description's own roll,
 * such as a d4 of luck, always; ask the table for a saving throw or check, where dnd5e's roll
 * request card can be made; and roll a description's damage or healing where the Gamemaster lets
 * the campaign's players attack, and damage takes their dice, as the self-test found. None under
 * dnd5e 6.
 * @param {Campaign} campaign
 * @returns {string[]}
 */
export function textKinds(campaign) {
  if ( !textsOffered() ) return [];
  return [
    ...(asksOffered() ? ["ask"] : []),
    "textRoll",
    ...((campaign.attacks && diceStatus.attacks) ? ["textDamage"] : [])
  ];
}

/**
 * Are a description's rolls made here? Under dnd5e 5.x, whose messages they're posted as; not yet
 * under dnd5e 6, whose damage, healing and requests are messages of kinds of their own: posted as
 * dnd5e 5 posts it, a description's damage would have no tray there to apply it from.
 * @returns {boolean}
 */
function textsOffered() {
  if ( game.system.id !== "dnd5e" ) return false;
  return dnd5eGeneration() < 6;
}

/**
 * Can the table be asked for a saving throw or check here, on dnd5e's roll request card? Under
 * dnd5e 5.x, which has its template and labels; not yet under dnd5e 6, whose requests are messages
 * of their own kind.
 * @returns {boolean}
 */
function asksOffered() {
  return textsOffered() && (typeof globalThis.dnd5e?.enrichers?.createRollLabel === "function");
}

/* -------------------------------------------- */
/*  Asking the table                            */
/* -------------------------------------------- */

/**
 * Ask the table for the saving throw or check a description on a character's sheet calls for: post
 * dnd5e's roll request card for it, from the character, naming where it comes from, as the
 * Gamemaster could from the description. It prompts no one: it's for the Gamemaster, who rolls it
 * for the creatures it names, and anyone in Foundry may click it. Refused while the campaign
 * doesn't take its players' rolls (`off`); for a description no longer on the sheet (`gone`); for
 * a link that isn't a save or check (`link`); for one in a section only the Gamemaster's players
 * see, which would be posted for everyone (`secret`); and while the character asked within the
 * last ten seconds, or that link within the last thirty (`busy`).
 * @param {object} command      The player's ask, as fetched from the app.
 * @param {Campaign} campaign   The campaign it was fetched for.
 * @returns {Promise<CommandResult>}
 */
export async function runAskCommand(command, campaign) {
  const failed = (reason, error=null) => failedResult(command, reason, error);
  if ( !campaign.rolls || !asksOffered() ) return failed("off");
  const invalid = checkCommand(command);
  if ( invalid ) return failed("invalid", invalid);
  const who = commandActor(command, campaign);
  if ( !who ) return failed("unknown");
  const { actor, character } = who;
  const found = await findLink(actor, command.text, command.link, {
    secrets: secretsOf(who), anyAbility: anyAbilityReader(campaign.id)
  });
  if ( found.refusal ) return failed(found.refusal);
  const { link, origin } = found;
  if ( !["save", "concentration", "check"].includes(link?.kind) ) return failed("link");
  if ( (link.kind === "save") && !link.abilities?.length ) return failed("link");
  if ( (link.kind === "check") && !link.checks?.length ) return failed("link");
  if ( link.secret ) return failed("secret");
  const now = Date.now();
  if ( askedLately(actor, command, now) ) return failed("busy");
  const message = await postAsk(command, actor, origin, link, character);
  if ( !message ) return failed("cancelled");
  noteAsked(actor, command, now);
  return describeResult(command, message, character, campaign, { rolls: [] });
}

/**
 * The dataset of a roll request card's button for one of the checks a description's check offers,
 * as dnd5e's request for a choice of checks makes each one's: its kind, the ability it's made with,
 * and its skill or tool, with the tool a skill is checked using, if any.
 * @param {{type: string, ability: string, key?: string}} check
 * @param {{usingTool?: string}} link
 * @param {number|undefined} dc
 * @param {true|undefined} hideDC
 * @returns {object}
 */
function checkDataset({ type, ability, key }, link, dc, hideDC) {
  return {
    type,
    ability,
    ...((type === "skill") && { skill: key, ...(link.usingTool && { usingTool: link.usingTool }) }),
    ...((type === "tool") && { tool: key }),
    dc,
    hideDC,
    format: "short"
  };
}

/**
 * Has the character asked the table too lately to ask again: within ten seconds, or for this link
 * within thirty? What's older than either is forgotten.
 * @param {Actor} actor
 * @param {object} command
 * @param {number} now   In milliseconds.
 * @returns {boolean}
 */
function askedLately(actor, command, now) {
  for ( const [key, at] of asked ) {
    if ( now - at >= ASK_AGAIN ) asked.delete(key);
  }
  const last = asked.get(actor.uuid);
  if ( (last !== undefined) && (now - last < ASK_EVERY) ) return true;
  return asked.has(askedKey(actor, command));
}

/**
 * Note that the character asked the table for a link.
 * @param {Actor} actor
 * @param {object} command
 * @param {number} now   In milliseconds.
 * @returns {void}
 */
function noteAsked(actor, command, now) {
  asked.set(actor.uuid, now);
  asked.set(askedKey(actor, command), now);
}

/**
 * The key a link a character asked for is remembered by.
 * @param {Actor} actor
 * @param {object} command
 * @returns {string}
 */
function askedKey(actor, command) {
  return `${actor.uuid} ${command.text} ${command.link}`;
}

/**
 * Post dnd5e's roll request card for a description's save or check, as dnd5e's own request from
 * the description would make it: a button for each ability a save offers, or each check a check
 * offers, each labelled with its DC and without, for dnd5e to show the one each viewer may see; or
 * for one whose author hid its DC, without it either way, but with the DC on the button for its
 * rolls to be judged by. It's the player's, spoken by their character, so it's shown and its DC
 * hidden as dnd5e does for a player's card; and it's flagged as an ask, so that no one is prompted
 * for it.
 * @param {object} command
 * @param {Actor} actor
 * @param {{name: string, item?: Item}} origin   Where the description comes from.
 * @param {object} link   A save `{kind, abilities, dc, hideDC?}`, or a check `{kind: "check",
 *                        checks, dc, usingTool?, hideDC?}`, as findLink reads it.
 * @param {Actor} [character]   Whose player asks: since 0.36.0 a companion's character's.
 * @returns {Promise<ChatMessage|null>}
 */
async function postAsk(command, actor, origin, link, character=actor) {
  const { createRollLabel } = dnd5e.enrichers;
  const dc = Number.isInteger(link.dc) ? link.dc : undefined;
  const hideDC = ((dc !== undefined) && (link.hideDC === true)) ? true : undefined;
  let datasets;
  if ( link.kind === "save" ) {
    datasets = link.abilities.map(ability => ({ type: "save", ability, dc, hideDC, format: "long" }));
  } else if ( link.kind === "check" ) {
    datasets = link.checks.map(check => checkDataset(check, link, dc, hideDC));
  } else {
    datasets = [{ type: "concentration", ability: link.abilities?.[0], dc, hideDC, format: "short" }];
  }
  const buttons = datasets.map(dataset => ({
    buttonLabel: createRollLabel({ ...dataset, icon: true }),
    hiddenLabel: createRollLabel({ ...dataset, icon: true, hideDC: true }),
    dataset: { ...dataset, action: "rollRequest", visibility: "all" }
  }));
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/dnd5e/templates/chat/roll-request-card.hbs", { buttons }
  );
  return ChatMessage.implementation.create({
    author: authorFor(actor, character).id,
    speaker: ChatMessage.implementation.getSpeaker({ actor, token: actor.token ?? undefined }),
    flavor: askFlavor(origin.name),
    content,
    flags: {
      [MODULE_ID]: { ...appFlags(command), ask: { actorId: actor.id, text: command.text, link: command.link } },
      ...(origin.item && { dnd5e: { item: itemFlag(origin.item) } })
    }
  });
}

/* -------------------------------------------- */
/*  Rolling                                     */
/* -------------------------------------------- */

/**
 * Roll a description's damage or healing with the player's dice, as dnd5e rolls it from the
 * description, without its dialog: each part as the kind the player chose, where it offers a
 * choice; a critical hit's, where they chose, as this world's rules and its modules', such as
 * Midi-QOL's, make a critical hit's damage, and as dnd5e's own link makes one where it rolls the
 * damage through one of the item's activities, with what that activity, as it is now, adds to one,
 * such as a melee weapon's extra dice and an attack's critical damage, and never where it allows
 * none; and changed as they chose in the app, as an attack's damage is: more of its first part's
 * first die of its own that it adds, never one it takes away, as many more as a critical hit throws
 * of each, that die another size, or every die at its highest, where it takes no die away and has
 * none Foundry would roll again, as one that explodes. Its card names where it comes from, and no
 * target: the Gamemaster applies it from the card. Offered only under dnd5e 5.x where the
 * campaign's players' rolls are made (`off`), the Gamemaster lets them attack (`attacks-off`) and
 * damage takes their dice (`self-test`), and changed only where it changes as expected
 * (`self-test`); refused for a description no longer on the sheet (`gone`), a link that isn't
 * damage (`link`), healing or damage never a critical hit's rolled as one, and damage at its
 * highest that takes a die away or has one Foundry would roll again (`invalid`), a kind of damage
 * a part doesn't offer (`type`), and dice that aren't the ones it throws, changed or a critical
 * hit's, or that it can't take once built (`dice`).
 * @param {object} command      The player's roll, as fetched from the app.
 * @param {Campaign} campaign   The campaign it was fetched for.
 * @returns {Promise<CommandResult>}
 */
export async function runTextDamageCommand(command, campaign) {
  const failed = (reason, error=null) => failedResult(command, reason, error);
  if ( !campaign.rolls || !diceStatus.ready || !textsOffered() ) return failed("off");
  if ( !campaign.attacks ) return failed("attacks-off");
  if ( !diceStatus.attacks ) return failed("self-test");
  const invalid = checkCommand(command);
  if ( invalid ) return failed("invalid", invalid);
  const modifiers = readModifiers(command.modifiers);
  if ( changesDamage(modifiers) && !diceStatus.modifiers ) return failed("self-test");
  const who = commandActor(command, campaign);
  if ( !who ) return failed("unknown");
  const { actor, character } = who;
  const found = await findLink(actor, command.text, command.link, {
    secrets: secretsOf(who), anyAbility: anyAbilityReader(campaign.id)
  });
  if ( found.refusal ) return failed(found.refusal);
  const { link, origin } = found;
  if ( (link?.kind !== "damage") || !link.parts?.length ) return failed("link");
  const types = chosenTypes(command.types, link.parts);
  if ( !types ) return failed("type");
  const healing = link.healing === true;
  const critical = command.critical === true;
  // A critical hit's as dnd5e's own link makes one: through the activity it rolls the damage by, if
  // any, as that activity is now, with what it adds to one, and never where it allows none; else
  // never where the description says so.
  const live = (critical && link.activity) ? linkCritical(found.source?.relativeTo, link.activity, link.parts.length) : null;
  if ( critical && (healing || (link.activity ? !live.allowed : (link.critical === false))) ) {
    return failed("invalid", "critical");
  }
  // The dice its rolls throw, as this world makes them, then as the player changed them.
  const planned = plannedDamage(damageProcess(command, link, types, critical, live));
  // At its highest, damage that takes a die away would take the most away, and a die Foundry rolls
  // again, as one that explodes, wouldn't be at its highest: read in its rolls as this world builds
  // them.
  if ( modifiers?.maximize && (takesAway(planned)
    || unmaximizable(damageRollsFor(damageProcess(command, link, types, critical, live)).map(roll => roll.formula))) ) {
    return failed("invalid", "modifiers");
  }
  const expected = planned.plannable ? modifiedDice(planned, modifiers) : null;
  if ( !expected || !matchesDice(command.dice, expected) ) return failed("dice");

  const label = game.i18n.localize(healing ? "DND5E.HEAL.HealingRoll" : "DND5E.DamageRoll");
  const flavor = `${escapeName(origin.name)} - ${label}`;
  const message = rollMessage(command, actor, origin, flavor, healing ? "healing" : "damage", character);
  let plan;
  const rolls = await withPlan(command, made => {
    plan = made;
    return CONFIG.Dice.DamageRoll.build(damageProcess(command, link, types, critical, live), { configure: false }, message);
  });
  if ( !rolls?.length ) return failed(plan?.refusal ?? "cancelled");
  return describeResult(command, rolls[0].parent, character, campaign, { rolls });
}

/**
 * Roll a description's own roll, such as an inline `[[/r 1d4]]`, with the player's dice, as dnd5e
 * rolls a formula, without its dialog, on a card naming where it comes from. Offered only under
 * dnd5e 5.x where the campaign's players' rolls are made (`off`); refused for a description no
 * longer on the sheet (`gone`), a link that isn't such a roll (`link`), and dice that aren't the
 * ones it throws (`dice`).
 * @param {object} command      The player's roll, as fetched from the app.
 * @param {Campaign} campaign   The campaign it was fetched for.
 * @returns {Promise<CommandResult>}
 */
export async function runTextRollCommand(command, campaign) {
  const failed = (reason, error=null) => failedResult(command, reason, error);
  if ( !campaign.rolls || !diceStatus.ready || !textsOffered() ) return failed("off");
  const invalid = checkCommand(command);
  if ( invalid ) return failed("invalid", invalid);
  const who = commandActor(command, campaign);
  if ( !who ) return failed("unknown");
  const { actor, character } = who;
  const found = await findLink(actor, command.text, command.link, {
    secrets: secretsOf(who), anyAbility: anyAbilityReader(campaign.id)
  });
  if ( found.refusal ) return failed(found.refusal);
  const { link, origin } = found;
  if ( (link?.kind !== "roll") || (typeof link.formula !== "string") ) return failed("link");
  const built = basicRoll(link.formula);
  const planned = built ? plannedDice(built) : null;
  if ( !planned?.plannable || !matchesDice(command.dice, planned.dice) ) return failed("dice");

  const message = rollMessage(command, actor, origin, escapeName(origin.name), "generic", character);
  let plan;
  const rolls = await withPlan(command, made => {
    plan = made;
    return CONFIG.Dice.BasicRoll.build(
      { rolls: [{ parts: [link.formula], data: {}, options: { [ROLL_TAG]: command.id } }] },
      { configure: false },
      message
    );
  });
  if ( !rolls?.length ) return failed(plan?.refusal ?? "cancelled");
  return describeResult(command, rolls[0].parent, character, campaign, { rolls });
}

/**
 * Were the descriptions of the actor a command is made for sent with their secrets: a character's,
 * always; since 0.36.0 a companion's where a player of its characters owns it in Foundry.
 * @param {{actor: Actor, companion: CompanionEntry|null}} found   As `commandActor` has it.
 * @returns {boolean}
 */
function secretsOf({ actor, companion }) {
  return companion ? ownedByPlayers(actor, companion.of) : true;
}

/**
 * The kind of damage each part of a description's damage is rolled as: the one the player chose,
 * where it offers a choice, else the first it names, as dnd5e rolls it. Null where the player chose
 * one a part doesn't offer, or for more parts than it has.
 * @param {(string|null)[]|undefined|null} chosen
 * @param {{formula: string, types: string[]}[]} parts
 * @returns {(string|undefined)[]|null}
 */
function chosenTypes(chosen, parts) {
  if ( Array.isArray(chosen) && (chosen.length > parts.length) ) return null;
  const types = [];
  for ( const [index, part] of parts.entries() ) {
    const choice = chosen?.[index] ?? null;
    if ( (choice !== null) && !part.types.includes(choice) ) return null;
    types.push(choice ?? part.types[0]);
  }
  return types;
}

/**
 * The configuration dnd5e rolls a description's damage or healing with, as its own description link
 * does: a roll for each part, as the kind chosen for it, offering the kinds it names; a critical
 * hit's where the player chose one, as the link's is where its roller does, with what the activity
 * it rolls it by adds to one, for the damage as a whole and for each of its rolls: each part's own
 * extra dice, as dnd5e throws them with the activity's own roll, none where that starts with a
 * number, and its critical damage, as resolved, its flavor kept for its kind of damage; tagged as
 * the player's roll. Made afresh for each use, as dnd5e changes what it's given.
 * @param {object} command
 * @param {{parts: {formula: string, types: string[]}[]}} link
 * @param {(string|undefined)[]} types   The kind of each part.
 * @param {boolean} critical             Is it a critical hit's?
 * @param {{allowed: boolean, critical: object, rolls: object[], adds: CriticalAdds|null}|null} [live]
 *                                       What its activity adds to a critical hit's, as
 *                                       `linkCritical` reads it.
 * @returns {object}
 */
function damageProcess(command, link, types, critical, live=null) {
  const adding = (critical && live?.allowed) ? live : null;
  // What's added to each part is the part's own, as read.
  const without = added => {
    const rest = foundry.utils.deepClone(added ?? {});
    delete rest.bonusDice;
    delete rest.bonusDamage;
    return rest;
  };
  return {
    hookNames: ["damage"],
    isCritical: critical,
    ...(adding && { critical: without(adding.critical) }),
    [ROLL_TAG]: command.id,
    rolls: link.parts.map(({ formula, types: offered }, index) => ({
      parts: [formula],
      data: {},
      options: {
        ...(types[index] && { type: types[index] }),
        types: [...offered],
        [ROLL_TAG]: command.id,
        ...(adding && { critical: {
          ...without(adding.rolls[index]),
          bonusDice: adding.adds.dice[index],
          ...(adding.adds.rolled[index] && { bonusDamage: adding.adds.rolled[index] })
        } })
      }
    }))
  };
}

/**
 * A description's own roll, built but not rolled, as dnd5e builds a formula: null for one Foundry
 * can't read.
 * @param {string} formula
 * @returns {Roll|null}
 */
function basicRoll(formula) {
  try {
    return new CONFIG.Dice.BasicRoll(formula, {});
  } catch {
    return null;
  }
}

/**
 * The message a description's roll is posted with: the player's, spoken by their character, for
 * everyone to see, naming no target, and the item it comes from, if any, for dnd5e to head its card
 * with. Not for a spell an item casts: dnd5e would head its card with the item alone, in place of
 * the flavor, which names the spell too.
 * @param {object} command
 * @param {Actor} actor
 * @param {{name: string, item?: Item, spell?: Item}} origin   Where the description comes from.
 * @param {string} flavor                                      HTML, its names escaped.
 * @param {"damage"|"healing"|"generic"} type                  The kind of roll, as dnd5e names it.
 * @param {Actor} [character]   Whose player rolls it: since 0.36.0 a companion's character's, the
 *                              companion speaking it through its token, where it's a token's.
 * @returns {object}
 */
function rollMessage(command, actor, origin, flavor, type, character=actor) {
  return {
    rollMode: PUBLIC,
    data: {
      author: authorFor(actor, character).id,
      speaker: ChatMessage.implementation.getSpeaker({ actor, token: actor.token ?? undefined }),
      flavor,
      flags: {
        dnd5e: {
          messageType: "roll",
          roll: { type },
          targets: [],
          ...((origin.item && !origin.spell) && { item: itemFlag(origin.item) })
        },
        [MODULE_ID]: appFlags(command)
      }
    }
  };
}

/**
 * An item as dnd5e names it in a message's flags, for the message to be associated with it.
 * @param {Item} item
 * @returns {{id: string, uuid: string, type: string}}
 */
function itemFlag(item) {
  return { id: item.id, uuid: item.uuid, type: item.type };
}

/**
 * A name as HTML, escaped: players may write names, and a card's flavor is HTML.
 * @param {string} name
 * @returns {string}
 */
function escapeName(name) {
  return foundry.utils.escapeHTML(String(name ?? ""));
}
