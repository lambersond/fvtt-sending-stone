// A feature's spell slot (module 0.59.0): the spell slot an activity of anything but a spell
// spends, as a druid's Wild Companion's "Summon with Spell Slot" does, named on the sheets built
// for an app that reads it (`spellSlot`), with the levels dnd5e's usage dialog lets it spend where
// its activity scales by the slot's level; none to an app that doesn't, byte for byte as before;
// and the use from the app at the level chosen, spent as dnd5e's dialog spends it, its card scaled
// to it, or refused "slot" for one it can't spend, nothing spent. A slot given back, as Font of
// Magic's Regain Spell Slot gives one, is never named to an app at `featureSlots` 1, and one sent
// for it is ignored; since module 0.61.0, to an app at 2, it's named (`slotBack`), with the levels
// the character has slots of and what each costs, and one sent for it is given back at that level,
// what else it spends worked out there, or refused, nothing spent (item 144). An item at a fixed
// spell level, as a scroll written above its spell's own, is named the slot dnd5e spends once it
// raises its use, and spends it (item 145). The real module; dnd5e 5.3.3's real dice classes, or
// 6.0.5's with DND5E6=1; dnd5e's actors, items and activities ported (actor5e.mjs, activity5e.mjs);
// scenes and tokens as v14 has them (token-core.mjs); with MIDI=1, midi-fake.mjs's workflow; a
// stand-in Foundry core and app. Run with --import ./unref-timers.mjs --import
// ./dnd5e-register.mjs, and SLIM_CHECK=1 (every full sheet posted slims and expands back).
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { settings, user, users, actors } from './stub.mjs'
import { DND5E5, DND5E6 as DND5E6_ROOT } from './paths.mjs'

const MODULE = process.env.MODULE_DIR
const MIDI = Boolean(process.env.MIDI)
const DND5E6 = Boolean(process.env.DND5E6)
const DND5E = DND5E6 ? `${DND5E6_ROOT}/module/dice` : `${DND5E5}/module/dice`
let oks = 0
const ok = message => { oks++; console.log('ok -', message) }

const registry = new Map()
globalThis.Hooks = {
  on(name, fn) { if (!registry.has(name)) registry.set(name, []); registry.get(name).push(fn); return fn },
  once(name, fn) {
    const once = (...args) => { this.off(name, once); return fn(...args) }
    return this.on(name, once)
  },
  off(name, fn) { registry.set(name, (registry.get(name) ?? []).filter(f => f !== fn)) },
  call(name, ...args) {
    for (const fn of registry.get(name) ?? []) if (fn(...args) === false) return false
    return true
  },
  callAll(name, ...args) { return Promise.all((registry.get(name) ?? []).map(fn => fn(...args))).then(() => true) },
}
// The module's long waits, shortened a hundredfold; its 250 ms settling kept as it is.
const realSetTimeout = globalThis.setTimeout
globalThis.setTimeout = (fn, ms = 0, ...args) => realSetTimeout(fn, ms >= 1000 ? ms / 100 : ms, ...args)
const wait = ms => new Promise(resolve => realSetTimeout(resolve, ms))
const { window } = new JSDOM('', { pretendToBeVisual: true })
Object.assign(globalThis, { document: window.document, HTMLElement: window.HTMLElement })
let clock = 0
const realNow = Date.now
Date.now = () => realNow() + clock

// ---- dnd5e ----
const { messages } = await import('./dice-core.mjs')
const { default: BasicDie } = await import(`${DND5E}/basic-die.mjs`)
const { default: BasicRoll } = await import(`${DND5E}/basic-roll.mjs`)
const { default: D20Die } = await import(`${DND5E}/d20-die.mjs`)
const { default: D20Roll } = await import(`${DND5E}/d20-roll.mjs`)
const { default: DamageRoll } = await import(`${DND5E}/damage-roll.mjs`)
Object.assign(CONFIG.Dice, { BasicDie, BasicRoll, D20Die, D20Roll, DamageRoll })
CONFIG.Dice.terms.d = BasicDie
if (DND5E6) game.system.version = '6.0.5'
CONFIG.DND5E = {
  skills: { prc: { label: 'Perception', ability: 'wis' } },
  tools: {},
  abilities: Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(key => [key, { label: key.toUpperCase() }])),
  defaultAbilities: { initiative: 'dex' },
  spellcasting: { spell: { exclusive: { spells: false, slots: false } }, pact: { exclusive: { spells: false, slots: false } } },
  damageTypes: { radiant: { label: 'Radiant' }, slashing: { label: 'Slashing' } },
  healingTypes: { healing: { label: 'Healing' } },
  creatureTypes: { beast: { label: 'Beast' }, fey: { label: 'Fey' } },
  actorSizes: { tiny: { label: 'Tiny' }, sm: { label: 'Small' }, med: { label: 'Medium' }, lg: { label: 'Large' } },
  activityActivationTypes: { action: { label: 'Action' }, bonus: { label: 'Bonus Action' }, reaction: { label: 'Reaction' } },
  characterFlags: { elvenAccuracy: { abilities: ['dex', 'int', 'wis', 'cha'] } },
}
CONFIG.specialStatusEffects = { CONCENTRATING: 'concentrating' }
settings.set('messageMode', 'public')
settings.set('criticalDamageModifiers', false)
settings.set('criticalDamageMaxDice', false)
settings.set('attackRollVisibility', 'hideAC')
Object.assign(game.i18n.translations, {
  'DND5E.SUMMON.Profile.ChallengeRatingLabel': 'Challenge Rating of {cr} or lower',
  'DND5E.SUMMON.Action.Summon': 'Summon',
})
game.i18n.format = function (key, data = {}) {
  return this.localize(key).replace(/\{(\w+)\}/g, (match, name) => ((name in data) ? String(data[name]) : match))
}
globalThis._loc ??= (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key))

const { Actor5e } = await import('./actor5e.mjs')
const { AttackActivity, SaveActivity, DamageActivity, HealActivity, equip } = await import('./activity5e.mjs')
const { midi, installMidi } = await import('./midi-fake.mjs')
globalThis.dnd5e = {
  settings: { rulesVersion: 'modern' },
  dice: { DamageRoll, simplifyRollFormula: formula => String(formula ?? '').trim() },
  utils: { formatCR: value => ((value === null) ? '—' : ({ 0.125: '⅛', 0.25: '¼', 0.5: '½' }[value] ?? String(value))) },
  documents: { activity: { AttackActivity, SaveActivity, DamageActivity, HealActivity } },
  registry: {
    messages: {
      get(id, type) {
        return [...messages.values()].filter(m => (m.flags?.dnd5e?.originatingMessage === id) && (m.flags?.dnd5e?.roll?.type === type))
      },
    },
  },
}
globalThis.Item = { implementation: class { constructor(data) { Object.assign(this, data); this.system ??= {} } } }
foundry.utils.escapeHTML ??= value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' })[ch])
foundry.applications.ux.TextEditor = { implementation: { async enrichHTML(html) { return String(html ?? '') } } }

const { companionActor, placeToken, scene } = await import('./token-core.mjs')

// ---- The users ----
users.activeGM = user('gm', 'Gamemaster', true)
users.get('gm').targets = new Set()
const alice = user('alice', 'Alice')
user('bob', 'Bob')
if (MIDI) installMidi()

