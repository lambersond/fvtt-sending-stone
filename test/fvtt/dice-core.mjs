// A stand-in for Foundry VTT v14's core dice, as far as dnd5e's roll classes and the module use
// them: Roll and its terms, the roll -> _roll -> randomFace path, interactive resolvers, the
// _root a term knows its roll by, Foundry v14's Die modifiers (rerolls, explosions, keep and drop,
// min and max, counting successes and failures) with its own loops, Foundry's extensions of
// built-ins, and chat messages. Import after stub.mjs and before dnd5e's dice. Switches in `core`
// let a test leave _root off top-level terms, configure interactive (manual) dice, make rolls blind,
// have the min modifier do nothing, or roll rerolls and explosions as first throws; and since module
// 0.42.0 have a die keep applying modifiers it was given and has had taken off, a parser make a
// lone negative die after `+` a die within parentheses, or a roll throw copies of the dice it adds;
// and since module 0.44.0 have a die not wait for a value its fulfillment promises. Since module
// 0.59.0 chat messages are written in a batch too (`ChatMessage.updateDocuments`), each batch noted
// with who wrote it, and a write made to throw (`messageWrites`). Since module 0.64.0 a number of
// dice or a size in brackets, as `(1 + 1)d6`'s, is a roll of its own kept on the die, worked out
// only as the die is thrown or when it's asked, as Foundry's; and a switch has a roll not evaluated
// yet say 0 for its total, rather than nothing. Since module 0.65.0 the log's messages are dnd5e's own
// ChatMessage5e over a core's of ours, and each message's `system` dnd5e's own model of its type, on
// foundry-data.mjs's fields: what that model wouldn't keep of what a harness or the module gives it is
// said as "NOT KEPT", and the run fails.

import './foundry-data.mjs'
import { DND5E } from './paths.mjs'

export const core = {
  /** Leave `_root` off a roll's own dice, as Foundry might. */
  omitRoot: false,
  /** The Gamemaster configured manual dice: a roll that allows it asks for its results. */
  interactive: false,
  /** Every chat message is made blind, as Midi-QOL can make a player's check. */
  forceBlind: false,
  /** The min modifier does nothing, as a Foundry that rolled dice otherwise might. */
  breakMinimum: false,
  /** A reroll or an explosion is rolled without saying so, as a first throw, as a Foundry that rolled them otherwise might. */
  breakReroll: false,
  /**
   * Since module 0.42.0: a die applies every modifier it was ever given, those since taken off its
   * `modifiers` among them, as a core that ignored a later change to a term's modifiers would, so a
   * reroll dropped from a typed die still rerolls it.
   */
  staleModifiers: false,
  /**
   * Since module 0.42.0: the parser makes a die after `+ -`, as `1d20 + -1d4`, the nested
   * `(1d4 * -1)`, as a core that wraps a negative term would [core, unverified], rather than a die of
   * the roll's own taken away.
   */
  nestNegative: false,
  /**
   * Since module 0.42.0: a roll throws a fresh copy of each die it adds after `+`, as `1d20 + 1d4`'s
   * d4, made as it's evaluated, as a core that rebuilt such a term then would, so that what was noted
   * of the die before isn't of the die thrown; a die it takes away, after `-`, is its own still.
   */
  freshTerms: false,
  /**
   * Since module 0.44.0: a die doesn't wait for a value its `_roll` promises, taking the promise as
   * no value and throwing a random face, as a core whose `roll` didn't await it would [core,
   * unverified: Foundry v14's DiceTerm#_roll is documented to return a Promise].
   */
  unawaitedRoll: false,
  /**
   * Since module 0.64.0: a roll not evaluated yet says 0 for its total, and so a die its number is
   * still to be worked out for, rather than undefined [core, unverified: Foundry v14's Roll#total
   * is documented as a number].
   */
  zeroTotal: false,
}

/** Rolls that asked the Gamemaster for their dice. */
export const prompts = []

// A seeded random source, so a run can be repeated.
let seed = 12345
export function seedRandom(value) { seed = value }
function random() {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/* -------------------------------------------- */
/*  Foundry's extensions of built-ins           */
/* -------------------------------------------- */

const define = (target, name, value) =>
  Object.defineProperty(target, name, { value, configurable: true, writable: true })
define(Array.prototype, 'partition', function (rule) {
  return this.reduce((parts, value) => { parts[Number(!!rule(value))].push(value); return parts }, [[], []])
})
define(Array.prototype, 'findSplice', function (find, replace) {
  const index = this.findIndex(find)
  if (index === -1) return null
  const [item] = replace === undefined ? this.splice(index, 1) : this.splice(index, 1, replace)
  return item
})
define(String.prototype, 'capitalize', function () { return this.charAt(0).toUpperCase() + this.slice(1) })
// common/utils/primitives/array.mjs: the values that are something, joined.
define(Array.prototype, 'filterJoin', function (sep) { return this.filter(p => !!p).join(sep) })
// Foundry's extensions of Set, which dnd5e's hit dice use (common/utils/primitives/set.mjs).
define(Set.prototype, 'find', function (test) { for (const value of this) if (test(value)) return value; return undefined })
define(Set.prototype, 'some', function (test) { for (const value of this) if (test(value)) return true; return false })
define(Set.prototype, 'reduce', function (reducer, accumulator) {
  for (const value of this) accumulator = reducer(accumulator, value)
  return accumulator
})
// And since module 0.54.0 its first, which dnd5e's use reads (mixin.mjs:470-479) for the concentration
// a second concentration spell ends, the e2e's characters' concentration effects being a Set.
define(Set.prototype, 'first', function () { return this.values().next().value })
Number.isNumeric = value => (typeof value === 'number' ? Number.isFinite(value)
  : (typeof value === 'string') && (value.trim() !== '') && Number.isFinite(Number(value)))
Math.clamp = (value, min, max) => Math.min(Math.max(value, min), max)

const isPlain = value => value?.constructor === Object
function clonePlain(value) {
  if (Array.isArray(value)) return value.map(clonePlain)
  if (isPlain(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clonePlain(v)]))
  return value
}
function mergeObject(original = {}, other = {}, { inplace = true } = {}, _d = 0) {
  // As Foundry's: keys in dot notation are expanded at the top.
  if ((_d === 0) && Object.keys(other ?? {}).some(key => key.includes('.'))) other = foundry.utils.expandObject(other)
  if ((_d === 0) && Object.keys(original ?? {}).some(key => key.includes('.'))) {
    const expanded = foundry.utils.expandObject(original)
    if (inplace) { for (const key of Object.keys(original)) delete original[key]; Object.assign(original, expanded) }
    else original = expanded
  }
  const target = inplace ? (original ?? {}) : clonePlain(original ?? {})
  for (const [key, value] of Object.entries(other ?? {})) {
    if (isPlain(value) && isPlain(target[key])) target[key] = mergeObject(target[key], value, {}, _d + 1)
    else target[key] = isPlain(value) ? mergeObject({}, value, {}, _d + 1) : value
  }
  return target
}
Object.assign(foundry.utils, {
  mergeObject,
  deepClone: clonePlain,
  getType(value) {
    if (value === null) return 'null'
    if (Array.isArray(value)) return 'Array'
    if (typeof value === 'object') return isPlain(value) ? 'Object' : value.constructor.name
    return typeof value
  },
  getProperty: (object, path) => ((path && object) ? ((path in Object(object)) ? object[path] : path.split('.').reduce((o, key) => o?.[key], object)) : undefined),
  setProperty(object, path, value) {
    const keys = path.split('.')
    let o = object
    for (const key of keys.slice(0, -1)) o = (o[key] ??= {})
    o[keys.at(-1)] = value
    return true
  },
  isEmpty: value => (value == null) || ((typeof value === 'object') && (((value instanceof Map) || (value instanceof Set)) ? (value.size === 0) : (Object.keys(value).length === 0))),
})

