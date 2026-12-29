import { COST_BEGUN, COST_CHECK, CRITICAL_AS_DND5E, DAMAGE_FACES, DIE_FACES, MODULE_ID, ROLL_TAG } from "./constants.mjs";

/**
 * Making a player's roll here with the dice they rolled in the Sending Stone app.
 *
 * A player's roll is made through dnd5e as if they had rolled it in Foundry, so its card, its
 * critical hits, Dice So Nice and modules such as Midi-QOL all behave as they always do. Only the
 * dice are the player's: each roll made for them is tagged with their roll's id, and while that roll
 * is being made, each die it throws takes the next value the player rolled for that kind of die.
 * A die the player didn't roll, such as a d4 for Bless, or a Halfling's reroll of a 1, is rolled by
 * Foundry as usual, and Foundry's total is the roll's total. Elven Accuracy's third d20 is the
 * player's where they sent three, as one typing in their own dice does since 0.32.0, and Foundry's
 * otherwise; and a d20 roll that throws fewer first than they sent, as one dnd5e gives no Elven
 * Accuracy after all, takes only as many, so that a d20 they added keeps its own.
 * So is a die a formula's own modifiers roll again, as `2d6r<=2` rerolls a 1 or a 2 and `1d6x`
 * explodes on a 6: the player's dice are each die's first throw, and what Foundry keeps, drops or
 * counts of them, as `4d6kh3` keeps the highest three, it works out from those.
 *
 * Since 0.32.0 a critical hit's damage made for a player from the app, or planned for one, is made
 * as dnd5e makes it, whatever another module's rules for critical hits say, as Midi-QOL's for the
 * Gamemaster, whose client this is: each die doubled, never Midi's `mx2` or its maximized dice.
 * Since 0.33.0 only its dice are doubled, never a number in it, whatever dnd5e's Critical Damage
 * Modifiers, Midi-QOL or the roll's own options say. The Gamemaster's own rolls keep those rules.
 *
 * Since 0.42.0, for a roll its player typed in, the dice its effects add are theirs where they typed
 * them, by faces and sign; and where they say they rerolled at the table, `rerolls: "kept"`, each die
 * term they typed every die of keeps no reroll: the die typed is the die kept.
 *
 * Since 0.44.0, a roll later-dice.mjs says belongs to a typed roll's run, as Midi-QOL's other damage
 * after a typed damage, is evaluated once its player has answered, each of its dice taking the
 * values they gave for its own term alone, and a die of a typed roll thrown again, an explosion or a
 * reroll not kept, takes the value its player gives for it, one die at a time, where the throw it
 * follows took its player's value: never after a die Foundry's computer threw. That file registers
 * itself here (`registerLaterDice`), so that this one never imports it. And since 0.44.0 the dice
 * costs dnd5e rolls for the module's own check of what a use would spend, which it throws away, are
 * Foundry's computer dice, never asked of anyone (`costCheck`), under dnd5e 5 or 6, as are those of
 * Midi-QOL's own check of a use the module hands it (`checkedUntilSpent`), and, since 0.49.0, of
 * its check of a reaction it looks for, where it looks as its line for dnd5e 5 does
 * (`isReactionLookup`), and of Midi's check of a typed roll's run's other activity, and, since
 * 0.53.0, of Midi's check of any use where it spends without its dialog and of any other activity it
 * pairs with an attack (`isMidiSpendingCheck`): told by dnd5e's consumption targets' `resolveCost`,
 * which is passed the use's configuration, and which tells later-dice.mjs of each dice cost a run
 * spends.
 *
 * Since 0.64.0, a number of dice or a size written as a sum in brackets, as a homebrew spell's
 * `(@item.level)d6`, which Foundry works out only as the die is thrown, is worked out before the
 * dice are planned or counted (`workOutDice`), so that they can be the player's.
 */

/**
 * A player's roll being made, with the dice they rolled.
 */
class DicePlan {
  /**
   * @param {object} command   The player's roll, as fetched from the app.
   */
  constructor(command) {
    this.command = command;

    /**
     * The values not yet used, by the faces of the die rolled, in the order they were rolled.
     * @type {Map<number, number[]>}
     */
    this.queues = new Map();
    for ( const { faces, results } of command.dice ?? [] ) {
      const queue = this.queues.get(faces) ?? [];
      queue.push(...results);
      this.queues.set(faces, queue);
    }

    /**
     * Since 0.42.0, the values the player typed for the dice their character's effects add, by the
     * die's faces and sign, such as "4|-1" for Bane's d4, in the order typed: only for a roll they
     * typed in, never the Gamemaster's, and only once the self-test has checked that they reach
     * those dice. Never for a d20.
     * @type {Map<string, number[]>}
     */
    this.effects = new Map();
    if ( takesEffectDice(command) ) {
      for ( const { faces, sign, results } of command.effectDice ) {
        if ( (faces === 20) || !DIE_FACES.has(faces) || ![1, -1].includes(sign) || !Array.isArray(results) ) continue;
        const key = `${faces}|${sign}`;
        this.effects.set(key, [...(this.effects.get(key) ?? []), ...results]);
      }
    }

    /**
     * Has the roll been made? Its tag, kept in its message, then matches nothing.
     * @type {boolean}
     */
    this.ended = false;

    /**
     * Why the roll was called off here, if it was: "dice", where the player's dice can't be used.
     * @type {string|null}
     */
    this.refusal = null;

    /**
     * Has the player's damage been built and changed as they chose, and checked? Another damage
     * roll made with it then, as Midi-QOL's other damage, is left as it is.
     * @type {boolean}
     */
    this.configured = false;

    /**
     * Have the player's d20s been fitted to the d20s its roll throws first, so that a d20 they
     * added keeps its own? Once, for the roll as first built.
     * @type {boolean}
     */
    this.d20Fitted = false;

    /**
     * Since 0.44.0: has the roll's own step, the first rolls dnd5e built for it, been configured?
     * A later step tagged for it, as Midi-QOL's other damage, is a later roll of its run.
     * @type {boolean}
     */
    this.ownStep = false;
  }

  /**
   * The next value the player rolled on a die with this many faces, if one is left: their own dice
   * first, and since 0.42.0, once those are used, a value they typed for an effect's die of these
   * faces and this sign, for a die whose sign is given.
   * @param {number} faces
   * @param {1|-1} [sign]   Whether the die adds or takes away, where it's one of its roll's own.
   * @returns {number|undefined}
   */
  take(faces, sign) {
    if ( this.ended ) return undefined;
    const own = this.queues.get(faces);
    const queue = (own?.length || (sign === undefined)) ? own : this.effects.get(`${faces}|${sign}`);
    const value = queue?.[0];
    if ( !Number.isInteger(value) || (value < 1) || (value > faces) ) return undefined;
    queue.shift();
    served++;
    return value;
  }

  /**
   * How many values are left for dice with this many faces.
   * @param {number} faces
   * @returns {number}
   */
  remaining(faces) {
    return this.queues.get(faces)?.length ?? 0;
  }
}

/**
 * The plan of each player's roll being made, by its id.
 * @type {Map<string, DicePlan>}
 */
const plans = new Map();

/**
 * dnd5e's own configuration of a damage roll, as it was before any module wrapped it: Midi-QOL's
 * critical rules, which never call it for a critical hit, are set aside with it for the app's.
 * Null where dnd5e's dice aren't there, as under another system; the app's rolls are then left
 * to whatever configures them.
 * @type {Function|null}
 */
const DND5E_CONFIGURE = globalThis.dnd5e?.dice?.DamageRoll?.prototype?.configureDamage ?? null;

/**
 * Each app roll's terms as configured without its critical hit, the first time.
 * @type {WeakMap<Roll, RollTerm[]>}
 */
const uncritical = new WeakMap();

/**
 * The kinds of a player's roll that are damage, which they may change in the app: a use's, as an
 * attack's, a description's, and since 0.36.0 an action's on its own.
 * @type {Set<string>}
 */
const DAMAGE_COMMANDS = new Set(["damage", "textDamage", "itemDamage"]);

/**
 * The dice of tagged rolls being evaluated, with their roll's plan, should a die not know the roll
 * it belongs to.
 * @type {WeakMap<DiceTerm, DicePlan>}
 */
const termPlans = new WeakMap();

/**
 * Since 0.42.0, the sign of each of a tagged roll's own dice as it's evaluated: 1 for a die it adds,
 * -1 for one it takes away, as dnd5e reads the signs of damage. A die within parentheses or a
 * function has none, and so takes no value typed for an effect's die: Foundry rolls it.
 * @type {WeakMap<DiceTerm, 1|-1>}
 */
const termSigns = new WeakMap();

/**
 * What later-dice.mjs gives, since 0.44.0, once it registers itself: the later step a roll belongs
 * to, if any; a die thrown again's value, asked of its player; who's told of a roll thrown; what
 * notes a dice cost of a run's spending as that run's, for a use's configuration, if any; whether a
 * dice cost of an activity is Midi-QOL's check of a run's other activity's consumption, thrown away;
 * and its self-test.
 * @type {{stepOf: (roll: Roll) => LaterStep|null, again: (term: DiceTerm, why: "explode"|"reroll",
 *   owner: DicePlan|TermValues|null) => Promise<number|undefined>|null, thrown: (roll: Roll) => void,
 *   costOf: (config: object) => ((roll: Roll) => void)|null, checking: (activity: object) => boolean,
 *   selfTest: () => Promise<void>}|null}
 */
let laterDice = null;

/**
 * Since 0.44.0, the dice costs rolled for the module's own check of what a use would spend, which it
 * throws away, and, since 0.49.0, for Midi-QOL's check of a reaction it looks for
 * (`isReactionLookup`): Foundry's computer dice, never asked of anyone.
 * @type {WeakSet<Roll>}
 */
const checkRolls = new WeakSet();

/**
 * Since 0.44.0, for each die term, whether each of its throws took its player's value, by the index
 * of the result it made: a die thrown again is asked of them only where the throw it follows did.
 * @type {WeakMap<DiceTerm, boolean[]>}
 */
const playerThrows = new WeakMap();

/**
 * Since 0.44.0, dnd5e's consumption target class whose `resolveCost` is wrapped, once it is: none
 * where this dnd5e has none to wrap.
 * @type {Function|null}
 */
let costTarget = null;

/**
 * Since 0.44.0, the rolls of each plan's own step: never a later roll of its run.
 * @type {WeakSet<Roll>}
 */
const ownRolls = new WeakSet();

/**
 * Since 0.44.0, the rolls being evaluated as a later step's: a die of theirs takes only the values
 * given for its own term, never its plan's, should it be tagged with one.
 * @type {WeakSet<Roll>}
 */
const laterRolls = new WeakSet();

/**
 * The values a player gave for one term of a later roll, since 0.44.0, in the order typed: a die of
 * the term takes the next, its own faces only; one left with none is Foundry's.
 */
class TermValues {
  /**
   * @param {number[]} values
   * @param {object} later   The later step's handle, whose run a die thrown again is asked in.
   */
  constructor(values, later) {
    this.values = [...values];
    this.later = later;
  }

  /**
   * @param {number} faces
   * @returns {number|undefined}
   */
  take(faces) {
    const value = this.values[0];
    if ( !Number.isInteger(value) || (value < 1) || (value > faces) ) return undefined;
    this.values.shift();
    return value;
  }
}

/**
 * The self-tests' own rolls, which take a player's typed dice before the self-test has said they may.
 * A command from the app is JSON, and can't carry it.
 * @type {symbol}
 */
const TESTING = Symbol("testing");

/**
 * How many dice have been given a player's value, ever. The self-test watches it.
 * @type {number}
 */
let served = 0;

/**
 * Whether players' rolls can be made here: only under D&D Fifth Edition, and once the self-test
 * has shown that this Foundry and its modules roll dice as expected. Their hit dice also need
 * dnd5e's hit die roll to take their die, their attacks their damage rolled as expected, and the
 * damage they change in the app, more dice, another die or every die at its highest, changed as
 * expected, which the self-test checks apart. Since 0.42.0, for rolls their players type in: whether
 * a die typed keeps no reroll where they say they rerolled at the table (`keptRerolls`), whether the
 * values they typed for the dice their effects add reach those dice (`effectDice`), and whether a
 * die an effect takes away on its own, as Bane's alone, is one of the roll's own (`negativeDice`);
 * `typedError` is what went wrong first.
 * @type {{ready: boolean, reason: string|null, error: string|null, hitDice: boolean,
 *   hitDiceError: string|null, attacks: boolean, attacksError: string|null, modifiers: boolean,
 *   modifiersError: string|null, keptRerolls: boolean, effectDice: boolean, negativeDice: boolean,
 *   typedError: string|null}}
 */
export const diceStatus = {
  ready: false, reason: "pending", error: null, hitDice: false, hitDiceError: null, attacks: false, attacksError: null,
  modifiers: false, modifiersError: null, keptRerolls: false, effectDice: false, negativeDice: false, typedError: null
};

/* -------------------------------------------- */

/**
 * Make a player's roll with the dice they rolled. The plan exists only while it's being made, so a
 * roll's tag, which its message keeps, never matches another roll later.
 * @template T
 * @param {object} command                      The player's roll, with its id and dice.
 * @param {(plan: DicePlan) => Promise<T>} make  Makes the roll.
 * @returns {Promise<T>}
 */
export async function withPlan(command, make) {
  const plan = new DicePlan(command);
  plans.set(command.id, plan);
  try {
    return await make(plan);
  } finally {
    plan.ended = true;
    if ( plans.get(command.id) === plan ) plans.delete(command.id);
  }
}

/**
 * The plan of the player's roll a roll is tagged for, while it's being made.
 * @param {unknown} tag   The roll's tag, from its options.
 * @returns {DicePlan|undefined}
 */
function planFor(tag) {
  return (typeof tag === "string") ? plans.get(tag) : undefined;
}

/**
 * Since 0.44.0, let later-dice.mjs say which rolls are later ones of a typed roll's run, and ask
 * for a die thrown again: registered once, as the dice are set up.
 * @param {object} later   `{stepOf, again, thrown, costOf, checking, selfTest}`.
 * @returns {void}
 */
export function registerLaterDice(later) {
  laterDice = later;
}

/**
 * Is a roll one of its plan's own step, since 0.44.0: the first rolls dnd5e built for a player's
 * roll, as a damage's own, never a later roll of its run?
 * @param {Roll} roll
 * @returns {boolean}
 */