// ---- The items ----
// A creature found nowhere, as a summoning used as it is calls.
const GONE = 'Compendium.gone.monsters.Actor.lostCreature0000'
const add = actor => { actors.set(actor.id, actor); return actor }
const spells = () => Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(level => [`spell${level}`, { value: 4, max: 4, level }]))
const profile = (_id, fields = {}) => ({ _id, count: '', cr: '', name: '', uuid: '', level: { min: null, max: null }, types: [], ...fields })
/** A spell-slot target as dnd5e's Wild Companion's: a 1st-level slot, its level raised by the scaling. */
const slotTarget = (fields = {}) => ({ type: 'spellSlots', target: '1', value: '1', scaling: { mode: 'level' }, ...fields })
/** An activity's scaling as Wild Companion's: allowed, with no most. */
const ANY = { allowed: true, max: '' }
const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9]
const shapeUses = () => ({ id: 'shapeUses', name: 'Wild Shape', type: 'feat', system: { uses: { max: 2, spent: 0, recovery: [{ period: 'lr' }] } }, activities: [] })
/**
 * Wild Companion as dnd5e has it (classes24 wild-companion.yml): two summonings of a Beast of
 * Challenge Rating 0, made Fey, with a 1st-level slot, raised by the slot's level, its activity
 * allowing scaling with no most; or with one of Wild Shape's uses. `slot` and `scaling` set the
 * slot way otherwise, as the copy summons.mjs had before module 0.59.0 had neither.
 */
const wildCompanion = (id, [slotWay, shapeWay], { slot = slotTarget(), scaling = ANY } = {}) => ({
  id, name: 'Wild Companion', type: 'feat', system: {},
  activities: [
    [slotWay, 'Summon with Spell Slot', slot, scaling],
    [shapeWay, 'Summon with Wild Shape', { type: 'itemUses', target: 'shapeUses', value: '1' }],
  ].map(([activity, name, consumption, scales]) => ({ id: activity, name, type: 'summon', affects: '', summon: { mode: 'cr', prompt: true },
    consumption: [consumption], ...(scales && { scaling: scales }), creatureTypes: ['fey'], profiles: [profile('wcProfile0000000', { cr: '0', types: ['beast'] })] })),
})
/** A feature of the suite's own whose one way spends what it's given, at no one. */
const slotFeature = (id, name, activity, consumption, scaling, more = {}) => ({
  id, name, type: 'feat', system: {}, activities: [{ id: activity, type: 'utility', affects: '', consumption, ...(scaling && { scaling }), ...more }],
})
// Font of Magic as dnd5e has it (classes24 font-of-magic.yml): Sorcery Points its uses; Regain Spell
// Slot gives a slot back for points, its most 5, the points dnd5e's `1 + @scaling + floor(@scaling / 3)`,
// 2, 3, 5, 6 and 7 at the 1st to the 5th; Regain Sorcery Points spends a slot for points, its most 9.
// The points' formula isn't the item's: the stand-in's rolls take no floor() outside brackets, so
// it's written to the same numbers, with dnd5e's own `@scaling`, one more than the levels above the
// 1st.
const REGAIN_POINTS = '1 + @scaling + min(@scaling, 3) - min(@scaling, 2)'
const FONT_SCALING = { allowed: true, max: '5' }
/** Sorcery Points, as Font of Magic's uses: 10, 5 of them spent. */
const sorceryPoints = () => ({ uses: { max: 10, spent: 5, recovery: [{ period: 'lr' }] } })
const fontOfMagic = () => ({
  id: 'fontOfMagic', name: 'Font of Magic', type: 'feat', system: sorceryPoints(),
  activities: [
    { id: 'fmRegainSlot0000', name: 'Regain Spell Slot', type: 'utility', affects: '', scaling: FONT_SCALING,
      consumption: [{ type: 'itemUses', value: REGAIN_POINTS }, slotTarget({ value: '-1' })] },
    { id: 'fmRegainPoints00', name: 'Regain Sorcery Points', type: 'utility', affects: '', scaling: { allowed: true, max: '9' },
      consumption: [slotTarget(), { type: 'itemUses', value: '-1', scaling: { mode: 'amount' } }] },
  ],
})
/**
 * Regain Spell Slot alone, the suite's own (since module 0.61.0; no dnd5e item is one): its points
 * `points` of its own uses, as Font of Magic's, its activity's scaling `scaling` (none where null).
 */
const regainCopy = (id, name, activity, points, scaling) => ({
  ...slotFeature(id, name, activity, [{ type: 'itemUses', value: points }, slotTarget({ value: '-1' })], scaling), system: sorceryPoints(),
})
/**
 * A scroll of the suite's own (since module 0.59.0's item 145; no dnd5e item is one), written at its
 * `value` from a spell of its `base` (the 3rd from the 1st unless given), flagged as dnd5e's
 * `createScrollFromSpell` flags one, its way given the spell-slot target after it was made, as dnd5e
 * gives a spell's activity none, its activity's scaling `scaling` (allowed unless given; where null,
 * none, as a spell's activity copied to a scroll has it): dnd5e uses it scaled by its level above
 * its spell's, none below, whatever that allows (`_prepareUsageScaling`).
 */
const fixedScroll = (id, name, activity, target, { value = 3, base = 1, scaling = ANY } = {}) => ({
  id, name, type: 'consumable', flags: { dnd5e: { scaling: Math.max(0, value - base), spellLevel: { value, base } } },
  system: { properties: [], quantity: 1, type: { value: 'scroll' } },
  activities: [{ id: activity, name: 'Ward', type: 'utility', affects: '', consumption: [target], ...(scaling && { scaling }) }],
})

