import { EVENTS, MODULE_ID } from "./constants.mjs";
import {
  actorOf, checkActivities, cleanLinks, criticalAdditions, cutShort, DND5E_ACTIVITIES, normaliseLinks, ownDamageConfig,
  plainTextWords, saveActivities
} from "./sheet-links.mjs";
import { attackModesOf } from "./sheet-rolls.mjs";
import { sendLater } from "./transport.mjs";

/**
 * The descriptions on a character's sheet: of its features, its effects and its conditions.
 *
 * They are most of a sheet's size and seldom change, so a sheet refers to each by a hash of where
 * it comes from, and the text itself goes separately in character.texts, before the first sheet
 * after a hello that refers to it, and after that only when a sheet refers to one the campaign has
 * not been sent. Each is enriched as the character's player would see it in Foundry, links and
 * rolls turned into plain HTML, and those the app can act on into its own spans (see
 * sheet-links.mjs).
 */

/**
 * The markup descriptions are sent in, part of every hash: raising it sends every description
 * again under a new hash, so nothing the app or a browser keeps under an old one is shown.
 * 1, before it was part of the hash: as Foundry enriched them. 2: with the spans of
 * sheet-links.mjs, since 0.17.0. 3: with their checks, `ss-check`, since 0.18.0. 4: with damage
 * never a critical hit's marked, since 0.19.0. 5: with what a critical hit adds, and damage as
 * resolved, since 0.20.0. 6: with damage whose dice this world can't plan for a player left as
 * text, since 0.21.0, so that no link is numbered as it was. 7: with damage and rolls whose dice
 * have comparisons, such as `2d6r<=2`, as links, since 0.22.0. 8: a check linked whole or not at
 * all, and since 0.52.0, to an app that reads them, on any ability the game has; with the game's
 * abilities and skills in the hash, so that no link is numbered as it was. 9: with the game's tools
 * and kinds of vehicle in the hash too, since 0.53.0, which decide whether a tool check is a link,
 * and its damage and healing types, which decide whether plain English damage is a link, and what a
 * damage link's types are, so that no link is numbered as it was. 10: with the words plain text is
 * read by in the hash, since 0.60.0: the names of the game's abilities, skills, damage types and
 * conditions, so that one hash never numbers links two ways. 11: since 0.64.0, as damage whose
 * number of dice is itself rolled, `(1d4)d6`, or with a die in brackets whose size is a sum,
 * `1d6 + (1d(4 + 4))`, is never a link, so that none is numbered as it was.
 * @type {number}
 */
const TEXT_FORMAT = 11;

/**
 * The most a character.texts payload should hold, in bytes of JSON, well within the 1 MB any
 * listener takes. Counted in characters before 0.22.0, which in a script of three bytes a
 * character could come to more.
 * @type {number}
 */
const CHUNK = 400_000;

/**
 * What a description's text says that makes it show the character's numbers: a roll or link,
 * which shows their modifiers; their spell save DC; a saving throw or a check, which may show the
 * DC of the item's; damage of the item's activities.
 * @type {RegExp}
 */