export function isOwnRoll(roll) {
  return ownRolls.has(roll);
}

/**
 * Is a player's roll being made now, its plan alive, since 0.44.0?
 * @param {string} id   The roll's id.
 * @returns {boolean}
 */
export function planAlive(id) {
  return plans.has(id);
}

/**
 * Since 0.44.0, dnd5e's consumption target class whose `resolveCost` this file wraps, once it does:
 * null where this dnd5e has none to wrap, and the dice a use spends can't be told apart.
 * @returns {Function|null}
 */
export function costTargetClass() {
  return costTarget;
}

/**
 * Work out, since 0.44.0, what a use would spend, with its configuration marked as the module's own
 * check, thrown away: a dice cost dnd5e rolls for it is Foundry's computer dice, never the
 * Gamemaster's Manual Dice nor a player's ask, nor taken for a run's cost. The mark is gone once
 * it's worked out, so that the use itself, spending with the same configuration, spends as ever.
 * @template T
 * @param {object} config            The use's configuration, as `_prepareUsageConfig` gave it.
 * @param {() => Promise<T>} check   dnd5e's working out, with it.
 * @returns {Promise<T>}
 */
export async function costCheck(config, check) {
  if ( !config || (typeof config !== "object") ) return check();
  config[COST_CHECK] = true;
  try {
    return await check();
  } finally {
    delete config[COST_CHECK];
  }
}

/**
 * Mark, since 0.44.0, a use the module hands to Midi-QOL as a check until dnd5e begins spending it:
 * Midi's own use works out what the use would spend, from the very usage it's given, and throws that
 * away (its `checkAutoConsume`, as the module's uses from the app consume without a dialog), before
 * dnd5e's use spends it. A dice cost rolled for that is Foundry's computer dice, never asked of
 * anyone nor taken for a run's cost, as the module's own check's is (`costCheck`). The mark goes from
 * the configuration dnd5e spends with as it begins spending (`dnd5e.preActivityConsumption`,
 * `spendingBegins`), so that the use itself spends as ever: its cost the Gamemaster's dice, or a
 * typed run's asked of its player.
 * @template {object} T
 * @param {T} usage   What the module hands to Midi's `use`.
 * @returns {T}       The same, marked.
 */
export function checkedUntilSpent(usage) {
  if ( usage && (typeof usage === "object") ) usage[COST_CHECK] = true;
  return usage;
}

/**
 * dnd5e begins spending what a use spends, since 0.44.0: its configuration is no longer a check
 * (`checkedUntilSpent`), so that a dice cost dnd5e rolls for it is rolled as ever; and, since
 * 0.49.0, it says its spending has begun (`COST_BEGUN`), so that no cost of it is taken for
 * Midi-QOL's check of a reaction it looks for (`isReactionLookup`), and, since 0.53.0, no cost of it
 * is taken for Midi's check of a use or of another activity (`isMidiSpendingCheck`).
 * @param {Activity} activity
 * @param {object} usageConfig
 * @returns {void}
 */
function spendingBegins(activity, usageConfig) {
  if ( !usageConfig || (typeof usageConfig !== "object") ) return;
  delete usageConfig[COST_CHECK];
  usageConfig[COST_BEGUN] = true;
}

/**
 * dnd5e has worked out what a use spends, since 0.49.0, every dice cost of it rolled: its
 * configuration no longer says its spending has begun.
 * @param {Activity} activity
 * @param {object} usageConfig
 * @returns {void}
 */
function spendingWorkedOut(activity, usageConfig) {
  if ( usageConfig && (typeof usageConfig === "object") ) delete usageConfig[COST_BEGUN];
}

/**
 * Is a dice cost Midi-QOL's check of a reaction it looks for, since 0.49.0? As Midi looks for the
 * reactions a creature could take, attacked, hit, missed, damaged, healed or making a save, it works
 * out what each would spend, keeps only whether that could be paid, and throws the rest away (its
 * `doReactions`): for each activity a reaction activates, as Midi reads that (its
 * `effectiveActivationType`, a Cast activity's being its spell's, or the activity's own activation
 * where it isn't one of Midi's and has none; by any activation with "reaction" in its name, Midi's
 * older "reactiondamage", "reactionmanual" and "reactionpreattack" among them), with a configuration
 * that creates nothing, never handed to dnd5e's own spending. Told by exactly that, with Midi-QOL
 * active: so a reaction taken, whose configuration dnd5e has begun spending (`spendingBegins`), a
 * linked activity's among it, is rolled as ever, and so is any other check, Midi's or anyone's, a
 * cost rolled with no configuration among them. A Midi-QOL that looks otherwise, as its line for
 * dnd5e 6 may, is left to roll as it does.
 * @param {Activity} activity   The consumption target's.
 * @param {object} [config]     The configuration dnd5e's roll of the cost was given.
 * @returns {boolean}
 */
function isReactionLookup(activity, config) {
  if ( !config || (typeof config !== "object") ) return false;
  if ( (config.create !== false) || (config[COST_BEGUN] === true) ) return false;
  if ( game.modules.get("midi-qol")?.active !== true ) return false;
  const activation = activity?.effectiveActivationType ?? activity?.activation?.type;
  return (typeof activation === "string") && activation.includes("reaction");
}

/**
 * Is a dice cost Midi-QOL's check of what a use would spend, since 0.53.0? Before its use spends
 * without its dialog, Midi works the cost out from the use's own configuration, which carries its
 * workflow, and throws that away (its `checkAutoConsume`); before it spends the other activity it
 * pairs with an attack, in its workflow or from its card's button, it works that out with a
 * configuration that spends resources alone (`checkOtherActivityConsumption`,
 * `#consumeOtherActivity`), and throws that away too. Told by exactly that, with Midi-QOL active, of
 * a configuration dnd5e hasn't begun spending (`spendingBegins`): dnd5e's own lists the targets it
 * spends, never `true`. So the use itself, a reaction taken among them, spends as ever, its cost
 * rolled once with the dice settings of whoever makes it. A Midi-QOL that builds its checks
 * otherwise leaves them to roll as Midi rolls them.
 * @param {object} [config]   The configuration dnd5e's roll of the cost was given.
 * @returns {boolean}
 */
function isMidiSpendingCheck(config) {
  if ( !config || (typeof config !== "object") || (config[COST_BEGUN] === true) ) return false;
  if ( game.modules.get("midi-qol")?.active !== true ) return false;
  const Workflow = globalThis.MidiQOL?.Workflow;
  if ( (typeof Workflow === "function") && (config.workflow instanceof Workflow) ) return true;
  const consume = config.consume;
  return (consume?.resources === true) && (consume.spellSlot === false) && (consume.action === false);
}

/* -------------------------------------------- */
/*  Rolling                                     */
/* -------------------------------------------- */

/**
 * Give a die of a tagged roll the next value the player rolled for it. Only a die's first roll is
 * the player's: a reroll or an explosion is Foundry's, so a player can't stock values for them.
 * Foundry rolls one with `reroll` or `explode`, as its `r`, `rr`, `x` and `xo` modifiers do, which
 * the self-test checks. Since 0.42.0 one of the roll's own dice, once the player's own of its faces
 * are used, takes a value they typed for an effect's die of its faces and sign, such as Bless's.
 * Since 0.44.0 a die of a later roll takes a value given for its own term alone; and a die of a
 * typed roll's, or a later roll's, thrown again, may wait for the value its player gives for it
 * (later-dice.mjs), Foundry's own where none is given: so it returns a Promise, as Foundry's own
 * `_roll` may. Only where the throw it follows, the one that exploded or is rerolled, took its
 * player's value: Foundry adds each result once its `_roll` has given it, so each throw's is noted
 * by the index its result takes, which the self-test checks [core, unverified]; a die Foundry's
 * computer threw, and each it throws again, is Foundry's computer dice, never asked.
 * @this {DiceTerm}
 * @param {Function} wrapped   Foundry's own roll of the die.
 * @param {...any} args
 * @returns {number|undefined|Promise<number|undefined>}
 */
function plannedRoll(wrapped, ...args) {
  const [options] = args;
  const first = !options?.reroll && !options?.explode && !options?.minimize && !options?.maximize;
  // A later roll's dice take what was given for their own terms, never its plan's.
  const plan = termPlans.get(this) ?? (laterRolls.has(this._root) ? undefined : planFor(this._root?.options?.[ROLL_TAG]));
  // The result this throw makes, once Foundry has it: whether it's its player's is noted by its index.
  const index = Array.isArray(this.results) ? this.results.length : 0;
  if ( first ) {
    const value = plan?.take(this.faces, termSigns.get(this));
    notePlayerThrow(this, index, value !== undefined);
    if ( value !== undefined ) return value;
    return wrapped(...args);
  }
  // Since 0.44.0, a typed roll's die thrown again is asked of its player, where it can be, and only
  // where the throw it follows took their value: never a die Foundry's computer threw.
  const again = (!options?.minimize && !options?.maximize && laterDice && followsPlayerThrow(this, options))
    ? laterDice.again(this, options?.explode ? "explode" : "reroll", plan ?? null) : null;
  if ( again ) {
    return again.then(value => {
      notePlayerThrow(this, index, value !== undefined);
      return value ?? wrapped(...args);
    });
  }
  notePlayerThrow(this, index, false);
  return wrapped(...args);
}

/**
 * Note, since 0.44.0, whether a die's throw took its player's value, by the index of the result it
 * makes, as Foundry adds each result once its `_roll` has given it.
 * @param {DiceTerm} term
 * @param {number} index
 * @param {boolean} players
 * @returns {void}
 */
function notePlayerThrow(term, index, players) {
  const throws = playerThrows.get(term) ?? [];
  throws[index] = players;
  playerThrows.set(term, throws);
}

/**
 * Does a die thrown again, since 0.44.0, follow a throw that took its player's value: the one that
 * exploded, or is rerolled, the latest of the term's results Foundry marks so as it throws it again,
 * as its explode and reroll modifiers do?
 * @param {DiceTerm} term
 * @param {object} [options]   `{explode}` or `{reroll}`.
 * @returns {boolean}
 */
function followsPlayerThrow(term, options) {
  const mark = options?.explode ? "exploded" : "rerolled";
  const results = Array.isArray(term.results) ? term.results : [];
  const index = results.findLastIndex(result => result?.[mark] === true);
  return (index !== -1) && (playerThrows.get(term)?.[index] === true);
}

/**
 * Evaluate a tagged roll without asking anyone for its dice, as a Gamemaster's manual dice would:
 * they are the player's. Its dice are noted with its plan, in case they don't know their roll, and
 * since 0.42.0 with whether each adds or takes away, for the dice its effects add. And a roll its
 * player typed in, saying they rerolled at the table, keeps none of the rerolls of the dice they
 * typed (`keepTypedRerolls`): by now dnd5e has expanded its advantage and configured it. Since 0.44.0
 * a later roll of a typed roll's run is evaluated as `laterEvaluate` has it, and a dice cost of the
 * module's own check, and, since 0.49.0, of Midi-QOL's check of a reaction it looks for
 * (`isReactionLookup`), with Foundry's computer dice alone.
 * @this {Roll}
 * @param {Function} wrapped   Foundry's own evaluation.
 * @param {object} [options]
 * @param {...any} rest
 * @returns {Promise<Roll>}
 */
function taggedEvaluate(wrapped, options={}, ...rest) {
  // Since 0.44.0, a dice cost of the module's own check, and, since 0.49.0, of Midi-QOL's check of
  // a reaction it looks for (`isReactionLookup`), is Foundry's computer dice, asked of no one.
  if ( checkRolls.has(this) ) return wrapped({ ...options, allowInteractive: false }, ...rest);
  const later = laterDice?.stepOf(this) ?? null;
  if ( later ) return laterEvaluate(this, later, wrapped, options, rest);
  const plan = planFor(this.options?.[ROLL_TAG]);
  if ( !plan ) return wrapped(options, ...rest);
  const { DiceTerm } = foundry.dice.terms;
  const taken = subtractedTerms(this.terms);
  for ( const term of this.terms ) {
    if ( !(term instanceof DiceTerm) ) continue;
    termPlans.set(term, plan);
    termSigns.set(term, taken.has(term) ? -1 : 1);
  }
  if ( keepsRerolls(plan.command) ) keepTypedRerolls(this, plan);
  // Damage the player chose at its highest has every die at its highest, Foundry's own too.
  const maximize = DAMAGE_COMMANDS.has(plan.command.kind) && (plan.command.modifiers?.maximize === true);
  const made = wrapped({ ...options, allowInteractive: false, ...(maximize && { maximize: true }) }, ...rest);
  // Since 0.44.0 an ask for a die of it thrown again answers once it's thrown.
  if ( !laterDice ) return made;
  return Promise.resolve(made).finally(() => laterDice.thrown(this));
}

/**
 * Around dnd5e's roll of a dice cost, since 0.44.0, `ConsumptionTargetData#resolveCost`, which is
 * passed the use's configuration: for the module's own check of what a use would spend
 * (`costCheck`), Midi-QOL's of a use the module hands it (`checkedUntilSpent`), Midi's of a typed
 * roll's run's other activity, since 0.49.0 its check of a reaction it looks for
 * (`isReactionLookup`), or, since 0.53.0, its check of a use or of the other activity it pairs with
 * an attack (`isMidiSpendingCheck`), each thrown away, or a run's own spending (later-dice.mjs), the
 * roll is built unevaluated, noted, then evaluated, as dnd5e would have evaluated it; any other, as
 * dnd5e has it.
 * @this {object}              The consumption target.
 * @param {Function} wrapped   dnd5e's own.
 * @param {object} [options]   `{config, evaluate, ...}`, as dnd5e's.
 * @param {...any} rest
 * @returns {Promise<Roll>|Roll}
 */
function resolveCost(wrapped, options, ...rest) {
  const config = options?.config;
  const check = (config?.[COST_CHECK] === true) || (laterDice?.checking?.(this.activity) === true)
    || isReactionLookup(this.activity, config) || isMidiSpendingCheck(config);
  const later = (!check && config && laterDice?.costOf) ? laterDice.costOf(config) : null;
  if ( !check && !later ) return wrapped(options, ...rest);
  const roll = wrapped({ ...options, evaluate: false }, ...rest);
  if ( (options?.evaluate === false) || !(roll instanceof foundry.dice.Roll) ) return roll;
  if ( check ) checkRolls.add(roll);
  else later(roll);
  return roll.evaluate();
}