// ---- Thorin ----
const thorin = add(new Actor5e({ id: 'thorin', name: 'Thorin', owners: ['alice'], mods: { wis: 3 } }))
alice.character = thorin
equip(thorin, {
  spells: spells(),
  items: [
    shapeUses(),
    wildCompanion('wildCompanion', ['wcSlot', 'wcShape']),
    // Wild Companion as the copies before module 0.59.0 had it: neither its target nor its activity scales.
    wildCompanion('flatCompanion', ['fcSlot', 'fcShape'], { slot: slotTarget({ scaling: {} }), scaling: null }),
    // Its slot way with a most of 2; with its level raised 2 a step; spending 2; and with two targets.
    slotFeature('wardOfTwo', 'Ward of Two', 'wtWard', [slotTarget()], { allowed: true, max: '2' }),
    slotFeature('wardOfOdds', 'Ward of Odds', 'woWard', [slotTarget({ scaling: { mode: 'level', formula: '2' } })], ANY),
    slotFeature('wardOfPairs', 'Ward of Pairs', 'wpWard', [slotTarget({ value: '2' })], ANY),
    slotFeature('twinWard', 'Twin Ward', 'twWard', [slotTarget(), slotTarget({ target: '2' })], ANY),
    fontOfMagic(),
    // Regain Spell Slot for a fixed 2 points; for dice; and not allowed to scale, a 1st alone.
    regainCopy('fixedFont', 'Font of Even Magic', 'efRegain', '2', FONT_SCALING),
    regainCopy('diceFont', 'Font of Wild Magic', 'wfRegain', '1d4 + @scaling', FONT_SCALING),
    regainCopy('flatFont', 'Font of Plain Magic', 'pfRegain', REGAIN_POINTS, null),
    // Regain Spell Slot spending nothing else; and spending two things, Sorcery Points first, then one
    // of Wild Shape's uses: neither names what a level costs, as neither spends one other thing.
    slotFeature('loneFont', 'Font of Lone Magic', 'lfRegain', [slotTarget({ value: '-1' })], FONT_SCALING),
    { ...slotFeature('twinFont', 'Font of Twin Magic', 'tfRegain', [{ type: 'itemUses', value: REGAIN_POINTS },
      { type: 'itemUses', target: 'shapeUses', value: '1' }, slotTarget({ value: '-1' })], FONT_SCALING), system: sorceryPoints() },
    // A scroll at a fixed 3rd whose way spends a 1st-level slot raised by the slot's level, which
    // dnd5e spends a 3rd, its activity not scaling, as a spell's copied to a scroll; one whose slot is
    // raised by amount, which dnd5e spends three 1sts; and one written at the 1st from a spell of the
    // 2nd, its way spending a 2nd-level slot, which dnd5e never lowers.
    fixedScroll('wardScroll', 'Scroll of Warding', 'wsWard', slotTarget(), { scaling: null }),
    fixedScroll('thriceScroll', 'Scroll of Thrice Warding', 'tsWard', slotTarget({ scaling: { mode: 'amount' } })),
    fixedScroll('lowScroll', 'Scroll of Low Warding', 'lsWard', slotTarget({ target: '2' }), { value: 1, base: 2 }),
    // A damage feature whose slot way scales its damage, the suite's own (no dnd5e feature is one),
    // a die more a level; and a forward to it, free once a day.
    { id: 'stormStrike', name: 'Storm Strike', type: 'feat', system: {},
      activities: [
        { id: 'ssStrike', name: 'Strike', type: 'damage', affects: '', consumption: [slotTarget()], scaling: ANY,
          damage: [{ number: 2, denomination: 8, types: ['radiant'], scaling: 1 }] },
        { id: 'ssFree', type: 'forward', name: 'Strike (free)', activity: { id: 'ssStrike' },
          consumption: [{ type: 'activityUses', value: '1' }], uses: { max: 1, spent: 0, recovery: [{ period: 'lr' }] } },
      ] },
    // A summoning whose creature is found nowhere, used as it is, with a slot way that scales.
    { id: 'lostCall', name: 'Call of the Lost', type: 'feat', system: {},
      activities: [{ id: 'lcSlotCall', name: 'Call with Spell Slot', type: 'summon', affects: '', consumption: [slotTarget()], scaling: ANY,
        profiles: [profile('lostProfile00000', { uuid: GONE })] }] },
    // A plain feature with uses.
    { ...slotFeature('secondWind', 'Second Wind', 'swUse', [{ type: 'itemUses', value: '1' }], null),
      system: { uses: { max: 2, spent: 0, recovery: [{ period: 'sr' }] } } },
    // A spell, and a staff's Cast that spends a slot: neither is named.
    { id: 'shieldFaith', name: 'Shield of Faith', type: 'spell', system: { level: 1, method: 'spell', properties: [] },
      activities: [{ id: 'sfUse', type: 'utility', affects: '' }] },
    { id: 'stoneStaff', name: 'Staff of Stone', type: 'consumable', system: { properties: [], quantity: 1, uses: { max: 3, spent: 0 } },
      activities: [{ id: 'stCast', type: 'cast', spell: { level: 1 }, consumption: [slotTarget()] }] },
    { id: 'stoneStaffCopy', name: 'Shield of Faith', type: 'spell', flags: { dnd5e: { cachedFor: '.Item.stoneStaff.Activity.stCast' } },
      system: { level: 1, method: 'spell', properties: [] }, activities: [{ id: 'sscUse', type: 'utility', affects: '' }] },
  ],
})

// ---- Elowen, Alice's druid, in Wild Shape as a Wolf, keeping her features ----
const elowenItems = () => [shapeUses(), wildCompanion('elowenCompanion', ['ecSlot', 'ecShape'])]
const elowen = add(new Actor5e({ id: 'elowen', name: 'Elowen', owners: ['alice'], mods: { wis: 3 } }))
equip(elowen, { spells: spells(), items: elowenItems() })
const elowenWolf = add(new Actor5e({ id: 'elowenWolf', name: 'Elowen (Wolf)', owners: ['alice'], mods: { str: 2 }, flags: { isPolymorphed: true, originalActor: 'elowen' } }))
equip(elowenWolf, { spells: spells(), items: elowenItems() })

// ---- Ember, Bob's sorcerer, with slots to the 3rd alone; and Brom, his fighter, with none ----
// Each holds Font of Magic (since module 0.61.0): Regain Spell Slot names only the levels its holder
// has slots of.
const pools = most => Object.fromEntries(LEVELS.map(level => [`spell${level}`, (level <= most) ? { value: 4, max: 4, level } : { value: 0, max: 0, level }]))
const ember = add(new Actor5e({ id: 'ember', name: 'Ember', owners: ['bob'], mods: { cha: 3 } }))
equip(ember, { spells: pools(3), items: [fontOfMagic()] })
const brom = add(new Actor5e({ id: 'brom', name: 'Brom', owners: ['bob'], mods: { str: 3 } }))
equip(brom, { spells: pools(0), items: [fontOfMagic()] })

// ---- The arena, and Brakka, Alice's sidekick, with a ward of his own, and since module 0.61.0 a
// Regain Spell Slot ----
const arena = scene('arena', { active: true })
globalThis.canvas ??= {}
canvas.scene ??= arena
const brakka = companionActor('brakka', 'Brakka', {
  owners: ['alice'], linked: true, spec: { mods: { str: 3 }, hp: { value: 30, max: 30, temp: 0 } },
  gear: { spells: spells(), items: [slotFeature('brakkaWard', 'Primal Ward', 'pwWard', [slotTarget()], ANY),
    regainCopy('brakkaFont', 'Primal Font', 'pfFont', REGAIN_POINTS, FONT_SCALING)] },
})
placeToken(arena, brakka, { id: 'brakkaToken00000', name: 'Brakka', actorLink: true })
const scenesSync = globalThis.fromUuidSync
globalThis.fromUuidSync = (uuid, options) => ((uuid === GONE) ? null : (scenesSync?.(uuid, options) ?? null))

// ---- The app ----
// Ashlands' app reads a feature's spell slot; Mirkwood's doesn't; since module 0.61.0 Cragmoor's
// reads a slot given back too. Each reads summons and uses finished in Foundry, and takes Wild Shape,
// as a shaped character's sheet is her form's.
const OLDER = { commands: true, companions: 1, wildShape: 1, summons: 1, inFoundry: 1 }
const READS = { ...OLDER, featureSlots: 1 }
const BACK = { ...OLDER, featureSlots: 2 }
const app = { events: [], polls: [], waiting: new Map(), wake: null, answers: { 'camp-a': READS, 'camp-b': OLDER, 'camp-c': BACK } }
const json = body => ({ ok: true, status: 200, statusText: 'OK', headers: new Headers({ 'content-type': 'application/json' }), json: async () => body })
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body)
  if (String(url).endsWith('/api/events')) {
    app.events.push(body)
    return json({ features: app.answers[body.campaign?.id] ?? OLDER })
  }
  if (String(url).endsWith('/api/bridge/commands')) {
    app.polls.push(body)
    const id = body.campaign.id
    if (!app.waiting.get(id)?.length) {
      await new Promise(resolve => {
        const timer = realSetTimeout(resolve, 30)
        app.wake = () => { clearTimeout(timer); resolve() }
        init.signal?.addEventListener('abort', resolve, { once: true })
      })
    }
    const commands = app.waiting.get(id) ?? []
    app.waiting.set(id, [])
    return json({ commands })
  }
  throw new TypeError(`Unexpected fetch of ${url}`)
}
async function until(test, what, ms = 4000) {
  const end = realNow() + ms
  while (!test()) {
    if (realNow() > end) throw new Error(`Timed out waiting for ${what}`)
    await wait(5)
  }
}
const settle = () => wait(320)
const since = from => app.events.slice(from)
const ofType = (events, type, campaign = 'camp-a') => events.filter(e => (e.type === type) && (e.campaign.id === campaign))
const sheetOf = (id, campaign = 'camp-a', from = 0) => ofType(since(from), 'character.updated', campaign)
  .filter(e => e.data.character.id === id).at(-1)?.data.character.sheet
const companionSheet = (key, campaign = 'camp-a', from = 0) => ofType(since(from), 'companion.updated', campaign)
  .filter(e => e.data.companion.key === key).at(-1)?.data.sheet

