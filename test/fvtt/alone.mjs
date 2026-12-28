// Damage on its own and recharges (module 0.36.0, its contract §3, §4.5, §4.7-§4.9, §6.8-§6.9,
// §6.11): `itemDamage`, an action's damage or healing rolled with the player's dice as dnd5e's own
// card with no targets, for the Gamemaster to apply from its tray, outside Midi-QOL's workflow; its
// preview on every damaging row, `tableDamage`; and `recharge`, a spent recharge rolled as dnd5e's
// own, with the player's d6; and the damage card's mark, `alone`, in its flags and its chat message
// (§20 item 1). Since module 0.64.0 also a use's own damage or healing, refused where it was rolled
// from the use's card in Foundry first. The real module; dnd5e 5.3.3's real dice classes, or
// 6.0.5's with DND5E6=1, whose damage and recharge cards this ports (mixin.mjs:857-914,
// uses-field.mjs:269-347); dnd5e's items and activities ported (activity5e.mjs), rollRecharge among
// them; with MIDI=1, midi-fake.mjs's workflow, its damage roll modifiers and the ammunition it
// keeps; a companion's token (token-core.mjs); a stand-in Foundry core and app. Run with --import
// ./unref-timers.mjs --import ./dnd5e-register.mjs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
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
const realSetTimeout = globalThis.setTimeout
globalThis.setTimeout = (fn, ms = 0, ...args) => realSetTimeout(fn, ms >= 1000 ? ms / 100 : ms, ...args)
const wait = ms => new Promise(resolve => realSetTimeout(resolve, ms))
globalThis.document = { hidden: false }

// ---- dnd5e ----
const { core, messages } = await import('./dice-core.mjs')
const { default: BasicDie } = await import(`${DND5E}/basic-die.mjs`)
const { default: BasicRoll } = await import(`${DND5E}/basic-roll.mjs`)
const { default: D20Die } = await import(`${DND5E}/d20-die.mjs`)
const { default: D20Roll } = await import(`${DND5E}/d20-roll.mjs`)
const { default: DamageRoll } = await import(`${DND5E}/damage-roll.mjs`)
Object.assign(CONFIG.Dice, { BasicDie, BasicRoll, D20Die, D20Roll, DamageRoll })
CONFIG.Dice.terms.d = BasicDie
if (DND5E6) game.system.version = '6.0.5'
const TYPES = ['slashing', 'piercing', 'fire', 'cold', 'acid', 'radiant', 'necrotic', 'force']
CONFIG.DND5E = {
  skills: { prc: { label: 'Perception', ability: 'wis' } },
  tools: {},
  abilities: Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(key => [key, { label: key.toUpperCase() }])),
  defaultAbilities: { initiative: 'dex' },
  spellcasting: { spell: { exclusive: { spells: false, slots: false } }, pact: { exclusive: { spells: false, slots: false } } },
  damageTypes: Object.fromEntries(TYPES.map(type => [type, { label: type.charAt(0).toUpperCase() + type.slice(1) }])),
  healingTypes: { healing: { label: 'Healing' }, temphp: { label: 'Temporary HP' } },
  characterFlags: { elvenAccuracy: { abilities: ['dex', 'int', 'wis', 'cha'] } },
  // Module 0.41.0: the names the damage card gives a level and a mode, as dnd5e's config has them, localized.
  spellLevels: { 0: 'Cantrip', 1: '1st Level', 2: '2nd Level', 3: '3rd Level', 4: '4th Level', 5: '5th Level', 6: '6th Level', 7: '7th Level', 8: '8th Level', 9: '9th Level' },
  attackModes: { oneHanded: { label: 'One-Handed' }, twoHanded: { label: 'Two-Handed' }, offhand: { label: 'Off-Hand' }, thrown: { label: 'Thrown' }, 'thrown-offhand': { label: 'Offhand Throw' } },
}
// Since module 0.41.0 the damage card says what was chosen and spent in the module's own words, from
// its language file, as Foundry's i18n gives them.
{
  const flat = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) => (typeof value === 'object')
    ? flat(value, `${prefix}${key}.`) : [[`${prefix}${key}`, value]])
  game.i18n.translations = Object.fromEntries(flat(JSON.parse(readFileSync(`${process.env.MODULE_DIR}/lang/en.json`, 'utf8'))))
  game.i18n.format = function (key, data = {}) { return this.localize(key).replace(/\{(\w+)\}/g, (_, name) => String(data[name] ?? '')) }
}
settings.set('messageMode', 'gm')
settings.set('criticalDamageModifiers', false)
settings.set('criticalDamageMaxDice', false)
settings.set('attackRollVisibility', 'hideAC')
globalThis._loc ??= (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key))

