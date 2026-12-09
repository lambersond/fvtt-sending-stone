import { HIT_POINT_OPS, MOST_HIT_POINTS } from "./constants.mjs";

/**
 * What the checks of a command fetched from the Sending Stone app ask in common: since 0.60.0 each
 * kind's own fields, of every kind that isn't a roll, the plain roll and a dice answer, and whether a
 * command names any field a roll or another kind names; whether it throws no dice; whether a value is
 * a plain object, or an id as the app sends one. And one kind's check whole, with its table: hit
 * points', which command-hit-points.mjs sets from the app.
 *
 * command-rolls.mjs holds `checkCommand`, and beside it most kinds' own checks, each with the
 * tables it alone reads. Two kinds' can't stand there with the rest: a move's, a note's and hit
 * points' each read a table named `FIELDS`, and a file holds one of a name. So a note's check is in
 * journals.mjs, which keeps what a note is, and hit points' is here.
 *
 * Both of those files are below command-rolls.mjs, which asks them their checks. So what those two
 * checks ask in their turn, as other kinds' do, is here as well, in a file importing only
 * constants.mjs: asked of command-rolls.mjs, each of the two would import the file that imports
 * it. (Whether a value is a plain object, a note's check asks journals.mjs's own `isObject`, the
 * same test as the one here.) So is each kind's own list of fields, which later-dice.mjs's check of
 * a dice answer asks too: one table, so that a kind added later has its fields refused on every
 * other kind at once.
 *
 * Hit points' `FIELDS` says where each of them is kept, which command-hit-points.mjs writes them
 * by: it leaves this file under a name that says what it is, `HIT_POINT_FIELDS`.
 */

/**
 * The fields a roll names: its key, combat and hit dice; its item and activity, the use its damage
 * is of, its targets, spell slot, attack mode and ammunition, and its ask to spend what it uses; its
 * damage's kinds, changes and critical hit; the prompt it answers and a description's link; an
 * enchantment, a summoning's creature and a transformation's choice; and that its dice were typed in
 * and their rerolls kept. Some are also the ask's own (`text`, `link`), the plain roll's (`typed`,
 * `rerolls`) or a dice answer's (`typed`), as OWN_FIELDS has them.
 * @type {readonly string[]}
 */
const ROLL_FIELDS = Object.freeze([
  "key", "combatId", "denomination", "hitDice", "item", "activity", "target", "targets", "self", "slot", "consume",
  "ammunition", "attackMode", "use", "types", "modifiers", "critical", "prompt", "text", "link", "enchant", "summon",
  "transform", "typed", "rerolls"
]);

/**
 * Each command's own fields, since 0.60.0, by its kind, for every kind that isn't a roll, the plain
 * roll and a dice answer: those it names what it does by, and only it, but where two kinds share one
 * (a spend's and charges restored's `counter` and `count`, either turn's `turn`), and those of a
 * roll's that are its own too. Beside them each may name what every command does (`id`, `actorId`,
 * `kind`, `mode`, `explicit`, `extras`, `dice`, `by`, `of`) and `effectDice`, which `checkCommand`
 * takes or refuses on every kind; and any field no kind names, which is ignored. A kind added later
 * gets its row here, and every other kind's check refuses its fields at once.
 * @type {Readonly<Record<string, readonly string[]>>}
 */
const OWN_FIELDS = Object.freeze({
  ask: ["text", "link"],
  endEnchantment: ["enchantment"],
  endConcentration: ["concentration"],
  spend: ["counter", "count"],
  restore: ["counter", "count", "from"],
  inspiration: ["inspiration"],
  spellSlot: ["spellSlot"],
  endTurn: ["turn"],
  undoEndTurn: ["turn", "undo"],
  transfer: ["transfer"],
  remove: ["remove"],
  favorite: ["favorite"],
  note: ["note"],
  dish: ["dish"],
  effect: ["effect"],
  wildShape: ["wildShape"],
  summonCreatures: ["summonCreatures"],
  prepare: ["prepare"],
  hitPoints: ["hitPoints"],
  coins: ["coins"],
  plainRoll: ["plainRoll", "typed", "rerolls"],
  dice: ["diceAsk", "typed"]
});

