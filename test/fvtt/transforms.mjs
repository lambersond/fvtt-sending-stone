// Transformations with a choice from the app (module 0.59.0, item 132): to an app that reads them
// (`transforms`), a transformation by Challenge Rating, such as Polymorph, or into one of several set
// creatures, such as Shapes of the Pack, and under Midi-QOL its own, cast from the app; the profiles
// its sheet offers at each level, labelled as dnd5e's window labels them, and its player choosing
// the creature of one by Challenge Rating on their own sheet alone; the creatures it may become,
// listed from the campaign's compendiums as dnd5e's browser filters them; the use, its profile and
// creature checked again as it's cast, its card flagged with them as dnd5e flags the browser's pick,
// no browser opened as it's cast, its line, and nothing transformed under dnd5e; the card's
// Transform, plain and Shift-clicked; what's refused; and under Midi-QOL the targets transformed as
// it's cast. The real module; dnd5e 5.3.3's real dice classes, or 6.0.5's with DND5E6=1; dnd5e's
// actors, items and activities ported (actor5e.mjs, activity5e.mjs; the Transform activity, its
// card's action and Midi's own from transform5e.mjs); scenes and tokens as v14 has them
// (token-core.mjs); with MIDI=1, midi-fake.mjs's workflow and Midi's own Transform activity, and at
// the end dnd5e's own beside it, as with Midi's Replace dnd5e activities off; a stand-in Foundry core
// and app. Run with --import ./unref-timers.mjs --import ./dnd5e-register.mjs, and SLIM_CHECK=1
// (every full sheet posted slims and expands back).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { settings, user, users, actors, combat, combatant } from './stub.mjs'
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
  actorSizes: { tiny: { label: 'Tiny' }, sm: { label: 'Small' }, med: { label: 'Medium' }, lg: { label: 'Large' }, huge: { label: 'Huge' } },
  movementTypes: { walk: 'Walk', climb: 'Climb', fly: 'Fly', swim: 'Swim', burrow: 'Burrow' },
  activityActivationTypes: { action: { label: 'Action' }, bonus: { label: 'Bonus Action' }, reaction: { label: 'Reaction' } },
  characterFlags: { elvenAccuracy: { abilities: ['dex', 'int', 'wis', 'cha'] } },
  defaultUnits: { length: { imperial: 'ft' } },
  movementUnits: { ft: { label: 'ft' } },
}
CONFIG.specialStatusEffects = { CONCENTRATING: 'concentrating' }
settings.set('messageMode', 'public')
settings.set('criticalDamageModifiers', false)
settings.set('criticalDamageMaxDice', false)
settings.set('attackRollVisibility', 'hideAC')
const lang = JSON.parse(readFileSync(`${MODULE}/lang/en.json`, 'utf8')).SENDINGSTONE
Object.assign(game.i18n.translations, {
  'DND5E.TRANSFORM.Profile.ChallengeRatingLabel': 'Challenge Rating of {cr} or lower',
  'DND5E.TRANSFORM.Action.Transform': 'Transform',
  'DND5E.SUMMON.Action.Summon': 'Summon',
  // The module's own lines on a card, as its lang file words them.
  'SENDINGSTONE.Roll.TransformChoice': lang.Roll.TransformChoice,
  'SENDINGSTONE.Roll.TransformCreatureChoice': lang.Roll.TransformCreatureChoice,
  'SENDINGSTONE.Roll.TransformCreatureShift': lang.Roll.TransformCreatureShift,
})
game.i18n.format = function (key, data = {}) {
  return this.localize(key).replace(/\{(\w+)\}/g, (match, name) => ((name in data) ? String(data[name]) : match))
}
globalThis._loc ??= (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key))