const { Actor5e } = await import('./actor5e.mjs')
const { Activity, AttackActivity, SaveActivity, DamageActivity, HealActivity, Item5e, equip, port, screen } = await import('./activity5e.mjs')
const { midi, placeables, installMidi, installMidiDamageModifiers } = await import('./midi-fake.mjs')
globalThis.dnd5e = {
  settings: { rulesVersion: 'modern' },
  dice: { DamageRoll },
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
// A use's and a roll's card name the Gamemaster's targets, as dnd5e's do.
port.targets = true
const { mergeObject, isEmpty } = foundry.utils

if (DND5E6) {
  /**
   * dnd5e 6.0.5's damage card (mixin.mjs:857-914, heal.mjs:69-74): typed `damage`, or `healing`
   * for a heal, its activity and item and the Gamemaster's targets in its own data, no dnd5e flags.
   */
  const sources = activity => ({
    activity: { id: activity.id, name: activity.name, type: activity.type, uuid: activity.uuid },
    item: { id: activity.item.id, name: activity.item.name, type: activity.item.type, uuid: activity.item.uuid },
  })
  const descriptors = () => [...(game.user?.targets ?? [])].map(target => {
    const token = target.document ?? target
    return { actor: token.actor?.uuid, ac: token.actor?.system?.attributes?.ac?.value ?? null, name: token.name, token: token.uuid }
  })
  Activity.prototype.rollDamage = async function (config = {}, dialog = {}, message = {}) {
    const rollConfig = this.getDamageConfig(config)
    rollConfig.hookNames = [...(config.hookNames ?? []), 'damage']
    rollConfig.subject = this
    const messageConfig = mergeObject({
      create: true,
      data: {
        flavor: `${this.item.name} - ${this.damageFlavor}`,
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        system: { ...sources(this), targets: descriptors() },
        type: 'damage',
      },
    }, message)
    const rolls = await CONFIG.Dice.DamageRoll.build(rollConfig, mergeObject({ options: {} }, dialog), messageConfig)
    if (!rolls?.length) return
    const lastDamageTypes = rolls.reduce((obj, roll, index) => (roll.options.type ? { ...obj, [index]: roll.options.type } : obj), {})
    if (!isEmpty(lastDamageTypes) && this.actor?.items.has(this.item.id)) {
      await this.actor.items.get(this.item.id).setFlag('dnd5e', `last.${this.id}.damageType`, lastDamageTypes)
    }
    Hooks.callAll('dnd5e.rollDamage', rolls, { subject: this })
    Hooks.callAll('dnd5e.rollDamageV2', rolls, { subject: this })
    return rolls
  }
  delete SaveActivity.prototype.rollDamage
  HealActivity.prototype.rollDamage = function (config = {}, dialog = {}, message = {}) {
    return Activity.prototype.rollDamage.call(this, config, dialog, mergeObject({ 'data.type': 'healing' }, message))
  }
}

const { companionActor, placeToken, scene } = await import('./token-core.mjs')

// ---- The world ----
users.activeGM = user('gm', 'Gamemaster', true)
const alice = user('alice', 'Alice')
if (MIDI) installMidi()
const add = actor => { actors.set(actor.id, actor); return actor }
const weapon = (id, name, activity, system = {}) => ({
  id, name, type: 'weapon', system: { properties: [], quantity: 1, attackType: 'melee', ...system }, activities: [activity],
})
const feat = (id, name, activities, system = {}) => ({ id, name, type: 'feat', system: { ...system }, activities })
const recharge = (spent, formula = '5', max = 1) => ({ max, spent, recovery: [{ period: 'recharge', type: 'recoverAll', formula }] })
// Thorin, Alice's: Strength 3.
const thorin = add(new Actor5e({ id: 'thorin', name: 'Thorin', owners: ['alice'], mods: { str: 3, dex: 2, wis: 2 } }))
alice.character = thorin
equip(thorin, {
  items: [
    weapon('longsword', 'Longsword', { id: 'ls-swing', damage: [{ number: 1, denomination: 8, bonus: '@mod', types: ['slashing'] }] }),
    weapon('bow', 'Longbow', { id: 'bow-shot', ability: 'dex', actionType: 'rwak', damage: [{ number: 1, denomination: 8, bonus: '@mod', types: ['piercing'] }] },
      { properties: ['amm'], attackType: 'ranged' }),
    { id: 'arrows', name: 'Arrows of Fire', type: 'consumable', system: { type: { value: 'ammo' }, quantity: 20, damage: { base: { number: 1, denomination: 4, types: ['fire'] } } }, activities: [] },
    weapon('orb', 'Orb of Elements', { id: 'orb-shot', damage: [{ number: 2, denomination: 6, types: ['fire', 'cold'] }] }),
    feat('burst', 'Fire Burst', [{ id: 'burst-save', type: 'save', save: ['dex'], dc: 13, affects: 'creature', count: 1, damage: [{ number: 2, denomination: 6, types: ['fire'] }] }]),
    feat('cure', 'Cure', [{ id: 'cure-heal', type: 'heal', healing: { number: 1, denomination: 8, bonus: '@mod' } }]),
    feat('smite', 'Smite', [{ id: 'smite-hit', type: 'damage', criticalAllow: true, damage: [{ number: 2, denomination: 8, types: ['radiant'] }] }]),
    feat('zap', 'Zap', [{ id: 'zap-hit', type: 'damage', damage: [{ number: 1, denomination: 10, types: ['force'] }] }]),
    feat('wither', 'Withering Touch', [{ id: 'wither-hit', type: 'damage', damage: [{ custom: '-1d4 + 2d6', types: ['necrotic'] }] }]),
    { id: 'staff', name: 'Staff of Fire', type: 'equipment', system: { properties: [], quantity: 1, uses: { max: 3, spent: 0, recovery: [] } },
      activities: [{ id: 'staff-cast', type: 'cast', spell: { level: 1 } }, { id: 'staff-fwd', type: 'forward', activity: { id: 'staff-hit' } },
        { id: 'staff-hit', type: 'damage', damage: [{ number: 1, denomination: 6, types: ['fire'] }] }] },
    weapon('mystery', 'Mystery Blade', { id: 'mystery-cut', damage: [{ number: 1, denomination: 6, types: ['slashing'] }] }, { identified: false }),
    { id: 'familiar', name: 'Find Familiar', type: 'spell', system: { level: 1, method: 'spell', properties: [] }, activities: [{ id: 'ff-summon', type: 'summon' }] },
    // Recharges: the item's own, an activity's own, two uses one spent, none spent, and none that recharge.
    feat('breath', 'Fire Breath', [{ id: 'breath-save', type: 'save', save: ['dex'], dc: 15, damage: [{ number: 6, denomination: 6, types: ['fire'] }] }], { uses: recharge(1) }),
    feat('glare', 'Glare', [{ id: 'glare-use', type: 'utility', uses: recharge(1, '6') }]),
    feat('twin', 'Twin Breath', [{ id: 'twin-use', type: 'utility' }], { uses: recharge(1, '5', 2) }),
    feat('fresh', 'Fresh Breath', [{ id: 'fresh-use', type: 'utility' }], { uses: recharge(0) }),
    feat('plainUses', 'Second Wind', [{ id: 'plain-use', type: 'utility' }], { uses: { max: 1, spent: 1, recovery: [{ period: 'sr', type: 'recoverAll' }] } }),
    // Module 0.41.0 (its contract §8.2.2): damage on its own at a level, in a mode, with ammunition,
    // spending what it uses. Burning Hands, 3d6 and a die a level; a Potion of Healing, a Bonus Action,
    // its one use destroying it, two of them; Grip, a 2nd-level concentration spell that doesn't scale;
    // Ember Lance, whose damage reads the spell's level; a scroll of Burning Hands written at 3rd; Battle
    // Cry, its use spent only in a fight; a versatile Battleaxe; a light, thrown Dagger, three of them,
    // and one that returns; and plain Arrows, and arrows that return, beside the Arrows of Fire.
    { id: 'hands', name: 'Burning Hands', type: 'spell', system: { level: 1, method: 'spell', properties: [] },
      activities: [{ id: 'hands-save', type: 'save', save: ['dex'], dc: 13, damage: [{ number: 3, denomination: 6, types: ['fire'], scaling: 1 }] }] },
    { id: 'potion', name: 'Potion of Healing', type: 'consumable', system: { properties: [], quantity: 2, type: { value: 'potion' }, uses: { max: 1, spent: 0, autoDestroy: true } },
      activities: [{ id: 'potion-heal', type: 'heal', activation: { type: 'bonus', value: 1 }, healing: { number: 2, denomination: 4, bonus: '2', types: ['healing'] }, consumption: [{ type: 'itemUses', value: '1' }] }] },
    { id: 'grip', name: 'Grip', type: 'spell', system: { level: 2, method: 'spell', properties: ['concentration'] },
      activities: [{ id: 'grip-hit', type: 'damage', concentration: true, damage: [{ number: 1, denomination: 6, types: ['force'] }] }] },
    { id: 'lance', name: 'Ember Lance', type: 'spell', system: { level: 1, method: 'spell', properties: [] },
      activities: [{ id: 'lance-hit', type: 'damage', damage: [{ custom: { enabled: true, formula: '(@item.level)d8' }, types: ['fire'] }] }] },
    { id: 'scroll', name: 'Spell Scroll of Burning Hands', type: 'consumable', flags: { dnd5e: { scaling: 2, spellLevel: { value: 3, base: 1 } } },
      system: { properties: [], quantity: 1, level: 3, type: { value: 'scroll' }, uses: { max: 1, spent: 0, autoDestroy: true } },
      activities: [{ id: 'scroll-save', type: 'save', save: ['dex'], dc: 13, damage: [{ number: 3, denomination: 6, types: ['fire'], scaling: 1 }], consumption: [{ type: 'itemUses', value: '1' }] }] },
    feat('cry', 'Battle Cry', [{ id: 'cry-hit', type: 'damage', damage: [{ number: 1, denomination: 6, types: ['force'] }], consumption: [{ type: 'itemUses', value: '1', combatOnly: true }] }],
      { uses: { max: 2, spent: 0, recovery: [] } }),
    weapon('axe', 'Battleaxe', { id: 'axe-swing', versatile: 10, damage: [{ number: 1, denomination: 8, bonus: '@mod', types: ['slashing'] }] }, { properties: ['ver'] }),
    weapon('dagger', 'Dagger', { id: 'dagger-stab', damage: [{ number: 1, denomination: 4, bonus: '@mod', types: ['piercing'] }] }, { properties: ['lgt', 'thr'], quantity: 3 }),
    weapon('boomerang', 'Returning Dagger', { id: 'boomerang-stab', damage: [{ number: 1, denomination: 4, bonus: '@mod', types: ['piercing'] }] }, { properties: ['lgt', 'thr', 'ret'], quantity: 1 }),
    { id: 'arrows2', name: 'Arrows', type: 'consumable', system: { type: { value: 'ammo' }, quantity: 10, properties: [] }, activities: [] },
    { id: 'arrows3', name: 'Returning Arrows', type: 'consumable', system: { type: { value: 'ammo' }, quantity: 5, properties: ['ret'] }, activities: [] },
  ],
  spells: { spell1: { value: 2, max: 2, level: 1 }, spell2: { value: 1, max: 1, level: 2 } },
})
// Module 0.41.0: Wren, Alice's too, a pact-only warlock, one pact slot at 3rd level, with Hellish
// Rebuke, a 1st-level reaction cast with it.
const wren = add(new Actor5e({ id: 'wren', name: 'Wren', owners: ['alice'], mods: { cha: 3 } }))
equip(wren, {
  items: [{ id: 'rebuke', name: 'Hellish Rebuke', type: 'spell', system: { level: 1, method: 'pact', properties: [] },
    activities: [{ id: 'rebuke-save', type: 'save', activation: { type: 'reaction', value: 1 }, save: ['dex'], dc: 13, damage: [{ number: 2, denomination: 10, types: ['fire'], scaling: 1 }] }] }],
  spells: { pact: { value: 1, max: 1, level: 3 } },
})
// Midi's damage roll modifiers on Thorin, once an effect gives him some.
thorin.effectsMade = []
thorin.allApplicableEffects = function* () { yield* thorin.effectsMade }
const goblin = add(new Actor5e({ id: 'goblin', name: 'Goblin', mods: {}, hp: { value: 30, max: 30, temp: 0 } }))
goblin.type = 'npc'
equip(goblin, { ac: 13 })
const arena = scene('arena', { active: true })
const goblinToken = placeToken(arena, goblin, { id: 'gob1', name: 'Goblin', actorLink: true })
goblinToken.object.document = goblinToken
placeables.set(goblinToken.id, goblinToken.object)
if (MIDI) canvas.scene.tokens.size = placeables.size
// The Gamemaster has the goblin targeted.
users.get('gm').targets = new Set([goblinToken.object])
// A drake, Alice's, unlinked, with a spent recharge on its token's creature.
const drake = companionActor('drake', 'Drake', { owners: ['alice'], linked: false, gear: { items: [feat('spit', 'Acid Spit', [{ id: 'spit-use', type: 'utility' }], { uses: recharge(1) })] } })
const drake1 = placeToken(arena, drake, { id: 'drake1', name: 'Drake' })
const { combat, combatant } = await import('./stub.mjs')
const fight = combat('fight')
combatant(fight, 'cb-thorin', thorin)
combatant(fight, 'cb-gob', goblin, { token: goblinToken, tokenId: 'gob1', sceneId: 'arena' })
fight.getCombatantsByActor = actor => fight.combatants.filter(cb => cb.actor?.id === actor.id)
game.combat = fight

// ---- The app ----
// Since module 0.41.0 it reads damage on its own's choices too, unless a case says not.
const app = { events: [], polls: [], waiting: new Map(), wake: null, features: { commands: true, companions: 1, aloneChoices: 1 } }
const json = body => ({ ok: true, status: 200, statusText: 'OK', headers: new Headers({ 'content-type': 'application/json' }), json: async () => body })
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body)
  if (String(url).endsWith('/api/events')) {
    app.events.push(body)
    return json({ features: app.features })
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
  const end = Date.now() + ms
  while (!test()) {
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`)
    await wait(5)
  }
}
const settle = () => wait(320)
let ids = 0
const results = id => app.events.filter(e => (e.type === 'command.result') && (e.data.id === id)).map(e => e.data)
async function send(command, campaign = 'camp-a') {
  app.waiting.set(campaign, [...(app.waiting.get(campaign) ?? []), command])
  app.wake?.()
  await until(() => results(command.id).length, `the result of ${command.id}`)
  return results(command.id)[0]
}
const plain = { mode: 0, explicit: false, extras: [] }
const itemDamage = (fields = {}) => send({ id: `alone-${++ids}`, actorId: 'thorin', kind: 'itemDamage', item: 'longsword', activity: 'ls-swing', ...plain, dice: [{ faces: 8, results: [5] }], ...fields })
const rechargeOf = (fields = {}) => send({ id: `recharge-${++ids}`, actorId: 'thorin', kind: 'recharge', item: 'breath', ...plain, dice: [{ faces: 6, results: [5] }], ...fields })
const messageOf = id => [...messages.values()].find(m => m.flags?.['sending-stone']?.request === id)
const helloOf = id => app.events.filter(e => (e.type === 'bridge.hello') && (e.campaign.id === id)).at(-1)
const rollDamageHeard = []
Hooks.on('dnd5e.rollDamage', (rolls, { subject }) => rollDamageHeard.push(subject?.id))

// ---- Start-up ----
await import(`${MODULE}/scripts/module.mjs`)
if (MIDI) installMidiDamageModifiers(DamageRoll)
await Hooks.callAll('init')
settings.set('listenerUrl', 'https://stone.example')
settings.set('campaignSecrets', { 'camp-a': 'a', 'camp-b': 'b', 'camp-c': 'c' })
settings.set('campaigns', [
  { id: 'camp-a', title: 'Ashlands', characters: ['thorin', 'wren'], rolls: true, attacks: true },
  { id: 'camp-b', title: 'Mirkwood', characters: ['thorin'], rolls: true, attacks: false },
  { id: 'camp-c', title: 'Coldwater', characters: ['thorin'], rolls: false, attacks: true },
])
await Hooks.callAll('ready')
const { diceStatus, workOutDice } = await import(`${MODULE}/scripts/dice-plan.mjs`)
const { rollFeatures } = await import(`${MODULE}/scripts/commands.mjs`)
const { getCampaigns } = await import(`${MODULE}/scripts/campaigns.mjs`)
await until(() => app.polls.length > 0, 'the first fetch')
await settle()
assert.deepEqual([diceStatus.ready, diceStatus.attacks, diceStatus.modifiers], [true, true, true], diceStatus.error ?? diceStatus.attacksError)

/* -------------------------------------------- */
/*  Offered                                     */
/* -------------------------------------------- */

const ALONE = ['itemDamage', 'recharge']
{
  const kinds = id => helloOf(id).data.features.rolls.kinds
  assert.deepEqual(kinds('camp-a').slice(-2), ALONE, 'with attacks on, after the rest')
  assert.equal(helloOf('camp-a').data.features.rolls.modifiers, true, 'damage on its own may be changed')
  assert.ok(!ALONE.some(kind => kinds('camp-b').includes(kind)), 'not with attacks off')
  assert.deepEqual(kinds('camp-c'), [], 'nor with rolls off')
  const [ashlands] = getCampaigns()
  const was = diceStatus.attacks
  diceStatus.attacks = false
  assert.ok(!ALONE.some(kind => rollFeatures(ashlands).kinds.includes(kind)), 'nor before the damage self-test passes')
  diceStatus.attacks = was
  assert.deepEqual(helloOf('camp-a').data.features.companions.kinds.filter(kind => ALONE.includes(kind)), ALONE, 'a companion takes them too')
  if (MIDI) {
    const told = app.events.length
    await game.settings.set('sending-stone', 'midiIntegration', false)
    await until(() => app.events.slice(told).some(e => (e.type === 'bridge.hello') && (e.campaign.id === 'camp-a')), 'a fresh hello')
    assert.deepEqual(kinds('camp-a').slice(-2), ALONE, 'with Midi-QOL integration off too')
    assert.equal(helloOf('camp-a').data.features.rolls.modifiers, true)
    await game.settings.set('sending-stone', 'midiIntegration', true)
    await settle()
  }
  ok(`itemDamage and recharge offered with attacks on and the damage self-test passed${MIDI ? ', Midi-QOL integration on or off' : ''}, with modifiers; none with attacks off, rolls off, or before the self-test; a companion takes both`)
}

/* -------------------------------------------- */
/*  The sheet                                   */
/* -------------------------------------------- */

// Changed on purpose (round 0.41.0 §8.2.4): Thorin's, as Wren is the campaign's too.
const sheet = app.events.filter(e => (e.type === 'character.updated') && (e.campaign.id === 'camp-a') && (e.data.character.id === 'thorin')).at(-1).data.character.sheet
/** Every row the sheet sends that has a tableDamage, by its activity's id or its own. */
const rows = []
JSON.stringify(sheet, (key, value) => {
  if (value && (typeof value === 'object') && Object.hasOwn(value, 'tableDamage')) rows.push(value)
  return value
})
const rowOf = id => rows.find(row => (row.activity?.id === id) || (row.attackId === id) || (row.id === id))
/** Every row the sheet sends of an item, by its id, whatever it carries. */
const itemRows = id => {
  const found = []
  JSON.stringify(sheet, (key, value) => {
    if (value && (typeof value === 'object') && (value.id === id) && (typeof value.name === 'string')) found.push(value)
    return value
  })
  return found
}
{
  const sword = rowOf('ls-swing').tableDamage
  assert.deepEqual(sword.normal.rolls.map(roll => [roll.formula, roll.dice]), [['1d8 + 3', [{ faces: 8, number: 1 }]]])
  assert.deepEqual(sword.critical.rolls.map(roll => [roll.formula, roll.dice]), [['2d8 + 3', [{ faces: 8, number: 2 }]]], "a critical hit's its first die's twice")
  assert.equal(rowOf('burst-save').tableDamage.critical, null, 'a save: no critical')
  assert.ok(rowOf('burst-save').tableDamage.normal.plannable)
  assert.equal(rowOf('cure-heal').tableDamage.critical, null, 'a heal: no critical')
  assert.equal(rowOf('cure-heal').tableDamage.normal.healing, true)
  assert.ok(rowOf('smite-hit').tableDamage.critical, 'a damage activity that allows a critical hit')
  assert.equal(rowOf('zap-hit').tableDamage.critical, null, 'and one that allows none')
  for (const id of ['staff-cast', 'staff-fwd']) assert.equal(rowOf(id)?.tableDamage, null, id)
  // The unidentified blade and the summon are sent with no damage to roll at all: rows of their own,
  // none with a tableDamage, and none of their activities'.
  for (const [itemId, activityId] of [['mystery', 'mystery-cut'], ['familiar', 'ff-summon']]) {
    const own = itemRows(itemId)
    assert.ok(own.length, `${itemId}: its rows`)
    assert.ok(own.every(row => (row.tableDamage ?? null) === null), `${itemId}: none with damage`)
    assert.equal(rows.filter(row => (row.activity?.id === activityId) || (row.attackId === activityId)).length, 0, `${activityId}: no row with damage`)
  }
  assert.equal(itemRows('mystery')[0].identified, false, 'the blade unidentified')
  assert.ok(rows.some(row => (row.tableDamage === null) && (row.type === 'cast' || row.cast)), 'a Cast row has none')
  ok("tableDamage on every damaging row: a longsword's 1d8 + 3, its critical 2d8 + 3; a save's and a heal's with no critical; a damage activity's critical as it allows one; none on a Cast or a forward, an unidentified item, a summon")
}

/* -------------------------------------------- */
/*  itemDamage                                  */
/* -------------------------------------------- */

const cardTargets = card => (DND5E6 ? card.system?.targets : card.flags?.dnd5e?.targets)
{
  const before = midi.made.length
  const made = await itemDamage()
  assert.equal(made.status, 'done', JSON.stringify(made))
  const card = messageOf(made.id)
  assert.deepEqual([card.rolls[0].formula, card.rolls[0].total], ['1d8 + 3', 8])
  if (DND5E6) {
    assert.equal(card.type, 'damage')
    assert.deepEqual(card.system.targets, [], 'no targets, though the Gamemaster has one')
    assert.ok(!card.flags.dnd5e?.targets, 'and none in its flags')
  } else {
    assert.deepEqual([card.flags.dnd5e.messageType, card.flags.dnd5e.roll.type, card.flags.dnd5e.activity.id, card.flags.dnd5e.item.id], ['roll', 'damage', 'ls-swing', 'longsword'])
    assert.deepEqual(card.flags.dnd5e.targets, [], 'no targets, though the Gamemaster has one')
  }
  assert.deepEqual([card.author.id, card.whisper, card.flags['sending-stone'].request], ['alice', [], made.id], 'authored as Alice, public, the request marked')
  assert.ok(rollDamageHeard.includes('ls-swing'), 'dnd5e.rollDamage fired')
  assert.deepEqual(thorin.items.get('longsword').getFlag('dnd5e', 'last.ls-swing.damageType'), { 0: 'slashing' }, 'its last damage types kept')
  if (MIDI) assert.equal(midi.made.length, before, 'no workflow made')
  const crit = await itemDamage({ critical: true, dice: [{ faces: 8, results: [5, 6] }] })
  assert.equal(crit.status, 'done', JSON.stringify(crit))
  assert.deepEqual([messageOf(crit.id).rolls[0].formula, messageOf(crit.id).rolls[0].options.isCritical], ['2d8 + 3', true], 'critical, its dice alone doubled')
  const heal = await itemDamage({ item: 'cure', activity: 'cure-heal', dice: [{ faces: 8, results: [4] }] })
  assert.equal(heal.status, 'done', JSON.stringify(heal))
  if (DND5E6) assert.equal(messageOf(heal.id).type, 'healing')
  else assert.equal(messageOf(heal.id).flags.dnd5e.roll.type, 'healing')
  ok(`damage on its own: the longsword's 1d8 + 3 with Alice's d8, dnd5e's ${DND5E6 ? 'damage card, typed damage' : 'damage card, roll type damage, its activity and item named'}, no targets though the Gamemaster has the goblin targeted, Alice's, public, dnd5e.rollDamage fired and its types kept${MIDI ? ', no workflow made' : ''}; a critical hit's 2d8 + 3; a heal's healing`)
}
{
  const refused = async (fields, reason, error = null) => {
    const made = await itemDamage(fields)
    assert.deepEqual([made.status, made.reason, made.error], ['failed', reason, error], JSON.stringify(fields))
  }
  await refused({ item: 'burst', activity: 'burst-save', critical: true, dice: [{ faces: 6, results: [1, 2, 3, 4] }] }, 'invalid', 'critical')
  await refused({ dice: [{ faces: 6, results: [5] }] }, 'invalid', 'dice')
  await refused({ item: 'wither', activity: 'wither-hit', modifiers: { maximize: true }, dice: [{ faces: 4, results: [4] }, { faces: 6, results: [6, 6] }] }, 'invalid', 'modifiers')
  await refused({ item: 'orb', activity: 'orb-shot', types: ['acid'], dice: [{ faces: 6, results: [3, 4] }] }, 'type')
  await refused({ item: 'staff', activity: 'staff-cast' }, 'gone')
  await refused({ item: 'mystery', activity: 'mystery-cut', dice: [{ faces: 6, results: [3] }] }, 'gone')
  await refused({ use: 'some-use' }, 'invalid', 'item')
  await refused({ activity: undefined }, 'invalid', 'item')
  const offB = await send({ id: `alone-${++ids}`, actorId: 'thorin', kind: 'itemDamage', item: 'longsword', activity: 'ls-swing', ...plain, dice: [{ faces: 8, results: [5] }] }, 'camp-b')
  assert.deepEqual([offB.status, offB.reason], ['failed', 'attacks-off'])
  ok("refused: a save's critical, invalid critical; dice not the activity's, invalid dice; maximize where a die is taken away, invalid modifiers; a kind it doesn't offer, type; a Cast's activity, or an unidentified item's, gone; a use named, or no activity, invalid item; attacks off, attacks-off")
}
if (MIDI) {
  // Midi's damage roll modifiers apply, its activity's own getDamageConfig being Midi's.
  thorin.effectsMade = [{ disabled: false, isSuppressed: false, system: { changes: [{ key: 'flags.midi-qol.rollModifiers.damage.all.all', value: 'min3', priority: 20 }] } }]
  const modified = await itemDamage({ dice: [{ faces: 8, results: [1] }] })
  thorin.effectsMade = []
  assert.equal(modified.status, 'done', JSON.stringify(modified))
  assert.deepEqual([messageOf(modified.id).rolls[0].formula, messageOf(modified.id).rolls[0].total], ['1d8min3 + 3', 6], "Midi's min3 on its die")
  // A bow's attack with fire arrows, through Midi's workflow, then its damage on its own: no arrows.
  const shot = await send({ id: `atk-${++ids}`, actorId: 'thorin', kind: 'attack', item: 'bow', activity: 'bow-shot', ammunition: 'arrows', target: { combatId: 'fight', combatantId: 'cb-gob' }, ...plain, dice: [{ faces: 20, results: [15] }] })
  assert.equal(shot.status, 'done', JSON.stringify(shot))
  const before = midi.made.length
  const bowDamage = await itemDamage({ item: 'bow', activity: 'bow-shot', dice: [{ faces: 8, results: [4] }] })
  assert.equal(bowDamage.status, 'done', JSON.stringify(bowDamage))
  assert.deepEqual([messageOf(bowDamage.id).rolls.length, messageOf(bowDamage.id).rolls[0].formula], [1, '1d8 + 2'], 'no arrow damage')
  assert.equal(midi.made.length, before, 'no workflow')
  assert.deepEqual(messageOf(bowDamage.id).flags.dnd5e.targets, [])
  ok("under Midi-QOL: dnd5e's card, outside Midi's workflow, with no targets; Midi's damage roll modifiers added, as its activity's do; after a bow's attack with fire arrows, the bow's damage on its own carries none of theirs")
}
{
  const typed = await itemDamage({ typed: true })
  assert.equal(messageOf(typed.id).flags['sending-stone'].typed, true, 'marked entered by hand')
  const gm = await itemDamage({ by: 'gm' })
  assert.deepEqual([messageOf(gm.id).flags['sending-stone'].by, messageOf(gm.id).author.id], ['gm', 'alice'], "marked the Gamemaster's, authored as Alice")
  ok("typed: its card marked entered by hand; the Gamemaster's as Thorin: marked GM, authored as Alice")
}

/* -------------------------------------------- */
/*  Recharges                                   */
/* -------------------------------------------- */

{
  const breath = thorin.items.get('breath')
  const success = await rechargeOf()
  assert.deepEqual([success.status, success.outcome], ['done', 'success'], JSON.stringify(success))
  assert.equal(breath.system.uses.spent, 0, 'recharged')
  const card = messageOf(success.id)
  assert.deepEqual([card.rolls[0].formula, card.rolls[0].dice[0].results.map(r => r.result), card.whisper, card.author.id], ['1d6', [5], [], 'alice'])
  if (DND5E6) assert.equal(card.type, 'recharge')
  breath.updateSource({ 'system.uses.spent': 1 })
  const failure = await rechargeOf({ dice: [{ faces: 6, results: [3] }] })
  assert.deepEqual([failure.status, failure.outcome, breath.system.uses.spent], ['done', 'failure', 1])
  const charged = await rechargeOf({ item: 'fresh' })
  assert.deepEqual([charged.status, charged.reason], ['failed', 'charged'])
  const twin = await rechargeOf({ item: 'twin' })
  assert.deepEqual([twin.status, twin.outcome, thorin.items.get('twin').system.uses.spent], ['done', 'success', 0], 'max 2 with 1 spent rolled')
  const glare = await rechargeOf({ item: 'glare', activity: 'glare-use', dice: [{ faces: 6, results: [6] }] })
  assert.deepEqual([glare.status, glare.outcome, thorin.items.get('glare').system.activities.get('glare-use').uses.spent], ['done', 'success', 0], "an activity's own uses")
  const none = await rechargeOf({ item: 'plainUses' })
  assert.deepEqual([none.status, none.reason], ['failed', 'gone'])
  const two = await rechargeOf({ dice: [{ faces: 6, results: [5, 6] }] })
  assert.deepEqual([two.status, two.reason, two.error], ['failed', 'invalid', 'dice'])
  const spit = await rechargeOf({ actorId: 'arena-drake1', of: 'thorin', item: 'spit', dice: [{ faces: 6, results: [6] }] })
  assert.deepEqual([spit.status, spit.outcome], ['done', 'success'], JSON.stringify(spit))
  assert.deepEqual([drake1.actor.items.get('spit').system.uses.spent, drake.items.get('spit').system.uses.spent], [0, 1], "the token's creature's, not its base's")
  assert.equal(messageOf(spit.id).flags['sending-stone'].companion, 'arena-drake1')
  ok(`recharges: the breath's 5 recharges it, dnd5e's card with Alice's d6, public${DND5E6 ? ', typed recharge' : ''}; a 3 leaves it spent; one not spent, charged; two uses one spent, rolled; an activity's own uses; uses with no recharge, gone; two d6, invalid dice; a companion's on its token's creature`)
}

/* -------------------------------------------- */
/*  The card's mark (round 0.36.0 §20 item 1)   */
/* -------------------------------------------- */

// The app is told of chat from here on, so that it can say a damage card was made on its own.
settings.set('chatEvents', true)
{
  const chatEvents = id => app.events.filter(e => ['chat.message.created', 'chat.message.updated'].includes(e.type)
    && (e.campaign.id === 'camp-a') && (e.data.message?.id === id))
  /** The message as the app was last told of it, created or updated. */
  const told = id => chatEvents(id).at(-1)?.data.message
  const toldOf = async card => {
    await until(() => told(card.id), `the app told of ${card.id}`)
    await settle()
    return told(card.id)
  }
  const sword = await itemDamage()
  const heal = await itemDamage({ item: 'cure', activity: 'cure-heal', dice: [{ faces: 8, results: [4] }] })
  for (const made of [sword, heal]) {
    assert.equal(made.status, 'done', JSON.stringify(made))
    const card = messageOf(made.id)
    assert.equal(card.flags['sending-stone'].alone, true, 'the card flagged made on its own')
    assert.equal((await toldOf(card)).alone, true, 'and its message says so')
  }

  // An attack's damage, by its use, and a recharge: neither card is marked, nor its message.
  const attack = await send({ id: `atk-${++ids}`, actorId: 'thorin', kind: 'attack', item: 'longsword', activity: 'ls-swing', target: { combatId: 'fight', combatantId: 'cb-gob' }, ...plain, dice: [{ faces: 20, results: [15] }] })
  assert.equal(attack.status, 'done', JSON.stringify(attack))
  const dealt = await send({ id: `dmg-${++ids}`, actorId: 'thorin', kind: 'damage', use: attack.id, dice: [{ faces: 8, results: [4] }] })
  assert.equal(dealt.status, 'done', JSON.stringify(dealt))
  const recharged = await rechargeOf()
  assert.equal(recharged.status, 'done', JSON.stringify(recharged))
  const madeFor = id => [...messages.values()].filter(m => [m.flags?.['sending-stone']?.request, m.flags?.['sending-stone']?.use].includes(id))
  const others = [...madeFor(attack.id), ...madeFor(dealt.id), ...madeFor(recharged.id)]
  assert.ok(others.some(card => card.rolls.some(roll => roll instanceof DamageRoll)), "the attack's damage among them")
  assert.ok(others.some(card => card.flags['sending-stone'].request === recharged.id), "and the recharge's card")
  for (const card of others) {
    assert.ok(!Object.hasOwn(card.flags['sending-stone'], 'alone'), `${card.id}: no flag`)
    assert.ok(!Object.hasOwn(await toldOf(card), 'alone'), `${card.id}: nor in its message`)
  }

  // Only the module's own flag, true, says so.
  const odd = await ChatMessage.create({ speaker: { actor: 'thorin', alias: 'Thorin' }, content: 'Mine', flags: { 'sending-stone': { alone: 'true' } } })
  assert.ok(!Object.hasOwn(await toldOf(odd), 'alone'), 'a flag that is not true says nothing')

  // To every listener: one that reads no companions is told it too.
  const { serializeMessage } = await import(`${MODULE}/scripts/chat-data.mjs`)
  const unread = { ...getCampaigns().find(({ id }) => id === 'camp-a'), id: 'camp-none' }
  assert.equal(serializeMessage(messageOf(sword.id), unread).companion, undefined, 'a listener reading no companions')
  assert.equal(serializeMessage(messageOf(sword.id), unread).alone, true, 'is told it too')
  ok(`the card damage on its own makes is flagged alone, a heal's too, and the app is told it in its chat message, as a listener that reads no companions is; ${MIDI ? "Midi's card of an attack and its damage" : "an attack's damage, made on its use,"} and a recharge's card are neither, nor a message flagged "true"`)
}

/* -------------------------------------------- */
/*  Rolled from its card first (module 0.64.0)  */
/* -------------------------------------------- */

// Item 214: the damage or healing a use left for the app to roll, rolled from the use's card in
// Foundry before the app asks for it. dnd5e's own buildPost finds the card by where the click was.
{
  const activity = (item, id) => thorin.items.get(item).system.activities.get(id)
  const swing = activity('longsword', 'ls-swing')
  const cardOf = use => [...messages.values()].find(m => m.flags?.['sending-stone']?.use === use.id)
  /** A click in a card, on one of its buttons or on a link. */
  const clickIn = card => ({ event: { target: { closest: () => ({ dataset: { messageId: card.id } }) } } })
  const use = async command => {
    const made = await send({ id: `use-${++ids}`, actorId: 'thorin', ...command })
    assert.equal(made.status, 'done', JSON.stringify(made))
    return made
  }
  const hit = () => use({ kind: 'attack', item: 'longsword', activity: 'ls-swing', target: { combatId: 'fight', combatantId: 'cb-gob' }, ...plain, dice: [{ faces: 20, results: [15] }] })
  /** What comes of a use's damage or healing as the app asks for it: done, or why not. */
  const asked = async ({ id }) => {
    const made = await send({ id: `dmg-${++ids}`, actorId: 'thorin', kind: 'damage', use: id, dice: [{ faces: 8, results: [4] }] })
    return made.reason ?? made.status
  }
  const struck = await hit()
  const card = cardOf(struck)
  if (MIDI) {
    // Midi's card rolls it into the workflow that waited for it, which then waits no more.
    const workflow = MidiQOL.Workflow.getWorkflow(card.uuid)
    await workflow.activity.rollDamage({ workflow, midiOptions: { fastForwardDamage: true, workflowOptions: workflow.workflowOptions } }, { configure: false }, { create: false })
    assert.equal(await asked(struck), 'not-waiting')
    assert.equal(card.rolls.filter(roll => roll instanceof DamageRoll).length, 1, 'rolled once at the table')
  } else {
    const rolled = () => [...messages.values()].filter(m => ((m.system?.origin ?? m.flags?.dnd5e?.originatingMessage) === card.id)
      && m.rolls.some(roll => roll instanceof DamageRoll))
    // By the Gamemaster, whose rolls here are private: that hit's damage all the same.
    await swing.rollDamage(clickIn(card), { configure: false })
    assert.deepEqual(rolled().map(m => m.whisper), [['gm']])
    assert.equal(await asked(struck), 'not-waiting')
    assert.equal(rolled().length, 1, 'rolled once at the table')
    const cured = await use({ kind: 'use', item: 'cure', activity: 'cure-heal', targets: [], slot: null })
    await activity('cure', 'cure-heal').rollDamage(clickIn(cardOf(cured)), { configure: false })
    assert.equal(await asked(cured), 'not-waiting', 'a heal')
    // Deleted from the chat since, it's the app's to roll again.
    await rolled()[0].delete()
    assert.equal(await asked(struck), 'done')
    // Another activity's isn't it, as a link in the card rolls.
    const linked = await hit()
    await activity('smite', 'smite-hit').rollDamage(clickIn(cardOf(linked)), { configure: false })
    assert.equal(await asked(linked), 'done')
    // Nor is one rolled after another attack from the card, by when each was made, whatever order
    // the log holds them in. dnd5e 6's attack is typed; the one ported here writes dnd5e 5's flags.
    const again = await hit()
    const [ray] = await swing.rollAttack(clickIn(cardOf(again)), { configure: false }, DND5E6 ? { data: { type: 'attack' } } : {})
    await swing.rollDamage(clickIn(cardOf(again)), { configure: false })
    ray.parent.timestamp -= 1000
    messages.delete(ray.parent.id)
    messages.set(ray.parent.id, ray.parent)
    assert.equal(await asked(again), 'done')
    // Rolled before another attack from the card, it's this hit's all the same.
    const first = await hit()
    await swing.rollDamage(clickIn(cardOf(first)), { configure: false })
    await swing.rollAttack(clickIn(cardOf(first)), { configure: false }, DND5E6 ? { data: { type: 'attack' } } : {})
    assert.equal(await asked(first), 'not-waiting')
    // dnd5e 6's Damage button finds a card's attack, and so a critical hit's dice, by this alone.
    if (DND5E6) assert.equal(messageOf(struck.id).system.origin, card.id, "the app's attack names its card")
  }
  ok(`a use's damage rolled from its card in Foundry before the app asks for it: refused, not-waiting, rolled once${MIDI ? ", into Midi's workflow" : `, the Gamemaster's private roll too, a heal's, and one with another attack from the card after it; made once that roll is deleted, after another activity's by a link in the card, and after another attack from it and its damage${DND5E6 ? '; an attack names its card in system.origin' : ''}`}`)
}

/* -------------------------------------------- */
/*  Choices (module 0.41.0)                     */
/* -------------------------------------------- */

// Round 0.41.0 §8.2.2, with round.v1.md's weapon cases 6-8: damage on its own at a level, in a mode,
// with ammunition, and spending what it uses, for an app that answered `aloneChoices: 1`.
const { characterSheet } = await import(`${MODULE}/scripts/sheet.mjs`)
const { slimSheet } = await import(`${MODULE}/scripts/sheet-slim.mjs`)
const { expandSheet } = await import('./slim-expand.mjs')
const { send: post } = await import(`${MODULE}/scripts/transport.mjs`)
const { aloneTermsChanged } = await import(`${MODULE}/scripts/character-sync.mjs`)
const { readsLevel } = await import(`${MODULE}/scripts/sheet-links.mjs`)
/** Every row of a sheet that has a tableDamage. */
const rowsIn = whole => {
  const found = []
  JSON.stringify(whole, (key, value) => {
    if (value && (typeof value === 'object') && Object.hasOwn(value, 'tableDamage')) found.push(value)
    return value
  })
  return found
}
const rowIn = (whole, id) => rowsIn(whole).find(row => (row.activity?.id === id) || (row.attackId === id) || (row.id === id))
const formulasOf = plan => plan?.rolls.map(roll => roll.formula) ?? null
const sheetOf = (actor = thorin) => characterSheet(actor, undefined, { aloneChoices: true })
const sentSheet = (id = 'thorin') => app.events.filter(e => (e.type === 'character.updated') && (e.campaign.id === 'camp-a') && (e.data.character.id === id)).at(-1)?.data.character.sheet
const slotOf = (actor, key) => actor.system.spells[key].value
const setSlot = (actor, key, value) => { actor.system.spells[key].value = value }
const aloneOf = fields => send({ id: `alone-${++ids}`, actorId: 'thorin', kind: 'itemDamage', ...plain, ...fields })
const hands = fields => aloneOf({ item: 'hands', activity: 'hands-save', ...fields })
const rebuke = fields => send({ id: `alone-${++ids}`, actorId: 'wren', kind: 'itemDamage', item: 'rebuke', activity: 'rebuke-save', ...plain, ...fields })
const d = (faces, ...results) => ({ faces, results })
const FOUR = [d(6, 3, 5, 2, 6)]
const THREE = [d(6, 3, 5, 2)]
const usageCards = since => [...messages.values()].slice(since).filter(m => (m.type === 'usage') || (m.flags?.dnd5e?.messageType === 'usage'))
const failedAs = (made, reason, error = null) => assert.deepEqual([made.status, made.reason, made.error], ['failed', reason, error], JSON.stringify(made))
const doneOf = made => { assert.equal(made.status, 'done', JSON.stringify(made)); return messageOf(made.id) }
const chosenOf = card => card.flags['sending-stone'].chosen
/** The potions as they were made: two, their use unspent. */
const POTION = thorin.items.get('potion').toObject()
const restorePotion = () => thorin.items.set('potion', new Item5e(thorin, foundry.utils.deepClone(POTION)))

{
  // 1. The hello.
  const rolls = helloOf('camp-a').data.features.rolls
  assert.equal(rolls.aloneChoices, true, 'aloneChoices where itemDamage is offered')
  const keys = Object.keys(rolls)
  assert.equal(keys[keys.indexOf('midiPrompts') + 1], 'aloneChoices', 'right after midiPrompts')
  assert.equal(keys[keys.indexOf('aloneChoices') + 1], 'companionPrompts', 'companionPrompts after it')
  assert.equal(helloOf('camp-b').data.features.rolls.aloneChoices, false, 'not with attacks off')
  assert.equal(helloOf('camp-c').data.features.rolls.aloneChoices, false, 'nor with rolls off, in the off object')
  const [ashlands] = getCampaigns()
  const was = diceStatus.attacks
  diceStatus.attacks = false
  assert.equal(rollFeatures(ashlands).aloneChoices, false, 'nor before the damage self-test passes')
  diceStatus.attacks = was
  ok('the hello: features.rolls.aloneChoices true where itemDamage is offered, right after midiPrompts, companionPrompts after it; false with attacks off, rolls off and before the self-test')
}

// A ranged weapon's damage bonus, which a thrown weapon gets, as dnd5e's thrown mode makes it a ranged attack.
thorin.system.bonuses.rwak.damage = '1'
{
  // 2. The sheet.
  const full = sheetOf()
  const plan = id => rowIn(full, id).tableDamage
  const hands41 = plan('hands-save')
  assert.deepEqual(hands41.choices.map(each => [Object.keys(each), each.level, formulasOf(each.normal), each.critical]),
    [[['level', 'normal', 'critical'], 2, ['4d6'], null]], 'Burning Hands at 2nd: 4d6')
  assert.deepEqual(hands41.spends, ['slot'])
  assert.deepEqual([plan('potion-heal').choices, plan('potion-heal').spends], [[], ['uses']], 'the potion: its uses')
  assert.deepEqual([plan('ls-swing').choices, plan('ls-swing').spends], [[], []], 'the longsword: nothing')
  assert.deepEqual([plan('grip-hit').choices, plan('grip-hit').spends], [[], ['slot']], 'Grip: no level that changes it')
  assert.deepEqual([plan('scroll-save').choices, plan('scroll-save').spends, formulasOf(plan('scroll-save').normal)], [[], ['uses'], ['5d6']], 'the scroll: a fixed level, 5d6')
  // Module 0.62.0: its row's damage 5d6 of fire too, as dnd5e labels a scroll written at the 3rd by
  // its scaling, 2, which the stand-in follows.
  assert.deepEqual(rowIn(full, 'scroll-save').damage, [{ formula: '5d6', type: 'Fire', healing: false }], "the scroll's row: 5d6 of fire, labelled at its scaling")
  const lance = plan('lance-hit')
  assert.deepEqual(lance.choices.map(each => [each.level, each.normal.rolls.map(roll => roll.dice)]), [[2, [[{ faces: 8, number: 2 }]]]], "Ember Lance at 2nd, its level read: two d8")
  assert.deepEqual([plan('cry-hit').choices, plan('cry-hit').spends], [[], ['uses']], 'Battle Cry: its uses')
  const axe = plan('axe-swing')
  assert.deepEqual(axe.choices.map(each => [Object.keys(each), each.attackMode, formulasOf(each.normal), formulasOf(each.critical)]),
    [[['attackMode', 'normal', 'critical'], 'twoHanded', ['1d10 + 3'], ['2d10 + 3']]], 'the Battleaxe two-handed; one-handed, the same as its own, left out')
  assert.deepEqual(axe.spends, [])
  const dagger = plan('dagger-stab')
  assert.deepEqual(dagger.choices.map(each => [each.attackMode, formulasOf(each.normal)]),
    [['offhand', ['1d4']], ['thrown', ['1d4 + 3 + 1']], ['thrown-offhand', ['1d4 + 1']]], 'the Dagger off-hand, thrown (a ranged attack\'s bonus), thrown off-hand')
  assert.deepEqual(dagger.spends, ['thrown'])
  assert.deepEqual(plan('boomerang-stab').spends, [], 'a returning dagger spends nothing thrown')
  const bow = plan('bow-shot')
  assert.deepEqual(bow.choices.map(each => [Object.keys(each), each.ammunition, formulasOf(each.normal)]),
    [[['ammunition', 'normal', 'critical'], 'arrows', ['1d8 + 2 + 1', '1d4']]], 'the Longbow (and a ranged attack\'s bonus) with Arrows of Fire; plain and returning arrows, the same as its own, left out')
  assert.deepEqual(bow.spends, ['ammunition'])
  const wren41 = rowIn(sheetOf(wren), 'rebuke-save').tableDamage
  assert.deepEqual([wren41.choices.map(each => [each.level, formulasOf(each.normal)]), wren41.spends], [[[3, ['4d10']]], ['slot']], "Wren's Hellish Rebuke at her pact slot's 3rd: 4d10")
  // Slim sheets keep both keys, and come back whole.
  const slim = slimSheet(full)
  assert.ok(rowsIn(slim).some(row => row.tableDamage?.choices?.length && row.tableDamage?.spends), 'the slim sheet keeps choices and spends')
  // Each choice in it with only what it doesn't hold alike with its row's own plan (PROTOCOL, "Slim
  // sheets"): Burning Hands at 2nd its formula and dice; the Longbow with Arrows of Fire its second
  // roll, the fire, whole, its first the row's own.
  assert.deepEqual(rowIn(slim, 'hands-save').tableDamage.choices, [{ level: 2, normal: { rolls: [{ formula: '4d6', dice: [{ faces: 6, number: 4 }] }] } }], 'Burning Hands at 2nd: its formula and dice')
  assert.deepEqual(rowIn(slim, 'bow-shot').tableDamage.choices.map(each => [each.normal.rolls, each.critical.rolls.length]),
    [[[{}, rowIn(full, 'bow-shot').tableDamage.choices[0].normal.rolls[1]], 2]], 'the Longbow with Arrows of Fire: the fire alone')
  assert.deepEqual(expandSheet(JSON.parse(JSON.stringify(slim))), JSON.parse(JSON.stringify(full)), 'and expands back to the full sheet, as posted')
  // The gate: an app that answers no aloneChoices is sent 0.40.0's tableDamage, byte for byte; one
  // whose answer rises to 1 is sent the sheets again, with the keys.
  assert.ok(rowIn(sentSheet(), 'hands-save').tableDamage.choices, 'the sheet the app was sent carries them')
  const campaign = getCampaigns().find(({ id }) => id === 'camp-a')
  let from = app.events.length
  app.features = { commands: true, companions: 1 }
  post('bridge.heartbeat', {}, campaign, { sequenced: false })
  await until(() => app.events.slice(from).some(e => (e.type === 'character.updated') && (e.data.character.id === 'thorin')), 'the sheet sent again without them')
  await settle()
  assert.ok(rowsIn(sentSheet()).every(row => (row.tableDamage === null) || isDeepStrictEqual(Object.keys(row.tableDamage), ['normal', 'critical'])),
    'every tableDamage {normal, critical} alone')
  assert.ok(rowsIn(sentSheet('wren')).every(row => (row.tableDamage === null) || isDeepStrictEqual(Object.keys(row.tableDamage), ['normal', 'critical'])), "Wren's too")
  from = app.events.length
  app.features = { commands: true, companions: 1, aloneChoices: 1 }
  post('bridge.heartbeat', {}, campaign, { sequenced: false })
  await until(() => app.events.slice(from).some(e => (e.type === 'character.updated') && (e.data.character.id === 'thorin')), 'the sheet sent again with them')
  await settle()
  assert.deepEqual(rowIn(sentSheet(), 'hands-save').tableDamage.spends, ['slot'], 'the answer risen to 1: sent again with the keys')
  ok("the sheet, to an app that answered aloneChoices 1: Burning Hands' choices [{level 2, 4d6}] and spends [slot]; the potion's uses; the longsword nothing; Grip [slot] with no level entry; the scroll at its fixed 5d6, [uses], and since module 0.62.0 its row's damage 5d6 of fire; Ember Lance's two d8 at 2nd; Battle Cry's uses; the Battleaxe two-handed alone, 1d10 + 3; the Dagger off-hand (1d4), thrown (1d4 + 3 + 1) and thrown off-hand, [thrown]; a returning dagger nothing; the Longbow with Arrows of Fire, [ammunition]; Wren's pact Hellish Rebuke at 3rd, 4d10; the slim sheet keeps both, each choice with only what isn't its row's own (Burning Hands' formula and dice, the Longbow's fire), and expands back; an app that answers none is sent {normal, critical} alone, the sheets sent again as the answer changes")
}
{
  // 2, the size: a level-20 wizard's full sheet, with the keys and without.
  const mage = new Actor5e({ id: 'mage', name: 'Mage', owners: [], mods: { int: 5 } })
  const levels = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 1, 2]
  equip(mage, {
    spells: Object.fromEntries([4, 3, 3, 3, 3, 2, 2, 1, 1].map((max, index) => [`spell${index + 1}`, { value: max, max, level: index + 1 }])),
    items: levels.map((level, n) => ({ id: `spell-${n}`, name: `Spell ${n}`, type: 'spell', system: { level, method: 'spell', properties: [] },
      activities: [{ id: `spell-${n}-save`, type: 'save', save: ['dex'], dc: 19, damage: [{ number: 2 + (n % 4), denomination: [6, 8, 10][n % 3], types: [TYPES[n % TYPES.length]], scaling: 1 }] }] })),
  })
  const plainSheet = JSON.stringify(characterSheet(mage))
  const keyed = JSON.stringify(characterSheet(mage, undefined, { aloneChoices: true }))
  const added = keyed.length - plainSheet.length
  // Printed for the record: a stand-in's sheet is far smaller than dnd5e's own, so only what's added
  // is held to a bound here.
  console.log(`the level-20 wizard's sheet: ${plainSheet.length} bytes without the keys, ${keyed.length} with (${added} added, ${(100 * added / plainSheet.length).toFixed(1)}% of the stand-in's)`)
  assert.ok(added <= 64 * 1024, 'at most 64 KB added')
  ok("the size of a level-20 wizard's full sheet with twenty damaging spells, with and without the keys, printed: at most 64 KB added")

  // And what's posted, slim: a wizard with a spellbook of 150 spells, as each of the nine of the app's
  // sync suite (e2e/sync-e2e.mjs) has, a third spell attacks and a third saves, cantrips to 5th level,
  // each a die more a level, with slots from 1st to 5th: 175 choices, 50 of them with a critical hit's
  // plan. Each choice's plan goes with only what it doesn't hold alike with the row's own, so that the
  // keys add at most 26,000 bytes to what's posted, which keeps each of the nine's posts, of 73,055
  // bytes without them, under the 100,000 bytes that suite holds them to.
  const scholar = new Actor5e({ id: 'scholar', name: 'Scholar', owners: [], mods: { int: 4 } })
  equip(scholar, {
    spells: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(level => [`spell${level}`, { value: (level <= 5) ? 2 : 0, max: (level <= 5) ? 3 : 0, level }])),
    items: Array.from({ length: 150 }, (_, n) => {
      const damage = [{ number: 1 + (n % 4), denomination: [4, 6, 8, 10][n % 4], types: [TYPES[n % TYPES.length]], scaling: 1 }]
      const activity = [
        { id: `book-${n}-hit`, type: 'attack', ability: 'int', damage },
        { id: `book-${n}-save`, type: 'save', affects: 'creature', count: 1, save: ['dex'], dc: 15, damage },
        { id: `book-${n}-use`, type: 'utility', affects: 'ally', count: 1 + (n % 3), range: '60' },
      ][n % 3]
      return {
        id: `book-${n}`, name: `Book Spell ${n}`, type: 'spell',
        system: {
          level: n % 6, school: 'evo', method: 'spell', prepared: 1, canPrepare: true, properties: ['vocal', 'somatic'], duration: { units: 'inst' },
          description: { value: `<p>Book Spell ${n}, the ${n + 1}th of the Scholar's book.</p>` },
        },
        activities: [activity],
      }
    }),
  })
  const plainSlim = JSON.stringify(slimSheet(characterSheet(scholar)))
  const keyedFull = characterSheet(scholar, undefined, { aloneChoices: true })
  const posted = JSON.stringify(slimSheet(keyedFull))
  const more = posted.length - plainSlim.length
  console.log(`the spellbook wizard's slim sheet: ${plainSlim.length} bytes without the keys, ${posted.length} with (${more} added, ${(100 * more / plainSlim.length).toFixed(1)}%)`)
  const choices = rowsIn(keyedFull).flatMap(row => row.tableDamage?.choices ?? [])
  assert.deepEqual([choices.length, choices.filter(each => each.critical).length], [25 * 4 + 25 * 2 + 25, 50], 'each level above each spell\'s own')
  assert.ok(more <= 26_000, 'at most 26,000 bytes more posted')
  assert.deepEqual(expandSheet(JSON.parse(posted)), JSON.parse(JSON.stringify(keyedFull)), 'and it comes back whole')
  ok("what's posted: the slim sheet of a wizard with 150 spells, 100 of them damaging, slots 1st to 5th, with and without the keys, printed: its 175 choices add at most 26,000 bytes, and it comes back whole")
}
{
  // 2, past MOST_ALONE_CHOICES: a crossbow with seventy kinds of bolt, each its own damage.
  const quartermaster = new Actor5e({ id: 'quartermaster', name: 'Quartermaster', owners: [], mods: { dex: 2 } })
  equip(quartermaster, {
    items: [
      weapon('crossbow', 'Heavy Crossbow', { id: 'crossbow-shot', ability: 'dex', actionType: 'rwak', damage: [{ number: 1, denomination: 10, bonus: '@mod', types: ['piercing'] }] }, { properties: ['amm'], attackType: 'ranged' }),
      ...Array.from({ length: 70 }, (_, n) => ({ id: `bolt-${n}`, name: `Bolt ${String(n).padStart(2, '0')}`, type: 'consumable',
        system: { type: { value: 'ammo' }, quantity: 5, properties: [], damage: { base: { number: 1, denomination: 4, types: [TYPES[n % TYPES.length]] } } }, activities: [] })),
    ],
  })
  const crossbow = rowIn(characterSheet(quartermaster, undefined, { aloneChoices: true }), 'crossbow-shot').tableDamage
  assert.deepEqual([crossbow.choices, crossbow.spends, formulasOf(crossbow.normal)], [undefined, ['ammunition'], ['1d10 + 2']], 'no choices past 64, its own plan and what it spends kept')
  ok('a row past MOST_ALONE_CHOICES, a crossbow with seventy bolts each its own damage: no choices, its own plan and spends kept')
}
{
  // 2, what dnd5e can't work out (round 0.41.0 §2.2.3): its usage configuration throwing for Burning
  // Hands, as a module's wrapper or odd item data can make it, leaves that row's choices and spends
  // out, its own plan kept, every other row whole, and the sheet sent to the app all the same.
  const activity = thorin.items.get('hands').system.activities.get('hands-save')
  assert.ok(!Object.hasOwn(activity, '_prepareUsageConfig'), "dnd5e's own, on its class")
  activity._prepareUsageConfig = () => { throw new Error('a wrapper broke') }
  const errors = []
  const logged = console.error
  console.error = (...args) => errors.push(args.map(String).join(' '))
  try {
    const built = sheetOf()
    const hands41 = rowIn(built, 'hands-save').tableDamage
    assert.deepEqual([Object.keys(hands41), formulasOf(hands41.normal)], [['normal', 'critical'], ['3d6']], 'Burning Hands: its own plan alone')
    assert.deepEqual(rowIn(built, 'cry-hit').tableDamage.spends, ['uses'], "Battle Cry's kept")
    const from = app.events.length
    aloneTermsChanged('camp-a')
    await until(() => app.events.slice(from).some(e => (e.type === 'character.updated') && (e.data.character.id === 'thorin')), "Thorin's sheet sent again")
    await settle()
    assert.ok(sentSheet(), 'a sheet, not null')
    assert.deepEqual(Object.keys(rowIn(sentSheet(), 'hands-save').tableDamage), ['normal', 'critical'], 'sent with its own plan alone')
  } finally {
    console.error = logged
    delete activity._prepareUsageConfig
  }
  assert.deepEqual(errors, [], 'nothing logged')
  const from = app.events.length
  aloneTermsChanged('camp-a')
  await until(() => app.events.slice(from).some(e => (e.type === 'character.updated') && (e.data.character.id === 'thorin')), "Thorin's sheet whole again")
  await settle()
  assert.deepEqual(rowIn(sentSheet(), 'hands-save').tableDamage.spends, ['slot'], 'once it works again, sent with its keys')
  ok("dnd5e's usage configuration throwing for Burning Hands: its row keeps {normal, critical} alone, choices and spends left out, the rest of the sheet whole, Thorin's sheet sent all the same, nothing logged; whole again once it works")
}

