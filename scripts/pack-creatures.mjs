import { MOST_FORMS, NOT_FORM_FOLDERS } from "./constants.mjs";
import { traitsOf } from "./sheet-details.mjs";
import { finite, localize } from "./sheet-values.mjs";

/**
 * The creatures an Actor compendium's index lists, never loading one: the fields they're judged and
 * shown by, their size, armor class and speeds as the sheet labels them, and the folders whose
 * creatures are a spell's, an item's or a summon's; and since 0.59.0 the campaign's compendiums its
 * players choose a summoning's or a transformation's creature from, and the creatures listed from
 * them for the app.
 *
 * Its own script: Wild Shape's Beasts, a summoning's creatures and a transformation's read them alike.
 */

/**
 * The fields of a compendium's index a creature is judged and listed by.
 * @type {string[]}
 */
export const CREATURE_INDEX_FIELDS = [
  "system.details.cr", "system.details.type", "system.traits.size", "system.attributes.movement",
  "system.attributes.ac", "system.abilities.dex.value", "img", "folder"
];

/**
 * The compendium and entry a uuid names, if it names an Actor in one: `Compendium.<package>.<pack>.Actor.<id>`.
 * @param {unknown} uuid
 * @returns {{collection: string, id: string}|null}
 */
export function packEntryOf(uuid) {
  const parts = String(uuid ?? "").split(".");
  if ( (parts.length !== 5) || (parts[0] !== "Compendium") || (parts[3] !== "Actor") || !parts[4] ) return null;
  return { collection: `${parts[1]}.${parts[2]}`, id: parts[4] };
}

/**
 * Is an entry a spell's, an item's or a summon's creature: in a pack folder named so, or in a folder
 * within one? No Wild Shape form, nor a creature a summoning by Challenge Rating lists. Since 0.54.0
 * a world actor too, by its folder's document and that folder's own.
 * @param {object} entry
 * @param {CompendiumCollection|null} pack
 * @returns {boolean}
 */
export function isMadeCreature(entry, pack) {
  const folders = pack?.folders;
  const folderOf = value => ((typeof value === "string") ? (folders?.get?.(value) ?? null) : (value ?? null));
  let folder = folderOf(entry.folder ?? entry._source?.folder);
  for ( let depth = 0; folder && (depth < 32); depth++ ) {
    if ( NOT_FORM_FOLDERS.includes(folder.name) ) return true;
    folder = folderOf(folder.folder);
  }
  return false;
}

/**
 * A creature's armor class as its index has it: its flat one where it's natural or flat, ten and its
 * Dexterity modifier where it's worked out by default, as a stat block's is with no armour; else null.
 * Since 0.65.0 as dnd5e 6 stores it too: one that stands above any (`override`), and a list of the ways
 * it's worked out (`calcs`); a creature not saved again since is stored the old way.
 * @param {object} entry
 * @returns {number|null}
 */
export function indexAc(entry) {
  const ac = entry.system?.attributes?.ac ?? {};
  if ( Number.isFinite(ac.override) ) return ac.override;
  const ways = ac.calc ? [ac.calc] : Array.from(ac.calcs ?? ["default"]);
  if ( ways.includes("natural") || ways.includes("flat") ) return finite(Number(ac.flat));
  const dex = entry.system?.abilities?.dex?.value;
  const plain = ways.every(way => ["default", "unarmored", "armored"].includes(way));
  return plain && Number.isFinite(dex) ? 10 + Math.floor((dex - 10) / 2) : null;
}

/**
 * A creature's size, as dnd5e labels it.
 * @param {object} creature   An actor or an index entry.
 * @returns {string|null}
 */
export function sizeLabel(creature) {
  const size = CONFIG.DND5E?.actorSizes?.[creature?.system?.traits?.size];
  return size ? (localize(size.label ?? size) || null) : null;
}