/**
 * Evaluate a later roll of a typed roll's run, since 0.44.0, once its player has answered, or the
 * wait is over: each of its own dice terms takes the values given for it, die by die, and every other
 * die, as one left out, is Foundry's computer dice, never the Gamemaster's manual dice. What it's
 * given is never its plan's, should it be tagged with one.
 * @param {Roll} roll
 * @param {object} later       The step's handle, `values(roll)` giving each term's values.
 * @param {Function} wrapped   Foundry's own evaluation.
 * @param {object} options
 * @param {any[]} rest
 * @returns {Promise<Roll>}
 */
async function laterEvaluate(roll, later, wrapped, options, rest) {
  let values = null;
  try {
    values = await later.values(roll);
  } catch {
    values = null;
  }
  const { DiceTerm } = foundry.dice.terms;
  laterRolls.add(roll);
  for ( const term of roll.terms ) {
    if ( term instanceof DiceTerm ) termPlans.set(term, new TermValues(values?.get(term) ?? [], later));
  }
  try {
    return await wrapped({ ...options, allowInteractive: false }, ...rest);
  } finally {
    laterDice?.thrown?.(roll);
  }
}

/**
 * Does a player's roll take the values they typed for the dice their character's effects add, since
 * 0.42.0: one they typed in, never the Gamemaster's, once the self-test has checked that those reach
 * their dice? The self-test's own rolls do before.
 * @param {object} command
 * @returns {boolean}
 */
function takesEffectDice(command) {
  return (command.typed === true) && (command.by !== "gm") && Array.isArray(command.effectDice)
    && ((diceStatus.effectDice === true) || (command[TESTING] === true));
}

/* -------------------------------------------- */
/*  Rerolls made at the table                   */
/* -------------------------------------------- */

/**
 * The commands of a die's modifiers that roll it again for a lower face, which a player who typed the
 * die rerolled at the table instead.
 * @type {string[]}
 */
const REROLLS = ["reroll", "rerollRecursive"];

/**
 * Does a player's roll keep their typed dice as they typed them, since 0.42.0: one they typed in and
 * say they rerolled at the table, `rerolls: "kept"`, never the Gamemaster's, once the self-test has
 * checked that a die keeps no reroll it's had dropped? The self-test's own rolls do before.
 * @param {object} command
 * @returns {boolean}
 */
function keepsRerolls(command) {
  return (command.typed === true) && (command.rerolls === "kept") && (command.by !== "gm")
    && ((diceStatus.keptRerolls === true) || (command[TESTING] === true));
}

/**
 * Drop the rerolls, `r` and `rr`, a Halfling's `r1=1` among them, of each of a roll's own die terms
 * the player typed every die of, in order, before any is thrown: the die they typed is the one they
 * kept at the table. A term with a die they didn't type, as a d20 Midi-QOL's advantage adds as the
 * roll is made or one of a size whose values have run out, keeps its rerolls, and the terms after it
 * of its size too, so that Foundry rerolls its own die. What a term keeps, drops, raises, lowers or
 * counts, and its explosions, are left as they are. The roll's formula is then written again, for its
 * card to show the roll as made.
 * @param {Roll} roll   Built, configured and about to be evaluated.
 * @param {DicePlan} plan
 */
function keepTypedRerolls(roll, plan) {
  const { DiceTerm } = foundry.dice.terms;
  // The player's values left for the terms not yet read, by faces.
  const left = new Map();
  let dropped = false;
  for ( const term of roll.terms ) {
    if ( !(term instanceof DiceTerm) || !Number.isInteger(term.number) ) continue;
    const { faces } = term;
    const values = left.get(faces) ?? plan.remaining(faces);
    if ( values < term.number ) {
      left.set(faces, 0);
      continue;
    }
    left.set(faces, values - term.number);
    const commands = term.constructor.MODIFIERS ?? {};
    const known = Object.keys(commands).sort((a, b) => b.length - a.length);
    const kept = (term.modifiers ?? []).filter(modifier => !modifierCommands(String(modifier), known)
      .some(([command]) => REROLLS.includes(commands[command])));
    if ( kept.length === (term.modifiers ?? []).length ) continue;
    term.modifiers = kept;
    dropped = true;
  }
  if ( dropped ) roll.resetFormula();
}

/**
 * Before dnd5e builds a roll for a player's roll: tag it, if only its process is, and roll it as
 * the player chose, if they chose, as dnd5e's roll dialog would; and add what they added, as the
 * dialog's situational bonus. That goes first, after the d20, so that the player's dice for it
 * aren't taken by a bonus of the same dice, such as Bless's d4, which Foundry rolls. Only a d20 roll
 * is changed so. Damage is rolled as it is, but as the kind of damage the player chose, where it
 * offers a choice: anything added to it would take a critical hit's extra dice, and be added once
 * for each of its parts. A hit die's formula is written with its die outside dnd5e's `max`, where
 * the player's die can reach it, coming to the same.
 * @param {object} process   The roll process's configuration.
 * @param {object} config    The roll's configuration.
 * @param {number} index     The roll's place among the process's rolls.
 */
function onBuildRollConfig(process, config, index) {
  const tag = tagOf(process, config, index);
  const plan = planFor(tag);
  if ( !plan || !config ) return;
  config.options ??= {};
  config.options[ROLL_TAG] = tag;
  const hookNames = process?.hookNames ?? [];
  if ( hookNames.includes("hitDie") ) {
    if ( (index === 0) && (plan.command.kind === "hitDie") ) {
      config.parts = (config.parts ?? []).map(part => hitDieFormula(part, config.data) ?? part);
    }
    return;
  }
  if ( hookNames.includes("damage") ) {
    const type = plan.command.types?.[index];
    if ( (typeof type === "string") && config.options.types?.includes(type) ) config.options.type = type;
    return;
  }
  if ( !hookNames.includes("d20Test") ) return;
  const { mode, explicit, extras } = plan.command;
  if ( explicit ) config.options.advantageMode = mode;
  const situational = extrasFormula(extras);
  if ( situational && !config.parts?.includes("@situational") ) {
    config.parts = ["@situational", ...(config.parts ?? [])];
    config.data ??= {};
    config.data.situational = situational;
  }
}

/**
 * The rolls tagged on their process whose dialog a player's roll never opens, whatever asked for
 * it: damage, a hit die and a utility's own roll.
 * @type {string[]}
 */
const UNASKED = ["damage", "hitDie", "formula"];

/**
 * Before a player's damage, hit die or utility's roll is rolled, roll it without dnd5e's dialog,
 * whatever asked for it, as Midi-QOL does for a choice of damage types, and a utility set to prompt
 * for its roll does: the player chose, in the app.
 * @param {object} process   The roll process's configuration.
 * @param {object} dialog    The roll dialog's configuration.
 */
function onPreRoll(process, dialog) {
  if ( !UNASKED.some(name => process?.hookNames?.includes(name)) || !dialog ) return;
  if ( planFor(process[ROLL_TAG]) ) dialog.configure = false;
}

/**
 * The player's roll a roll being built is for, if any: as tagged on the roll itself, as checks and
 * dnd5e's attacks are; or on its process, as damage is, whose rolls dnd5e makes up itself; or on
 * the Midi-QOL workflow it's rolled in, for the attack Midi rolls once the item is used.
 * @param {object} process   The roll process's configuration.
 * @param {object} config    The roll's configuration.
 * @param {number} index     The roll's place among the process's rolls.
 * @returns {string|undefined}
 */
function tagOf(process, config, index) {
  const own = config?.options?.[ROLL_TAG];
  if ( typeof own === "string" ) return own;
  if ( typeof process?.[ROLL_TAG] === "string" ) return process[ROLL_TAG];
  if ( (index === 0) && process?.hookNames?.includes("attack") ) {
    const midi = process.workflow?.workflowOptions?.[ROLL_TAG] ?? process.midiOptions?.workflowOptions?.[ROLL_TAG];
    if ( typeof midi === "string" ) return midi;
  }
  return undefined;
}

/**
 * Once dnd5e has built a tagged roll, keep how the player chose to roll it, whatever changed it
 * since, as a module granting advantage might; and change the first of a player's damage rolls, a
 * use's or a description's, as they chose in the app, once: another damage roll made with them
 * after, as Midi-QOL's other damage, is left as it is. A hit die, a utility's roll, a description's
 * roll, since 0.36.0 a recharge or since 0.44.0 a plain roll of the dice tray another module changed
 * so that the player's dice can't reach it, as inside a function, is called off: nothing is spent or
 * healed, and nothing posted; so is damage that, built and changed, can't take every die the player
 * rolled for it, as where a module added dice to it afterwards otherwise than planned, or a die more
 * was chosen of a part with none of its own. Since 0.32.0 a d20 roll then takes no more of the
 * player's d20s than it throws first (`fitD20s`). Since 0.44.0 the first step tagged for a plan is
 * its own (`isOwnRoll`): a later one, as Midi-QOL's other damage, is its run's. Since 0.64.0 a
 * utility's roll and the others that aren't damage have their numbers of dice worked out before
 * they're counted, as the sheet has them: dnd5e builds one from its formula as it's written.
 * @param {Roll[]} rolls
 * @returns {boolean|void}   False to call the roll off.
 */
function onRollConfiguration(rolls) {
  const own = planFor(rolls?.[0]?.options?.[ROLL_TAG]);
  if ( own && !own.ownStep ) {
    own.ownStep = true;
    for ( const roll of rolls ) {
      if ( planFor(roll.options?.[ROLL_TAG]) === own ) ownRolls.add(roll);
    }
  }
  const damage = own;
  if ( DAMAGE_COMMANDS.has(damage?.command.kind) && !damage.configured ) {
    damage.configured = true;
    reshapeDamage(rolls[0], damage.command.modifiers);
    const own = rolls.filter(roll => planFor(roll.options?.[ROLL_TAG]) === damage);
    if ( !takesAllDice(own, damage.command.dice) ) {
      damage.refusal = "dice";
      return false;
    }
  }
  for ( const [index, roll] of (rolls ?? []).entries() ) {
    const plan = planFor(roll.options?.[ROLL_TAG]);
    if ( DAMAGE_COMMANDS.has(plan?.command.kind) ) continue;
    if ( ["hitDie", "formula", "textRoll", "recharge", "plainRoll"].includes(plan?.command.kind) ) {
      if ( index !== 0 ) continue;
      workOutDice(roll, { drop: true });
      if ( !takesPlayersDice(roll, plan.command.dice) ) {
        plan.refusal = "dice";
        return false;
      }
      continue;
    }
    if ( !plan ) continue;
    const { explicit, mode } = plan.command;
    if ( explicit && (roll.options.advantageMode !== mode) ) {
      roll.options.advantageMode = mode;
      roll.configureModifiers?.();
    }
    fitD20s(plan, roll);
  }
}

/**
 * How many d20s a built d20 roll throws first: its number, times one more than its advantage's
 * count, as dnd5e expands it (basic-die.mjs's expandAdvantage). Null where it can't be told.
 * @param {Roll} roll
 * @returns {number|null}
 */
function firstD20s(roll) {
  const die = roll?.d20;
  if ( !die || !Number.isInteger(die.number) ) return null;
  const match = (die.modifiers ?? []).map(modifier => /^(adv|dis)(\d*)/i.exec(modifier)).find(Boolean);
  return die.number * (match ? 1 + parseInt(match[2] || 1) : 1);
}

/**
 * Leave the d20s a built roll throws first only as many of the player's values as it takes, so a
 * d20 they added keeps its own: as when they sent three for Elven Accuracy and the roll has none.
 * Never adds any.
 * @param {DicePlan} plan
 * @param {Roll} roll
 */
function fitD20s(plan, roll) {
  if ( plan.d20Fitted ) return;
  plan.d20Fitted = true;
  const given = plan.command.dice?.[0];
  const need = firstD20s(roll);
  if ( (given?.faces !== 20) || (need === null) || (given.results.length <= need) ) return;
  plan.queues.get(20)?.splice(need, given.results.length - need);
}

/**
 * Can a roll take every die the player rolled for it: has it as many dice of each size as they
 * rolled, among its own, outside any function or parentheses?
 * @param {Roll} roll   Built, not yet rolled.
 * @param {{faces: number, results: number[]}[]} dice
 * @returns {boolean}
 */
function takesPlayersDice(roll, dice) {
  return takesAllDice([roll], dice);
}

/**
 * Can rolls made together, as a damage roll's parts, take every die the player rolled for them:
 * have they at least as many dice of each size as they rolled, among their own, outside any
 * function or parentheses? A die more of theirs, such as a d4 for Bless, is Foundry's to roll. A
 * die with modifiers counts as its number, its first throw: what they roll again is Foundry's.
 * @param {Roll[]} rolls   Built, not yet rolled.
 * @param {{faces: number, results: number[]}[]} dice
 * @returns {boolean}
 */
function takesAllDice(rolls, dice) {
  const { DiceTerm } = foundry.dice.terms;
  const thrown = new Map();
  for ( const term of rolls.flatMap(roll => roll.terms) ) {
    if ( (term instanceof DiceTerm) && Number.isInteger(term.number) ) {
      thrown.set(term.faces, (thrown.get(term.faces) ?? 0) + term.number);
    }
  }
  const rolled = new Map();
  for ( const { faces, results } of dice ?? [] ) rolled.set(faces, (rolled.get(faces) ?? 0) + results.length);
  return Array.from(rolled).every(([faces, number]) => (thrown.get(faces) ?? 0) >= number);
}

/**
 * dnd5e's formula for a hit die, `max(least, 1dX + @abilities.con.mod)`, which the player's die
 * can't reach inside its `max`, written with the die outside it, coming to the same: the die at
 * least as high as it must be for the total to reach the least, then the modifier, such as
 * `1d8min4 + @abilities.con.mod` for a Constitution of -3. A die no face of which reaches it
 * always comes to the least. Null for any other formula, such as one a module wrote.
 * @param {string} part   The roll's part, as dnd5e wrote it.
 * @param {object} data   The roll's data, with the character's Constitution modifier.
 * @returns {string|null}
 */
function hitDieFormula(part, data) {
  const match = /^max\(\s*(\d+)\s*,\s*1d(\d+)\s*\+\s*@abilities\.con\.mod\s*\)$/.exec(String(part ?? "").trim());
  const mod = Number(data?.abilities?.con?.mod);
  if ( !match || !Number.isInteger(mod) ) return null;
  const least = Number(match[1]);
  const faces = Number(match[2]);
  const lowest = least - mod;
  if ( lowest <= 1 ) return `1d${faces} + @abilities.con.mod`;
  if ( lowest <= faces ) return `1d${faces}min${lowest} + @abilities.con.mod`;
  // Foundry raises a die no higher than its faces.
  const rest = least - faces;
  return `1d${faces}min${faces} ${(rest < 0) ? "-" : "+"} ${Math.abs(rest)}`;
}