{
  // 3. A level.
  let made = await hands({ slot: 'spell2', dice: FOUR })
  let card = doneOf(made)
  assert.deepEqual([card.rolls[0].formula, cardTargets(card), card.flags['sending-stone'].alone], ['4d6', [], true], "dnd5e's card, 4d6, no targets, on its own")
  assert.equal(card.flavor, 'Burning Hands - Damage Roll · 2nd Level · nothing spent')
  assert.deepEqual(chosenOf(card), { level: 2, consume: false })
  assert.deepEqual([slotOf(thorin, 'spell2'), made.alone], [1, undefined], 'nothing spent, no alone in the result')
  failedAs(await hands({ slot: 'spell2', dice: THREE }), 'invalid', 'dice')
  made = await hands({ slot: 'spell1', dice: THREE })
  card = doneOf(made)
  assert.deepEqual([card.rolls[0].formula, card.flavor], ['3d6', 'Burning Hands - Damage Roll · 1st Level · nothing spent'], "the spell's own level, its base")
  ok("a level: Burning Hands at 2nd with 4d6, dnd5e's card 4d6 with no targets, its flavor \"· 2nd Level · nothing spent\", chosen {level 2, consume false}, nothing spent; the base dice at 2nd invalid dice; at 1st, the base")

  // 4. Spending a slot.
  const since = messages.size
  made = await hands({ slot: 'spell2', consume: true, dice: FOUR })
  card = doneOf(made)
  assert.deepEqual([slotOf(thorin, 'spell2'), made.alone, usageCards(since).length], [0, { spent: ['slot'] }, 0], 'its slot spent, no usage card')
  assert.equal(card.flavor, 'Burning Hands - Damage Roll · 2nd Level · spell slot spent')
  assert.deepEqual(chosenOf(card), { level: 2, consume: true, spent: ['slot'] })
  const before = messages.size
  made = await hands({ slot: 'spell2', consume: true, dice: FOUR })
  assert.deepEqual([made.status, made.reason], ['failed', 'consume'])
  assert.ok(String(made.error).includes('SpellCastNoSlots'), "dnd5e's own message")
  assert.equal(messages.size, before, 'nothing rolled')
  card = doneOf(await hands({ slot: 'spell2', dice: FOUR }))
  assert.equal(slotOf(thorin, 'spell2'), 0)
  ok('spending a slot: Burning Hands at 2nd with consume, 2nd-level slots 1 → 0, alone {spent: [slot]}, no usage card, the flavor ending "· spell slot spent"; again "consume" with dnd5e\'s message, nothing rolled; without consume, rolled, nothing spent')

  // 5. Pact magic.
  const TEN4 = [d(10, 1, 2, 3, 4)]
  const TEN2 = [d(10, 5, 6)]
  made = await rebuke({ slot: 'pact', consume: true, dice: TEN4 })
  card = doneOf(made)
  assert.deepEqual([slotOf(wren, 'pact'), made.alone, card.rolls[0].formula, chosenOf(card).level], [0, { spent: ['slot'] }, '4d10', 3], 'its pact slot, 4d10 at 3rd')
  setSlot(wren, 'pact', 1)
  made = await rebuke({ consume: true, dice: TEN4 })
  card = doneOf(made)
  assert.deepEqual([slotOf(wren, 'pact'), card.rolls[0].formula, chosenOf(card).level], [0, '4d10', 3], 'no slot named: the default slot, scaled and spent')
  setSlot(wren, 'pact', 1)
  failedAs(await rebuke({ consume: true, dice: TEN2 }), 'invalid', 'dice')
  made = await rebuke({ dice: TEN2 })
  card = doneOf(made)
  assert.deepEqual([slotOf(wren, 'pact'), card.rolls[0].formula, card.flavor, made.alone], [1, '2d10', 'Hellish Rebuke - Damage Roll · nothing spent', undefined], "an older app's request: its own level, nothing spent")
  ok("pact magic: Wren's Hellish Rebuke at her pact slot with consume, 4d10, the slot spent; no slot named with consume, the default slot's level and spend; then the base 2d10 invalid dice; neither field, 2d10 at its own level, nothing spent")
}
{
  // 6. Concentration.
  const grip = fields => aloneOf({ item: 'grip', activity: 'grip-hit', dice: [d(6, 4)], ...fields })
  const effects = () => [...thorin.concentration.effects.values()]
  setSlot(thorin, 'spell2', 1)
  let made = await grip({ consume: true })
  let card = doneOf(made)
  assert.deepEqual([effects().map(effect => effect.flags.dnd5e.item.data), made.alone], [['grip-hit'], { spent: ['slot'], concentrating: true }], "Grip's concentration begun")
  assert.equal(card.flavor, 'Grip - Damage Roll · 2nd Level · spell slot spent · concentrating')
  assert.deepEqual(chosenOf(card), { level: 2, consume: true, spent: ['slot'], concentrating: true })
  for (const effect of effects()) await thorin.endConcentration(effect.id)
  const other = await thorin.beginConcentrating(thorin.items.get('hands').system.activities.get('hands-save'))
  setSlot(thorin, 'spell2', 1)
  made = await grip({ consume: true })
  doneOf(made)
  assert.deepEqual(effects().map(effect => effect.flags.dnd5e.item.data), ['grip-hit'], 'at the limit: the other ended, Grip\'s begun')
  assert.ok(!effects().includes(other))
  for (const effect of effects()) await thorin.endConcentration(effect.id)
  setSlot(thorin, 'spell2', 1)
  made = await grip({})
  doneOf(made)
  assert.deepEqual([effects().length, slotOf(thorin, 'spell2')], [0, 1], 'without consume: none begun')
  ok('concentration: Grip with consume begins it, alone {spent: [slot], concentrating: true}, the flavor ending "· concentrating"; at the limit the other one ended and Grip\'s begun, as dnd5e\'s use; without consume none')
}
if (MIDI) {
  // 13. Midi-QOL's Bonus Actions and reactions, where it enforces them, in a fight.
  assert.equal(thorin.inCombat, true, 'Thorin in the fight the Gamemaster has up')
  const potion = fields => aloneOf({ item: 'potion', activity: 'potion-heal', dice: [d(4, 2, 3)], ...fields })
  midi.settings.enforceBonusActions = 'all'
  midi.usedBonus.add('thorin')
  const before = messages.size
  failedAs(await potion({ consume: true }), 'bonus-action')
  assert.equal(messages.size, before, 'nothing rolled')
  let marks = midi.bonusMarks.length
  doneOf(await potion({}))
  assert.equal(midi.bonusMarks.length, marks, 'without consume: neither checked nor marked')
  midi.usedBonus.delete('thorin')
  doneOf(await potion({ consume: true }))
  assert.deepEqual(midi.bonusMarks.slice(marks), ['thorin'], 'with consume: marked')
  midi.settings.enforceReactions = 'all'
  combatant(fight, 'cb-wren', wren)
  midi.usedReaction.add('wren')
  failedAs(await rebuke({ slot: 'pact', consume: true, dice: [d(10, 1, 2, 3, 4)] }), 'reaction')
  midi.usedReaction.delete('wren')
  doneOf(await rebuke({ slot: 'pact', consume: true, dice: [d(10, 1, 2, 3, 4)] }))
  assert.deepEqual(midi.reactionMarks, ['wren'], 'its reaction marked')
  setSlot(wren, 'pact', 1)
  fight.combatants.delete('cb-wren')
  const inCombat = Object.getOwnPropertyDescriptor(thorin, 'inCombat')
  Object.defineProperty(thorin, 'inCombat', { configurable: true, value: false })
  midi.usedBonus.add('thorin')
  marks = midi.bonusMarks.length
  doneOf(await potion({ consume: true }))
  assert.equal(midi.bonusMarks.length, marks, 'out of a fight: neither checked nor marked')
  Object.defineProperty(thorin, 'inCombat', inCombat)

  // 13b. Since module 0.53.0, in an encounter the Gamemaster doesn't have up, on the ridge, begun and
  // its scene's chosen one, with none up: checked as in the encounter up, marked by the module, and the
  // mark taken off as Thorin's next turn there begins.
  restorePotion()
  const viewed = game.combat
  const ridge = combat('ridge')
  combatant(ridge, 'cb-ridge', thorin)
  Object.assign(ridge, { started: true, round: 1, turn: 0 })
  game.combat = null
  try {
    assert.equal(thorin.inCombat, false, "Thorin in no fight the Gamemaster has up, by core's reading")
    midi.usedBonus.add('thorin')
    const ridgeBefore = messages.size
    failedAs(await potion({ consume: true }), 'bonus-action')
    assert.equal(messages.size, ridgeBefore, 'on the ridge, his Bonus Action used: nothing rolled')
    midi.usedBonus.delete('thorin')
    marks = midi.bonusMarks.length
    doneOf(await potion({ consume: true }))
    assert.deepEqual(midi.bonusMarks.slice(marks), ['thorin'], 'on the ridge, unused: marked by the module')
    const removals = midi.bonusRemovals.length
    ridge.round = 2
    await Hooks.callAll('combatTurnChange', ridge, { round: 1, turn: 0, combatantId: 'cb-other' }, { round: 2, turn: 0, combatantId: 'cb-ridge' })
    assert.deepEqual([midi.bonusRemovals.slice(removals), midi.usedBonus.has('thorin')], [['thorin'], false], 'taken off as his turn there begins')
    // Wren's Hellish Rebuke on the ridge, a reaction: refused while hers is used; unused, rolled and
    // marked by the module; the mark taken off as her turn there begins.
    combatant(ridge, 'cb-ridge-wren', wren)
    assert.equal(wren.inCombat, false, "Wren in no fight the Gamemaster has up, by core's reading")
    midi.usedReaction.add('wren')
    failedAs(await rebuke({ slot: 'pact', consume: true, dice: [d(10, 1, 2, 3, 4)] }), 'reaction')
    midi.usedReaction.delete('wren')
    setSlot(wren, 'pact', 1)
    const reactions = midi.reactionMarks.length
    doneOf(await rebuke({ slot: 'pact', consume: true, dice: [d(10, 1, 2, 3, 4)] }))
    setSlot(wren, 'pact', 1)
    assert.deepEqual(midi.reactionMarks.slice(reactions), ['wren'], 'on the ridge, her reaction unused: marked by the module')
    const reactionsOff = midi.reactionRemovals.length
    ridge.turn = 1
    await Hooks.callAll('combatTurnChange', ridge, { round: 2, turn: 0, combatantId: 'cb-ridge' }, { round: 2, turn: 1, combatantId: 'cb-ridge-wren' })
    assert.deepEqual([midi.reactionRemovals.slice(reactionsOff), midi.usedReaction.has('wren')], [['wren'], false], 'taken off as her turn there begins')
    // Midi allowing Thorin two Bonus Actions a round and Wren two reactions (its bonusActionsMax and
    // reactionsMax): one used on the ridge is marked, though not used up, and taken off all the same
    // as the creature's next turn there begins, so that its next round has both.
    thorin.flags['midi-qol'] = { actions: { bonusActionsMax: 2 } }
    wren.flags['midi-qol'] = { actions: { reactionsMax: 2 } }
    try {
      const counts = () => [thorin.flags['midi-qol'].actions.bonusActionsUsed ?? 0, wren.flags['midi-qol'].actions.reactionsUsed ?? 0]
      restorePotion()
      doneOf(await potion({ consume: true }))
      doneOf(await rebuke({ slot: 'pact', consume: true, dice: [d(10, 1, 2, 3, 4)] }))
      setSlot(wren, 'pact', 1)
      assert.deepEqual([counts(), MidiQOL.hasUsedBonusAction(thorin), MidiQOL.hasUsedReaction(wren)], [[1, 1], false, false], 'one of two used each, neither used up')
      const offs = [midi.bonusRemovals.length, midi.reactionRemovals.length]
      ridge.round = 3
      ridge.turn = 0
      await Hooks.callAll('combatTurnChange', ridge, { round: 2, turn: 1, combatantId: 'cb-ridge-wren' }, { round: 3, turn: 0, combatantId: 'cb-ridge' })
      ridge.turn = 1
      await Hooks.callAll('combatTurnChange', ridge, { round: 3, turn: 0, combatantId: 'cb-ridge' }, { round: 3, turn: 1, combatantId: 'cb-ridge-wren' })
      assert.deepEqual([midi.bonusRemovals.slice(offs[0]), midi.reactionRemovals.slice(offs[1]), counts()], [['thorin'], ['wren'], [0, 0]], 'one of two, taken off at the next turn there all the same')
      restorePotion()
      doneOf(await potion({ consume: true }))
      restorePotion()
      doneOf(await potion({ consume: true }))
      restorePotion()
      failedAs(await potion({ consume: true }), 'bonus-action')
    } finally {
      delete thorin.flags['midi-qol']
      delete wren.flags['midi-qol']
      setSlot(wren, 'pact', 1)
    }
    // His potion marked again, then Thorin gone from the world: at his next turn there nothing is
    // taken off a creature no longer there.
    midi.usedBonus.delete('thorin')
    restorePotion()
    doneOf(await potion({ consume: true }))
    const goneOff = midi.bonusRemovals.length
    actors.delete('thorin')
    try {
      ridge.round = 4
      ridge.turn = 0
      await Hooks.callAll('combatTurnChange', ridge, { round: 3, turn: 1, combatantId: 'cb-ridge-wren' }, { round: 4, turn: 0, combatantId: 'cb-ridge' })
    } finally {
      actors.set('thorin', thorin)
    }
    assert.deepEqual([midi.bonusRemovals.slice(goneOff), midi.usedBonus.has('thorin')], [[], true], 'gone from the world: nothing taken off')
    // Wren's next turn there, nothing marked on her since hers was taken off: nothing taken off, a
    // mark taken off once.
    const laterOff = midi.reactionRemovals.length
    ridge.turn = 1
    await Hooks.callAll('combatTurnChange', ridge, { round: 4, turn: 0, combatantId: 'cb-ridge' }, { round: 4, turn: 1, combatantId: 'cb-ridge-wren' })
    assert.deepEqual(midi.reactionRemovals.slice(laterOff), [], 'her next turn there, nothing marked since: nothing taken off')
    // His potion on her turn, then Previous Turn back onto his in the same round: his turn taken up
    // again, never his next, so his mark stays; on to hers, then the next round's first, his next
    // turn there, takes it off.
    midi.usedBonus.delete('thorin')
    restorePotion()
    doneOf(await potion({ consume: true }))
    const backOff = midi.bonusRemovals.length
    ridge.turn = 0
    await Hooks.callAll('combatTurnChange', ridge, { round: 4, turn: 1, combatantId: 'cb-ridge-wren' }, { round: 4, turn: 0, combatantId: 'cb-ridge' })
    assert.deepEqual([midi.bonusRemovals.slice(backOff), midi.usedBonus.has('thorin')], [[], true], 'Previous Turn back onto his, the same round: his mark stays')
    restorePotion()
    failedAs(await potion({ consume: true }), 'bonus-action')
    ridge.turn = 1
    await Hooks.callAll('combatTurnChange', ridge, { round: 4, turn: 0, combatantId: 'cb-ridge' }, { round: 4, turn: 1, combatantId: 'cb-ridge-wren' })
    ridge.round = 5
    ridge.turn = 0
    await Hooks.callAll('combatTurnChange', ridge, { round: 4, turn: 1, combatantId: 'cb-ridge-wren' }, { round: 5, turn: 0, combatantId: 'cb-ridge' })
    assert.deepEqual([midi.bonusRemovals.slice(backOff), midi.usedBonus.has('thorin')], [['thorin'], false], 'his next turn there: taken off')
    // Marked again on the ridge, which is then deleted: its marks forgotten, so a turn of it heard
    // after takes nothing off.
    midi.usedBonus.delete('thorin')
    restorePotion()
    doneOf(await potion({ consume: true }))
    game.combats.delete('ridge')
    await Hooks.callAll('deleteCombat', ridge, {}, 'gm')
    const forgotten = midi.bonusRemovals.length
    await Hooks.callAll('combatTurnChange', ridge, { round: 5, turn: 1, combatantId: 'cb-ridge-wren' }, { round: 6, turn: 0, combatantId: 'cb-ridge' })
    assert.deepEqual(midi.bonusRemovals.slice(forgotten), [], 'the ridge deleted: its marks forgotten')
  } finally {
    game.combats.delete('ridge')
    game.combat = viewed
    setSlot(wren, 'pact', 1)
  }
  midi.usedBonus.clear()
  midi.usedReaction.clear()
  midi.settings.enforceBonusActions = 'none'
  midi.settings.enforceReactions = 'none'
  restorePotion()
  ok("Midi-QOL's economy with consume: Enforce bonus actions \"all\", Thorin's used, the potion refused \"bonus-action\", nothing rolled; without consume rolled, nothing marked; unused, marked; Enforce reactions \"all\", Wren's used, Hellish Rebuke refused \"reaction\", unused marked; out of a fight neither; since module 0.53.0, in an encounter begun on the ridge with none up, refused, unused marked by the module, the mark taken off as his turn there begins; Wren's Hellish Rebuke there refused reaction, unused marked, taken off as her turn begins; allowed two a round, one used is taken off at the next turn there all the same; nothing taken off Thorin gone from the world; Wren's next turn there, nothing marked since, takes nothing off; Previous Turn back onto Thorin's in the same round leaves his mark on, his next turn there takes it off; the ridge deleted, its marks forgotten")
}
{
  // 7. Uses.
  const potion = () => aloneOf({ item: 'potion', activity: 'potion-heal', consume: true, dice: [d(4, 2, 3)] })
  let made = await potion()
  const card = doneOf(made)
  if (DND5E6) assert.equal(card.type, 'healing')
  else assert.equal(card.flags.dnd5e.roll.type, 'healing')
  assert.deepEqual([thorin.items.get('potion').system.quantity, made.alone], [1, { spent: ['uses'] }], 'a healing card, one potion fewer')
  assert.equal(card.flavor, 'Potion of Healing - Healing Roll · use spent')
  made = await potion()
  doneOf(made)
  assert.deepEqual([thorin.items.has('potion'), made.alone], [false, { spent: ['uses'] }], 'its last: deleted')
  ok("uses: the potion's healing with consume, a healing card, quantity 2 → 1, [uses]; its last deleted, [uses]")

  // 7, an attribute (round 0.41.0 §2.6.3): a point of Focus a feat spends, kept on the actor as a
  // spell slot is, is a use, never a slot.
  const resources = thorin.system.resources
  thorin.system.resources = { primary: { value: 3, max: 3, label: 'Focus' } }
  thorin.items.set('surge', new Item5e(thorin, { id: 'surge', name: 'Focus Surge', type: 'feat', system: { properties: [] },
    activities: [{ id: 'surge-hit', type: 'damage', damage: [{ number: 1, denomination: 6, types: ['force'] }], consumption: [{ type: 'attribute', target: 'resources.primary.value', value: '1' }] }] }))
  made = await aloneOf({ item: 'surge', activity: 'surge-hit', consume: true, dice: [d(6, 4)] })
  assert.deepEqual([thorin.system.resources.primary.value, made.alone, doneOf(made).flavor], [2, { spent: ['uses'] }, 'Focus Surge - Damage Roll · use spent'], 'one point of Focus, a use')
  thorin.items.delete('surge')
  thorin.system.resources = resources
  ok('an attribute: a feat spending a point of Focus (resources.primary.value) with consume, 3 → 2, [uses], "· use spent", never a spell slot')

  // 8. A use spent only in a fight.
  const cry = () => aloneOf({ item: 'cry', activity: 'cry-hit', consume: true, dice: [d(6, 4)] })
  const inCombat = Object.getOwnPropertyDescriptor(thorin, 'inCombat')
  Object.defineProperty(thorin, 'inCombat', { configurable: true, value: false })
  made = await cry()
  doneOf(made)
  assert.deepEqual([thorin.items.get('cry').system.uses.spent, made.alone], [0, { spent: [] }], 'out of a fight: unspent')
  Object.defineProperty(thorin, 'inCombat', inCombat)
  made = await cry()
  doneOf(made)
  assert.deepEqual([thorin.items.get('cry').system.uses.spent, made.alone], [1, { spent: ['uses'] }], 'in a fight: spent')
  ok('a use spent only in a fight: Battle Cry with consume out of a fight unspent, spent []; in a fight [uses]')

  // 9. A scroll.
  failedAs(await aloneOf({ item: 'scroll', activity: 'scroll-save', slot: 'spell1', dice: [d(6, 1, 2, 3, 4, 5)] }), 'slot')
  made = await aloneOf({ item: 'scroll', activity: 'scroll-save', consume: true, dice: [d(6, 1, 2, 3, 4, 5)] })
  assert.deepEqual([doneOf(made).rolls[0].formula, thorin.items.has('scroll'), made.alone], ['5d6', false, { spent: ['uses'] }], 'at its 3rd level, the scroll gone')
  ok('a scroll: a slot named "slot"; with consume 5d6 at its fixed 3rd level, the scroll deleted, [uses]')

  // 10. Damage that reads the level.
  made = await aloneOf({ item: 'lance', activity: 'lance-hit', slot: 'spell2', dice: [d(8, 3, 4)] })
  assert.deepEqual(doneOf(made).rolls[0].dice.map(die => [die.faces, die.number]), [[8, 2]], 'two d8 at 2nd')
  failedAs(await aloneOf({ item: 'lance', activity: 'lance-hit', slot: 'spell2', dice: [d(8, 3)] }), 'invalid', 'dice')
  ok("damage that reads the level: Ember Lance at 2nd, two d8 on dnd5e's card; one d8 invalid dice")

  // 10, healing that reads the level (round 0.41.0 §2.7): a heal's one part is its healing, which has
  // no damage, read as dnd5e's own card reads it; and a part's scaling formula, as dnd5e's own Aid's.
  thorin.items.set('mend', new Item5e(thorin, { id: 'mend', name: 'Mend Wounds', type: 'spell', system: { level: 1, method: 'spell', properties: [] },
    activities: [{ id: 'mend-heal', type: 'heal', healing: { custom: { enabled: true, formula: '(@item.level)d4' }, types: ['healing'] } }] }))
  const mend = rowIn(sheetOf(), 'mend-heal').tableDamage
  assert.deepEqual([mend.normal.rolls.map(roll => roll.dice), mend.choices.map(each => [each.level, each.normal.rolls.map(roll => roll.dice)])],
    [[[{ faces: 4, number: 1 }]], [[2, [[{ faces: 4, number: 2 }]]]]], 'Mend Wounds: one d4, two at 2nd')
  made = await aloneOf({ item: 'mend', activity: 'mend-heal', slot: 'spell2', dice: [d(4, 3, 2)] })
  assert.deepEqual(doneOf(made).rolls[0].dice.map(die => [die.faces, die.number]), [[4, 2]], "two d4 at 2nd on dnd5e's healing card")
  failedAs(await aloneOf({ item: 'mend', activity: 'mend-heal', slot: 'spell2', dice: [d(4, 3)] }), 'invalid', 'dice')
  thorin.items.delete('mend')
  const healing = scaling => ({ healing: { custom: { enabled: false, formula: '' }, bonus: '', scaling } })
  assert.equal(readsLevel(healing({ mode: 'whole', number: 0, formula: '(@item.level - 2) * 5' })), true, "Aid's scaling formula")
  assert.equal(readsLevel({ damage: { parts: [{ custom: { enabled: false, formula: '' }, bonus: '', scaling: { mode: 'whole', number: 0, formula: '1d6 * @scaling' } }] } }), true, "a damage part's")
  assert.equal(readsLevel(healing({ mode: 'whole', number: 1, formula: '' })), false, 'more dice alone, by scaling')
  ok("healing that reads the level: Mend Wounds' (@item.level)d4, two d4 among its choices at 2nd and on dnd5e's healing card, one invalid dice; a part's scaling formula, as Aid's (@item.level - 2) * 5, read too")
}
{
  // 11. Vetoes.
  setSlot(thorin, 'spell2', 1)
  const veto = Hooks.on('dnd5e.preActivityConsumption', () => false)
  let made = await hands({ slot: 'spell2', consume: true, dice: FOUR })
  Hooks.off('dnd5e.preActivityConsumption', veto)
  let card = doneOf(made)
  assert.deepEqual([slotOf(thorin, 'spell2'), made.alone, card.flavor], [1, { spent: [] }, 'Burning Hands - Damage Roll · 2nd Level · nothing spent'], 'vetoed before: nothing written')
  // Grip at the limit, Thorin concentrating on Burning Hands, vetoed the same (round 0.41.0 §2.6.4):
  // nothing spent, so no concentration on Grip begun, nor the one Thorin keeps up ended.
  const concentrations = () => [...thorin.concentration.effects.values()].map(effect => effect.flags.dnd5e.item.data)
  assert.deepEqual(concentrations(), [], 'concentrating on nothing to begin with')
  const kept = await thorin.beginConcentrating(thorin.items.get('hands').system.activities.get('hands-save'))
  const vetoAgain = Hooks.on('dnd5e.preActivityConsumption', () => false)
  made = await aloneOf({ item: 'grip', activity: 'grip-hit', consume: true, dice: [d(6, 4)] })
  Hooks.off('dnd5e.preActivityConsumption', vetoAgain)
  card = doneOf(made)
  assert.deepEqual([slotOf(thorin, 'spell2'), made.alone, card.flavor], [1, { spent: [] }, 'Grip - Damage Roll · 2nd Level · nothing spent'], 'Grip vetoed: nothing spent, not concentrating')
  assert.deepEqual(concentrations(), ['hands-save'], "no concentration on Grip begun, Burning Hands' kept")
  await thorin.endConcentration(kept.id)
  const after = Hooks.on('dnd5e.postActivityConsumption', () => false)
  made = await hands({ slot: 'spell2', consume: true, dice: FOUR })
  Hooks.off('dnd5e.postActivityConsumption', after)
  card = doneOf(made)
  assert.deepEqual([slotOf(thorin, 'spell2'), made.alone, card.flavor], [0, { spent: ['slot'] }, 'Burning Hands - Damage Roll · 2nd Level · spell slot spent'], 'vetoed after writing: spent all the same')
  ok("vetoes: dnd5e.preActivityConsumption false, rolled, nothing written, spent [], \"· nothing spent\"; Grip so vetoed at the concentration limit, no concentration begun and Burning Hands' kept; dnd5e.postActivityConsumption false after writing, the slot spent, [slot], \"· spell slot spent\"")

  // 12. A race: the slot spent between the roll and the spend.
  setSlot(thorin, 'spell2', 1)
  const race = Hooks.on('dnd5e.rollDamage', () => setSlot(thorin, 'spell2', 0))
  const notes = screen.notifications.length
  made = await hands({ slot: 'spell2', consume: true, dice: FOUR })
  Hooks.off('dnd5e.rollDamage', race)
  doneOf(made)
  assert.deepEqual([made.alone, screen.notifications.length], [{ spent: [] }, notes], 'nothing spent, no notification on the Gamemaster\'s screen')
  ok('a race: the slot spent between the roll and the spend, done with spent [], no notification')

  // 14. Shapes.
  failedAs(await hands({ slot: 3, dice: THREE }), 'invalid', 'slot')
  failedAs(await hands({ consume: 'yes', dice: THREE }), 'invalid', 'consume')
  failedAs(await hands({ consume: false, dice: THREE }), 'invalid', 'consume')
  failedAs(await aloneOf({ item: 'axe', activity: 'axe-swing', attackMode: '!', dice: [d(8, 3)] }), 'invalid', 'attack-mode')
  failedAs(await aloneOf({ item: 'bow', activity: 'bow-shot', ammunition: '', dice: [d(8, 3)] }), 'invalid', 'ammo')
  failedAs(await hands({ use: 'some-use', dice: THREE }), 'invalid', 'item')
  ok('shapes: a slot not a key, invalid slot; consume not true, invalid consume; a mode not a key, invalid attack-mode; ammunition not an id, invalid ammo; a use named, invalid item')
}
{
  // Weapons (round.v1.md §8.2.2 cases 6-8, built in 0.41.0). 6. A mode.
  const axe = fields => aloneOf({ item: 'axe', activity: 'axe-swing', ...fields })
  const before = MIDI ? midi.made.length : 0
  let made = await axe({ attackMode: 'twoHanded', dice: [d(10, 7)] })
  let card = doneOf(made)
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card)], ['1d10 + 3', 'Battleaxe - Damage Roll · Two-Handed · nothing spent', { attackMode: 'twoHanded', consume: false }],
    `two-handed, its versatile die${MIDI ? ", kept under Midi-QOL" : ''}`)
  if (MIDI) {
    thorin.effectsMade = [{ disabled: false, isSuppressed: false, system: { changes: [{ key: 'flags.midi-qol.rollModifiers.damage.all.all', value: 'min3', priority: 20 }] } }]
    made = await axe({ attackMode: 'twoHanded', dice: [d(10, 1)] })
    thorin.effectsMade = []
    assert.deepEqual([doneOf(made).rolls[0].formula, doneOf(made).rolls[0].total], ['1d10min3 + 3', 6], "Midi's min3 on the versatile die")
    assert.equal(midi.made.length, before, 'no workflow')
  }
  assert.equal(doneOf(await axe({ attackMode: 'oneHanded', dice: [d(8, 5)] })).rolls[0].formula, '1d8 + 3', 'one-handed, its own')
  failedAs(await axe({ attackMode: 'thrown', dice: [d(8, 5)] }), 'mode')
  failedAs(await hands({ attackMode: 'twoHanded', dice: THREE }), 'mode')
  ok(`a mode: the Battleaxe two-handed, 1d10 + 3 on dnd5e's card, "· Two-Handed" in its flavor${MIDI ? ", under Midi-QOL too, with Midi's min3 as 1d10min3 + 3, no workflow" : ''}; one-handed its own 1d8 + 3; a mode the axe hasn't, or on Burning Hands, "mode"`)

  // 7. Thrown.
  const dagger = fields => aloneOf({ item: 'dagger', activity: 'dagger-stab', ...fields })
  made = await dagger({ attackMode: 'thrown', consume: true, dice: [d(4, 2)] })
  card = doneOf(made)
  assert.deepEqual([card.rolls[0].formula, thorin.items.get('dagger').system.quantity, made.alone], ['1d4 + 3 + 1', 2, { spent: ['thrown'] }], 'thrown: a ranged attack\'s bonus, one dagger fewer')
  assert.equal(card.flavor, 'Dagger - Damage Roll · Thrown · thrown weapon spent')
  assert.equal(doneOf(await dagger({ attackMode: 'offhand', dice: [d(4, 2)] })).rolls[0].formula, '1d4', 'off-hand: no modifier')
  made = await aloneOf({ item: 'boomerang', activity: 'boomerang-stab', attackMode: 'thrown', consume: true, dice: [d(4, 2)] })
  doneOf(made)
  assert.deepEqual([thorin.items.get('boomerang').system.quantity, made.alone], [1, { spent: [] }], 'a returning dagger kept')
  thorin.items.get('dagger').updateSource({ 'system.quantity': 0 })
  failedAs(await dagger({ attackMode: 'thrown', consume: true, dice: [d(4, 2)] }), 'consume')
  thorin.items.get('dagger').updateSource({ 'system.quantity': 3 })
  ok('thrown: the Dagger thrown with consume, 1d4 + 3 + 1, quantity 3 → 2, [thrown], "· Thrown · thrown weapon spent"; off-hand 1d4; a returning dagger kept, spent []; none left "consume"')

  // 7, a weapon thrown in its only mode (round 0.41.0 §2.11.4): a Dart, a thrown ranged weapon, whose
  // one mode dnd5e makes Thrown (weapon.mjs:174-205). The app names a mode only where there is more
  // than one, so its request has consume and no mode, and the Dart is thrown all the same.
  thorin.items.set('dart', new Item5e(thorin, weapon('dart', 'Dart', { id: 'dart-throw', damage: [{ number: 1, denomination: 4, bonus: '@mod', types: ['piercing'] }] },
    { properties: ['fin', 'thr'], attackType: 'ranged', quantity: 3 })))
  assert.deepEqual(thorin.items.get('dart').system.attackModes.map(mode => mode.value), ['thrown'], 'Thrown, its only mode')
  const darts = rowIn(sheetOf(), 'dart-throw').tableDamage
  assert.deepEqual([darts.choices, darts.spends, formulasOf(darts.normal)], [[], ['thrown'], ['1d4 + 3 + 1']], 'no mode to pick, a dart thrown to spend')
  const dart = fields => aloneOf({ item: 'dart', activity: 'dart-throw', ...fields })
  made = await dart({ consume: true, dice: [d(4, 2)] })
  card = doneOf(made)
  assert.deepEqual([card.rolls[0].formula, thorin.items.get('dart').system.quantity, made.alone], ['1d4 + 3 + 1', 2, { spent: ['thrown'] }], 'no mode named: one dart fewer')
  assert.deepEqual([card.flavor, chosenOf(card)], ['Dart - Damage Roll · thrown weapon spent', { consume: true, spent: ['thrown'] }])
  made = await dart({ dice: [d(4, 2)] })
  assert.deepEqual([doneOf(made).flavor, thorin.items.get('dart').system.quantity], ['Dart - Damage Roll · nothing spent', 2], 'without consume: kept')
  thorin.items.get('dart').updateSource({ 'system.quantity': 0 })
  failedAs(await dart({ consume: true, dice: [d(4, 2)] }), 'consume')
  thorin.items.delete('dart')
  ok('thrown in its only mode: a Dart with consume and no mode, 1d4 + 3 + 1, quantity 3 → 2, [thrown], "· thrown weapon spent"; its sheet no choices, [thrown]; without consume kept, "· nothing spent"; none left "consume"')

  // 8. Ammunition.
  const bow = fields => aloneOf({ item: 'bow', activity: 'bow-shot', ...fields })
  const FIRE = [d(8, 5), d(4, 3)]
  // Under Midi-QOL, an attack earlier in the run fired one already.
  const arrows = thorin.items.get('arrows').system.quantity
  made = await bow({ ammunition: 'arrows', consume: true, dice: FIRE })
  card = doneOf(made)
  assert.deepEqual([card.rolls.map(roll => roll.formula), thorin.items.get('arrows').system.quantity, made.alone], [['1d8 + 2 + 1', '1d4'], arrows - 1, { spent: ['ammunition'] }], 'its fire too, one arrow fewer')
  assert.deepEqual([card.flavor, chosenOf(card)], ['Longbow - Damage Roll · Arrows of Fire · ammunition spent', { ammunition: 'arrows', consume: true, spent: ['ammunition'] }])
  thorin.items.get('arrows').updateSource({ 'system.quantity': 1, 'system.uses.autoDestroy': true })
  made = await bow({ ammunition: 'arrows', consume: true, dice: FIRE })
  doneOf(made)
  assert.deepEqual([thorin.items.has('arrows'), made.alone], [false, { spent: ['ammunition'] }], 'its last, destroying itself: deleted')
  thorin.items.get('arrows2').updateSource({ 'system.quantity': 0 })
  failedAs(await bow({ ammunition: 'arrows2', consume: true, dice: [d(8, 5)] }), 'ammo')
  doneOf(await bow({ ammunition: 'arrows2', dice: [d(8, 5)] }))
  failedAs(await bow({ ammunition: 'potion-none', dice: [d(8, 5)] }), 'ammo')
  failedAs(await hands({ ammunition: 'arrows2', dice: THREE }), 'ammo')
  made = await bow({ ammunition: 'arrows3', consume: true, dice: [d(8, 5)] })
  doneOf(made)
  assert.deepEqual([thorin.items.get('arrows3').system.quantity, made.alone], [5, { spent: [] }], 'returning arrows kept')
  ok('ammunition: the Longbow with Arrows of Fire and consume, 1d8 + 2 + 1 and 1d4 on the card, one arrow fewer, [ammunition], "· Arrows of Fire · ammunition spent"; its last destroying itself deleted; plain arrows at 0 with consume "ammo", without rolled; ammunition not the bow\'s, or on Burning Hands, "ammo"; returning arrows kept, spent []')
}

