// dnd5e's items and activities, as far as players' attacks, spells and features from the app use them.
// Since module 0.65.0 what an activity does as it's used is dnd5e's own: using it, what it spends and
// gives back, its card and the card's buttons, its attack and damage rolls and their configuration are
// methods of dnd5e's own activity classes, lent to the classes here (activity-own.mjs), and each message
// they make goes through dnd5e's own model of its type (dice-core.mjs). What's here is what dnd5e prepares
// from an item's data, which the harnesses' items, made by hand, don't have: an activity's fields and
// their defaults, its name by its kind, its number of targets (a formula of the scaling) and its
// duration, its item's unless it overrides them, its uses and what it consumes, a weapon's base damage,
// modes and ammunition, a check's checks and DC, a Cast's copy of its spell and the activities linked to
// it, a forward and the activity it names, and what a card says of an item that is source data. Written
// from dnd5e's source; a line named here with no release is 5.3.3's.

import { activityTypes5e } from './dice-core.mjs'
import { ConsumptionError, UsesField, cardDataOf, lendCost, lendOwnSteps, ownSteps, usageOf } from './activity-own.mjs'
import { drawCard } from './usage-card.mjs'
import { performBulkUpdate } from './dnd5e-cards.mjs'

const { mergeObject, deepClone, getProperty, setProperty } = foundry.utils

export class Collection extends Map {
  /** As Foundry's: its values, not its entries. */
  [Symbol.iterator]() { return this.values() }
  get contents() { return [...this.values()] }
  find(fn) { return this.contents.find(fn) }
  filter(fn) { return this.contents.filter(fn) }
  map(fn) { return this.contents.map(fn) }
  some(fn) { return this.contents.some(fn) }
  first() { return this.contents[0] }
}

/** How many concentration effects have been made, for their ids. */
let concentrations = 0

/**
 * What happened on the Gamemaster's screen that shouldn't: dialogs, warnings, placements. Since
 * module 0.54.0 also what dnd5e's summon activity would place (`placed`, from `placeSummons`) and
 * each of its usage dialogs opened by a card's Summon button (`summonDialogs`). Since module 0.58.0
 * the creature it then fetches to place, and how many (`fetched`); how often its compendium browser
 * opened to pick one by Challenge Rating (`browsed`), and what the browser picks (`browserPick`, a
 * case's to set; null, as when it's closed).
 */
export const screen = {
  notifications: [], subsequent: [], templates: 0, summons: 0, placed: [], summonDialogs: [], fetched: [], browsed: 0, browserPick: null,
}

/**
 * What a harness turns on of core that the port leaves out by default: since module 0.53.0,
 * `storedActorId`, an actor's `inCombat` by the actor id its combatant stored when it was made, core's
 * other reading, as transform5e.mjs's `port.faults.storedActorId` [core, unverified].
 */
export const port = { storedActorId: false }

/**
 * uses-field.mjs:44-69: `rollRecharge` on uses that recharge, bound to what has them, as dnd5e
 * defines it on its prepared uses; not enumerable, so the uses read as before.
 * @param {object|undefined} uses
 * @param {Item5e|Activity} subject
 */
function prepareRecharge(uses, subject) {
  if (!uses || !Array.from(uses.recovery ?? []).some(recovery => recovery?.period === 'recharge')) return
  Object.defineProperty(uses, 'rollRecharge', { value: (...args) => UsesField.rollRecharge.call(subject, ...args), configurable: true, enumerable: false })
}

/** The activity class each use makes, by type, as dnd5e's CONFIG.DND5E.activityTypes has it. Midi swaps them. */
export const activityTypes = {}

/**
 * What else prepares an item, after its own data and activities, each given the item: as
 * enchant5e.mjs gives it its effects and applies its enchantments, as dnd5e's prepareData does.
 * @type {((item: Item5e) => void)[]}
 */
export const itemPreparers = []

/**
 * spellcasting-model.mjs:254-257, 420-422: the slot each method of spellcasting casts a spell of a
 * level with by default: a leveled spell its level's, and Pact Magic its pact slots, whatever the
 * spell's level, but for a cantrip.
 */
const SPELLCASTING = {
  spell: { getSpellSlotKey: level => `spell${level}` },
  pact: { getSpellSlotKey: level => ((level === 0) ? 'spell0' : 'pact') },
}

/**
 * scaling.mjs, alike in 5.3.3 and 6.0.5: how far an item is scaled, as its roll data has it, so
 * that a formula's `@scaling` is one more than its increase, and `@scaling.increase` the increase
 * itself. Since module 0.64.0; before, the roll data had the bare increase.
 */
class Scaling {
  constructor(increase) { this.increase = increase }
  get value() { return this.increase + 1 }
  toString() { return this.value }
}

/* -------------------------------------------- */
/*  Damage parts                                */
/* -------------------------------------------- */

/**
 * A part of an activity's damage or healing, as dnd5e's DamageData: a number of dice, their
 * denomination and a bonus, its types, and how many dice each level of scaling adds.
 */
class DamageData {
  constructor({ number = 1, denomination = 8, bonus = '', types = ['slashing'], scaling = 0, custom = null }) {
    // damage-field.mjs:35-38: a custom formula as dnd5e keeps it, `{ enabled, formula }`; a fixture's
    // string is one enabled.
    const own = (typeof custom === 'string') ? { enabled: true, formula: custom } : { enabled: custom?.enabled === true, formula: custom?.formula ?? '' }
    Object.assign(this, { number, denomination, bonus, custom: own, scalingNumber: scaling })
    this.types = new Set(types)
  }
  get formula() {
    if (this.custom.enabled) return this.custom.formula
    const dice = this.number ? `${this.number}d${this.denomination}` : ''
    return [dice, this.bonus].filter(Boolean).join(' + ')
  }
  /** module/data/shared/damage-field.mjs:84-112, for whole scaling: more dice per level. */
  scaledFormula(increase) {
    if (increase instanceof Scaling) increase = increase.increase
    if (this.custom.enabled || !increase || !this.scalingNumber) return this.formula
    const dice = `${this.number + (this.scalingNumber * increase)}d${this.denomination}`
    return [dice, this.bonus].filter(Boolean).join(' + ')
  }
  clone() { return new DamageData({ ...this, types: [...this.types], scaling: this.scalingNumber }) }
}

/**
 * A part of an activity's damage labelled at a scaling, as dnd5e's prepareDamageLabel labels it
 * (5.3.3 base-activity.mjs:648-685, 6.0.5 :668-705), in the fields the module reads: its formula
 * with the dice its scaling adds; its type, where it has one alone; and its label, the formula and
 * the names of its types. Since module 0.62.0.
 * @param {DamageData} part
 * @param {number} scaling
 * @returns {{formula: string, damageType: string|null, label: string}}
 */
function scaledLabel(part, scaling) {
  const formula = part.scaledFormula(scaling)
  const types = [...part.types]
  const names = types.map(type => CONFIG.DND5E?.damageTypes?.[type]?.label ?? CONFIG.DND5E?.healingTypes?.[type]?.label).filter(Boolean)
  const label = names.length ? `${formula} ${new Intl.ListFormat('en', { type: 'conjunction' }).format(names)}` : formula
  return { formula, damageType: (types.length === 1) ? types[0] : null, label }
}

/**
 * A count as dnd5e's prepareFormulaValue works it out: a number, or a sum of numbers, @scaling and
 * @item.level, the spell's level as it's cast (spell.mjs:650-654). Its @scaling is the increase,
 * not dnd5e's one more, as the harnesses' counts are written for, such as Bless's `3 + @scaling`.
 * @param {number|string|undefined} formula
 * @param {object} rollData
 * @returns {number|null}
 */
function countOf(formula, rollData) {
  if ((formula === undefined) || (formula === null) || (formula === '')) return null
  if (typeof formula === 'number') return formula
  const values = { '@scaling': rollData.scaling?.increase ?? 0, '@item.level': rollData.item?.level ?? 0 }
  const terms = formula.split('+').map(term => term.trim()).map(term => (term in values) ? values[term] : Number(term))
  return terms.every(Number.isFinite) ? terms.reduce((sum, n) => sum + n, 0) : null
}

/* -------------------------------------------- */
/*  Items                                       */
/* -------------------------------------------- */

export class Item5e {
  /**
   * @param {Actor} actor
   * @param {object} data   { id, name, type, img, flags, system: {...}, activities: [{...}] }
   */
  constructor(actor, data) {
    this.actor = actor
    this.parent = actor
    /** The rules effects give it (documents/applied-rules.mjs), which dnd5e's rolls ask for: none, unless a case gives some. */
    this.appliedRules = new Map()
    this._source = deepClone(data)
    this.#prepare()
  }