/* -------------------------------------------- */
/*  Terms                                       */
/* -------------------------------------------- */

class RollTerm {
  /** Foundry's: a term's flavor, in brackets after it, as "1d6[fire]". */
  static FLAVOR_REGEXP_STRING = '(?:\\[([^\\]]+)\\])'
  static FLAVOR_REGEXP = new RegExp(RollTerm.FLAVOR_REGEXP_STRING, 'g')

  constructor({ options = {} } = {}) {
    this.options = options
    this._evaluated = false
  }
  get resolver() { return this._root?._resolver }
  get isDeterministic() { return true }
  /** As Foundry's: its expression, and its flavor after it, if any. */
  get formula() { return this.flavor ? `${this.expression}[${this.flavor}]` : this.expression }
  get flavor() { return this.options.flavor ?? '' }
  /** What a term of its class is made of, beside its options, for toJSON. */
  _data() { return {} }
  /**
   * As Foundry's: a term as plain data, its class by name; and a term made again of it, as
   * dnd5e 6 copies a modified die for a critical hit and module 0.32.0 copies a critical hit's
   * terms as they were without it.
   */
  toJSON() { return { class: this.constructor.name, options: this.options, evaluated: this._evaluated, ...this._data() } }
  // Foundry's RollTerm.fromJSON, which dnd5e 6.1's critical hits copy a term by (damage-roll.mjs:227).
  static fromJSON(json) { return this.fromData(JSON.parse(json)) }
  static fromData(data) {
    const classes = [...Object.values(foundry.dice.terms), ...Object.values(CONFIG.Dice.terms ?? {}), ...Object.values(CONFIG.Dice)]
    const Cls = classes.find(cls => cls?.name === data.class)
    if (!Cls) throw new Error(`No term class ${data.class}`)
    const term = new Cls({ ...data })
    // A die's number or size that was a roll of its own is one again.
    for (const key of ['_number', '_faces']) if (data[key]) term[key] = innerRoll(data[key].formula)
    term._evaluated = data.evaluated === true
    return term
  }
}

/** Text in a formula that isn't a term of its own, such as a lone "d8": none is made here. */
class StringTerm extends RollTerm {
  constructor({ term, options } = {}) { super({ options }); this.term = term }
  _data() { return { term: this.term } }
  get expression() { return this.term }
}

/**
 * A term in parentheses, as Foundry's: what's in them as text, which is a sum of numbers, worked
 * out when it's asked, or has dice, thrown as a roll of its own once it's evaluated. Since module
 * 0.64.0 made of a term wholly in brackets, a die's number or size among them; before, none was
 * made here.
 */
class ParentheticalTerm extends RollTerm {
  constructor({ term, options } = {}) { super({ options }); this.term = term }
  _data() { return { term: this.term } }
  get expression() { return `(${this.term})` }
  /** No die in it: no `d` before a number or a bracket, but a function's last letter, round()'s. */
  get isDeterministic() { return !/(?<![a-z])d[\d(]/i.test(this.term) }
  get dice() { return this.roll?.dice ?? [] }
  get total() { return this.isDeterministic ? Roll.safeEval(this.term) : this.roll?.total }
  async evaluate(options = {}) {
    if (!this.isDeterministic) {
      this.roll = new Roll(this.term)
      this.roll._root = this._root
      await this.roll.evaluate(options)
    }
    this._evaluated = true
    return this
  }
  evaluateSync(options = {}) {
    if (!this.isDeterministic) this.roll = new Roll(this.term).evaluateSync(options)
    this._evaluated = true
    return this
  }
}

/**
 * Since module 0.42.0, with `core.nestNegative`: a lone negative die after `+`, as `(1d4 * -1)`, as a
 * Foundry that wraps a negative term would make it: its die rolled within it, a die of no roll's own,
 * which knows the roll it's in by `_root`, and its total taken away.
 */
class NegativeGroup extends ParentheticalTerm {
  get isDeterministic() { return false }
  get dice() { return this.roll?.dice ?? [] }
  get total() { return -(this.roll?.total ?? 0) }
  async evaluate(options = {}) {
    this.roll = new Roll(/^\s*(\d*d\d+)/i.exec(this.term)[1])
    this.roll._root = this._root
    await this.roll.evaluate(options)
    this._evaluated = true
    return this
  }
}

/** A function of terms, such as max(1d4, 2): none is made here, but dnd5e's damage rolls look for them. */
class FunctionTerm extends RollTerm {
  constructor({ fn, terms = [], options } = {}) { super({ options }); this.fn = fn; this.terms = terms }
  _data() { return { fn: this.fn, terms: [...this.terms] } }
  get expression() { return `${this.fn}(${this.terms.join(', ')})` }
}

class NumericTerm extends RollTerm {
  constructor({ number, options } = {}) { super({ options }); this.number = Number(number) }
  _data() { return { number: this.number } }
  get total() { return this.number }
  get expression() { return String(this.number) }
  async evaluate() { this._evaluated = true; return this }
}

class OperatorTerm extends RollTerm {
  constructor({ operator, options } = {}) { super({ options }); this.operator = operator }
  _data() { return { operator: this.operator } }
  get expression() { return this.operator }
  async evaluate() { this._evaluated = true; return this }
}

class DiceTerm extends RollTerm {
  /** Foundry's: a DiceTerm knows no modifiers of its own; Die's are below. */
  static MODIFIERS = {}