const { Actor5e } = await import('./actor5e.mjs')
const {
  Activity, AttackActivity, SaveActivity, DamageActivity, HealActivity, activityTypes, equip, screen, Item5e,
} = await import('./activity5e.mjs')
const { installMidi, midi, placeables } = await import('./midi-fake.mjs')
const {
  PackStandIn, clickTransform, getSceneTargets, installTransformActivity, oneFormItem, packShapesItem, packs, polymorphItem, port,
  simplifyBonus, twoFormsItem, TransformActivity,
} = await import('./transform5e.mjs')
globalThis.dnd5e = {
  settings: { rulesVersion: 'modern' },
  dice: { DamageRoll, simplifyRollFormula: formula => String(formula ?? '').trim() },
  utils: {
    formatCR: value => ((value === null) ? '—' : ({ 0.125: '⅛', 0.25: '¼', 0.5: '½' }[value] ?? String(value))),
    simplifyBonus, getSceneTargets,
  },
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
game.packs = packs

const { companionActor, placeToken, scene } = await import('./token-core.mjs')
const { renderCard } = await import('./dish-core.mjs')

// ---- The users ----
users.activeGM = user('gm', 'Gamemaster', true)
users.get('gm').targets = new Set()
const alice = user('alice', 'Alice')
const bob = user('bob', 'Bob')
if (MIDI) installMidi()
installTransformActivity()

// ---- The creatures: dnd5e's Wolf and Riding Horse, set creatures; and Pool Beasts, the compendium
// the campaigns tick, of every Challenge Rating, size and movement a case reads, a Fey, a summon's
// spirit in a Summons folder and a character; Other Beasts, never ticked. Each saved as dnd5e saves
// it, its speeds under `movement.speeds` under dnd5e 6 ----
const WOLF = 'Compendium.dnd5e.actors24.Actor.mmWolf0000000000'
const HORSE = 'Compendium.dnd5e.actors24.Actor.mmRidingHorse000'
const SET_CREATURES = { [WOLF]: { name: 'Wolf', uuid: WOLF }, [HORSE]: { name: 'Riding Horse', uuid: HORSE } }
const poolCreature = (_id, name, cr, type, size, { speeds = { walk: '30' }, folder = null, kind = 'npc' } = {}) => ({
  _id, name, type: kind, img: `icons/${_id}.webp`, folder,
  system: {
    abilities: { dex: { value: 12 } },
    attributes: { ac: { calc: 'natural', flat: 12 }, movement: DND5E6 ? { speeds, units: null, hover: false } : { ...speeds, units: null, hover: false } },
    details: { cr, type: { value: type } }, traits: { size },
  },
})
const POOL = new PackStandIn({
  collection: 'pool.beasts', title: 'Pool Beasts', packageType: 'world',
  folders: [{ _id: 'summonsFolder000', name: 'Summons' }],
  documents: [
    poolCreature('poolWolf00000000', 'Wolf', 0.25, 'beast', 'med', { speeds: { walk: '40' } }),
    poolCreature('poolPanther00000', 'Panther', 0.25, 'beast', 'med', { speeds: { walk: '50', climb: '40' } }),
    poolCreature('poolBrownBear000', 'Brown Bear', 1, 'beast', 'lg', { speeds: { walk: '40', climb: '30' } }),
    poolCreature('poolGiantApe0000', 'Giant Ape', 7, 'beast', 'huge', { speeds: { walk: '40', climb: '40' } }),
    poolCreature('poolBlinkDog0000', 'Blink Dog', 0.25, 'fey', 'med', { speeds: { walk: '40' } }),
    poolCreature('poolOwl000000000', 'Owl', 0, 'beast', 'tiny', { speeds: { walk: '5', fly: '60' } }),
    poolCreature('poolSpirit000000', 'Bestial Spirit', 0.25, 'beast', 'sm', { folder: 'summonsFolder000' }),
    poolCreature('poolWolfHero0000', 'Wolf Hero', 0.25, 'beast', 'med', { kind: 'character' }),
  ],
})
const OTHER = new PackStandIn({ collection: 'pool.other', title: 'Other Beasts', packageType: 'world',
  documents: [poolCreature('poolHiddenHound0', 'Hidden Hound', 0.25, 'beast', 'med')] })
for (const pack of [POOL, OTHER]) packs.set(pack.collection, pack)
const POOL_UUID = name => `Compendium.pool.beasts.Actor.${POOL.index.find(entry => entry.name === name)._id}`
const HOUND = 'Compendium.pool.other.Actor.poolHiddenHound0'

// ---- Thorin, Alice's, and Vex, Bob's ----
const add = actor => { actors.set(actor.id, actor); return actor }
const spells = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(level => [`spell${level}`, { value: 9, max: 9, level }]))
const POLY = { item: 'polymorph000000', activity: 'polymorphForm000', profile: 'polymorphCr00000' }
const PACK = { item: 'packShapes00000', activity: 'packShapesForm00', wolf: 'wolfProfile00000', horse: 'horseProfile0000' }
const ONE_FORM = 'shapeOfTheWoForm'
const thorin = add(new Actor5e({ id: 'thorin', name: 'Thorin', owners: ['alice'], mods: { wis: 3 } }))
alice.character = thorin
equip(thorin, {
  spells,
  items: [
    polymorphItem(), packShapesItem(), oneFormItem(), twoFormsItem(),
    // The listing's variants: no limit, a formula dnd5e can't work out, Medium alone, none that climbs.
    polymorphItem({ id: 'polyAnyCr000000', cr: '' }),
    polymorphItem({ id: 'polyNonsense000', cr: 'banana' }),
    polymorphItem({ id: 'polySized000000', sizes: ['med'] }),
    polymorphItem({ id: 'polyGrounded000', movement: ['climb'] }),
    // A hand-made Wild Shape's, a creature named but its preset Wild Shape's.
    { id: 'wildFormFeat000', name: 'Wild Form', type: 'feat', system: {},
      activities: [{ id: 'wildFormForm0000', type: 'transform', affects: 'creature', count: 1, transform: { mode: '', preset: 'wildshape' },
        profiles: [{ _id: 'wolfProfile00000', name: 'Wolf', uuid: WOLF, cr: '', level: { min: null, max: null } }] }] },
    // dnd5e 6's form, effects on its user.
    { id: 'formFeat0000000', name: 'Shifting Form', type: 'feat', system: {},
      activities: [{ id: 'formFeatForm0000', type: 'transform', affects: 'self', transform: { mode: 'form', preset: '' },
        profiles: [{ _id: 'formProfile00000', name: 'Claws', uuid: '', cr: '', level: { min: null, max: null } }] }] },
    // A spell switched to dnd5e 6's form from a transformation into set creatures, its two creatures'
    // profiles kept, both offered at the 3rd: none but by its mode.
    { ...packShapesItem({ id: 'formSpell000000' }), name: 'Shapes Kept',
      activities: packShapesItem().activities.map(each => ({ ...each, id: 'formSpellForm000', transform: { ...each.transform, mode: 'form' } })) },
    // Since module 0.61.0, Shapes of the Pack with its two creatures apart, the Wolf to the 2nd alone
    // and the Riding Horse from the 3rd: one creature at every level, but not one creature.
    { ...packShapesItem({ id: 'shapesApart0000' }), name: 'Shapes Apart',
      activities: packShapesItem().activities.map(each => ({ ...each, id: 'shapesApartForm0',
        profiles: each.profiles.map(profile => ({ ...profile, level: (profile.name === 'Wolf') ? { min: null, max: 2 } : { min: 3, max: null } })) })) },
    // And Shape of the Wolf into a creature the compendium hasn't.
    { ...oneFormItem({ id: 'shapeOfTheLost0' }), name: 'Shape of the Lost',
      activities: oneFormItem({ id: 'shapeOfTheLost0' }).activities.map(each => ({ ...each, id: 'shapeOfTheLostFm',
        profiles: each.profiles.map(profile => ({ ...profile, name: 'Lost Beast', uuid: 'Compendium.dnd5e.actors24.Actor.mmLostBeast00000' })) })) },
    // Polymorph given once a day, through its forward, which the app never uses for a transformation.
    { ...polymorphItem({ id: 'polyGifted00000' }), name: 'Polymorph (Gifted)', system: { level: 4, method: 'innate', properties: [] },
      activities: [...polymorphItem().activities,
        { id: 'polyFree00000000', type: 'forward', name: 'Cast (free casting)', activity: { id: 'polymorphForm000' },
          consumption: [{ type: 'activityUses', value: '1' }], uses: { max: 1, spent: 0, recovery: [{ period: 'lr' }] } }] },
    // A staff that casts Polymorph from its charges, through the copy dnd5e keeps.
    { id: 'staffPoly000000', name: 'Staff of Shapes', type: 'consumable', system: { properties: [], quantity: 1, uses: { max: 3, spent: 0 } },
      activities: [{ id: 'spCast0000000000', type: 'cast', spell: { level: 4 }, consumption: [{ type: 'itemUses', value: '1' }] }] },
    { ...polymorphItem({ id: 'staffPolyCopy00' }), flags: { dnd5e: { cachedFor: '.Item.staffPoly000000.Activity.spCast0000000000' } } },
    // Shape of the Wolf made on its user alone, its target Self: under Midi-QOL cast at Thorin's token.
    { ...oneFormItem({ id: 'selfShape000000' }), name: 'Shape of the Self',
      activities: oneFormItem({ id: 'selfShape000000' }).activities.map(each => ({ ...each, affects: 'self', count: null })) },
    // A feature that does something else, for a transformation's choice on another kind.
    { id: 'hunchFeat000000', name: 'Hunch', type: 'feat', system: {},
      activities: [{ id: 'hunchUse00000000', type: 'utility', affects: 'self', range: 'self' }] },
  ],
})
const vex = add(new Actor5e({ id: 'vex', name: 'Vex', owners: ['bob'], mods: { int: 3 } }))
bob.character = vex
equip(vex, { spells, items: [polymorphItem()] })

// ---- The arena: Thorin's and Vex's tokens, Gorrak's, a foe on another level, and Brakka, Alice's
// sidekick, with a Polymorph and a Shapes of the Pack of his own ----
const arena = scene('arena', { active: true })
globalThis.canvas ??= {}
canvas.scene ??= arena
canvas.tokens ??= {}
canvas.tokens.controlled = []
const brakka = companionActor('brakka', 'Brakka', {
  owners: ['alice'], linked: true, spec: { mods: { str: 3 }, hp: { value: 30, max: 30, temp: 0 } },
  gear: { spells, items: [polymorphItem({ id: 'brakkaPoly00000' }), packShapesItem({ id: 'brakkaPack00000' })] },
})
placeToken(arena, brakka, { id: 'brakkaToken00000', name: 'Brakka', actorLink: true })
const place = (actor, { onScene = true } = {}) => {
  const token = { id: `tok-${actor.id}`, name: actor.name, uuid: `Scene.scene.Token.tok-${actor.id}`, actor, parent: { id: 'scene' } }
  const placeable = { id: token.id, name: actor.name, document: token, actor }
  if (onScene) { token.object = placeable; placeables.set(token.id, placeable) }
  return token
}
const foe = (id, name, options) => {
  const actor = add(new Actor5e({ id, name, mods: {}, hp: { value: 40, max: 40, temp: 0 } }))
  actor.type = 'npc'
  equip(actor, {})
  return { actor, token: place(actor, options) }
}
const tokens = { thorin: place(thorin), vex: place(vex) }
const gorrak = foe('gorrak', 'Gorrak')
const wraith = foe('wraith', 'Wraith', { onScene: false })
if (MIDI) canvas.scene.tokens.size = placeables.size
const fight = combat('fight')
combatant(fight, 'cb-thorin', thorin, { token: tokens.thorin })
combatant(fight, 'cb-vex', vex, { token: tokens.vex })
combatant(fight, 'cb-gorrak', gorrak.actor, { token: gorrak.token })
combatant(fight, 'cb-wraith', wraith.actor, { token: wraith.token })
fight.getCombatantsByActor = actor => fight.combatants.filter(cb => cb.actor?.id === actor.id)
game.combat = fight
const AT_GORRAK = [{ combatId: 'fight', combatantId: 'cb-gorrak' }]
const AT_WRAITH = [{ combatId: 'fight', combatantId: 'cb-wraith' }]