  #prepare() {
    const data = this._source
    Object.assign(this, { id: data.id, _id: data.id, name: data.name, type: data.type, img: data.img ?? `${data.id}.webp` })
    this.flags = data.flags ?? {}
    const system = data.system ?? {}
    const item = this
    this.system = {
      ...system,
      properties: new Set(system.properties ?? []),
      identified: system.identified !== false,
      get isVersatile() { return this.properties.has('ver') },
      /** weapon.mjs:181-215, a thrown light weapon thrown off-hand too (:203-206) */
      get attackModes() {
        if (item.type !== 'weapon') return []
        const modes = []
        const thrownRanged = this.properties.has('thr') && (this.attackType === 'ranged')
        if (!thrownRanged) {
          if (this.isVersatile || !this.properties.has('two')) modes.push({ value: 'oneHanded', label: 'One-Handed' })
          if (this.isVersatile || this.properties.has('two')) modes.push({ value: 'twoHanded', label: 'Two-Handed' })
        }
        if (this.properties.has('lgt')) modes.push({ value: 'offhand', label: 'Off-Hand' })
        if (this.properties.has('thr')) {
          if (modes.length) modes.push({ rule: true })
          modes.push({ value: 'thrown', label: 'Thrown' })
          if (this.properties.has('lgt')) modes.push({ value: 'thrown-offhand', label: 'Offhand Throw' })
        }
        return modes
      },
      /** weapon.mjs:144-156 */
      get ammunitionOptions() {
        if (!item.actor || !this.properties.has('amm')) return []
        return item.actor.itemTypes.consumable
          .filter(i => i.system.type?.value === 'ammo')
          .map(ammo => ({ item: ammo, value: ammo.id, label: `${ammo.name} (${ammo.system.quantity})`, disabled: !ammo.system.quantity }))
          .sort((a, b) => a.label.localeCompare(b.label))
      },
    }
    // Every consumable has uses, none of them where none are given, which dnd5e reads of the ammunition an attack spends.
    if (data.type === 'consumable') this.system.uses ??= { spent: 0, max: null, recovery: [], autoDestroy: false }
    Object.defineProperty(this.system, 'getCardData', { value: ({ activity }) => cardDataOf(item, activity), configurable: true, enumerable: false })
    // Since module 0.58.0: its uses' maximum, stored as a formula, worked out as uses-field.mjs:43
    // (5.3.3 and 6.0.5 alike) works it out, by prepareFormulaValue: here one that is a number,
    // such as "1", made that number; any other kept as it's stored. What's left isn't kept, but
    // read from what's spent.
    if (system.uses && (typeof system.uses.max === 'string') && /^\s*\d+\s*$/.test(system.uses.max)) {
      this.system.uses = { ...system.uses, max: Number(system.uses.max) }
    }
    // Since module 0.55.0: the item's data as stored, as a DataModel keeps it, not listed among its own.
    Object.defineProperty(this.system, '_source', { value: deepClone(system), configurable: true, enumerable: false })
    if (system.damage?.base || (data.type === 'consumable')) this.system.damage = { ...system.damage, base: new DamageData(system.damage?.base ?? { number: null, denomination: null, types: [] }) }
    /** spell.mjs:251-260: the Cast activity a spell dnd5e keeps for an item is cast by. */
    if (data.type === 'spell') {
      Object.defineProperty(this.system, 'linkedActivity', {
        configurable: true,
        get() { return linkedActivity(item.actor, item.getFlag('dnd5e', 'cachedFor')) },
      })
      /**
       * spell.mjs:275-280, for a leveled spell: how far above its own level its Cast activity casts
       * it, or null. A cantrip's scaling with its caster's level isn't ported.
       */
      Object.defineProperty(this.system, 'scalingIncrease', {
        configurable: true,
        get() {
          if (!(this.level > 0)) return null
          const activity = this.linkedActivity
          if (!activity?.spell?.level || (activity.spell.level <= this.level)) return null
          return activity.spell.level - this.level
        },
      })
    }
    // activities-field.mjs:17-18: in order of their sort, 0 where none is given; a stable sort, so
    // that those of the same sort keep the order they're given in.
    const activities = (data.activities ?? []).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
    this.system.activities = new Collection(activities.map(a => {
      const type = a.type ?? 'attack'
      const Activity = activityTypes[type] ?? ACTIVITIES[type]
      return [a.id, new Activity(this, a)]
    }))
    prepareRecharge(this.system.uses, this)
    for (const prepare of itemPreparers) prepare(this)
  }

  get uuid() { return `${this.actor.uuid}.Item.${this.id}` }
  get isEmbedded() { return true }
  get isOwner() { return true }
  get inCompendium() { return false }
  get pack() { return null }
  /** item.mjs:405-407: a spell's own increase, from its Cast activity's level, before the flag. */
  get scalingIncrease() { return this.system?.scalingIncrease ?? this.flags.dnd5e?.scaling ?? 0 }
  getFlag(scope, key) { return getProperty(this.flags?.[scope] ?? {}, key) }
  /** What's kept of a copy a use works with is kept of the item itself, as Foundry writes a document by its id. */
  get #kept() { return [...new Set([this, this.actor?.items?.get(this.id) ?? this])] }
  async setFlag(scope, key, value) {
    for (const item of this.#kept) {
      item._source.flags ??= {}
      item._source.flags[scope] ??= {}
      setProperty(item._source.flags[scope], key, value)
      item.#prepare()
    }
    return this
  }
  /** As Foundry's: a copy, with changes, given as dotted keys or nested objects, merged in. */
  clone(changes = {}) {
    const data = mergeObject(deepClone(this._source), foundry.utils.expandObject(deepClone(changes)))
    return new Item5e(this.actor, data)
  }
  updateSource(changes = {}) {
    const expanded = foundry.utils.expandObject(deepClone(changes))
    // dnd5e keeps an item's activities in system.activities, by id, as an activity's own uses are
    // spent (mixin.mjs:1213-1220); this keeps them in a list, each changed where its id is.
    const activities = expanded.system?.activities
    if (activities) {
      delete expanded.system.activities
      for (const [id, change] of Object.entries(activities)) {
        const source = this._source.activities?.find(activity => activity.id === id)
        if (source) mergeObject(source, change)
      }
    }
    mergeObject(this._source, expanded)
    this.#prepare()
  }
  async update(changes = {}) { for (const item of this.#kept) item.updateSource(changes) }
  /** item.mjs:942-946: an activity's changes, as an update of the item, as dnd5e's sheet makes them. */
  async updateActivity(id, updates) {
    if (!this.system.activities.has(id)) throw new Error(`Activity of ID ${id} could not be found to update`)
    return this.update({ [`system.activities.${id}`]: foundry.utils.expandObject(updates) })
  }
  prepareFinalAttributes() {}
  toObject() { return deepClone(this._source) }
  /**
   * item.mjs:856-866: the actor's roll data, with the item's level and uses, and its scaling; a
   * spell's level as it's cast, its own and its scaling flag, or else its Cast activity's increase
   * (spell.mjs:650-654).
   */
  getRollData() {
    const level = this.system.level ?? 0
    const item = {
      level: (this.type === 'spell')
        ? level + (this.flags.dnd5e?.scaling ?? ((level !== 0) ? (this.system.scalingIncrease ?? 0) : 0))
        : level,
    }
    const uses = this.system.uses
    if (uses) {
      const max = Number(uses.max) || 0
      const spent = Number(uses.spent) || 0
      item.uses = { value: Math.max(max - spent, 0), max, spent }
    }
    return { ...this.actor.getRollData(), item, scaling: new Scaling(this.scalingIncrease) }
  }
}

/* -------------------------------------------- */
/*  Actors                                      */
/* -------------------------------------------- */

/**
 * Give an actor what uses need: items, spell slots, armor class, statuses, concentration and combat.
 * @param {Actor5e} actor
 * @param {object} gear   { items: [...], spells: {spell1: {value, max, level}}, ac }
 */
export function equip(actor, { items = [], spells = {}, ac = 15, concentrationLimit = 1 } = {}) {
  actor.items = new Collection()
  for (const data of items) actor.items.set(data.id, new Item5e(actor, data))
  // Since module 0.55.0, each item prepared again once all are on the actor, as dnd5e prepares an
  // actor's items before their final data: so that a Cast finds its spell's copy wherever that is
  // listed (cast-data.mjs:51).
  for (const item of actor.items.values()) item.updateSource({})
  Object.defineProperty(actor, 'itemTypes', {
    configurable: true,
    get() {
      const types = { weapon: [], consumable: [], spell: [], feat: [] }
      for (const item of actor.items.values()) (types[item.type] ??= []).push(item)
      return types
    },
  })
  actor.system.spells = Object.fromEntries(Object.entries(spells).map(([key, slot]) => [key, {
    type: key === 'pact' ? 'pact' : 'leveled', label: key, ...slot,
  }]))
  actor.system.attributes.ac = { value: ac }
  actor.system.attributes.concentration = { limit: concentrationLimit }
  // Since module 0.42.0 each attack kind's bonus to hit too, which a case sets after this, as this
  // replaces each kind's bonuses.
  const none = () => Object.fromEntries(['mwak', 'rwak', 'msak', 'rsak', 'save', 'heal', 'other'].map(kind => [kind, { bonus: '' }]))
  actor.system.rolls = { ...actor.system.rolls, attack: none(), damage: none() }
  actor.statuses ??= new Set()
  // As dnd5e-cards.mjs's Character has it since module 0.29.0: each effect with the Concentrating
  // status, the item it's on, the time it was made and its actor; the items, those on the actor.
  const effects = new Collection()
  actor.concentration = {
    effects,
    get items() { return new Set(effects.map(effect => actor.items.get(effect.flags.dnd5e.item.id)).filter(Boolean)) },
  }
  /**
   * actor.mjs:1026-1055 (6.0.5 1091-1120): the effect concentration on an activity makes, with what
   * it's given (`flags.dnd5e.scaling`, as mixin.mjs:244 gives it) merged in, as
   * active-effect.mjs:700-719 merges it, once `dnd5e.preBeginConcentrating` hasn't refused it.
   */
  actor.beginConcentrating = async (activity, data = {}) => {
    if (Hooks.call?.('dnd5e.preBeginConcentrating', actor, activity.item, data, activity) === false) return
    const id = `conc-${activity.id}-${++concentrations}`
    const scaling = foundry.utils.getProperty(data, 'flags.dnd5e.scaling') ?? data['flags.dnd5e.scaling']
    const effect = {
      id, name: `Concentrating: ${activity.item.name}`, documentName: 'ActiveEffect', parent: actor,
      statuses: new Set(['concentrating']), _stats: { createdTime: Date.now() },
      // `data` is the activity's id here, which the harnesses look concentrations up by.
      flags: { dnd5e: { item: { id: activity.item.id, data: activity.id }, ...((scaling !== undefined) && { scaling }) } },
      getFlag(scope, key) { return foundry.utils.getProperty(this.flags?.[scope] ?? {}, key) },
    }
    effects.set(id, effect)
    return effect
  }
  /** actor.mjs:1065-1108, by an effect's id: then the deletion hook, as Foundry's. */
  actor.endConcentration = async id => {
    const effect = effects.get(id)
    effects.delete(id)
    if (effect) await Hooks.callAll('deleteActiveEffect', effect, {}, game.user?.id)
    return effect ? [effect] : []
  }
  actor.updateEmbeddedDocuments = async (type, updates) => {
    for (const { _id, ...changes } of updates) {
      const item = actor.items.get(_id)
      if (item) item.updateSource(changes)
    }
  }
  actor.deleteEmbeddedDocuments = async (type, ids) => { for (const id of ids) actor.items.delete(id) }
  actor.createEmbeddedDocuments = async () => {}
  actor.appliedRules ??= new Map()
  actor.performBulkUpdate ??= performBulkUpdate
  if (!Object.getOwnPropertyDescriptor(actor, 'inCombat')) {
    Object.defineProperty(actor, 'inCombat', {
      configurable: true,
      // Foundry v14's Actor#inCombat (module 0.53.0): "at least one Combatant in the active Combat
      // that represents it", the one the Gamemaster views (`game.combat`), never another: a token's
      // creature by its token and scene; any other by its combatant's actor now, as transform5e.mjs's
      // actors are matched, or under `port.storedActorId` by the actor id the combatant stored
      // [core, unverified].
      get() {
        const token = actor.isToken ? actor.token : null
        return Array.from(game.combat?.combatants?.values?.() ?? []).some(cb => (token
          ? (cb.tokenId === token.id) && (cb.sceneId === token.parent?.id)
          : ((port.storedActorId ? cb.actorId : cb.actor?.id) === actor.id)))
      },
    })
  }
  return actor
}

/* -------------------------------------------- */
/*  Activities                                  */
/* -------------------------------------------- */

/**
 * base-activity.mjs:579,829-841 and spell.mjs:414: whether an activity takes concentration, as its
 * duration has it once prepared: its own where it overrides its item's, or else its item's, a
 * spell's being whether the spell has the concentration property. A fixture's flat `concentration`
 * decides where it's given; one with neither takes none.
 * @param {Item5e} item
 * @param {object} data   The activity's: `concentration`, or `duration: { override, concentration }`.
 * @returns {boolean}
 */
function concentrationOf(item, data) {
  if (data.concentration !== undefined) return data.concentration === true
  const duration = data.duration
  if (!duration) return false
  if (!duration.override && (item.type === 'spell')) return item.system.properties?.has('concentration') === true
  return duration.concentration === true
}

/**
 * What every kind of activity has, as dnd5e's ActivityMixin over BaseActivityData.
 */
export class Activity {
  static type = 'utility'
  /**
   * Since module 0.55.0, dnd5e's own title for the kind, `DND5E.<KIND>.Title` as localized, which
   * the stub gives as it is: each kind's class has its own.
   */
  static title = 'Use'
  /** What dnd5e says of the kind beside, none of it here: `like`, the kind it's dealt with as. */
  static metadata = {}

  constructor(item, data) {
    this.item = item
    this._data = data
    // Since module 0.55.0, base-activity.mjs:559 (6.0.5 :588): one with no name of its own, or a
    // blank one, is named by its kind's title, as prepared; its source keeps the name it was given.
    const title = this.constructor.title
    Object.assign(this, { id: data.id, type: this.constructor.type, name: data.name || title })
    this.activation = data.activation ?? { type: 'action', value: 1 }
    // What dnd5e prepares for the sheet: the bonus to hit and the damage, as labelled.
    this.labels = deepClone(data.labels ?? {})
    this.range = { units: data.range ?? 'ft' }
    this.duration = { concentration: concentrationOf(item, data) }
    // target-field.mjs:47-60: the count is a formula of the scaling, worked out as the item is prepared.
    // Since module 0.55.0, base-activity.mjs:829-839 (_setOverride): unless it overrides it, the item's
    // target, where it has one, its kind and number of targets merged in before the count is worked
    // out; `special` holds Midi-QOL's "-self".
    const override = data.targetOverride === true
    const merged = (!override && item.system?.target?.affects) ? item.system.target.affects : null
    // Since module 0.61.0 the template's size and width too, in feet, which dnd5e's placing reads
    // (`templateSize`, `templateWidth`): numbers, as target-field.mjs:47-68 prepares them, or null
    // where none is given; and how many templates (`templateCount`), 1 where it has a type and none
    // is given, null where it has none (target-field.mjs:56-65).
    this.target = {
      template: {
        type: data.template ?? '', size: data.templateSize ?? null, width: data.templateWidth ?? null, height: null, units: 'ft',
        count: data.template ? (data.templateCount ?? 1) : null,
      },
      affects: {
        type: merged?.type ?? data.affects ?? 'creature',
        count: countOf(merged ? merged.count : data.count, item.getRollData()),
        special: merged?.special ?? data.special ?? '',
      },
      prompt: true,
      override,
    }
    this._source = { name: data.name ?? '', target: { affects: { count: (data.count === undefined) ? '' : String(data.count) } } }
    this.damage = {
      parts: (data.damage ?? []).map(part => new DamageData(part)),
      critical: { bonus: data.criticalBonus ?? '', allow: data.criticalAllow === true },
      onSave: data.onSave ?? 'half',
    }
    // Since module 0.62.0, as dnd5e prepares the labels of any item at its scalingIncrease
    // (5.3.3 item.mjs:405-406, 6.0.5 :418-419, by prepareDamageLabel): an item whose
    // flags.dnd5e.scaling is above 0, such as a scroll written at a level or a copy scaled to the
    // level a spell is held at, has each part of its damage labelled at that scaling, in place of
    // the labels given. At 0 the labels given stand, none derived. Healing is labelled so too, by
    // the heal activity's own.
    const scaling = Number(item.flags?.dnd5e?.scaling) || 0
    if ((scaling > 0) && this.damage.parts.length) this.labels.damage = this.damage.parts.map(part => scaledLabel(part, scaling))
    this.consumption = {
      targets: (data.consumption ?? []).map(target => new ConsumptionTarget(this, target)),
      spellSlot: data.spellSlot !== false,
      // An item's activity used at a level chosen, such as the Hat of Many Spells' check; since
      // module 0.59.0 with its most, as dnd5e keeps it (consumption-field.mjs), "" for none.
      scaling: { allowed: data.scaling?.allowed === true, max: data.scaling?.max ?? '' },
    }
    // base-activity.mjs:81 and uses-field.mjs:43-45: its own uses, such as a forward's once a day,
    // with how many are left; none where it's given none.
    if (data.uses) {
      const max = Number(data.uses.max) || 0
      const spent = Number(data.uses.spent) || 0
      this.uses = { ...deepClone(data.uses), max, spent, value: max ? Math.min(Math.max(max - spent, 0), max) : 0 }
      prepareRecharge(this.uses, this)
    }
    this.img = data.img ?? null
    this.metadata = { title, usage: usageOf(this.constructor.type, screen) }
    // What dnd5e's own spending asks of its settings, where a world has none of it.
    CONFIG.DND5E.activityActivationTypes ??= {}
    const methods = (CONFIG.DND5E.spellcasting ??= {})
    for (const [key, { getSpellSlotKey }] of Object.entries(SPELLCASTING)) if (methods[key]) methods[key].getSpellSlotKey ??= getSpellSlotKey
    ownSteps(this)
  }

  get actor() { return this.item.actor }
  get uuid() { return `${this.item.uuid}.Activity.${this.id}` }
  get relativeUUID() { return `.Item.${this.item.id}.Activity.${this.id}` }
  get canUse() { return this._data.canUse !== false }
  get isSpell() { return this.item.type === 'spell' }
  /**
   * base-activity.mjs:158-160 (6.0.5's :187-189): its consumption's scaling allowed, or its item's
   * own, as spell.mjs:193-195 has a leveled spell of a method with slots; since module 0.59.0 as
   * dnd5e's, where it was a spell's alone.
   */
  get canScale() {
    return (this.consumption.scaling.allowed === true)
      || (this.isSpell && (this.item.system.level > 0) && (this.item.system.method !== 'innate'))
  }
  /** base-activity.mjs:231-234 */
  get requiresSpellSlot() { return this.isSpell && this.canScale }
  /** base-activity.mjs:221-223 */
  get requiresConcentration() { return this.duration.concentration }
  /** Each with its relative UUID, as AppliedEffectField gives it. */
  get applicableEffects() {
    return (this._data.effects ?? []).map(effect => (typeof effect === 'string' ? { _id: effect } : effect))
      .map(effect => (effect.relativeUUID ? effect : { ...effect, relativeUUID: `.ActiveEffect.${effect._id ?? effect.id}` }))
  }
  get ability() { return this._data.ability ?? 'str' }
  /** base-activity.mjs: an activity's changes, through its item's (item.mjs:942-946). */
  async update(changes = {}) { return this.item.updateActivity(this.id, changes) }
  /** mixin.mjs:1174-1178 */
  getLinkedActivity(relativeUUID) {
    if (!this.actor) return null
    relativeUUID ??= this.item.getFlag('dnd5e', 'cachedFor')
    return linkedActivity(this.actor, relativeUUID)
  }
  getActionType() { return this._data.actionType ?? 'other' }
  getRollData() { return this.item.getRollData() }
  get damageFlavor() { return 'Damage Roll' }

  /* -------------------------------------------- */
  /*  Use                                         */
  /* -------------------------------------------- */

  /** mixin.mjs:842: nothing follows a use but for the kinds that roll at once. */
  _triggerSubsequentActions(config, results) {}

  /* -------------------------------------------- */
  /*  Damage                                      */
  /* -------------------------------------------- */

  /** base-activity.mjs:768-791 */
  _processDamagePart(damage, rollConfig, rollData, index = 0) {
    const scaledFormula = damage.scaledFormula(rollConfig.scaling ?? rollData.scaling)
    const parts = scaledFormula ? [scaledFormula] : []
    const data = { ...rollData, mod: this.actor.system.abilities[this.ability].mod }
    if (index === 0) {
      const bonus = getProperty(this.actor ?? {}, `system.rolls.damage.${this.getActionType(rollConfig.attackMode)}.bonus`)
      if (bonus && !/^0+$/.test(bonus)) parts.push(bonus)
    }
    const lastType = this.item.getFlag('dnd5e', `last.${this.id}.damageType.${index}`)
    return {
      data, parts,
      options: {
        type: (damage.types.has(lastType) ? lastType : null) ?? [...damage.types][0],
        types: [...damage.types],
        properties: [],
      },
    }
  }

}

/* -------------------------------------------- */
/*  Attack activities                           */
/* -------------------------------------------- */

export class AttackActivity extends Activity {
  static type = 'attack'
  static title = 'Attack'

  constructor(item, data) {
    super(item, data)
    // attack-data.mjs:199-205: a weapon's own damage, here its attack's first part, is its base
    // damage, which its attacks include unless told not to.
    if ((item.type === 'weapon') && (data.includeBase !== false) && this.damage.parts[0]) this.damage.parts[0].base = true
  }

  /** attack-data.mjs:123-132 */
  get criticalThreshold() { return this._data.criticalThreshold ?? 20 }

  /** attack-data.mjs's `attack`, as far as its ability and those it may be made with: a finesse weapon's two where it names none. */
  get attack() {
    const either = (this._data.attack?.ability === '') && this.item.system.properties?.has?.('fin')
    return { ability: this._data.attack?.ability ?? '', abilities: new Set(either ? ['str', 'dex'] : [this.ability].filter(Boolean)) }
  }

  /**
   * attack-data.mjs:51-63, where its attack names an ability: none; its spellcasting ability; that
   * one; or else the best of those it may use, a finesse weapon's Strength or Dexterity, a ranged
   * one's Dexterity, any other's Strength. As before for one that names none.
   */
  get ability() {
    const chosen = this._data.attack?.ability
    if (chosen === undefined) return super.ability
    if (chosen === 'none') return null
    if (chosen === 'spellcasting') return this.actor?.system.attributes?.spellcasting ?? 'int'
    if (chosen in (CONFIG.DND5E.abilities ?? {})) return chosen
    const available = this.item.system.properties?.has?.('fin') ? ['str', 'dex']
      : (this.actionType.startsWith('r') ? ['dex'] : ['str'])
    const abilities = this.actor?.system.abilities ?? {}
    return available.reduce((best, key) => ((abilities[key]?.mod ?? -Infinity) > (abilities[best]?.mod ?? -Infinity) ? key : best), available[0])
  }

  /**
   * attack-data.mjs:68-71, with the type and classification prepareData gives it from its item
   * (:190-194): a weapon's, a spell's attack ranged unless its activity says otherwise, as Guiding
   * Bolt's does, and anything else's melee.
   */
  get actionType() {
    const value = this._data.attackType ?? this.item.system.attackType ?? (this.isSpell ? 'ranged' : 'melee')
    const classification = this._data.attackClassification ?? this.item.system.attackClassification
      ?? (this.isSpell ? 'spell' : 'weapon')
    return `${value === 'ranged' ? 'r' : 'm'}${classification === 'spell' ? 'sak' : 'wak'}`
  }

  /** base-activity.mjs:729-733: a melee weapon thrown, or made a ranged attack, is a ranged weapon attack. */
  getActionType(attackMode = '') {
    const actionType = this._data.actionType ?? this.actionType
    if ((actionType === 'mwak') && (attackMode?.startsWith('thrown') || (attackMode === 'ranged'))) return 'rwak'
    return actionType
  }

  /**
   * attack-data.mjs:259-279, simplified: the ability modifier and proficiency, and a magic bonus; and
   * since module 0.42.0 the actor's own bonus to its kind of attack, `ruleBonus`, where it has
   * one, as an effect such as Bless adds it, for the attack mode's kind (`rolls.attack.<kind>.bonus`).
   */
  getAttackData({ ability, attackMode } = {}) {
    const rollData = this.getRollData()
    const parts = ['@mod', '@prof']
    if (this._data.magic) parts.push(String(this._data.magic))
    const data = { ...rollData, mod: this.actor.system.abilities[ability ?? this.ability].mod }
    const ruleBonus = this.actor?.system.rolls?.attack?.[this.getActionType(attackMode)]?.bonus
    if (ruleBonus) {
      parts.push('@ruleBonus')
      data.ruleBonus = ruleBonus
    }
    return { parts, data }
  }

  /** attack.mjs:70-72: opens the attack dialog on the Gamemaster's screen. */
  _triggerSubsequentActions(config, results) {
    screen.subsequent.push(results.message?.id ?? null)
  }

  /**
   * base-activity.mjs:768-791, and attack-data.mjs:371-416 for the base part: its versatile die for
   * two hands, and, for a melee weapon attack, its wielder's extra dice on a critical hit (:410-413).
   */
  _processDamagePart(damage, rollConfig, rollData, index = 0) {
    if (!damage.base) return super._processDamagePart(damage, rollConfig, rollData, index)
    let part = damage
    if ((rollConfig.attackMode === 'twoHanded') && this._data.versatile) {
      part = new DamageData({ ...damage, types: [...damage.types], denomination: this._data.versatile })
    }
    const roll = super._processDamagePart(part, rollConfig, rollData, index)
    roll.base = true
    // attack-data.mjs:385-392: an off-hand attack's damage without its wielder's modifier, unless it's
    // less than nothing. The fixtures write the @mod dnd5e adds into the part itself (module 0.41.0).
    if ((this.item.type === 'weapon') && rollConfig.attackMode?.endsWith('offhand') && !(roll.data.mod < 0)) {
      roll.parts = roll.parts.map(each => each.replace(/\s*\+\s*@mod\b/g, '').replace(/^@mod\s*\+\s*/, '')).filter(each => each && (each !== '@mod'))
    }
    const criticalBonusDice = this.actor?.getFlag('dnd5e', 'meleeCriticalDamageDice') ?? 0
    if ((this.getActionType(rollConfig.attackMode) === 'mwak') && (parseInt(criticalBonusDice) !== 0)) {
      setProperty(roll, 'options.critical.bonusDice', criticalBonusDice)
    }
    return roll
  }
}

/* -------------------------------------------- */
/*  Save, damage, healing and utility           */
/* -------------------------------------------- */

/** save.mjs and save-data.mjs */
export class SaveActivity extends Activity {
  static type = 'save'
  static title = 'Save'

  constructor(item, data) {
    super(item, data)
    // save-data.mjs:38: "Visible to All" is on until someone turns it off, and then its button is for everyone.
    this.save = { ability: new Set(data.save ?? ['dex']), dc: { value: data.dc ?? 13 }, visible: data.saveVisible ?? true }
  }

  getActionType() { return this._data.actionType ?? 'save' }

}

/** damage.mjs and damage-data.mjs */
export class DamageActivity extends Activity {
  static type = 'damage'
  static title = 'Damage'

  /** damage.mjs:52-54: rolls the damage at once, opening its dialog on the Gamemaster's screen. */
  _triggerSubsequentActions(config, results) {
    screen.subsequent.push(results.message?.id ?? null)
  }
}

/** heal.mjs and heal-data.mjs */
export class HealActivity extends Activity {
  static type = 'heal'
  static title = 'Heal'

  constructor(item, data) {
    super(item, data)
    this.healing = new DamageData({ types: ['healing'], ...(data.healing ?? {}) })
    // Since module 0.62.0, as dnd5e labels a heal activity's healing at the item's scaling, by
    // prepareDamageLabel (5.3.3 heal-data.mjs:41 and base-activity.mjs:648-685, 6.0.5
    // heal-data.mjs:47 and :668-705): above 0, labelled at it in place of the labels given.
    const scaling = Number(item.flags?.dnd5e?.scaling) || 0
    if ((scaling > 0) && this.healing.formula) this.labels.damage = [scaledLabel(this.healing, scaling)]
  }

  get damageFlavor() { return 'Healing Roll' }
  getActionType() { return this._data.actionType ?? 'heal' }

  /** heal.mjs:56-58 */
  _triggerSubsequentActions(config, results) {
    screen.subsequent.push(results.message?.id ?? null)
  }

}

/** utility.mjs and utility-data.mjs */
export class UtilityActivity extends Activity {
  static type = 'utility'
  static title = 'Use'

  constructor(item, data) {
    super(item, data)
    this.roll = { formula: data.formula ?? '', prompt: data.prompt === true, name: data.rollName ?? '', visible: data.rollVisible === true }
  }

}

/* -------------------------------------------- */
/*  Summons                                     */
/* -------------------------------------------- */

/**
 * The first of a set, as core's Set#first gives it, or null.
 * @param {Set} set
 * @returns {*}
 */
const firstOf = set => (set?.size ? set.values().next().value : null)

/**
 * dnd5e's own helpers a label is worked out with, where a harness gives them (utils.mjs's formatCR
 * and simplifyBonus, dice/simplify-roll-formula.mjs), else the formula as it's written.
 */
const crOf = (formula, rollData) => {
  const { formatCR, simplifyBonus } = globalThis.dnd5e?.utils ?? {}
  return (formatCR && simplifyBonus) ? formatCR(simplifyBonus(formula, rollData)) : String(formula ?? '')
}
const countOf5e = (formula, rollData) => {
  const simplify = globalThis.dnd5e?.dice?.simplifyRollFormula
  if (!simplify) return String(formula ?? '')
  const count = simplify(Roll.replaceFormulaData(formula, rollData))
  return /^-?\d+(\.\d+)?$/.test(count) ? parseInt(count) : count
}

/**
 * A document of the run's own to draw a dialog's form in: the run's, where it has one, as dish-core.mjs
 * draws cards.
 * @returns {Promise<Document>}
 */
let ownDocument = null
async function drawingDocument() {
  if (typeof globalThis.document?.createElement === 'function') return globalThis.document
  if (!ownDocument) {
    const { JSDOM } = await import('jsdom')
    ownDocument = new JSDOM('').window.document
  }
  return ownDocument
}

/**
 * Since module 0.54.0, summon.mjs and summon-data.mjs: an activity that summons creatures, ported
 * where the module meets it. Its data (summon-data.mjs:30-55), each with a default, so that a bare
 * `{ type: 'summon' }` is one with nothing to summon, as the e2e's are: `profiles`, `creatureSizes`
 * and `creatureTypes` (Sets), `summon.mode` and `summon.prompt`, and the class whose levels decide
 * what a feature offers (`visibility.identifier`, or a fixture's `classIdentifier`); and
 * `availableProfiles` (86-89) by `relevantLevel` (base-activity.mjs:209-213). Its use: `canSummon`
 * (53-55, by core's User#can), `_prepareUsageConfig` (62-74, the scene `globalThis.canvas?.scene`),
 * `_usageChatButtons` (6.0.5's 80-87), `shouldHideChatButton` (101-104) and `_finalizeUsage`
 * (109-119), which counts `screen.summons`; and
 * `placeSummons` (130-147) to `dnd5e.preSummon`, where what it would place is kept in `screen.placed`
 * with the item's scaling; since module 0.58.0 on to the creature fetched (150 [6.0.5 141]): for a
 * summoning by Challenge Rating the one `queryActor` (236-249 [229-242]) answers, else the profile's,
 * kept in `screen.fetched` with as many as `getPlacement` (495-509 [491-503]) would place, and
 * nothing further: nothing is placed or put on a canvas. `summonCardHtml` draws its card for a
 * viewer; the card's Summon button's action is 563-600's, with `SummonUsageDialog` below. Line
 * references with no release are to 5.3.3.
 */
export class SummonActivity extends Activity {
  static type = 'summon'
  static title = 'Summon'

  constructor(item, data) {
    super(item, data)
    this.profiles = (data.profiles ?? []).map(profile => ({
      _id: profile._id, count: profile.count ?? '', cr: profile.cr ?? '', name: profile.name ?? '',
      level: { min: profile.level?.min ?? null, max: profile.level?.max ?? null },
      types: new Set(profile.types ?? []), uuid: profile.uuid ?? '',
    }))
    this.creatureSizes = new Set(data.creatureSizes ?? [])
    this.creatureTypes = new Set(data.creatureTypes ?? [])
    this.summon = { mode: data.summon?.mode ?? '', prompt: data.summon?.prompt ?? true }
    this.visibility = { identifier: data.visibility?.identifier ?? data.classIdentifier ?? '' }
    // summon.mjs:29-43, its title kept.
    this.metadata = {
      title: this.metadata.title,
      usage: { ...this.metadata.usage, dialog: SummonUsageDialog, actions: { placeSummons: SummonActivity.#placeSummons } },
    }
  }

  /** base-activity.mjs:209-213: a leveled spell's level as cast, else its class's or character's. */
  get relevantLevel() {
    const keyPath = ((this.item.type === 'spell') && (this.item.system.level > 0)) ? 'item.level'
      : this.visibility.identifier ? `classes.${this.visibility.identifier}.levels` : 'details.level'
    return getProperty(this.getRollData(), keyPath) ?? 0
  }

  /** summon-data.mjs:86-89 */
  get availableProfiles() {
    const level = this.relevantLevel
    return this.profiles.filter(e => ((e.level.min ?? -Infinity) <= level) && (level <= (e.level.max ?? Infinity)))
  }

  /** summon.mjs:53-55 */
  get canSummon() {
    return (game.user?.can?.('TOKEN_CREATE') === true) && (game.user.isGM || (game.settings.get('dnd5e', 'allowSummoning') === true))
  }

  /** summon.mjs:62-74 */
  _prepareUsageConfig(config) {
    config = super._prepareUsageConfig(config)
    const summons = this.availableProfiles
    if (config.create !== false) {
      config.create ??= {}
      config.create.summons ??= this.canSummon && globalThis.canvas?.scene && summons.length && this.summon.prompt
    }
    config.summons ??= {}
    config.summons.profile ??= summons[0]?._id ?? null
    config.summons.creatureSize ??= firstOf(this.creatureSizes)
    config.summons.creatureType ??= firstOf(this.creatureTypes)
    return config
  }

  /** summon.mjs:87-96 [6.0.5 80-87] */
  _usageChatButtons(message) {
    if (!this.availableProfiles.length) return super._usageChatButtons(message)
    const button = { action: 'placeSummons', icon: 'fa-solid fa-spaghetti-monster-flying', label: { value: 'DND5E.SUMMON.Action.Summon' } }
    return [button].concat(super._usageChatButtons(message))
  }

  /** summon.mjs:101-104 [92-95]: since module 0.61.0 any other button as the activity's. */
  shouldHideChatButton(button, message) {
    return ((button.action ?? button.dataset?.action) === 'placeSummons') ? !this.canSummon : super.shouldHideChatButton(button, message)
  }

  /** summon.mjs:109-119 */
  async _finalizeUsage(config, results) {
    await super._finalizeUsage(config, results)
    if (config.create?.summons) {
      screen.summons++
      try {
        results.summoned = await this.placeSummons(config.summons)
      } catch (err) {
        results.summoned = []
        screen.notifications.push(`SummonActivity#use ${err.message}`)
      }
    }
  }

  /**
   * summon.mjs:130-155 [6.0.5 121-146]: refused without `canSummon` or a scene; the profile found,
   * or an error; `dnd5e.preSummon`, where what it would place is kept, with the item's scaling, the
   * level it's cast at. Since module 0.58.0, then the creature's uuid, as dnd5e reads it: by
   * Challenge Rating from `this.queryActor`, which an own property of the activity answers before
   * its class's, else the profile's; nothing more where none comes back. What dnd5e then fetches is
   * kept, with as many as `getPlacement` places, by the profile's count at the level it's cast at;
   * where to place them and their tokens aren't ported.
   */
  async placeSummons(options) {
    if (!this.canSummon || !globalThis.canvas?.scene) return
    const profile = this.profiles.find(p => p._id === options?.profile)
    if (!profile) throw new Error(`DND5E.SUMMON.Warning.NoProfile ${options?.profile} ${this.item.name}`)
    if (Hooks.call('dnd5e.preSummon', this, profile, options) === false) return
    screen.placed.push({ ...options, scaling: this.item.flags.dnd5e?.scaling ?? 0, item: this.item.id, activity: this.id })
    const uuid = (this.summon.mode === 'cr') ? await this.queryActor(profile) : profile.uuid
    if (!uuid) return
    screen.fetched.push({ uuid, count: parseInt(countOf5e(profile.count || '1', this.getRollData())), item: this.item.id, activity: this.id })
    return []
  }

  /**
   * summon.mjs:236-249 [6.0.5 229-242]: dnd5e's compendium browser, opened for one NPC of the
   * profile's Challenge Rating or lower, of its types where it names any: counted, never drawn; what
   * it picks, `screen.browserPick`, or null as when it's closed.
   * @param {object} profile
   * @returns {Promise<string|null>}
   */
  async queryActor(profile) {
    screen.browsed++
    return screen.browserPick ?? null
  }

  /** summon.mjs:563-600: the card's Summon button, on the activity as it was cast. */
  static async #placeSummons(event, target, message) {
    const config = { create: { summons: true }, summons: {} }
    let needsConfiguration = false
    const profiles = this.availableProfiles
    if (profiles.length === 1) config.summons.profile = profiles[0]._id
    else needsConfiguration = true
    if ((this.creatureSizes.size > 1) || (this.creatureTypes.size > 1)) needsConfiguration = true
    if (needsConfiguration) {
      try {
        await SummonUsageDialog.create(this, config, {
          button: { icon: 'fa-solid fa-spaghetti-monster-flying', label: 'DND5E.SUMMON.Action.Summon' },
          display: { all: false, create: { summons: true } },
        })
      } catch {
        return
      }
    }
    try {
      await this.placeSummons(config.summons)
    } catch (err) {
      screen.notifications.push(`SummonsActivity#placeSummons ${err.message}`)
    }
  }
}

/**
 * Since module 0.54.0, summon-usage-dialog.mjs (both releases alike) over activity-usage-dialog.mjs's
 * ActivityUsageDialog, as far as a card's Summon button opens it: its activity, item and `config`, the
 * very object it's given (14-19, 82-118); a render in core's order [core, V12/V13; the V14 pages say
 * only that preRender fires before the render and is awaited]: `isFirstRender` set, the base context
 * (159-168), the `preRenderSummonUsageDialog`, `preRenderActivityUsageDialog` and
 * `preRenderApplicationV2` hooks with `(app, context, options)`, then the creation part's context
 * (173-181; summon-usage-dialog.mjs 29-85), its fields drawn as a form of selects, then the `render…`
 * hooks, each render counted (`renders`); `use()` as #onUse (493-499), the form merged into the
 * config; `choose()` as a change made in it (534-537), merged and drawn again; `close()`; `create`
 * (551-563). A select of a field that isn't required has core's blank option first [core,
 * unverified]. Each is listed in `screen.summonDialogs`.
 */
export class SummonUsageDialog {
  #activityId
  #item
  #config
  #used = false
  #rendered = false
  #closers = []

  constructor(options = {}) {
    this.options = { display: { all: true }, ...options }
    this.#activityId = options.activity.id
    this.#item = options.activity.item
    this.#config = options.config
    this.renders = 0
    this.closed = false
    this.form = null
    screen.summonDialogs.push(this)
  }

  get activity() { return this.item.system.activities.get(this.#activityId) }
  get item() { return this.#item }
  get config() { return this.#config }
  get used() { return this.#used }
  get rendered() { return this.#rendered }

  /** As an application's, for `create`'s one listener. */
  addEventListener(type, listener) { if (type === 'close') this.#closers.push(listener) }

  /** activity-usage-dialog.mjs:461-467 */
  _shouldDisplay(section) {
    const display = this.options.display
    if (getProperty(display, section) !== undefined) return getProperty(display, section)
    const [group] = section.split('.')
    if ((group !== section) && (group in display)) return display[group]
    return display.all ?? true
  }

  /** summon-usage-dialog.mjs:95-117 */
  getProfileLabel(profile, rollData) {
    let label
    if (profile.name) label = profile.name
    else if (this.activity.summon.mode === 'cr') {
      label = game.i18n.format('DND5E.SUMMON.Profile.ChallengeRatingLabel', { cr: crOf(profile.cr, rollData) })
    } else label = globalThis.fromUuidSync?.(profile.uuid)?.name
    label ??= '—'
    const count = countOf5e(profile.count ?? '1', rollData)
    if (count) label = `${count} × ${label}`
    return label
  }

  /** summon-usage-dialog.mjs:29-85 */
  async _prepareCreationContext(context) {
    const profiles = this.activity.availableProfiles
    if (this._shouldDisplay('create.summons') && (profiles.length || (this.activity.creatureSizes.size > 1) || (this.activity.creatureTypes.size > 1))) {
      context.hasCreation = true
      context.summonsFields = []
      if (getProperty(this.options.display, 'create.summons') === undefined) {
        context.summonsFields.push({ name: 'create.summons', value: this.config.create?.summons, checkbox: true })
      }
      if (this.config.create?.summons) {
        const rollData = this.activity.getRollData()
        if (profiles.length > 1) {
          let options = profiles.map(profile => ({ value: profile._id, label: this.getProfileLabel(profile, rollData) }))
          if (options.every(o => o.label.startsWith('1 × '))) options = options.map(({ value, label }) => ({ value, label: label.replace('1 × ', '') }))
          context.summonsFields.push({ name: 'summons.profile', value: this.config.summons?.profile, options, blank: false })
        } else context.summonsProfile = profiles[0]?._id
        if (this.activity.creatureSizes.size > 1) context.summonsFields.push({
          name: 'summons.creatureSize', value: this.config.summons?.creatureSize, blank: true,
          options: Array.from(this.activity.creatureSizes).map(value => ({ value, label: CONFIG.DND5E?.actorSizes?.[value]?.label })),
        })
        if (this.activity.creatureTypes.size > 1) context.summonsFields.push({
          name: 'summons.creatureType', value: this.config.summons?.creatureType, blank: true,
          options: Array.from(this.activity.creatureTypes).map(value => ({ value, label: CONFIG.DND5E?.creatureTypes?.[value]?.label })),
        })
      }
    } else if (profiles.length === 1) context.summonsProfile = profiles[0]._id
    return context
  }

  /** The creation part's form, as summon-usage-creation.hbs and core's formField draw it. */
  async #drawForm(context) {
    const doc = await drawingDocument()
    const form = doc.createElement('form')
    for (const field of context.summonsFields ?? []) {
      if (field.checkbox) {
        const input = doc.createElement('input')
        Object.assign(input, { type: 'checkbox', name: field.name, checked: field.value === true })
        form.append(input)
        continue
      }
      const select = doc.createElement('select')
      select.name = field.name
      const options = field.blank ? [{ value: '', label: '' }, ...field.options] : field.options
      for (const { value, label } of options) {
        const option = doc.createElement('option')
        option.value = value
        option.textContent = label ?? ''
        if (value === field.value) option.selected = true
        select.append(option)
      }
      form.append(select)
    }
    if (context.summonsProfile) {
      const input = doc.createElement('input')
      Object.assign(input, { type: 'hidden', name: 'summons.profile', value: context.summonsProfile })
      form.append(input)
    }
    return form
  }

  /** What the form holds, as FormDataExtended reads it, expanded. */
  #formData() {
    const flat = {}
    for (const element of this.form?.elements ?? []) {
      if (!element.name) continue
      flat[element.name] = (element.type === 'checkbox') ? element.checked : element.value
    }
    return foundry.utils.expandObject(flat)
  }

  /** ApplicationV2#render, in core's order [core, V12/V13], with activity-usage-dialog.mjs's parts. */
  async render(options = {}) {
    options = { ...options, isFirstRender: !this.#rendered, window: { ...(options.window ?? {}) } }
    // activity-usage-dialog.mjs:159-168
    if ('scaling' in this.config) this.#item = this.#item.clone({ 'flags.dnd5e.scaling': this.config.scaling }, { keepId: true })
    const context = { activity: this.activity, linkedActivity: null }
    for (const name of ['SummonUsageDialog', 'ActivityUsageDialog', 'ApplicationV2']) await Hooks.callAll(`preRender${name}`, this, context, options)
    this.form = await this.#drawForm(await this._prepareCreationContext({ ...context }))
    this.renders++
    this.#rendered = true
    for (const name of ['SummonUsageDialog', 'ActivityUsageDialog', 'ApplicationV2']) await Hooks.callAll(`render${name}`, this, this.form, context, options)
    return this
  }

  /** activity-usage-dialog.mjs:534-537: a field changed in the form, merged and drawn again. */
  async choose(name, value) {
    const element = [...this.form.elements].find(each => each.name === name)
    if (!element) throw new Error(`no ${name} in the dialog`)
    element.value = value
    mergeObject(this.#config, this.#formData())
    return this.render()
  }

  /** activity-usage-dialog.mjs:493-499 */
  async use() {
    mergeObject(this.#config, this.#formData())
    this.#used = true
    return this.close()
  }

  async close() {
    this.closed = true
    for (const closer of this.#closers.splice(0)) closer()
  }

  /** activity-usage-dialog.mjs:551-563 */
  static async create(activity, config, { sheet, ...options } = {}) {
    if (!activity.item.actor) throw new Error('Cannot activate an activity that is not owned.')
    return new Promise((resolve, reject) => {
      const dialog = new this({ activity, config, ...options })
      dialog.addEventListener('close', () => {
        if (dialog.used) resolve(dialog.config)
        else reject(new Error('closed'))
      })
      dialog.render({ force: true })
    })
  }
}

/** The cards' elements dnd5e listens to already, and what each click last started. */
const listened = new WeakMap()

/**
 * Since module 0.54.0, the Gamemaster clicks a card's Summon button, drawn in `html`: dnd5e's
 * listener, a bubbling one on the message's element (6.0.5 chat-message-data-model.mjs:87, 162-179
 * and usage-message-data.mjs:318-321, the left button only), attached once, then the button clicked,
 * so that a listener on the button itself runs first. Resolves once dnd5e's action has run, its
 * dialog used or closed. Since module 0.58.0 a Shift-click where asked: the click's `shiftKey`, which
 * dnd5e's action reads nothing of (summon.mjs's `#placeSummons`).
 * @param {object} message
 * @param {HTMLElement} html
 * @param {object} [options]
 * @param {boolean} [options.shiftKey]
 * @returns {Promise<void>}
 */
export function clickSummon(message, html, { shiftKey = false } = {}) {
  return clickCardButton(message, html, 'placeSummons', { shiftKey })
}

/**
 * Since module 0.59.0, a click on any of a card's buttons by its action, as `clickSummon` clicks
 * Summon: dnd5e's listener on the message's element attached once, then the button clicked, a
 * Shift-click where asked. Resolves once dnd5e's action has run; at once where a listener on the
 * button stopped the click from reaching dnd5e's.
 * @param {object} message
 * @param {HTMLElement} html
 * @param {string} action       The button's `data-action`, such as `transformActor`.
 * @param {object} [options]
 * @param {boolean} [options.shiftKey]
 * @returns {Promise<void>}
 */
export function clickCardButton(message, html, action, { shiftKey = false } = {}) {
  if (!listened.has(html)) {
    const state = { running: null }
    listened.set(html, state)
    html.addEventListener('click', event => {
      if (event.button !== 0) return
      const target = event.target.closest('[data-action]')
      const activity = message.getAssociatedActivity?.()
      if (target && activity) state.running = activity.onChatAction(event, target, message)
    })
  }
  const button = html.querySelector(`[data-action="${action}"]`)
  if (!button) throw new Error(`the card has no ${action} button`)
  const state = listened.get(html)
  state.running = null
  const View = html.ownerDocument.defaultView
  button.dispatchEvent(new View.MouseEvent('click', { bubbles: true, cancelable: true, button: 0, shiftKey }))
  return state.running ?? Promise.resolve()
}

/**
 * Since module 0.54.0, the card's Summon action run as dnd5e runs it, with no click on any drawn
 * button: for the cases that set the module's note of a click apart from the action.
 * @param {object} message
 * @returns {Promise<void>}
 */
export function summonFromCard(message) {
  return message.getAssociatedActivity().onChatAction(null, { dataset: { action: 'placeSummons' } }, message)
}

/**
 * Since module 0.54.0, a summon activity's card as a viewer's client draws it: as the Gamemaster's,
 * or a player's, who may not see the Summon button without `canSummon`: it's left out, and the button
 * row with it where none is left (6.0.5 usage-message-data.mjs:255-298, card-buttons.hbs).
 * @param {object} card
 * @param {object} [options]
 * @param {boolean} [options.asGm]
 * @returns {Promise<string>}
 */
export async function summonCardHtml(card, { asGm = true } = {}) {
  const doc = await drawingDocument()
  const holder = doc.createElement('div')
  holder.innerHTML = card.content || drawCard(card)
  const activity = card.getAssociatedActivity?.()
  const viewer = game.users.find(user => user.isGM === asGm)
  const was = Object.getOwnPropertyDescriptor(game, 'user')
  Object.defineProperty(game, 'user', { configurable: true, get: () => viewer })
  try {
    for (const button of holder.querySelectorAll('[data-action="placeSummons"]')) {
      if (!activity?.shouldHideChatButton({ action: 'placeSummons' })) continue
      const row = button.closest('section.icon-row')
      button.closest('li')?.remove()
      if (row && !row.querySelector('li')) row.remove()
    }
  } finally {
    Object.defineProperty(game, 'user', was)
  }
  return holder.innerHTML
}

/**
 * cast.mjs: an item's activity that casts a spell, through the copy of it dnd5e keeps on the actor,
 * flagged for it. Its own use opens the spell's dialogs, so the module never uses it.
 */
export class CastActivity extends Activity {
  static type = 'cast'
  static title = 'Cast'
  constructor(item, data) {
    super(item, data)
    this.spell = { uuid: data.spell?.uuid ?? `Compendium.spells.${data.id}`, level: data.spell?.level ?? null, spellbook: true }
    this.visibility = { requireMagic: true }
    // cast-data.mjs:21-39: whether it may be cast higher, and how many levels at most, a formula.
    this.consumption.scaling = { allowed: data.scaling?.allowed ?? (data.scaling === true), max: data.scaling?.max ?? '' }
    if (data.uses) this.uses = data.uses
    // Since module 0.55.0, cast-data.mjs:51 (6.0.5 :53): named as stored, else for its spell, where
    // the copy dnd5e keeps for it is on the actor already (`equip` prepares each item again once
    // all are on it), else by its kind's title.
    this.name = this._source.name || (this.actor?.items ? this.cachedSpell?.name : null) || this.name
  }
  /** mixin.mjs:1187-1190: the item's roll data, as the usage dialog works out the most levels from. */
  getRollData({ deterministic = false } = {}) { return this.item.getRollData({ deterministic }) }
  /** mixin.mjs:98-108: a magic item casts only while its magic is available, as attuned. */
  get canUse() { return super.canUse && (this.item.system.magicAvailable !== false) }
  /** cast.mjs:51-54 */
  get cachedSpell() { return this.actor.items.find(i => i.getFlag('dnd5e', 'cachedFor') === this.relativeUUID) }
  /** cast.mjs:62-64 */
  get displayInSpellbook() { return this.canUse && this.spell.spellbook }
  async use() {
    screen.notifications.push('a Cast activity used directly: its spell\'s dialogs on the Gamemaster\'s screen')
  }
}

/* -------------------------------------------- */
/*  Checks and forwards                         */
/* -------------------------------------------- */

/**
 * A DC as dnd5e's simplifyBonus works it out of a formula of numbers, @scaling and @item.level: 0
 * for anything else.
 * @param {string} formula
 * @param {object} rollData
 * @returns {number}
 */
const simplified = (formula, rollData) => (formula ? (countOf(formula, rollData) ?? 0) : 0)

/** check.mjs and check-data.mjs: an activity calling for checks, a button on its card for each. */
export class CheckActivity extends Activity {
  static type = 'check'
  static title = 'Check'

  constructor(item, data) {
    super(item, data)
    // check-data.mjs:21-28: `associated` is a SetField, which casts one key, as Maze's
    // `associated: inv`, to a set of it.
    const associated = data.check?.associated ?? []
    this.check = {
      ability: data.check?.ability ?? '',
      associated: new Set((typeof associated === 'string') ? [associated] : associated),
      dc: { calculation: data.check?.dc?.calculation ?? '', formula: String(data.check?.dc?.formula ?? '') },
      visible: data.check?.visible ?? true, // check-data.mjs:29
    }
    this.prepareFinalData()
  }

  /** base-activity.mjs:242-246, a spell's own ability, or its caster's. */
  get spellcastingAbility() {
    return (this.isSpell && this.item.system.ability) || this.actor?.system.attributes?.spellcasting || null
  }

  /** check-data.mjs:37-41 */
  get ability() {
    if (this.check.dc.calculation in CONFIG.DND5E.abilities) return this.check.dc.calculation
    if (this.check.dc.calculation === 'spellcasting') return this.spellcastingAbility
    return this.check.ability
  }

  /** 6.1.2's base-activity.mjs:887-893: `mod` by its ability, 0 for one written "spellcasting". */
  getRollData() { return { ...super.getRollData(), mod: this.actor?.system.abilities?.[this.ability]?.mod ?? 0 } }

  /** 6.1.2's check-data.mjs:63-77, which leaves an ability written "spellcasting" as it is. */
  prepareFinalData() {
    let ability
    if (this.check.dc.calculation) ability = this.ability
    else this.check.dc.value = simplified(this.check.dc.formula, this.getRollData())
    if (ability) this.check.dc.value = this.actor?.system.abilities?.[ability]?.dc ?? 8 + (this.actor?.system.attributes?.prof ?? 0)
    if (!this.check.dc.value) this.check.dc.value = null
  }

  /** check-data.mjs:85-93 */
  getAbility(associated) {
    if (this.check.ability) return this.check.ability
    if (associated in CONFIG.DND5E.skills) return CONFIG.DND5E.skills[associated]?.ability ?? null
    else if (associated in (CONFIG.DND5E.tools ?? {})) {
      if ((this.item.type === 'tool') && this.item.system.ability) return this.item.system.ability
      return CONFIG.DND5E.tools[associated]?.ability ?? null
    }
    return null
  }

  /**
   * 6.1.2's check.mjs:103-140, but the activity's own bonus: a button on its card clicked, rolling
   * for the user's character, or else each of the tokens they target.
   */
  async rollCheck(dataset, actors = [game.user.character].filter(Boolean)) {
    let { ability, dc, skill, tool } = dataset
    dc = parseInt(dc)
    const rollData = { target: Number.isFinite(dc) ? dc : this.check.dc.value }
    if ((ability in CONFIG.DND5E.abilities) || (ability === 'spellcasting')) rollData.ability = ability
    for (const actor of actors) {
      if (skill) await actor.rollSkill({ ...rollData, skill }, {}, {})
      else if (tool) {
        rollData.tool = tool
        if ((this.item.type === 'tool') && (!this.item.system.type?.baseItem || (tool === this.item.system.type.baseItem))) {
          rollData.bonus = this.item.system.bonus
          rollData.prof = this.item.system.prof
          rollData.item = this.item
        }
        await actor.rollToolCheck(rollData, {}, {})
      } else await actor.rollAbilityCheck(rollData, {}, {})
    }
  }
}

/** forward.mjs and forward-data.mjs: an activity used through another of its item's. */
export class ForwardActivity extends Activity {
  static type = 'forward'
  static title = 'Forward'

  constructor(item, data) {
    super(item, data)
    // forward-data.mjs:18-21: no duration, effects, range or target of its own.
    delete this.duration
    delete this.range
    delete this.target
    this.activity = { id: data.activity?.id ?? null }
    // forward-data.mjs:35-46: the activation of the activity it names, where that one sets its own.
    const own = this.activation
    Object.defineProperty(this, 'activation', {
      configurable: true,
      enumerable: true,
      get: () => {
        const named = this.item.system.activities?.get(this.activity.id)
        return named?._data.activation?.override ? deepClone(named._data.activation) : own
      },
    })
  }

  get applicableEffects() { return [] }

  /** forward.mjs:34-48 */
  async use(usage = {}, dialog = {}, message = {}) {
    const usageConfig = mergeObject({
      cause: { activity: this.relativeUUID },
      consume: { resources: false, spellSlot: false },
    }, usage)
    const activity = this.item.system.activities.get(this.activity.id)
    if (!activity) screen.notifications.push('DND5E.FORWARD.Warning.NoActivity')
    return activity?.use(usageConfig, dialog, message)
  }
}

/** dnd5e's own classes, by type: CONFIG.DND5E.activityTypes. */
export const ACTIVITIES = {
  attack: AttackActivity, save: SaveActivity, damage: DamageActivity, heal: HealActivity, utility: UtilityActivity,
  summon: SummonActivity, cast: CastActivity, check: CheckActivity, forward: ForwardActivity,
}
for (const [type, documentClass] of Object.entries(ACTIVITIES)) activityTypes5e[type] = { documentClass }

/* -------------------------------------------- */
/*  Consumption                                 */
/* -------------------------------------------- */

export { ConsumptionError }

/**
 * An activity's consumption target, as dnd5e's ConsumptionTargetData, for item uses and the
 * activity's own only (consumption-targets-field.mjs, consumeItemUses and consumeActivityUses): its
 * value of the uses per use, more for each level of scaling where it scales by amount. Since module
 * 0.44.0 exported, as a harness may hand it to the module as dnd5e's
 * (`dnd5e.dataModels.activity.ConsumptionTargetData`), whose `resolveCost` it wraps; and its cost
 * rolled as dnd5e rolls it, by `resolveCost` itself unless told not to evaluate it. Since module
 * 0.58.0 spell slots too (consumeSpellSlots), as a druid's Wild Companion spends one.
 */
export class ConsumptionTarget {
  constructor(activity, { type = 'itemUses', target = '', value = 1, scaling = {}, combatOnly = false } = {}) {
    // consumption-targets-field.mjs: `combatOnly`, spent only in a fight (module 0.41.0).
    Object.assign(this, { activity, type, target, value, combatOnly: combatOnly === true })
    this.scaling = { mode: scaling.mode ?? '', formula: scaling.formula ?? '' }
  }

  /**
   * consumption-targets-field.mjs:240-270 (consumeItemUses), through _usesConsumption (:357-367):
   * its cost, which may be less than nothing, spent from its uses; a used-up item that destroys
   * itself, as an oil or a scroll, one fewer, its uses back, or deleted with its last (:254-264).
   */
  async consume(config, updates) {
    if (this.type === 'activityUses') return this.#consumeActivityUses(config, updates)
    if (this.type === 'attribute') return this.#consumeAttribute(config, updates)
    if (this.type === 'spellSlots') return this.#consumeSpellSlots(config, updates)
    const item = this.target ? this.activity.actor.items.get(this.target) : this.activity.item
    const spent = Number(item.system.uses?.spent) || 0
    const value = Math.max((Number(item.system.uses?.max) || 0) - spent, 0)
    const cost = (await this.resolveCost({ config, delta: { item: item.id, keyPath: 'system.uses.spent' }, rolls: updates.rolls })).total
    let warning
    if ((cost > 0) && !value) warning = 'DND5E.CONSUMPTION.Warning.None'
    else if (cost > value) warning = 'DND5E.CONSUMPTION.Warning.NotEnough'
    if (warning) throw new ConsumptionError(`${warning} ${item.name} ${cost}/${value}`)
    const itemUpdate = { 'system.uses.spent': spent + cost }
    if (item.system.uses?.autoDestroy && ((spent + cost) === (Number(item.system.uses.max) || 0))) {
      const quantity = (Number(item.system.quantity) || 0) - 1
      if (quantity === 0) {
        updates.delete.push(item.id)
        return
      }
      Object.assign(itemUpdate, { 'system.uses.spent': 0, 'system.quantity': quantity })
    }
    const index = updates.item.findIndex(update => update._id === item.id)
    if (index === -1) updates.item.push({ _id: item.id, ...itemUpdate })
    else Object.assign(updates.item[index], itemUpdate)
  }

  /**
   * consumption-targets-field.mjs:152-179: its cost from an attribute of the actor's, as a legendary
   * action's pool: where the attribute's value is worked out from what's spent, its spent raised.
   */
  async #consumeAttribute(config, updates) {
    const actor = this.activity.actor
    const keyPath = `system.${this.target}`
    const cost = (await this.resolveCost({ config, delta: { keyPath }, rolls: updates.rolls })).total
    if (getProperty(actor, keyPath) === undefined) throw new ConsumptionError('DND5E.CONSUMPTION.Warning.MissingAttribute')
    let current = getProperty(actor, keyPath)
    let warning
    if ((cost > 0) && !current) warning = 'DND5E.CONSUMPTION.Warning.None'
    else if (current < cost) warning = 'DND5E.CONSUMPTION.Warning.NotEnough'
    if (warning) throw new ConsumptionError(`${warning} ${this.target} ${cost}/${current}`)
    const adjustedKeyPath = keyPath.replace(/\.value$/, '.spent')
    if ((adjustedKeyPath !== keyPath) && (getProperty(actor, adjustedKeyPath) !== undefined)) {
      current = getProperty(actor, adjustedKeyPath)
      updates.actor[adjustedKeyPath] = current + cost
    } else updates.actor[keyPath] = current - cost
  }

  /**
   * consumption-targets-field.mjs:131-141, through _usesConsumption (:357-367): its cost spent from
   * the uses of the activity it's on, such as a forward's own, apart from any other's.
   */
  async #consumeActivityUses(config, updates) {
    const uses = this.activity.uses ?? { value: 0, spent: 0 }
    const cost = (await this.resolveCost({ config, delta: { item: this.activity.item.id, keyPath: `system.activities.${this.activity.id}.uses.spent` }, rolls: updates.rolls })).total
    let warning
    if ((cost > 0) && !uses.value) warning = 'DND5E.CONSUMPTION.Warning.None'
    else if (cost > uses.value) warning = 'DND5E.CONSUMPTION.Warning.NotEnough'
    if (warning) throw new ConsumptionError(`${warning} ${this.activity.name} ${cost}/${uses.value}`)
    mergeObject(updates.activity, { uses: { spent: uses.spent + cost } })
  }

  /**
   * Since module 0.58.0, consumption-targets-field.mjs:319-341 (consumeSpellSlots; 6.0.5's :318-340
   * the same but for `_loc`): its cost spent from the slots of the level `resolveLevel` gives, kept
   * between the 1st and dnd5e's highest spell level, as a druid's Wild Companion spends a 1st-level
   * slot. dnd5e's actor always has the nine levels' slots; one here with none of that level is
   * refused as one with no slots of it is.
   */
  async #consumeSpellSlots(config, updates) {
    const levelNumber = Math.clamp(this.resolveLevel({ config, rolls: updates.rolls }), 1, Object.keys(SPELL_LEVELS).length - 1)
    const keyPath = `system.spells.spell${levelNumber}.value`
    const cost = (await this.resolveCost({ config, delta: { keyPath }, rolls: updates.rolls })).total
    const levelData = this.activity.actor.system.spells?.[`spell${levelNumber}`]
    const newValue = (levelData?.value ?? 0) - cost
    let warning
    if (!levelData?.max) warning = 'DND5E.CONSUMPTION.Warning.MissingSpellSlot'
    else if ((cost > 0) && !levelData.value) warning = 'DND5E.CONSUMPTION.Warning.None'
    else if (newValue < 0) warning = 'DND5E.CONSUMPTION.Warning.NotEnough'
    if (warning) throw new ConsumptionError(`${warning} ${SPELL_LEVELS[levelNumber]} ${cost}/${levelData?.value ?? 0}`)
    updates.actor[keyPath] = Math.max(0, newValue)
  }
}

/** config.mjs's spellLevels (DND5E.spellLevels), as consumeSpellSlots keeps a level within them. */
const SPELL_LEVELS = ['Cantrip', '1st Level', '2nd Level', '3rd Level', '4th Level', '5th Level', '6th Level', '7th Level', '8th Level', '9th Level']

/**
 * The activity a relative UUID on an actor names, such as ".Item.staff.Activity.cast-barbs", as
 * fromUuidSync finds it relative to the actor.
 * @param {Actor5e} actor
 * @param {string} [uuid]
 * @returns {Activity|null}
 */
function linkedActivity(actor, uuid) {
  const [, item, activity] = /^\.Item\.([^.]+)\.Activity\.([^.]+)$/.exec(uuid ?? '') ?? []
  return (item && actor?.items?.get(item)?.system.activities.get(activity)) || null
}

lendOwnSteps({ Activity, AttackActivity, SaveActivity, DamageActivity, HealActivity, UtilityActivity, CheckActivity }, screen)
lendCost(ConsumptionTarget)