// ---- Start-up ----
await import(`${MODULE}/scripts/module.mjs`)
await Hooks.callAll('init')
settings.set('listenerUrl', 'https://stone.example')
settings.set('campaignSecrets', { 'camp-a': 'a-secret', 'camp-b': 'b-secret', 'camp-c': 'c-secret' })
settings.set('campaigns', [
  { id: 'camp-a', title: 'Ashlands', characters: ['thorin', 'elowen'], rolls: true, attacks: true },
  { id: 'camp-b', title: 'Mirkwood', characters: ['thorin', 'elowen'], rolls: true, attacks: true },
  { id: 'camp-c', title: 'Cragmoor', characters: ['thorin', 'ember', 'brom'], rolls: true, attacks: true },
])
await Hooks.callAll('ready')
const { diceStatus } = await import(`${MODULE}/scripts/dice-plan.mjs`)
const { heartbeat } = await import(`${MODULE}/scripts/heartbeat.mjs`)
const { characterSheet } = await import(`${MODULE}/scripts/sheet.mjs`)
const { featureSlotFormat, featureSlotReader, noteFeatureSlotFormat } = await import(`${MODULE}/scripts/feature-slots.mjs`)
await until(() => app.polls.length > 0, 'the first fetch')
await until(() => sheetOf('thorin') && sheetOf('thorin', 'camp-b'), "Thorin's sheets")
await until(() => sheetOf('elowen') && sheetOf('elowen', 'camp-b'), "Elowen's sheets")
await until(() => companionSheet('brakka') && companionSheet('brakka', 'camp-b'), "Brakka's sheets")
await until(() => ['thorin', 'ember', 'brom'].every(id => sheetOf(id, 'camp-c')), "Cragmoor's sheets")
await settle()
assert.equal(diceStatus.ready, true, `self-test: ${diceStatus.error}`)

const rowsOf = sheet => [
  ...(sheet?.spells ?? []).flatMap(section => section.spells),
  ...(sheet?.features ?? []).flatMap(section => section.features),
  ...(sheet?.actions ?? []).flatMap(section => section.actions),
  ...(sheet?.inventory?.sections ?? []).flatMap(section => section.items),
]
/** Every activity a sheet describes of an item, in each section it's listed in: its lead and those beneath it. */
const waysOf = (sheet, item) => rowsOf(sheet).filter(row => row.id === item)
  .flatMap(row => [row.activity, ...(row.activities ?? []).map(each => each.activity)]).filter(Boolean)
/** An activity of an item as the sheet describes it, wherever it's listed, each listing alike. */
function wayOf(sheet, item, activity) {
  const ways = waysOf(sheet, item).filter(way => way.id === activity)
  for (const way of ways.slice(1)) assert.deepEqual(way, ways[0], `${item}'s ${activity} alike wherever it's listed`)
  return ways[0] ?? null
}
const slotOf = (sheet, item, activity) => wayOf(sheet, item, activity)?.spellSlot ?? null
/** Where two plain values differ, each as a path: the first difference down each branch. */
function differences(a, b, path = '') {
  if (Object.is(a, b)) return []
  if (!a || !b || (typeof a !== 'object') || (typeof b !== 'object') || (Array.isArray(a) !== Array.isArray(b))) return [path]
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].flatMap(key => differences(a[key], b[key], `${path}/${key}`))
}
const named = sheet => JSON.stringify(sheet ?? null).includes('spellSlot')
const backOf = (sheet, item, activity) => wayOf(sheet, item, activity)?.slotBack ?? null
const givesBack = sheet => JSON.stringify(sheet ?? null).includes('slotBack')

/* -------------------------------------------- */
/*  S0: which apps read it                       */
/* -------------------------------------------- */

// Since module 0.61.0 kept as a format: 1, 2 and 3 as they are, anything else none.
for (const [said, format] of [[1, 1], [2, 2], [3, 3], [true, 0], ['1', 0], [0, 0], [1.5, 0], [undefined, 0]]) {
  const was = featureSlotFormat('probe')
  assert.equal(noteFeatureSlotFormat('probe', (said === undefined) ? {} : { featureSlots: said }), was, `featureSlots ${JSON.stringify(said)}: the format before`)
  assert.equal(featureSlotFormat('probe'), format, `featureSlots ${JSON.stringify(said)}: its format`)
  assert.equal(featureSlotReader('probe'), format >= 1, `featureSlots ${JSON.stringify(said)}: a reader`)
}
noteFeatureSlotFormat('probe', null)
assert.deepEqual([featureSlotFormat('probe'), featureSlotReader('probe')], [0, false], 'an answer with no features')
assert.deepEqual(['camp-a', 'camp-b', 'camp-c'].map(featureSlotFormat), [1, 0, 2], "Ashlands' app reads it at 1, Mirkwood's not, Cragmoor's at 2")
ok('S0: features.featureSlots read as a whole number of 1 or more, kept as its format, 1, 2 and 3 as they are, each the format before returned; true, "1", 0, 1.5 and nothing are none')

/* -------------------------------------------- */
/*  S1-S2: the sheet                             */
/* -------------------------------------------- */