// What dnd5e's transformInto and revertOriginalForm are asked of these actors, as transform5e.mjs's
// TActor would make them; their own here, as the module only ever asks them through dnd5e or Midi.
const transformed = []
const reverted = []
Actor5e.prototype.transformInto = async function (source, settings) {
  transformed.push([this.id, source?.name ?? null, settings?.preset ?? null])
  this.shapedInto = source?.name ?? null
  return []
}
Object.defineProperty(Actor5e.prototype, 'isPolymorphed', { configurable: true, get() { return Boolean(this.shapedInto) } })
Actor5e.prototype.revertOriginalForm = async function () {
  reverted.push(this.id)
  this.shapedInto = null
  return this
}
Actor5e.prototype.getActiveTokens = function () { return [...placeables.values()].filter(token => token.actor === this) }

const scenesSync = globalThis.fromUuidSync
globalThis.fromUuidSync = (uuid, options) => {
  if (SET_CREATURES[uuid]) return SET_CREATURES[uuid]
  const [kind, scopeName, name, type, id] = String(uuid).split('.')
  if ((kind === 'Compendium') && packs.has(`${scopeName}.${name}`)) return ((type === 'Actor') && packs.get(`${scopeName}.${name}`).index.get(id)) || null
  return scenesSync?.(uuid, options) ?? null
}

// ---- The app ----
// Ashlands' app reads transformations, since module 0.61.0 at 2, told which are into set creatures
// and the creature of one used as it is, and summons and uses finished in Foundry; Mirkwood's reads
// the same but transformations. Both tick Pool Beasts.
const OLDER = { commands: true, companions: 1, wildShape: 1, summons: 2, inFoundry: 1, featureSlots: 1 }
const READS = { ...OLDER, transforms: 1 }
const SETS = { ...OLDER, transforms: 2 }
const app = { events: [], polls: [], waiting: new Map(), wake: null, answers: { 'camp-a': SETS, 'camp-b': OLDER } }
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
settings.set('campaignSecrets', { 'camp-a': 'a-secret', 'camp-b': 'b-secret' })
settings.set('campaigns', [
  { id: 'camp-a', title: 'Ashlands', characters: ['thorin', 'vex'], rolls: true, attacks: true, summonPacks: ['pool.beasts'] },
  { id: 'camp-b', title: 'Mirkwood', characters: ['thorin'], rolls: true, attacks: true, summonPacks: ['pool.beasts'] },
])
await Hooks.callAll('ready')
const { diceStatus } = await import(`${MODULE}/scripts/dice-plan.mjs`)
const { heartbeat } = await import(`${MODULE}/scripts/heartbeat.mjs`)
const { transformFormat, transformReader, noteTransformFormat } = await import(`${MODULE}/scripts/sheet-transform.mjs`)
await until(() => app.polls.length > 0, 'the first fetch')
await until(() => sheetOf('thorin') && sheetOf('thorin', 'camp-b') && sheetOf('vex'), 'the sheets')
await until(() => companionSheet('brakka') && companionSheet('brakka', 'camp-b'), "Brakka's sheets")
await settle()
assert.equal(diceStatus.ready, true, `self-test: ${diceStatus.error}`)

const rowsOf = sheet => [
  ...(sheet?.spells ?? []).flatMap(section => section.spells),
  ...(sheet?.features ?? []).flatMap(section => section.features),
  ...(sheet?.actions ?? []).flatMap(section => section.actions),
  ...(sheet?.inventory?.sections ?? []).flatMap(section => section.items),
]
const rowOf = (sheet, id) => rowsOf(sheet).find(row => row.id === id)
const activityOf = (sheet, id) => rowOf(sheet, id)?.activity ?? null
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
const polymorph = (fields = {}) => use(POLY.item, POLY.activity, { slot: 'spell4', ...fields })
const refusalOf = made => [made.status, made.reason, made.error ?? null]
const useCard = id => [...messages.values()].find(m => m.flags?.['sending-stone']?.use === id) ?? null
const slots = actor => Object.fromEntries(Object.entries(actor.system.spells).map(([key, pool]) => [key, pool.value]))
const listCreatures = (summonCreatures, fields = {}, campaign = 'camp-a') => send({
  id: `list-${++ids}`, actorId: 'thorin', kind: 'summonCreatures', mode: 0, explicit: false, extras: [], dice: [], summonCreatures, ...fields,
}, campaign)
const named = made => made.summonCreatures?.creatures.map(each => each.name) ?? null
const linesOf = html => [...html.querySelectorAll('.sending-stone-transform-choice')]
  .map(line => [line.firstChild?.textContent ?? '', line.querySelector('.sending-stone-transform-shift')?.textContent ?? null])
const LABEL = level => `Challenge Rating of ${level} or lower`

/* -------------------------------------------- */
/*  T1: which apps read them                     */
/* -------------------------------------------- */

{
  for (const [said, reads, format] of [[1, true, 1], [2, true, 2], [true, false, 0], ['1', false, 0], [0, false, 0], [1.5, false, 0], [undefined, false, 0]]) {
    noteTransformFormat('probe', (said === undefined) ? {} : { transforms: said })
    assert.deepEqual([transformReader('probe'), transformFormat('probe')], [reads, format], `transforms ${JSON.stringify(said)}`)
  }
  noteTransformFormat('probe', { transforms: 2 })
  assert.equal(noteTransformFormat('probe', { transforms: 2 }), 2, 'the format before, a 2 after a 2')
  assert.equal(noteTransformFormat('probe', null), 2, 'and before an answer with no features')
  assert.deepEqual([transformReader('probe'), noteTransformFormat('probe', null)], [false, 0], 'an answer with no features, and 0 before the next')
  assert.deepEqual([transformFormat('camp-a'), transformFormat('camp-b')], [2, 0], "Ashlands' app reads them at 2, Mirkwood's doesn't")
  // Changed on purpose (module 0.61.0, item 135): and `gmCreatures` after it, last.
  // Changed on purpose (module 0.61.0, item 174): `asIsTargets` after it, last.
  // Changed on purpose (module 0.61.0, item 175): `areaCheck` after that, last.
  // Changed on purpose (module 0.64.0, item 203): `heldUses` after that, last.
  const hello = ofType(app.events, 'bridge.hello').at(-1)
  assert.deepEqual([hello.data.features.rolls.transforms, hello.data.features.rolls.gmCreatures, Object.keys(hello.data.features.rolls).slice(-5)],
    [true, true, ['transforms', 'gmCreatures', 'asIsTargets', 'areaCheck', 'heldUses']], 'the hello says transforms, then gmCreatures, true, then asIsTargets, then areaCheck, then heldUses last')
  const older = sheetOf('thorin', 'camp-b')
  assert.ok(!JSON.stringify(older).includes('"transform":{'), 'no transform block to Mirkwood')
  assert.equal(activityOf(older, POLY.item), null, 'Polymorph Foundry\'s to Mirkwood')
  assert.deepEqual([activityOf(older, PACK.item)?.type, activityOf(older, PACK.item)?.inFoundry], MIDI ? [undefined, undefined] : ['transform', true],
    "Shapes of the Pack, the Wolf alone at its own level, used as it is, as 0.58.0's")
  // A heartbeat's answer that starts them sends Mirkwood Thorin's sheet again, with them; one that
  // stops them, again without.
  const beat = async (answer, why) => {
    const from = app.events.length
    app.answers['camp-b'] = answer
    clock += 31_000
    heartbeat()
    await until(() => ofType(since(from), 'bridge.heartbeat', 'camp-b').length, `the heartbeat, ${why}`)
    await until(() => sheetOf('thorin', 'camp-b', from), `Thorin's sheet, ${why}`)
    await until(() => companionSheet('brakka', 'camp-b', from), `Brakka's sheet, ${why}`)
    await settle()
    return from
  }
  let from = await beat(READS, 'starting them')
  assert.equal(activityOf(sheetOf('thorin', 'camp-b', from), POLY.item)?.type, 'transform', 'Polymorph sent with them')
  // Since module 0.61.0, one that turns them from 1 to 2 sends it again with Shapes of the Pack's
  // set and, under dnd5e, Shape of the Wolf's creature, and Brakka's with his Shapes of the Pack's
  // set; one from 2 to 1, again without either.
  const told = from => [activityOf(sheetOf('thorin', 'camp-b', from), PACK.item)?.transform?.set,
    activityOf(sheetOf('thorin', 'camp-b', from), 'shapeOfTheWolf0')?.form, activityOf(companionSheet('brakka', 'camp-b', from), 'brakkaPack00000')?.transform?.set]
  assert.deepEqual(told(from), [undefined, undefined, undefined], 'at 1, no set and no form')
  from = await beat(SETS, 'from 1 to 2')
  assert.deepEqual(told(from), [true, MIDI ? undefined : 'Wolf', true], 'at 2, set' + (MIDI ? '' : ' and form') + ", Brakka's too")
  from = await beat(READS, 'from 2 to 1')
  assert.deepEqual(told(from), [undefined, undefined, undefined], 'at 1 again, neither')
  from = await beat(OLDER, 'stopping them')
  assert.equal(activityOf(sheetOf('thorin', 'camp-b', from), POLY.item), null, 'and without')
  ok('T1: features.transforms read as a whole number of 1 or more, kept as the number, the format before returned; the hello says transforms, then gmCreatures, true, then asIsTargets, then areaCheck, then heldUses last; Mirkwood, whose app doesn\'t read them, is sent no transform block, Polymorph Foundry\'s' + (MIDI ? '' : ", Shapes of the Pack 0.58.0's use as it is") + "; a heartbeat's answer that starts them sends Thorin's sheet again with them, one from 1 to 2 again with set" + (MIDI ? '' : ' and form') + ", Brakka's too, one from 2 to 1 again without, one that stops them without")
}