  constructor({ number = 1, faces = 6, modifiers = [], results = [], options = {}, method } = {}) {
    super({ options })
    this._number = number
    this._faces = faces
    // Its modifiers, as Foundry's, its own, as dnd5e's D20Roll copies them; with
    // `core.staleModifiers`, those it held whenever they're set anew are kept apart, and applied all
    // the same.
    let held = [...modifiers]
    const given = []
    Object.defineProperty(this, 'modifiers', {
      configurable: true, enumerable: true,
      get: () => held,
      set: value => {
        if (core.staleModifiers) for (const modifier of held) if (!given.includes(modifier)) given.push(modifier)
        held = value
      },
    })
    Object.defineProperty(this, '_given', { configurable: true, get: () => given })
    this.results = [...results]
    this.method = method
  }
  _data() {
    return {
      number: this.number, faces: this.faces, modifiers: [...this.modifiers], results: this.results.map(r => ({ ...r })), method: this.method,
      ...((this._number instanceof Roll) && { _number: this._number.toJSON() }), ...((this._faces instanceof Roll) && { _faces: this._faces.toJSON() }),
    }
  }
  /**
   * As Foundry's, since module 0.64.0: a number or a size in brackets is a roll of its own, on
   * `_number` or `_faces`, and until it's evaluated the die's is what that roll says: nothing, or 0
   * with `core.zeroTotal`.
   */
  get number() { return (this._number instanceof Roll) ? this._number.total : this._number }
  set number(value) { this._number = value }
  get faces() { return (this._faces instanceof Roll) ? this._faces.total : this._faces }
  set faces(value) { this._faces = value }
  get expression() { return `${this._number}d${this._faces}${this.modifiers.join('')}` }
  /** Foundry's: a result raised or lowered by a modifier, or counted as a success, counts as its count. */
  get total() { return this.results.reduce((total, r) => (r.active ? total + (r.count ?? r.result) : total), 0) }
  /** Foundry's: the values of the active results, as dnd5e's success highlight counts them. */
  get values() { return this.results.filter(r => r.active).map(r => r.result) }
  get isDeterministic() { return false }

  /** Foundry's: multiply the number of dice, then add some, as a critical hit does; a roll too. */
  alter(multiply, add) {
    if (this._evaluated) throw new Error('An evaluated DiceTerm cannot be altered')
    if (this._number instanceof Roll) {
      if (multiply !== undefined) this._number = innerRoll(`(${this._number} * ${multiply})`)
      if (add) this._number = innerRoll(`(${this._number} + ${add})`)
      return this
    }
    if (multiply !== undefined) this._number = Math.floor(this._number * multiply)
    if (add !== undefined) this._number += add
    return this
  }

  async evaluate(options = {}) {
    if (this._evaluated) throw new Error('This term has already been evaluated')
    await this._evaluateAsync(options)
    this._evaluated = true
    return this
  }
  async _evaluateAsync(options = {}) {
    // Its size and number first, where they're rolls of their own, as dnd5e's BasicDie has them.
    for (const roll of [this._faces, this._number]) {
      if (!(roll instanceof Roll)) continue
      if (this._root) roll._root = this._root
      await roll.evaluate(options)
    }
    for (let n = this.results.length; n < this.number; n++) await this.roll(options)
    await this._evaluateModifiers()
    return this
  }

  /** Foundry's: the die's fulfillment first, then a random face. */
  async roll({ minimize = false, maximize = false, ...rest } = {}) {
    let result = core.unawaitedRoll ? this._roll({ minimize, maximize, ...rest }) : await this._roll({ minimize, maximize, ...rest })
    if (result instanceof Promise) result = undefined
    if (minimize) result = 1
    else if (maximize) result = this.faces
    if (result === undefined) result = this.randomFace()
    const roll = { result, active: true }
    this.results.push(roll)
    return roll
  }
  /** Interactive dice are asked of their roll's resolver, as manual dice would be. */
  _roll() { return this.resolver?.resolveResult(this) }
  randomFace() { return Math.ceil(random() * this.faces) }

  /**
   * Foundry's: each modifier is the command its letters name, applied with it; or, for letters no
   * command is, each command they start with in turn, longest first, applied bare. Unlike Foundry's,
   * the modifiers are left as written, which only the term's expression after evaluation would show.
   */
  async _evaluateModifiers() {
    const cls = this.constructor
    const all = Object.keys(cls.MODIFIERS).sort((a, b) => b.length - a.length)
    for (const modifier of this._applied()) {
      let command = (modifier.match(/[A-z]+/)?.[0] ?? '').toLowerCase()
      if (command in cls.MODIFIERS) {
        await this._evaluateModifier(command, modifier)
        continue
      }
      while (command) {
        const known = all.find(each => command.startsWith(each))
        if (!known) break
        await this._evaluateModifier(known, known)
        command = command.replace(known, '')
      }
    }
  }
  /**
   * The modifiers it applies: its own; with `core.staleModifiers`, every one it was given too, those
   * of advantage first, as dnd5e's BasicDie orders them.
   */
  _applied() {
    if (!core.staleModifiers || !this._given.length) return [...this.modifiers]
    const all = [...this._given, ...this.modifiers.filter(modifier => !this._given.includes(modifier))]
    const [rest, advantage] = all.partition(modifier => /^(adv|dis)\d*/i.test(modifier))
    return [...advantage, ...rest]
  }
  async _evaluateModifier(command, modifier) {
    let fn = this.constructor.MODIFIERS[command]
    if (typeof fn === 'string') fn = this[fn]
    if (fn instanceof Function) await fn.call(this, modifier)
  }

  /** Foundry's DiceTerm.compareResult: any other comparison, such as "==", matches nothing. */
  static compareResult(result, comparison, target) {
    switch (comparison) {
      case '=': return result === target
      case '<': return result < target
      case '<=': return result <= target
      case '>': return result > target
      case '>=': return result >= target
    }
    return false
  }

  /**
   * Foundry's DiceTerm._keepOrDrop: the active results on the wrong side of the cut are discarded,
   * then ties at the cut, in order, until as many are discarded as should be.
   */
  static _keepOrDrop(results, number, { keep = true, highest = true } = {}) {
    const ascending = keep === highest
    const values = results.filter(r => r.active).map(r => r.result).sort((a, b) => (ascending ? a - b : b - a))
    number = Math.clamp(keep ? values.length - number : number, 0, values.length)
    const cut = values[number]
    let discarded = 0
    const ties = []
    const comparison = ascending ? '<' : '>'
    for (const r of results) {
      if (!r.active) continue
      if (this.compareResult(r.result, comparison, cut)) {
        r.discarded = true
        r.active = false
        discarded++
      } else if (r.result === cut) ties.push(r)
    }
    for (const r of ties) {
      if (discarded < number) {
        r.discarded = true
        r.active = false
        discarded++
      }
    }
    return discarded
  }

  /** Foundry's DiceTerm._applyCount: every result, active or not, counts 1 or 0. */
  static _applyCount(results, comparison, target, { flagSuccess = false, flagFailure = false } = {}) {
    for (const r of results) {
      const success = this.compareResult(r.result, comparison, target)
      if (flagSuccess) {
        r.success = success
        if (success) delete r.failure
      } else if (flagFailure) {
        r.failure = success
        if (success) delete r.success
      }
      r.count = success ? 1 : 0
    }
  }
}

class Die extends DiceTerm {
  static DENOMINATION = 'd'