const TERMS = { summons: true, inFoundry: true }
const plainSheet = characterSheet(thorin, undefined, TERMS)
const namedSheet = characterSheet(thorin, undefined, { ...TERMS, featureSlots: true })
{
  // To an app that doesn't read it: the sheet built with the option off, byte for byte; its posted
  // sheets, a form's and a companion's too, naming none.
  assert.deepEqual(characterSheet(thorin, undefined, { ...TERMS, featureSlots: false }), plainSheet, 'the option off is no option')
  assert.deepEqual([named(plainSheet), named(sheetOf('thorin', 'camp-b')), named(sheetOf('elowen', 'camp-b')), named(companionSheet('brakka', 'camp-b'))],
    [false, false, false, false], 'none named to Mirkwood')
  // To one that does: nothing differs but each `spellSlot` added, `spends` among what doesn't.
  const changed = differences(plainSheet, namedSheet)
  assert.ok(changed.length > 0, 'some named')
  assert.deepEqual(changed.filter(path => !path.endsWith('/spellSlot')), [], 'only spellSlot added')
  assert.ok(changed.every(path => !path.split('/').includes('spends')), 'spends as before')
  // Since module 0.61.0: at 1, as true is read, no slotBack, its posted sheets too; at 2, nothing
  // differs from 1 but each slotBack added.
  assert.deepEqual(characterSheet(thorin, undefined, { ...TERMS, featureSlots: 1 }), namedSheet, 'true read as 1')
  assert.deepEqual([givesBack(namedSheet), givesBack(sheetOf('thorin')), givesBack(sheetOf('elowen')), givesBack(companionSheet('brakka'))],
    [false, false, false, false], 'no slotBack at 1')
  const added = differences(namedSheet, characterSheet(thorin, undefined, { ...TERMS, featureSlots: 2 }))
  assert.ok(added.length > 0, 'some given back')
  assert.deepEqual(added.filter(path => !path.endsWith('/slotBack')), [], 'only slotBack added at 2')
  ok('S1: to an app that reads no featureSlots, the sheet is the one built with the option off, its posted sheets, a form\'s and a companion\'s naming no spellSlot; to one that does, nothing differs but each spellSlot added, spends as before; at 1, as true is read, no slotBack, its posted sheets too; at 2, nothing differs from 1 but each slotBack added')
}
{
  // S2: what a reader's sheet names.
  const sheet = sheetOf('thorin')
  assert.deepEqual(slotOf(sheet, 'wildCompanion', 'wcSlot'), { level: 1, amount: 1, levels: LEVELS }, "Wild Companion's slot way, the 1st to the 9th")
  assert.equal(slotOf(sheet, 'wildCompanion', 'wcShape'), null, 'its Wild Shape way none')
  assert.deepEqual(slotOf(sheet, 'flatCompanion', 'fcSlot'), { level: 1, amount: 1 }, 'the unscaled copy its 1st alone')
  assert.deepEqual(slotOf(sheet, 'wardOfTwo', 'wtWard'), { level: 1, amount: 1, levels: [1, 2] }, 'a most of 2')
  assert.deepEqual(slotOf(sheet, 'wardOfOdds', 'woWard'), { level: 1, amount: 1, levels: [1, 3, 5, 7, 9] }, 'raised 2 a step')
  assert.deepEqual(slotOf(sheet, 'wardOfPairs', 'wpWard'), { level: 1, amount: 2, levels: LEVELS }, 'spending 2')
  assert.deepEqual(slotOf(sheet, 'fontOfMagic', 'fmRegainPoints00'), { level: 1, amount: 1, levels: LEVELS }, 'Regain Sorcery Points')
  assert.equal(slotOf(sheet, 'fontOfMagic', 'fmRegainSlot0000'), null, 'Regain Spell Slot, which gives one back, none')
  assert.deepEqual(slotOf(sheet, 'wardScroll', 'wsWard'), { level: 3, amount: 1 }, 'a scroll at a fixed 3rd, the 3rd alone')
  assert.deepEqual(slotOf(sheet, 'thriceScroll', 'tsWard'), { level: 1, amount: 3 }, 'one raised by amount, three 1sts')
  assert.deepEqual(slotOf(sheet, 'lowScroll', 'lsWard'), { level: 2, amount: 1 }, 'one written below its spell, never lowered')
  assert.deepEqual(slotOf(sheet, 'stormStrike', 'ssStrike'), { level: 1, amount: 1, levels: LEVELS }, 'Storm Strike')
  assert.deepEqual(slotOf(sheet, 'lostCall', 'lcSlotCall'), { level: 1, amount: 1, levels: LEVELS }, 'a summoning used as it is')
  assert.equal(wayOf(sheet, 'lostCall', 'lcSlotCall')?.inFoundry, true, 'marked as used as it is')
  assert.ok(wayOf(sheet, 'stormStrike', 'ssFree'), 'the forward listed')
  assert.ok(wayOf(sheet, 'twinWard', 'twWard'), 'two targets listed')
  for (const [item, why] of [['twinWard', 'two targets'], ['stormStrike', 'a forward'], ['shieldFaith', 'a spell'], ['stoneStaff', 'a Cast'], ['stoneStaffCopy', "a Cast's spell"], ['secondWind', 'item uses']]) {
    const ways = waysOf(sheet, item).filter(way => (item !== 'stormStrike') || (way.id === 'ssFree'))
    assert.ok(ways.length > 0, `${why}: listed`)
    assert.deepEqual(ways.filter(way => way.spellSlot), [], `${why}: none`)
  }
  // A form's sheet is her form's, alike; a companion's alike.
  assert.ok(sheetOf('elowen')?.form, "Elowen's sheet her Wolf's")
  assert.deepEqual([slotOf(sheetOf('elowen'), 'elowenCompanion', 'ecSlot'), slotOf(sheetOf('elowen'), 'elowenCompanion', 'ecShape')],
    [{ level: 1, amount: 1, levels: LEVELS }, null], "the form's Wild Companion")
  assert.deepEqual(slotOf(companionSheet('brakka'), 'brakkaWard', 'pwWard'), { level: 1, amount: 1, levels: LEVELS }, "Brakka's ward")
  ok('S2: a reader\'s sheet names Wild Companion\'s slot way {level 1, amount 1, levels 1-9}, its Wild Shape way none; the unscaled copy {1, 1}; a most of 2 [1, 2]; raised 2 a step [1, 3, 5, 7, 9]; spending 2, amount 2; Regain Sorcery Points 1-9, Regain Spell Slot none; a scroll at a fixed 3rd, its activity not scaling, {3, 1}, one raised by amount {1, 3}, one written below its spell {2, 1}; Storm Strike and a summoning used as it is 1-9; none for two targets, a forward, a spell, a Cast or item uses; a form\'s and a companion\'s alike')
}

/* -------------------------------------------- */
/*  S3: sent again                               */
/* -------------------------------------------- */

{
  // A heartbeat's answer that starts it sends Mirkwood Thorin's sheet, Elowen's and Brakka's again,
  // named; the same again nothing; one that stops it, again without. A hello's answer that starts
  // it sends nothing of its own: the hello's sheets follow it, each once.
  const { HELLO_WANTED_HOOK } = await import(`${MODULE}/scripts/constants.mjs`)
  const posted = (type, from) => ofType(since(from), type, 'camp-b')
  const counts = from => [
    posted('character.updated', from).filter(e => e.data.character.id === 'thorin').length,
    posted('character.updated', from).filter(e => e.data.character.id === 'elowen').length,
    posted('companion.updated', from).filter(e => e.data.companion.key === 'brakka').length,
  ]
  const beat = async (answer, why) => {
    const from = app.events.length
    app.answers['camp-b'] = answer
    clock += 31_000
    heartbeat()
    await until(() => ofType(since(from), 'bridge.heartbeat', 'camp-b').length, `the heartbeat, ${why}`)
    await settle()
    return from
  }
  let from = await beat(READS, 'starting it')
  await until(() => sheetOf('thorin', 'camp-b', from) && sheetOf('elowen', 'camp-b', from) && companionSheet('brakka', 'camp-b', from), 'the sheets again')
  await settle()
  assert.equal(featureSlotReader('camp-b'), true)
  assert.deepEqual(counts(from), [1, 1, 1], 'each once')
  assert.deepEqual([named(sheetOf('thorin', 'camp-b', from)), named(sheetOf('elowen', 'camp-b', from)), named(companionSheet('brakka', 'camp-b', from))],
    [true, true, true], 'named')
  from = await beat(READS, 'the same again')
  assert.deepEqual(counts(from), [0, 0, 0], 'nothing again')
  from = await beat(OLDER, 'stopping it')
  await until(() => sheetOf('thorin', 'camp-b', from) && sheetOf('elowen', 'camp-b', from) && companionSheet('brakka', 'camp-b', from), 'the sheets again, without')
  await settle()
  assert.equal(featureSlotReader('camp-b'), false)
  assert.deepEqual([named(sheetOf('thorin', 'camp-b', from)), named(sheetOf('elowen', 'camp-b', from)), named(companionSheet('brakka', 'camp-b', from))],
    [false, false, false], 'without')
  from = app.events.length
  app.answers['camp-b'] = READS
  await Hooks.callAll(HELLO_WANTED_HOOK, 'camp-b')
  await until(() => ofType(since(from), 'bridge.hello', 'camp-b').length, "Mirkwood's hello")
  await until(() => sheetOf('thorin', 'camp-b', from) && sheetOf('elowen', 'camp-b', from) && companionSheet('brakka', 'camp-b', from), "the hello's sheets")
  await settle()
  assert.equal(featureSlotReader('camp-b'), true, 'read from the hello')
  assert.deepEqual(counts(from), [1, 1, 1], 'each once after the hello')
  from = await beat(OLDER, 'stopping it again')
  await until(() => sheetOf('thorin', 'camp-b', from), 'the sheet again, without')
  await settle()
  assert.equal(featureSlotReader('camp-b'), false)
  // Since module 0.61.0: from 1 to 2, Thorin's and Brakka's again once, each giving a slot back, and
  // Elowen's, the Wolf's, as it was told, not again; from 2 to 1, Thorin's and Brakka's again once,
  // none given back.
  const again = async (answer, why) => {
    const at = await beat(answer, why)
    await until(() => sheetOf('thorin', 'camp-b', at) && companionSheet('brakka', 'camp-b', at), `the sheets again, ${why}`)
    await settle()
    return at
  }
  await again(READS, 'at 1')
  from = await again(BACK, 'from 1 to 2')
  assert.equal(featureSlotFormat('camp-b'), 2)
  assert.deepEqual(counts(from), [1, 0, 1], 'from 1 to 2, once, Elowen\'s not again')
  assert.deepEqual([givesBack(sheetOf('thorin', 'camp-b', from)), givesBack(companionSheet('brakka', 'camp-b', from)), named(sheetOf('thorin', 'camp-b', from))],
    [true, true, true], 'each giving a slot back')
  from = await again(READS, 'from 2 to 1')
  assert.deepEqual(counts(from), [1, 0, 1], 'from 2 to 1, once')
  assert.deepEqual([givesBack(sheetOf('thorin', 'camp-b', from)), givesBack(companionSheet('brakka', 'camp-b', from)), named(sheetOf('thorin', 'camp-b', from))],
    [false, false, true], 'none given back')
  await again(OLDER, 'stopping it once more')
  assert.equal(featureSlotReader('camp-b'), false)
  ok("S3: a heartbeat's answer that starts featureSlots sends Thorin's, Elowen's and Brakka's sheets again, each once, named; the same answer again nothing; one that stops it, again without; a hello's answer that starts it sends nothing of its own, the hello's sheets each once; one from 1 to 2 sends Thorin's and Brakka's sheets again once, each giving a slot back, Elowen's unchanged not again, and one from 2 to 1 theirs again once, none")
}