/* -------------------------------------------- */
/*  T2: the sheet                                */
/* -------------------------------------------- */

{
  const sheet = sheetOf('thorin')
  const poly = activityOf(sheet, POLY.item)
  const higher = [5, 6, 7, 8, 9].map(level => ({ level, name: LABEL(level) }))
  assert.deepEqual([poly?.type, poly?.inFoundry, poly?.transform], ['transform', undefined, {
    profiles: [{ id: POLY.profile, name: LABEL(4), min: null, max: null, higher }], choosable: true, ...(MIDI && { atOnce: true }),
  }], 'Polymorph: its one profile, labelled at each level, its creature choosable')
  const pack = activityOf(sheet, PACK.item)
  assert.deepEqual([pack?.inFoundry, pack?.form, pack?.transform], [undefined, undefined, {
    profiles: [{ id: PACK.wolf, name: 'Wolf', min: null, max: 3, higher: [] }, { id: PACK.horse, name: 'Riding Horse', min: 3, max: null, higher: [] }],
    set: true, ...(MIDI && { atOnce: true }),
  }], 'Shapes of the Pack: the Wolf to the 3rd, the Riding Horse from it, no creature to choose, into set creatures')
  const beastShapes = activityOf(sheet, 'beastShapes00000')
  assert.deepEqual([beastShapes?.transform?.profiles?.map(each => each.name), beastShapes?.transform?.set], [['Wolf', 'Riding Horse'], true],
    'Beast Shapes, a feature into one of two set creatures')
  // Since module 0.61.0, to an app that reads transformations at 2, the creature of one used as it
  // is, where every profile names the same one.
  const wolfShape = activityOf(sheet, 'shapeOfTheWolf0')
  assert.deepEqual([wolfShape?.inFoundry, wolfShape?.form, wolfShape?.transform?.set, wolfShape?.transform?.atOnce],
    MIDI ? [undefined, undefined, true, true] : [true, 'Wolf', undefined, undefined],
    MIDI ? "Shape of the Wolf, Midi-QOL's own, cast from the app, into a set creature" : "Shape of the Wolf still 0.58.0's use as it is, into a Wolf")
  const selfShape = activityOf(sheet, 'selfShape000000')
  assert.deepEqual([selfShape?.inFoundry, selfShape?.form, selfShape?.transform?.atOnce, selfShape?.targets?.self],
    MIDI ? [undefined, undefined, true, true] : [true, 'Wolf', undefined, true],
    MIDI ? "Midi-QOL's own on its user alone cast from the app too" : "dnd5e's own on its user alone still 0.58.0's use as it is, into a Wolf")
  const apart = activityOf(sheet, 'shapesApart0000')
  assert.deepEqual([apart?.type, apart?.inFoundry, apart?.form, apart?.transform?.set, apart?.transform?.atOnce],
    MIDI ? ['transform', undefined, undefined, true, true] : ['transform', true, undefined, undefined, undefined],
    MIDI ? "Shapes Apart, Midi-QOL's own, cast from the app, into set creatures" : 'Shapes Apart, one creature at each level, used as it is, but two creatures, so no form')
  const lost = activityOf(sheet, 'shapeOfTheLost0')
  assert.deepEqual(MIDI ? lost : [lost?.inFoundry, lost?.form], MIDI ? null : [true, undefined],
    MIDI ? "Shape of the Lost, its creature not found, Foundry's under Midi-QOL" : 'Shape of the Lost used as it is, its creature not found, so no form')
  assert.equal(activityOf(sheet, 'wildFormFeat000'), null, "Wild Shape's preset none")
  assert.equal(activityOf(sheet, 'formFeat0000000'), null, "dnd5e 6's form none")
  assert.equal(activityOf(sheet, 'formSpell000000'), null, "dnd5e 6's form none, though it keeps two creatures' profiles")
  const staff = activityOf(sheet, 'staffPoly000000')
  assert.deepEqual(MIDI ? staff : [staff?.type, Boolean(staff?.transform), staff?.transform?.choosable, staff?.transform?.set], MIDI ? null : ['transform', true, undefined, undefined],
    MIDI ? "the staff's Cast of Polymorph, by Challenge Rating with no creature chosen, Foundry's under Midi-QOL" : "the staff's Cast of Polymorph: its profiles, never choosable, not into set creatures")
  const brakkaPoly = activityOf(companionSheet('brakka'), 'brakkaPoly00000')
  assert.deepEqual(MIDI ? brakkaPoly : [brakkaPoly?.type, brakkaPoly?.transform?.choosable, brakkaPoly?.transform?.set], MIDI ? null : ['transform', undefined, undefined],
    MIDI ? "Brakka's Polymorph Foundry's under Midi-QOL" : "Brakka's Polymorph, a companion's, never choosable, not into set creatures")
  // His sheet, built at 1, is told set all the same.
  const brakkaPack = activityOf(companionSheet('brakka'), 'brakkaPack00000')
  assert.deepEqual([brakkaPack?.type, brakkaPack?.transform?.choosable, brakkaPack?.transform?.set, brakkaPack?.transform?.atOnce], ['transform', undefined, true, MIDI || undefined],
    "Brakka's Shapes of the Pack, a companion's, into set creatures")
  ok(`T2: the sheet: Polymorph's profile labelled at the 4th to the 9th, choosable on Thorin's own${MIDI ? ', atOnce' : ''}; Shapes of the Pack's Wolf and Riding Horse by level, Beast Shapes' two, neither inFoundry, both set; Shape of the Wolf ${MIDI ? "Midi-QOL's own, cast from the app, set, on its user alone too" : "still inFoundry, its form the Wolf, on its user alone too"}; Shapes Apart ${MIDI ? 'cast from the app, set' : 'inFoundry with no form, two creatures'}; Shape of the Lost ${MIDI ? 'none' : 'inFoundry with no form'}; Wild Shape's and a form none, one keeping two creatures' profiles too; the staff's Cast and Brakka's Polymorph ${MIDI ? 'none under Midi-QOL' : 'never choosable or set'}; Brakka's Shapes of the Pack set`)
}