  /** Foundry v14's, as far as the app reads them: the rest (even, odd, df, sf, ms) are left out. */
  static MODIFIERS = {
    r: 'reroll', rr: 'rerollRecursive', x: 'explode', xo: 'explodeOnce',
    k: 'keep', kh: 'keep', kl: 'keep', d: 'drop', dh: 'drop', dl: 'drop',
    min: 'minimum', max: 'maximum', cs: 'countSuccess', cf: 'countFailures',
  }

  /**
   * Foundry's Die#reroll: the results walked in order from the first, each active one that meets
   * the condition rerolled, once (`r`), only the term's own first throw being checked, or
   * recursively (`rr`), its rerolls checked in their turn; `rM…` rerolls M at most.
   */
  async reroll(modifier, { recursive = false } = {}) {
    const match = modifier.match(/rr?([0-9]+)?([<>=]+)?([0-9]+)?/i)
    if (!match) return false
    let [max, comparison, target] = match.slice(1)
    if (max && !(target || comparison)) { target = max; max = null }
    max = Number.isNumeric(max) ? parseInt(max) : null
    target = Number.isNumeric(target) ? parseInt(target) : 1
    comparison = comparison || '='
    let checked = 0
    const initial = this.results.length
    while (checked < this.results.length) {
      const r = this.results[checked]
      checked++
      if (!r.active) continue
      if ((max !== null) && (max <= 0)) break
      if (DiceTerm.compareResult(r.result, comparison, target)) {
        r.rerolled = true
        r.active = false
        await this.roll(core.breakReroll ? {} : { reroll: true })
        if (max !== null) max -= 1
      }
      if (!recursive && (checked === initial)) break
      if (checked > 1000) throw new Error('Maximum recursion depth for exploding dice roll exceeded')
    }
  }
  async rerollRecursive(modifier) { return this.reroll(modifier, { recursive: true }) }

  /**
   * Foundry's Die#explode: one more die for each active result that meets the condition, the highest
   * face where it names none, recursively (`x`) or for the term's own first throw alone (`xo`).
   */
  async explode(modifier, { recursive = true } = {}) {
    const match = modifier.match(/xo?([0-9]+)?([<>=]+)?([0-9]+)?/i)
    if (!match) return false
    let [max, comparison, target] = match.slice(1)
    if (max && !(target || comparison)) { target = max; max = null }
    target = Number.isNumeric(target) ? parseInt(target) : this.faces
    comparison = comparison || '='
    max = Number.isNumeric(max) ? parseInt(max) : null
    let checked = 0
    const initial = this.results.length
    while (checked < this.results.length) {
      const r = this.results[checked]
      checked++
      if (!r.active) continue
      if ((max !== null) && (max <= 0)) break
      if (DiceTerm.compareResult(r.result, comparison, target)) {
        r.exploded = true
        await this.roll(core.breakReroll ? {} : { explode: true })
        if (max !== null) max -= 1
      }
      if (!recursive && (checked === initial)) break
      if (checked > 1000) throw new Error('Maximum recursion depth for exploding dice roll exceeded')
    }
  }
  async explodeOnce(modifier) { return this.explode(modifier, { recursive: false }) }

  /** Foundry's Die#keep: the highest (default) or lowest N, one where it names none or 0. */
  keep(modifier) {
    const match = modifier.match(/k([hl])?([0-9]+)?/i)
    if (!match) return false
    let [direction, number] = match.slice(1)
    direction = direction ? direction.toLowerCase() : 'h'
    number = parseInt(number) || 1
    DiceTerm._keepOrDrop(this.results, number, { keep: true, highest: direction === 'h' })
  }
  /** Foundry's Die#drop: the lowest (default) or highest N, one where it names none or 0. */
  drop(modifier) {
    const match = modifier.match(/d([hl])?([0-9]+)?/i)
    if (!match) return false
    let [direction, number] = match.slice(1)
    direction = direction ? direction.toLowerCase() : 'l'
    number = parseInt(number) || 1
    DiceTerm._keepOrDrop(this.results, number, { keep: false, highest: direction !== 'l' })
  }

  /** Foundry's Die#minimum: no higher than the die's faces, and the result kept, counting as the minimum. */
  async minimum(modifier) {
    if (core.breakMinimum) return
    const match = modifier.match(/(?:min)([0-9]+)/i)
    if (!match) return false
    const target = Math.min(parseInt(match[1]), this.faces)
    for (const r of this.results) if (r.result < target) r.count = target
  }
  /** Foundry's Die#maximum: no lower than 1, and the result kept, counting as the maximum. */
  async maximum(modifier) {
    const match = modifier.match(/(?:max)([0-9]+)/i)
    if (!match) return false
    const target = Math.max(parseInt(match[1]), 1)
    for (const r of this.results) if (r.result > target) r.count = target
  }

  /** Foundry's Die#countSuccess: a target it names none of is NaN, and counts nothing. */
  countSuccess(modifier) {
    const match = modifier.match(/(?:cs)([<>=]+)?([0-9]+)?/i)
    if (!match) return false
    const [comparison, target] = match.slice(1)
    DiceTerm._applyCount(this.results, comparison || '=', parseInt(target) ?? this.faces, { flagSuccess: true })
  }
  /** Foundry's Die#countFailures, the same. */
  countFailures(modifier) {
    const match = modifier.match(/(?:cf)([<>=]+)?([0-9]+)?/i)
    if (!match) return false
    const [comparison, target] = match.slice(1)
    DiceTerm._applyCount(this.results, comparison || '=', parseInt(target) ?? 1, { flagFailure: true })
  }
}

/* -------------------------------------------- */
/*  Roll                                        */
/* -------------------------------------------- */

const ROLL = Symbol('roll')

// Something in brackets, with others within it up to three deep in all, as `(floor((5 + 1) / 6))`.
const bracketed = within => `\\((?:[^()]|${within})*\\)`
const BRACKET = bracketed(bracketed('\\([^()]*\\)'))
/** A formula's pieces: each + and - outside brackets, and what stands between them. */
const PIECES = new RegExp(`[+-]|(?:${BRACKET}|[^+-])+`, 'g')
/** A die: its number and its size, each a number or in brackets, and its modifiers. */
const DIE = new RegExp(`^(${BRACKET}|\\d*)d(${BRACKET}|\\d+)(.*)$`, 'i')
/** A term wholly in brackets, what's in them apart. */
const GROUP = new RegExp(`^(?=${BRACKET}$)\\((.*)\\)$`, 's')

/** The roll a die keeps of a number or a size in brackets: of Foundry's default class, dnd5e's. */
const innerRoll = formula => new (CONFIG.Dice.BasicRoll ?? Roll)(formula)

class Roll {
  constructor(formula, data = {}, options = {}) {
    this.data = data
    this.options = options
    this.terms = this.constructor.parse(formula, data)
    this._evaluated = false
    this._total = undefined
    this.resetFormula()
  }