{
  // 15. A held spell's later part (module 0.61.0): Flame Pillar, a 1st-level concentration
  // spell whose first part, a save, casts it, and whose second burns each turn, each 2d6 and a die
  // a level, held at the 3rd, two levels above its own, as dnd5e notes it on the concentration
  // effect; under Midi-QOL, which notes none there, also as the casting's card names it. Each part
  // takes the spell's concentration, as dnd5e's do that don't override its duration. Its third, a
  // flare, spends uses of its own, one and one more for each level it's cast above its own, as
  // dnd5e's consumption scales by amount, and burns 1d10 and a die a level. Thorin has a 3rd-level slot as one who cast it there has,
  // one left. Cast again, by its first part on its own, at the 2nd and then at its own level, it's
  // held there; and Wren, whose one slot is a pact slot at the 3rd, holds her own at the 3rd.
  // Module 0.62.0: each part labelled its dice of fire, as dnd5e labels it at the spell's own level,
  // and the row's damage of each later part at the level held, as dnd5e labels a copy scaled to it,
  // the copy's own part of the same id, the flare's 1d10 as the burn's 2d6; and a forward to its
  // burn, which is never held, at the level it casts the spell at: Thorin's at its own, with no
  // copy made for it, and Wren's at her pact slots' 3rd. Its fifth, a ward, heals 1d8 and a die a
  // level, labelled of its healing type as dnd5e labels it, its row's healing at the level held.
  const PILLAR_LABELS = { damage: [{ formula: '2d6', damageType: 'fire', label: '2d6 Fire' }] }
  const FLARE_LABELS = { damage: [{ formula: '1d10', damageType: 'fire', label: '1d10 Fire' }] }
  const WARD_LABELS = { damage: [{ formula: '1d8', damageType: 'healing', label: '1d8 Healing' }] }
  const pillarParts = () => [
    { id: 'pillar-save', type: 'save', save: ['dex'], dc: 13, duration: { override: false }, damage: [{ number: 2, denomination: 6, types: ['fire'], scaling: 1 }], labels: PILLAR_LABELS },
    { id: 'pillar-burn', type: 'damage', duration: { override: false }, damage: [{ number: 2, denomination: 6, types: ['fire'], scaling: 1 }], labels: PILLAR_LABELS },
    { id: 'pillar-flare', type: 'damage', duration: { override: false }, damage: [{ number: 1, denomination: 10, types: ['fire'], scaling: 1 }], labels: FLARE_LABELS,
      uses: { max: 6, spent: 0, recovery: [] }, consumption: [{ type: 'activityUses', value: '1', scaling: { mode: 'amount' } }] },
    { id: 'pillar-fwd', type: 'forward', activity: { id: 'pillar-burn' } },
    { id: 'pillar-ward', type: 'heal', duration: { override: false }, healing: { number: 1, denomination: 8, types: ['healing'], scaling: 1 }, labels: WARD_LABELS },
  ]
  thorin.items.set('pillar', new Item5e(thorin, { id: 'pillar', name: 'Flame Pillar', type: 'spell', system: { level: 1, method: 'spell', properties: ['concentration'] }, activities: pillarParts() }))
  thorin.system.spells.spell3 = { type: 'leveled', label: 'spell3', value: 1, max: 1, level: 3 }
  setSlot(thorin, 'spell1', 2)
  setSlot(thorin, 'spell2', 1)
  const slotsNow = () => ['spell1', 'spell2', 'spell3'].map(key => slotOf(thorin, key))
  const SLOTS = slotsNow()
  const concentrations = () => [...thorin.concentration.effects.values()].map(effect => effect.id)
  for (const id of concentrations()) await thorin.endConcentration(id)
  const pillarSave = thorin.items.get('pillar').system.activities.get('pillar-save')
  assert.ok(thorin.items.get('pillar').system.activities.get('pillar-burn').requiresConcentration, "its burn takes the spell's concentration")
  const plans = (whole = sheetOf()) => ({ save: rowIn(whole, 'pillar-save').tableDamage, later: rowIn(whole, 'pillar-burn').tableDamage })
  /**
   * Module 0.62.0: the damage of each part's row, its save's, its burn's, its flare's and its
   * forward's, as formulas, each of fire.
   */
  const damagesOf = (whole = sheetOf()) => ['pillar-save', 'pillar-burn', 'pillar-flare', 'pillar-fwd'].map(id => {
    const parts = rowIn(whole, id).damage
    assert.ok(parts.every(part => (part.type === 'Fire') && (part.healing === false)), `${id}'s damage of fire: ${JSON.stringify(parts)}`)
    return parts.map(part => part.formula)
  })
  /**
   * Module 0.62.0: the healing of its ward's row, a heal later part, each part as its formula, its
   * type and whether it heals.
   */
  const wardOf = (whole = sheetOf()) => rowIn(whole, 'pillar-ward').damage.map(part => [part.formula, part.type, part.healing])
  /**
   * Module 0.62.0: how many copies of Flame Pillar are made while its sheet is built, each through
   * its item's `clone`.
   */
  const copiesWhile = (build = sheetOf) => {
    const item = thorin.items.get('pillar')
    const own = item.clone
    let copies = 0
    item.clone = (...args) => { copies += 1; return own.apply(item, args) }
    build()
    delete item.clone
    return copies
  }
  const levelsOf = plan => plan.choices.map(each => [each.level, formulasOf(each.normal)])
  const burn = fields => aloneOf({ item: 'pillar', activity: 'pillar-burn', ...fields })
  const HELD = [d(6, 1, 2, 3, 4)]
  const OWN = [d(6, 1, 2)]
  const LEVELS = [[2, ['3d6']], [3, ['4d6']]]
  const THIRD = 'Flame Pillar - Damage Roll · 3rd Level · nothing spent'

  // Not held: as before, its own 2d6, a level's choices, a slot to spend; each row's damage its own,
  // the flare's 1d10.
  let { save, later } = plans()
  assert.deepEqual([formulasOf(later.normal), levelsOf(later), later.spends], [['2d6'], LEVELS, ['slot']], 'not held: 2d6, the 2nd and 3rd to choose, a slot')
  assert.deepEqual(damagesOf(), [['2d6'], ['2d6'], ['1d10'], ['2d6']], "not held: each row's damage its own, 2d6 and the flare's 1d10")
  assert.deepEqual(wardOf(), [['1d8', 'Healing', true]], "not held: its ward's row's healing its own, 1d8")
  const unheldCopies = copiesWhile()

  // Held at the 3rd: its later part at the 3rd, 4d6, to every app; nothing to choose of a level, no
  // slot to spend. Its first part, which casts it, as before.
  const cast = await thorin.beginConcentrating(pillarSave, { 'flags.dnd5e.scaling': 2 })
  ;({ save, later } = plans())
  assert.deepEqual([formulasOf(later.normal), later.choices, later.spends], [['4d6'], [], []], 'held at the 3rd: 4d6, no level to choose, no slot')
  assert.deepEqual([formulasOf(save.normal), levelsOf(save), save.spends], [['2d6'], LEVELS, ['slot']], 'its first part as before')
  assert.deepEqual(formulasOf(rowIn(characterSheet(thorin), 'pillar-burn').tableDamage.normal), ['4d6'], 'to an app reading no choices too')
  // Module 0.62.0: its later parts' rows' damage at the 3rd, its burn's 4d6 and its flare's 3d10,
  // each its own part's, to every app, one reading no heldAt as one reading it; its first part's
  // its own 2d6; its forward's 2d6, at the level it casts at, the spell's own.
  assert.deepEqual(damagesOf(), [['2d6'], ['4d6'], ['3d10'], ['2d6']], "held at the 3rd: its burn's row's damage 4d6 and its flare's 3d10, its save's and forward's 2d6")
  assert.deepEqual(damagesOf(characterSheet(thorin, undefined, { heldAt: true })), [['2d6'], ['4d6'], ['3d10'], ['2d6']], 'to an app reading heldAt, the same')
  assert.equal(rowIn(characterSheet(thorin, undefined, { heldAt: true }), 'pillar-burn').heldAt, 3, 'its burn held at the 3rd, to an app reading heldAt')
  // Module 0.62.0: its ward's row's healing at the 3rd too, 3d8, of its healing type and healing,
  // as dnd5e labels the heal part of the copy.
  assert.deepEqual(wardOf(), [['3d8', 'Healing', true]], "held at the 3rd: its ward's row's healing 3d8, healing")
  assert.ok(copiesWhile() > unheldCopies, `held at the 3rd: copies made of it, ${unheldCopies} not held`)
  // Module 0.62.0: its forward, at the level it casts at, its own, makes no copy of it: as many
  // copies made with it as without it.
  const pillarActs = thorin.items.get('pillar').system.activities
  const fwdPart = pillarActs.get('pillar-fwd')
  const withForward = copiesWhile()
  pillarActs.delete('pillar-fwd')
  const withoutForward = copiesWhile()
  pillarActs.set('pillar-fwd', fwdPart)
  assert.equal(withForward, withoutForward, `held at the 3rd: its forward makes no copy of it, ${withForward} made with it, ${withoutForward} without`)
  // Module 0.62.0: where the scaled copy can't be had, or has no part of the id, each row's damage
  // its own and the sheet still built: a copy that throws as it's made, then one whose burn and
  // flare are gone; with the copy made again, the level held's.
  const pillar = thorin.items.get('pillar')
  const cloneOf = pillar.clone
  pillar.clone = () => { throw new Error('no copy to be had') }
  assert.deepEqual(damagesOf(), [['2d6'], ['2d6'], ['1d10'], ['2d6']], "no copy to be had: each row's damage its own, the sheet still built")
  pillar.clone = (...args) => {
    const copy = cloneOf.apply(pillar, args)
    for (const id of ['pillar-burn', 'pillar-flare']) copy.system.activities.delete(id)
    return copy
  }
  assert.deepEqual(damagesOf(), [['2d6'], ['2d6'], ['1d10'], ['2d6']], "a copy without its burn and flare: each row's damage its own")
  delete pillar.clone
  assert.deepEqual(damagesOf(), [['2d6'], ['4d6'], ['3d10'], ['2d6']], 'the copy made again: the 3rd held')

  // Damage on its own at the 3rd held, whatever slot is named, spending none and beginning nothing.
  let made = await burn({ dice: HELD })
  let card = doneOf(made)
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card)], ['4d6', THIRD, { level: 3, consume: false }], 'no slot named: the 3rd held, its card naming it')
  card = doneOf(await burn({ slot: 'spell1', dice: HELD }))
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card)], ['4d6', THIRD, { level: 3, consume: false }], 'a lower slot named: the 3rd all the same, its card naming it')
  card = doneOf(await burn({ slot: 'spell9', dice: HELD }))
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card)], ['4d6', THIRD, { level: 3, consume: false }], 'a slot dnd5e offers none of: neither checked nor used')
  failedAs(await burn({ dice: OWN }), 'invalid', 'dice')
  failedAs(await burn({ slot: 'spell1', dice: OWN }), 'invalid', 'dice')
  made = await burn({ consume: true, dice: HELD })
  card = doneOf(made)
  assert.deepEqual([made.alone, slotsNow(), concentrations()], [{ spent: [] }, SLOTS, [cast.id]], 'with consume: no slot spent, its concentration the same one')
  assert.deepEqual([card.flavor, chosenOf(card)], [THIRD, { level: 3, consume: true, spent: [] }])
  made = await burn({ slot: 'spell2', consume: true, dice: HELD })
  card = doneOf(made)
  assert.deepEqual([made.alone, slotsNow(), concentrations()], [{ spent: [] }, SLOTS, [cast.id]], 'a slot named with consume: none spent all the same')
  assert.deepEqual([card.flavor, chosenOf(card)], [THIRD, { level: 3, consume: true, spent: [] }], 'its card naming the 3rd, not the slot named')

  // Its flare, whose uses spent scale by level, spends them at the 3rd held, three, with a lower
  // slot named: what it spends is worked out at the level held, never at the slot named.
  const flarePlan = rowIn(sheetOf(), 'pillar-flare').tableDamage
  assert.deepEqual([formulasOf(flarePlan.normal), flarePlan.choices, flarePlan.spends], [['3d10'], [], ['uses']], 'its flare held at the 3rd: 3d10, its uses to spend, no slot')
  made = await aloneOf({ item: 'pillar', activity: 'pillar-flare', slot: 'spell1', consume: true, dice: [d(10, 1, 2, 3)] })
  card = doneOf(made)
  const flareSpent = thorin.items.get('pillar').system.activities.get('pillar-flare').uses.spent
  assert.deepEqual([made.alone, flareSpent, slotsNow(), concentrations()], [{ spent: ['uses'] }, 3, SLOTS, [cast.id]],
    'its flare with a lower slot named and consume: three uses spent, as at the 3rd, no slot, its concentration the same one')
  assert.deepEqual([card.flavor, chosenOf(card)], ['Flame Pillar - Damage Roll · 3rd Level · use spent', { level: 3, consume: true, spent: ['uses'] }])

  if (MIDI) {
    // Begun as Midi-QOL begins it, with no scaling on the effect: the 3rd as the casting's card
    // names it.
    await thorin.endConcentration(cast.id)
    const bare = await thorin.beginConcentrating(pillarSave)
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: thorin }), system: { concentration: bare.id, scaling: 2 } })
    ;({ later } = plans())
    assert.deepEqual([formulasOf(later.normal), later.choices, later.spends], [['4d6'], [], []], "Midi-QOL's: the 3rd as its card has it")
    assert.deepEqual(damagesOf(), [['2d6'], ['4d6'], ['3d10'], ['2d6']], "Midi-QOL's: its later parts' rows' damage at the 3rd as its card has it")
    made = await burn({ consume: true, dice: HELD })
    card = doneOf(made)
    assert.deepEqual([card.rolls[0].formula, chosenOf(card).level, made.alone, slotsNow(), concentrations()], ['4d6', 3, { spent: [] }, SLOTS, [bare.id]],
      "Midi-QOL's: rolled at the 3rd, nothing spent, its concentration kept")
  }

  // Its first part, which casts it, as before while it's held: rolled on its own at its own level,
  // or a slot's named; with consume, that slot spent and concentration begun again, as casting it
  // again begins it, the one held ended.
  const holding = concentrations()
  const first = fields => aloneOf({ item: 'pillar', activity: 'pillar-save', ...fields })
  const SECOND = [d(6, 1, 2, 3)]
  card = doneOf(await first({ dice: OWN }))
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card)], ['2d6', 'Flame Pillar - Damage Roll · nothing spent', { consume: false }], 'its first part held: its own level, as before')
  failedAs(await first({ dice: HELD }), 'invalid', 'dice')
  card = doneOf(await first({ slot: 'spell2', dice: SECOND }))
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card)], ['3d6', 'Flame Pillar - Damage Roll · 2nd Level · nothing spent', { level: 2, consume: false }], 'its first part held: the slot named, as before')
  made = await first({ slot: 'spell2', consume: true, dice: SECOND })
  card = doneOf(made)
  assert.deepEqual([made.alone, slotsNow(), [...thorin.concentration.effects.values()].map(effect => effect.flags.dnd5e.item.data), concentrations().some(id => holding.includes(id))],
    [{ spent: ['slot'], concentrating: true }, [2, 0, 1], ['pillar-save'], false], 'its first part held, with consume: the slot spent, concentration begun again, the one held ended')
  assert.deepEqual([card.flavor, chosenOf(card)], ['Flame Pillar - Damage Roll · 2nd Level · spell slot spent · concentrating', { level: 2, consume: true, spent: ['slot'], concentrating: true }])
  setSlot(thorin, 'spell2', 1)

  // Cast again so, at the 2nd, its burn is held there: 3d6, nothing to choose of a level, no slot
  // to spend; on its own at the 2nd with a higher slot named, its card naming it; the 3rd's dice
  // refused.
  ;({ later } = plans())
  assert.deepEqual([formulasOf(later.normal), later.choices, later.spends], [['3d6'], [], []], 'cast again at the 2nd: its burn held there, 3d6')
  assert.deepEqual(damagesOf(), [['2d6'], ['3d6'], ['2d10'], ['2d6']], "cast again at the 2nd: its burn's row's damage 3d6 and its flare's 2d10, its save's and forward's 2d6")
  assert.deepEqual(wardOf(), [['2d8', 'Healing', true]], "cast again at the 2nd: its ward's row's healing 2d8")
  card = doneOf(await burn({ slot: 'spell3', dice: SECOND }))
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card)], ['3d6', 'Flame Pillar - Damage Roll · 2nd Level · nothing spent', { level: 2, consume: false }], 'on its own at the 2nd held, a higher slot named')
  failedAs(await burn({ dice: HELD }), 'invalid', 'dice')

  // Cast again at its own level, by its first part with no slot named and consume, dnd5e's default
  // 1st-level slot spent: its burn held there, 2d6, nothing to choose, no slot to spend; on its own
  // at the 1st with a slot named and consume, its card naming the 1st, nothing spent, its
  // concentration kept; the 2nd's dice refused.
  made = await first({ consume: true, dice: OWN })
  assert.deepEqual([made.alone, slotsNow(), chosenOf(doneOf(made)).level], [{ spent: ['slot'], concentrating: true }, [1, 1, 1], 1], 'cast again at its own level, a 1st-level slot spent')
  const ownCast = concentrations()
  ;({ later } = plans())
  assert.deepEqual([formulasOf(later.normal), later.choices, later.spends], [['2d6'], [], []], 'held at its own level: 2d6, nothing to choose, no slot')
  assert.deepEqual(damagesOf(), [['2d6'], ['2d6'], ['1d10'], ['2d6']], "held at its own level: each row's damage its own, 2d6 and the flare's 1d10")
  assert.equal(copiesWhile(), unheldCopies, 'held at its own level: no copy made of it but those made not held, the parts as they are')
  made = await burn({ slot: 'spell2', consume: true, dice: OWN })
  card = doneOf(made)
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card), made.alone, slotsNow(), concentrations()],
    ['2d6', 'Flame Pillar - Damage Roll · 1st Level · nothing spent', { level: 1, consume: true, spent: [] }, { spent: [] }, [1, 1, 1], ownCast],
    'on its own at its own level held, a slot named with consume: the 1st, nothing spent, its concentration kept')
  failedAs(await burn({ dice: SECOND }), 'invalid', 'dice')
  setSlot(thorin, 'spell1', 2)

  // No longer held: as before, the level a slot's, a slot's choices kept.
  for (const id of concentrations()) await thorin.endConcentration(id)
  ;({ later } = plans())
  assert.deepEqual([formulasOf(later.normal), levelsOf(later), later.spends], [['2d6'], LEVELS, ['slot']], 'no longer held: as before')
  assert.deepEqual(damagesOf(), [['2d6'], ['2d6'], ['1d10'], ['2d6']], "no longer held: each row's damage its own, 2d6 and the flare's 1d10")
  card = doneOf(await burn({ dice: OWN }))
  assert.deepEqual([card.rolls[0].formula, card.flavor], ['2d6', 'Flame Pillar - Damage Roll · nothing spent'], 'its own level')
  failedAs(await burn({ dice: HELD }), 'invalid', 'dice')
  assert.equal(doneOf(await burn({ slot: 'spell3', dice: HELD })).flavor, THIRD, 'the 3rd by its slot')
  thorin.items.delete('pillar')
  delete thorin.system.spells.spell3

  // Wren casts her own Flame Pillar with her pact slot at the 3rd, by its first part on its own:
  // her burn held at the 3rd, though she has no slot of the 3rd's own key, 4d6, nothing to choose,
  // no slot to spend; on its own with her pact slot named, none left, and consume, at the 3rd, its
  // card naming it, nothing spent, her concentration kept; with none named, at the 3rd; its own
  // 2d6 refused.
  wren.items.set('pillar', new Item5e(wren, { id: 'pillar', name: 'Flame Pillar', type: 'spell', system: { level: 1, method: 'pact', properties: ['concentration'] }, activities: pillarParts() }))
  const wrens = fields => send({ id: `alone-${++ids}`, actorId: 'wren', kind: 'itemDamage', item: 'pillar', ...plain, ...fields })
  const wrenHolds = () => [...wren.concentration.effects.values()].map(effect => effect.id)
  setSlot(wren, 'pact', 1)
  made = await wrens({ activity: 'pillar-save', slot: 'pact', consume: true, dice: HELD })
  assert.deepEqual([made.alone, slotOf(wren, 'pact'), chosenOf(doneOf(made)).level], [{ spent: ['slot'], concentrating: true }, 0, 3], 'Wren casts it with her pact slot, at the 3rd')
  const pact = rowIn(sheetOf(wren), 'pillar-burn').tableDamage
  assert.deepEqual([formulasOf(pact.normal), pact.choices, pact.spends], [['4d6'], [], []], 'her burn held at the 3rd: 4d6, nothing to choose, no slot')
  assert.deepEqual(damagesOf(sheetOf(wren)), [['2d6'], ['4d6'], ['3d10'], ['4d6']], "her burn's and flare's rows' damage at the 3rd, 4d6 and 3d10, and her forward's at her pact slots' 3rd, 4d6")
  const pactCast = wrenHolds()
  made = await wrens({ activity: 'pillar-burn', slot: 'pact', consume: true, dice: HELD })
  card = doneOf(made)
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card), made.alone, slotOf(wren, 'pact'), wrenHolds()],
    ['4d6', THIRD, { level: 3, consume: true, spent: [] }, { spent: [] }, 0, pactCast], 'her burn on its own, her pact slot named, none left, and consume: the 3rd, nothing spent, her concentration kept')
  assert.equal(doneOf(await wrens({ activity: 'pillar-burn', dice: HELD })).rolls[0].formula, '4d6', 'none named: the 3rd')
  failedAs(await wrens({ activity: 'pillar-burn', dice: OWN }), 'invalid', 'dice')
  for (const id of wrenHolds()) await wren.endConcentration(id)
  setSlot(wren, 'pact', 1)
  // Module 0.62.0: no longer held, her burn's and flare's rows' damage their own; her forward's
  // still at her pact slots' 3rd, the level it casts at, never the level held.
  assert.deepEqual(damagesOf(sheetOf(wren)), [['2d6'], ['2d6'], ['1d10'], ['4d6']], "no longer held: her burn's and flare's rows' damage their own, her forward's at her pact slots' 3rd, 4d6")
  wren.items.delete('pillar')
  ok(`a held spell's later part: Flame Pillar held at the 3rd${MIDI ? ", by its effect's scaling and, as Midi-QOL begins it, by its card's" : ''}, its burn's plan 4d6 to every app, and since module 0.62.0 its later parts' rows' damage at the level held to every app, each its own part's, its burn's 4d6 and its flare's 3d10, their own where the copy can't be had or has neither, its save's and its forward's 2d6, its forward's at the level it casts at, its own, no copy made for it, its ward's healing 3d8, healing, 3d6, 2d10 and 2d8 held at the 2nd, 2d6 and 1d10 held at its own level, no copy made, and not held, no level to choose, no slot to spend, its save's 2d6 and levels as before; damage on its own at the 3rd with no slot named, a lower one (with consume too), or one dnd5e offers none of, its card's "· 3rd Level" and chosen level 3; its own 2d6 invalid dice; with consume no slot spent, spent [], its concentration the same one; its flare's uses, which scale by level, spent at the 3rd, three, with a lower slot named; its save on its own as before while held, its own 2d6, a slot's level, and with consume the slot spent and concentration begun again; cast again so at the 2nd, its burn held there, 3d6, a higher slot named; cast again at its own level, held there, 2d6, nothing to choose, on its own "· 1st Level", nothing spent; no longer held, as before; Wren's held at the 3rd by her pact slot, 4d6, nothing to choose, on its own at the 3rd with her pact slot named and none left, nothing spent, her concentration kept, her forward's row's damage at her pact slots' 3rd, 4d6, held or not`)
}