/**
 * What a player added to a roll, as a formula: such as "1d4 - 1". Only dice and numbers, never
 * anything a player typed.
 * @param {object[]} [extras]   Each `{sign, count, sides}` or `{sign, flat}`.
 * @returns {string}
 */
function extrasFormula(extras=[]) {
  return extras.map((term, index) => {
    const text = ("flat" in term) ? String(term.flat) : `${term.count}d${term.sides}`;
    if ( index === 0 ) return (term.sign < 0) ? `-${text}` : text;
    return `${(term.sign < 0) ? "-" : "+"} ${text}`;
  }).join(" ");
}

/**
 * The dice a roll will throw, before it's rolled, for a player to roll them in the app: each die
 * term's faces and number, in order, those of a critical hit's critical damage, which dnd5e adds
 * after the roll's own, marked `added`, and those the roll takes away, as Reduce's −1d4, marked
 * `subtracted`; a die may be both. A die with modifiers, such as `2d6r<=2`, `1d6x` or `4d6kh3`, is
 * planned as its number, the first throw the player rolls; a die its modifiers roll again is
 * Foundry's. A roll can't be planned when one of its dice can't be known beforehand: dice inside
 * parentheses or a function, a number of dice or a size still to be worked out (`workOutDice`), or
 * a die a player can't roll, such as a d3. Foundry then rolls all of them.
 * @param {Roll} roll   Built, not yet evaluated.
 * @returns {{plannable: boolean, dice: {faces: number, number: number, added?: true, subtracted?: true}[]}}
 */
export function plannedDice(roll) {
  const { DiceTerm } = foundry.dice.terms;
  const taken = subtractedTerms(roll.terms);
  const dice = [];
  for ( const term of roll.terms ) {
    if ( term instanceof DiceTerm ) {
      const { faces, number } = term;
      // One still a roll of its own isn't known, whatever Foundry says it totals until it's rolled.
      const unknown = [term._number, term._faces].some(each => each instanceof foundry.dice.Roll);
      if ( unknown || !Number.isInteger(number) || (number < 0) || (number > 40) || !DIE_FACES.has(faces) ) {
        return { plannable: false, dice: [] };
      }
      if ( number > 0 ) dice.push({
        faces, number, ...(criticalDamageTerm(term) && { added: true }), ...(taken.has(term) && { subtracted: true })
      });
    }
    // A die within brackets or a function: a d before a number or a bracket, but not round()'s.
    else if ( /(?<![a-z])d[\d(]/i.test(term.formula ?? term.expression ?? "") ) return { plannable: false, dice: [] };
  }
  return { plannable: true, dice };
}

/**
 * Work out each number of dice, and each size, a roll has written as a sum in brackets, as in
 * `(@item.level)d6` or `5d8 + (0 * 2)d8`. Foundry keeps one as a roll of its own, on the die's
 * `_number` or `_faces`, and works it out only as the die is thrown: until then nothing says how
 * many dice there are. Each is put in its place as the number it comes to, and the roll's formula
 * written again, `2d6` and `5d8 + 0d8`. A sum that is itself rolled, as in `(1d4)d6`, or comes to
 * less than none, to part of a die or to no number at all, stays as it's written. Since 0.64.0.
 * @param {Roll} roll   Built, not yet rolled.
 * @param {object} [options={}]
 * @param {boolean} [options.drop=false]   Leave out each die there are none of too, as that `0d8`.
 */
export function workOutDice(roll, { drop=false }={}) {
  const { DiceTerm } = foundry.dice.terms;
  let changed = false;
  for ( const term of roll.terms ) {
    if ( !(term instanceof DiceTerm) ) continue;
    for ( const name of ["_number", "_faces"] ) {
      const sum = term[name];
      const total = totalOf(sum);
      if ( total === null ) continue;
      term[name] = total;
      // Foundry keeps the flavor of `1d(2 * 3)[fire]` with its size: the die's from now on.
      if ( sum.terms[0]?.flavor ) term.options.flavor ||= sum.terms[0].flavor;
      changed = true;
    }
  }
  if ( drop && dropNone(roll.terms) ) changed = true;
  if ( changed ) roll.resetFormula();
}

/**
 * How many dice, or what size, a die's own roll of it comes to: a whole number, none or more. Null
 * for one with dice in it, or that comes to anything else, and for a number that's no roll.
 * @param {Roll|number} sum   A die's `_number` or `_faces`.
 * @returns {number|null}
 */
function totalOf(sum) {
  if ( !(sum instanceof foundry.dice.Roll) || !sum.isDeterministic ) return null;
  try {
    // A copy is worked out: one left in its place is still Foundry's to work out.
    const { total } = sum.clone().evaluateSync();
    return (Number.isInteger(total) && (total >= 0)) ? total : null;
  } catch {
    return null;
  }
}

/**
 * Leave out each die of a roll's own there are none of, as the `0d8` of `5d8 + 0d8`, which adds
 * nothing and which the app can't read: with the sign before it, or where it's the first with the +
 * after it. One bound by another operator, as `*`, stays, and so do the first before a - and one
 * that is all there is, any sign before it left out: a roll of nothing isn't one Foundry can throw.
 * @param {RollTerm[]} terms   The roll's, changed in place.
 * @returns {boolean}          Whether it left any out.
 */
function dropNone(terms) {
  const { DiceTerm, OperatorTerm } = foundry.dice.terms;
  const free = term => !(term instanceof OperatorTerm) || ["+", "-"].includes(term.operator);
  const before = terms.length;
  for ( let at = terms.length - 1; at >= 0; at-- ) {
    if ( !(terms[at] instanceof DiceTerm) || (terms[at]._number !== 0) ) continue;
    if ( !free(terms[at - 1]) || !free(terms[at + 1]) ) continue;
    if ( at > 0 ) terms.splice(at - 1, (terms.length > 2) ? 2 : 1);
    else if ( terms[1]?.operator === "+" ) terms.splice(0, 2);
  }
  return terms.length < before;
}

/**
 * Can this world plan the dice of a part of damage, built as dnd5e builds one, for a player to roll
 * them: every die one a player rolls, none inside parentheses or a function, as Foundry's parser
 * may put a leading −1d4? Such damage is Foundry's to roll where it's an attack's, and isn't
 * offered where it's a description's. One that can't be built can't be planned.
 * @param {string} formula   Resolved, with no data left in it.
 * @returns {boolean}
 */
export function plannableDamage(formula) {
  const DamageRoll = CONFIG.Dice?.DamageRoll;
  if ( !DamageRoll ) return true;
  try {
    return plannedDice(new DamageRoll(formula, {}, {})).plannable;
  } catch {
    return false;
  }
}

/**
 * The dice a roll's terms take away, as dnd5e reads the signs of damage when it adds it up
 * (aggregate-damage-rolls.mjs: chunkTerms): a + or a - ends a group of terms, each - turns the sign
 * over, and *, / and % keep terms together, so that "5 - 2 * 1d4" takes its d4 away.
 * @param {RollTerm[]} terms
 * @returns {Set<DiceTerm>}
 */
export function subtractedTerms(terms) {
  const { DiceTerm, OperatorTerm } = foundry.dice.terms;
  const taken = new Set();
  let negative = false;
  // The sign of the group being read, once it has a term.
  let chunk = null;
  for ( const term of terms ?? [] ) {
    if ( (term instanceof OperatorTerm) && ["+", "-"].includes(term.operator) ) {
      if ( chunk !== null ) {
        chunk = null;
        negative = false;
      }
      if ( term.operator === "-" ) negative = !negative;
      continue;
    }
    chunk ??= negative;
    if ( chunk && (term instanceof DiceTerm) ) taken.add(term);
  }
  return taken;
}

/**
 * Does damage, as its preview has it, take any of its dice away, as Reduce's −1d4 does? Such damage
 * isn't rolled at its highest, which would take the most away. Damage whose dice can't be planned
 * has none to mark: its rolls' formulas say, as `formulaTakesAway` reads them.
 * @param {{plannable: boolean, rolls: {dice: object[], formula?: string}[]}} preview
 * @returns {boolean}
 */
export function takesAway(preview) {
  if ( !preview ) return false;
  if ( !preview.plannable ) return preview.rolls.some(roll => formulaTakesAway(roll.formula));
  return preview.rolls.some(roll => roll.dice.some(die => die.subtracted === true));
}

/**
 * Does a roll's formula take a die away, read as it's written, for damage whose dice can't be
 * planned: where a die is in a group of terms that comes out negative, as dnd5e reads the signs of
 * damage (chunkTerms), at each depth of parentheses, each group's own `-` turning it over, and a
 * `-` after `*`, `/` or `%` or opening it too, as in `1d3 + 3 - 1d4`, or the `(1d4 * -1)` Foundry's
 * parser may make of a leading −1d4. `1d3 - 1` takes none away, nor does `- - 1d4`. A die within a
 * function counts as within parentheses. The app reads it so too.
 * @param {string} [formula]
 * @returns {boolean}
 */
export function formulaTakesAway(formula) {
  if ( typeof formula !== "string" ) return false;
  return groupTakesAway(formula.replace(/\[[^\]]*\]/g, ""), false);
}

/**
 * Does a formula, or what's within a pair of parentheses of one, take a die away: one of its groups
 * of terms, parted by a `+`, a `-` or a function's comma between them, coming out negative with a
 * die of its own, or any parentheses within one, read with that group's sign?
 * @param {string} text
 * @param {boolean} negative   It's taken away, or made negative, as a whole.
 * @returns {boolean}
 */
function groupTakesAway(text, negative) {
  let group = { negative: false, own: "", within: [] };
  const groups = [group];
  let depth = 0;
  // What's within the parentheses being read.
  let inner = "";
  // The last character read that isn't a space: a sign after a term parts two groups.
  let before = "";
  for ( const char of text ) {
    if ( "({".includes(char) ) {
      if ( depth++ > 0 ) inner += char;
    }
    else if ( ")}".includes(char) ) {
      if ( depth > 1 ) inner += char;
      else if ( depth === 1 ) {
        group.within.push(inner);
        inner = "";
      }
      depth = Math.max(depth - 1, 0);
    }
    else if ( depth > 0 ) inner += char;
    else if ( "+-,".includes(char) ) {
      if ( (char === ",") || /[\w.)}]/.test(before) ) {
        group = { negative: char === "-", own: "", within: [] };
        groups.push(group);
      }
      else if ( char === "-" ) group.negative = !group.negative;
    }
    else group.own += char;
    if ( char.trim() ) before = char;
  }
  return groups.some(({ negative: turned, own, within }) => {
    const sign = negative !== turned;
    return (sign && /d\d/i.test(own)) || within.some(each => groupTakesAway(each, sign));
  });
}

/**
 * Would damage at its highest still have Foundry roll a die of it again: one that explodes, as
 * `1d6x`, or rerolls on its highest face, as `1d6r6`? The player's dice are each die's first throw,
 * and a die Foundry rolls again isn't at its highest, so such damage isn't rolled at its highest.
 * Its formulas are read as Foundry reads them, each die's modifiers as Foundry splits and applies
 * them, at each depth of parentheses and within functions; one Foundry can't read is taken to
 * explode where a die is followed by an `x` among its modifiers, as the app reads it.
 * @param {string[]} formulas   Each roll's formula, as built.
 * @returns {boolean}
 */
export function unmaximizable(formulas) {
  return (formulas ?? []).some(formula => {
    if ( typeof formula !== "string" ) return false;
    let terms;
    try {
      terms = new foundry.dice.Roll(formula).terms;
    } catch {
      return /d\d+[a-z\d<>=]*x/i.test(formula);
    }
    const { DiceTerm } = foundry.dice.terms;
    return terms.some(term => {
      if ( term instanceof DiceTerm ) return rethrownAtHighest(term);
      // Parentheses hold a formula of their own, and a function or a pool one for each argument,
      // each shorter than the formula they're in, which a term of text isn't.
      const inner = [term.term, ...(Array.isArray(term.terms) ? term.terms : [])];
      return unmaximizable(inner.filter(each => (typeof each === "string") && (each.length < formula.length)));
    });
  });
}

/**
 * Does a die, at its highest, have Foundry roll it again: does one of its modifiers explode it, or
 * reroll it on its highest face? Each modifier is the command Foundry reads it as, or for one it
 * doesn't know as a whole, such as `kx`, each it starts with in turn, as Foundry applies them.
 * @param {DiceTerm} term
 * @returns {boolean}
 */
function rethrownAtHighest(term) {
  const commands = term.constructor.MODIFIERS ?? {};
  const known = Object.keys(commands).sort((a, b) => b.length - a.length);
  const again = ([command, text]) => {
    const method = commands[command];
    if ( ["explode", "explodeOnce"].includes(method) ) return true;
    return ["reroll", "rerollRecursive"].includes(method) && rerollsOn(text, term.faces);
  };
  return (term.modifiers ?? []).some(modifier => modifierCommands(String(modifier), known).some(again));
}

/**
 * The commands Foundry applies a die's modifier as, each with the text it's applied with: the
 * modifier's own letters, as `r` for `r<=2`, where they're a command; or else each command its
 * letters start with in turn, longest first, applied bare.
 * @param {string} modifier
 * @param {string[]} known   The die's commands, longest first.
 * @returns {[string, string][]}
 */
function modifierCommands(modifier, known) {
  let letters = /[a-z]+/i.exec(modifier)?.[0]?.toLowerCase() ?? "";
  if ( known.includes(letters) ) return [[letters, modifier]];
  const found = [];
  while ( letters ) {
    const command = known.find(each => letters.startsWith(each));
    if ( !command ) break;
    found.push([command, command]);
    letters = letters.slice(command.length);
  }
  return found;
}

/**
 * Does a reroll modifier reroll a die showing this face, as Foundry reads it: `r` a 1, `rN` an N,
 * `r<=N` and the like what meets its comparison, and `rM…` none once M is 0?
 * @param {string} modifier   Such as "r<=2" or "rr1".
 * @param {number} face
 * @returns {boolean}
 */