  static parse(formula, data) {
    // Foundry's Math functions, as far as min() and max() of two numbers, which dnd5e's wands use for
    // the most levels they cast at (`min(@item.uses.value, 3)`): any other function is invalid here.
    const number = '\\s*(-?\\d+(?:\\.\\d+)?)\\s*'
    const read = this.replaceFormulaData(String(formula), data, { missing: '0' })
      .replace(new RegExp(`\\b(min|max)\\(${number},${number}\\)`, 'gi'), (match, fn, a, b) => String(Math[fn.toLowerCase()](Number(a), Number(b))))
    // Module 0.42.0, with `core.nestNegative`: a die after `+ -`, and one so nested as a roll made
    // again from its formula has it, a NegativeGroup.
    const nested = core.nestNegative
      ? read.replace(/\(\s*(\d*d\d+)\s*\*\s*-1\s*\)/gi, '~$1').replace(/\+\s*-\s*(\d*d\d+)/gi, '+ ~$1') : read
    const text = nested.replace(/\+\s*-/g, '-').replace(/-\s*-/g, '+')
    const terms = []
    for (const piece of (text.match(PIECES) ?? []).map(p => p.trim()).filter(Boolean)) {
      if ((piece === '+') || (piece === '-')) terms.push(new OperatorTerm({ operator: piece }))
      else terms.push(this.parseTerm(piece))
    }
    return terms
  }

  static parseTerm(piece) {
    if (piece.startsWith('~')) return new NegativeGroup({ term: `${piece.slice(1)} * -1` })
    // As Foundry's: a term's flavor, in brackets after it, kept in its options, as "1d6[fire]".
    const [, body, flavor] = /^(.*?)(?:\[([^\]]+)\])?$/s.exec(piece)
    const options = flavor ? { flavor } : {}
    const group = GROUP.exec(body)
    if (group) return new ParentheticalTerm({ term: group[1].trim(), options })
    const dice = body.match(DIE)
    if (!dice) return new NumericTerm({ number: body, options })
    // Its modifiers, split as Foundry splits them (DiceTerm.MODIFIER_REGEXP): letters, then what
    // follows them up to the next letter, as "r<=2", "kh3" or "cs>=5".
    const modifiers = Array.from(dice[3].matchAll(/([A-z]+)([^A-z\s()+\-*/]+)?/g), ([text]) => text)
    const Cls = CONFIG.Dice.terms?.d ?? Die
    const read = text => (text.startsWith('(') ? innerRoll(text) : Number(text || 1))
    // A flavor right after a size in brackets is the brackets', as `1d(2 * 3)[fire]`'s.
    const theirs = flavor && dice[2].startsWith('(') && !dice[3]
    const faces = theirs ? `${dice[2]}[${flavor}]` : dice[2]
    return new Cls({ number: read(dice[1]), faces: read(faces), modifiers, options: theirs ? {} : options })
  }

  static replaceFormulaData(formula, data, { missing } = {}) {
    return formula.replace(/@([a-z0-9_.-]+)/gi, (match, path) => {
      const value = foundry.utils.getProperty(data, path)
      return (value === undefined) || (value === null) ? (missing ?? match) : String(value)
    })
  }

  static create(formula, data = {}, options = {}) { return new this(formula, data, options) }

  // As Foundry's: whether a formula can be rolled, with any data in it taken as 1. This parser
  // reads dice, with their modifiers' comparisons (module 0.22.0), numbers, terms in brackets
  // (module 0.64.0), + and -; only dice and numbers are taken as valid here. As Foundry's,
  // which evaluates it: a leading sign is accepted, as in dnd5e's "- 1d4 + 4" for a dice-less attack
  // less Reduce's d4 (module 0.21.0). This parser reads it as an operator, as dnd5e's own terms have
  // it; Foundry's may wrap a leading die in parentheses instead (RollParser#_wrapNegativeTerm), which
  // texts.mjs checks by hand.
  static validate(formula) {
    const text = String(formula).replace(/@([a-z.0-9_-]+)/gi, '1')
    if (!text.trim() || /[^\w\s+\-*/().,[\]<>=]/.test(text)) return false
    try {
      const terms = this.parse(text, {})
      const leading = (terms[0] instanceof OperatorTerm) && ['+', '-'].includes(terms[0].operator)
      if (leading && (terms.length > 1) && !(terms[1] instanceof OperatorTerm)) terms.shift()
      if (!terms.length || (terms[0] instanceof OperatorTerm) || (terms.at(-1) instanceof OperatorTerm)) return false
      return terms.every((term, index) => (term instanceof OperatorTerm) ? !(terms[index + 1] instanceof OperatorTerm)
        : (term instanceof DiceTerm) || ((term instanceof NumericTerm) && Number.isFinite(term.number)))
    } catch {
      return false
    }
  }

  static getFormula(terms) { return terms.map(term => term.formula).join(' ') }
  // As Foundry's: no leading + and no trailing operator; this parser makes no string terms to merge.
  static simplifyTerms(terms) {
    const simplified = [...terms]
    if ((simplified[0] instanceof OperatorTerm) && (simplified[0].operator === '+')) simplified.shift()
    while (simplified.at(-1) instanceof OperatorTerm) simplified.pop()
    return simplified
  }
  // As Foundry's: arithmetic of numbers and operators, as dnd5e's simplifyRollFormula adds them up,
  // and since module 0.64.0 of Math's functions by their names, as `floor(5 / 2)`.
  static safeEval(expression) {
    const result = new Function('math', `with (math) { return (${expression}) }`)(Math)
    if (!Number.isFinite(result)) throw new Error(`Roll.safeEval produced a non-numeric result from expression "${expression}"`)
    return result
  }
  // As Foundry's: the formula as last reset, which evaluating doesn't change.
  get formula() { return this._formula }
  toString() { return this._formula }
  resetFormula() { return (this._formula = this.constructor.getFormula(this.terms)) }
  /** As Foundry's, since module 0.65.0: its dice grown, and its numbers multiplied where asked, as dnd5e scales a cost. */
  alter(multiply, add, { multiplyNumeric = false } = {}) {
    for (const term of this.terms) {
      if (term instanceof DiceTerm) term.alter(multiply, add)
      else if (multiplyNumeric && (term instanceof NumericTerm)) term.number *= multiply
    }
    this.resetFormula()
    return this
  }
  get dice() { return this.terms.filter(term => term instanceof DiceTerm) }
  get total() { return (this._evaluated || !core.zeroTotal) ? this._total : 0 }
  get isDeterministic() { return this.terms.every(term => term.isDeterministic) }