{
  // 16. Never held (module 0.61.0): a later part of a cantrip, or of the copy of a spell an item
  // casts, while its first part's concentration is kept up, used as before, as heldLevelOf has it.
  // Flicker, a concentration cantrip, its save beginning it and its burn following, each 1d6; and
  // Flame Pillar as a rod casts it, at 1st level for a charge, its copy on Thorin as dnd5e keeps
  // it, held two levels above its own by the scaling on its effect. Each part takes the spell's
  // concentration. Their first parts too, on their own with nothing spent, as an app rolls a kept
  // up spell's damage again: their own dice, no slot or charge spent, the concentration kept up.
  const effects = () => [...thorin.concentration.effects.values()]
  const parts = (prefix, number) => [
    { id: `${prefix}-save`, type: 'save', save: ['dex'], dc: 13, duration: { override: false }, damage: [{ number, denomination: 6, types: ['fire'], scaling: 1 }] },
    { id: `${prefix}-burn`, type: 'damage', duration: { override: false }, damage: [{ number, denomination: 6, types: ['fire'], scaling: 1 }] },
  ]
  thorin.items.set('flicker', new Item5e(thorin, { id: 'flicker', name: 'Flicker', type: 'spell', system: { level: 0, method: 'spell', properties: ['concentration'] }, activities: parts('flicker', 1) }))
  thorin.items.set('rod', new Item5e(thorin, { id: 'rod', name: 'Rod of Pillars', type: 'equipment', system: { properties: [], quantity: 1, uses: { max: 3, spent: 0, recovery: [] } },
    activities: [{ id: 'rod-cast', type: 'cast', spell: { level: 1 }, consumption: [{ type: 'itemUses', value: '1' }] }] }))
  thorin.items.set('rod-pillar', new Item5e(thorin, { id: 'rod-pillar', name: 'Flame Pillar', type: 'spell', flags: { dnd5e: { cachedFor: '.Item.rod.Activity.rod-cast' } },
    system: { level: 1, method: 'spell', properties: ['concentration'] }, activities: parts('rod', 2) }))
  for (const effect of effects()) await thorin.endConcentration(effect.id)

  // Flicker kept up by its save: its burn's plan its own 1d6, no level to choose; on its own with
  // consume, no level named, and concentration begun again, as dnd5e's use begins it, the one kept
  // up ended.
  const lit = await thorin.beginConcentrating(thorin.items.get('flicker').system.activities.get('flicker-save'))
  const flicker = rowIn(sheetOf(), 'flicker-burn').tableDamage
  assert.deepEqual([formulasOf(flicker.normal), flicker.choices], [['1d6'], []], "Flicker's burn: its own 1d6, no level to choose")
  const slotsHad = ['spell1', 'spell2'].map(key => slotOf(thorin, key))
  let made = await aloneOf({ item: 'flicker', activity: 'flicker-save', dice: [d(6, 4)] })
  let card = doneOf(made)
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card), effects().map(effect => effect.id)], ['1d6', 'Flicker - Damage Roll · nothing spent', { consume: false }, [lit.id]],
    "Flicker's save, its first part, on its own: its own 1d6, nothing spent, its concentration the one kept up")
  made = await aloneOf({ item: 'flicker', activity: 'flicker-burn', consume: true, dice: [d(6, 4)] })
  card = doneOf(made)
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card), made.alone], ['1d6', 'Flicker - Damage Roll · nothing spent · concentrating', { consume: true, spent: [], concentrating: true }, { spent: [], concentrating: true }],
    "Flicker's burn with consume: no level named, concentration begun")
  assert.deepEqual([effects().map(effect => effect.flags.dnd5e.item.data), effects().some(effect => effect.id === lit.id)], [['flicker-burn'], false], 'begun again, the one kept up ended')
  for (const effect of effects()) await thorin.endConcentration(effect.id)

  // The rod's Flame Pillar kept up at the 3rd by its save: its burn's plan its own 2d6, as the rod
  // casts it, no level to choose; on its own, its own 2d6, no level named, the 3rd's dice refused;
  // and its save, by which the rod casts it, alike, no slot or charge spent.
  const kept = await thorin.beginConcentrating(thorin.items.get('rod-pillar').system.activities.get('rod-save'), { 'flags.dnd5e.scaling': 2 })
  const rodBurn = rowIn(sheetOf(), 'rod-burn').tableDamage
  assert.deepEqual([formulasOf(rodBurn.normal), rodBurn.choices], [['2d6'], []], "the rod's copy's burn: its own 2d6, no level to choose")
  card = doneOf(await aloneOf({ item: 'rod-pillar', activity: 'rod-burn', dice: [d(6, 1, 2)] }))
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card)], ['2d6', 'Flame Pillar - Damage Roll · nothing spent', { consume: false }], "the rod's copy's burn on its own: its own level")
  failedAs(await aloneOf({ item: 'rod-pillar', activity: 'rod-burn', dice: [d(6, 1, 2, 3, 4)] }), 'invalid', 'dice')
  card = doneOf(await aloneOf({ item: 'rod-pillar', activity: 'rod-save', dice: [d(6, 1, 2)] }))
  assert.deepEqual([card.rolls[0].formula, card.flavor, chosenOf(card)], ['2d6', 'Flame Pillar - Damage Roll · nothing spent', { consume: false }], "the rod's copy's save, its first part, on its own: its own level")
  failedAs(await aloneOf({ item: 'rod-pillar', activity: 'rod-save', dice: [d(6, 1, 2, 3, 4)] }), 'invalid', 'dice')
  assert.deepEqual([['spell1', 'spell2'].map(key => slotOf(thorin, key)), thorin.items.get('rod').system.uses.spent, effects().map(effect => effect.id)], [slotsHad, 0, [kept.id]],
    'no slot or charge spent, its concentration the one kept up')
  for (const effect of effects()) await thorin.endConcentration(effect.id)
  for (const id of ['flicker', 'rod', 'rod-pillar']) thorin.items.delete(id)
  ok('never held: concentrating on a cantrip, Flicker, its burn\'s plan 1d6 with no level to choose, its save on its own 1d6, nothing spent, its concentration kept up; its burn with consume no level named and concentration begun again, the one kept up ended; on the copy of Flame Pillar a rod casts, held two levels up, its burn\'s plan its own 2d6 with no level to choose, on its own, and its save on its own, 2d6 with no level named, the 3rd\'s 4d6 invalid dice, no slot or charge spent, its concentration kept up')
}