function rerollsOn(modifier, face) {
  const match = /rr?([0-9]+)?([<>=]+)?([0-9]+)?/i.exec(modifier);
  if ( !match ) return false;
  let [, most, comparison, target] = match;
  if ( most && !(target || comparison) ) {
    target = most;
    most = undefined;
  }
  if ( (most !== undefined) && (Number(most) <= 0) ) return false;
  const value = (target !== undefined) ? Number(target) : 1;
  switch ( comparison || "=" ) {
    case "=": return face === value;
    case "<": return face < value;
    case "<=": return face <= value;
    case ">": return face > value;
    case ">=": return face >= value;
    default: return false;
  }
}

/**
 * Is a term one dnd5e added to a critical hit's damage as its critical damage, as an attack's
 * critical damage or a damage activity's: marked so, for it to be taken off when the roll is made
 * again? Midi-QOL marks the dice its rules add beside each die so too, and since 0.32.0 the module
 * marks an app roll's under dnd5e 6, which adds it unmarked (`criticalAsDnd5e`).
 * @param {RollTerm} term
 * @returns {boolean}
 */
function criticalDamageTerm(term) {
  return term.options?.criticalBonusDamage === true;
}

/**
 * Are these the dice a roll throws, as planned: the same dice, in order? None, for one that can't
 * be planned or has no dice. A die with modifiers throws its number of them first, the player's.
 * @param {{faces: number, results: number[]}[]} dice
 * @param {{faces: number, number: number}[]} planned
 * @returns {boolean}
 */
export function matchesDice(dice, planned) {
  if ( dice.length !== planned.length ) return false;
  return dice.every((die, index) => (die.faces === planned[index].faces) && (die.results.length === planned[index].number));
}

/**
 * A utility activity's own roll, such as a d4 of luck, as dnd5e builds it, built but not rolled:
 * with the character's numbers in its formula, such as `1d4 + 3` for `1d4 + @abilities.wis.mod`,
 * and since 0.64.0 its numbers of dice worked out, a die there are none of left out: `3d6kh` for
 * `(@flags.dnd-players-handbook.mirrorImages)d6kh` with three images. Null for an activity with no
 * roll of its own, one Foundry can't read, or one with nothing left, as with no images.
 * @param {Activity} [activity]
 * @returns {Roll|null}
 */
export function formulaRoll(activity) {
  if ( (activity?.type !== "utility") || !activity.roll?.formula ) return null;
  try {
    const roll = new CONFIG.Dice.BasicRoll(activity.roll.formula, activity.getRollData());
    workOutDice(roll, { drop: true });
    return roll.terms.every(term => term._number === 0) ? null : roll;
  } catch {
    return null;
  }
}

/**
 * How many dice a damage roll throws for each die of its own, as this world rolls a critical hit's
 * damage: one, but on a critical hit, such as two, or one where its dice are maximized instead. A
 * player who adds a die to damage in the app throws that many more.
 * @param {object} process   A damage roll's configuration, with whether it's a critical hit's.
 * @param {number} index     The roll's place among its rolls.
 * @returns {number}
 */
export function diceForEach(process, index) {
  const config = process.rolls?.[index];
  if ( !process.isCritical || !config ) return 1;
  const thrown = parts => {
    const [roll] = damageRollsFor({ ...process, rolls: [{ ...config, parts }] });
    return plannedDice(roll).dice[0]?.number ?? 0;
  };
  return Math.max(thrown(["2d6"]) - thrown(["1d6"]), 1);
}

/**
 * The dice damage throws, as its preview has them, changed as its player chose in the app: more of
 * its first roll's first die of its own that it adds, never one it takes away, as many more as
 * `perDie` says for each, or that die another size. Never a die of a critical hit's critical damage,
 * which dnd5e adds afterwards as it is.
 * @param {{plannable: boolean, rolls: {dice: object[], perDie?: number}[]}} preview
 * @param {{extra?: number, faces?: number}} [modifiers]
 * @returns {{faces: number, number: number, added?: true, subtracted?: true}[]|null}   None for
 *   damage that can't be planned; null when there's no such die to change.
 */
export function modifiedDice(preview, modifiers) {
  const planned = preview.plannable ? preview.rolls.flatMap(roll => roll.dice) : [];
  if ( !reshapes(modifiers) || !preview.plannable ) return planned;
  const [first] = preview.rolls;
  // The first roll's dice come first among them all.
  const index = (first?.dice ?? []).findIndex(die => !die.added && !die.subtracted);
  if ( index === -1 ) return null;
  const die = planned[index];
  const number = die.number + ((modifiers.extra ?? 0) * (first.perDie ?? 1));
  return planned.map((each, at) => ((at === index) ? { faces: modifiers.faces ?? die.faces, number } : each));
}

/**
 * Change the first of a player's damage rolls, built but not yet rolled, as they chose in the app:
 * more of its first die of its own that it adds, never one of a critical hit's critical damage nor
 * one it takes away, or another size of it; then make a critical hit's dice again, as this world
 * makes them.
 * @param {Roll} roll
 * @param {{extra?: number, faces?: number}} [modifiers]
 */
export function reshapeDamage(roll, modifiers) {
  if ( !reshapes(modifiers) ) return;
  const { DiceTerm } = foundry.dice.terms;
  // An app roll's critical hit is made again from its terms as they were without it.
  const terms = uncriticalTerms(roll);
  const taken = subtractedTerms(terms);
  const term = terms.find(each => (each instanceof DiceTerm) && Number.isInteger(each.number) && (each.number > 0)
    && !criticalDamageTerm(each) && !taken.has(each));
  if ( !term ) return;
  if ( modifiers.faces ) term.faces = modifiers.faces;
  if ( modifiers.extra ) {
    term.options.baseNumber = (term.options.baseNumber ?? term.number) + modifiers.extra;
    term.number = term.options.baseNumber;
  }
  if ( typeof roll.configureDamage === "function" ) roll.configureDamage();
  // dnd5e 6 configures a roll once, so its formula says the change only once written again.
  roll.resetFormula();
}

/**
 * The changes a player chose for their damage in the app, as read: more of its first die, up to
 * 40, that die another size, and every die at its highest. Nothing for none; null for what can't be
 * read.
 * @param {unknown} modifiers
 * @returns {{extra: number, faces: number|undefined, maximize: boolean}|undefined|null}
 */
export function readModifiers(modifiers) {
  if ( (modifiers === undefined) || (modifiers === null) ) return undefined;
  if ( typeof modifiers !== "object" ) return null;
  const { extra=0, faces, maximize=false } = modifiers;
  if ( !Number.isInteger(extra) || (extra < 0) || (extra > 40) ) return null;
  if ( (faces !== undefined) && !DAMAGE_FACES.has(faces) ) return null;
  if ( typeof maximize !== "boolean" ) return null;
  return { extra, faces, maximize };
}

/**
 * Do these change damage's dice: more of them, or another size?
 * @param {{extra?: number, faces?: number}} [modifiers]
 * @returns {boolean}
 */
function reshapes(modifiers) {
  return ((modifiers?.extra ?? 0) > 0) || (modifiers?.faces !== undefined);
}

/**
 * Do these change damage at all: more of its dice, another size of them, or every die at its
 * highest?
 * @param {{extra?: number, faces?: number, maximize?: boolean}} [modifiers]
 * @returns {boolean}
 */
export function changesDamage(modifiers) {
  return reshapes(modifiers) || (modifiers?.maximize === true);
}

/**
 * The dice damage throws, worked out before it's rolled, as an attack's preview has them: each
 * roll's dice, as this world rolls them, a critical hit's too: its extra dice counted in its first
 * die's number, and the dice it adds as terms of their own, as its critical damage's, marked
 * `added`, and the dice it takes away marked `subtracted`; and how many it throws for each die of
 * its own. None, for damage that can't be planned.
 * @param {object} process   A damage roll's configuration, with whether it's a critical hit's.
 * @returns {{plannable: boolean, rolls: {dice: {faces: number, number: number, added?: true,
 *   subtracted?: true}[], perDie: number}[]}}
 */
export function plannedDamage(process) {
  const planned = damageRollsFor(process).map(roll => plannedDice(roll));
  const plannable = planned.every(each => each.plannable);
  return {
    plannable,
    rolls: planned.map(({ dice }, index) => ({ dice: plannable ? dice : [], perDie: diceForEach(process, index) }))
  };
}

/**
 * The ways numbers may come out of an app roll's critical hit's damage: never doubled, since
 * 0.33.0, whatever dnd5e's Critical Damage Modifiers says (`criticalAsDnd5e`), and with the most its
 * dice could roll added or not (Powerful Critical). Numbers that come out doubled can't be read.
 * @type {[boolean, boolean][]}
 */
const NUMBER_RULES = [[false, false], [false, true]];

/**
 * How this world rolls a critical hit's damage, for the app to plan a description's: each die
 * thrown `perDie` times over, such as twice, or once where dnd5e's Powerful Critical adds the most
 * it could roll instead, and no other die; whether its numbers are doubled, which since 0.33.0
 * they never are, and the most its dice could roll added, for the app to work out its total by; and
 * whether its dice are changed beyond that, as at their highest, so that only the game can. Found
 * by building a critical hit's damage as this client builds it, with the rules of modules that
 * change it, such as Midi-QOL's, which keeps its own for the Gamemaster, never from dnd5e's
 * settings alone, which Midi's may set aside: one die and a number first, then dice of two sizes,
 * which must come out the same way. Null where those rules throw dice of their own beside each, as
 * Midi's that roll critical dice apart or explode them do, make dice of one size otherwise than
 * another's, come to numbers other than its own or with the most its dice could roll added, or
 * can't be read. With it, what the rules do with a critical hit's extra dice, as `extraDiceRule`
 * finds it.
 * @returns {{perDie: number, multiplyNumeric: boolean, powerfulCritical: boolean, altered: boolean,
 *   bonusDice: "rolled"|"maximized"|"ignored"|null}|null}
 */
export function criticalRule() {
  try {
    const built = (formula, critical={}) => damageRollsFor({
      rolls: [{ parts: [formula], data: {}, options: { critical } }], isCritical: true
    })[0];
    const one = built("1d6 + 3");
    const thrown = plannedDice(one);
    const perDie = thrown.dice[0]?.number;
    if ( !thrown.plannable || (thrown.dice.length !== 1) || (thrown.dice[0].faces !== 6) ) return null;
    if ( !Number.isInteger(perDie) || (perDie < 1) ) return null;
    // Its numbers, 3 at first and never doubled, with the most a d6 could roll, 6, added or not, as
    // Powerful Critical says.
    const rule = NUMBER_RULES.find(([doubled, most]) => numbersOf(one) === (doubled ? 6 : 3) + (most ? 6 : 0));
    if ( !rule ) return null;
    const [multiplyNumeric, powerfulCritical] = rule;
    // Dice of two sizes, each thrown as many times over, and their numbers the same way: the most
    // they could roll being 20.
    const two = built("2d8 + 1d4 + 3");
    const expected = [{ faces: 8, number: 2 * perDie }, { faces: 4, number: perDie }];
    const planned = plannedDice(two);
    if ( !planned.plannable || (JSON.stringify(planned.dice) !== JSON.stringify(expected)) ) return null;
    if ( numbersOf(two) !== (multiplyNumeric ? 6 : 3) + (powerfulCritical ? 20 : 0) ) return null;
    return {
      perDie, multiplyNumeric, powerfulCritical,
      altered: [one, two].some(roll => altersDice(roll)),
      bonusDice: extraDiceRule(built, one, two, perDie)
    };
  } catch {
    return null;
  }
}

/**
 * What this world's rules for a critical hit's damage do with its extra dice, such as a melee
 * weapon's for Savage Attacks or Brutal Critical, which dnd5e throws with a roll's first die alone,
 * after it's thrown `perDie` times over: "rolled", thrown with it, as dnd5e does; "maximized", not
 * thrown, but the most they could roll added, as Midi-QOL's "Max Critical Dice (flat number)"
 * adds it; or "ignored", left out, as Midi's rules that change dice otherwise leave them. Found as
 * the rule is, by building a critical hit's damage with them, with critical damage added after it as
 * it is: one die with a die more and critical damage of a die and a number, then dice of two sizes
 * with two dice more, which must come out the same way. Null where they come out otherwise, as under
 * dnd5e 6's Powerful Critical, which adds the most each die's dice and its extra ones could roll
 * together, or can't be read.
 * @param {(formula: string, critical?: object) => Roll} built   A critical hit's damage, built.
 * @param {Roll} one        "1d6 + 3", built with nothing added.
 * @param {Roll} two        "2d8 + 1d4 + 3", built with nothing added.
 * @param {number} perDie
 * @returns {"rolled"|"maximized"|"ignored"|null}
 */
function extraDiceRule(built, one, two, perDie) {
  try {
    const added = built("1d6 + 3", { bonusDice: 1, bonusDamage: "1d4 + 2" });
    const thrown = plannedDice(added);
    const [first, critical] = thrown.dice;
    if ( !thrown.plannable || (thrown.dice.length !== 2) || (first.faces !== 6) ) return null;
    if ( (critical.faces !== 4) || (critical.number !== 1) ) return null;
    const numbers = [numbersOf(added), numbersOf(one)];
    if ( numbers.includes(null) ) return null;
    // Its extra die thrown, and the most a d6 could roll added in its place: 6.
    const rolled = first.number - perDie;
    const most = (numbers[0] - numbers[1] - 2) / 6;
    const rule = { "1,0": "rolled", "0,1": "maximized", "0,0": "ignored" }[`${rolled},${most}`] ?? null;
    if ( !rule ) return null;

    // Dice of two sizes, two dice more on the first alone, and critical damage of a number: the most
    // two d8s could roll being 16.
    const both = built("2d8 + 1d4 + 3", { bonusDice: 2, bonusDamage: "2" });
    const planned = plannedDice(both);
    const dice = planned.dice.map(({ faces, number }) => ({ faces, number }));
    const expected = [{ faces: 8, number: (2 * perDie) + (2 * rolled) }, { faces: 4, number: perDie }];
    if ( !planned.plannable || (JSON.stringify(dice) !== JSON.stringify(expected)) ) return null;
    const more = [numbersOf(both), numbersOf(two)];
    if ( more.includes(null) || (more[0] - more[1] !== 2 + (16 * most)) ) return null;
    return rule;
  } catch {
    return null;
  }
}