/* -------------------------------------------- */
/*  S4-S12: the use                              */
/* -------------------------------------------- */

let ids = 0
const queue = (campaign, ...commands) => {
  app.waiting.set(campaign, [...(app.waiting.get(campaign) ?? []), ...commands])
  app.wake?.()
}
const results = id => app.events.filter(e => (e.type === 'command.result') && (e.data.id === id)).map(e => e.data)
async function send(command, campaign = 'camp-a') {
  queue(campaign, command)
  await until(() => results(command.id).length, `the result of ${command.id}`)
  return results(command.id)[0]
}
const use = (item, activity, fields = {}, campaign = 'camp-a') => send({ id: `use-${++ids}`, actorId: 'thorin', kind: 'use', item, activity, targets: [], slot: null, ...fields }, campaign)
const damage = (useId, dice) => send({ id: `dmg-${++ids}`, actorId: 'thorin', kind: 'damage', use: useId, dice })
const refusalOf = made => [made.status, made.reason, made.error ?? null]
const slots = actor => Object.fromEntries(Object.entries(actor.system.spells).map(([key, pool]) => [key, pool.value]))
const usesOf = (actor, item) => actor.items.get(item).system.uses.spent
const useCard = id => [...messages.values()].find(m => m.flags?.['sending-stone']?.use === id) ?? null
/** Thorin's slots each at 4 again, or as given. */
const setSlots = (values = {}) => {
  for (const level of LEVELS) thorin.system.spells[`spell${level}`].value = values[level] ?? 4
}
/** The slots a use spent, by level: each pool's fall, where it fell or rose. */
const spentBy = (before, after = slots(thorin)) => Object.fromEntries(Object.entries(before)
  .filter(([key, value]) => after[key] !== value).map(([key, value]) => [key, value - after[key]]))