/**
 * Every field a roll or any kind of OWN_FIELDS names, once each.
 * @type {ReadonlySet<string>}
 */
const NAMED_FIELDS = new Set([...ROLL_FIELDS, ...Object.values(OWN_FIELDS).flat()]);

/**
 * Does a command name, as anything but left out or null, a field a roll or another kind names, but
 * its own kind's, as OWN_FIELDS has them? A field no kind names, such as a label, is none of them.
 * Since 0.60.0.
 * @param {object} command
 * @returns {boolean}
 */
export function namesOtherKinds(command) {
  const own = Object.hasOwn(OWN_FIELDS, command.kind) ? OWN_FIELDS[command.kind] : [];
  for ( const field of NAMED_FIELDS ) {
    if ( !own.includes(field) && (command[field] !== undefined) && (command[field] !== null) ) return true;
  }
  return false;
}

/**
 * Is a command one that throws no dice: with no advantage, nothing added and no dice?
 * @param {object} command
 * @returns {boolean}
 */
export function throwsNoDice(command) {
  if ( (command.mode !== 0) || (command.explicit !== false) ) return false;
  const none = list => (list === undefined) || (list === null) || (Array.isArray(list) && !list.length);
  return none(command.extras) && none(command.dice);
}

/**
 * Is this a plain object, rather than null or an array?
 * @param {unknown} value
 * @returns {boolean}
 */
export function isObject(value) {
  return Boolean(value) && (typeof value === "object") && !Array.isArray(value);
}

/**
 * Is this the id of a document, as the app sends it?
 * @param {unknown} value
 * @returns {boolean}
 */
export function isId(value) {
  return (typeof value === "string") && (value.length > 0) && (value.length <= 64);
}

/**
 * The fields a player may set, as the command and its `from` name them, and where each is kept.
 * @type {Record<string, string>}
 */
const FIELDS = { value: "system.attributes.hp.value", temp: "system.attributes.hp.temp" };

export { FIELDS as HIT_POINT_FIELDS };

/**
 * Why a fetched setting of hit points isn't one to make, if it isn't: it names exactly
 * `{ op: "set", value?, temp?, from }`, at least one of the two fields, each a whole number from 0 to
 * MOST_HIT_POINTS, and `from` the same fields, as the app showed them; and nothing else, nothing
 * another kind names, as OWN_FIELDS has them, and throws no dice. Only its player sets them from the
 * app: it posts nothing, so would leave no mark of the Gamemaster's.
 * @param {object} command
 * @returns {string|null}
 */
export function checkHitPointsCommand(command) {
  if ( command.by === "gm" ) return "by";
  if ( namesOtherKinds(command) ) return "hitPoints";
  if ( !isHitPoints(command.hitPoints) ) return "hitPoints";
  return throwsNoDice(command) ? null : "dice";
}

/**
 * Is this a setting of hit points as the app sends one?
 * @param {unknown} set
 * @returns {boolean}
 */
function isHitPoints(set) {
  if ( !isObject(set) || !HIT_POINT_OPS.includes(set.op) || !isObject(set.from) ) return false;
  const fields = Object.keys(FIELDS).filter(key => Object.hasOwn(set, key));
  if ( !fields.length || (Object.keys(set).length !== fields.length + 2) ) return false;
  const from = Object.keys(set.from);
  if ( (from.length !== fields.length) || !fields.every(key => from.includes(key)) ) return false;
  const number = value => Number.isInteger(value) && (value >= 0) && (value <= MOST_HIT_POINTS);
  return fields.every(key => number(set[key]) && number(set.from[key]));
}