{
  // 17. A held spell's later part with a roll of its own (module 0.63.0): Shifting Sands, a
  // 1st-level concentration spell. Its first part, which casts it, and its shift, once it's held,
  // each roll 1d8 and the level they're used at; its free shift is a forward to its shift; and its
  // last part, a Cast, casts another spell from it, whose copy rolls the same. Held at the 3rd, its
  // shift is 1d8 + 3 on its row, to every app, and as it's rolled from the app, as dnd5e's card's
  // button rolls it, on a copy of its item scaled to the level it was used at; its first part, its
  // forward and the copy of the spell it casts are at their own levels, on the row and as rolled
  // alike. Wren holds hers at its own level, her forward at her pact slots' 3rd, the level it casts
  // at.
  const OWN = '1d8 + 1'
  const HELD = '1d8 + 3'
  const PARTS = ['sands-first', 'sands-shift', 'sands-free', 'sands-echo']
  const utility = (id, fields = {}) => ({ id, type: 'utility', duration: { override: false }, formula: '1d8 + @item.level', ...fields })
  const spell = (id, fields = {}) => ({ id, name: 'Shifting Sands', type: 'spell', system: { level: 1, method: 'spell', properties: ['concentration'] }, ...fields })
  const sandsFor = (actor, method = 'spell') => {
    actor.items.set('sands', new Item5e(actor, spell('sands', { system: { level: 1, method, properties: ['concentration'] }, activities: [
      utility('sands-first'), utility('sands-shift', { rollName: 'Shift' }),
      { id: 'sands-free', type: 'forward', activity: { id: 'sands-shift' } },
      { id: 'sands-echo', type: 'cast', spell: { level: 1 } },
    ] })))
    actor.items.set('echo', new Item5e(actor, spell('echo', { name: 'Echo', flags: { dnd5e: { cachedFor: '.Item.sands.Activity.sands-echo' } }, activities: [utility('echo-first')] })))
  }
  const holds = actor => [...actor.concentration.effects.values()].map(effect => effect.id)
  const endAll = async actor => { for (const id of holds(actor)) await actor.endConcentration(id) }
  const formulas = (whole = sheetOf()) => PARTS.map(id => rowIn(whole, id).rollFormula?.formula)
  /** Each part's own roll from the app, a 5 on its d8: its roll's formula and total. */
  const rolled = async (actorId = 'thorin') => {
    const rolls = []
    for (const activity of PARTS) {
      const made = await send({ id: `alone-${++ids}`, actorId, kind: 'formula', item: 'sands', activity, ...plain, dice: [d(8, 5)] })
      assert.equal(made.status, 'done', `${activity}: ${JSON.stringify(made)}`)
      rolls.push(...made.rolls.map(roll => [roll.formula, roll.total]))
    }
    return rolls
  }
  const asRolled = (...rows) => rows.map(formula => [formula, 5 + Number(formula.at(-1))])

  await endAll(thorin)
  sandsFor(thorin)
  const slotsBefore = ['spell1', 'spell2'].map(key => slotOf(thorin, key))
  const sands = thorin.items.get('sands')
  const first = sands.system.activities.get('sands-first')
  assert.deepEqual(formulas(), [OWN, OWN, OWN, OWN], "not held: each part's roll at the spell's own level")
  assert.deepEqual(await rolled(), asRolled(OWN, OWN, OWN, OWN), 'not held: rolled so')

  // Held at the 3rd, two levels above its own.
  let held = await thorin.beginConcentrating(first, { 'flags.dnd5e.scaling': 2 })
  const AT_THIRD = [OWN, HELD, OWN, OWN]
  assert.deepEqual(formulas(), AT_THIRD, "held at the 3rd: its shift's roll 1d8 + 3, its first part's, its forward's and the spell it casts' their own")
  assert.deepEqual(formulas(characterSheet(thorin)), AT_THIRD, 'to an app reading neither choices nor heldAt, the same')
  assert.deepEqual(rowIn(characterSheet(thorin, undefined, { heldAt: true }), 'sands-shift').rollFormula, { formula: HELD, name: 'Shift' }, 'to an app reading heldAt too, its name its own')
  // To one reading heldAt 2, what he concentrates on: at the 3rd, its shift alone spending a slot
  // while it isn't held, never its forward or the Cast that casts another spell from it.
  const kept = { id: held.id, name: 'Shifting Sands', item: 'sands' }
  assert.deepEqual([1, 2].map(heldAt => characterSheet(thorin, undefined, { heldAt }).concentration.effects), [[kept], [{ ...kept, level: 3, spendsSlot: ['sands-shift'] }]],
    'what he concentrates on, at heldAt 2, at the 3rd, its shift alone a slot while it is not held')
  assert.deepEqual(await rolled(), asRolled(...AT_THIRD), 'held at the 3rd: each rolled as its row has it')
  assert.deepEqual([holds(thorin), ['spell1', 'spell2'].map(key => slotOf(thorin, key))], [[held.id], slotsBefore], 'its concentration the same one, no slot spent')
  const shift = await send({ id: `alone-${++ids}`, actorId: 'thorin', kind: 'formula', item: 'sands', activity: 'sands-shift', ...plain, dice: [d(8, 5)] })
  const card = doneOf(shift)
  assert.deepEqual([card.flags.dnd5e.item.id, card.flags.dnd5e.activity.id, card.flags.dnd5e.activity.uuid], ['sands', 'sands-shift', sands.system.activities.get('sands-shift').uuid], "its card names the spell's own part, not a copy's")

  // Where the scaled copy can't be had, its shift's roll its own, on its row and as rolled.
  sands.clone = () => { throw new Error('no copy to be had') }
  assert.deepEqual(formulas(), [OWN, OWN, OWN, OWN], 'no copy to be had: its own, the sheet still built')
  assert.deepEqual(await rolled(), asRolled(OWN, OWN, OWN, OWN), 'no copy to be had: rolled so')
  delete sands.clone

  // Held at its own level, and no longer held: its own.
  await endAll(thorin)
  held = await thorin.beginConcentrating(first)
  assert.deepEqual([formulas(), await rolled()], [[OWN, OWN, OWN, OWN], asRolled(OWN, OWN, OWN, OWN)], 'held at its own level: its own')
  await endAll(thorin)
  assert.deepEqual([formulas(), await rolled()], [[OWN, OWN, OWN, OWN], asRolled(OWN, OWN, OWN, OWN)], 'no longer held: its own')
  for (const id of ['sands', 'echo']) thorin.items.delete(id)

  // Wren's, her forward at the 3rd, held at the spell's own level or not held.
  sandsFor(wren, 'pact')
  const AT_PACT = [OWN, OWN, HELD, OWN]
  assert.deepEqual([formulas(sheetOf(wren)), await rolled('wren')], [AT_PACT, asRolled(...AT_PACT)], "Wren's not held: her forward's at her pact slots' 3rd")
  await wren.beginConcentrating(wren.items.get('sands').system.activities.get('sands-first'))
  assert.deepEqual([formulas(sheetOf(wren)), await rolled('wren')], [AT_PACT, asRolled(...AT_PACT)], "Wren's held at its own level: her forward's at the 3rd still, never the level held")
  await endAll(wren)
  for (const id of ['sands', 'echo']) wren.items.delete(id)
  ok("a held spell's later part with a roll of its own: Shifting Sands held at the 3rd, its shift 1d8 + 3 on its row to every app, named as it is, and rolled so from the app, its card naming the spell's own part, no slot spent, its concentration the same one; its first part, its forward and the spell it casts 1d8 + 1, on the row and as rolled; to an app reading heldAt 2, what he concentrates on at level 3, its shift alone in spendsSlot, neither its forward nor its Cast; its own where the copy can't be had, held at its own level, and not held; Wren's forward at her pact slots' 3rd, 1d8 + 3, held at its own level or not held")
}