const ROLLS = /\[\[/;
const SPELL_DC = /spell\s{1,4}save\s{1,4}DC/i;
const SAVES = /sav(?:e|ing)/i;
const CHECKS = /check|\[\[\/(?:skill|tool)/i;
const DAMAGE = /\[\[\/(?:damage|heal)/i;

/**
 * Enriched descriptions, by hash, for this page load: the very text sent, which commands from the
 * app read their links from; the DCs its authors hid of its saving throws, by link number, which
 * are never sent; and the activities dnd5e's own links roll its damage by, by link number, for the
 * module alone. A hash names the source, so the same source is enriched once, even for campaigns
 * being sent it at the same time.
 * @type {Map<string, {text: Promise<string>, hiddenDCs: Promise<Map<number, number>>,
 *   activities: Promise<Map<number, LinkActivity>>}>}
 */
const enriched = new Map();

/**
 * The hashes of the descriptions each campaign has been sent since its last hello, by campaign id.
 * @type {Map<string, Set<string>>}
 */
const sent = new Map();

/* -------------------------------------------- */

/**
 * Where a description comes from: HTML, enriched relative to a document, or the text of a
 * journal page such as a condition's rules reference.
 * @typedef {object} TextSource
 * @property {string} [html]            The description's HTML, as stored.
 * @property {Document} [relativeTo]    The document it belongs to, for its links and roll data.
 * @property {string} [reference]       The UUID of a journal page whose text it is, instead.
 * @property {boolean} [secrets]        Is it enriched with its secrets, as for its owner? Since
 *                                      0.30.0 a Group's are not: see SheetTexts.
 * @property {boolean} [actionable]     May its links be acted on from the app? A Group's may not.
 * @property {boolean} [anyAbility]     Since 0.52.0, are its checks on any ability the game has
 *                                      links, for an app that reads them? Else only the six's.
 */

/**
 * The descriptions a set of sheets refers to, collected as they are described.
 *
 * A character's are enriched as its player sees them, secrets and all, with links to act on. Since
 * 0.30.0 a Group's go without either: dnd5e shows a group's secrets only to its owners, and one
 * party sheet goes to its observers and owners alike; and nothing is rolled from it.
 */
export class SheetTexts {
  /**
   * Sources by hash.
   * @type {Map<string, TextSource>}
   */
  sources = new Map();

  /**
   * The format descriptions are sent in, with the rules and language they are enriched in.
   * @type {string|null}
   */
  #format = null;

  /**
   * Are these descriptions enriched with their secrets?
   * @type {boolean}
   */
  #secrets;

  /**
   * May the links in these descriptions be acted on?
   * @type {boolean}
   */
  #actionable;

  /**
   * Are checks on any ability the game has links in these descriptions, since 0.52.0?
   * @type {boolean}
   */
  #anyAbility;

  /**
   * @param {object} [options]
   * @param {boolean} [options.secrets]      Enrich them with their secrets, as for their owner.
   * @param {boolean} [options.actionable]   Make their links ones the app can act on.
   * @param {boolean} [options.anyAbility]   Since 0.52.0, link checks on any ability the game has,
   *                                         for an app that reads them; else only the six's.
   */
  constructor({ secrets=true, actionable=true, anyAbility=false }={}) {
    this.#secrets = secrets !== false;
    this.#actionable = actionable !== false;
    this.#anyAbility = anyAbility === true;
  }

  /**
   * Refer to a description, noting where it comes from.
   *
   * Its hash is of everything what is sent depends on: the format it's sent in, the rules and
   * language, where it comes from and its HTML, and what it shows of the character's numbers; and
   * since 0.30.0 whether it goes without its secrets or links to act on. A change to any of them is
   * a new description, sent anew. Those two are hashed only where they differ from a character's,
   * so that no character's description has a new hash for them, and the same HTML enriched both
   * ways never shares one; and since 0.52.0 whether its checks on any ability are links, hashed
   * where they are, so that a link is never read by a number another app's copy gave it.
   * @param {TextSource} source
   * @returns {string|null}   Its hash, or null if there is nothing to describe.
   */
  add(source) {
    const { html, relativeTo, reference } = source;
    if ( !reference && !html?.trim() ) return null;
    this.#format ??= textFormat();
    const from = reference ? `ref:${reference}`
      : `${relativeTo?.uuid ?? ""}\n${shownSafely(html, relativeTo)}\n${html}`;
    const options = `${this.#secrets ? "" : "\nsecrets:false"}${this.#actionable ? "" : "\nactionable:false"}`
      + (this.#anyAbility ? "\nabilities:any" : "");
    const hash = textHash(`${this.#format}\n${from}${options}`);
    if ( !this.sources.has(hash) ) {
      this.sources.set(hash, { ...source, secrets: this.#secrets, actionable: this.#actionable, anyAbility: this.#anyAbility });
    }
    return hash;
  }
}

/**
 * A description as it was sent, by its hash, enriching it if it hasn't been yet this page load:
 * the very text the app was sent, for a command to read a link from.
 * @param {string} hash
 * @param {TextSource} source
 * @returns {Promise<string>}
 */
export function textOf(hash, source) {
  return enrichedOf(hash, source).text;
}

/**
 * The DCs of a description's saving throws whose authors hid them, by link number, as it was sent
 * without them: for the module to roll them against, as dnd5e does.
 * @param {string} hash
 * @param {TextSource} source
 * @returns {Promise<Map<number, number>>}
 */
export function hiddenDCsOf(hash, source) {
  return enrichedOf(hash, source).hiddenDCs;
}

/**
 * The activities dnd5e's own links roll a description's damage by, by link number, as it was sent
 * without them: for the module to roll a critical hit's as dnd5e's link does.
 * @param {string} hash
 * @param {TextSource} source
 * @returns {Promise<Map<number, LinkActivity>>}
 */
export function linkActivitiesOf(hash, source) {
  return enrichedOf(hash, source).activities;
}

/**
 * A description enriched, by its hash, enriching it if it hasn't been yet this page load.
 * @param {string} hash
 * @param {TextSource} source
 * @returns {{text: Promise<string>, hiddenDCs: Promise<Map<number, number>>,
 *   activities: Promise<Map<number, LinkActivity>>}}
 */
function enrichedOf(hash, source) {
  if ( !enriched.has(hash) ) {
    const done = enrich(source);
    enriched.set(hash, {
      text: done.then(({ html }) => html),
      hiddenDCs: done.then(({ hiddenDCs }) => hiddenDCs),
      activities: done.then(({ activities }) => activities)
    });
  }
  return enriched.get(hash);
}

/* -------------------------------------------- */

/**
 * Forget that a campaign was sent descriptions, so that they go again with the next sheet that
 * refers to them: every one, as with a hello, or some, as those of a post that was lost.
 * @param {string} campaignId
 * @param {Iterable<string>} [hashes]   Those to forget; all, by default.
 * @returns {void}
 */
export function forgetSent(campaignId, hashes) {
  if ( !hashes ) {
    sent.delete(campaignId);
    return;
  }
  const known = sent.get(campaignId);
  for ( const hash of hashes ) known?.delete(hash);
}

/**
 * The descriptions a campaign has not been sent, noting them as sent.
 * @param {Campaign} campaign
 * @param {SheetTexts} texts
 * @returns {Map<string, TextSource>}
 */
export function takeUnsent(campaign, texts) {
  const known = sent.get(campaign.id) ?? new Set();
  sent.set(campaign.id, known);
  const unsent = new Map();
  for ( const [hash, source] of texts.sources ) {
    if ( known.has(hash) ) continue;
    known.add(hash);
    unsent.set(hash, source);
  }
  return unsent;
}

/**
 * Send a campaign descriptions in character.texts, ahead of anything queued after them.
 * @param {Campaign} campaign
 * @param {Map<string, TextSource>} sources
 * @returns {void}
 */
export function sendTexts(campaign, sources) {
  if ( !sources.size ) return;
  sendLater(EVENTS.CHARACTER_TEXTS, async () => chunk(await render(sources)), campaign);
}

/* -------------------------------------------- */

/**
 * Enrich descriptions, reusing any enriched before.
 * @param {Map<string, TextSource>} sources
 * @returns {Promise<Record<string, string>>}   HTML by hash.
 */
async function render(sources) {
  const texts = {};
  for ( const [hash, source] of sources ) texts[hash] = await textOf(hash, source);
  return texts;
}

/**
 * A description as the character's player sees it in Foundry: secrets included, since they own
 * the character, and links and rolls enriched, with the roll data of the document it's on, or of
 * the actor an effect is on. Then its links are made the app's, and it is cut to the longest sent.
 * Since 0.30.0 a source may say it goes without its secrets, or links to act on, as a Group's does.
 *
 * It never fails, so it can't cost a hello its descriptions: a description that can't be enriched
 * is read as it's stored, one whose links can't be read has them cleaned up by string alone, and
 * failing that it goes as it is.
 * @param {TextSource} source
 * @returns {Promise<{html: string, hiddenDCs: Map<number, number>, activities: Map<number, LinkActivity>}>}
 *   The HTML sent, the DCs its authors hid, and the activities its damage is rolled by, by link
 *   number.
 */
async function enrich({ html, relativeTo, reference, secrets, actionable, anyAbility }) {
  let text = html ?? "";
  let rollData;
  let result = null;
  try {
    if ( reference ) {
      const page = await fromUuid(reference);
      relativeTo = page;
      text = page?.text?.content ?? "";
    }
    rollData = rollDataOf(relativeTo);
    const TextEditor = foundry.applications.ux.TextEditor.implementation;
    result = await TextEditor.enrichHTML(text, { secrets: secrets !== false, relativeTo, rollData });
  } catch (err) {
    console.warn(`${MODULE_ID} | Could not enrich a description of ${relativeTo?.uuid ?? reference}`, err);
  }
  const enrichedText = (typeof result === "string") ? result : ((typeof text === "string") ? text : "");
  try {
    const hiddenDCs = new Map();
    const activities = new Map();
    const normalised = normaliseLinks(enrichedText, {
      relativeTo, rollData, actionable: (actionable !== false) && !reference, hiddenDCs, activities,
      anyAbility: anyAbility === true
    });
    return { html: cutShort(normalised), hiddenDCs, activities };
  } catch (err) {
    console.warn(`${MODULE_ID} | Could not read the links of a description of ${relativeTo?.uuid ?? reference}`, err);
  }
  try {
    return { html: cutShort(cleanLinks(enrichedText)), hiddenDCs: new Map(), activities: new Map() };
  } catch {
    return { html: cutShort(enrichedText), hiddenDCs: new Map(), activities: new Map() };
  }
}

/**
 * The roll data a description's rolls are resolved with: its document's, or for an effect, which
 * has none, the item's or actor's it's on.
 * @param {Document} [document]
 * @returns {object|undefined}
 */
function rollDataOf(document) {
  let current = document;
  for ( let depth = 0; current && (depth < 4); depth++ ) {
    if ( typeof current.getRollData === "function" ) return current.getRollData();
    current = current.parent ?? null;
  }
  return undefined;
}

/**
 * Split descriptions into payloads small enough to post.
 * @param {Record<string, string>} texts
 * @returns {{texts: Record<string, string>}[]}
 */
function chunk(texts) {
  const payloads = [];
  let current = {};
  let size = 0;
  const encoder = new TextEncoder();
  for ( const [hash, html] of Object.entries(texts) ) {
    const length = encoder.encode(hash).length + encoder.encode(JSON.stringify(html)).length + 4;
    if ( size && (size + length > CHUNK) ) {
      payloads.push({ texts: current });
      current = {};
      size = 0;
    }
    current[hash] = html;
    size += length;
  }
  if ( size ) payloads.push({ texts: current });
  return payloads;
}

/* -------------------------------------------- */

/**
 * The format descriptions are sent in, and what they are enriched in that every one shows: the
 * rules, which name conditions' pages and damage types, and the game's language, which labels
 * everything and decides whether plain text is read; and since 0.52.0 the game's abilities and
 * skills, which decide which checks are links, and so every later link's number, as a world that
 * turns Honor on, or adds a skill, does after its reload; and since 0.53.0 its tools and kinds of
 * vehicle, which decide whether a tool check is one (`isTool`), as a world that adds a tool does
 * after its reload, and its damage and healing types, which decide whether plain English damage is
 * a link, and what a damage link's types are; and since 0.60.0 the words plain text is read by
 * (`plainTextWords`), the names of its abilities, skills, damage types and conditions, which decide
 * which plain text is a link, or a condition, as a world that renames one, or adds a condition, does
 * after its reload, so that one hash never numbers links two ways. They're hashed, so that each
 * description's own hash reads no more than before.
 * @returns {string}
 */
function textFormat() {
  let rules = "";
  try {
    rules = game.settings.get("dnd5e", "rulesVersion") ?? "";
  } catch {
    rules = "";
  }
  const keys = list => Object.keys(list ?? {}).sort().join(",");
  return `format:${TEXT_FORMAT}\nrules:${rules}\nlang:${game.i18n?.lang ?? ""}`
    + `\nabilities:${keys(CONFIG.DND5E?.abilities)}\nskills:${keys(CONFIG.DND5E?.skills)}`
    + `\ntools:${keys({ ...CONFIG.DND5E?.tools, ...CONFIG.DND5E?.vehicleTypes })}`
    + `\ndamage:${keys({ ...CONFIG.DND5E?.damageTypes, ...CONFIG.DND5E?.healingTypes })}`
    + `\nwords:${textHash(plainTextWords())}`;
}

/**
 * What a description shows of the character's numbers, as `numbersShown` reads them, or nothing for
 * what can't be read, as an item written so that nothing here foresaw it: one description can't
 * cost its sheet the rest.
 * @param {string} html
 * @param {Document} [document]   The description's document.
 * @returns {string}
 */
function shownSafely(html, document) {
  try {
    return numbersShown(html, document);
  } catch {
    return "";
  }
}

/**
 * What a description shows of the character's numbers, by what its text says: a roll shows their
 * level, proficiency, ability modifiers and spell save DC; "your spell save DC", that DC; a saving
 * throw, the DCs of the item's saving throws, which one with no DC of its own takes; a check, as
 * dnd5e's `[[/check]]` and its skill and tool links, those of the item's checks, which dnd5e's
 * `[[/check]]` shows, and one with no DC of its own takes; and dnd5e's damage links, the damage of
 * the item's activities, as stored and as resolved, and what a critical hit adds to it. An effect's
 * are its actor's.
 * @param {string} html
 * @param {Document} [document]   The description's document.
 * @returns {string}
 */
function numbersShown(html, document) {
  const actor = actorOf(document);
  const shown = [];
  if ( ROLLS.test(html) ) shown.push(rollNumbers(actor));
  else if ( SPELL_DC.test(html) ) shown.push(JSON.stringify([actor?.system?.attributes?.spell?.dc ?? null]));
  if ( SAVES.test(html) ) shown.push(saveNumbers(document));
  if ( CHECKS.test(html) ) shown.push(checkNumbers(document));
  if ( DAMAGE.test(html) ) shown.push(damageNumbers(document));
  return shown.join("\n");
}

/**
 * The numbers a description's rolls may show: the character's level, proficiency, ability
 * modifiers and spell save DC.
 * @param {Actor|null} actor
 * @returns {string}
 */
function rollNumbers(actor) {
  const system = actor?.system;
  if ( !system ) return "";
  const mods = Object.values(system.abilities ?? {}).map(ability => ability.mod);
  return JSON.stringify([system.details?.level, system.attributes?.prof, mods, system.attributes?.spell?.dc ?? null]);
}

/**
 * The abilities and DCs of an identified item's saving throws.
 * @param {Document} [document]
 * @returns {string}
 */
function saveNumbers(document) {
  const saves = saveActivities(document)
    .map(activity => [Array.from(activity.save?.ability ?? []).sort(), activity.save?.dc?.value ?? null]);
  return saves.length ? JSON.stringify(saves) : "";
}

/**
 * The abilities, skills and tools, and DCs of an identified item's checks.
 * @param {Document} [document]
 * @returns {string}
 */
function checkNumbers(document) {
  const checks = checkActivities(document).map(({ check }) => [
    check?.ability ?? null, Array.from(check?.associated ?? []).sort(), check?.dc?.value ?? null
  ]);
  return checks.length ? JSON.stringify(checks) : "";
}

/**
 * The damage and healing of an identified item and its activities, as stored, which dnd5e's
 * `[[/damage]]` links show; for an item with an attack, the extra dice its wielder's critical hits
 * throw with a melee weapon, as Savage Attacks gives; and, since 0.20.0, as each activity's damage
 * configuration resolves it, in each of the item's attack modes, as `resolvedDamage` reads it, which
 * changes with the character's bonuses to damage, such as Rage's, and their scale values.
 * @param {Document} [document]
 * @returns {string}
 */
function damageNumbers(document) {
  if ( (document?.documentName !== "Item") || (document.system?.identified === false) ) return "";
  const system = document._source?.system;
  if ( !system ) return "";
  const activities = Object.values(system.activities ?? {}).map(activity => [
    activity?._id ?? null, activity?.type ?? null, activity?.damage ?? null, activity?.healing ?? null
  ]);
  const attacks = activities.some(([, type]) => type === "attack");
  const extraDice = attacks ? (actorOf(document)?.flags?.dnd5e?.meleeCriticalDamageDice ?? null) : null;
  return JSON.stringify([
    system.damage ?? null, system.magicalBonus ?? null, activities, ...(attacks ? [extraDice] : []), resolvedDamage(document)
  ]);
}

/**
 * The damage of an item's activities that dnd5e's `[[/damage]]` links roll, as dnd5e's own class
 * for each kind of activity configures it, in each attack mode the item has, and none: each roll's
 * formula, resolved, and what a critical hit adds to it, as `linkCritical` reads it for a link. Null
 * for what can't be read.
 * @param {Item} item
 * @returns {Array<[string, Array<[string|null, string[], object]|null>]>}
 */
function resolvedDamage(item) {
  const activities = item.system?.activities;
  const all = (typeof activities?.values === "function") ? Array.from(activities.values()) : [];
  const modes = [null, ...(attackModesOf(item) ?? []).map(mode => mode.value)];
  return all.filter(activity => DND5E_ACTIVITIES[activity?.type]).map(activity => [activity.id, modes.map(mode => {
    try {
      const process = ownDamageConfig(activity, mode ? { attackMode: mode } : {});
      const rolls = (process?.rolls ?? [])
        .map(roll => foundry.dice.Roll.replaceFormulaData((roll.parts ?? []).join(" + "), roll.data ?? {}));
      const { allowed, adds } = criticalAdditions(process, rolls.length);
      return [mode, rolls, { allowed, dice: adds?.dice ?? null, damage: adds?.damage ?? null }];
    } catch {
      return null;
    }
  })]);
}

/**
 * A short hash of a string: 53 bits as hexadecimal, from cyrb53. Enough to tell a campaign's few
 * thousand descriptions apart.
 * @param {string} string
 * @returns {string}
 */
export function textHash(string) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for ( let i = 0; i < string.length; i++ ) {
    const code = string.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}