/**
 * What a built roll's numbers come to, each with its sign, its dice left out; null for one with
 * anything else in it, such as parentheses, or numbers multiplied or divided.
 * @param {Roll} roll   Built, not yet evaluated.
 * @returns {number|null}
 */
function numbersOf(roll) {
  const { DiceTerm, NumericTerm, OperatorTerm } = foundry.dice.terms;
  let sign = 1;
  let total = 0;
  for ( const term of roll.terms ) {
    if ( term instanceof OperatorTerm ) {
      if ( !["+", "-"].includes(term.operator) ) return null;
      sign = (term.operator === "-") ? -sign : sign;
    }
    else if ( term instanceof NumericTerm ) {
      total += sign * term.number;
      sign = 1;
    }
    else if ( term instanceof DiceTerm ) sign = 1;
    else return null;
  }
  return total;
}

/**
 * Does a built roll change its dice beyond how many it throws, as Midi-QOL's rules for a critical
 * hit's damage may: at their highest (`min`), the highest of them kept (`kh`), or each doubled?
 * @param {Roll} roll   Built, not yet evaluated.
 * @returns {boolean}
 */
function altersDice(roll) {
  const { DiceTerm } = foundry.dice.terms;
  return roll.terms.some(term => (term instanceof DiceTerm) && (term.modifiers?.length > 0));
}

/**
 * The rolls dnd5e makes of a damage roll's configuration, as it makes them without its dialog,
 * built but not rolled: with the world's rules for critical hits, which dnd5e's damage rolls
 * apply, and the changes modules make to damage, such as Midi-QOL's. Since 0.32.0 each is marked
 * as one of the app's, so that its critical hit is made as dnd5e makes it, as the player's roll
 * will be (`criticalAsDnd5e`), and since 0.33.0 with only its dice doubled, whatever Critical
 * Damage Modifiers says.
 * @param {object} process   A damage roll's configuration, as an activity's `getDamageConfig`
 *                           gives it, with whether it's a critical hit's.
 * @returns {Roll[]}
 */
export function damageRollsFor(process) {
  const { DamageRoll } = CONFIG.Dice;
  const config = { ...process, critical: { ...(process.critical ?? {}) } };
  config.critical.multiplyNumeric ??= game.settings.get("dnd5e", "criticalDamageModifiers");
  config.critical.powerfulCritical ??= game.settings.get("dnd5e", "criticalDamageMaxDice");
  return (config.rolls ?? []).map(rollConfig => {
    const options = { ...(rollConfig.options ?? {}) };
    options.isCritical ??= config.isCritical;
    options[CRITICAL_AS_DND5E] = true;
    return DamageRoll.fromConfig({ ...rollConfig, options }, config);
  });
}

/**
 * Configure a critical hit's damage made for a player's roll from the app, or planned for one, as
 * dnd5e makes it, whatever another module's rules for critical hits say: the roll configured as
 * if it weren't critical, by every module that configures it, Midi-QOL's other changes to damage
 * among them; those terms kept the first time; then dnd5e's own critical made of a fresh copy of
 * them, each time it's configured, so that a die more never doubles what was doubled. Since 0.33.0
 * only its dice are doubled: never a number, whatever dnd5e's Critical Damage Modifiers, Midi-QOL
 * or the roll's own options say, nor one in parentheses or a function dnd5e 6 copies
 * (`numbersOnce`). Any other roll is configured as it would be. Since 0.64.0 the numbers of dice in
 * any of the app's damage, a critical hit's or not, are worked out first, which dnd5e 5 does and
 * dnd5e 6 does for a critical hit alone; none is left out, as the first die is the one a critical
 * hit's extra dice go to.
 * @this {DamageRoll}
 * @param {Function} wrapped
 * @param {...any} args
 * @returns {void}
 */
function criticalAsDnd5e(wrapped, ...args) {
  const ours = (this.options?.[CRITICAL_AS_DND5E] === true)
    || DAMAGE_COMMANDS.has(planFor(this.options?.[ROLL_TAG])?.command.kind);
  const allowed = (this.options?.critical?.allow !== false) && (args[0]?.critical?.allow !== false);
  if ( ours ) workOutDice(this);
  if ( !ours || !DND5E_CONFIGURE || !this.isCritical || !allowed ) return wrapped(...args);
  // libWrapper drops a WRAPPER that doesn't call what it wraps: the rest always configures it.
  this.options.isCritical = false;
  try {
    wrapped(...args);
  } finally {
    this.options.isCritical = true;
  }
  if ( !uncritical.has(this) ) uncritical.set(this, this.terms.map(copyTerm));
  this.terms = uncritical.get(this).map(copyTerm);
  this.options.configured = false;
  // dnd5e takes the roll's own critical options over those it's given, which the world's Critical
  // Damage Modifiers fills in as it builds the roll, and Midi-QOL as it configures it: both say no
  // number is doubled, and the roll keeps saying so, should it be configured again.
  this.options.critical = { ...(this.options.critical ?? {}), multiplyNumeric: false };
  const critical = { ...(args[0]?.critical ?? {}), multiplyNumeric: false };
  const own = new Set(this.terms);
  DND5E_CONFIGURE.call(this, { critical });
  // dnd5e 6 adds a critical hit's critical damage unmarked, where dnd5e 5.3 and Midi-QOL mark it:
  // marked here as they mark it, its operator too, so that it's planned as added, never as one of
  // the damage's own dice that a player may change. dnd5e 6 never reads the mark.
  // The critical options dnd5e read, the roll's own over those given.
  const rule = foundry.utils.mergeObject(critical, this.options.critical, { inplace: false });
  const { bonusDamage } = rule;
  let count = 0;
  if ( bonusDamage ) {
    const extra = new Roll(bonusDamage, this.data).terms;
    count = extra.length + ((extra[0] instanceof foundry.dice.terms.OperatorTerm) ? 0 : 1);
    for ( const term of this.terms.slice(-count) ) term.options.criticalBonusDamage = true;
  }
  // The critical damage after is added as it is, its numbers too.
  const added = count ? this.terms.slice(-count) : [];
  this.terms = [...numbersOnce(this.terms.slice(0, this.terms.length - added.length), own, this.data, rule), ...added];
  // The critical damage's numbers of dice too, which dnd5e has only now added.
  workOutDice(this);
  this.resetFormula();
}

/**
 * A critical hit's terms as dnd5e 6 makes them, with no number of the roll's own added more than
 * once. dnd5e 6 copies a term it can't double in place, as a die with modifiers or a group in
 * parentheses, once for each more time a critical hit throws it, and a group's numbers with it, so
 * that `(1d6 + 2)` comes out `(1d6 + 2) + (1d6 + 2)`: each copy of a group is made of its dice
 * alone here, `(1d6 + 2) + (1d6)`. Under its Powerful Critical it adds the most such a term could
 * roll, worked out of the whole of it, numbers too: worked out here of its dice alone, and none for
 * a term of no dice, as `(2)`. It copies a function of dice whole too, as `floor((1d6 + 4) / 2)`,
 * its numbers with it: its copies are left out here, and its own dice thrown as many more times
 * within it as dnd5e throws a die, its count multiplied and the item's extra dice added on the
 * first term, `floor((2d6 + 4) / 2)`; and its Powerful Critical's most is of its dice alone too,
 * `floor((1d6) / 2)`'s. A die whose modifiers act on each die alone is thrown as many more times in
 * place of its copies too, since module 0.65.0, `4d6min3` for `2d6min3 + 2d6min3`, so that a player's
 * changes are of every one. Within a group dnd5e 6 wraps a term and its copies in, where `*`, `/` or
 * `%` binds it, the same. Any other term comes out as it is.
 * @param {RollTerm[]} terms         As dnd5e configured them, without the critical damage added after.
 * @param {Set<RollTerm>} own        The terms as they were before, each still there, in order.
 * @param {object} data              The roll's data.
 * @param {object} [critical]        The critical options dnd5e configured them with.
 * @returns {RollTerm[]}
 */
function numbersOnce(terms, own, data, critical = {}) {
  const { DiceTerm, FunctionTerm, NumericTerm, OperatorTerm, ParentheticalTerm } = foundry.dice.terms;
  // The roll's first term, the only one dnd5e gives the item's critical extra dice.
  const [first] = own;
  const kept = [];
  // The last of the roll's own terms dnd5e 6 can't double in place, which what follows may be added for.
  let source = null;
  for ( const [index, term] of terms.entries() ) {
    if ( term instanceof OperatorTerm ) {
      kept.push(term);
      continue;
    }
    if ( own.has(term) ) {
      source = (((term instanceof DiceTerm) && !eachAlone(term)) || (term instanceof NumericTerm)) ? null : term;
      kept.push(term);
      continue;
    }
    const inner = (term instanceof ParentheticalTerm) ? term.roll?.terms : undefined;
    if ( Array.isArray(inner) && inner.some(each => own.has(each)) ) {
      const within = numbersOnce(inner, own, data, critical);
      const same = (within.length === inner.length) && within.every((each, at) => each === inner[at]);
      kept.push(same ? term : ParentheticalTerm.fromTerms(within, term.options));
      source = null;
      continue;
    }
    const follows = source && (terms[index - 1] instanceof OperatorTerm);
    if ( follows && (term instanceof ParentheticalTerm) && (source instanceof ParentheticalTerm) ) {
      const dice = diceAlone(term, data);
      if ( dice ) kept.push(dice);
      else kept.pop();
      continue;
    }
    // A die's or a function's copy, and the operator before it, left out; the die or the function, at its
    // first copy, made again with its dice thrown as dnd5e throws a die with no modifiers.
    if ( follows && [DiceTerm, FunctionTerm].some(kind => (term instanceof kind) && (source instanceof kind)) ) {
      kept.pop();
      if ( kept.at(-1) === source ) {
        const times = critical.multiplier ?? 2;
        const extra = (critical.bonusDice && (source === first)) ? critical.bonusDice : 0;
        kept[kept.length - 1] = (source instanceof DiceTerm) ? copyTerm(source).alter(times, extra)
          : functionTimes(source, data, times, extra);
      }
      continue;
    }
    // Powerful Critical's most for it.
    if ( follows && (term instanceof NumericTerm) ) {
      if ( source.isDeterministic ) kept.pop();
      else {
        const alone = (source instanceof ParentheticalTerm) ? (diceAlone(source, data) ?? source)
          : (source instanceof FunctionTerm) ? functionAlone(source, data) : null;
        if ( alone ) {
          const whole = mostOf(source);
          const most = mostOf(alone);
          if ( (whole > 0) && (most !== null) ) term.number = Math.round(term.number / whole) * most;
        }
        kept.push(term);
      }
      source = null;
      continue;
    }
    source = null;
    kept.push(term);
  }
  return kept;
}

/**
 * Has a die modifiers, none of which keeps or drops some of its dice, as `r<=2`, `x` and `min3`: one
 * that says how many of them may be thrown again, as Sorcerous Burst's `x3=8`, says it of them all.
 * @param {DiceTerm} term
 * @returns {boolean}
 */
function eachAlone(term) {
  return (term.modifiers.length > 0)
    && term.modifiers.every(modifier => /^(?:(?:rr?|xo?)\d*(?:[<>=]+\d+)?|(?:min|max)\d+)$/i.test(modifier));
}

/**
 * A group in parentheses with only the terms in it that throw dice, as `(1d6)` of `(1d6 + 2)`: each
 * sum it adds or takes away that's a number, such as `+ 2` or `- 2 * 3`, left out, and a group or a
 * function of dice within it made so too (`functionAlone`); a sum with a die in it, such as
 * `2 * 1d6`, and Foundry's `(1d4 * -1)` for a leading `-1d4`, kept as it is. The group itself where
 * there's nothing to leave out; null for one of no dice at all.
 * @param {ParentheticalTerm} group
 * @param {object} data   The roll's data.
 * @returns {ParentheticalTerm|null}
 */
function diceAlone(group, data) {
  const { FunctionTerm, OperatorTerm, ParentheticalTerm } = foundry.dice.terms;
  const terms = new Roll(group.term, data).terms;
  // Its sums: a + or a - after a term ends one, and its sign begins the next.
  const sums = [{ sign: null, terms: [] }];
  for ( const [index, term] of terms.entries() ) {
    const ends = (term instanceof OperatorTerm) && ["+", "-"].includes(term.operator)
      && (index > 0) && !(terms[index - 1] instanceof OperatorTerm);
    if ( ends ) sums.push({ sign: term, terms: [] });
    else sums.at(-1).terms.push(term);
  }
  const dice = sums.filter(sum => !sum.terms.every(term => term.isDeterministic));
  if ( !dice.length ) return null;
  let changed = dice.length !== sums.length;
  const kept = dice.flatMap(({ sign, terms: each }, index) => {
    const within = each.map(term => {
      if ( term.isDeterministic ) return term;
      const alone = (term instanceof ParentheticalTerm) ? (diceAlone(term, data) ?? term)
        : (term instanceof FunctionTerm) ? functionAlone(term, data) : term;
      if ( alone !== term ) changed = true;
      return alone;
    });
    // The first sum kept takes no + before it, but keeps a -.
    const before = (sign && ((index > 0) || (sign.operator === "-"))) ? [sign] : [];
    return [...before, ...within];
  });
  if ( !changed ) return group;
  return ParentheticalTerm.fromTerms(kept, foundry.utils.deepClone(group.options));
}

/**
 * A function of dice with only the terms in each argument that throw dice, as `floor((1d6) / 2)` of
 * `floor((1d6 + 4) / 2)`, each argument made as a group's dice alone are (`diceAlone`); an argument
 * of no dice, as the 2 of `max(1d6, 2)`, which says what the function does rather than adding to
 * it, kept as it is. The function itself where there's nothing to leave out.
 * @param {FunctionTerm} fn
 * @param {object} data   The roll's data.
 * @returns {FunctionTerm}
 */
function functionAlone(fn, data) {
  let changed = false;
  const args = fn.terms.map(arg => {
    const alone = diceAlone({ term: arg, options: {} }, data)?.term ?? arg;
    if ( alone !== arg ) changed = true;
    return alone;
  });
  return changed ? functionOf(fn, args, data) : fn;
}

/**
 * A function of dice with each die term in it thrown as a critical hit throws a die, in a group or a
 * function within it too: its count multiplied and some added, as dnd5e alters a die, so that
 * `floor((1d6 + 4) / 2)` doubled is `floor((2d6 + 4) / 2)`, its numbers as they are.
 * @param {FunctionTerm} fn
 * @param {object} data       The roll's data.
 * @param {number} multiply   How many times over each die is thrown.
 * @param {number} add        How many more of each are thrown after.
 * @returns {FunctionTerm}
 */