/** Who a use from the app is made by: Thorin, or since module 0.61.0 the character it names. */
const userOf = fields => actors.get(fields.actorId ?? 'thorin')
/** A use from the app, which should be made: its result, what it spent, its card and, under Midi-QOL, its usage. */
async function made(item, activity, fields = {}, campaign = 'camp-a') {
  const before = slots(userOf(fields))
  const usages = midi.usages.length
  const result = await use(item, activity, fields, campaign)
  assert.equal(result.status, 'done', `${item} ${JSON.stringify(fields)}: ${JSON.stringify(result)}`)
  return { result, spent: spentBy(before, slots(userOf(fields))), card: useCard(result.id), usage: midi.usages.slice(usages).at(-1)?.usage ?? null }
}
/** A use from the app, which should be refused with nothing spent or posted: why. */
async function refused(item, activity, fields = {}, campaign = 'camp-a') {
  const before = slots(userOf(fields))
  const cards = messages.size
  const result = await use(item, activity, fields, campaign)
  assert.deepEqual([slots(userOf(fields)), messages.size], [before, cards], `${item} ${JSON.stringify(fields)}: nothing spent or posted`)
  return refusalOf(result)
}
{
  // S4: Wild Companion with no slot, or with its own, spends a 1st.
  setSlots()
  assert.deepEqual((await made('wildCompanion', 'wcSlot', { slot: undefined })).spent, { spell1: 1 }, 'no slot')
  assert.deepEqual((await made('wildCompanion', 'wcSlot', { slot: null })).spent, { spell1: 1 }, 'null')
  assert.deepEqual((await made('wildCompanion', 'wcSlot', { slot: 'spell1' })).spent, { spell1: 1 }, 'its own')
  ok('S4: Wild Companion\'s slot way with no slot, null or "spell1" spends one 1st-level slot')
}
{
  // S5: at the 3rd, one 3rd and no 1st, its card scaled 2; under Midi-QOL, Midi's usage carries it.
  setSlots()
  const { spent, card, usage } = await made('wildCompanion', 'wcSlot', { slot: 'spell3' })
  assert.deepEqual(spent, { spell3: 1 }, 'one 3rd, no 1st')
  assert.equal(card?.system?.scaling, 2, 'its card scaled 2')
  if (MIDI) assert.equal(usage?.scaling, 2, "Midi's usage scaled 2")
  ok(`S5: Wild Companion at "spell3" spends one 3rd-level slot and no 1st, its card's system.scaling 2${MIDI ? ", Midi-QOL's usage carrying it" : ''}`)
}
{
  // S6: with the 1st at 0, the 2nd spent; with no slot, refused as dnd5e refuses it.
  setSlots({ 1: 0 })
  assert.deepEqual((await made('wildCompanion', 'wcSlot', { slot: 'spell2' })).spent, { spell2: 1 }, 'a 2nd')
  const [status, reason, error] = await refused('wildCompanion', 'wcSlot')
  assert.deepEqual([status, reason], ['failed', 'consume'], 'with no slot')
  assert.match(String(error), /Warning\.None/, "dnd5e's message")
  setSlots()
  ok('S6: with no 1st-level slot left, "spell2" spends a 2nd; with no slot it\'s refused "consume", dnd5e\'s message, nothing spent')
}
{
  // S7: a level it can't spend, refused "slot", nothing spent.
  setSlots()
  const cases = [
    ['the unscaled copy at the 2nd', 'flatCompanion', 'fcSlot', 'spell2'],
    ['past the most of 2', 'wardOfTwo', 'wtWard', 'spell3'],
    ['between the steps of 2', 'wardOfOdds', 'woWard', 'spell2'],
    ['pact magic', 'wildCompanion', 'wcSlot', 'pact'],
    ['no level', 'wildCompanion', 'wcSlot', 'spell0'],
    ['past the 9th', 'wildCompanion', 'wcSlot', 'spell10'],
    ['not a slot', 'wildCompanion', 'wcSlot', 'third'],
  ]
  for (const [why, item, activity, slot] of cases) {
    assert.deepEqual(await refused(item, activity, { slot }), ['failed', 'slot', null], why)
  }
  assert.deepEqual((await made('wardOfTwo', 'wtWard', { slot: 'spell2' })).spent, { spell2: 1 }, 'the most of 2 at its 2nd')
  assert.deepEqual((await made('wardOfOdds', 'woWard', { slot: 'spell5' })).spent, { spell5: 1 }, 'raised 2 a step, at the 5th')
  setSlots()
  ok('S7: refused "slot", nothing spent: the unscaled copy at the 2nd, past a most of 2, between steps of 2, "pact", "spell0", "spell10" and "third"; the most of 2 at its 2nd, and the steps of 2 at the 5th, spent')
}
{
  // S8: Storm Strike at the 3rd: its damage two dice more, as its card rolls it.
  setSlots()
  const own = await made('stormStrike', 'ssStrike')
  assert.deepEqual([own.spent, own.result.damage?.rolls?.[0]?.formula], [{ spell1: 1 }, '2d8'], 'at its own 1st, 2d8')
  const { result, spent, card } = await made('stormStrike', 'ssStrike', { slot: 'spell3' })
  assert.deepEqual([spent, card?.system?.scaling], [{ spell3: 1 }, 2], 'a 3rd spent, its card scaled 2')
  assert.deepEqual(result.damage?.rolls?.map(roll => [roll.formula, roll.dice]), [['4d8', [{ faces: 8, number: 4 }]]], 'its damage 4d8')
  if (!MIDI) {
    const rolled = await damage(result.id, [{ faces: 8, results: [3, 3, 3, 3] }])
    assert.equal(rolled.status, 'done', JSON.stringify(rolled))
    assert.equal(rolled.rolls[0].total, 12, 'four dice rolled')
  }
  setSlots()
  ok(`S8: Storm Strike at its own 1st has 2d8; at "spell3" a 3rd spent, its card scaled 2, its damage 4d8${MIDI ? '' : ', rolled from the card with four dice'}`)
}
{
  // S9: spending 2 at the 2nd: refused with one left, both spent with two.
  setSlots({ 2: 1 })
  const [status, reason] = await refused('wardOfPairs', 'wpWard', { slot: 'spell2' })
  assert.deepEqual([status, reason], ['failed', 'consume'], 'one 2nd left')
  setSlots({ 2: 2 })
  assert.deepEqual((await made('wardOfPairs', 'wpWard', { slot: 'spell2' })).spent, { spell2: 2 }, 'two 2nds spent')
  setSlots()
  ok('S9: Ward of Pairs at "spell2" with one 2nd left is refused "consume", nothing spent; with two, both spent')
}
{
  // S10: ignored, its own spent, as before.
  setSlots()
  const wind = usesOf(thorin, 'secondWind')
  const winded = await made('secondWind', 'swUse', { slot: 'spell3' })
  assert.deepEqual([winded.spent, usesOf(thorin, 'secondWind')], [{}, wind + 1], 'Second Wind: its use, no slot')
  assert.deepEqual((await made('wildCompanion', 'wcSlot', { slot: 'spell3' }, 'camp-b')).spent, { spell1: 1 }, 'from Mirkwood, its 1st')
  // Ashlands' app reads format 1, to which a slot given back is never named: the slot chosen is
  // ignored, as before; since module 0.61.0, from an app at 2, it's taken (S14).
  setSlots({ 1: 2 })
  assert.deepEqual((await made('fontOfMagic', 'fmRegainSlot0000', { slot: 'spell3' })).spent, { spell1: -1 }, 'Regain Spell Slot gives a 1st back')
  // Through the forward, which spends none, unscaled: dnd5e scales nothing with a forward that can't
  // scale as its cause, and the module hands Midi-QOL no scaling. A slot it can't spend isn't refused.
  const free = await made('stormStrike', 'ssFree', { slot: 'spell3' })
  assert.deepEqual([free.spent, free.card?.system?.scaling], [{}, undefined], 'the forward spends no slot, its card unscaled')
  if (MIDI) assert.equal(free.usage?.scaling, undefined, "Midi's usage unscaled")
  await thorin.items.get('stormStrike').update({ 'system.activities.ssFree.uses.spent': 0 })
  assert.deepEqual((await made('stormStrike', 'ssFree', { slot: 'pact' })).spent, {}, 'the forward at "pact" made, spending none')
  setSlots()
  ok(`S10: ignored, as before: a slot on Second Wind spends its use and no slot; "spell3" on Wild Companion from an app that reads no featureSlots spends its 1st; Regain Spell Slot at "spell3" gives a 1st back; the forward to Storm Strike at "spell3" spends none, its card unscaled${MIDI ? ", Midi-QOL's usage too" : ''}, and at "pact" is made`)
}
{
  // S11: Font of Magic's Regain Sorcery Points at the 3rd; the summoning used as it is at the 2nd.
  setSlots()
  assert.deepEqual((await made('fontOfMagic', 'fmRegainPoints00', { slot: 'spell3' })).spent, { spell3: 1 }, 'Regain Sorcery Points, a 3rd')
  const lost = await made('lostCall', 'lcSlotCall', { slot: 'spell2' })
  assert.deepEqual([lost.spent, lost.card?.system?.scaling, lost.result.use?.type], [{ spell2: 1 }, 1, 'summon'], 'Call of the Lost, a 2nd')
  setSlots()
  ok("S11: Font of Magic's Regain Sorcery Points at \"spell3\" spends a 3rd; Call of the Lost, used as it is, at \"spell2\" a 2nd, its card scaled 1")
}
{
  // S12: a scroll at a fixed 3rd spends the 3rd its sheet names, with no slot sent or with that one,
  // its card scaled 2; its 1st, which dnd5e never spends, refused "slot"; with 1sts left but no 3rd,
  // refused as dnd5e refuses it. One raised by amount spends three 1sts, and with two left is refused.
  setSlots()
  for (const fields of [{}, { slot: 'spell3' }]) {
    const { spent, card } = await made('wardScroll', 'wsWard', fields)
    assert.deepEqual([spent, card?.system?.scaling], [{ spell3: 1 }, 2], `the scroll ${JSON.stringify(fields)}: a 3rd, its card scaled 2`)
  }
  assert.deepEqual(await refused('wardScroll', 'wsWard', { slot: 'spell1' }), ['failed', 'slot', null], 'the scroll at its 1st')
  setSlots({ 3: 0 })
  const [status, reason, error] = await refused('wardScroll', 'wsWard')
  assert.deepEqual([status, reason], ['failed', 'consume'], 'no 3rd left')
  assert.match(String(error), /Warning\.None/, "dnd5e's message")
  setSlots()
  assert.deepEqual((await made('thriceScroll', 'tsWard')).spent, { spell1: 3 }, 'three 1sts')
  setSlots({ 1: 2 })
  const [thinStatus, thinReason, thinError] = await refused('thriceScroll', 'tsWard')
  assert.deepEqual([thinStatus, thinReason], ['failed', 'consume'], 'two 1sts left')
  assert.match(String(thinError), /Warning\.NotEnough/, "dnd5e's message")
  setSlots()
  ok('S12: a scroll at a fixed 3rd, with no slot or at "spell3", spends a 3rd, its card scaled 2; at "spell1" it\'s refused "slot"; with 1sts left but no 3rd, "consume", nothing spent; one raised by amount spends three 1sts, and with two left is refused "consume"')
}

/* -------------------------------------------- */
/*  S13: a slot given back (module 0.61.0)       */
/* -------------------------------------------- */