  // A roll with no terms can't be evaluated, since module 0.64.0: there is nothing for Foundry's
  // parser to put in order [core, unverified].
  async evaluate(options = {}) {
    if (this._evaluated) throw new Error(`The ${this.constructor.name} has already been evaluated`)
    if (!this.terms.length) throw new Error('A roll of nothing cannot be evaluated')
    this._evaluated = true
    const { allowInteractive = true, minimize = false, maximize = false } = options
    // Manual dice ask the Gamemaster for every die of the roll, in a dialog.
    if (!this._root && (allowInteractive !== false) && !minimize && !maximize && core.interactive) {
      prompts.push(this.formula)
      this._resolver = { addTerm: async () => {}, resolveResult: term => term.faces }
    }
    // Module 0.42.0, with `core.freshTerms`: each die after `+` a copy of itself, as it is now.
    if (core.freshTerms) {
      this.terms = this.terms.map((term, index) => {
        const added = (term instanceof DiceTerm) && !term._evaluated && (this.terms[index - 1]?.operator === '+')
        if (!added) return term
        return new term.constructor({ number: term._number, faces: term._faces, modifiers: [...term.modifiers], options: { ...term.options } })
      })
    }
    for (const term of this.terms) {
      if (!(core.omitRoot && (term instanceof DiceTerm))) term._root = this._root ?? this
      if (!term._evaluated) await term.evaluate(options)
    }
    let sign = 1
    let total = 0
    for (const term of this.terms) {
      if (term instanceof OperatorTerm) sign = term.operator === '-' ? -1 : 1
      else total += sign * term.total
    }
    this._total = total
    return this
  }

  /** Evaluate a roll whose dice are all maximized or minimized, as Foundry allows synchronously. */
  evaluateSync({ maximize = false, minimize = false } = {}) {
    if (this._evaluated) throw new Error(`The ${this.constructor.name} has already been evaluated`)
    if (!this.terms.length) throw new Error('A roll of nothing cannot be evaluated')
    this._evaluated = true
    let sign = 1
    let total = 0
    for (const term of this.terms) {
      if (term instanceof OperatorTerm) { sign = term.operator === '-' ? -1 : 1; continue }
      if (term instanceof DiceTerm) {
        if (!maximize && !minimize) throw new Error('Only deterministic rolls can be evaluated synchronously')
        for (const roll of [term._faces, term._number]) if (roll instanceof Roll) roll.evaluateSync({ maximize, minimize })
        const value = maximize ? term.faces : 1
        for (let n = 0; n < term.number; n++) term.results.push({ result: value, active: true })
        term._evaluated = true
      }
      if ((term instanceof ParentheticalTerm) && !term._evaluated) term.evaluateSync({ maximize, minimize })
      total += sign * term.total
    }
    this._total = total
    return this
  }

  clone() { return new this.constructor(this._formula, this.data, this.options) }

  toJSON() {
    return { class: this.constructor.name, formula: this.formula, options: this.options, total: this._total, [ROLL]: this }
  }
  static fromData(data) { return data[ROLL] ?? new this(data.formula, {}, data.options) }
}

globalThis.Roll = Roll
foundry.dice = { Roll, terms: { RollTerm, DiceTerm, Die, NumericTerm, OperatorTerm, StringTerm, ParentheticalTerm, FunctionTerm } }
CONFIG.Dice = { ...CONFIG.Dice, terms: {}, randomUniform: random }
CONFIG.sounds = { dice: 'sounds/dice.wav' }
globalThis.CONST.DICE_ROLL_MODES = { PUBLIC: 'publicroll', PRIVATE: 'gmroll', BLIND: 'blindroll', SELF: 'selfroll' }
foundry.applications.instances = new Map()

/* -------------------------------------------- */
/*  Chat messages                               */
/* -------------------------------------------- */

class Collection extends Map {
  get contents() { return [...this.values()] }
  filter(fn) { return this.contents.filter(fn) }
  find(fn) { return this.contents.find(fn) }
}
export const messages = new Collection()
game.messages = messages
let messageIds = 0

/**
 * Since module 0.59.0, the chat messages written in a batch, as Foundry's `ChatMessage.updateDocuments`
 * writes them: each batch noted in `batches`, `{ user, ids }`, the user whose client wrote it and the
 * ids it named, those that threw among them; and two faults. `throwOn`, the ids of messages a batch
 * naming any of them throws whole for, nothing of it written, as Foundry refuses an operation one of
 * whose documents can't be written [core, unverified]; and `batchThrows`, while set, a batch of more
 * than one message throws whole, as one that fails on its way might, each written alone all the same.
 */
export const messageWrites = { batches: [], throwOn: new Set(), batchThrows: false }

/** A message's visibility, by roll or message mode. */
function applyMode(data, mode) {
  const gms = game.users.filter(user => user.isGM).map(user => user.id)
  if (core.forceBlind || ['blind', 'blindroll'].includes(mode)) { data.whisper = gms; data.blind = true }
  else if (['gm', 'gmroll'].includes(mode)) data.whisper = gms
  else if (['self', 'selfroll'].includes(mode)) data.whisper = [data.author]
}

/**
 * What a message's `system` was given that dnd5e's own schema of its type doesn't keep, or keeps as
 * something else: `{ type, path, given, kept }`. None is expected: whatever writes one, the module, a
 * stand-in or a harness, writes what a real dnd5e throws away. Said as the run ends, which then fails.
 */
const messageFaults = []
process.on('exit', () => {
  for (const { type, path, given, kept } of messageFaults) {
    console.log(`NOT KEPT by dnd5e's ${type} message: ${path} ${JSON.stringify(given)?.slice(0, 90)}${(kept === undefined) ? '' : ` as ${JSON.stringify(kept)}`}`)
  }
  if (messageFaults.length) process.exitCode = 1
})
function noteFaults(type, given, kept, path = 'system') {
  if (isPlain(given)) {
    for (const [key, value] of Object.entries(given)) {
      if ((value === undefined) || (typeof value === 'function')) continue
      if (!isPlain(kept) || !(key in kept)) messageFaults.push({ type, path: `${path}.${key}`, given: value })
      else noteFaults(type, value, kept[key], `${path}.${key}`)
    }
  } else if (Array.isArray(given) && Array.isArray(kept) && (given.length === kept.length)) given.forEach((value, i) => noteFaults(type, value, kept[i], `${path}.${i}`))
  else if ((Array.isArray(given) || (typeof given !== 'object')) && (given !== kept)) messageFaults.push({ type, path, given, kept })
}

/** What a uuid names, as Foundry's `fromUuidSync` finds it, for a message's own activity and item. */
function named(uuid) {
  const parts = (typeof uuid === 'string') ? uuid.split('.') : []
  let at = null
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [type, id] = [parts[i], parts[i + 1]]
    if (type === 'Scene') at = game.scenes?.get?.(id)
    else if (type === 'Token') at = at?.tokens?.get?.(id)
    else if (type === 'Actor') at = i ? at?.actor : game.actors.get(id)
    else if (type === 'Item') at = at?.items?.get?.(id)
    else if (type === 'Activity') at = at?.system?.activities?.get?.(id)
    else return null
    if (!at) return null
  }
  return at
}