function functionTimes(fn, data, multiply, add) {
  const { DiceTerm, FunctionTerm, ParentheticalTerm } = foundry.dice.terms;
  const times = formula => Roll.getFormula(new Roll(formula, data).terms.map(term => {
    if ( term instanceof DiceTerm ) return term.alter(multiply, add);
    if ( term.isDeterministic ) return term;
    if ( term instanceof ParentheticalTerm ) return new ParentheticalTerm({ term: times(term.term), options: term.options });
    if ( term instanceof FunctionTerm ) return functionTimes(term, data, multiply, add);
    return term;
  }));
  return functionOf(fn, fn.terms.map(times), data);
}

/**
 * A copy of a function of terms, unevaluated, as dnd5e 6 copies one, with other arguments.
 * @param {FunctionTerm} fn
 * @param {string[]} args   Its arguments' formulas.
 * @param {object} data     The roll's data.
 * @returns {FunctionTerm}
 */
function functionOf(fn, args, data) {
  return foundry.dice.terms.RollTerm.fromData({
    ...foundry.utils.deepClone(fn.toJSON()), terms: args, rolls: args.map(arg => Roll.create(arg, data).toJSON())
  });
}

/**
 * The most a term could roll, as dnd5e 6's Powerful Critical works it out: null where it can't be.
 * @param {RollTerm} term
 * @returns {number|null}
 */
function mostOf(term) {
  try {
    const total = Roll.create(term.formula).evaluateSync({ maximize: true }).total;
    return Number.isFinite(total) ? total : null;
  } catch {
    return null;
  }
}

/**
 * A copy of a roll's term, unevaluated, as dnd5e 6 copies one (damage-roll.mjs:217).
 * @param {RollTerm} term
 * @returns {RollTerm}
 */
function copyTerm(term) {
  return foundry.dice.terms.RollTerm.fromData(foundry.utils.deepClone(term.toJSON()));
}

/**
 * A damage roll's terms as configured without its critical hit, where it's an app roll's: those
 * a player's changes are made to.
 * @param {Roll} roll
 * @returns {RollTerm[]}
 */
function uncriticalTerms(roll) {
  return uncritical.get(roll) ?? roll.terms;
}

/* -------------------------------------------- */
/*  Set-up                                      */
/* -------------------------------------------- */

/**
 * Has rolling with players' dice been set up?
 * @type {boolean}
 */
let installed = false;

/**
 * Set up rolling with players' dice. Done on the Gamemaster's client, which makes their rolls.
 * Wrapped through libWrapper when it's active, to sit well with other modules that wrap dice.
 * Since 0.32.0 dnd5e's configuration of damage too, where it has damage rolls, as a WRAPPER, which
 * libWrapper runs outside every other kind, so outside Midi-QOL's: a critical hit's damage for the
 * app is then made as dnd5e makes it. Since 0.44.0 dnd5e's roll of a dice cost too, where its
 * consumption targets have one, as a WRAPPER: the module's own check's, and Midi-QOL's of a use the
 * module hands it, and, since 0.49.0, Midi-QOL's check of a reaction it looks for
 * (`isReactionLookup`), are Foundry's computer dice, and a run's are noted for later-dice.mjs. With
 * it, dnd5e's hooks around its working out of what a use spends: as it begins (`spendingBegins`)
 * and, since 0.49.0, once it has (`dnd5e.activityConsumption`, `spendingWorkedOut`).
 * @returns {void}
 */
export function installDicePlans() {
  if ( installed ) return;
  installed = true;
  const DiceTerm = "foundry.dice.terms.DiceTerm.prototype._roll";
  const Roll = "foundry.dice.Roll.prototype.evaluate";
  const Damage = "CONFIG.Dice.DamageRoll.prototype.configureDamage";
  const damage = typeof CONFIG.Dice?.DamageRoll?.prototype?.configureDamage === "function";
  // Since 0.44.0, dnd5e's roll of a dice cost, where its consumption targets have one.
  const Cost = "dnd5e.dataModels.activity.ConsumptionTargetData.prototype.resolveCost";
  const target = globalThis.dnd5e?.dataModels?.activity?.ConsumptionTargetData;
  const cost = typeof target?.prototype?.resolveCost === "function";
  if ( game.modules.get("lib-wrapper")?.active && globalThis.libWrapper ) {
    globalThis.libWrapper.register(MODULE_ID, DiceTerm, plannedRoll, "MIXED");
    globalThis.libWrapper.register(MODULE_ID, Roll, taggedEvaluate, "WRAPPER");
    if ( damage ) globalThis.libWrapper.register(MODULE_ID, Damage, criticalAsDnd5e, "WRAPPER");
    if ( cost ) globalThis.libWrapper.register(MODULE_ID, Cost, resolveCost, "WRAPPER");
  } else {
    wrap(foundry.dice.terms.DiceTerm.prototype, "_roll", plannedRoll);
    wrap(foundry.dice.Roll.prototype, "evaluate", taggedEvaluate);
    if ( damage ) wrap(CONFIG.Dice.DamageRoll.prototype, "configureDamage", criticalAsDnd5e);
    if ( cost ) wrap(target.prototype, "resolveCost", resolveCost);
  }
  if ( cost ) {
    costTarget = target;
    Hooks.on("dnd5e.preActivityConsumption", spendingBegins);
    Hooks.on("dnd5e.activityConsumption", spendingWorkedOut);
  }
  Hooks.on("dnd5e.preRoll", onPreRoll);
  Hooks.on("dnd5e.postBuildRollConfig", onBuildRollConfig);
  Hooks.on("dnd5e.postRollConfiguration", onRollConfiguration);
}

/**
 * Wrap a method without libWrapper.
 * @param {object} target       The prototype.
 * @param {string} name         The method's name.
 * @param {Function} wrapper    Called with the original method, bound, then the arguments.
 */
export function wrap(target, name, wrapper) {
  const original = target[name];
  target[name] = function(...args) {
    return wrapper.call(this, original.bind(this), ...args);
  };
}

/* -------------------------------------------- */

/**
 * Check that a player's dice reach a roll made for them, and only that roll, before offering to
 * make their rolls: Foundry, the system or a module may roll dice differently than expected. The
 * outcome is in `diceStatus`.
 * @returns {Promise<void>}
 */
export async function selfTest() {
  const D20Roll = CONFIG.Dice?.D20Roll;
  if ( (game.system.id !== "dnd5e") || !D20Roll ) {
    Object.assign(diceStatus, { ready: false, reason: "system", error: null });
    return;
  }
  try {
    const id = `self-test-${foundry.utils.randomID()}`;
    const dice = [{ faces: 20, results: [17, 3] }, { faces: 4, results: [2] }];
    const results = roll => roll.dice.map(die => die.results.map(({ result }) => result));
    const expected = JSON.stringify([[17, 3], [2]]);

    // Copies are made before the roll is, as initiative copies the roll it has built.
    const roll = new D20Roll("1d20 + 1d4", {}, { advantageMode: D20Roll.ADV_MODE.ADVANTAGE, [ROLL_TAG]: id });
    const copy = roll.clone();
    const later = roll.clone();

    // With advantage, both d20s are the player's, as is the d4; a roll for no one, made meanwhile,
    // isn't given any of them.
    await withPlan({ id, dice }, async plan => {
      await new foundry.dice.Roll("1d20").evaluate({ allowInteractive: false });
      check(plan.remaining(20) === 2, "a roll for no one was given the player's dice");
      await roll.evaluate();
    });
    check(JSON.stringify(results(roll)) === expected, `the dice were ${JSON.stringify(results(roll))}`);
    check(roll.total === 19, `the total was ${roll.total}`);

    // A copy of the roll, as initiative makes, is given them too.
    await withPlan({ id, dice }, () => copy.evaluate());
    check(JSON.stringify(results(copy)) === expected, `a copy's dice were ${JSON.stringify(results(copy))}`);

    // Once made, the roll's tag matches nothing. Since 0.44.0 it's thrown without asking anyone, as
    // the Gamemaster's Manual Dice would ask them for it at every start-up.
    const before = served;
    await later.evaluate({ allowInteractive: false });
    check(served === before, "a roll made earlier was given a player's dice");

    Object.assign(diceStatus, { ready: true, reason: null, error: null });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    Object.assign(diceStatus, {
      ready: false, reason: "self-test", error, hitDice: false, attacks: false, keptRerolls: false, effectDice: false,
      negativeDice: false
    });
    console.warn(`${MODULE_ID} | Players' rolls from Sending Stone can't be made in this game: ${error}`, err);
    return;
  }

  // Since 0.42.0, typed dice: right after the core's, so that no other part's failure skips them.
  await typedSelfTests();

  // Since 0.44.0, the dice asked of a player typing theirs: silent, its outcome in later-dice.mjs.
  try {
    await laterDice?.selfTest?.();
  } catch {
    // Its own outcome says it failed.
  }

  try {
    await hitDieSelfTest();
    Object.assign(diceStatus, { hitDice: true, hitDiceError: null });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    Object.assign(diceStatus, { hitDice: false, hitDiceError: error });
    console.warn(`${MODULE_ID} | Players can't spend hit dice from Sending Stone in this game: ${error}`, err);
  }

  try {
    await attackSelfTest();
    Object.assign(diceStatus, { attacks: true, attacksError: null });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    Object.assign(diceStatus, { attacks: false, attacksError: error, modifiers: false });
    console.warn(`${MODULE_ID} | Players' attacks from Sending Stone can't be made in this game: ${error}`, err);
    return;
  }

  try {
    await modifiersSelfTest();
    Object.assign(diceStatus, { modifiers: true, modifiersError: null });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    Object.assign(diceStatus, { modifiers: false, modifiersError: error });
    console.warn(`${MODULE_ID} | Players can't change their damage from Sending Stone in this game: ${error}`, err);
  }
}

/**
 * Check, since 0.42.0, what a player typing in their dice relies on, each part apart, none printing
 * anything, its outcome in `diceStatus` alone: that a die typed keeps no reroll where they say they
 * rerolled at the table (`keptRerolls`); that the values they type for the dice their effects add
 * reach those dice (`effectDice`); and, once those do, that a die an effect takes away on its own, as
 * Bane's alone, is one of the roll's own, taken away (`negativeDice`). `typedError` says what went
 * wrong first, or what wasn't checked.
 * @returns {Promise<void>}
 */
async function typedSelfTests() {
  Object.assign(diceStatus, { keptRerolls: false, effectDice: false, negativeDice: false, typedError: null });
  const failed = err => {
    diceStatus.typedError ??= (err instanceof Error) ? err.message : String(err);
  };
  try {
    const unchecked = await keptRerollsSelfTest();
    diceStatus.keptRerolls = true;
    if ( unchecked ) failed(unchecked);
  } catch (err) {
    failed(err);
  }

  try {
    await effectDiceSelfTest();
    diceStatus.effectDice = true;
  } catch (err) {
    failed(err);
    return;
  }
  try {
    await negativeDiceSelfTest();
    diceStatus.negativeDice = true;
  } catch (err) {
    failed(err);
  }
}

/**
 * Check that a die a player typed keeps no reroll where they say they rerolled at the table: a
 * Halfling's d20 typed 1 is the one die thrown, standing, the roll 1 + 2 = 3, its formula without
 * `r1=1`; and damage of `2d6r<=2` typed 1 and 5 comes to 6, neither rerolled. A Foundry that rolled
 * the modifiers a die was made with, whatever was dropped from it since, would reroll them. And the
 * same d20 typed without saying so is rerolled, as before. Where dnd5e has no damage rolls, the d20's
 * alone are checked, and that is said.
 * @returns {Promise<string|null>}   What wasn't checked, if anything.
 */
async function keptRerollsSelfTest() {
  const D20Roll = CONFIG.Dice.D20Roll;
  const typed = (id, dice, kept=true) => ({ id, typed: true, ...(kept && { rerolls: "kept" }), dice, [TESTING]: true });
  const thrown = die => JSON.stringify((die?.results ?? []).map(({ result, active, rerolled }) => {
    return [result, active, rerolled === true];
  }));

  const id = `self-test-${foundry.utils.randomID()}`;
  const roll = new D20Roll("1d20 + 2", {}, { [ROLL_TAG]: id, halflingLucky: true });
  await withPlan(typed(id, [{ faces: 20, results: [1] }]), () => roll.evaluate());
  check(thrown(roll.dice[0]) === "[[1,true,false]]",
    `a Halfling's d20 typed 1 and kept threw ${thrown(roll.dice[0])}, not the 1 alone`);
  check(roll.total === 3, `a Halfling's d20 typed 1 and kept came to ${roll.total}, not 3`);
  check(!roll.formula.includes("r1=1"), `a Halfling's d20 typed 1 and kept was made as ${roll.formula}`);

  // Typed without saying so: Foundry's reroll, as before 0.42.0.
  const before = `self-test-${foundry.utils.randomID()}`;
  const rerolled = new D20Roll("1d20 + 2", {}, { [ROLL_TAG]: before, halflingLucky: true });
  await withPlan(typed(before, [{ faces: 20, results: [1] }], false), () => rerolled.evaluate());
  check(rerolled.dice[0]?.results[0]?.rerolled === true,
    `a Halfling's d20 typed 1, not kept, threw ${thrown(rerolled.dice[0])}, its 1 not rerolled`);

  if ( !CONFIG.Dice.DamageRoll ) return "dnd5e has no damage rolls: only a d20's kept rerolls were checked";
  const damageId = `self-test-${foundry.utils.randomID()}`;
  const [damage] = damageRollsFor({
    rolls: [{ parts: ["2d6r<=2"], data: {}, options: { type: "slashing", [ROLL_TAG]: damageId } }], isCritical: false
  });
  await withPlan({ ...typed(damageId, [{ faces: 6, results: [1, 5] }]), kind: "damage" }, () => damage.evaluate());
  check((thrown(damage.dice[0]) === "[[1,true,false],[5,true,false]]") && (damage.total === 6),
    `damage of 2d6r<=2 typed 1 and 5 and kept threw ${thrown(damage.dice[0])}, coming to ${damage.total}, not 6`);
  return null;
}