{
  // To Cragmoor's app, at 2: Regain Spell Slot names the levels it gives back, those its holder has
  // slots of, and what each costs, never with spellSlot; Regain Sorcery Points its spellSlot as before.
  await settle()
  const thorinSheet = sheetOf('thorin', 'camp-c')
  const FIVE = [1, 2, 3, 4, 5]
  assert.deepEqual(backOf(thorinSheet, 'fontOfMagic', 'fmRegainSlot0000'), { levels: FIVE, costs: [2, 3, 5, 6, 7] }, "Thorin's Regain Spell Slot")
  assert.equal(slotOf(thorinSheet, 'fontOfMagic', 'fmRegainSlot0000'), null, 'no spellSlot with it')
  assert.deepEqual(backOf(sheetOf('ember', 'camp-c'), 'fontOfMagic', 'fmRegainSlot0000'), { levels: [1, 2, 3], costs: [2, 3, 5] }, "Ember's, to her 3rd")
  assert.deepEqual(backOf(thorinSheet, 'fixedFont', 'efRegain'), { levels: FIVE }, 'a fixed cost, no costs')
  assert.deepEqual(backOf(thorinSheet, 'diceFont', 'wfRegain'), { levels: FIVE, costs: FIVE.map(() => null) }, 'a cost of dice, each null')
  assert.deepEqual(backOf(thorinSheet, 'flatFont', 'pfRegain'), { levels: [1] }, 'not allowed to scale, the 1st alone')
  assert.deepEqual(backOf(thorinSheet, 'loneFont', 'lfRegain'), { levels: FIVE }, 'spending nothing else, no costs')
  assert.deepEqual(backOf(thorinSheet, 'twinFont', 'tfRegain'), { levels: FIVE }, 'spending two things, no costs')
  assert.deepEqual(backOf(companionSheet('brakka', 'camp-c'), 'brakkaFont', 'pfFont'), { levels: FIVE, costs: [2, 3, 5, 6, 7] }, "Brakka's, a companion's")
  assert.ok(wayOf(sheetOf('brom', 'camp-c'), 'fontOfMagic', 'fmRegainSlot0000'), "Brom's listed")
  assert.equal(givesBack(sheetOf('brom', 'camp-c')), false, "Brom's, with no slots, none")
  assert.deepEqual([slotOf(thorinSheet, 'fontOfMagic', 'fmRegainPoints00'), backOf(thorinSheet, 'fontOfMagic', 'fmRegainPoints00')],
    [{ level: 1, amount: 1, levels: LEVELS }, null], 'Regain Sorcery Points as before')
  // Nothing else of Thorin's gives one back.
  const backs = new Set(rowsOf(thorinSheet).flatMap(row => [row.activity, ...(row.activities ?? []).map(each => each.activity)]
    .filter(way => way?.slotBack).map(way => `${row.id}.${way.id}`)))
  assert.deepEqual([...backs].sort(), ['diceFont.wfRegain', 'fixedFont.efRegain', 'flatFont.pfRegain', 'fontOfMagic.fmRegainSlot0000',
    'loneFont.lfRegain', 'twinFont.tfRegain'], 'only the six')
  assert.deepEqual([givesBack(sheetOf('thorin')), givesBack(sheetOf('thorin', 'camp-b'))], [false, false], 'none to Ashlands or Mirkwood')
  ok(`S13: to an app at featureSlots 2, Thorin's Regain Spell Slot names slotBack {levels 1-5, costs 2, 3, 5, 6, 7} and no spellSlot; Ember's, with slots to her 3rd, {1-3, 2, 3, 5}; a companion's alike; a fixed cost no costs; a cost of dice each null; one not allowed to scale the 1st alone; one spending nothing else, or two things, no costs; Brom's, with no slots, none; Regain Sorcery Points its spellSlot as before; nothing else gives one back, and none to an app at 1 or none${process.env.SLIM_CHECK ? ', each sheet slimming and expanding back' : ''}`)
}

/* -------------------------------------------- */
/*  S14-S16: a slot given back, used (0.61.0)    */
/* -------------------------------------------- */

/** Font of Magic's Sorcery Points spent, of its 10, Thorin's or the character's given. */
const pointsOf = (actorId = 'thorin') => usesOf(actors.get(actorId), 'fontOfMagic')
const setPoints = (spent, actorId = 'thorin') => actors.get(actorId).items.get('fontOfMagic').update({ 'system.uses.spent': spent })
{
  // S14: from Cragmoor's app, at 2, Regain Spell Slot at "spell3" gives a 3rd back for 5 points, its
  // card scaled 2, as dnd5e scales it; under Midi-QOL, Midi's usage carries it. With just the 5 it
  // costs left, it's given back all the same, none left: the cost is checked at the 3rd, not above.
  // At "spell1", with the 1st full, it goes to 5 of 4, as dnd5e gives it, for 2 points.
  setSlots({ 3: 2 })
  await setPoints(0)
  const { spent, card, usage } = await made('fontOfMagic', 'fmRegainSlot0000', { slot: 'spell3' }, 'camp-c')
  assert.deepEqual([spent, pointsOf(), card?.system?.scaling], [{ spell3: -1 }, 5, 2], 'a 3rd back for 5 points, its card scaled 2')
  if (MIDI) assert.equal(usage?.scaling, 2, "Midi's usage scaled 2")
  setSlots({ 3: 2 })
  const exact = await made('fontOfMagic', 'fmRegainSlot0000', { slot: 'spell3' }, 'camp-c')
  assert.deepEqual([exact.spent, pointsOf()], [{ spell3: -1 }, 10], 'a 3rd back for the 5 points left, none left')
  setSlots()
  await setPoints(0)
  const full = await made('fontOfMagic', 'fmRegainSlot0000', { slot: 'spell1' }, 'camp-c')
  assert.deepEqual([full.spent, thorin.system.spells.spell1.value, pointsOf()], [{ spell1: -1 }, 5, 2], 'a full 1st to 5 of 4 for 2 points')
  setSlots()
  ok(`S14: from an app at featureSlots 2, Regain Spell Slot at "spell3" gives a 3rd back for 5 points, its card scaled 2${MIDI ? ", Midi-QOL's usage too" : ''}, and again with just those 5 left, none left; at a full "spell1" the 1st goes to 5 of 4 for 2 points`)
}
{
  // S15: refused "slot", nothing spent, given back or posted: past its 5th, Ember's 4th, which she has
  // no slots of, "pact" and "spell0"; at "spell3" with 4 points left, "consume", as dnd5e spends 5
  // there, its own 2 notwithstanding.
  setSlots({ 1: 2, 3: 2 })
  await setPoints(0)
  for (const [actorId, slot, why] of [['thorin', 'spell6', 'past its 5th'], ['ember', 'spell4', "Ember's 4th"],
    ['thorin', 'pact', '"pact"'], ['thorin', 'spell0', '"spell0"']]) {
    const points = pointsOf(actorId)
    assert.deepEqual([...await refused('fontOfMagic', 'fmRegainSlot0000', { actorId, slot }, 'camp-c'), pointsOf(actorId)],
      ['failed', 'slot', null, points], why)
  }
  await setPoints(6)
  const [status, reason] = await refused('fontOfMagic', 'fmRegainSlot0000', { slot: 'spell3' }, 'camp-c')
  assert.deepEqual([status, reason, pointsOf()], ['failed', 'consume', 6], '4 points left at the 3rd')
  setSlots()
  ok('S15: from an app at featureSlots 2, Regain Spell Slot is refused "slot", nothing spent or given back: past its 5th, at Ember\'s 4th, "pact" and "spell0"; at "spell3" with 4 points left, "consume"')
}
{
  // S16: with no slot, or null, a 1st given back for 2 points, as dnd5e's own.
  for (const fields of [{ slot: undefined }, { slot: null }]) {
    setSlots({ 1: 2 })
    await setPoints(0)
    const { spent } = await made('fontOfMagic', 'fmRegainSlot0000', fields, 'camp-c')
    assert.deepEqual([spent, pointsOf()], [{ spell1: -1 }, 2], `${JSON.stringify(fields)}: a 1st back for 2 points`)
  }
  setSlots()
  ok('S16: from an app at featureSlots 2, Regain Spell Slot with no slot, or null, gives a 1st back for 2 points')
}
console.log(`feature-slots${MIDI ? ' (Midi)' : ''}${DND5E6 ? ' (dnd5e 6)' : ''}: done, ${oks} ok`)
process.exit(0)