/* -------------------------------------------- */
/*  T3: the listing                              */
/* -------------------------------------------- */

{
  const at = (item, level, profile = POLY.profile, fields = {}) => listCreatures({ item, activity: POLY.activity, profile, level }, fields)
  let made = await at(POLY.item, 4)
  assert.deepEqual([made.status, named(made), made.summonCreatures.cr, made.summonCreatures.more], ['done', ['Brown Bear', 'Panther', 'Wolf', 'Owl'], 4, false],
    'at the 4th: Beasts of 4 or lower, strongest first; no Fey, no spirit of a summon, no character')
  made = await at(POLY.item, 7)
  assert.deepEqual([named(made)[0], made.summonCreatures.cr], ['Giant Ape', 7], 'at the 7th, the Giant Ape too')
  made = await at('polySized000000', 4)
  assert.deepEqual(named(made), ['Panther', 'Wolf'], 'Medium alone')
  made = await at('polyGrounded000', 4)
  assert.deepEqual(named(made), ['Wolf', 'Owl'], `none that climbs, by ${DND5E6 ? 'movement.speeds' : 'movement'}`)
  made = await at('polyAnyCr000000', 4)
  assert.deepEqual([named(made), made.summonCreatures.cr], [['Giant Ape', 'Brown Bear', 'Panther', 'Wolf', 'Owl'], null], 'no limit: every Beast, cr null')
  made = await at('polyNonsense000', 4)
  assert.deepEqual([named(made), made.summonCreatures.cr], [['Owl'], 0], 'a formula dnd5e can\'t work out comes to 0')
  const refusals = [
    [{ item: POLY.item, activity: POLY.activity, profile: POLY.profile, level: 3 }, {}, 'camp-a', ['failed', 'invalid', 'summonCreatures'], 'below its own level'],
    [{ item: POLY.item, activity: POLY.activity, profile: 'otherProfile0000', level: 4 }, {}, 'camp-a', ['failed', 'creature', null], 'a profile it hasn\'t'],
    [{ item: 'polyGifted00000', activity: 'polyFree00000000', profile: POLY.profile, level: 4 }, {}, 'camp-a', ['failed', 'activity', null], 'a forward'],
    [{ item: PACK.item, activity: PACK.activity, profile: PACK.wolf, level: 2 }, {}, 'camp-a', ['failed', 'activity', null], 'into set creatures'],
    [{ item: POLY.item, activity: POLY.activity, profile: POLY.profile, level: 4 }, {}, 'camp-b', ['failed', 'activity', null], 'to an app that reads no transforms'],
  ]
  for (const [listing, fields, campaign, refused, why] of refusals) {
    assert.deepEqual(refusalOf(await listCreatures(listing, fields, campaign)), refused, why)
  }
  // Since module 0.61.0 (item 135), the Gamemaster's listing, from Thorin's sheet: answered as his
  // player's, with no messages. A companion's still refused, the Gamemaster's too.
  made = await at(POLY.item, 4, POLY.profile, { by: 'gm' })
  assert.deepEqual([made.status, named(made), made.summonCreatures?.cr, made.messages], ['done', ['Brown Bear', 'Panther', 'Wolf', 'Owl'], 4, []],
    "the Gamemaster's at the 4th: the player's Beasts, no messages")
  for (const fields of [{}, { by: 'gm' }]) {
    const companion = await send({ id: `list-${++ids}`, actorId: 'brakka', of: 'thorin', kind: 'summonCreatures', mode: 0, explicit: false, extras: [], dice: [],
      summonCreatures: { item: 'brakkaPoly00000', activity: POLY.activity, profile: POLY.profile, level: 4 }, ...fields })
    assert.deepEqual(refusalOf(companion), ['failed', 'invalid', 'of'], `a companion's refused${fields.by ? ', the Gamemaster\'s too' : ''}`)
  }
  ok(`T3: Polymorph's creatures listed from Pool Beasts as dnd5e's browser filters them: Beasts of the Challenge Rating at the level cast at, strongest first, its sizes, none moving as it leaves out (${DND5E6 ? "dnd5e 6's speeds" : 'movement'}), no summon's spirit or character; no limit every one, cr null; a formula that can't be worked out 0; refused below its level, for a profile it hasn't, a forward, a transformation into set creatures, an older app's; the Gamemaster's answered as the player's, no messages; a companion's refused, the Gamemaster's too`)
}

/* -------------------------------------------- */
/*  T4-T5: the use and its card, under dnd5e     */
/* -------------------------------------------- */