/**
 * Check that the values a player typed for the dice their effects add reach those dice, by faces and
 * sign: a d20 roll of `1d20 + 1d4 - 1d4`, as Bless and Bane add theirs, typed 10, with Bless's 3 and
 * Bane's 1, throws them so, the second d4 taken away, coming to 12, both values used; and a roll for
 * no one, made meanwhile, takes none of them. Foundry's own d4 can land on 3 or 1 by chance, so the
 * values thrown alone can't show a die took the player's: the values left unused can.
 * @returns {Promise<void>}
 */
async function effectDiceSelfTest() {
  const D20Roll = CONFIG.Dice.D20Roll;
  const id = `self-test-${foundry.utils.randomID()}`;
  const roll = new D20Roll("1d20 + 1d4 - 1d4", {}, { [ROLL_TAG]: id });
  const command = {
    id, typed: true, dice: [{ faces: 20, results: [10] }],
    effectDice: [{ faces: 4, sign: 1, results: [3] }, { faces: 4, sign: -1, results: [1] }], [TESTING]: true
  };
  let unused = [];
  await withPlan(command, async plan => {
    await new foundry.dice.Roll("1d4 - 1d4").evaluate({ allowInteractive: false });
    check(Array.from(plan.effects.values()).every(values => values.length === 1),
      "a roll for no one was given the dice a player typed for their effects");
    await roll.evaluate();
    unused = Array.from(plan.effects).filter(([, values]) => values.length).map(([key, values]) => {
      const [faces, sign] = key.split("|");
      return `${(sign === "-1") ? "-" : "+"}d${faces} ${values.join(", ")}`;
    });
  });
  const values = JSON.stringify(roll.dice.map(die => die.results.map(({ result }) => result)));
  check(values === "[[10],[3],[1]]", `a typed roll of ${roll.formula} threw ${values}, not 10, Bless's 3 and Bane's 1`);
  check(roll.total === 12, `a typed roll of ${roll.formula}, 10 with Bless's 3 and Bane's 1, came to ${roll.total}, not 12`);
  check(!unused.length, `a typed roll of ${roll.formula} threw ${values} but left unused the values typed for `
    + `its effects' dice (${unused.join("; ")}): Foundry rolled those dice`);
}

/**
 * Check that a die an effect takes away on its own, as Bane's alone, which dnd5e writes into the
 * roll as `-1d4`, is one of the roll's own, taken away, and takes the value typed for it: where this
 * world's parser puts it within parentheses instead, as `(1d4 * -1)`, it can take none, and a sheet
 * lists no such die.
 * @returns {Promise<void>}
 */
async function negativeDiceSelfTest() {
  const D20Roll = CONFIG.Dice.D20Roll;
  const { DiceTerm } = foundry.dice.terms;
  const id = `self-test-${foundry.utils.randomID()}`;
  const roll = new D20Roll("1d20 + @b", { b: "-1d4" }, { [ROLL_TAG]: id });
  await withPlan({
    id, typed: true, dice: [{ faces: 20, results: [10] }], effectDice: [{ faces: 4, sign: -1, results: [1] }],
    [TESTING]: true
  }, () => roll.evaluate());
  const taken = Array.from(subtractedTerms(roll.terms)).filter(term => (term instanceof DiceTerm) && (term.faces === 4));
  check(taken.length === 1, `a lone -1d4 was made as ${roll.formula}, with no d4 of its own taken away`);
  check(taken[0].results[0]?.result === 1, `a lone -1d4 typed 1 threw ${taken[0].results[0]?.result}`);
  check(roll.total === 9, `a lone -1d4 typed 1, with a d20 of 10, came to ${roll.total}, not 9`);
}

/**
 * Check that a player's die reaches a hit die, as dnd5e builds its roll without its dialog, and
 * that the roll comes to dnd5e's total, however the die is raised to reach the least it heals.
 * Other modules' hooks aren't called, there being no character to roll for; one that changes the
 * formula so the player's die can't reach it has the roll called off when it's made.
 * @returns {Promise<void>}
 */
async function hitDieSelfTest() {
  const BasicRoll = CONFIG.Dice?.BasicRoll;
  if ( !BasicRoll ) throw new Error("dnd5e has no basic rolls");
  // The least, the die, the Constitution modifier and the player's roll: no least to raise it to; a
  // least it must be raised to; the legacy rules' least of 0; a die above it; and a die no face of
  // which reaches it.
  const cases = [[1, 8, 2, 5], [1, 8, -3, 2], [0, 10, -3, 1], [1, 6, -3, 6], [1, 4, -5, 3]];
  for ( const [least, faces, mod, rolled] of cases ) {
    const id = `self-test-${foundry.utils.randomID()}`;
    const config = { parts: [`max(${least}, 1d${faces} + @abilities.con.mod)`], data: { abilities: { con: { mod } } } };
    const dice = [{ faces, results: [rolled] }];
    await withPlan({ id, kind: "hitDie", denomination: `d${faces}`, dice }, async plan => {
      onBuildRollConfig({ hookNames: ["hitDie", ""], [ROLL_TAG]: id }, config, 0);
      const roll = BasicRoll.fromConfig(config, {});
      check(takesPlayersDice(roll, dice), `a hit die, ${roll.formula}, can't take the player's d${faces}`);
      await roll.evaluate();
      check(plan.remaining(faces) === 0, `a hit die, ${roll.formula}, didn't take the player's d${faces}`);
      const total = Math.max(least, rolled + mod);
      check(roll.total === total, `a hit die, ${roll.formula}, came to ${roll.total} with a ${rolled}, not ${total}`);
    });
  }
}

/**
 * Check that a player's dice reach an attack's damage: each part of it, which dnd5e rolls apart,
 * takes its own dice, in order; a critical hit's damage takes every die planned for it, however
 * this world and its modules roll critical damage; and dice with modifiers take them as their first
 * throw alone. What a module then does to a die, as Midi-QOL's critical rules can maximize it, is
 * its own.
 * @returns {Promise<void>}
 */
async function attackSelfTest() {
  if ( !CONFIG.Dice?.DamageRoll ) throw new Error("dnd5e has no damage rolls");
  const id = `self-test-${foundry.utils.randomID()}`;
  const [slashing, fire] = damageRollsFor({
    rolls: [
      { parts: ["1d8", "2"], data: {}, options: { type: "slashing", [ROLL_TAG]: id } },
      { parts: ["2d6"], data: {}, options: { type: "fire", [ROLL_TAG]: id } }
    ],
    isCritical: false
  });
  const dice = [{ faces: 8, results: [5] }, { faces: 6, results: [2, 4] }];
  await withPlan({ id, kind: "damage", dice }, async plan => {
    await slashing.evaluate();
    check((plan.remaining(8) === 0) && (plan.remaining(6) === 2), "the first part didn't take its own dice");
    await fire.evaluate();
    check(plan.remaining(6) === 0, "the second part didn't take its own dice");
  });

  const critId = `self-test-${foundry.utils.randomID()}`;
  const [critical] = damageRollsFor({
    rolls: [{ parts: ["1d8", "1d6", "2"], data: {}, options: { type: "slashing", [ROLL_TAG]: critId } }],
    isCritical: true
  });
  const planned = plannedDice(critical);
  check(planned.plannable, `a critical hit's damage, ${critical.formula}, can't be planned`);
  const critDice = planned.dice.map(({ faces, number }) => ({
    faces, results: Array.from({ length: number }, (_, i) => (i % faces) + 1)
  }));
  await withPlan({ id: critId, kind: "damage", dice: critDice }, async plan => {
    await critical.evaluate();
    const left = critDice.filter(({ faces }) => plan.remaining(faces) > 0);
    check(!left.length, `a critical hit's damage, ${critical.formula}, left the player's dice unused`);
  });
  await modifiedDiceSelfTest();
}

/**
 * Check that dice with modifiers take the player's dice as their first throw, and only that:
 * damage of a d6 rerolled on a 2 or less, a d8, an exploding d6 and four d6s the highest three of
 * which are kept, with the player's 1 and 5, 3, 6, and 1 to 4. Foundry must roll the reroll of the
 * 1 and the explosion of the 6 itself; one that rolled them as first throws would give them the
 * player's next dice, which belong to the dice after, and its totals would be the app's no longer.
 * @returns {Promise<void>}
 */
async function modifiedDiceSelfTest() {
  const id = `self-test-${foundry.utils.randomID()}`;
  const [roll] = damageRollsFor({
    rolls: [{ parts: ["2d6r<=2 + 1d8 + 1d6x + 4d6kh3"], data: {}, options: { type: "slashing", [ROLL_TAG]: id } }],
    isCritical: false
  });
  const dice = [
    { faces: 6, results: [1, 5] }, { faces: 8, results: [3] }, { faces: 6, results: [6] },
    { faces: 6, results: [1, 2, 3, 4] }
  ];
  const planned = plannedDice(roll);
  check(planned.plannable && matchesDice(dice, planned.dice),
    `damage with modifiers, ${roll.formula}, can't be planned`);
  await withPlan({ id, kind: "damage", dice }, async plan => {
    await roll.evaluate();
    check([6, 8].every(faces => plan.remaining(faces) === 0), `${roll.formula} left the player's dice unused`);
  });
  const [rerolled, , exploded, kept] = roll.dice;
  const firsts = (die, count) => JSON.stringify((die?.results ?? []).slice(0, count).map(({ result }) => result));
  check((firsts(rerolled, 2) === "[1,5]") && (rerolled.results[0].rerolled === true) && (rerolled.results.length === 3),
    `${roll.formula} threw ${firsts(rerolled, 3)} for its rerolled d6, not the player's 1, rerolled, and 5`);
  check((firsts(exploded, 1) === "[6]") && (exploded.results[0].exploded === true) && (exploded.results.length >= 2),
    `${roll.formula} threw ${firsts(exploded, 2)} for its exploding d6, not the player's 6, exploded`);
  check((firsts(kept, 4) === "[1,2,3,4]") && (kept.total === 9),
    `${roll.formula} threw ${firsts(kept, 4)} for the d6s it keeps three of, coming to ${kept?.total}, not 9`);
}

/**
 * Check that damage a player changes in the app is changed as expected: a critical hit's with a die
 * more, made a d10, throws the dice its changed preview says, however this world and its modules
 * roll critical damage, and takes every one of the player's dice, with extra dice and critical
 * damage of a die too, whose die is never the one changed, and damage that takes a die away, whose
 * die taken away is never the one changed; damage whose only die is its critical damage's, or one it
 * takes away, has none to change; and damage at its highest has every die at its highest.
 * @returns {Promise<void>}
 */
async function modifiersSelfTest() {
  const modifiers = { extra: 1, faces: 10 };
  for ( const [parts, critical] of [
    [["1d8", "2"], undefined], [["1d8 + 2"], { bonusDice: 1, bonusDamage: "1d4" }], [["3 - 1d4 + 1d8"], undefined]
  ] ) {
    const id = `self-test-${foundry.utils.randomID()}`;
    const process = {
      rolls: [{ parts, data: {}, options: { type: "slashing", [ROLL_TAG]: id, ...(critical && { critical }) } }],
      isCritical: true
    };
    const expected = modifiedDice(plannedDamage(process), modifiers);
    const [roll] = damageRollsFor(process);
    reshapeDamage(roll, modifiers);
    const thrown = plannedDice(roll);
    check(Array.isArray(expected) && thrown.plannable && (JSON.stringify(thrown.dice) === JSON.stringify(expected)),
      `a critical hit's damage with a d10 more threw ${roll.formula}, not ${JSON.stringify(expected)}`);
    const dice = playersDice(expected);
    check(takesAllDice([roll], dice), `${roll.formula} can't take the player's dice`);
    await withPlan({ id, kind: "damage", dice, modifiers }, async plan => {
      await roll.evaluate();
      check(dice.every(({ faces }) => plan.remaining(faces) === 0), `${roll.formula} left the player's dice unused`);
    });
  }

  // A number with critical damage of a die: no die of its own to change, nor is the critical
  // damage's changed in its place.
  const flat = { rolls: [{ parts: ["3"], data: {}, options: { critical: { bonusDamage: "1d6" } } }], isCritical: true };
  check(modifiedDice(plannedDamage(flat), { extra: 1 }) === null, "a die more was planned of damage with none of its own");
  const [flatRoll] = damageRollsFor(flat);
  reshapeDamage(flatRoll, { extra: 1 });
  const flatDice = plannedDice(flatRoll).dice.map(({ faces, number }) => ({ faces, number }));
  check(JSON.stringify(flatDice) === JSON.stringify([{ faces: 6, number: 1 }]),
    `damage with no die of its own, a die more, threw ${flatRoll.formula}`);

  // A number less a die, with critical damage of a die: the die it takes away is never the one
  // changed, nor is the critical damage's in its place.
  const taken = { rolls: [{ parts: ["3 - 1d4"], data: {}, options: { critical: { bonusDamage: "1d6" } } }], isCritical: true };
  check(modifiedDice(plannedDamage(taken), { extra: 1 }) === null, "a die more was planned of a die damage takes away");
  const [takenRoll] = damageRollsFor(taken);
  // As this world makes a critical hit's dice: under dnd5e's own rules, 2d4 and 1d6.
  const built = JSON.stringify(plannedDice(takenRoll).dice.map(({ faces, number }) => ({ faces, number })));
  reshapeDamage(takenRoll, { extra: 1 });
  const takenDice = JSON.stringify(plannedDice(takenRoll).dice.map(({ faces, number }) => ({ faces, number })));
  check(takenDice === built, `damage that takes its only die of its own away, a die more, threw ${takenRoll.formula}`);

  const highest = `self-test-${foundry.utils.randomID()}`;
  const [max] = damageRollsFor({ rolls: [{ parts: ["2d6", "1"], data: {}, options: { [ROLL_TAG]: highest } }] });
  await withPlan({ id: highest, kind: "damage", dice: [{ faces: 6, results: [6, 6] }], modifiers: { maximize: true } },
    () => max.evaluate());
  check(max.total === 13, `damage at its highest, 2d6 + 1, came to ${max.total}`);
}

/**
 * Dice a player might roll for planned dice, for a self-test: each die's faces in turn.
 * @param {{faces: number, number: number}[]} planned
 * @returns {{faces: number, results: number[]}[]}
 */
function playersDice(planned) {
  return planned.map(({ faces, number }) => ({ faces, results: Array.from({ length: number }, (_, i) => (i % faces) + 1) }));
}

/**
 * @param {boolean} condition
 * @param {string} failure     What went wrong, when it isn't so.
 */
function check(condition, failure) {
  if ( !condition ) throw new Error(failure);
}