/**
 * Foundry's ChatMessage, as far as dnd5e's own, which extends it, and the module use it. Its `system`
 * is made by dnd5e's data model of its type (`CONFIG.ChatMessage.dataModels`), so that a message holds
 * here what a real one holds, and nothing dnd5e's schema would throw away.
 */
class ChatMessage {
  constructor(data = {}) {
    const given = { author: game.user?.id ?? null, whisper: [], blind: false, ...data, flags: foundry.utils.deepClone(data.flags ?? {}) }
    const source = this.constructor.migrateData(given)
    const timestamp = source.timestamp ?? Date.now()
    Object.assign(this, {
      // Foundry's: when it was made, by the server's clock, which its timestamp is too.
      id: source._id ?? null, uuid: source._id ? `ChatMessage.${source._id}` : null, type: source.type ?? 'base', style: 0, timestamp, _stats: { createdTime: timestamp },
      author: game.users.get(source.author), _source: source,
      speaker: source.speaker ?? {}, speakerActor: speakerTokenActor(source.speaker) ?? game.actors.get(source.speaker?.actor) ?? null,
      alias: source.speaker?.alias ?? '', whisper: source.whisper, blind: source.blind, title: source.title ?? '',
      flavor: source.flavor ?? '', content: source.content ?? '', rolls: source.rolls ?? [], flags: source.flags,
    })
    this._model(source.system)
  }

  static documentName = 'ChatMessage'
  static metadata = {}
  static migrateData(source) { return source }
  /** As Foundry's: the class the system gives, whose messages are made. */
  static get implementation() { return CONFIG.ChatMessage?.documentClass ?? this }

  /** Its `system`, by dnd5e's data model of its type; for a message of no type of dnd5e's, as it's given. */
  _model(given) {
    const Model = CONFIG.ChatMessage?.dataModels?.[this.type]
    this.system = Model ? new Model(given ?? {}, { parent: this }) : (given ?? {})
    if (Model) noteFaults(this.type, given ?? {}, this.system._source)
    this._source.system = Model ? this.system._source : this.system
  }
  /** Changes, whole or in part, to its `system`. */
  _remodel(changes) {
    if (!CONFIG.ChatMessage?.dataModels?.[this.type]) { foundry.utils.mergeObject(this.system, changes); return }
    this.system.updateSource(changes)
    noteFaults(this.type, changes, this.system._source)
    this._source.system = this.system._source
  }

  toObject() { return { ...this._source, ...(this.system?._source && { system: foundry.utils.deepClone(this.system._source) }) } }
  applyRollMode(mode) { applyMode(this._source, mode); this.whisper = this._source.whisper; this.blind = this._source.blind }
  /** Foundry v14's, as dnd5e's BasicRoll#toMessage calls it (basic-roll.mjs:273). */
  applyMode(mode) { this.applyRollMode(mode) }
  prepareData() {}
  get isRoll() { return this.rolls.length > 0 }
  get isContentVisible() { return !this.blind || game.user.isGM }

  getFlag(scope, key) { return foundry.utils.getProperty(this.flags?.[scope] ?? {}, key) }
  /** As Foundry's: an update of the flag, so the update hook fires with it. */
  async setFlag(scope, key, value) { return this.update({ [`flags.${scope}.${key}`]: value }) }

  async _preCreate() {}
  _onCreate() {}
  _onUpdate() {}
  _onDelete() {}
  static async _preDeleteOperation() {}

  async delete() {
    messages.delete(this.id)
    this.deleted = true
    this._onDelete({}, game.user.id)
    return this
  }
  /** As Foundry's, before a message is made: changes, flat or nested, merged into what's made. */
  updateSource(changes = {}) {
    const changed = foundry.utils.expandObject(changes)
    const { system, type, ...rest } = changed
    if (type && (type !== this.type)) { this.type = this._source.type = type; this._model(system) }
    else if (system) this._remodel(system)
    foundry.utils.mergeObject(this, rest)
    return changed
  }
  /**
   * As Foundry's: changes, flat or nested, merged into the message, then the update hook, with the
   * operation's options. Since module 0.59.0 its `speakerActor` read again where its `speaker` changes,
   * as Foundry's getter reads it each time (`respeak`).
   */
  async update(changes = {}, options = {}) {
    const changed = foundry.utils.expandObject(changes)
    const { system, ...rest } = changed
    if (system) this._remodel(system)
    foundry.utils.mergeObject(this, rest)
    if (changed.speaker) respeak(this)
    this._onUpdate(changed, options, game.user.id)
    Hooks.callAll('updateChatMessage', this, changed, options, game.user.id)
    return this
  }

  /**
   * As Foundry's: the actor, and the token given, or else the actor's own as a token's synthetic
   * actor has it, or the one a harness says Foundry would find on the Gamemaster's scene
   * (`speakerToken`); none, as before, for an actor with none of them. A token on a scene
   * (token-core.mjs's) names its scene too, as Foundry's speaker does. A synthetic actor whose
   * `speakerNoToken` is set (token-core.mjs's fault) is spoken for by its actor alone, as a core that
   * didn't map it to its token would [core, unverified]. Since module 0.65.0, by the name given, or
   * else by the token's own, of a token given or a synthetic actor's, as two of one creature are told
   * apart by, or the actor's where neither is [core, unverified].
   */
  static getSpeaker({ actor, token, alias } = {}) {
    const own = actor?.speakerNoToken ? null : actor?.token
    const placed = token ?? own ?? actor?.speakerToken
    const tokenId = placed?.id
    const sceneId = placed?.parent?.id
    return {
      actor: actor?.id ?? null, ...(tokenId && { token: tokenId }), ...(sceneId && { scene: sceneId }),
      alias: alias ?? (token ?? own)?.name ?? actor?.name ?? null
    }
  }
  static applyRollMode(data, mode) { applyMode(data, mode) }
  static applyMode(data, mode) { applyMode(data, mode) }
  /**
   * Since module 0.59.0, as Foundry's: several messages written in one operation, each by its `_id`,
   * its changes flat or nested, merged in and its `updateChatMessage` hook fired, as `update` does;
   * the batch noted in `messageWrites.batches`, and thrown whole by its faults before anything is
   * written. An id no message has is passed over.
   * @param {object[]} updates
   * @param {object} [operation]
   * @returns {Promise<object[]>}   The messages written.
   */
  static async updateDocuments(updates = [], operation = {}) {
    const ids = updates.map(update => update._id)
    messageWrites.batches.push({ user: game.user?.id ?? null, ids })
    const refused = ids.find(id => messageWrites.throwOn.has(id))
    if (refused) throw new Error(`The message ${refused} cannot be written`)
    if (messageWrites.batchThrows && (ids.length > 1)) throw new Error('This batch cannot be written')
    const written = []
    for (const { _id, ...changes } of updates) {
      const message = messages.get(_id)
      if (!message) continue
      written.push(await message.update(changes, operation))
    }
    return written
  }
  static async create(data, options = {}) {
    const source = { author: game.user.id, whisper: [], blind: false, ...data }
    applyMode(source, options.rollMode ?? options.messageMode ?? source.rollMode ?? 'public')
    const message = new this.implementation({ ...source, _id: `msg${String(++messageIds).padStart(13, '0')}`, timestamp: Date.now() })
    if ((await message._preCreate(data, options, game.user)) === false) return undefined
    // As Foundry's: the creating client's own hook first, which may change what's made, through
    // updateSource, or stop it; only where the harness's hooks can be called so.
    if ((typeof Hooks.call === 'function') && (Hooks.call('preCreateChatMessage', message, source, options, game.user.id) === false)) return undefined
    messages.set(message.id, message)
    message.prepareData()
    message._onCreate(source, options, game.user.id)
    // As Foundry's: with the options it was created with, and who created it, this client's user.
    Hooks.callAll('createChatMessage', message, options, game.user.id)
    return message
  }
}