if (!MIDI) {
  // T4: Polymorph cast at the 4th at Gorrak, the Wolf chosen: its card flagged with the profile and
  // the Wolf, as dnd5e flags the browser's pick, and the module's choice; no browser; a 4th-level
  // slot spent; nothing transformed.
  const browsed = port.browsers.length
  const before = slots(thorin)
  const cards = messages.size
  const made = await polymorph({ targets: AT_GORRAK, transform: { profile: POLY.profile, creature: POOL_UUID('Wolf') } })
  assert.equal(made.status, 'done', JSON.stringify(made))
  const card = useCard(made.id)
  assert.deepEqual([card?.flags.dnd5e?.transform?.profile, card?.flags.dnd5e?.transform?.uuid], [POLY.profile, POOL_UUID('Wolf')], "dnd5e's flags")
  assert.deepEqual(card.flags['sending-stone'].transform, { ...POLY, label: LABEL(4), creature: { uuid: POOL_UUID('Wolf'), name: 'Wolf' } }, "the module's")
  assert.deepEqual([port.browsers.length, slots(thorin).spell4, messages.size, transformed.length, made.use?.type],
    [browsed, before.spell4 - 1, cards + 1, 0, 'transform'], 'no browser, a slot, one card, nothing transformed')
  assert.deepEqual(card.flags.dnd5e.targets?.map(target => target.name), ['Gorrak'], 'Gorrak its target')
  const drawn = await renderCard(card)
  assert.deepEqual(linesOf(drawn), [[`Chosen on Sending Stone: Wolf for ${LABEL(4)}`, 'Shift-click Transform to pick another.']], "the Gamemaster's line")
  const row = drawn.querySelector('.sending-stone-transform-choice')?.nextElementSibling
  assert.ok(row?.matches('.card-buttons, .icon-row') && row.querySelector('[data-action="transformActor"]'), "the line just before the card's buttons")
  // Its hook heard again on the same element, as the card drawn twice: still the one line.
  await Hooks.callAll('dnd5e.renderChatMessage', card, drawn)
  assert.equal(drawn.querySelectorAll('.sending-stone-transform-choice').length, 1, 'drawn again, one line')
  // The same card drawn with no buttons' row, which no dnd5e release leaves out: the line at the end
  // of the card.
  const holder = document.createElement('div')
  holder.innerHTML = card.content
  for (const each of holder.querySelectorAll('.card-buttons, .icon-row')) each.remove()
  const buttonless = await renderCard(Object.create(card, { content: { value: holder.innerHTML } }))
  const ending = [...buttonless.querySelectorAll('.sending-stone-transform-choice')]
  assert.ok((ending.length === 1) && ending[0].parentElement.matches('.chat-card') && !ending[0].nextElementSibling,
    "with no buttons' row, one line, at the end of the card")
  assert.deepEqual(linesOf(await renderCard(card, { asGm: false })), [[`Chosen on Sending Stone: Wolf for ${LABEL(4)}`, null]], "a player's, who may not transform")
  // A creature that can't be read, as only a card written by other code carries: no line. Since
  // module 0.60.0 (item 158) a summoning's card asks the same isCreature: a compendium Actor's uuid,
  // and a name of 1 to 200 characters.
  const flagged = card.flags['sending-stone'].transform
  for (const [creature, lines, why] of [[{ uuid: 'Actor.wolfOfTheWorld00', name: 'Wolf' }, 0, "a world Actor's uuid"],
    [{ uuid: POOL_UUID('Wolf'), name: 'W'.repeat(201) }, 0, 'a name of 201 characters'], [{ uuid: POOL_UUID('Wolf'), name: 'W'.repeat(200) }, 1, 'a name of 200']]) {
    card.flags['sending-stone'].transform = { ...flagged, creature }
    assert.equal(linesOf(await renderCard(card)).length, lines, why)
  }
  card.flags['sending-stone'].transform = flagged
  // None chosen: no browser as it's cast, no creature flagged, no line.
  const none = await polymorph({ targets: AT_GORRAK, transform: { profile: POLY.profile } })
  const bare = useCard(none.id)
  assert.deepEqual([none.status, bare?.flags.dnd5e?.transform?.profile, bare?.flags.dnd5e?.transform?.uuid, bare?.flags['sending-stone']?.transform, port.browsers.length],
    ['done', POLY.profile, undefined, undefined, browsed], 'none chosen: its profile alone, no browser')
  assert.deepEqual(linesOf(await renderCard(bare)), [], 'no line')
  // Shapes of the Pack at the 3rd, the Riding Horse; with none named, the first offered there, the Wolf.
  const horse = await use(PACK.item, PACK.activity, { slot: 'spell3', targets: AT_GORRAK, transform: { profile: PACK.horse } })
  assert.deepEqual([horse.status, useCard(horse.id)?.flags.dnd5e?.transform?.uuid, useCard(horse.id)?.flags['sending-stone']?.transform?.label], ['done', HORSE, 'Riding Horse'])
  assert.deepEqual(linesOf(await renderCard(useCard(horse.id))), [['Chosen on Sending Stone: Riding Horse', null]], 'its line')
  const first = await use(PACK.item, PACK.activity, { slot: 'spell3', targets: AT_GORRAK })
  assert.deepEqual([first.status, useCard(first.id)?.flags.dnd5e?.transform?.profile, useCard(first.id)?.flags.dnd5e?.transform?.uuid], ['done', PACK.wolf, WOLF])
  const second = await use(PACK.item, PACK.activity, { slot: 'spell2', targets: AT_GORRAK })
  assert.deepEqual([useCard(second.id)?.flags.dnd5e?.transform?.uuid, useCard(second.id)?.flags['sending-stone']?.transform], [WOLF, undefined], 'at the 2nd, the Wolf alone, nothing noted')
  ok("T4: Polymorph cast with the Wolf at Gorrak: its card flagged with the profile and the Wolf, and the module's choice, its line before its buttons, once though drawn twice, at the card's end with none, for the Gamemaster with the Shift-click sentence, a player's without, none for a creature not a compendium Actor's or named in more than 200 characters; no browser, a 4th-level slot spent, nothing transformed; none chosen, no browser and no creature; Shapes of the Pack at the 3rd the Riding Horse, or the first offered there, at the 2nd the Wolf with nothing noted")

  // T5: the card's Transform, the Gamemaster's: Gorrak's token controlled becomes the Wolf, no browser;
  // none controlled, their character; a Shift-click opens the browser, its pick used, the button off
  // while it runs; a card the module didn't post, left to dnd5e; a Shift-click with none controlled
  // and the clicker's character off the scene, that character; one on a card cast at the 5th, the
  // browser asked at the 5th.
  const html = await renderCard(card)
  canvas.tokens.controlled = [gorrak.token.object]
  await clickTransform(card, html)
  assert.deepEqual([transformed.at(-1), port.browsers.length], [['gorrak', 'Wolf', 'polymorph'], browsed], 'Gorrak the Wolf, no browser')
  canvas.tokens.controlled = []
  users.get('gm').character = vex
  await clickTransform(card, html)
  assert.deepEqual(transformed.at(-1), ['vex', 'Wolf', 'polymorph'], 'none controlled: the clicker\'s character, by their token')
  users.get('gm').character = null
  canvas.tokens.controlled = [gorrak.token.object]
  port.browserPick = POOL_UUID('Panther')
  const button = html.querySelector('[data-action="transformActor"]')
  const count = transformed.length
  await clickTransform(card, html, { shiftKey: true })
  assert.equal(button.disabled, true, 'the button off while it runs')
  await until(() => (transformed.length > count) && !button.disabled, 'the Shift-click\'s transformation')
  assert.deepEqual([transformed.at(-1), port.browsers.length], [['gorrak', 'Panther', 'polymorph'], browsed + 1], 'Shift-click: the browser, its Panther')
  // Cast in Foundry, the browser picking the Panther: a plain or Shift-click is dnd5e's.
  const activity = thorin.items.get(POLY.item).system.activities.get(POLY.activity)
  const results = await activity.use({ spell: { slot: 'spell4' } }, { configure: false }, {})
  const own = results.message
  assert.equal(own.flags['sending-stone'], undefined, "the module's no flag of its own")
  port.browserPick = POOL_UUID('Brown Bear')
  const ownHtml = await renderCard(own)
  await clickTransform(own, ownHtml, { shiftKey: true })
  assert.deepEqual([transformed.at(-1), linesOf(ownHtml)], [['gorrak', 'Panther', 'polymorph'], []], "a Foundry card's Shift-click is dnd5e's: the creature it flagged, no line")
  // A Shift-click with none controlled and Vex, the clicker's character, with no token on the scene:
  // Vex himself, as dnd5e's own Transform has it.
  canvas.tokens.controlled = []
  const vexDrawn = placeables.get(tokens.vex.id)
  placeables.delete(tokens.vex.id)
  users.get('gm').character = vex
  try {
    await clickTransform(card, html, { shiftKey: true })
    await until(() => !button.disabled, "the Shift-click's end, Vex's token off the scene")
    assert.deepEqual(transformed.at(-1), ['vex', 'Brown Bear', 'polymorph'], "Shift-click, none controlled, Vex's token off the scene: Vex, the clicker's character")
  } finally {
    placeables.set(tokens.vex.id, vexDrawn)
    users.get('gm').character = null
  }
  // Polymorph cast at the 5th with the Wolf: a Shift-click asks dnd5e's browser of the activity as
  // it was cast, at the 5th.
  const upcast = await polymorph({ slot: 'spell5', targets: AT_GORRAK, transform: { profile: POLY.profile, creature: POOL_UUID('Wolf') } })
  const upcastCard = useCard(upcast.id)
  const upcastHtml = await renderCard(upcastCard)
  const upcastButton = upcastHtml.querySelector('[data-action="transformActor"]')
  canvas.tokens.controlled = [gorrak.token.object]
  await clickTransform(upcastCard, upcastHtml, { shiftKey: true })
  await until(() => !upcastButton.disabled, "the Shift-click's end, cast at the 5th")
  assert.deepEqual([upcast.status, upcastCard?.system?.scaling, port.browsers.at(-1)?.level, transformed.at(-1)],
    ['done', 1, 5, ['gorrak', 'Brown Bear', 'polymorph']], 'cast at the 5th: Shift-click asks the browser at the 5th')
  port.browserPick = null
  canvas.tokens.controlled = []
  ok("T5: the card's Transform with Gorrak's token controlled turns him into the Wolf with no browser; none controlled, the clicker's character; Shift-click opens the browser and uses its Panther, the button off meanwhile; a card cast in Foundry left to dnd5e, Shift-click or not; Shift-click with none controlled and the clicker's character off the scene, that character; on a card cast at the 5th, the browser asked at the 5th")
}