{
  // 18. A number alone (module 0.63.0): damage or healing that throws no dice, made on its own with
  // `dice` [], its card and its result that number, with no dice. Heroism, a 1st-level
  // concentration spell whose one part gives Thorin's modifier in temporary hit points, as the 2024
  // Heroism does: on its own with nothing spent; cast so at the 2nd, his one slot spent, its
  // concentration begun; and again while it's held, by that level's slot, for nothing, its
  // concentration the same one. Lasting Light, whose later part heals the level it's cast at and
  // his modifier, held at the 3rd. Mending Light, 5 at its own level and a die more each level
  // above, whose plan at the 2nd throws one. An Unarmed Strike, 1 and his Strength, on a critical
  // hit too, until its critical damage is a die. And the drake's own healing, a use spent. An empty
  // list is refused, as ever, wherever the plan throws any dice; so are dice where it throws none,
  // a die more where there's none to add to, and dice left out: nothing posted or spent. Under
  // Midi-QOL no workflow is made, and its damage roll modifiers, with no die to change, change
  // nothing.
  const { serializeMessage } = await import(`${MODULE}/scripts/chat-data.mjs`)
  const ashlands = getCampaigns().find(({ id }) => id === 'camp-a')
  const workflows = midi.made.length
  const holds = () => [...thorin.concentration.effects.keys()]
  for (const id of holds()) await thorin.endConcentration(id)
  setSlot(thorin, 'spell1', 2)
  setSlot(thorin, 'spell2', 1)
  const slots = () => ['spell1', 'spell2'].map(key => slotOf(thorin, key))
  const spell = (id, name, properties, activities) => thorin.items.set(id, new Item5e(thorin, { id, name, type: 'spell', system: { level: 1, method: 'spell', properties }, activities }))
  spell('heroism', 'Heroism', ['concentration'], [{ id: 'heroism-heal', type: 'heal', ability: 'wis', duration: { override: false }, healing: { custom: '@mod', types: ['temphp'] } }])
  spell('light', 'Lasting Light', ['concentration'], [
    { id: 'light-cast', type: 'utility', duration: { override: false } },
    { id: 'light-heal', type: 'heal', ability: 'wis', duration: { override: false }, healing: { custom: '@item.level + @mod' } },
  ])
  spell('mending', 'Mending Light', [], [{ id: 'mending-heal', type: 'heal', healing: { number: 0, bonus: '5', scaling: 1 } }])
  thorin.items.set('fists', new Item5e(thorin, weapon('fists', 'Unarmed Strike', { id: 'fists-hit', damage: [{ custom: '1 + @mod', types: ['slashing'] }] })))
  drake1.actor.items.set('scales', new Item5e(drake1.actor, feat('scales', 'Mending Scales',
    [{ id: 'scales-heal', type: 'heal', healing: { custom: '2' }, consumption: [{ type: 'itemUses', value: '1' }] }], { uses: { max: 2, spent: 0, recovery: [] } })))
  const rolling = (item, activity) => fields => aloneOf({ item, activity, dice: [], ...fields })
  const heroism = rolling('heroism', 'heroism-heal')
  const mending = rolling('mending', 'mending-heal')
  const strike = rolling('fists', 'fists-hit')
  const planOf = id => {
    const { normal, critical } = rowIn(sheetOf(), id).tableDamage
    return [normal, critical].map(plan => plan && [plan.plannable, ...plan.rolls.map(roll => [roll.formula, roll.dice])])
  }
  /** Each roll of its result, as its formula, its total and its dice, its card's the same. */
  const rolled = made => {
    const rolls = made.rolls.map(({ formula, total, dice }) => [formula, total, dice])
    assert.deepEqual(doneOf(made).rolls.map(roll => [roll.formula, roll.total, roll.dice]), rolls, 'its card the same as its result')
    return rolls
  }
  const kindOf = card => (DND5E6 ? card.type : card.flags.dnd5e.roll.type)
  const MODIFIER = [['2', 2, []]]

  // Heroism, not held: its plan with no dice; its healing card, naming no target, told to the app
  // as made on its own, with that number.
  assert.deepEqual(planOf('heroism-heal'), [[true, ['2', []]], null], "Heroism's plan: a number alone, no dice")
  let made = await heroism()
  let card = doneOf(made)
  assert.deepEqual([rolled(made), made.rolls[0].damageType, made.rolls[0].damageLabel, 'alone' in made], [MODIFIER, 'temphp', 'Temporary HP', false], 'its modifier in temporary hit points, named so, nothing to say of what was spent')
  assert.deepEqual([kindOf(card), card.flavor, chosenOf(card), cardTargets(card), card.author.id], ['healing', 'Heroism - Healing Roll · nothing spent', { consume: false }, [], 'alice'])
  const told = serializeMessage(card, ashlands)
  assert.deepEqual([told.alone, told.rolls], [true, made.rolls], "its chat message, made on its own, its roll the result's")
  assert.deepEqual([slots(), holds()], [[2, 1], []], 'nothing spent, nothing begun')

  // Cast so at the 2nd, then given again at the level its concentration says, that level's one slot
  // spent.
  made = await heroism({ slot: 'spell2', consume: true })
  card = doneOf(made)
  const held = holds()
  assert.deepEqual([rolled(made), made.alone, slots(), held.length], [MODIFIER, { spent: ['slot'], concentrating: true }, [2, 0], 1], 'cast at the 2nd: its slot spent, its concentration begun')
  assert.deepEqual([card.flavor, chosenOf(card)], ['Heroism - Healing Roll · 2nd Level · spell slot spent · concentrating', { level: 2, consume: true, spent: ['slot'], concentrating: true }])
  assert.deepEqual(characterSheet(thorin, undefined, { heldAt: 2 }).concentration.effects, [{ id: held[0], name: 'Heroism', item: 'heroism', level: 2, spendsSlot: [] }], 'held at the 2nd, to an app reading heldAt 2')
  made = await heroism({ slot: 'spell2' })
  card = doneOf(made)
  assert.deepEqual([rolled(made), card.flavor, 'alone' in made, slots(), holds()], [MODIFIER, 'Heroism - Healing Roll · 2nd Level · nothing spent', false, [2, 0], held], 'again while held: nothing spent, its concentration the same one')
  assert.equal(messageOf((await heroism({ typed: true })).id)?.flags['sending-stone'].typed, true, 'by a player who types their dice, though it has none')
  assert.deepEqual(rolled(await heroism({ modifiers: { maximize: true } })), MODIFIER, 'at its highest, the same')
  for (const id of held) await thorin.endConcentration(id)

  // Lasting Light's later part, held at the 3rd, its number at that level; with consume, no slot
  // spent and its concentration kept.
  const lit = await thorin.beginConcentrating(thorin.items.get('light').system.activities.get('light-cast'), { 'flags.dnd5e.scaling': 2 })
  made = await aloneOf({ item: 'light', activity: 'light-heal', consume: true, dice: [] })
  card = doneOf(made)
  assert.deepEqual([rolled(made), card.flavor, made.alone, slots(), holds()], [[['3 + 2', 5, []]], 'Lasting Light - Healing Roll · 3rd Level · nothing spent', { spent: [] }, [2, 0], [lit.id]], 'a held later part, at the 3rd')
  await thorin.endConcentration(lit.id)

  // Mending Light: no dice at its own level, and at the 2nd its die.
  assert.deepEqual(rowIn(sheetOf(), 'mending-heal').tableDamage.choices.map(({ level, normal }) => [level, normal.rolls.map(roll => [roll.formula, roll.dice])]), [[2, [['1d8 + 5', [{ faces: 8, number: 1 }]]]]], 'a die at the 2nd')
  assert.deepEqual([rolled(await mending()), doneOf(await mending({ slot: 'spell2', dice: [d(8, 4)] })).rolls[0].total], [[['5', 5, []]], 9], 'none at its own level, one at the 2nd')

  // The Unarmed Strike's damage, and a critical hit's, until its critical damage is a die.
  made = await strike()
  assert.deepEqual([rolled(made), kindOf(messageOf(made.id)), messageOf(made.id).flavor], [[['1 + 3', 4, []]], 'damage', 'Unarmed Strike - Damage Roll · nothing spent'], "damage that's a number alone")
  made = await strike({ critical: true })
  assert.deepEqual([rolled(made), made.rolls[0].critical], [[['1 + 3', 4, []]], true], "a critical hit's too")
  thorin.items.get('fists').updateSource({ 'system.activities.fists-hit': { criticalBonus: '1d6' } })
  assert.deepEqual(planOf('fists-hit'), [[true, ['1 + 3', []]], [true, ['1 + 3 + 1d6', [{ faces: 6, number: 1, added: true }]]]], 'its critical damage a die')
  assert.deepEqual([rolled(await strike()), doneOf(await strike({ critical: true, dice: [d(6, 5)] })).rolls[0].total], [[['1 + 3', 4, []]], 9], 'its own none still, a critical hit its die')

  // The drake's, on its token's creature, a use spent.
  made = await aloneOf({ actorId: 'arena-drake1', of: 'thorin', item: 'scales', activity: 'scales-heal', consume: true, dice: [] })
  card = doneOf(made)
  assert.deepEqual([rolled(made), card.flavor, made.alone, drake1.actor.items.get('scales').system.uses.spent, card.flags['sending-stone'].companion, card.author.id],
    [[['2', 2, []]], 'Mending Scales - Healing Roll · use spent', { spent: ['uses'] }, 1, 'arena-drake1', 'alice'], "a companion's, its use spent")

  if (MIDI) {
    thorin.effectsMade = [{ disabled: false, isSuppressed: false, system: { changes: [{ key: 'flags.midi-qol.rollModifiers.damage.all.all', value: 'min3', priority: 20 }] } }]
    assert.deepEqual([rolled(await heroism()), rolled(await strike())], [MODIFIER, [['1 + 3', 4, []]]], "Midi's min3, on dice alone")
    thorin.effectsMade = []
    assert.equal(midi.made.length, workflows, 'no workflow made')
  }

  // Refused, nothing posted or spent.
  const [posted, left] = [messages.size, slots()]
  for (const refused of [
    await rolling('longsword', 'ls-swing')(), await rolling('longsword', 'ls-swing')({ critical: true }), await rolling('cure', 'cure-heal')(),
    await rolling('hands', 'hands-save')({ consume: true }), await mending({ slot: 'spell2' }), await strike({ critical: true }),
    await heroism({ dice: [d(8, 5)] }), await heroism({ modifiers: { extra: 1 } }), await heroism({ dice: undefined }), await heroism({ dice: null }),
  ]) failedAs(refused, 'invalid', 'dice')
  assert.deepEqual([messages.size, slots()], [posted, left], 'nothing posted, nothing spent')

  for (const id of ['heroism', 'light', 'mending', 'fists']) thorin.items.delete(id)
  drake1.actor.items.delete('scales')
  setSlot(thorin, 'spell2', 1)
  ok(`a number alone, its dice []: Heroism's modifier in temporary hit points, dnd5e's healing card and the result that number with no dice, no target, told to the app as made on its own; cast so at the 2nd, its slot spent and concentration begun, and again while held at the 2nd for nothing, none of its slots left; a held later part at the 3rd, 3 + 2; an Unarmed Strike's 1 + 3, a critical hit's too; the drake's, its use spent; ${MIDI ? "no workflow made, Midi's modifiers changing nothing; " : ''}an empty list refused, invalid dice, wherever the plan throws any: a longsword's, its critical hit's, a heal's, with consume, at the level or on the critical hit that throws one; as are a die where it throws none, a die more, and dice left out, nothing posted or spent`)
}

{
  // 19. A number of dice that's worked out (module 0.64.0): one written as a sum in brackets, which
  // Foundry keeps as a roll of its own until the die is thrown. The 2014 Sleep's 5d8 and Color
  // Spray's 6d10, each with dice for a level above its own that there are none of at its own, and a
  // homebrew spell's d6 for each of its levels, are on their rows as they come to, and rolled so
  // from the app; the 2024 Mirror Image throws a d6 for each image left, the highest kept, and has
  // no roll with none. Of a table of formulas, each is worked out, or stays as it's written and is
  // refused: a number itself rolled, below 0, not whole, or that can't be worked out at all, a die
  // within brackets, its size a sum, more dice than a player rolls, and a d3. And damage so
  // written: on its own at its level and at a slot's, critical, with a die more, of another die and
  // at its highest; a use's; and an attack's, as under the 2024 True Strike, which dnd5e 5 works
  // out and dnd5e 6 for a critical hit alone, with critical damage of its own, and with a critical
  // hit's extra die on a first die there are none of. All of it twice: a sum not worked out yet
  // says its total is nothing, or 0.
  const has = data => thorin.items.set(data.id, new Item5e(thorin, data))
  const spell = (id, name, level, activity) => has({ id, name, type: 'spell', system: { level, method: 'spell', properties: [] }, activities: [activity] })
  const utility = (id, formula) => ({ id, type: 'utility', duration: { override: false }, formula })
  const custom = (formula, type) => ({ custom: { enabled: true, formula }, types: [type] })
  const strikes = level => `(floor((${level} + 1) / 6))d6[radiant]`
  const images = count => { thorin.flags['dnd-players-handbook'] = count ? { mirrorImages: count } : {} }
  const formulaOn = id => rowIn(sheetOf(), id).rollFormula?.formula ?? null
  const formula = (item, activity, dice, fields) => send({ id: `alone-${++ids}`, actorId: 'thorin', kind: 'formula', item, activity, ...plain, dice, ...fields })
  /** What came of a roll: its status and why, or each roll's formula and total. */
  const cameTo = made => ((made.status === 'done') ? made.rolls.map(roll => `${roll.formula} = ${roll.total}`) : [made.status, made.reason, made.error])
  const refusedAs = (reason, error = null) => ['failed', reason, error]
  /** An attack on the goblin, then its damage with these dice: the plan told, what it came to. */
  const struck = async (item, activity, d20, dice) => {
    const hit = await send({ id: `atk-${++ids}`, actorId: 'thorin', kind: 'attack', item, activity, target: { combatId: 'fight', combatantId: 'cb-gob' }, ...plain, dice: [d(20, d20)] })
    const dealt = await send({ id: `dmg-${++ids}`, actorId: 'thorin', kind: 'damage', use: hit.id, dice })
    return [hit.damage.plannable, hit.damage.rolls.map(roll => [roll.formula, roll.dice.map(die => `${die.number}d${die.faces}`).join(' ')]), cameTo(dealt)]
  }
  const flagsBefore = thorin.flags
  thorin.flags = { ...flagsBefore }

  for (const zero of [false, true]) {
    core.zeroTotal = zero
    const told = what => `${what}, a sum's total ${zero ? 0 : 'nothing'} until it is worked out`
    const is = (value, expected, what) => assert.deepEqual(value, expected, told(what))

    // Each row's own roll, and rolled from the app.
    spell('sleep', 'Sleep', 1, utility('sleep-cast', '5d8 + (@scaling.increase * 2)d8'))
    spell('spray', 'Color Spray', 1, utility('spray-cast', '6d10 + (@scaling.increase * 2)d10'))
    spell('brew', 'Brew', 2, utility('brew-cast', '(@item.level)d6'))
    is(['sleep-cast', 'spray-cast', 'brew-cast'].map(formulaOn), ['5d8', '6d10', '2d6'], 'on their rows')
    is(cameTo(await formula('sleep', 'sleep-cast', [d(8, 1, 2, 3, 4, 5)])), ['5d8 = 15'], 'Sleep, five d8')
    is(cameTo(await formula('sleep', 'sleep-cast', [d(8, 1, 2, 3, 4, 5), d(8, 6, 7)])), refusedAs('dice'), 'Sleep, seven')
    is(cameTo(await formula('brew', 'brew-cast', [d(6, 4, 5)])), ['2d6 = 9'], 'a d6 for each of its levels')

    // Mirror Image: none, three, two as one falls after three are thrown, and none.
    images(0)
    spell('mirror', 'Mirror Image', 2, utility('mirror-cast', '(@flags.dnd-players-handbook.mirrorImages)d6kh'))
    is([formulaOn('mirror-cast'), cameTo(await formula('mirror', 'mirror-cast', [d(6, 3)]))], [null, refusedAs('activity')], 'no images yet')
    images(3)
    is(formulaOn('mirror-cast'), '3d6kh', 'three images')
    const typed = await formula('mirror', 'mirror-cast', [d(6, 1, 5, 2)], { typed: true })
    is([cameTo(typed), doneOf(typed).rolls[0].dice.map(die => die.results.map(({ result, active }) => [result, active]))], [['3d6kh = 5'], [[[1, false], [5, true], [2, false]]]], 'typed, the highest kept')
    images(2)
    const posted = messages.size
    is([cameTo(await formula('mirror', 'mirror-cast', [d(6, 1, 5, 2)])), messages.size], [refusedAs('dice'), posted], 'three thrown, two left: nothing posted')
    is([formulaOn('mirror-cast'), cameTo(await formula('mirror', 'mirror-cast', [d(6, 1, 2)]))], ['2d6kh', ['2d6kh = 2']], 'two, thrown again')
    images(0)
    is([formulaOn('mirror-cast'), cameTo(await formula('mirror', 'mirror-cast', [d(6, 3)]))], [null, refusedAs('activity')], 'none left')

    // Whatever else a formula may hold: [it, its row's, the dice thrown for it, what they come to],
    // or with no dice, refused.
    for (const [written, shown, dice, total] of [
      ['2d6 - (1 + 1)d4', '2d6 - 2d4', [d(6, 4, 5), d(4, 1, 2)], 6],
      ['(0)d6 + 1d4 + 2', '1d4 + 2', [d(4, 3)], 5],
      ['1d4 - (0)d6 + 2', '1d4 + 2', [d(4, 3)], 5],
      ['(0)d6 + (0)d8 + 1d4', '1d4', [d(4, 3)], 3],
      ['1d4 + (0)d6 + (0)d8', '1d4', [d(4, 3)], 3],
      ['1d8 + 0d6', '1d8', [d(8, 3)], 3],
      ['(0)d8 - 1d4', '0d8 - 1d4', [d(4, 3)], -3],
      ['(2)d20kl + 1', '2d20kl + 1', [d(20, 14, 6)], 7],
      ['(1 + 2)d6r<=2kh2', '3d6r<=2kh2', [d(6, 3, 4, 5)], 9],
      ['1d(2 * 3) + 1', '1d6 + 1', [d(6, 4)], 5],
      ['1d(2 * 3)[fire] + 1', '1d6[fire] + 1', [d(6, 4)], 5],
      ['(floor(7 / 2))d8', '3d8', [d(8, 1, 2, 3)], 6],
      ['(max(1, 3))d8[fire]', '3d8[fire]', [d(8, 1, 2, 3)], 6],
      ['1d8 + (round(5 / 2))', '1d8 + (round(5 / 2))', [d(8, 3)], 6],
      ['(0)d6', null],
      ['- (0)d6', null],
      ['(1d4)d6', '(1d4)d6'],
      ['(0)d8 + (1d4)d6', '(1d4)d6'],
      ['(1 + 1)d8 + (1d4)d6', '2d8 + (1d4)d6'],
      ['1d(1d4 + 4)', '1d(1d4 + 4)'],
      ['1d6 + (1d(4 + 4))', '1d6 + (1d(4 + 4))'],
      ['(2 - 3)d10', '(2 - 3)d10'],
      ['(3 / 2)d10', '(3 / 2)d10'],
      ['(1 / 0)d10', '(1 / 0)d10'],
      ['(6 * 7)d6', '42d6'],
      ['1d(3)', '1d3'],
    ]) {
      spell('odd', 'Odd', 1, utility('odd-cast', written))
      is(formulaOn('odd-cast'), shown, `${written}, on its row`)
      is(cameTo(await formula('odd', 'odd-cast', dice ?? [d(6, 1)])), dice ? [`${shown} = ${total}`] : refusedAs('activity'), `${written}, rolled`)
    }
    // One bound by another operator isn't left out. dice-core.mjs reads none: each is put in here.
    for (const [written, at, shown] of [['2 + (0)d6 + 1', 1, '2 * 0d6 + 1'], ['1d8 + (0)d6 + 2', 3, '1d8 + 0d6 * 2']]) {
      const bound = new BasicRoll(written)
      bound.terms[at].operator = '*'
      workOutDice(bound, { drop: true })
      is(bound.formula, shown, shown)
    }
    spell('odd', 'Odd', 1, utility('odd-cast', '(1 + 1)d6r<=2'))
    is(cameTo(await formula('odd', 'odd-cast', [d(6, 1, 5)], { typed: true, rerolls: 'kept' })), ['2d6 = 6'], 'typed, its rerolls made at the table')

    // Damage on its own.
    const planOf = id => { const { normal, critical } = rowIn(sheetOf(), id).tableDamage; return [normal, critical].map(plan => plan && [plan.plannable, ...plan.rolls.map(roll => [roll.formula, roll.dice])]) }
    const SIXES = number => [{ faces: 6, number }]
    spell('pyre', 'Pyre', 1, { id: 'pyre-save', type: 'save', save: ['dex'], dc: 13, damage: [custom('(@item.level)d6', 'fire')] })
    has(feat('frenzy', 'Frenzy', [{ id: 'frenzy-hit', type: 'damage', criticalAllow: true, damage: [custom('(1 + 1)d(2 * 3) + 2', 'slashing')] }]))
    is([planOf('pyre-save'), rowIn(sheetOf(), 'pyre-save').tableDamage.choices.map(({ level, normal }) => [level, normal.rolls[0].dice])], [[[true, ['1d6', SIXES(1)]], null], [[2, SIXES(2)]]], "a save's plan, at its level and the 2nd")
    is(cameTo(await aloneOf({ item: 'pyre', activity: 'pyre-save', slot: 'spell2', dice: [d(6, 4, 3)] })), ['2d6 = 7'], 'at the 2nd')
    is([planOf('frenzy-hit'), rowIn(sheetOf(), 'frenzy-hit').tableDamage.critical.rolls[0].perDie], [[[true, ['2d6 + 2', SIXES(2)]], [true, ['4d6 + 2', SIXES(4)]]], 2], "a feature's plan, and its critical hit's")
    const frenzy = fields => aloneOf({ item: 'frenzy', activity: 'frenzy-hit', ...fields })
    is(cameTo(await frenzy({ dice: [d(6, 1, 2)] })), ['2d6 + 2 = 5'], 'on its own')
    is(cameTo(await frenzy({ critical: true, dice: [d(6, 1, 2, 3, 4)] })), ['4d6 + 2 = 12'], 'critical')
    is(cameTo(await frenzy({ modifiers: { extra: 1 }, dice: [d(6, 1, 2, 3)] })), ['3d6 + 2 = 8'], 'a die more')
    is(cameTo(await frenzy({ critical: true, modifiers: { extra: 1, faces: 8 }, dice: [d(8, 1, 2, 3, 4, 5, 6)] })), ['6d8 + 2 = 23'], 'critical, a die more, d8s')
    is(cameTo(await frenzy({ modifiers: { maximize: true }, dice: [d(6, 6, 6)] })), ['2d6 + 2 = 14'], 'at its highest')

    // A use's damage at the 2nd, planned, and rolled; under Midi-QOL its workflow rolls it itself.
    setSlot(thorin, 'spell2', 1)
    const used = await send({ id: `use-${++ids}`, actorId: 'thorin', kind: 'use', item: 'pyre', activity: 'pyre-save', targets: [], slot: 'spell2' })
    is([used.status, used.damage?.plannable, used.damage?.rolls.map(roll => [roll.formula, roll.dice])], ['done', true, [['2d6', SIXES(2)]]], "a use's at the 2nd")
    if (!MIDI) is(cameTo(await send({ id: `dmg-${++ids}`, actorId: 'thorin', kind: 'damage', use: used.id, ...plain, dice: [d(6, 4, 5)] })), ['2d6 = 9'], "the use's, rolled")
    setSlot(thorin, 'spell2', 1)

    // An attack's: True Strike's radiant dice in a longbow's one part, at the 5th level, and in an
    // axe's part of its own, at the 5th and the 1st; and an axe's own critical damage.
    has(weapon('truebow', 'Longbow of True Strike', { id: 'truebow-shot', ability: 'dex', damage: [{ number: 1, denomination: 8, bonus: `@mod + ${strikes(5)}`, types: ['piercing'] }] }))
    const axe = (level, fields) => has(weapon('trueaxe', 'Axe of True Strike', { id: 'trueaxe-swing', damage: [{ number: 1, denomination: 8, bonus: '@mod', types: ['slashing'] }, custom(strikes(level), 'radiant')], ...fields }))
    is(await struck('truebow', 'truebow-shot', 15, [d(8, 4), d(6, 5)]), [true, [['1d8 + 2 + 1d6[radiant]', '1d8 1d6']], ['1d8 + 2 + 1d6[radiant] = 11']], "a bow's hit")
    is(await struck('truebow', 'truebow-shot', 20, [d(8, 4, 3), d(6, 5, 2)]), [true, [['2d8 + 2 + 2d6[radiant]', '2d8 2d6']], ['2d8 + 2 + 2d6[radiant] = 16']], "a bow's critical hit")
    axe(5)
    is(await struck('trueaxe', 'trueaxe-swing', 15, [d(8, 4), d(6, 5)]), [true, [['1d8 + 3', '1d8'], ['1d6[radiant]', '1d6']], ['1d8 + 3 = 7', '1d6[radiant] = 5']], "an axe's hit")
    axe(1)
    is(await struck('trueaxe', 'trueaxe-swing', 15, [d(8, 4)]), [true, [['1d8 + 3', '1d8'], ['0d6[radiant]', '']], ['1d8 + 3 = 7', '0d6[radiant] = 0']], "an axe's hit at the 1st level, no radiant die")
    axe(1, { criticalBonus: '(1 + 1)d6' })
    is(await struck('trueaxe', 'trueaxe-swing', 20, [d(8, 4, 3), d(6, 5, 2)]), [true, [['2d8 + 3 + 2d6', '2d8 2d6'], ['0d6[radiant]', '']], ['2d8 + 3 + 2d6 = 17', '0d6[radiant] = 0']], 'its own critical damage')
    // Damage keeps a die there are none of: a critical hit's extra die goes to the first die, which
    // is that one here.
    thorin.flags.dnd5e = { ...flagsBefore.dnd5e, meleeCriticalDamageDice: 1 }
    has(weapon('trueaxe', 'Axe of True Strike', { id: 'trueaxe-swing', damage: [custom('(0)d6 + 1d8', 'slashing')] }))
    is(await struck('trueaxe', 'trueaxe-swing', 20, [d(6, 5), d(8, 4, 3)]), [true, [['1d6 + 2d8', '1d6 2d8']], ['1d6 + 2d8 = 12']], "a critical hit's extra die, on a first there are none of")
    delete thorin.flags.dnd5e.meleeCriticalDamageDice
    // One whose number is itself rolled, or isn't whole, is the game's to throw still, and so is
    // one within brackets, its size a sum.
    for (const [written, d20] of [['(1d4)d6', 15], ['(1d4)d6', 20], ['(5 / 2)d6', 15], ['(1d(2 * 3))', 15]]) {
      has(weapon('trueaxe', 'Axe of True Strike', { id: 'trueaxe-swing', damage: [custom(written, 'radiant')] }))
      const [plannable, , made] = await struck('trueaxe', 'trueaxe-swing', d20, [])
      is([plannable, made.map(each => / = \d+$/.test(each))], [false, [true]], `${written}, the game's to throw, on a ${d20}: ${made.join(', ')}`)
    }
  }

  core.zeroTotal = false
  thorin.flags = flagsBefore
  for (const id of ['sleep', 'spray', 'brew', 'mirror', 'odd', 'pyre', 'frenzy', 'truebow', 'trueaxe']) thorin.items.delete(id)
  ok("a number of dice that's worked out, with a sum's total nothing or 0 until it is: Sleep's 5d8 + (0 * 2)d8 5d8 on its row and rolled from the app, seven refused, Color Spray's 6d10, a homebrew spell's d6 for each of its levels; Mirror Image's 3d6kh with three images, typed, the highest kept, three dice refused as one falls, nothing posted, 2d6kh with two, no roll with none; dice added, taken away and none of, one and two of those, kept high and low, rerolled, a size and a function worked out, a flavor kept; a number itself rolled, below 0, not whole or none at all as written and refused, as is a die within brackets whose size is a sum, but not round()'s d, 42d6 and a d3 refused; damage on its own at its level and the 2nd, critical, a die more, d8s, at its highest; a use's; and an attack's under True Strike, a bow's and an axe's, a hit and a critical hit, no die of it at the 1st level, with critical damage of its own, and with a critical hit's extra die on a first there are none of")
}