/**
 * Since module 0.59.0: a message's `speakerActor` again, as Foundry's ChatMessage#speakerActor reads
 * it each time, by its speaker's token on its scene and else the world actor of its id: the stand-in
 * sets it once as the message is made, so it's set again as its speaker changes. One a harness made
 * a getter of, read each time already, is left as it is.
 * @param {object} message
 */
function respeak(message) {
  const own = Object.getOwnPropertyDescriptor(message, 'speakerActor')
  if (own && !('value' in own)) return
  message.speakerActor = speakerTokenActor(message.speaker) ?? game.actors.get(message.speaker?.actor) ?? null
}

/**
 * The actor of the token a speaker names on its scene, as Foundry's speakerActor finds it, where the
 * world has scenes (token-core.mjs's); null otherwise.
 * @param {object} [speaker]
 * @returns {Actor|null}
 */
function speakerTokenActor(speaker) {
  if (!speaker?.scene || !speaker?.token) return null
  return game.scenes?.get?.(speaker.scene)?.tokens?.get?.(speaker.token)?.actor ?? null
}

// ---- dnd5e's own, over Foundry's ----
foundry.documents = { ...foundry.documents, ChatMessage, BaseChatMessage: ChatMessage }
globalThis.ChatMessage = ChatMessage
CONFIG.DND5E ??= {}
const own = async path => import(`${DND5E}/module/${path}`)
const { default: ChatMessage5e } = await own('documents/chat-message.mjs')
const { default: registry } = await own('registry.mjs')
const { default: TargetsField } = await own('data/chat-message/fields/targets-field.mjs')
/** An item a card keeps a copy of (`system.deltas.deleted`), made again of it, as dnd5e finds the item of a use that spent it. */
class ItemOnCard {
  constructor(data) { Object.assign(this, data); this.system ??= {} }
  static get implementation() { return this }
  static [Symbol.hasInstance](value) { return ['Item5e', 'ItemOnCard'].includes(value?.constructor?.name) }
  scaledClone() { return this }
}

globalThis.Actor ??= class {}
globalThis.Item ??= ItemOnCard
/** dnd5e's own activities, whose data and items activity5e.mjs stands in for. */
export const activities5e = Object.fromEntries(await Promise.all(['Attack', 'Check', 'Damage', 'Heal', 'Save', 'Transform', 'Utility']
  .map(async kind => [`${kind}Activity`, (await own(`documents/activity/${kind.toLowerCase()}.mjs`)).default])))

/** Whether dnd5e finds a message's item: a harness takes it off for a card whose item can't be found. */
let itemsFound = true
/**
 * dnd5e's getAssociatedItem on every message, or, given false, taken off for a row that reads a card
 * whose item dnd5e can't find, and put back after.
 * @param {boolean} [on=true]
 */
export function associateItems(on = true) { itemsFound = on }

/** What dnd5e finds by a uuid, whatever a harness's `fromUuidSync` answers of its own. */
function finding(find) {
  const given = globalThis.fromUuidSync
  globalThis.fromUuidSync = (uuid, options) => named(uuid) ?? given?.(uuid, options) ?? null
  try { return find() } finally { globalThis.fromUuidSync = given }
}

/** dnd5e's own message. */
class Message extends ChatMessage5e {
  getAssociatedItem(options) { return itemsFound ? finding(() => super.getAssociatedItem(options)) : undefined }
  getAssociatedActivity(options) { return finding(() => super.getAssociatedActivity(options)) }
  getAssociatedActor() { return super.getAssociatedActor() ?? null }
}
CONFIG.ChatMessage = { documentClass: Message, dataModels: (await own('data/chat-message/_module.mjs')).config }

/** Each kind of activity's class, as dnd5e's `CONFIG.DND5E.activityTypes` holds them: activity5e.mjs's, once it's loaded. */
export const activityTypes5e = {}
/**
 * What dnd5e's own code reads of `CONFIG.DND5E` beside what a harness sets of it: its activities, which
 * properties of a weapon its damage has too, and where a tool's name is.
 */
const CONFIG5E = {
  activityTypes: activityTypes5e, itemProperties: Object.fromEntries(['ada', 'mgc', 'sil'].map(key => [key, { isPhysical: true }])),
  traits: { tool: { configKey: 'tools', labels: { localization: 'DND5E.TRAIT.Tool' } } },
}
let config5e = CONFIG.DND5E
Object.defineProperty(CONFIG, 'DND5E', {
  configurable: true, enumerable: true, get: () => config5e,
  set: given => { config5e = given; if (given) for (const [key, value] of Object.entries(CONFIG5E)) given[key] ??= value },
})
CONFIG.DND5E = config5e

/**
 * What dnd5e's own code reads of the global `dnd5e` beside what a harness sets of it: its registry of
 * messages, which files a roll's under its card's id and its type, its damage roll and its activities.
 */
let global5e
const complete = given => {
  if (!given) return given
  given.registry = { ...given.registry, messages: registry.messages }
  given.dice ??= {}
  if (!('DamageRoll' in given.dice)) Object.defineProperty(given.dice, 'DamageRoll', { configurable: true, enumerable: true, get: () => CONFIG.Dice.DamageRoll })
  given.settings ??= {}
  given.documents = { ...given.documents, activity: { ...activities5e, ...given.documents?.activity } }
  const models = given.dataModels ??= {}
  models.chatMessage = { ...models.chatMessage, fields: { TargetsField, ...models.chatMessage?.fields } }
  return given
}
global5e = complete(globalThis.dnd5e ?? {})
Object.defineProperty(globalThis, 'dnd5e', { configurable: true, enumerable: true, get: () => global5e, set: given => { global5e = complete(given) } })
globalThis.getDocumentClass = name => (name === 'ChatMessage' ? CONFIG.ChatMessage.documentClass : undefined)