/* -------------------------------------------- */
/*  T6: refusals                                 */
/* -------------------------------------------- */

{
  const cards = messages.size
  const before = slots(thorin)
  const charges = thorin.items.get('staffPoly000000').system.uses.spent
  const refusals = [
    ['a profile not offered at the level', () => use(PACK.item, PACK.activity, { slot: 'spell2', targets: AT_GORRAK, transform: { profile: PACK.horse } }), ['failed', 'activity', null]],
    ['a creature out of band', () => polymorph({ targets: AT_GORRAK, transform: { profile: POLY.profile, creature: POOL_UUID('Giant Ape') } }), ['failed', 'creature', null]],
    ['a creature of a compendium not ticked', () => polymorph({ targets: AT_GORRAK, transform: { profile: POLY.profile, creature: HOUND } }), ['failed', 'creature', null]],
    ['a creature for a transformation into set creatures', () => use(PACK.item, PACK.activity, { slot: 'spell3', targets: AT_GORRAK, transform: { profile: PACK.wolf, creature: POOL_UUID('Wolf') } }), ['failed', 'creature', null]],
    // The staff's Cast of Polymorph, whose player chooses no creature; under Midi-QOL, by Challenge
    // Rating with none, it isn't cast from the app at all.
    ['a creature through a Cast', () => use('staffPoly000000', 'spCast0000000000', { slot: 'spell4', targets: AT_GORRAK, transform: { profile: POLY.profile, creature: POOL_UUID('Wolf') } }),
      MIDI ? ['failed', 'activity', null] : ['failed', 'creature', null]],
    // The gifted Polymorph's free casting, a forward, through which the app never transforms.
    ['a transformation through a forward', () => use('polyGifted00000', 'polyFree00000000', { targets: AT_GORRAK, transform: { profile: POLY.profile, creature: POOL_UUID('Wolf') } }),
      ['failed', 'activity', null]],
    ['a transformation chosen for another kind', () => use('hunchFeat000000', 'hunchUse00000000', { transform: { profile: POLY.profile } }), ['failed', 'invalid', 'transform']],
    ['one malformed', () => polymorph({ transform: { profile: POLY.profile, extra: 1 } }), ['failed', 'invalid', 'transform']],
    ['one on a damage roll alone', () => send({ id: `dmg-${++ids}`, actorId: 'thorin', kind: 'itemDamage', item: POLY.item, activity: POLY.activity, mode: 0, explicit: false, dice: [{ faces: 6, results: [3] }], transform: { profile: POLY.profile } }), ['failed', 'invalid', 'transform']],
    ...(MIDI ? [
      ['under Midi-QOL, by Challenge Rating with no creature', () => polymorph({ targets: AT_GORRAK, transform: { profile: POLY.profile } }), ['failed', 'creature', null]],
      ['under Midi-QOL, at no one', () => polymorph({ transform: { profile: POLY.profile, creature: POOL_UUID('Wolf') } }), ['failed', 'target', null]],
      ['under Midi-QOL, at a target off the canvas', () => polymorph({ targets: AT_WRAITH, transform: { profile: POLY.profile, creature: POOL_UUID('Wolf') } }), ['failed', 'scene', null]],
    ] : []),
  ]
  for (const [why, made, refused] of refusals) assert.deepEqual(refusalOf(await made()), refused, why)
  const companion = await send({ id: `use-${++ids}`, actorId: 'brakka', of: 'thorin', kind: 'use', item: 'brakkaPoly00000', activity: POLY.activity, targets: AT_GORRAK, slot: 'spell4',
    transform: { profile: POLY.profile, creature: POOL_UUID('Wolf') } })
  assert.deepEqual(refusalOf(companion), MIDI ? ['failed', 'activity', null] : ['failed', 'creature', null], "a companion's creature")
  assert.deepEqual(refusalOf(await use(POLY.item, POLY.activity, { slot: 'spell4', targets: AT_GORRAK, transform: { profile: POLY.profile } }, 'camp-b')),
    ['failed', 'activity', null], 'from an app that reads no transforms')
  // From that app, on one it uses as it is, Shapes of the Pack at the 2nd: the transform alone refused;
  // under Midi-QOL its own isn't used as it is.
  assert.deepEqual(refusalOf(await use(PACK.item, PACK.activity, { slot: 'spell2', transform: { profile: PACK.wolf } }, 'camp-b')),
    MIDI ? ['failed', 'activity', null] : ['failed', 'invalid', 'transform'], 'from that app, on one it uses as it is')
  assert.deepEqual([messages.size, slots(thorin), thorin.items.get('staffPoly000000').system.uses.spent], [cards, before, charges], 'nothing posted or spent')
  ok(`T6: refused: a profile not offered at the level cast at, or through a forward, "activity"; a creature out of band, unticked, for set creatures, through a Cast and a companion's, "creature"${MIDI ? ' (a Cast\'s and a companion\'s Polymorph "activity" under Midi-QOL)' : ''}; a transformation chosen for another kind, malformed, or on damage alone, "invalid" "transform"; from an older app "activity", ${MIDI ? 'Midi-QOL\'s own Shapes of the Pack too' : 'on Shapes of the Pack, used as it is, "invalid" "transform"'}${MIDI ? '; under Midi-QOL, by Challenge Rating with no creature "creature", at no one "target", off the canvas "scene"' : ''}; nothing posted or spent`)
}

/* -------------------------------------------- */
/*  T7-T8: Midi-QOL transforms as it's cast      */
/* -------------------------------------------- */