{
  // 20. The level a utility was last used at (module 0.64.0): a roll of its own that reads its
  // level, on its row and as it's rolled from the app, as far above its item's own as its newest
  // use's card says, until its character uses anything else or rests, or the card is deleted; and
  // the card alone sends the sheet again, as a use that spends nothing changes nothing else. Sleep
  // cast with a 2nd-level slot throws two d8 more, a group of their own, as on its card in Foundry:
  // from the app or by hand, Wren's at her pact slot's 3rd, a rod's for a charge more; and so do a
  // feature's d6 for each charge spent, a companion's, its token's creature's own, and a number
  // alone. The card of a character's token that isn't linked to them is theirs all the same. A
  // wand's Sleep is at the level the wand casts it at, used or not, and a held spell's later part
  // stays at the level held. Damage on its own isn't a use; and only the very part used counts,
  // never another of its spell's, nor another item's, whose id is the same here: the one dnd5e's
  // own items give their one part. A card that can't be read leaves the sheet whole, at the spell's
  // own level; an older one does nothing, unreadable or last in the log.
  const PART = 'dnd5eactivity000'
  const has = (actor, data) => actor.items.set(data.id, new Item5e(actor, data))
  const utility = (formula, fields = {}) => ({ id: PART, type: 'utility', duration: { override: false }, formula, ...fields })
  const spell = (id, name, activities, fields = {}, flags = {}) => ({ id, name, type: 'spell', flags, system: { level: 1, method: 'spell', properties: [], ...fields }, activities })
  const sleep = (id = 'sleep', fields = {}, flags = {}) => spell(id, 'Sleep', [utility('5d8 + (@scaling.increase * 2)d8', { rollName: 'Affected Hit Points' })], fields, flags)
  // Each charge spent scales it by one more.
  const consumption = [{ type: 'itemUses', value: '1', scaling: { mode: 'amount', formula: '1' } }]
  const uses = { max: 9, spent: 0, recovery: [] }
  const charged = (id, name, formula) => feat(id, name, [utility(formula, { scaling: { allowed: true, max: '3' }, consumption })], { uses })
  /** An item that casts Sleep at a level, and the copy of the spell dnd5e keeps for it. */
  const casts = (id, name, level, scaling) => {
    has(thorin, { id, name, type: 'equipment', system: { properties: [], quantity: 1, uses }, activities: [{ id: `${id}-cast`, type: 'cast', spell: { level }, scaling, consumption }] })
    has(thorin, sleep(`${id}-sleep`, {}, { dnd5e: { cachedFor: `.Item.${id}.Activity.${id}-cast` } }))
  }
  const formulaOn = (whole, id) => rowIn(whole, id)?.rollFormula?.formula ?? null
  const now = (id, actor = thorin) => formulaOn(sheetOf(actor), id)
  const slotsFull = () => { setSlot(thorin, 'spell1', 2); setSlot(thorin, 'spell2', 1) }

  /** A use made from the app. */
  const use = async (item, { actorId = 'thorin', activity = PART, ...fields } = {}) => {
    slotsFull()
    const made = await send({ id: `use-${++ids}`, actorId, kind: 'use', item, activity, targets: [], ...fields })
    assert.equal(made.status, 'done', `${item}: ${JSON.stringify(made)}`)
  }
  const fresh = () => use('fresh', { activity: 'fresh-use' })
  /** A use made by hand in Foundry that spends nothing: its card is all it leaves. */
  const byHand = (actor, item, usage, activity = PART) => actor.items.get(item).system.activities.get(activity).use({ consume: false, ...usage }, { configure: false }, {})
  const sleepByHand = () => byHand(thorin, 'sleep', { spell: { slot: 'spell2' } })
  const lastCard = () => [...messages.values()].filter(message => message.type === 'usage').at(-1)
  /** A card deleted as Foundry deletes one: gone from the log, then the hook. */
  const cardDeleted = card => {
    messages.delete(card.id)
    return Hooks.callAll('deleteChatMessage', card, {}, 'gm')
  }
  /** What came of a roll from the app: each roll's formula and total, or its status and why. */
  const rolled = async (item, dice, { actorId = 'thorin', activity = PART } = {}) => {
    const made = await send({ id: `alone-${++ids}`, actorId, kind: 'formula', item, activity, ...plain, dice })
    return (made.status === 'done') ? made.rolls.map(roll => `${roll.formula} = ${roll.total}`) : [made.status, made.reason, made.error]
  }
  /** What a change sends Ashlands: how many of Thorin's sheets, and Sleep's roll on the last. */
  const after = async change => {
    await settle()
    const from = app.events.length
    await change()
    await settle()
    const sheets = app.events.slice(from).filter(e => (e.type === 'character.updated') && (e.campaign.id === 'camp-a') && (e.data.character.id === 'thorin'))
    return [sheets.length, formulaOn(sentSheet(), 'sleep')]
  }
  const OWN = '5d8'
  const SECOND = '5d8 + 2d8'
  const THIRD = '5d8 + 4d8'
  const FIVE = [d(8, 1, 2, 3, 4, 5)]
  const SEVEN = [...FIVE, d(8, 6, 7)]
  const NINE = [...FIVE, d(8, 1, 1, 1, 1)]
  const REFUSED = ['failed', 'dice', null]

  // Cast from the app with a 2nd-level slot, and again at its own level.
  has(thorin, sleep())
  has(thorin, spell('spray', 'Color Spray', [utility('6d10 + (@scaling.increase * 2)d10')]))
  assert.deepEqual([now('sleep'), now('spray'), await rolled('sleep', SEVEN)], [OWN, '6d10', REFUSED], 'not cast yet')
  assert.equal((await after(() => use('sleep', { slot: 'spell2' })))[1], SECOND, 'cast at the 2nd')
  assert.deepEqual([rowIn(sentSheet(), 'sleep').rollFormula.name, formulaOn(sentSheet(), 'spray')], ['Affected Hit Points', '6d10'], 'its name kept, another spell as it was')
  assert.deepEqual([await rolled('sleep', SEVEN), await rolled('sleep', FIVE), await rolled('sleep', [...FIVE, d(8, 1, 1, 1)])], [[`${SECOND} = 28`], REFUSED, REFUSED], 'seven d8, not five or eight')
  assert.deepEqual([now('sleep'), await rolled('sleep', SEVEN)], [SECOND, [`${SECOND} = 28`]], 'still so once rolled')
  assert.equal((await after(() => use('sleep', { slot: 'spell1' })))[1], OWN, 'cast again at the 1st')
  assert.deepEqual([await rolled('sleep', SEVEN), await rolled('sleep', FIVE)], [REFUSED, [`${OWN} = 15`]], 'five d8 again')

  // By hand, and all that ends it, or doesn't: each sheet sent for its card alone, none unchanged.
  assert.deepEqual(await after(sleepByHand), [1, SECOND], 'by hand at the 2nd')
  assert.deepEqual([await after(fresh), await after(fresh)], [[1, OWN], [0, OWN]], 'something else used, twice')
  await sleepByHand()
  const cast = lastCard()
  assert.equal((await itemDamage()).status, 'done')
  assert.equal(now('sleep'), SECOND, 'damage on its own')
  let rest = null
  const rests = async () => { rest = await ChatMessage.create({ type: 'rest', speaker: ChatMessage.getSpeaker({ actor: thorin }), system: { type: 'long' } }) }
  assert.deepEqual([await after(rests), await after(() => cardDeleted(rest))], [[1, OWN], [1, SECOND]], "a rest, and its card deleted")
  assert.deepEqual(await after(() => cardDeleted(cast)), [1, OWN], 'its own card deleted')
  await sleepByHand()
  const struck = await send({ id: `atk-${++ids}`, actorId: 'thorin', kind: 'attack', item: 'longsword', activity: 'ls-swing', target: { combatId: 'fight', combatantId: 'cb-gob' }, ...plain, dice: [d(20, 15)] })
  assert.deepEqual([struck.status, now('sleep')], ['done', OWN], 'an attack')
  await sleepByHand()
  await byHand(thorin, 'spray', { spell: { slot: 'spell2' } })
  assert.deepEqual([now('sleep'), now('spray')], [OWN, '6d10 + 2d10'], 'another spell cast at the 2nd')
  // Damage, which can be made at any slot's level, keeps its spell's own on its row.
  const lance = () => rowIn(sheetOf(), 'lance-hit').damage.map(each => each.formula)
  const own = lance()
  await byHand(thorin, 'lance', { spell: { slot: 'spell2' } }, 'lance-hit')
  assert.deepEqual([lastCard().system.scaling, lance()], [1, own], 'a spell of damage cast at the 2nd, its row as it was')

  // Cast at the 2nd with no token on the scene, then at the 1st with one that isn't linked to him:
  // Foundry names that token on his use's card, which is his all the same.
  await sleepByHand()
  assert.deepEqual([now('sleep'), lastCard().getAssociatedActor()], [SECOND, thorin], 'at the 2nd, with no token')
  thorin.make = () => { const his = new Actor5e({ id: 'thorin', name: 'Thorin' }); equip(his, { items: [sleep()] }); return his }
  thorin.speakerToken = placeToken(arena, thorin, { id: 'thorin1' })
  assert.deepEqual(await after(() => byHand(thorin, 'sleep', { spell: { slot: 'spell1' } })), [1, OWN], 'at the 1st, his token not linked to him')
  assert.equal(lastCard().getAssociatedActor().uuid, 'Scene.arena.Token.thorin1.Actor.thorin')
  assert.deepEqual([await rolled('sleep', SEVEN), await rolled('sleep', FIVE)], [REFUSED, [`${OWN} = 15`]], 'five d8, his token not linked to him')
  delete thorin.make
  arena.tokens.delete('thorin1')
  // Cast at the 2nd as himself, then in a form, whose token his own becomes: at the 2nd there too.
  thorin.speakerToken = placeToken(arena, thorin, { id: 'thorin2', actorLink: true })
  await sleepByHand()
  const form = add(new Actor5e({ id: 'form', name: 'Wolf' }))
  equip(form, { items: [sleep()] })
  thorin.speakerToken.actorId = form.id
  assert.deepEqual([now('sleep', form), lastCard().speaker.actor], [SECOND, 'thorin'], 'cast as himself, in a form since')
  delete thorin.speakerToken
  arena.tokens.delete('thorin2')
  game.actors.delete('form')

  // Each character's own: Wren's Sleep has the same ids.
  await sleepByHand()
  has(wren, sleep('sleep', { method: 'pact' }))
  setSlot(wren, 'pact', 1)
  assert.equal(now('sleep', wren), OWN, "Wren's, not cast yet")
  await use('sleep', { actorId: 'wren', slot: 'pact' })
  assert.deepEqual([now('sleep', wren), now('sleep')], [THIRD, SECOND], "Wren's cast at the 3rd, Thorin's as it was")
  assert.deepEqual(await rolled('sleep', NINE, { actorId: 'wren' }), [`${THIRD} = 19`], "Wren's nine d8")
  wren.items.delete('sleep')
  setSlot(wren, 'pact', 1)

  // The drake's, on its token's creature: its own pane's sheet sent, and its base's roll as it was.
  for (const actor of [drake, drake1.actor]) has(actor, charged('sparks', 'Sparks', '(@scaling)d6'))
  await settle()
  const from = app.events.length
  await byHand(drake1.actor, 'sparks', { scaling: 2 })
  await settle()
  const panes = app.events.slice(from).filter(e => (e.type === 'companion.updated') && (e.campaign.id === 'camp-a')).map(e => [e.data.companion.key, formulaOn(e.data.sheet, 'sparks')])
  assert.deepEqual([panes, now('sparks', drake), now('sleep')], [[['arena-drake1', '3d6']], '1d6', SECOND], "the drake's for three charges")
  for (const actor of [drake, drake1.actor]) actor.items.delete('sparks')

  // Anything else's, each for as long as it's the last used.
  has(thorin, charged('orb', 'Orb of Sparks', '(@scaling)d6'))
  has(thorin, charged('stone', 'Ioun Stone', '@scaling'))
  has(thorin, spell('rays', 'Scorching Ray', [utility('@item.level + 1')]))
  casts('wand', 'Wand of Sleep', 3)
  casts('rod', 'Rod of Sleep', 1, { allowed: true })
  const ROWS = ['orb', 'stone', 'rays', 'wand-cast', 'rod-cast']
  const OWNS = ['1d6', '1', '1 + 1', THIRD, OWN]
  const rows = () => ROWS.map(id => now(id))
  const but = (id, formula) => OWNS.map((own, at) => ((ROWS[at] === id) ? formula : own))
  assert.deepEqual(rows(), OWNS, 'none of them used yet')
  await byHand(thorin, 'orb', { scaling: 2 })
  assert.deepEqual([rows(), await rolled('orb', [d(6, 1, 2, 3)])], [but('orb', '3d6'), ['3d6 = 6']], "a feature's for three charges")
  await byHand(thorin, 'stone', { scaling: 2 })
  assert.deepEqual(rows(), but('stone', '3'), 'a number alone, for three charges')
  await use('rays', { slot: 'spell2' })
  assert.deepEqual(rows(), but('rays', '2 + 1'), 'a number alone, at the 2nd')
  await use('wand', { activity: 'wand-cast' })
  assert.deepEqual([rows(), await rolled('wand', NINE, { activity: 'wand-cast' })], [OWNS, [`${THIRD} = 19`]], "the wand's, at its own 3rd")
  await use('rod', { activity: 'rod-cast', slot: 'spell2' })
  assert.deepEqual([rows(), await rolled('rod', SEVEN, { activity: 'rod-cast' })], [but('rod-cast', SECOND), [`${SECOND} = 28`]], "the rod's, for a charge more")
  for (const id of ['orb', 'stone', 'rays', 'wand', 'wand-sleep', 'rod', 'rod-sleep']) thorin.items.delete(id)

  // A held spell's parts, before and after something else is used, and once it's let go; and those
  // of a spell that isn't held, whose dice are a part it isn't cast by.
  const letGo = async () => { for (const id of [...thorin.concentration.effects.keys()]) await thorin.endConcentration(id) }
  await letGo()
  has(thorin, spell('dust', 'Dust', [utility('(@item.level)d8'), utility('(@item.level)d8', { id: 'dust-shift' })], { properties: ['concentration'] }))
  has(thorin, spell('moths', 'Moths', [{ id: 'moths-cast', type: 'utility' }, utility('(@item.level)d8', { id: 'moths-sting' })]))
  const parts = () => ['dust', 'dust-shift', 'moths-sting'].map(id => now(id))
  await use('dust', { slot: 'spell2' })
  assert.deepEqual(parts(), ['2d8', '2d8', '1d8'], 'cast at the 2nd, and held')
  await use('moths', { activity: 'moths-cast', slot: 'spell2' })
  assert.deepEqual(parts(), ['1d8', '2d8', '1d8'], 'still held, another cast at the 2nd since')
  await byHand(thorin, 'dust', { spell: { slot: 'spell1' }, concentration: { begin: false } }, 'dust-shift')
  assert.deepEqual([lastCard().system.scaling ?? 0, parts()], [0, ['1d8', '2d8', '1d8']], 'still held, its later part used by hand at its own level')
  assert.deepEqual(await rolled('dust', [d(8, 1, 2)], { activity: 'dust-shift' }), ['2d8 = 3'], 'and rolled at the level held')
  await letGo()
  assert.deepEqual(parts(), ['1d8', '1d8', '1d8'], 'let go')
  for (const id of ['dust', 'moths']) thorin.items.delete(id)

  // Its card unreadable, as one can be whose item its use used up, his hit points changed then.
  const { hp } = thorin.system.attributes
  const hurt = by => () => {
    hp.value -= by
    return Hooks.callAll('updateActor', thorin, { system: { attributes: { hp: { value: hp.value } } } })
  }
  await sleepByHand()
  const card = lastCard()
  card.getAssociatedActivity = () => { throw new Error('An item that cannot be made again') }
  assert.deepEqual([await after(hurt(1)), sentSheet().hp.value, await rolled('sleep', FIVE)], [[1, OWN], hp.value, [`${OWN} = 15`]], 'its card unreadable')
  delete card.getAssociatedActivity
  assert.deepEqual(await after(hurt(-1)), [1, SECOND], 'its card read again')
  // An older card isn't asked whose it is: one whose token can't be made again does nothing.
  const [oldest] = [...messages.values()].filter(message => message.type === 'usage')
  oldest.getAssociatedActor = () => { throw new Error('A token that cannot be made again') }
  assert.deepEqual([now('sleep'), await rolled('sleep', SEVEN)], [SECOND, [`${SECOND} = 28`]], "an older one's token unreadable")
  delete oldest.getAssociatedActor
  // Nor does a newer one of another creature's, whose token Foundry would build it from to say so.
  const stray = await ChatMessage.create({ type: 'rest', speaker: { scene: 'arena', token: 'rat1', actor: 'rat', alias: 'Rat' }, system: { type: 'short' } })
  const rat = placeToken(arena, { id: 'rat', name: 'Rat' }, { id: 'rat1' })
  Object.defineProperty(rat, 'actor', { get() { throw new Error('A creature built to say whose a card is') } })
  assert.deepEqual([now('sleep'), await rolled('sleep', SEVEN)], [SECOND, [`${SECOND} = 28`]], "another creature's, never built")
  arena.tokens.delete('rat1')
  messages.delete(stray.id)

  // An older card last in the log, as it might be once the Gamemaster's page is loaded again.
  await fresh()
  card.timestamp -= 60_000
  messages.delete(card.id)
  messages.set(card.id, card)
  assert.deepEqual([now('sleep'), await rolled('sleep', FIVE)], [OWN, [`${OWN} = 15`]], 'an older card last in the log')

  for (const id of ['sleep', 'spray']) thorin.items.delete(id)
  slotsFull()
  ok("the level last used at: Sleep cast from the app with a 2nd-level slot 5d8 + 2d8 on its row and as rolled, seven d8 taken and five or eight refused, still so once rolled, its name kept and another spell as it was; cast again at the 1st, 5d8; cast by hand in Foundry with nothing spent, its sheet sent for its card alone; 5d8 again once something else is used, an attack and another spell's part of the same id among them, after a rest, and with its card deleted, each sent for the card alone and never one unchanged, not for damage on its own; cast at the 1st with a token not linked to him, whose card it is, 5d8, five d8 taken and seven refused; cast as himself at the 2nd, the same in a form his token becomes; Wren's at her pact slot's 3rd 5d8 + 4d8, Thorin's as it was; the drake's for three charges 3d6, in its own pane alone; so a feature's, a number alone and a rod's for a charge more, and a wand's always at its own 3rd; a held spell's first part at the level just cast, its later part at the level held, and a part its spell isn't cast by at its own; a card that can't be read, the sheet whole, 5d8, as with an older card last in the log, and an older one that can't, nothing, nor another creature's newer one, the creature never built to say whose it is")
}

console.log(`alone${MIDI ? ' (Midi)' : ''}${DND5E6 ? ' (dnd5e 6)' : ''}: done, ${oks} ok`)
process.exit(0)