/**
 * Speeds, as the sheet labels them: "Walk 40 ft". Read from a loaded document, prepared, or from an
 * index entry, which holds them as saved: dnd5e 5 and 6 save each speed as a formula, "40", and the
 * units as null for the world's default, which only a prepared document has as its number and "ft".
 * So a speed saved as a plain number is read as one, any other formula left out, and missing units
 * are the world's default length, as dnd5e prepares them.
 * @param {object} [movement]
 * @returns {string[]}
 */
export function speedsOf(movement) {
  if ( !movement ) return [];
  const asSaved = speeds => {
    if ( !speeds || (typeof speeds !== "object") ) return speeds;
    const read = { ...speeds };
    for ( const key of Object.keys(CONFIG.DND5E?.movementTypes ?? {}) ) {
      if ( typeof read[key] === "string" ) read[key] = /^\s*\d+(\.\d+)?\s*$/.test(read[key]) ? Number(read[key]) : null;
    }
    return read;
  };
  const read = asSaved(movement);
  if ( movement.speeds ) read.speeds = asSaved(movement.speeds);
  read.units ??= defaultLength();
  return traitsOf({ system: { attributes: { movement: read } } }).find(trait => trait.id === "speeds")?.values ?? [];
}

/**
 * The world's default unit of length, as dnd5e prepares a creature's speeds with it: "ft", or "m"
 * where the world uses metric lengths; null where dnd5e can't say.
 * @returns {string|null}
 */
function defaultLength() {
  try {
    return globalThis.dnd5e?.utils?.defaultUnits?.("length") ?? null;
  } catch {
    return null;
  }
}

/**
 * The campaign's compendiums its players choose summoned creatures from, since 0.58.0, those of Actors
 * the world has; since 0.59.0 a transformation's creatures too, its setting "Summoned and transformed
 * creatures come from".
 * @param {Campaign} campaign
 * @returns {CompendiumCollection[]}
 */
export function summonPoolOf(campaign) {
  return (campaign?.summonPacks ?? []).map(id => game.packs?.get(id)).filter(pack => pack?.documentName === "Actor");
}

/**
 * A compendium's creature, as the app lists it, since 0.58.0: its uuid, name and image; its size and
 * creature type as dnd5e labels them, each null where it can't; its Challenge Rating, armor class and
 * speeds as its index has them; and its compendium's title.
 * @param {object} entry
 * @param {CompendiumCollection} pack
 * @returns {{uuid: string, name: string, img: string|null, size: string|null, type: string|null,
 *   cr: number, ac: number|null, speeds: string[], source: string}}
 */
function creatureOf(entry, pack) {
  const type = CONFIG.DND5E?.creatureTypes?.[entry.system?.details?.type?.value];
  return {
    uuid: entry.uuid ?? `Compendium.${pack.collection}.Actor.${entry._id}`,
    name: String(entry.name ?? ""),
    img: entry.img ?? null,
    size: sizeLabel(entry),
    type: type ? (localize(type.label ?? type) || null) : null,
    cr: entry.system.details.cr,
    ac: indexAc(entry),
    speeds: speedsOf(entry.system?.attributes?.movement),
    source: String(pack.title ?? pack.metadata?.label ?? pack.collection)
  };
}

/**
 * The creatures of some compendiums that fit, for the app's list, since 0.58.0 (a summoning's) and
 * 0.59.0 (a transformation's): the strongest first, then by name, at most MOST_FORMS, with whether
 * there were more. Nothing is loaded but the indexes.
 * @param {CompendiumCollection[]} packs
 * @param {(entry: object, pack: CompendiumCollection) => boolean} fits   Is an entry one to list?
 * @returns {Promise<{creatures: object[], more: boolean}>}
 */
export async function creaturesIn(packs, fits) {
  const found = [];
  for ( const pack of packs ) {
    const index = await pack.getIndex({ fields: CREATURE_INDEX_FIELDS });
    for ( const entry of index ?? [] ) {
      if ( fits(entry, pack) ) found.push(creatureOf(entry, pack));
    }
  }
  found.sort((a, b) => (b.cr - a.cr) || a.name.localeCompare(b.name, game.i18n.lang));
  return { creatures: found.slice(0, MOST_FORMS), more: found.length > MOST_FORMS };
}