if (MIDI) {
  // T7: Polymorph cast with the Wolf at Gorrak: Midi transforms him as it's cast, no browser opened,
  // though under dnd5e 5 Midi asks for the creature again; cast again with the Panther, he's
  // reverted first. Shape of the Wolf, Midi's own, at him too.
  const browsed = port.browsers.length
  const before = slots(thorin)
  let made = await polymorph({ targets: AT_GORRAK, transform: { profile: POLY.profile, creature: POOL_UUID('Wolf') } })
  assert.equal(made.status, 'done', JSON.stringify(made))
  assert.deepEqual([transformed.at(-1), useCard(made.id)?.flags.dnd5e?.transform?.uuid, port.browsers.length, slots(thorin).spell4],
    [['gorrak', 'Wolf', 'polymorph'], POOL_UUID('Wolf'), browsed, before.spell4 - 1], 'Gorrak the Wolf as it\'s cast, no browser, a slot spent')
  made = await polymorph({ targets: AT_GORRAK, transform: { profile: POLY.profile, creature: POOL_UUID('Panther') } })
  assert.deepEqual([made.status, reverted.at(-1), transformed.at(-1)], ['done', 'gorrak', ['gorrak', 'Panther', 'polymorph']], 'reverted first, then the Panther')
  made = await use('shapeOfTheWolf0', ONE_FORM, { targets: AT_GORRAK })
  assert.deepEqual([made.status, transformed.at(-1)?.slice(0, 2)], ['done', ['gorrak', 'Wolf']], 'Shape of the Wolf, at him too')
  // Shape of the Self, Midi's own on its user alone: at someone else, refused "target"; with Thorin's
  // token off the Gamemaster's canvas, "scene", nothing spent; else cast at his token, Midi
  // transforming him; since module 0.62.0 under Midi's Requires Targets at "always" too, his token
  // not counted among the none it takes.
  const self = { item: 'selfShape000000', activity: 'selfShape000Form' }
  const spent = () => thorin.items.get(self.item).system.uses.spent
  assert.deepEqual(refusalOf(await use(self.item, self.activity, { targets: AT_GORRAK })), ['failed', 'target', null], 'on its user alone, at Gorrak')
  const drawnThorin = tokens.thorin.object
  delete tokens.thorin.object
  try {
    assert.deepEqual([refusalOf(await use(self.item, self.activity)), spent()], [['failed', 'scene', null], 0], 'Thorin\'s token off the canvas')
  } finally {
    tokens.thorin.object = drawnThorin
  }
  const count = transformed.length
  made = await use(self.item, self.activity)
  assert.deepEqual([made.status, transformed.slice(count).map(each => each.slice(0, 2)), spent()], ['done', [['thorin', 'Wolf']], 1],
    'Shape of the Self, at Thorin\'s token')
  thorin.shapedInto = null
  const rule = midi.settings.requiresTargets
  midi.settings.requiresTargets = 'always'
  thorin.items.get(self.item).updateSource({ 'system.uses.spent': 0 })
  try {
    made = await use(self.item, self.activity)
    assert.deepEqual([made.status, made.reason ?? null, transformed.slice(count + 1).map(each => each.slice(0, 2)), spent()],
      ['done', null, [['thorin', 'Wolf']], 1], 'Shape of the Self, at Thorin\'s token, under Requires Targets "always"')
  } finally {
    midi.settings.requiresTargets = rule
    thorin.shapedInto = null
  }
  ok("T7: under Midi-QOL, Polymorph cast with the Wolf at Gorrak transforms him as it's cast, its card flagged, no browser opened, a slot spent; again with the Panther, reverted first; Shape of the Wolf, Midi's own, at him too; on its user alone, cast at Thorin's token, Midi transforming him, under Requires Targets \"always\" too, refused \"target\" at another and \"scene\" with his token off the canvas")

  // T8: with Replace dnd5e activities off, dnd5e's own Polymorph: cast from the app as without Midi,
  // its card flagged, nothing transformed as it's cast.
  settings.set('ReplaceDefaultActivities', false)
  installTransformActivity()
  try {
    thorin.items.set(POLY.item, new Item5e(thorin, polymorphItem()))
    const own = thorin.items.get(POLY.item).system.activities.get(POLY.activity)
    assert.equal(typeof own.setupTargets, 'undefined', "dnd5e's own activity")
    const count = transformed.length
    made = await polymorph({ targets: AT_GORRAK, transform: { profile: POLY.profile, creature: POOL_UUID('Owl') } })
    assert.deepEqual([made.status, useCard(made.id)?.flags.dnd5e?.transform?.uuid, transformed.length], ['done', POOL_UUID('Owl'), count], "dnd5e's: flagged, nothing transformed")
    const none = await polymorph({ targets: AT_GORRAK, transform: { profile: POLY.profile } })
    assert.equal(none.status, 'done', 'with no creature too, as dnd5e\'s')
  } finally {
    settings.delete('ReplaceDefaultActivities')
    installTransformActivity()
    thorin.items.set(POLY.item, new Item5e(thorin, polymorphItem()))
  }
  ok("T8: with Midi-QOL's Replace dnd5e activities off, Polymorph is dnd5e's own: cast from the app with the Owl, its card flagged, nothing transformed as it's cast; with none, cast as dnd5e casts it")
}

/* -------------------------------------------- */
/*  T9: two characters' uses at once             */
/* -------------------------------------------- */

{
  const mine = { id: `use-${++ids}`, actorId: 'thorin', kind: 'use', item: POLY.item, activity: POLY.activity, slot: 'spell4', targets: AT_GORRAK,
    transform: { profile: POLY.profile, creature: POOL_UUID('Wolf') } }
  const theirs = { id: `use-${++ids}`, actorId: 'vex', kind: 'use', item: POLY.item, activity: POLY.activity, slot: 'spell4', targets: AT_GORRAK,
    transform: { profile: POLY.profile, creature: POOL_UUID('Brown Bear') } }
  // Under dnd5e each use held as its card is about to be made until the other's is too, so that both
  // uses' answers are on as either card is made, as two characters' queues may have them. Midi-QOL's
  // uses are made one at a time (command-uses.mjs's `midiQueued`), each answer on only while its own is.
  const held = new Set(MIDI ? [] : [mine.id, theirs.id])
  const arrived = []
  let release
  const together = new Promise(resolve => { release = resolve })
  const ownMessage = TransformActivity.prototype._createUsageMessage
  TransformActivity.prototype._createUsageMessage = async function (message) {
    const id = message?.data?.flags?.['sending-stone']?.use
    if (held.has(id)) {
      arrived.push(id)
      if (arrived.length === held.size) release()
      await together
    }
    return ownMessage.call(this, message)
  }
  try {
    queue('camp-a', mine, theirs)
    await until(() => results(mine.id).length && results(theirs.id).length, 'both results')
  } finally {
    TransformActivity.prototype._createUsageMessage = ownMessage
  }
  assert.deepEqual([arrived.length, results(mine.id)[0].status, results(theirs.id)[0].status], [held.size, 'done', 'done'],
    MIDI ? 'both made, one after the other' : 'both held at their cards, then made')
  assert.deepEqual([useCard(mine.id)?.flags.dnd5e?.transform?.uuid, useCard(theirs.id)?.flags.dnd5e?.transform?.uuid], [POOL_UUID('Wolf'), POOL_UUID('Brown Bear')],
    'each card its own creature')
  ok(`T9: Thorin's and Vex's Polymorphs cast at once, ${MIDI ? "Midi-QOL's one after the other" : 'both held as their cards are made until both are'}, each card flagged with its own player's creature`)
}

/* -------------------------------------------- */
/*  T10 (module 0.61.0, item 135): the Gamemaster's */
/* -------------------------------------------- */

{
  // T10: Polymorph cast by the Gamemaster at Gorrak from Thorin's sheet, with the Wolf chosen there:
  // made as his player's, the result with its card among its messages. Under dnd5e its card flagged
  // with the profile and the Wolf, as T4's, nothing transformed; under Midi-QOL Gorrak transformed
  // as it's cast, as T7's.
  const browsed = port.browsers.length
  const before = slots(thorin)
  const count = transformed.length
  const made = await polymorph({ targets: AT_GORRAK, by: 'gm', transform: { profile: POLY.profile, creature: POOL_UUID('Wolf') } })
  assert.equal(made.status, 'done', JSON.stringify(made))
  const card = useCard(made.id)
  assert.deepEqual([card?.flags.dnd5e?.transform?.profile, card?.flags.dnd5e?.transform?.uuid, card?.flags['sending-stone'].transform?.creature],
    [POLY.profile, POOL_UUID('Wolf'), { uuid: POOL_UUID('Wolf'), name: 'Wolf' }], 'its card flagged with the profile and the Wolf')
  assert.deepEqual([port.browsers.length, slots(thorin).spell4, made.messages?.includes(card?.id)], [browsed, before.spell4 - 1, true],
    'no browser, a 4th-level slot spent, its card among the messages')
  assert.deepEqual(transformed.slice(count).at(-1) ?? null, MIDI ? ['gorrak', 'Wolf', 'polymorph'] : null,
    MIDI ? "Gorrak the Wolf as it's cast" : 'nothing transformed as it\'s cast')
  ok(`T10 (module 0.61.0): Polymorph cast by the Gamemaster with the Wolf at Gorrak, made as the player's: its card flagged with the profile and the Wolf, among the result's messages, a slot spent, no browser; ${MIDI ? "Gorrak transformed as it's cast" : 'nothing transformed as it\'s cast'}`)
}

console.log(`transforms${MIDI ? ' (Midi)' : ''}${DND5E6 ? ' (dnd5e 6)' : ''}: done, ${oks} ok`)
process.exit(0)
