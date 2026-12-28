// Uses finished in Foundry (module 0.58.0): an activity the app doesn't use itself that it may use as
// it is, dnd5e's own use on the Gamemaster's client with nothing chosen, its card left for the
// Gamemaster to finish: a summoning whose creature isn't found, which dnd5e's Summon button can't
// find either, and a transformation into one set creature, not by Challenge Rating, not Wild Shape's,
// not Midi-QOL's own; never a summoning dnd5e offers no creature at its user's level. What a
// reader's sheet marks (`inFoundry`), a druid's form's as her own, and what an app that doesn't
// read them is sent, byte for byte as before; and the use from the app, with no target, creature or
// enchantment, its card posted, its slot or uses spent, nothing placed or transformed, a spell's
// transformation into the one creature it offers at the level it's cast at, and a use it spent
// restored. The real module; dnd5e 5.3.3's real dice classes, or 6.0.5's with DND5E6=1; dnd5e's
// actors, items and activities ported (actor5e.mjs, activity5e.mjs; the Transform activity from
// transform5e.mjs); scenes and tokens as v14 has them (token-core.mjs); with MIDI=1,
// midi-fake.mjs's workflow and Midi's own Transform activity, and at the end dnd5e's own beside it,
// as with Midi's Replace dnd5e activities off; a stand-in Foundry core and app. Run with --import
// ./unref-timers.mjs --import ./dnd5e-register.mjs, and SLIM_CHECK=1 (every full sheet posted slims
// and expands back). Since module 0.61.0, to an app that reads `inFoundry` 2, any spell's activity
// the app doesn't use itself, marked by its structure, never by its kind (F16-F20, F22): an Order
// activity, another module's, an enchantment with nothing to enchant with, a check not made here, a
// transformation into the first of two creatures or by Challenge Rating, and a forward to any of
// them, each posted as it is from the app, its card's Place Template kept; and any such use made at
// the player's picks, its user among them, as any use is (F10, F19-F22). And since module 0.61.0 a
// held spell's later parts: while Thorin concentrates on Conjure Animals its save spends no slot
// (`consumesSlot: false`), named at the level it was cast at to an app that reads `heldAt`, read
// from the effect or, under Midi-QOL, from the casting's card; used from the app at that level,
// whatever slot is sent, beginning and ending no concentration, Midi's own refused (F16, F23-F25).
// Since module 0.63.0, to an app that reads `heldAt` 2, what's concentrated on says the level it
// was cast at, where it's known (`level`), and which of its later parts spend a slot while it isn't
// held (`spendsSlot`); to one at 1, or none, what it said before, byte for byte (F1, F16, F23,
// F25). And where the casting's card alone says that level, as under Midi-QOL, the sheet sent again
// as the card comes to name the concentration, or is deleted, a token's creature's too (F23).
// Since module 0.64.0, from an app that says it counts on the spell being held (`held`), a later
// part that would spend a slot refused once its spell has ended, never cast anew; one that never
// spends any made, beginning no concentration (F28).
// Since module 0.62.0, under Midi-QOL, its own transformation refused at no one only where Midi
// makes it only at its targets: one of dnd5e 6's mode "form" posted at no one as any use, refused
// under dnd5e 5; one on its user alone, made as it is, of any mode, cast at its user's token (F26).
// And to an app that reads `inFoundry` 3, such a use says so, `someone`, as the refusal at no one
// has it, never on its user alone, never what Requires Targets alone refuses, never without
// Midi-QOL (F22, F27).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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
  'DND5E.TRANSFORM.Action.Transform': 'Transform',
  // The module's own line for a use restored, as its lang file words it.
  'SENDINGSTONE.Chat.Regains': JSON.parse(readFileSync(`${MODULE}/lang/en.json`, 'utf8')).SENDINGSTONE.Chat.Regains,
})
game.i18n.format = function (key, data = {}) {
  return this.localize(key).replace(/\{(\w+)\}/g, (match, name) => ((name in data) ? String(data[name]) : match))
}
globalThis._loc ??= (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key))

const { Actor5e } = await import('./actor5e.mjs')
const {
  Activity, AttackActivity, SaveActivity, DamageActivity, HealActivity, SummonActivity, activityTypes, equip, screen, Item5e,
} = await import('./activity5e.mjs')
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

const { companionActor, createToken, placeToken, scene } = await import('./token-core.mjs')

// ---- The users ----
users.activeGM = user('gm', 'Gamemaster', true)
users.get('gm').targets = new Set()
const alice = user('alice', 'Alice')
user('bob', 'Bob')
if (MIDI) installMidi()
// dnd5e's Transform activity, transform5e.mjs's port, registered after Midi, which puts its own in
// its place; and three kinds the module never uses from the app: an Order activity, another
// module's, and an enchantment with nothing to enchant with, which the sheet leaves to Foundry.
const { installTransformActivity, oneFormItem, polymorphItem, twoFormsItem, TransformActivity } = await import('./transform5e.mjs')
installTransformActivity()
activityTypes.order = class OrderActivity extends Activity { static type = 'order'; static title = 'Order' }
activityTypes.homebrew = class HomebrewActivity extends Activity { static type = 'homebrew'; static title = 'Homebrew' }
activityTypes.enchant ??= class EnchantActivity extends Activity { static type = 'enchant'; static title = 'Enchant' }

// ---- The creatures, as dnd5e's compendium holds them: Find Familiar's own; the 2024 Conjure
// Animals' Spectral Animals and Call the Lost's are found nowhere ----
const CREATURES = {
  'Compendium.dnd5e.monsters.Actor.batCreature00000': { name: 'Bat' },
  'Compendium.dnd5e.monsters.Actor.owlCreature00000': { name: 'Owl' },
}
const LOST = 'Compendium.dnd5e.actors24.Actor.phbSpectralAnima'
const GONE = 'Compendium.gone.monsters.Actor.lostCreature0000'

// ---- Thorin ----
const add = actor => { actors.set(actor.id, actor); return actor }
const spells = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(level => [`spell${level}`, { value: 9, max: 9, level }]))
const profile = (_id, fields = {}) => ({ _id, count: '', cr: '', name: '', uuid: '', level: { min: null, max: null }, types: [], ...fields })
const summonSpell = (id, name, level, activity, system = {}, more = []) => ({
  id, name, type: 'spell', system: { level, method: 'spell', properties: [], ...system },
  activities: [{ type: 'summon', affects: '', duration: { override: false }, ...activity }, ...more],
})
/** Since module 0.61.0, a 1st-level spell with the activities given. */
const plainSpell = (id, name, activities) => ({ id, name, type: 'spell', system: { level: 1, method: 'spell', properties: [] }, activities })
const transformItem = (id, name, activity, fields = {}) => ({
  id, name, type: 'feat', system: { uses: { max: 2, spent: 0, recovery: [{ period: 'lr' }] } },
  activities: [{ id: `${id.slice(0, 10)}Form`.padEnd(16, '0'), type: 'transform', affects: 'creature', count: 1,
    consumption: [{ type: 'itemUses', value: '1' }], ...activity }],
  ...fields,
})
const WOLF = 'Compendium.dnd5e.actors24.Actor.mmWolf0000000000'
const HORSE = 'Compendium.dnd5e.actors24.Actor.mmRidingHorse000'
const wolf = profile('wolfProfile00000', { name: 'Wolf', uuid: WOLF })
const thorin = add(new Actor5e({ id: 'thorin', name: 'Thorin', owners: ['alice'], mods: { wis: 3 } }))
alice.character = thorin
equip(thorin, {
  spells,
  items: [
    // Call the Lost, 1st: its one creature's compendium gone.
    summonSpell('lostCall', 'Call the Lost', 1, { id: 'lcSummon', profiles: [profile('lostProfile00000', { uuid: GONE })] }),
    // The 2024 Conjure Animals as the table's may stand (dnd5e's spells24 conjure-animals.yml): its
    // Spectral Animals, a creature not found, then its Dexterity save, which, as dnd5e's activities
    // do unless they override it, takes the spell's concentration (F24).
    summonSpell('conjureLost', 'Conjure Animals', 3, { id: 'phbsplConjureAni', profiles: [profile('spectralProfile0', { uuid: LOST })] },
      { properties: ['concentration'] },
      [{ id: 'caDexSave0000000', type: 'save', save: ['dex'], dc: 13, affects: 'creature', duration: { override: false },
        damage: [{ number: 3, denomination: 8, types: ['slashing'] }] }]),
    // Find Familiar, 1st: its Bat and Owl found, cast from the app as before.
    summonSpell('findFamiliar', 'Find Familiar', 1, {
      id: 'ffSummon', profiles: [profile('batProfile000000', { uuid: 'Compendium.dnd5e.monsters.Actor.batCreature00000' }),
        profile('owlProfile000000', { uuid: 'Compendium.dnd5e.monsters.Actor.owlCreature00000' })],
    }),
    // Into one set creature, and into one of two (transform5e.mjs's fixtures).
    oneFormItem(), twoFormsItem(),
    // A 2nd-level spell into one set creature at a time, its profiles split by the level it's cast
    // at: the Wolf to the 3rd, the Riding Horse from the 3rd, so one at the 2nd and the 4th, two at
    // the 3rd.
    { id: 'packShapes00000', name: 'Shapes of the Pack', type: 'spell', system: { level: 2, method: 'spell', properties: [] },
      activities: [{ id: 'packShapesForm00', type: 'transform', affects: 'creature', count: 1, transform: { mode: '', preset: '' },
        profiles: [profile('wolfProfile00000', { name: 'Wolf', uuid: WOLF, level: { min: null, max: 3 } }),
          profile('horseProfile0000', { name: 'Riding Horse', uuid: HORSE, level: { min: 3, max: null } })] }] },
    // Polymorph, by Challenge Rating; and a hand-made Wild Shape's, a creature named but its preset Wild Shape's.
    transformItem('polymorphSpell0', 'Beast Within', { transform: { mode: 'cr', preset: 'polymorph' }, profiles: [profile('crProfile0000000', { cr: '4' })] }),
    transformItem('wildFormFeat000', 'Wild Form', { transform: { mode: '', preset: 'wildshape' }, profiles: [wolf] }),
    // What's left to Foundry still: an Order activity, another module's, an enchantment with nothing.
    { id: 'orderly', name: 'Orderly', type: 'feat', system: {}, activities: [{ id: 'orderOrder000000', type: 'order' }] },
    { id: 'homebrew', name: 'Homebrew', type: 'feat', system: {}, activities: [{ id: 'homebrewUse00000', type: 'homebrew' }] },
    { id: 'enchantLater', name: 'Enchant Later', type: 'feat', system: {}, activities: [{ id: 'enchantNone00000', type: 'enchant' }] },
    // A feature that calls a creature found nowhere, offered only from its user's 5th level, as its
    // profile's levels have it: at Thorin's, dnd5e offers it none, so it stays Foundry's.
    { id: 'deepCall', name: 'Call of the Deep', type: 'feat', system: {},
      activities: [{ id: 'dcSummon', type: 'summon', affects: '', profiles: [profile('deepProfile00000', { uuid: GONE, level: { min: 5, max: null } })] }] },
    // A staff that casts Call the Lost from its charges, through the copy dnd5e keeps.
    { id: 'staffLost', name: 'Staff of the Lost', type: 'consumable', system: { properties: [], quantity: 1, uses: { max: 3, spent: 0 } },
      activities: [{ id: 'slCast', type: 'cast', spell: { level: 1 }, consumption: [{ type: 'itemUses', value: '1' }] }] },
    { id: 'staffLostCopy', name: 'Call the Lost', type: 'spell', flags: { dnd5e: { cachedFor: '.Item.staffLost.Activity.slCast' } },
      system: { level: 1, method: 'spell', properties: [] }, activities: [{ id: 'slcSummon', type: 'summon', affects: '', profiles: [profile('lostProfile00000', { uuid: GONE })] }] },
    // Call the Lost as a feat's spell, cast free once a day through its forward.
    { id: 'freeLost', name: 'Call the Lost (Gifted)', type: 'spell', system: { level: 1, method: 'innate', properties: [] },
      activities: [{ id: 'flCall', type: 'summon', affects: '', profiles: [profile('lostProfile00000', { uuid: GONE })] },
        { id: 'flFree', type: 'forward', name: 'Cast (free casting)', activity: { id: 'flCall' },
          consumption: [{ type: 'activityUses', value: '1' }], uses: { max: 1, spent: 0, recovery: [{ period: 'lr' }] } }] },
    // Since module 0.61.0, spells of kinds the app doesn't use, each posted as it is to an app that
    // reads inFoundry 2: an Order activity at a creature; another module's kind at two, with its free
    // casting, a forward to it spending its own use; an enchantment with nothing to enchant with; a
    // check, made here under dnd5e 5 alone; an attack, then another module's kind at one creature;
    // and Polymorph, by Challenge Rating (transform5e.mjs's).
    plainSpell('riteOfOrder0000', 'Rite of Order', [{ id: 'riteOrder0000000', type: 'order', affects: 'creature', count: 1 }]),
    plainSpell('hedgeCharm00000', 'Hedge Charm', [{ id: 'hedgeCharmUse000', type: 'homebrew', affects: 'creature', count: 2 },
      { id: 'hedgeCharmFree00', type: 'forward', name: 'Free casting', activity: { id: 'hedgeCharmUse000' },
        consumption: [{ type: 'activityUses', value: '1' }], uses: { max: 1, spent: 0, recovery: [{ period: 'lr' }] } }]),
    plainSpell('blessBlade00000', 'Bless the Blade', [{ id: 'blessBladeEnch00', type: 'enchant', affects: '' }]),
    plainSpell('riddleStone0000', 'Riddle of Stone', [{ id: 'riddleCheck00000', type: 'check', affects: 'creature', count: 1,
      check: { ability: 'wis', dc: { calculation: '', formula: '13' } } }]),
    plainSpell('briarLash000000', 'Briar Lash', [
      { id: 'briarLashHit0000', name: 'Attack', type: 'attack', ability: 'int', labels: { modifier: '5' }, damage: [{ number: 1, denomination: 8, types: ['slashing'] }] },
      { id: 'briarTangle00000', name: 'Tangle', type: 'homebrew', affects: 'creature', count: 1 }]),
    polymorphItem(),
  ],
})

// ---- Elowen, Alice's druid, in Wild Shape as a Wolf: dnd5e's form keeping her Call the Lost and
// her Shape of the Wolf (transformInto's keepSpells and keepFeats), a world actor of its own,
// dnd5e's flags naming her ----
const elowenItems = () => [
  summonSpell('elowenLost', 'Call the Lost', 1, { id: 'elSummon', profiles: [profile('lostProfile00000', { uuid: GONE })] }),
  oneFormItem({ id: 'elowenWolfShape' }),
]
const elowen = add(new Actor5e({ id: 'elowen', name: 'Elowen', owners: ['alice'], mods: { wis: 3 } }))
equip(elowen, { spells, items: elowenItems() })
const elowenWolf = add(new Actor5e({ id: 'elowenWolf', name: 'Elowen (Wolf)', owners: ['alice'], mods: { str: 2 }, flags: { isPolymorphed: true, originalActor: 'elowen' } }))
equip(elowenWolf, { spells, items: elowenItems() })

// ---- The arena, and Brakka, Alice's sidekick, who turns into a Wolf too ----
const arena = scene('arena', { active: true })
globalThis.canvas ??= {}
canvas.scene ??= arena
const brakka = companionActor('brakka', 'Brakka', {
  owners: ['alice'], linked: true, spec: { mods: { str: 3 }, hp: { value: 30, max: 30, temp: 0 } },
  // Since module 0.61.0 a spell of another module's kind too, marked to an app that reads inFoundry 2;
  // and a 2nd-level spell taking concentration, whose save after its first activity is held while
  // she concentrates on it.
  gear: { items: [oneFormItem({ id: 'brakkaWolfShape' }),
    plainSpell('brakkaWard00000', 'Thorn Ward', [{ id: 'brakkaWardUse000', type: 'homebrew', affects: 'creature', count: 1 }]),
    { id: 'brakkaBriars000', name: 'Grasping Briars', type: 'spell', system: { level: 2, method: 'spell', properties: ['concentration'] },
      activities: [{ id: 'brakkaBriarsHold', type: 'utility', affects: 'creature', count: 1 },
        { id: 'brakkaBriarsSave', type: 'save', save: ['str'], dc: 13, affects: 'creature', count: 1, damage: [{ number: 2, denomination: 6, types: ['slashing'] }] }] }] },
})
placeToken(arena, brakka, { id: 'brakkaToken00000', name: 'Brakka', actorLink: true })
const scenesSync = globalThis.fromUuidSync
globalThis.fromUuidSync = (uuid, options) => CREATURES[uuid] ?? scenesSync?.(uuid, options) ?? null

// ---- The app ----
// Ashlands' app reads uses finished in Foundry; Mirkwood's reads summons but not those. Each takes
// Wild Shape, as a shaped character's sheet is her form's.
const READS = { commands: true, companions: 1, wildShape: 1, summons: 1, inFoundry: 1 }
const OLDER = { commands: true, companions: 1, wildShape: 1, summons: 1 }
const app = { events: [], polls: [], waiting: new Map(), wake: null, answers: { 'camp-a': READS, 'camp-b': OLDER } }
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
  { id: 'camp-a', title: 'Ashlands', characters: ['thorin', 'elowen'], rolls: true, attacks: true },
  { id: 'camp-b', title: 'Mirkwood', characters: ['thorin', 'elowen'], rolls: true, attacks: true },
])
await Hooks.callAll('ready')
const { diceStatus } = await import(`${MODULE}/scripts/dice-plan.mjs`)
const { heartbeat } = await import(`${MODULE}/scripts/heartbeat.mjs`)
const { characterSheet } = await import(`${MODULE}/scripts/sheet.mjs`)
const { inFoundryReader, noteInFoundryFormat } = await import(`${MODULE}/scripts/in-foundry.mjs`)
await until(() => app.polls.length > 0, 'the first fetch')
await until(() => sheetOf('thorin') && sheetOf('thorin', 'camp-b'), "Thorin's sheets")
await until(() => sheetOf('elowen') && sheetOf('elowen', 'camp-b'), "Elowen's sheets")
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
const listedOf = (sheet, id, activity) => rowOf(sheet, id)?.activities?.find(each => each.id === activity)?.activity ?? null
/** Where two plain values differ, each as a path: the first difference down each branch. */
function differences(a, b, path = '') {
  if (Object.is(a, b)) return []
  if (!a || !b || (typeof a !== 'object') || (typeof b !== 'object') || (Array.isArray(a) !== Array.isArray(b))) return [path]
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].flatMap(key => differences(a[key], b[key], `${path}/${key}`))
}
const SUMMON_LOST = { type: 'summon', inFoundry: true }
// The rows a sheet for an app that reads them marks, by section: the summons whose creature isn't
// found, the staff's Cast of one, and, but under Midi-QOL, the transformation into one creature.
const EXPECTED_ROWS = [
  ...(MIDI ? [] : ['actions:shapeOfTheWolf0']), 'actions:staffLost', ...(MIDI ? [] : ['features:shapeOfTheWolf0']),
  'inventory:staffLost', 'spells:conjureLost', 'spells:freeLost', 'spells:lostCall', ...(MIDI ? [] : ['spells:packShapes00000']),
  'spells:staffLostCopy',
]
const TRANSFORMED = { type: 'transform', inFoundry: true }

/* -------------------------------------------- */
/*  F1: which apps read them                     */
/* -------------------------------------------- */

for (const [said, reads] of [[1, true], [2, true], [true, false], ['1', false], [0, false], [1.5, false], [undefined, false]]) {
  noteInFoundryFormat('probe', (said === undefined) ? {} : { inFoundry: said })
  assert.equal(inFoundryReader('probe'), reads, `inFoundry ${JSON.stringify(said)}`)
}
noteInFoundryFormat('probe', null)
assert.equal(inFoundryReader('probe'), false, 'an answer with no features')
assert.deepEqual([inFoundryReader('camp-a'), inFoundryReader('camp-b')], [true, false], "Ashlands' app reads them, Mirkwood's doesn't")
ok('F1: features.inFoundry read as a whole number of 1 or more, 2 among them; true, "1", 0, 1.5 and nothing are not')
// Since module 0.61.0 features.heldAt alike; since 0.63.0 its number kept, the one before given
// back as another is noted.
const { heldAtFormat, heldAtReader, noteHeldAtFormat } = await import(`${MODULE}/scripts/held-at.mjs`)
let heldBefore = 0
for (const [said, format] of [[1, 1], [2, 2], [3, 3], [true, 0], [2, 2], ['1', 0], ['2', 0], [0, 0], [1.5, 0], [2.5, 0], [1, 1], [undefined, 0]]) {
  assert.equal(noteHeldAtFormat('probe', (said === undefined) ? {} : { heldAt: said }), heldBefore, `the one before heldAt ${JSON.stringify(said)}`)
  assert.deepEqual([heldAtFormat('probe'), heldAtReader('probe')], [format, format >= 1], `heldAt ${JSON.stringify(said)}`)
  heldBefore = format
}
noteHeldAtFormat('probe', { heldAt: 1 })
assert.equal(noteHeldAtFormat('probe', null), 1, '1 before an answer with no features')
assert.deepEqual([heldAtFormat('probe'), heldAtReader('probe')], [0, false], 'an answer with no features')
ok('F1: features.heldAt read as a whole number of 1 or more, 1, 2 or 3 as it says, the one before given back; true, "1", "2", 0, 1.5, 2.5 and nothing are not')

/* -------------------------------------------- */
/*  F2-F7: the sheet                             */
/* -------------------------------------------- */

const plainSheet = characterSheet(thorin, undefined, { summons: true })
const markedSheet = characterSheet(thorin, undefined, { summons: true, inFoundry: true })
{
  // To an app that doesn't read them: the sheet built with the option off, byte for byte, posted too.
  assert.deepEqual(characterSheet(thorin, undefined, { summons: true, inFoundry: false }), plainSheet, 'the option off is no option')
  assert.ok(!JSON.stringify(sheetOf('thorin', 'camp-b')).includes('inFoundry'), "Mirkwood's posted sheet marks none")
  assert.ok(!JSON.stringify(companionSheet('brakka', 'camp-b')).includes('inFoundry'), "nor Brakka's")
  // To one that does: only the rows with a marked activity differ, each row as it reads in the sheet
  // with no activity before: a Cast's, a spell's whose summon is marked, an item's whose only activity
  // is, in Features, Inventory and Spells as on Actions, now carrying what it rolls.
  const changed = differences(plainSheet, markedSheet)
  const rowPath = path => path.split('/').slice(0, path.startsWith('/inventory/') ? 6 : 5).join('/')
  const at = (sheet, path) => path.split('/').slice(1).reduce((value, key) => value?.[key], sheet)
  const rows = [...new Set(changed.map(rowPath))]
  const markedIn = row => row?.activity?.inFoundry === true || (row?.activities ?? []).some(each => each.activity?.inFoundry === true)
  for (const path of rows) {
    assert.ok(markedIn(at(markedSheet, path)), `${path} (${at(markedSheet, path)?.id}) has a marked activity`)
    assert.equal(at(plainSheet, path)?.activity ?? null, (at(plainSheet, path)?.activities ?? []).length ? at(plainSheet, path).activity : null, `${path} had none of its own`)
    assert.equal(at(plainSheet, path)?.id, at(markedSheet, path)?.id, `${path} the same row`)
  }
  const ids = rows.map(path => `${path.split('/')[1]}:${at(markedSheet, path).id}`).sort()
  assert.deepEqual(ids, EXPECTED_ROWS, 'the rows marked')
  ok('F2: to an app that reads no inFoundry, the sheet is the one built with the option off, its posted copy and its companion\'s marking none; to one that does, only the marked activities differ, each none before: Call the Lost, Conjure Animals, Shape of the Wolf and the staff\'s Cast')
}
{
  // F3: a summoning whose creature isn't found.
  assert.deepEqual(activityOf(sheetOf('thorin'), 'lostCall'), { id: 'lcSummon', ...SUMMON_LOST, targets: activityOf(sheetOf('thorin'), 'lostCall').targets })
  assert.equal(activityOf(sheetOf('thorin'), 'lostCall').summon, undefined, 'no summon block')
  assert.equal(activityOf(sheetOf('thorin', 'camp-b'), 'lostCall'), null, 'to a summons reader without inFoundry, none')
  assert.equal(activityOf(characterSheet(thorin, undefined, { inFoundry: true }), 'lostCall')?.inFoundry, true, 'marked whether or not it reads summons')
  // The 2024 Conjure Animals: its summon leads, marked; its save beneath, as before.
  const conjure = rowOf(sheetOf('thorin'), 'conjureLost')
  assert.deepEqual([conjure.activity?.type, conjure.activity?.inFoundry, conjure.activities?.map(each => each.activity?.type)],
    ['summon', true, ['summon', 'save']], 'Conjure Animals: its summon marked, its save after it')
  ok('F3: a summoning whose creature isn\'t found is {type: "summon", inFoundry: true}, its targets, no summon block; null to a summons reader that reads no inFoundry; the 2024 Conjure Animals\' summon leads marked, its save after it')
}
{
  // F4: one whose creature is found is the summon it was.
  const familiar = activityOf(sheetOf('thorin'), 'findFamiliar')
  assert.deepEqual([familiar?.type, familiar?.inFoundry, familiar?.summon?.profiles?.length], ['summon', undefined, 2])
  assert.deepEqual(familiar, activityOf(sheetOf('thorin', 'camp-b'), 'findFamiliar'), 'the same as to a summons reader without inFoundry')
  ok('F4: a summoning whose creature is found is never marked: Find Familiar\'s summon, with its Bat and Owl, as to any summons reader')
}
const actionOf = (sheet, id) => (sheet?.actions ?? []).flatMap(section => section.actions).find(row => row.id === id)?.activity ?? null
const markOf = activity => (activity ? { type: activity.type, inFoundry: activity.inFoundry } : null)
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
const refusalOf = made => [made.status, made.reason, made.error ?? null]
const ONE_FORM = 'shapeOfTheWoForm'
{
  // F5: transforms: into one set creature, marked; into one of two, by Challenge Rating, with Wild
  // Shape's preset, or under Midi-QOL, none, as before.
  const sheet = sheetOf('thorin')
  assert.deepEqual(markOf(actionOf(sheet, 'shapeOfTheWolf0')), MIDI ? null : TRANSFORMED, 'into one set creature')
  for (const [id, why] of [['beastShapes00000', 'into one of two'], ['polymorphSpell0', 'by Challenge Rating'], ['wildFormFeat000', "Wild Shape's preset"]]) {
    assert.equal(actionOf(sheet, id), null, why)
  }
  assert.equal(actionOf(sheetOf('thorin', 'camp-b'), 'shapeOfTheWolf0'), null, 'to an app that reads no inFoundry, none')
  // Its own use counted on its row, its maximum, stored as "1", worked out as dnd5e works it out.
  const counted = rowOf(sheet, 'shapeOfTheWolf0')?.uses
  assert.deepEqual([counted?.value, counted?.max, counted?.counter], [1, 1, { item: 'shapeOfTheWolf0' }], 'its use counted, 1 of 1')
  ok(MIDI
    ? 'F5: under Midi-QOL no transformation is marked, into one set creature or not'
    : 'F5: a transformation into one set creature is {type: "transform", inFoundry: true}; into one of two, by Challenge Rating or with Wild Shape\'s preset, none, as to an app that reads no inFoundry')
  ok('F5: Shape of the Wolf\'s own use counted on its row, 1 of 1, its item\'s')
}
{
  // F6: what's left to Foundry still.
  const sheet = sheetOf('thorin')
  assert.deepEqual(['orderly', 'homebrew', 'enchantLater'].map(id => actionOf(sheet, id)), [null, null, null])
  ok('F6: an Order activity, another module\'s and an enchantment with nothing to enchant with stay Foundry\'s')
}
{
  // F6b: a summoning whose creature isn't found, but that dnd5e offers no profile at its user's
  // level, would summon nothing even in Foundry: it stays Foundry's, unmarked, and its use from the
  // app is refused "activity", nothing posted.
  const sheet = sheetOf('thorin')
  assert.ok(rowOf(sheet, 'deepCall'), 'Call of the Deep is listed')
  assert.equal(activityOf(sheet, 'deepCall'), null, 'unmarked')
  assert.equal(activityOf(characterSheet(thorin, undefined, { summons: true, inFoundry: true }), 'deepCall'), null, 'built so too')
  const cards = messages.size
  assert.deepEqual(refusalOf(await use('deepCall', 'dcSummon')), ['failed', 'activity', null], 'its use refused')
  assert.equal(messages.size, cards, 'nothing posted')
  ok('F6b: a summoning whose creature isn\'t found and that offers none at its user\'s level stays Foundry\'s: unmarked, its use refused "activity", nothing posted')
}
{
  // F7: a Cast whose spell leads with a summoning whose creature isn't found is marked; a forward to
  // one isn't, and its use is refused.
  const sheet = sheetOf('thorin')
  assert.equal(actionOf(sheet, 'staffLost')?.inFoundry, true, "the staff's Cast")
  assert.equal(listedOf(sheet, 'freeLost', 'flFree'), null, 'the forward')
  const cards = messages.size
  const made = await use('freeLost', 'flFree')
  assert.deepEqual(refusalOf(made), ['failed', 'activity', null], JSON.stringify(made))
  assert.equal(messages.size, cards, 'nothing posted')
  ok("F7: the staff's Cast of Call the Lost is marked as its spell's summon; Call the Lost's free casting, a forward, isn't, and its use is refused \"activity\"")
}
{
  // F11: a heartbeat's answer that starts them sends Mirkwood Thorin's sheet and Brakka's again,
  // marked; the same again sends nothing; one that stops them, again without. A hello's answer that
  // starts them sends nothing of its own: the hello's sheets follow it, each once.
  const { HELLO_WANTED_HOOK } = await import(`${MODULE}/scripts/constants.mjs`)
  const posted = (type, from) => ofType(since(from), type, 'camp-b')
  const beat = async (answer, why) => {
    const from = app.events.length
    app.answers['camp-b'] = answer
    clock += 31_000
    heartbeat()
    await until(() => ofType(since(from), 'bridge.heartbeat', 'camp-b').length, `the heartbeat, ${why}`)
    await settle()
    return from
  }
  let from = await beat({ ...OLDER, inFoundry: 1 }, 'starting them')
  // Brakka's sheet changes, and so is sent again, only where his transformation is marked: under
  // Midi-QOL it's the sheet it was, which the companions' sync doesn't send twice.
  const brakkaChanges = !MIDI
  await until(() => sheetOf('thorin', 'camp-b', from) && (!brakkaChanges || companionSheet('brakka', 'camp-b', from)), 'the sheets again')
  await settle()
  assert.equal(inFoundryReader('camp-b'), true)
  assert.deepEqual([posted('character.updated', from).filter(e => e.data.character.id === 'thorin').length, posted('companion.updated', from).filter(e => e.data.companion.key === 'brakka').length], [1, brakkaChanges ? 1 : 0], 'each once, where it changed')
  assert.deepEqual(markOf(activityOf(sheetOf('thorin', 'camp-b', from), 'lostCall')), SUMMON_LOST, 'marked')
  from = await beat({ ...OLDER, inFoundry: 1 }, 'the same again')
  assert.deepEqual([posted('character.updated', from).length, posted('companion.updated', from).length], [0, 0], 'nothing again')
  from = await beat(OLDER, 'stopping them')
  await until(() => sheetOf('thorin', 'camp-b', from) && (!brakkaChanges || companionSheet('brakka', 'camp-b', from)), 'the sheets again, without')
  assert.equal(inFoundryReader('camp-b'), false)
  assert.equal(activityOf(sheetOf('thorin', 'camp-b', from), 'lostCall'), null, 'without')
  from = app.events.length
  app.answers['camp-b'] = { ...OLDER, inFoundry: 1 }
  await Hooks.callAll(HELLO_WANTED_HOOK, 'camp-b')
  await until(() => ofType(since(from), 'bridge.hello', 'camp-b').length, "Mirkwood's hello")
  await until(() => sheetOf('thorin', 'camp-b', from) && companionSheet('brakka', 'camp-b', from), "the hello's sheets")
  await settle()
  assert.equal(inFoundryReader('camp-b'), true, 'read from the hello')
  assert.deepEqual([posted('character.updated', from).filter(e => e.data.character.id === 'thorin').length, posted('companion.updated', from).filter(e => e.data.companion.key === 'brakka').length], [1, 1], 'each once after the hello')
  from = await beat(OLDER, 'stopping them again')
  await until(() => sheetOf('thorin', 'camp-b', from), 'the sheet again, without')
  await settle()
  ok(`F11: a heartbeat's answer that starts inFoundry sends Thorin's sheet${MIDI ? '' : " and Brakka's"} again, each once, marked${MIDI ? " (Brakka's, marking nothing under Midi-QOL, isn't sent twice)" : ''}; the same answer again sends nothing; one that stops it, again without; a hello's answer that starts it sends nothing of its own, the hello's sheets each once`)
}
{
  // F12: a companion's transformation into one set creature, marked as a character's is.
  assert.deepEqual(markOf(actionOf(companionSheet('brakka'), 'brakkaWolfShape')), MIDI ? null : TRANSFORMED)
  ok(MIDI ? "F12: under Midi-QOL, Brakka's transformation is marked no more than Thorin's" : "F12: Brakka's transformation into a Wolf is marked as Thorin's is")
}
/* -------------------------------------------- */
/*  F8-F10: the use                              */
/* -------------------------------------------- */

const slots = actor => Object.fromEntries(Object.entries(actor.system.spells).map(([key, pool]) => [key, pool.value]))
const usesOf = (actor, item) => actor.items.get(item).system.uses.spent
const useCard = id => [...messages.values()].find(m => m.flags?.['sending-stone']?.use === id) ?? null
/** Each use of an activity of this class as it's called, while `act` runs: its usage and dialog. */
async function usesThrough(Class, act) {
  const calls = []
  const real = Class.prototype.use
  Class.prototype.use = function (usage, dialog, message) {
    calls.push({ usage: structuredClone(usage), dialog })
    return real.call(this, usage, dialog, message)
  }
  try {
    return { made: await act(), calls }
  } finally {
    Class.prototype.use = real
  }
}
{
  // F8: a transformation into one set creature, used from the app: dnd5e's own use, once, nothing
  // asked and no template; its card, flagged with the creature, the Gamemaster's to press Transform
  // on; nothing transformed; its use spent.
  const spent = usesOf(thorin, 'shapeOfTheWolf0')
  const cards = messages.size
  const actorsBefore = actors.size
  const { made, calls } = await usesThrough(activityTypes.transform, () => use('shapeOfTheWolf0', ONE_FORM))
  if (MIDI) {
    assert.deepEqual(refusalOf(made), ['failed', 'activity', null], JSON.stringify(made))
    assert.deepEqual([calls.length, messages.size, usesOf(thorin, 'shapeOfTheWolf0')], [0, cards, spent], 'nothing used')
    ok('F8: under Midi-QOL, a transformation into one set creature is refused "activity", as before: nothing used, posted or spent')
  } else {
    assert.equal(made.status, 'done', JSON.stringify(made))
    assert.equal(calls.length, 1, 'used once')
    assert.deepEqual([calls[0].dialog?.configure, calls[0].usage.create?.measuredTemplate], [false, false], 'nothing asked, no template')
    const card = useCard(made.id)
    assert.ok(card, 'its card')
    assert.equal(messages.size, cards + 1, 'one card')
    assert.deepEqual([card.flags.dnd5e?.transform?.profile, card.flags.dnd5e?.transform?.uuid], ['wolfProfile00000', WOLF], "flagged with the Wolf's profile and uuid")
    assert.deepEqual([actors.size, thorin.name], [actorsBefore, 'Thorin'], 'nothing transformed')
    assert.equal(usesOf(thorin, 'shapeOfTheWolf0'), spent + 1, 'one use spent')
    assert.equal(made.use?.type, 'transform')
    ok("F8: Shape of the Wolf used from the app: dnd5e's own use once, configure false, no template; one card flagged with the Wolf's profile and uuid, nothing transformed, a use spent; done, its use a transform")
  }
}
if (!MIDI) {
  // F14: Shape of the Wolf's use, spent by F8, restored from the app as any item's uses are: from
  // the count the app showed, 0, back to 1, with the character's line in chat.
  assert.equal(usesOf(thorin, 'shapeOfTheWolf0'), 1, 'its one use spent')
  const id = `restore-${++ids}`
  const made = await send({ id, actorId: 'thorin', kind: 'restore', mode: 0, explicit: false, counter: { item: 'shapeOfTheWolf0' }, count: 1, from: 0 })
  assert.equal(made.status, 'done', JSON.stringify(made))
  const line = [...messages.values()].find(m => m.flags?.['sending-stone']?.request === id)
  assert.deepEqual([usesOf(thorin, 'shapeOfTheWolf0'), line?.content], [0, '<p>Regains 1 · Shape of the Wolf</p>'], 'none spent, 1 of 1 again, its line naming it')
  assert.deepEqual(refusalOf(await send({ id: `restore-${++ids}`, actorId: 'thorin', kind: 'restore', mode: 0, explicit: false, counter: { item: 'shapeOfTheWolf0' }, count: 1, from: 1 })), ['failed', 'full', null], 'none used now')
  ok('F14: Shape of the Wolf\'s use, spent from the app, restored from it, 0 to 1 of 1, its line naming it; again at full, "full"')
}
{
  // F8b: a spell's transformation read again at the level it's cast at: at the 3rd, where dnd5e
  // offers two creatures and would ask which in its window, refused "activity", nothing spent or
  // posted; at its own 2nd, the Wolf; at the 4th, the Riding Horse alone, its card flagged with it,
  // though dnd5e takes the first offered at the spell's own level unless it's told which.
  const shapes = thorin.items.get('packShapes00000')
  assert.deepEqual(markOf(listedOf(sheetOf('thorin'), 'packShapes00000', 'packShapesForm00') ?? activityOf(sheetOf('thorin'), 'packShapes00000')),
    MIDI ? null : TRANSFORMED, 'its sheet marks it, by the one creature at its own level')
  const before = slots(thorin)
  const cards = messages.size
  if (MIDI) {
    assert.deepEqual(refusalOf(await use('packShapes00000', 'packShapesForm00', { slot: 'spell2' })), ['failed', 'activity', null])
    assert.deepEqual([slots(thorin), messages.size], [before, cards], 'nothing spent or posted')
    ok('F8b: under Midi-QOL, Shapes of the Pack is refused "activity" at its own level too, nothing spent or posted')
  } else {
    assert.deepEqual(refusalOf(await use('packShapes00000', 'packShapesForm00', { slot: 'spell3' })), ['failed', 'activity', null], 'at the 3rd, two creatures')
    assert.deepEqual([slots(thorin), messages.size], [before, cards], 'nothing spent or posted at the 3rd')
    const flagged = async slot => {
      const made = await use('packShapes00000', 'packShapesForm00', { slot })
      assert.equal(made.status, 'done', JSON.stringify(made))
      const transform = useCard(made.id)?.flags.dnd5e?.transform ?? {}
      return [transform.profile, transform.uuid, made.use?.type]
    }
    assert.deepEqual(await flagged('spell2'), ['wolfProfile00000', WOLF, 'transform'], 'at its own 2nd, the Wolf')
    assert.deepEqual(await flagged('spell4'), ['horseProfile0000', HORSE, 'transform'], 'at the 4th, the Riding Horse')
    assert.deepEqual([slots(thorin).spell2, slots(thorin).spell3, slots(thorin).spell4, messages.size],
      [before.spell2 - 1, before.spell3, before.spell4 - 1, cards + 2], 'a 2nd- and a 4th-level slot spent, two cards')
    assert.equal(shapes.name, 'Shapes of the Pack')
    ok('F8b: Shapes of the Pack read again at the level it\'s cast at: at the 3rd, two creatures, refused "activity" with nothing spent or posted; at its own 2nd its card names the Wolf, at the 4th the Riding Horse, each spending its slot')
  }
}
{
  // F9: Call the Lost at the 4th: dnd5e's own use, placing nothing; a 4th-level slot spent; its card
  // posted, with no choice on it.
  const before = slots(thorin)
  const cards = messages.size
  const placed = screen.placed.length
  const { made, calls } = await usesThrough(activityTypes.summon ?? SummonActivity, () => use('lostCall', 'lcSummon', { slot: 'spell4' }))
  assert.equal(made.status, 'done', JSON.stringify(made))
  assert.equal(calls.length, 1, 'used once')
  assert.equal(calls[0].usage.create?.summons, false, 'placing nothing')
  assert.equal(slots(thorin).spell4, before.spell4 - 1, 'a 4th-level slot spent')
  assert.deepEqual([screen.placed.length, messages.size], [placed, cards + 1], 'nothing placed, its card posted')
  assert.equal(useCard(made.id)?.flags['sending-stone']?.summon, undefined, 'no choice on it')
  assert.equal(made.use?.type, 'summon')
  ok(`F9: Call the Lost cast from the app at the 4th${MIDI ? ', through Midi-QOL\'s workflow' : ''}: summons false, a 4th-level slot spent, nothing placed, its card posted with no choice; done, a summon's use`)
}
{
  // F10: what a use made as it is refuses. Since module 0.61.0 it takes the player's picks and
  // `self`, as any use with targets does (F21), and so at its user is made, its user on its card
  // (F19): a target that isn't there is still refused, by the targets' own check.
  const cards = messages.size
  const before = slots(thorin)
  const refusals = [
    ['at a target that isn\'t there', ['lostCall', 'lcSummon', { targets: [{ combatId: 'none', combatantId: 'none' }] }], ['failed', 'target', null]],
    ['with a creature chosen', ['lostCall', 'lcSummon', { summon: { profile: 'lostProfile00000' } }], ['failed', 'invalid', 'summon']],
    ['with an enchantment chosen', ['lostCall', 'lcSummon', { enchant: { profile: 'lostProfile00000' } }], ['failed', 'invalid', 'enchant']],
  ]
  for (const [why, [item, activity, fields], refused] of refusals) {
    assert.deepEqual(refusalOf(await use(item, activity, fields)), refused, why)
  }
  assert.deepEqual(refusalOf(await use('lostCall', 'lcSummon', {}, 'camp-b')), ['failed', 'activity', null], 'from an app that reads no inFoundry')
  if (!MIDI) {
    const item = thorin.items.get('shapeOfTheWolf0')
    const spent = item.system.uses.spent
    item.updateSource({ 'system.uses.spent': item.system.uses.max })
    // Refused as dnd5e's own check of its cost refuses it, its warning the error.
    assert.deepEqual(refusalOf(await use('shapeOfTheWolf0', ONE_FORM)).slice(0, 2), ['failed', 'consume'], 'with no use left')
    item.updateSource({ 'system.uses.spent': spent })
  }
  assert.deepEqual([messages.size, slots(thorin)], [cards, before], 'nothing posted or spent')
  ok(`F10: a use made as it is is refused at a target that isn't there, "target"; with a creature or an enchantment chosen, "invalid"; from an app that reads no inFoundry, "activity"${MIDI ? '' : '; with no use left, "consume"'}; nothing posted or spent`)
}
{
  // F12: Brakka's transformation into a Wolf, used as Thorin's is.
  const spent = usesOf(brakka, 'brakkaWolfShape')
  const made = await send({ id: `use-${++ids}`, actorId: 'brakka', of: 'thorin', kind: 'use', item: 'brakkaWolfShape', activity: 'brakkaWolfShForm', targets: [], slot: null })
  if (MIDI) assert.deepEqual(refusalOf(made), ['failed', 'activity', null], JSON.stringify(made))
  else {
    assert.equal(made.status, 'done', JSON.stringify(made))
    assert.equal(useCard(made.id)?.flags.dnd5e?.transform?.uuid, 'Compendium.dnd5e.actors24.Actor.mmWolf0000000000')
    assert.equal(usesOf(brakka, 'brakkaWolfShape'), spent + 1)
  }
  ok(MIDI ? "F12: under Midi-QOL, Brakka's transformation is refused \"activity\" as Thorin's is" : "F12: Brakka's transformation used from the app as Thorin's is: its card flagged with the Wolf, a use spent")
}
{
  // F4 at the use: a summoning whose creature is found, from an app that reads summons and
  // inFoundry, goes through the player's choice as before, its card noting it (code-B1's regression).
  const made = await use('findFamiliar', 'ffSummon', { slot: 'spell1', summon: { profile: 'owlProfile000000' } })
  assert.equal(made.status, 'done', JSON.stringify(made))
  assert.deepEqual(useCard(made.id)?.flags['sending-stone']?.summon?.profile, 'owlProfile000000', 'its choice on its card')
  ok("F4: Find Familiar cast from an app that reads inFoundry goes through the player's Owl, as before, its card noting it")
}
{
  // F15: Elowen in Wild Shape as a Wolf: her sheet, to an app that takes Wild Shape, is her
  // form's, which marks what the form holds as her own would, Call the Lost, and but under
  // Midi-QOL Shape of the Wolf; to an app that reads no inFoundry, none. Cast as her Wolf from the
  // app, Call the Lost spends the form's slot, hers untouched, its card posted and nothing placed.
  const marked = sheetOf('elowen')
  const older = sheetOf('elowen', 'camp-b')
  assert.ok(marked?.form && older?.form, 'each her form\'s sheet')
  assert.deepEqual([markOf(activityOf(marked, 'elowenLost')), markOf(actionOf(marked, 'elowenWolfShape'))],
    [SUMMON_LOST, MIDI ? null : TRANSFORMED], "the form's marked")
  assert.deepEqual([activityOf(older, 'elowenLost'), actionOf(older, 'elowenWolfShape')], [null, null], 'none to an app that reads no inFoundry')
  const hers = slots(elowen)
  const form = slots(elowenWolf)
  const cards = messages.size
  const placed = screen.placed.length
  const made = await send({ id: `use-${++ids}`, actorId: 'elowen', kind: 'use', item: 'elowenLost', activity: 'elSummon', targets: [], slot: 'spell1' })
  assert.equal(made.status, 'done', JSON.stringify(made))
  assert.deepEqual([slots(elowen), slots(elowenWolf).spell1], [hers, form.spell1 - 1], "the form's slot, hers untouched")
  assert.deepEqual([screen.placed.length, messages.size, made.use?.type], [placed, cards + 1, 'summon'], 'nothing placed, its card posted')
  ok(`F15: Elowen as her Wolf: the form's sheet marks Call the Lost${MIDI ? '' : ' and Shape of the Wolf'} for an app that reads inFoundry, none for one that doesn't; cast as her Wolf, the form's slot spent, hers untouched, its card posted, nothing placed`)
}
/* -------------------------------------------- */
/*  F16-F22: any kind, at format 2 (0.61.0)      */
/* -------------------------------------------- */

const { HELLO_WANTED_HOOK } = await import(`${MODULE}/scripts/constants.mjs`)
const { inFoundryFormat } = await import(`${MODULE}/scripts/in-foundry.mjs`)
const { characterChanged } = await import(`${MODULE}/scripts/character-sync.mjs`)
/** A heartbeat, a campaign's app answering it so: from where the events it brought begin. */
async function beatWith(campaign, answer, why) {
  const from = app.events.length
  app.answers[campaign] = answer
  clock += 31_000
  heartbeat()
  await until(() => ofType(since(from), 'bridge.heartbeat', campaign).length, `the heartbeat, ${why}`)
  await settle()
  return from
}
const sent = (from, id, campaign = 'camp-a') => ofType(since(from), 'character.updated', campaign).filter(e => e.data.character.id === id).length
const ANY_KIND = { ...READS, inFoundry: 2 }
{
  // F16: a heartbeat's answer of inFoundry 2 for Ashlands, which read 1, sends Thorin's sheet once;
  // the same again sends nothing; a hello's answer that sets it sends nothing of its own, the hello's
  // sheet sent once.
  let from = await beatWith('camp-a', ANY_KIND, 'format 2')
  await until(() => sheetOf('thorin', 'camp-a', from), "Thorin's sheet again, at format 2")
  await settle()
  assert.equal(inFoundryFormat('camp-a'), 2, 'format 2 read')
  assert.deepEqual([sent(from, 'thorin'), sent(from, 'thorin', 'camp-b')], [1, 0], "Ashlands' once, Mirkwood's not")
  from = await beatWith('camp-a', ANY_KIND, 'the same again')
  assert.deepEqual([ofType(since(from), 'character.updated').length, ofType(since(from), 'companion.updated').length], [0, 0], 'nothing again')
  from = await beatWith('camp-a', READS, 'back to format 1')
  await until(() => sheetOf('thorin', 'camp-a', from), "Thorin's sheet again, at format 1")
  await settle()
  assert.equal(inFoundryFormat('camp-a'), 1, 'format 1 read again')
  from = app.events.length
  app.answers['camp-a'] = ANY_KIND
  await Hooks.callAll(HELLO_WANTED_HOOK, 'camp-a')
  await until(() => ofType(since(from), 'bridge.hello').length, "Ashlands' hello")
  await until(() => sheetOf('thorin', 'camp-a', from), "the hello's sheet")
  await settle()
  assert.equal(inFoundryFormat('camp-a'), 2, 'read from the hello')
  assert.equal(sent(from, 'thorin'), 1, 'once after the hello')
  ok("F16: a heartbeat's answer of inFoundry 2, after 1, sends Thorin's sheet once, Mirkwood's none; the same again nothing; back to 1, again; a hello's answer of 2 nothing of its own, its sheet once")
}
const HELD = { ...ANY_KIND, heldAt: 1 }
{
  // F16, the two at once: back at format 1, a heartbeat's answer of inFoundry 2 and heldAt 1 for
  // Ashlands sends Thorin's sheet once, both read, Mirkwood's none; the same again nothing. Each
  // reader sends the campaign's sheets again on its own, and the second finds it built as the first
  // sent it, no spell held; with one held it goes twice, without heldAt and then with it (not run).
  // Ashlands left at format 2 reading no heldAt, as F16's own left it.
  let from = await beatWith('camp-a', READS, 'back to format 1, for the two at once')
  await until(() => sheetOf('thorin', 'camp-a', from), "Thorin's sheet again, at format 1")
  await settle()
  from = await beatWith('camp-a', HELD, 'format 2 and heldAt 1 at once')
  await until(() => sheetOf('thorin', 'camp-a', from), "Thorin's sheet again, format 2 and heldAt 1")
  await settle()
  assert.deepEqual([inFoundryFormat('camp-a'), heldAtReader('camp-a'), heldAtReader('camp-b')], [2, true, false], 'both read, for Ashlands alone')
  assert.deepEqual([sent(from, 'thorin'), sent(from, 'thorin', 'camp-b')], [1, 0], "Ashlands' once, Mirkwood's not")
  from = await beatWith('camp-a', HELD, 'the two the same again')
  assert.deepEqual([ofType(since(from), 'character.updated').length, ofType(since(from), 'companion.updated').length], [0, 0], 'nothing again')
  from = await beatWith('camp-a', ANY_KIND, 'heldAt dropped, after the two')
  assert.deepEqual([heldAtReader('camp-a'), inFoundryFormat('camp-a'), sent(from, 'thorin')], [false, 2, 0], 'dropped, nothing sent')
  ok("F16: back at format 1, a heartbeat's answer of inFoundry 2 and heldAt 1 at once sends Thorin's sheet once, both read, Mirkwood's none, no spell held; the same again nothing")
}
{
  // F16, heldAt: a heartbeat's answer of heldAt 1 for Ashlands is read, Mirkwood's not; with no
  // spell held Thorin's sheet is the same, and so not sent again (F23 sends it, a spell held); one
  // that drops it is read so; a hello's answer that sets it sends nothing of its own, its sheet once.
  // Ashlands left reading none, for F23.
  let from = await beatWith('camp-a', HELD, 'heldAt 1')
  await settle()
  assert.deepEqual([heldAtReader('camp-a'), heldAtReader('camp-b')], [true, false], 'Ashlands reads heldAt, Mirkwood not')
  assert.deepEqual([sent(from, 'thorin'), sent(from, 'thorin', 'camp-b')], [0, 0], 'nothing held, nothing sent')
  from = await beatWith('camp-a', ANY_KIND, 'heldAt dropped')
  await settle()
  assert.deepEqual([heldAtReader('camp-a'), sent(from, 'thorin')], [false, 0], 'dropped, nothing sent')
  from = app.events.length
  app.answers['camp-a'] = HELD
  await Hooks.callAll(HELLO_WANTED_HOOK, 'camp-a')
  await until(() => ofType(since(from), 'bridge.hello').length, "Ashlands' hello")
  await until(() => sheetOf('thorin', 'camp-a', from), "the hello's sheet")
  await settle()
  assert.deepEqual([heldAtReader('camp-a'), inFoundryFormat('camp-a'), sent(from, 'thorin')], [true, 2, 1], 'read from the hello, its sheet once')
  await beatWith('camp-a', ANY_KIND, 'heldAt dropped again')
  assert.equal(heldAtReader('camp-a'), false, 'dropped again')
  ok("F16: a heartbeat's answer of heldAt 1 is read for Ashlands, Mirkwood not, sending nothing with no spell held; one dropping it, read so; a hello's answer of it nothing of its own, its sheet once")
}
const HELD_LEVEL = { ...ANY_KIND, heldAt: 2 }
{
  // F16, heldAt's formats, since module 0.63.0: with no spell held, Thorin's sheet and Brakka's are
  // the same at each, so a heartbeat's answers of 1, 2, 3, 2 and 1 are each read, and send neither
  // (F23 sends them, a spell held); a hello's answer of 2, after none, is read, sending nothing of
  // its own, its sheet once. Ashlands left reading none, for F23.
  for (const heldAt of [1, 2, 3, 2, 1]) {
    const from = await beatWith('camp-a', { ...ANY_KIND, heldAt }, `heldAt ${heldAt}, nothing held`)
    assert.deepEqual([heldAtFormat('camp-a'), heldAtFormat('camp-b')], [heldAt, 0], `heldAt ${heldAt} read, Ashlands' alone`)
    assert.deepEqual([ofType(since(from), 'character.updated').length, ofType(since(from), 'companion.updated').length], [0, 0], `heldAt ${heldAt}: nothing sent`)
  }
  await beatWith('camp-a', ANY_KIND, 'heldAt dropped, before the hello')
  const from = app.events.length
  app.answers['camp-a'] = HELD_LEVEL
  await Hooks.callAll(HELLO_WANTED_HOOK, 'camp-a')
  await until(() => ofType(since(from), 'bridge.hello').length, "Ashlands' hello")
  await until(() => sheetOf('thorin', 'camp-a', from), "the hello's sheet")
  await settle()
  assert.deepEqual([heldAtFormat('camp-a'), sent(from, 'thorin')], [2, 1], 'read from the hello, its sheet once')
  assert.deepEqual(sheetOf('thorin', 'camp-a', from).concentration, { effects: [] }, 'concentrating on nothing')
  await beatWith('camp-a', ANY_KIND, 'heldAt 2 dropped')
  assert.equal(heldAtFormat('camp-a'), 0, 'dropped')
  ok("F16: with no spell held, a heartbeat's answer of heldAt 1, 2, 3, 2 and 1 is read, Mirkwood's none, sending nothing; a hello's answer of 2 nothing of its own, its sheet once")
}
const MARKED = (type, fields = {}) => ({ type, inFoundry: true, ...fields })
{
  // F17: format 2's marks. Ashlands' sheet differs from its format 1 sheet only in the activities
  // format 2 marks, each none before: an Order activity, another module's, an enchantment with
  // nothing to enchant with, Briar Lash's second activity, a free casting; Polymorph but under
  // Midi-QOL, whose own by Challenge Rating stays Foundry's; Shapes of the Pack under Midi-QOL, Midi's
  // own by a set creature, marked at format 1 already without; Riddle of Stone under dnd5e 6 alone,
  // made here under 5.
  const format1 = characterSheet(thorin, undefined, { summons: 1, inFoundry: 1 })
  const format2 = characterSheet(thorin, undefined, { summons: 1, inFoundry: 2 })
  const at = (sheet, path) => path.split('/').slice(1).reduce((value, key) => value?.[key], sheet)
  const rowPath = path => path.split('/').slice(0, path.startsWith('/inventory/') ? 6 : 5).join('/')
  const markedIn = row => row?.activity?.inFoundry === true || (row?.activities ?? []).some(each => each.activity?.inFoundry === true)
  const changed = differences(format1, format2)
  const rows = [...new Set(changed.map(rowPath))]
  for (const path of rows) assert.ok(markedIn(at(format2, path)), `${path} (${at(format2, path)?.id}) marked at format 2`)
  const ids = rows.map(path => `${path.split('/')[1]}:${at(format2, path).id}`).sort()
  assert.deepEqual(ids, [
    'spells:blessBlade00000', 'spells:briarLash000000', 'spells:freeLost', 'spells:hedgeCharm00000',
    ...(MIDI ? ['spells:packShapes00000'] : []), ...(MIDI ? [] : ['spells:polymorph000000']),
    ...(DND5E6 ? ['spells:riddleStone0000'] : []), 'spells:riteOfOrder0000',
  ], 'the rows format 2 changes')
  // Each change is an activity's, none at format 1, as a row with none carries no rolls: its own, or
  // an activity's it lists.
  const activityPath = path => (path.match(/^(.*\/activities\/\d+)\//)?.[1] ?? rowPath(path))
  for (const path of changed) assert.equal(at(format1, `${activityPath(path)}/activity`) ?? null, null, `${path}: none at format 1`)
  const sheet = sheetOf('thorin')
  assert.deepEqual(sheet, JSON.parse(JSON.stringify(format2)), 'the sheet posted is the one built at format 2')
  const rite = activityOf(sheet, 'riteOfOrder0000')
  assert.deepEqual(rite, { id: 'riteOrder0000000', ...MARKED('order'), targets: { self: false, area: false, count: 1, perLevel: null, affects: 'creature', fromSelf: false } }, 'Rite of Order')
  assert.deepEqual(markOf(activityOf(sheet, 'hedgeCharm00000')), MARKED('homebrew'), "Hedge Charm, another module's kind")
  assert.equal(activityOf(sheet, 'hedgeCharm00000').targets.count, 2, 'at two')
  const blade = activityOf(sheet, 'blessBlade00000')
  assert.deepEqual([markOf(blade), blade.enchant], [MARKED('enchant'), undefined], 'Bless the Blade, no enchant block')
  const lash = rowOf(sheet, 'briarLash000000')
  assert.deepEqual([lash.attackId, lash.activity, listedOf(sheet, 'briarLash000000', 'briarLashHit0000')],
    ['briarLashHit0000', null, null], "Briar Lash's attack keeps its attack and no use")
  assert.deepEqual(markOf(listedOf(sheet, 'briarLash000000', 'briarTangle00000')), MARKED('homebrew'), 'its second activity marked')
  assert.deepEqual(markOf(activityOf(sheet, 'polymorph000000')), MIDI ? null : MARKED('transform'), "Polymorph, but Midi-QOL's own")
  assert.deepEqual(markOf(activityOf(sheet, 'packShapes00000')), MARKED('transform'), 'Shapes of the Pack, Ashlands reading no transformations')
  const riddle = activityOf(sheet, 'riddleStone0000')
  assert.deepEqual(markOf(riddle), DND5E6 ? MARKED('check') : { type: 'check', inFoundry: undefined }, 'Riddle of Stone')
  assert.equal(Boolean(rowOf(sheet, 'riddleStone0000').check), !DND5E6, 'its check offered under dnd5e 5 alone')
  assert.deepEqual(['orderly', 'homebrew', 'enchantLater'].map(id => actionOf(sheet, id)), [null, null, null], 'features as at format 1')
  assert.ok(!JSON.stringify(sheetOf('thorin', 'camp-b')).includes('inFoundry'), "Mirkwood's marks none")
  ok(`F17: at format 2 only the activities it marks differ, each none before, its own type: Rite of Order, Hedge Charm, Bless the Blade (no enchant block), Briar Lash's second activity (its attack kept), the free castings${MIDI ? ', Shapes of the Pack (Midi\'s by a set creature); Polymorph, Midi\'s by Challenge Rating, not' : ', Polymorph'}; Riddle of Stone ${DND5E6 ? 'marked, no check made here under dnd5e 6' : 'made here under dnd5e 5'}; features and Mirkwood's sheet as before`)
}
const TARGET_NEEDED = { ...ANY_KIND, inFoundry: 3 }
/** Each `someone` a sheet's activities say, as `<activity>:<someone>`. */
const someoneIn = sheet => rowsOf(sheet).flatMap(row => [row.activity, ...(row.activities ?? []).map(each => each.activity)])
  .filter(activity => activity?.targets && Object.hasOwn(activity.targets, 'someone')).map(activity => `${activity.id}:${activity.targets.someone}`)
{
  // F27, since module 0.62.0: format 3's mark, `someone`, on a use finished in Foundry that the game
  // makes only at someone. Thorin's and Elowen's sheets at 3 differ from theirs at 2 in it alone:
  // under Midi-QOL on Shapes of the Pack, Midi's own by a set creature, which Midi makes only at its
  // targets; without it on none. A heartbeat's answer of inFoundry 3 for Ashlands sends Thorin's
  // sheet once under Midi-QOL, as built at 3, Mirkwood's none; without it none, his sheet the same.
  // Back at 2, the same again, the mark gone.
  const build = (actor, inFoundry) => characterSheet(actor, undefined, { summons: 1, inFoundry })
  for (const actor of [thorin, elowen]) {
    const [at2, at3] = [build(actor, 2), build(actor, 3)]
    for (const path of differences(at2, at3)) assert.match(path, /\/targets\/someone$/, `${actor.name}'s ${path}: someone alone`)
    assert.deepEqual([someoneIn(at2), someoneIn(at3)], [[], (MIDI && (actor === thorin)) ? ['packShapesForm00:true'] : []], `${actor.name}'s marks at 2 and at 3`)
  }
  let from = await beatWith('camp-a', TARGET_NEEDED, 'format 3')
  if (MIDI) await until(() => sheetOf('thorin', 'camp-a', from), "Thorin's sheet again, at format 3")
  await settle()
  assert.equal(inFoundryFormat('camp-a'), 3, 'format 3 read')
  assert.deepEqual([sent(from, 'thorin'), sent(from, 'thorin', 'camp-b')], [MIDI ? 1 : 0, 0], MIDI ? "Ashlands' once, Mirkwood's not" : 'none, the same sheet')
  assert.deepEqual(sheetOf('thorin'), JSON.parse(JSON.stringify(build(thorin, 3))), "Ashlands' sheet the one built at 3")
  assert.deepEqual(someoneIn(sheetOf('thorin', 'camp-b')), [], "Mirkwood's none")
  from = await beatWith('camp-a', ANY_KIND, 'back to format 2')
  if (MIDI) await until(() => sheetOf('thorin', 'camp-a', from), "Thorin's sheet again, at format 2")
  await settle()
  assert.deepEqual([inFoundryFormat('camp-a'), sent(from, 'thorin'), someoneIn(sheetOf('thorin'))], [2, MIDI ? 1 : 0, []], 'back at 2, the mark gone')
  ok(MIDI
    ? "F27: at format 3, under Midi-QOL, Shapes of the Pack says it's made only at someone, not at 2, nothing else changed in Thorin's or Elowen's sheets; a heartbeat's answer of 3 sends Ashlands Thorin's sheet so once, Mirkwood's none; back at 2, again, without it"
    : "F27: at format 3, without Midi-QOL, no use says it's made only at someone, Thorin's and Elowen's sheets as at 2; a heartbeat's answer of 3 sends nothing, nor one of 2 after it")
}
{
  // F18: forwards: Hedge Charm's free casting and Call the Lost (Gifted)'s are marked as the
  // activities they name are, each by its own id, at its count, its charges its own; at format 1,
  // none.
  const sheet = sheetOf('thorin')
  const entry = (item, id) => rowOf(sheet, item)?.activities?.find(each => each.id === id)
  const free = entry('hedgeCharm00000', 'hedgeCharmFree00')
  assert.deepEqual([free?.activity?.id, markOf(free?.activity), free?.activity?.targets?.count, free?.forward?.charges],
    ['hedgeCharmFree00', MARKED('homebrew'), 2, 1], "Hedge Charm's free casting")
  const gifted = entry('freeLost', 'flFree')
  assert.deepEqual([gifted?.activity?.id, markOf(gifted?.activity), gifted?.activity?.summon, gifted?.forward?.charges],
    ['flFree', MARKED('summon'), undefined, 1], "Call the Lost (Gifted)'s")
  const format1 = characterSheet(thorin, undefined, { summons: 1, inFoundry: 1 })
  assert.deepEqual([listedOf(format1, 'hedgeCharm00000', 'hedgeCharmFree00'), listedOf(format1, 'freeLost', 'flFree')], [null, null], 'none at format 1')
  ok("F18: Hedge Charm's and Call the Lost (Gifted)'s free castings marked as their activities are, each by its own id, at its count, its one charge its own; none at format 1")
}
{
  // F17 for a companion, whose sheet is built as a character's: Brakka's Thorn Ward, another module's
  // kind, marked in Ashlands' copy of her sheet, at format 2; in Mirkwood's, which reads no
  // inFoundry, the row is there with nothing marked. Both copies read from her sheet sent again once
  // Thorn Ward is renamed for this row, so that each is built while Ashlands reads format 2:
  // Mirkwood's last copy before was built before any app read it.
  const ward = brakka.items.get('brakkaWard00000')
  const from = app.events.length
  ward.updateSource({ name: 'Thorn Ward, Renewed' })
  try {
    characterChanged(brakka)
    await until(() => companionSheet('brakka', 'camp-a', from) && companionSheet('brakka', 'camp-b', from), "Brakka's sheets again, Thorn Ward renamed")
    await settle()
    const [ashlands, mirkwood] = [companionSheet('brakka', 'camp-a', from), companionSheet('brakka', 'camp-b', from)]
    assert.deepEqual([rowOf(ashlands, 'brakkaWard00000')?.name, markOf(activityOf(ashlands, 'brakkaWard00000'))], ['Thorn Ward, Renewed', MARKED('homebrew')], "Ashlands' marks it")
    assert.deepEqual([rowOf(mirkwood, 'brakkaWard00000')?.name, activityOf(mirkwood, 'brakkaWard00000')], ['Thorn Ward, Renewed', null], "Mirkwood's doesn't")
  } finally {
    ward.updateSource({ name: 'Thorn Ward' })
  }
  ok("F17: Brakka's Thorn Ward, another module's kind, marked in Ashlands' copy of her sheet at format 2, as a character's is; in Mirkwood's, nothing marked; both sent again once it's renamed")
}
{
  // F19: posted with nothing chosen: Rite of Order, Hedge Charm, Bless the Blade and Hedge Charm's
  // free casting from the app, dnd5e's use of each once, nothing asked; its card posted, nothing
  // applied, its slot or its own use spent; stored as it is (asIs), no damage to follow; done, its
  // use its own kind. Bless the Blade with an enchantment chosen, "invalid".
  const rows = [
    ['riteOfOrder0000', 'riteOrder0000000', 'order', { slot: 'spell1' }],
    ['hedgeCharm00000', 'hedgeCharmUse000', 'homebrew', { slot: 'spell1' }],
    ['blessBlade00000', 'blessBladeEnch00', 'enchant', { slot: 'spell1' }],
    ['hedgeCharm00000', 'hedgeCharmFree00', 'homebrew', {}],
  ]
  for (const [item, activity, type, fields] of rows) {
    const before = slots(thorin)
    const own = thorin.items.get(item).system.activities.get(activity).uses?.spent ?? null
    const cards = messages.size
    const effects = thorin.items.get(item).effects?.size ?? 0
    const { made, calls } = await usesThrough(activityTypes[type], () => use(item, activity, fields))
    assert.equal(made.status, 'done', `${activity}: ${JSON.stringify(made)}`)
    assert.deepEqual([calls.length, calls[0]?.dialog?.configure], [1, false], `${activity}: dnd5e's use once, nothing asked`)
    const card = useCard(made.id)
    assert.equal(messages.size, cards + 1, `${activity}: its card`)
    const stored = card.flags['sending-stone'].usage
    assert.deepEqual([stored.asIs, stored.preview, stored.path, stored.type], [true, null, 'dnd5e', type], `${activity}: stored as it is`)
    assert.deepEqual([made.use?.type, made.damage ?? null], [type, null], `${activity}: done, its use its own kind, no damage`)
    assert.equal(thorin.items.get(item).effects?.size ?? 0, effects, `${activity}: nothing applied`)
    if (own === null) assert.equal(slots(thorin).spell1, before.spell1 - 1, `${activity}: a 1st-level slot spent`)
    else {
      assert.deepEqual(slots(thorin), before, `${activity}: no slot spent`)
      assert.equal(thorin.items.get(item).system.activities.get(activity).uses.spent, own + 1, `${activity}: its own use spent`)
    }
  }
  assert.deepEqual(refusalOf(await use('blessBlade00000', 'blessBladeEnch00', { slot: 'spell1', enchant: { profile: 'anything' } })), ['failed', 'invalid', 'enchant'], 'with an enchantment chosen')
  // A use the app makes itself is never one made as it is: Find Familiar, its creature found, goes
  // through the player's Owl, as at format 1 (F4), its card noting it, stored as any.
  const familiar = await use('findFamiliar', 'ffSummon', { slot: 'spell1', summon: { profile: 'owlProfile000000' } })
  assert.equal(familiar.status, 'done', JSON.stringify(familiar))
  const flags = useCard(familiar.id)?.flags['sending-stone'] ?? {}
  assert.deepEqual([flags.summon?.profile, flags.usage?.asIs], ['owlProfile000000', undefined], 'Find Familiar, as the app uses it')
  // Since module 0.61.0 at its user too, `self` taken as on any use with targets: Call the Lost, whose
  // activity takes any number, made with Thorin on its card.
  const thorinTarget = { name: 'Thorin', img: thorin.img, uuid: thorin.uuid, ac: 15 }
  const atUser = await use('lostCall', 'lcSummon', { slot: 'spell2', self: true })
  assert.equal(atUser.status, 'done', JSON.stringify(atUser))
  const userCard = useCard(atUser.id)
  assert.deepEqual([userCard.flags['sending-stone'].usage.asIs, userCard.flags.dnd5e?.targets], [true, [thorinTarget]], 'Call the Lost at its user: made, Thorin on its card')
  // And on one that takes no one, `self` ignored as on any such use, its user on its card all the
  // same: Rite of Order made on its user alone for this row.
  const rite = thorin.items.get('riteOfOrder0000')
  rite.updateSource({ 'system.activities.riteOrder0000000': { affects: 'self' } })
  try {
    const alone = await use('riteOfOrder0000', 'riteOrder0000000', { slot: 'spell1', self: true })
    assert.equal(alone.status, 'done', JSON.stringify(alone))
    const aloneCard = useCard(alone.id)
    assert.deepEqual([aloneCard.flags['sending-stone'].usage.asIs, aloneCard.flags.dnd5e?.targets], [true, [thorinTarget]], 'Rite of Order on its user alone: made, self ignored, Thorin alone on its card')
  } finally {
    rite.updateSource({ 'system.activities.riteOrder0000000': { affects: 'creature' } })
  }
  ok("F19: Rite of Order, Hedge Charm, Bless the Blade and Hedge Charm's free casting posted from the app as they are: dnd5e's use of each once, configure false, its card, nothing applied, a slot or the free casting's own use spent, stored asIs with no preview; done, each its own kind; Bless the Blade with an enchantment chosen, \"invalid\"; Find Familiar, which the app uses itself, through the player's Owl as before; Call the Lost at its user, made, Thorin on its card; Rite of Order on its user alone, self ignored, Thorin alone on its card")
}
// The creatures picked from here to F26: a Goblin, an Ogre and a Kobold on the arena, each its own
// token and combatant, in an encounter of their own, Thorin in none; on the Gamemaster's canvas for
// Midi-QOL. Taken off once F26 is done.
const { combat, combatant, combats } = await import('./stub.mjs')
const { placeables } = await import('./midi-fake.mjs')
const foes = Object.fromEntries(['goblin', 'ogre', 'kobold'].map(id => {
  const actor = add(new Actor5e({ id, name: `${id[0].toUpperCase()}${id.slice(1)}`, mods: {}, hp: { value: 20, max: 20, temp: 0 } }))
  actor.type = 'npc'
  equip(actor, { ac: 12 })
  const token = placeToken(arena, actor, { id: `${id}Token`.padEnd(16, '0'), actorLink: true })
  placeables.set(token.id, token.object)
  return [id, { actor, token }]
}))
const castFight = combat('castFight')
for (const [id, { actor, token }] of Object.entries(foes)) combatant(castFight, `cb-${id}`, actor, { token, tokenId: token.id, sceneId: arena.id })
const pick = id => ({ combatId: 'castFight', combatantId: `cb-${id}` })
const uuidsOn = card => (card?.flags?.dnd5e?.targets ?? []).map(target => target.uuid)
{
  // F20: Shapes of the Pack at the 3rd, which offers two creatures: dnd5e's use takes the first,
  // the Wolf, flagged on its card, as dnd5e would unasked. Under Midi-QOL, whose own transforms only
  // its targets, at no one: "target", nothing spent or posted; since module 0.61.0 at the Kobold,
  // through Midi's workflow, its target the Kobold.
  const before = slots(thorin)
  const cards = messages.size
  const made = await use('packShapes00000', 'packShapesForm00', { slot: 'spell3' })
  if (MIDI) {
    assert.deepEqual(refusalOf(made), ['failed', 'target', null], JSON.stringify(made))
    assert.deepEqual([slots(thorin), messages.size], [before, cards], 'nothing spent or posted')
    const picked = await use('packShapes00000', 'packShapesForm00', { slot: 'spell3', targets: [pick('kobold')] })
    assert.equal(picked.status, 'done', JSON.stringify(picked))
    const card = useCard(picked.id)
    const stored = card.flags['sending-stone'].usage
    assert.deepEqual([stored.path, stored.asIs, stored.tokenIds, uuidsOn(card), slots(thorin).spell3],
      ['midi', true, [foes.kobold.token.id], [foes.kobold.actor.uuid], before.spell3 - 1], 'through Midi, at the Kobold, a 3rd-level slot spent')
    ok('F20: under Midi-QOL, Shapes of the Pack at the 3rd at no one is refused "target", nothing spent or posted; at the Kobold, through Midi\'s workflow, its target on the card, a 3rd-level slot spent')
  } else {
    assert.equal(made.status, 'done', JSON.stringify(made))
    const transform = useCard(made.id)?.flags.dnd5e?.transform ?? {}
    assert.deepEqual([transform.profile, transform.uuid, slots(thorin).spell3], ['wolfProfile00000', WOLF, before.spell3 - 1], 'the Wolf, a 3rd-level slot spent')
    ok('F20: Shapes of the Pack at the 3rd, two creatures offered, takes the first, the Wolf, on its card, a 3rd-level slot spent')
  }
}
{
  // F20 at none: at format 2 a transformation is still refused where it offers no creature at the
  // level it's cast at, as at format 1: Shapes of the Pack's Riding Horse held to the 3rd for this
  // row, at the 4th it offers none; at the Kobold, "activity", nothing spent or posted.
  const shapes = thorin.items.get('packShapes00000')
  const forms = [profile('wolfProfile00000', { name: 'Wolf', uuid: WOLF, level: { min: null, max: 3 } }),
    profile('horseProfile0000', { name: 'Riding Horse', uuid: HORSE, level: { min: 3, max: null } })]
  shapes.updateSource({ 'system.activities.packShapesForm00': { profiles: [forms[0], { ...forms[1], level: { min: 3, max: 3 } }] } })
  try {
    const before = slots(thorin)
    const cards = messages.size
    const made = await use('packShapes00000', 'packShapesForm00', { slot: 'spell4', targets: [pick('kobold')] })
    assert.deepEqual([refusalOf(made), slots(thorin), messages.size], [['failed', 'activity', null], before, cards], JSON.stringify(made))
  } finally {
    shapes.updateSource({ 'system.activities.packShapesForm00': { profiles: forms } })
  }
  ok('F20: at format 2, Shapes of the Pack at the 4th, offering no creature there for this row, at the Kobold is refused "activity", nothing spent or posted')
}
{
  // F21: a use made as it is takes the player's picks, as any use does, since module 0.61.0
  // (`asIsTargets`): Hedge Charm at the Goblin and the Ogre, both on its card; at all three, more than
  // its two, "target", nothing posted or spent; at the Goblin and its user, both.
  const before = slots(thorin)
  const two = await use('hedgeCharm00000', 'hedgeCharmUse000', { slot: 'spell2', targets: [pick('goblin'), pick('ogre')] })
  assert.equal(two.status, 'done', JSON.stringify(two))
  assert.deepEqual(uuidsOn(useCard(two.id)), [foes.goblin.actor.uuid, foes.ogre.actor.uuid], 'both on its card')
  assert.equal(useCard(two.id).flags['sending-stone'].usage.asIs, true, 'stored as it is')
  const cards = messages.size
  const three = await use('hedgeCharm00000', 'hedgeCharmUse000', { slot: 'spell2', targets: ['goblin', 'ogre', 'kobold'].map(pick) })
  assert.deepEqual([refusalOf(three), messages.size], [['failed', 'target', null], cards], 'at three, nothing posted')
  const self = await use('hedgeCharm00000', 'hedgeCharmUse000', { slot: 'spell2', self: true, targets: [pick('goblin')] })
  assert.equal(self.status, 'done', JSON.stringify(self))
  assert.deepEqual(uuidsOn(useCard(self.id)), [thorin.uuid, foes.goblin.actor.uuid], 'its user and the Goblin')
  assert.equal(slots(thorin).spell2, before.spell2 - 2, 'a 2nd-level slot each, none at three')
  ok('F21: Hedge Charm, made as it is, at the Goblin and the Ogre, both on its card; at three, more than its two, "target", nothing posted; at the Goblin and its user, both; a 2nd-level slot each')
}
if (MIDI) {
  // F22: Midi-QOL's Auto Target on, a marked area's card keeps its Place Template: the Gamemaster
  // finishes it from the card. Call the Lost given a cube for this row alone.
  const actionsOf = card => (DND5E6
    ? (card?.system?.buttons ?? []).map(button => button.action ?? button.dataset?.action)
    : [...String(card?.content ?? '').matchAll(/data-action="(\w+)"/g)].map(match => match[1]))
  const call = thorin.items.get('lostCall')
  const autoTarget = midi.settings.autoTarget
  call.updateSource({ 'system.activities.lcSummon': { template: 'cube' } })
  midi.placeTemplateButton = true
  midi.settings.autoTarget = 'wallsBlock'
  try {
    assert.equal(activityOf(characterSheet(thorin, undefined, { summons: 1, inFoundry: 2 }), 'lostCall')?.targets?.area, true, 'an area, marked')
    const made = await use('lostCall', 'lcSummon', { slot: 'spell1' })
    assert.equal(made.status, 'done', JSON.stringify(made))
    const card = useCard(made.id)
    assert.ok(actionsOf(card).includes('placeTemplate'), `its Place Template kept: ${actionsOf(card)}`)
    assert.equal(card.flags['sending-stone'].usage.asIs, true, 'stored as it is')
  } finally {
    midi.placeTemplateButton = false
    midi.settings.autoTarget = autoTarget
    call.updateSource({ 'system.activities.lcSummon': { template: '' } })
  }
  ok("F22: with Midi-QOL's Auto Target on, a marked area cast from the app through Midi's workflow keeps its card's Place Template, stored asIs")
}
if (MIDI) {
  // F22: Midi-QOL's Requires Targets "always": Riddle of Stone, a check Midi makes, marked (under
  // dnd5e 5 its DC read at the level it's cast at for these rows, so that it isn't made here), at no
  // one refused as Midi would refuse it, "target", nothing posted; since module 0.61.0 at the Ogre,
  // through Midi's workflow, the Ogre its target. Since module 0.62.0, at format 3, it doesn't say
  // it's made only at someone: what Requires Targets refuses isn't marked.
  const riddle = thorin.items.get('riddleStone0000')
  const rule = midi.settings.requiresTargets
  midi.settings.requiresTargets = 'always'
  if (!DND5E6) riddle.updateSource({ 'system.activities.riddleCheck00000': { check: { dc: { formula: '10 + @scaling' } } } })
  try {
    assert.deepEqual(markOf(activityOf(characterSheet(thorin, undefined, { summons: 1, inFoundry: 2 }), 'riddleStone0000')), MARKED('check'), 'marked')
    const atThree = activityOf(characterSheet(thorin, undefined, { summons: 1, inFoundry: 3 }), 'riddleStone0000')
    assert.deepEqual([markOf(atThree), atThree.targets.someone], [MARKED('check'), undefined], 'at format 3, marked, not made only at someone')
    const cards = messages.size
    const none = await use('riddleStone0000', 'riddleCheck00000', { slot: 'spell2' })
    assert.deepEqual([refusalOf(none), messages.size], [['failed', 'target', null], cards], 'at no one, nothing posted')
    const made = await use('riddleStone0000', 'riddleCheck00000', { slot: 'spell2', targets: [pick('ogre')] })
    assert.equal(made.status, 'done', JSON.stringify(made))
    const stored = useCard(made.id).flags['sending-stone'].usage
    assert.deepEqual([stored.path, stored.asIs, stored.tokenIds], ['midi', true, [foes.ogre.token.id]], 'through Midi, at the Ogre')
  } finally {
    midi.settings.requiresTargets = rule
    if (!DND5E6) riddle.updateSource({ 'system.activities.riddleCheck00000': { check: { dc: { formula: '13' } } } })
  }
  ok('F22: with Midi-QOL\'s Requires Targets "always", Riddle of Stone, marked, at format 3 not made only at someone, at no one refused "target", nothing posted; at the Ogre, through Midi\'s workflow')
}
{
  // F19 for a marked use that carries damage, since module 0.61.0: Thorn Burst, another module's
  // kind built on dnd5e's damage activity (Midi's, under Midi, so that its workflow waits for the
  // damage), used as it is, at no one: its card finished in Foundry, stored asIs with no damage
  // preview, and the result with none, through Midi's workflow as through dnd5e's use.
  activityTypes.thornBurst = class ThornBurstActivity extends (activityTypes.damage ?? DamageActivity) { static type = 'thornBurst'; static title = 'Thorn Burst' }
  thorin.items.set('thornBurst00000', new Item5e(thorin, plainSpell('thornBurst00000', 'Thorn Burst', [
    { id: 'thornBurstUse000', type: 'thornBurst', affects: 'creature', count: 1, damage: [{ number: 2, denomination: 6, types: ['piercing'] }] }])))
  try {
    assert.deepEqual(markOf(activityOf(characterSheet(thorin, undefined, { summons: 1, inFoundry: 2 }), 'thornBurst00000')), MARKED('thornBurst'), 'marked')
    const made = await use('thornBurst00000', 'thornBurstUse000', { slot: 'spell1' })
    assert.equal(made.status, 'done', JSON.stringify(made))
    const stored = useCard(made.id).flags['sending-stone'].usage
    assert.deepEqual([stored.path, stored.asIs, stored.preview], [MIDI ? 'midi' : 'dnd5e', true, null], 'stored as it is, with no damage preview')
    assert.equal(made.damage ?? null, null, 'no damage in the result')
  } finally {
    thorin.items.delete('thornBurst00000')
    delete activityTypes.thornBurst
  }
  ok(`F19: Thorn Burst, another module's kind of damage, marked, used as it is through ${MIDI ? "Midi's workflow" : "dnd5e's use"}: stored asIs with no damage preview, none in the result`)
}
if (MIDI) {
  // F26, since module 0.62.0: which of Midi-QOL's own transformations it makes only at their targets
  // (`midiTransformsTargets`). Two spells of Thorin's for this block alone, each offering one form
  // where it's cast, so that a use made as it is reaches Midi's refusal: Shape of the Bear, of mode
  // "form", at a creature, its one effect its form under dnd5e 6 and its one profile under dnd5e 5;
  // and Shape of the Self, into the Wolf, on its user alone. Under dnd5e 6, which puts a form of
  // that mode on its user whoever is targeted, Shape of the Bear at no one is posted as any use is,
  // Midi leaving it to dnd5e: its card in chat, a slot spent, no one transformed and no warning of
  // Midi's; under dnd5e 5, where its mode is a creature's, refused "target", as Shapes of the Pack is
  // (F20). At the Kobold it's posted at the Kobold in both. On its user alone, either, made as it
  // is, is cast at Thorin's token, his on the arena for this block alone, its card naming him, and
  // not counted among the none it takes, under Midi's Requires Targets at "always" too, where
  // Midi doesn't count its user's own token against a count it isn't given (the 2nd-level slots
  // those spend given back). Each cast at the 2nd, the 1st-level slots spent by now.
  // A transformation alone is: Ward of the Self, another module's kind built on Midi's utility, on
  // its user alone, made as it is at no one, is posted at no one, no token given Midi's workflow,
  // its card in chat, the 2nd-level slot it spends given back so that later rows' are as they were.
  const bear = { item: 'formShape000000', activity: 'formShapeForm000' }
  const self = { item: 'selfShape000000', activity: 'selfShapeForm000' }
  const ward = { item: 'selfWard0000000', activity: 'selfWardUse00000' }
  thorin.items.set(bear.item, new Item5e(thorin, plainSpell(bear.item, 'Shape of the Bear', [{
    id: bear.activity, type: 'transform', affects: 'creature', count: 1, transform: { mode: 'form', preset: '' },
    profiles: [profile('bearProfile00000', { name: 'Bear' })], effects: [{ _id: 'bearForm00000000' }] }])))
  thorin.items.set(self.item, new Item5e(thorin, plainSpell(self.item, 'Shape of the Self', [{
    id: self.activity, type: 'transform', affects: 'self', transform: { mode: '', preset: '' }, profiles: [wolf] }])))
  activityTypes.selfWard = class SelfWardActivity extends activityTypes.utility { static type = 'selfWard'; static title = 'Self Ward' }
  thorin.items.set(ward.item, new Item5e(thorin, plainSpell(ward.item, 'Ward of the Self', [{ id: ward.activity, type: 'selfWard', affects: 'self' }])))
  const thorinToken = placeToken(arena, thorin, { id: 'thorinToken00000', actorLink: true })
  placeables.set(thorinToken.id, thorinToken.object)
  thorin.getActiveTokens = (linked, document) => ((linked && document) ? [thorinToken] : [])
  try {
    const sheet = characterSheet(thorin, undefined, { summons: 1, inFoundry: 2 })
    assert.deepEqual([bear, self].map(each => markOf(activityOf(sheet, each.item))), [MARKED('transform'), MARKED('transform')], 'both marked')
    const actorsBefore = actors.size
    const warnings = screen.notifications.length
    let before = slots(thorin)
    let cards = messages.size
    const none = await use(bear.item, bear.activity, { slot: 'spell2' })
    if (DND5E6) {
      assert.equal(none.status, 'done', JSON.stringify(none))
      const card = useCard(none.id)
      const stored = card.flags['sending-stone'].usage
      assert.deepEqual([stored.path, stored.asIs, stored.tokenIds, uuidsOn(card), slots(thorin).spell2, messages.size],
        ['midi', true, [], [], before.spell2 - 1, cards + 1], 'through Midi, at no one, its card posted, a 2nd-level slot spent')
      assert.deepEqual([actors.size, thorin.name, screen.notifications.slice(warnings)], [actorsBefore, 'Thorin', []], 'no one transformed, no warning')
    } else {
      assert.deepEqual([refusalOf(none), slots(thorin), messages.size], [['failed', 'target', null], before, cards], 'at no one, nothing spent or posted')
    }
    before = slots(thorin)
    const kobold = await use(bear.item, bear.activity, { slot: 'spell2', targets: [pick('kobold')] })
    assert.equal(kobold.status, 'done', JSON.stringify(kobold))
    let card = useCard(kobold.id)
    let stored = card.flags['sending-stone'].usage
    assert.deepEqual([stored.path, stored.tokenIds, uuidsOn(card), slots(thorin).spell2], ['midi', [foes.kobold.token.id], [foes.kobold.actor.uuid], before.spell2 - 1],
      'through Midi, at the Kobold')
    for (const [each, name] of [[self, 'Shape of the Self'], [bear, 'Shape of the Bear']]) {
      before = slots(thorin)
      cards = messages.size
      const made = await use(each.item, each.activity, { slot: 'spell2' })
      assert.equal(made.status, 'done', `${name} on its user alone: ${JSON.stringify(made)}`)
      card = useCard(made.id)
      stored = card.flags['sending-stone'].usage
      assert.deepEqual([stored.path, stored.asIs, stored.tokenIds, uuidsOn(card), slots(thorin).spell2, messages.size],
        ['midi', true, [thorinToken.id], [thorin.uuid], before.spell2 - 1, cards + 1], `${name} on its user alone, at Thorin's token`)
      if (each === self) thorin.items.get(bear.item).updateSource({ [`system.activities.${bear.activity}`]: { affects: 'self' } })
    }
    const rule = midi.settings.requiresTargets
    const spell2 = slots(thorin).spell2
    midi.settings.requiresTargets = 'always'
    try {
      for (const [each, name] of [[self, 'Shape of the Self'], [bear, 'Shape of the Bear']]) {
        const made = await use(each.item, each.activity, { slot: 'spell2' })
        thorin.system.spells.spell2.value = spell2
        assert.deepEqual([made.status, made.reason ?? null, useCard(made.id)?.flags['sending-stone'].usage.tokenIds], ['done', null, [thorinToken.id]],
          `${name} on its user alone under Requires Targets "always", at Thorin's token`)
      }
    } finally {
      midi.settings.requiresTargets = rule
      thorin.system.spells.spell2.value = spell2
    }
    assert.deepEqual(markOf(activityOf(characterSheet(thorin, undefined, { summons: 1, inFoundry: 2 }), ward.item)), MARKED('selfWard'), 'Ward of the Self marked')
    before = slots(thorin)
    cards = messages.size
    const warded = await use(ward.item, ward.activity, { slot: 'spell2' })
    assert.equal(warded.status, 'done', `Ward of the Self on its user alone: ${JSON.stringify(warded)}`)
    card = useCard(warded.id)
    stored = card.flags['sending-stone'].usage
    assert.deepEqual([stored.path, stored.asIs, stored.tokenIds, slots(thorin).spell2, messages.size],
      ['midi', true, [], before.spell2 - 1, cards + 1], 'Ward of the Self on its user alone, at no one, its card in chat')
    thorin.system.spells.spell2.value = before.spell2
    // F27 under Midi-QOL, since module 0.62.0: at format 3, on its user alone, neither says it's made
    // only at someone, each used at Thorin. Shape of the Bear at a creature again says so at 3 under
    // dnd5e 5, where its mode is a creature's, and not under dnd5e 6, which posts it at no one; at 2
    // neither; under Requires Targets at "always" refused "target" at no one under both, its mark
    // the same. With Requires Targets at none, every marked transformation in Thorin's and Elowen's
    // sheets at 3 says so exactly where at no one it's refused "target": Shapes of the Pack, Shape
    // of the Bear, Shape of the Self, each cast at the 5th, which nothing else in this harness casts
    // at, so that the slots later rows spend are as they were. Nor does a transformation the app
    // chooses for, unmarked, to an app that reads transformations at 1 or 2: Thorin's Polymorphs.
    const at = inFoundry => characterSheet(thorin, undefined, { summons: 1, inFoundry })
    const unmarkedOf = transforms => rowsOf(characterSheet(thorin, undefined, { summons: 1, inFoundry: 3, transforms }))
      .flatMap(row => [row.activity, ...(row.activities ?? []).map(each => each.activity)].map(activity => ({ item: row.id, activity })))
      .filter(({ activity }) => (activity?.type === 'transform') && !activity.inFoundry)
    assert.deepEqual([1, 2].map(transforms => [...new Set(unmarkedOf(transforms).map(({ item }) => item))]), [[], ['polymorph000000', 'polymorphSpell0']],
      'unmarked transformations, at transforms 1 and 2')
    assert.deepEqual([1, 2].map(transforms => unmarkedOf(transforms).filter(({ activity }) => Object.hasOwn(activity.targets ?? {}, 'someone')).map(({ item }) => item)), [[], []],
      'at transforms 1 and 2, no unmarked transformation says someone')
    assert.deepEqual([self, bear].map(each => activityOf(at(3), each.item).targets.someone), [undefined, undefined], 'on its user alone, neither')
    thorin.items.get(bear.item).updateSource({ [`system.activities.${bear.activity}`]: { affects: 'creature' } })
    assert.deepEqual([2, 3].map(inFoundry => activityOf(at(inFoundry), bear.item).targets.someone), [undefined, DND5E6 ? undefined : true],
      `Shape of the Bear at a creature, at 2 and at 3, under dnd5e ${DND5E6 ? 6 : 5}`)
    // Under Requires Targets at "always", it's refused "target" at no one under both releases,
    // nothing spent or posted: under dnd5e 6, where Midi leaves its form to dnd5e, by Requires
    // Targets, as any use at a creature is, its mark at 3 as at none.
    midi.settings.requiresTargets = 'always'
    try {
      before = slots(thorin)
      cards = messages.size
      const refused = await use(bear.item, bear.activity, { slot: 'spell2' })
      assert.deepEqual([refusalOf(refused), slots(thorin), messages.size, activityOf(at(3), bear.item).targets.someone],
        [['failed', 'target', null], before, cards, DND5E6 ? undefined : true], 'Shape of the Bear at a creature, at no one, under Requires Targets "always"')
    } finally {
      midi.settings.requiresTargets = rule
    }
    assert.equal(midi.settings.requiresTargets, 'none', 'Requires Targets at none')
    const marked = new Map([thorin, elowen].flatMap(actor => rowsOf(characterSheet(actor, undefined, { summons: 1, inFoundry: 3 }))
      .flatMap(row => [row.activity, ...(row.activities ?? []).map(each => each.activity)].map(activity => ({ actor, item: row.id, activity })))
      .filter(({ activity }) => (activity?.type === 'transform') && (activity.inFoundry === true))
      .map(each => [`${each.actor.id}:${each.item}:${each.activity.id}`, each])))
    const agreed = []
    for (const { actor, item, activity } of marked.values()) {
      const made = await use(item, activity.id, { actorId: actor.id, slot: 'spell5' })
      assert.equal(activity.targets.someone === true, made.reason === 'target', `${actor.name}'s ${item}: someone ${activity.targets.someone}, at no one ${JSON.stringify(made)}`)
      agreed.push(`${actor.id}:${item}:${made.reason ?? made.status}:${activity.targets.someone ?? 'none'}`)
    }
    assert.deepEqual(agreed.sort(), [`thorin:${bear.item}:${DND5E6 ? 'done:none' : 'target:true'}`, 'thorin:packShapes00000:target:true', `thorin:${self.item}:done:none`],
      'every marked transformation')
  } finally {
    thorin.items.delete(bear.item)
    thorin.items.delete(self.item)
    thorin.items.delete(ward.item)
    delete activityTypes.selfWard
    arena.tokens.delete(thorinToken.id)
    placeables.delete(thorinToken.id)
    delete thorin.getActiveTokens
  }
  ok(`F26: under Midi-QOL, Shape of the Bear, of mode "form", made as it is, at no one ${DND5E6 ? "posted as any use, Midi leaving it to dnd5e 6: its card, a slot spent, no one transformed, no warning" : 'refused "target", a creature\'s mode under dnd5e 5, nothing spent or posted'}; at the Kobold posted at the Kobold; Shape of the Self, and Shape of the Bear on its user alone, cast at Thorin's token, his alone on the card, under Requires Targets "always" too; Ward of the Self, another kind on its user alone, posted at no one`)
  ok(`F27: under Midi-QOL, at format 3, Shape of the Self and Shape of the Bear on its user alone, and the Polymorphs the app chooses for, never say they're made only at someone; Shape of the Bear at a creature says so ${DND5E6 ? 'not under dnd5e 6, posted at no one' : 'under dnd5e 5, refused at no one'}, at 2 not, and under Requires Targets "always" is refused "target" at no one, nothing spent or posted; with Requires Targets at none, every marked transformation in Thorin's and Elowen's sheets says so exactly where at no one it's refused "target"`)
}
// The creatures picked, taken off again.
for (const [id, { token }] of Object.entries(foes)) {
  arena.tokens.delete(token.id)
  placeables.delete(token.id)
  actors.delete(id)
}
combats.delete('castFight')

/* -------------------------------------------- */
/*  F23-F25: a held spell's later parts (0.61.0) */
/* -------------------------------------------- */

const heldEffects = item => [...thorin.concentration.effects.values()].filter(effect => effect.flags.dnd5e.item.id === item)
// The save's entry among Conjure Animals' activities, where its rolls (consumesSlot, heldAt) are.
const conjureSave = (campaign, from) => rowOf(sheetOf('thorin', campaign, from), 'conjureLost')?.activities?.find(each => each.id === 'caDexSave0000000') ?? null
// What the module's createActiveEffect and deleteActiveEffect hooks do for a concentration begun or
// ended, Thorin's sheets sent again: the stand-in's actor has no documentName, as core's has, by
// which they'd find it the effect's (`owningActor`), and its beginConcentrating calls no hook.
const effectChanged = () => characterChanged(thorin)
const freeBoth = from => (conjureSave('camp-a', from)?.consumesSlot === false) && (conjureSave('camp-b', from)?.consumesSlot === false)
{
  // F23: Conjure Animals cast from the app at the 4th: its concentration begun, the casting's scaling
  // 1 noted on its effect as dnd5e notes it (Midi-QOL's stand-in begins it with none, the card alone
  // naming it); Thorin's sheet sent again, the save after its summon spending no slot to both apps;
  // once Ashlands' answer reads heldAt, held at the 4th to Ashlands alone; its summon, the first,
  // never held. Under Midi-QOL the level read from the casting's card, whose scaling is 1. With that
  // card deleted, the 4th still, read from the effect, as dnd5e begins it; under Midi-QOL the spell's
  // own 3rd.
  const before = slots(thorin)
  const from = app.events.length
  const made = await use('conjureLost', 'phbsplConjureAni', { slot: 'spell4' })
  assert.equal(made.status, 'done', JSON.stringify(made))
  const held = heldEffects('conjureLost')
  assert.deepEqual([held.length, held[0]?.flags.dnd5e.scaling, slots(thorin).spell4], [1, MIDI ? undefined : 1, before.spell4 - 1],
    'one concentration on it, its scaling noted but under Midi-QOL, a 4th-level slot spent')
  effectChanged()
  await until(() => freeBoth(from), "Thorin's sheets again, its save free")
  await settle()
  assert.deepEqual(['heldAt' in conjureSave('camp-a', from), 'heldAt' in conjureSave('camp-b', from)], [false, false], 'to apps reading no heldAt, none')
  // F16's heldAt half, a spell held: Ashlands' answer of heldAt 1 sends Thorin's sheet once, the
  // same again nothing.
  let beat = await beatWith('camp-a', HELD, 'heldAt 1, a spell held')
  await until(() => sheetOf('thorin', 'camp-a', beat), "Thorin's sheet again, reading heldAt")
  await settle()
  assert.deepEqual([sent(beat, 'thorin'), sent(beat, 'thorin', 'camp-b')], [1, 0], "Ashlands' once, Mirkwood's not")
  const [ashlands, mirkwood] = [conjureSave('camp-a', beat), conjureSave('camp-b', from)]
  assert.deepEqual([ashlands.consumesSlot, ashlands.heldAt, 'heldAt' in mirkwood], [false, 4, false], 'held at the 4th to Ashlands alone')
  assert.equal(rowOf(sheetOf('thorin', 'camp-a', beat), 'conjureLost').activities.find(each => each.id === 'phbsplConjureAni').heldAt, undefined, 'its summon never held')
  // Another spell's later part isn't held by it: Briar Lash's Tangle, after its attack, neither held
  // nor free on either app's sheet; used at the 2nd, a 2nd-level slot spent.
  const tangleOf = sheet => rowOf(sheet, 'briarLash000000')?.activities?.find(each => each.id === 'briarTangle00000') ?? null
  const tangles = [tangleOf(sheetOf('thorin', 'camp-a', beat)), tangleOf(sheetOf('thorin', 'camp-b', from))]
  assert.deepEqual(tangles.map(tangle => [tangle?.id, tangle?.consumesSlot, tangle?.heldAt]),
    [['briarTangle00000', undefined, undefined], ['briarTangle00000', undefined, undefined]], "Briar Lash's Tangle neither held nor free")
  beat = await beatWith('camp-a', HELD, 'heldAt the same again')
  assert.deepEqual([ofType(since(beat), 'character.updated').length, ofType(since(beat), 'companion.updated').length], [0, 0], 'nothing again')
  const unheld = slots(thorin)
  const lashed = await use('briarLash000000', 'briarTangle00000', { slot: 'spell2' })
  assert.equal(lashed.status, 'done', JSON.stringify(lashed))
  assert.deepEqual([slots(thorin).spell2, slots(thorin).spell4], [unheld.spell2 - 1, unheld.spell4], "Briar Lash's Tangle at the 2nd: a 2nd-level slot spent")
  await settle()
  // With the casting's card deleted: the effect's scaling read still, the 4th; under Midi-QOL, whose
  // effect has none, the spell's own 3rd.
  const card = useCard(made.id)
  if (MIDI) assert.deepEqual([card.system.concentration, card.system.scaling], [held[0].id, 1], 'the card names the concentration, its scaling 1')
  messages.delete(card.id)
  try {
    assert.equal(rowOf(characterSheet(thorin, undefined, { summons: 1, inFoundry: 2, heldAt: true }), 'conjureLost').activities.find(each => each.id === 'caDexSave0000000').heldAt, MIDI ? 3 : 4,
      MIDI ? "with the card gone, the spell's own level" : "with the card gone, its effect's scaling")
  } finally {
    messages.set(card.id, card)
  }
  ok(`F23: Conjure Animals cast from the app at the 4th${MIDI ? " through Midi-QOL's workflow" : ''}: its concentration begun${MIDI ? ', its effect noting no scaling, its card scaling 1' : ', its effect\'s scaling 1'}; Thorin's sheet sent again, its save consumesSlot false to both apps; a heartbeat's answer of heldAt 1 sends Ashlands' once, heldAt 4, its summon never held, Briar Lash's Tangle neither held nor free and spending its slot, the same again nothing; with the card deleted, heldAt ${MIDI ? "3, the spell's own level" : "4 still, read from its effect"}`)
}
/** Thorin's sheet, built as for Ashlands, which reads `heldAt` in the format given, 0 for none. */
const heldSheet = heldAt => characterSheet(thorin, undefined, { summons: 1, inFoundry: 2, heldAt })
/** What a sheet says of a spell or item its character concentrates on, by the item's id. */
const concentratedOn = (sheet, item = 'conjureLost') => (sheet?.concentration?.effects ?? []).find(entry => entry.item === item) ?? null
{
  // F23, since module 0.63.0, what he concentrates on: Conjure Animals, held at the 4th still, says
  // its id, name and item alone to Ashlands at heldAt 1 and to Mirkwood, which says nothing of it,
  // as before. A heartbeat's answer of 2, after 1, sends Ashlands his sheet once, Mirkwood none,
  // his concentration's entry saying the 4th and that the save after its summon spends a slot while
  // it isn't held, and nothing else on the sheet changed; the same again nothing, nor one of 3,
  // read as 2 is; back at 1 the sheet once more, byte for byte as it was. With the casting's card
  // deleted, the 4th still, read from the effect; under Midi-QOL, whose effect notes no scaling, no
  // level, nothing saying it, though its save is held at the spell's own 3rd still.
  const bare = { id: heldEffects('conjureLost')[0].id, name: 'Conjure Animals', item: 'conjureLost' }
  const AT_FOURTH = { ...bare, level: 4, spendsSlot: ['caDexSave0000000'] }
  effectChanged()
  await settle()
  const [before, older] = [sheetOf('thorin'), sheetOf('thorin', 'camp-b')]
  assert.equal(JSON.stringify(before.concentration), JSON.stringify({ effects: [bare] }), 'to Ashlands at 1, its id, name and item alone')
  assert.equal(JSON.stringify(older.concentration), JSON.stringify({ effects: [bare] }), "to Mirkwood's, the same")
  let from = await beatWith('camp-a', HELD_LEVEL, 'heldAt 2 after 1, a spell held')
  await until(() => sheetOf('thorin', 'camp-a', from), "Thorin's sheet again, at heldAt 2")
  await settle()
  const after = sheetOf('thorin', 'camp-a', from)
  assert.deepEqual([sent(from, 'thorin'), sent(from, 'thorin', 'camp-b')], [1, 0], "Ashlands' once, Mirkwood's not")
  assert.deepEqual(after.concentration, { effects: [AT_FOURTH] }, 'held at the 4th, its save a slot while it is not')
  assert.deepEqual(differences(before, after), ['/concentration/effects/0/level', '/concentration/effects/0/spendsSlot'], 'nothing else changed')
  assert.equal(conjureSave('camp-a', from).heldAt, 4, 'its save held at the 4th, as at 1')
  for (const [answer, why] of [[HELD_LEVEL, 'heldAt 2 the same again'], [{ ...ANY_KIND, heldAt: 3 }, 'heldAt 3 after 2']]) {
    from = await beatWith('camp-a', answer, why)
    assert.equal(heldAtFormat('camp-a'), answer.heldAt, `${why}: read`)
    assert.deepEqual([ofType(since(from), 'character.updated').length, ofType(since(from), 'companion.updated').length], [0, 0], `${why}: nothing sent`)
  }
  from = await beatWith('camp-a', HELD, 'back to heldAt 1, a spell held')
  await until(() => sheetOf('thorin', 'camp-a', from), "Thorin's sheet again, back at heldAt 1")
  await settle()
  assert.deepEqual([sent(from, 'thorin'), sent(from, 'thorin', 'camp-b')], [1, 0], "back at 1: Ashlands' once, Mirkwood's not")
  assert.equal(JSON.stringify(sheetOf('thorin', 'camp-a', from)), JSON.stringify(before), 'back at 1: the sheet it was, byte for byte')
  const [cardId, card] = [...messages].find(([, message]) => message.system?.concentration === bare.id)
  messages.delete(cardId)
  try {
    const sheet = heldSheet(2)
    const save = rowOf(sheet, 'conjureLost').activities.find(each => each.id === 'caDexSave0000000')
    assert.deepEqual([concentratedOn(sheet), save.heldAt], MIDI ? [{ ...bare, spendsSlot: AT_FOURTH.spendsSlot }, 3] : [AT_FOURTH, 4],
      MIDI ? "with the card gone, no level, its save at the spell's own 3rd" : "with the card gone, its effect's scaling")
  } finally {
    messages.set(cardId, card)
  }
  assert.deepEqual(concentratedOn(heldSheet(2)), AT_FOURTH, 'the card back, the 4th')
  ok(`F23: what Thorin concentrates on, Conjure Animals held at the 4th: its id, name and item alone to an app at heldAt 1 and to one that says nothing; a heartbeat's answer of 2 sends Ashlands his sheet once, Mirkwood none, saying level 4${MIDI ? ', from its card' : ''} and its save in spendsSlot, nothing else changed; the same again, and 3, nothing; back at 1 once, byte for byte as it was; with the card deleted, ${MIDI ? "no level, its save still named, and held at the spell's own 3rd" : 'level 4 still, read from its effect'}`)
}
{
  // F23, since module 0.63.0, a casting's card changed after the sheet was sent. Under Midi-QOL,
  // whose effect notes no scaling, the card alone says the level, and names the concentration in an
  // update of its own, which a slow server may bring once the sheet is built: that sheet says no
  // level, its save at the spell's own 3rd. As an update names it, expanded as Foundry hands it to
  // the hook, or dotted, Ashlands is sent the sheet again, held at the 4th; and as the card is
  // deleted, again, with no level, its save at the 3rd, as the game makes it from then on. Without
  // Midi the effect notes its scaling, so the sheet was right, and nothing is sent for the card.
  // Nor is the sheet built, in any run, for an update that names no concentration, or for a card
  // of one that has ended or of an actor gone: Thorin's hit points, one fewer with no hook of their
  // own, are sent for none of them, but with his next change.
  const beat = await beatWith('camp-a', HELD_LEVEL, "heldAt 2, a casting's card to change")
  await until(() => sheetOf('thorin', 'camp-a', beat), "Thorin's sheet again, at heldAt 2")
  await settle()
  const SHEETS = ['character.updated', 'companion.updated']
  // Whose sheet a post is, and by it the level of the spell held and its save's, the last it lists.
  const heldBy = ({ data }) => {
    const { sheet } = data.character ?? data
    const [held] = sheet.concentration.effects
    return [data.character?.id ?? data.companion.key, held.level ?? null, rowOf(sheet, held.item).activities.at(-1).heldAt]
  }
  /** That a change sends Ashlands the one sheet given, whoever's it is, or, given null, none. */
  const sends = async (expected, change, why) => {
    const from = app.events.length
    const sheets = () => since(from).filter(e => (e.campaign.id === 'camp-a') && SHEETS.includes(e.type))
    await change()
    if (expected) await until(() => sheets().length, `a sheet sent, ${why}`)
    await settle()
    assert.deepEqual(sheets().map(heldBy), expected ? [expected] : [], why)
  }
  /** A card deleted as Foundry deletes one: gone from the log, then the hook. */
  const cardDeleted = message => {
    messages.delete(message.id)
    return Hooks.callAll('deleteChatMessage', message, {}, 'gm')
  }
  const { id } = heldEffects('conjureLost')[0]
  const card = [...messages.values()].find(message => message.system?.concentration === id)
  // The card as it is before the update that names it lands, the effect just begun.
  const unnamed = () => {
    card.system = { ...card.system, concentration: null }
    effectChanged()
  }
  const [SAID, UNSAID] = MIDI ? [['thorin', 4, 4], ['thorin', null, 3]] : [null, null]
  await sends(UNSAID, unnamed, 'before its card names it')
  await sends(SAID, () => card.update({ 'system.concentration': id }), 'as an update of its card names it')
  await sends(UNSAID, unnamed, 'before its card names it, again')
  card.system.concentration = id
  await sends(SAID, () => Hooks.callAll('updateChatMessage', card, { 'system.concentration': id }, {}, 'gm'), 'as an update names it by a dotted key')
  await sends(UNSAID, () => cardDeleted(card), 'as its card is deleted')
  messages.set(card.id, card)
  await sends(SAID, effectChanged, 'its card back')
  const naming = speaker => ChatMessage.create({ speaker, system: { concentration: 'endedConc0000000' } })
  const [ended, gone] = [await naming(ChatMessage.getSpeaker({ actor: thorin })), await naming({ actor: 'goneActor0000000' })]
  const { hp } = thorin.system.attributes
  hp.value -= 1
  await sends(null, () => card.update({ content: 'Conjure Animals' }), 'its card changed, no concentration named')
  await sends(null, () => ended.update({ 'system.concentration': 'endedConc0000001' }), 'a card of his that comes to name one ended')
  await sends(null, () => cardDeleted(ended), 'a card of one ended deleted')
  await sends(null, () => cardDeleted(gone), 'the card of an actor gone deleted')
  await sends(['thorin', 4, 4], effectChanged, 'his hit points with his next change')
  hp.value += 1
  await sends(['thorin', 4, 4], effectChanged, 'his hit points as they were')
  ok(`F23: the casting's card changed after Thorin's sheet was sent: ${MIDI ? "no level, its save at the spell's own 3rd, until an update of the card names the concentration, expanded or dotted, which sends the sheet again, held at the 4th; the card deleted, again, with no level, its save at the 3rd" : 'the level read from the effect, so nothing sent as the card comes to name the concentration or is deleted'}; nothing built for an update that names none, nor for a card of one ended or of an actor gone`)

  // For a companion too: Briar Twin, a token's own creature made from Brakka's actor, found by the
  // token its card's speaker names. It concentrates on Grasping Briars cast at the 3rd, its effect
  // noting no scaling in any run, as Midi-QOL begins one: no level, its save at the spell's own
  // 2nd, until an update of its card names the concentration, then the 3rd, and none again once the
  // card is deleted; its own sheet sent for each, never Brakka's.
  const twinKey = 'arena-briarTwin0000000'
  const from = app.events.length
  const token = await createToken(arena, brakka, { id: 'briarTwin0000000', name: 'Briar Twin' })
  await until(() => companionSheet(twinKey, 'camp-a', from), "Briar Twin's sheet")
  await settle()
  const twin = token.actor
  const effect = await twin.beginConcentrating(twin.items.get('brakkaBriars000').system.activities.get('brakkaBriarsHold'))
  const twins = await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: twin }), system: { scaling: 1 } })
  await sends([twinKey, null, 2], () => characterChanged(twin), "before a companion's card names it")
  await sends([twinKey, 3, 3], () => twins.update({ 'system.concentration': effect.id }), "as an update of a companion's card names it")
  await sends([twinKey, null, 2], () => cardDeleted(twins), "as a companion's card is deleted")
  await token.delete()
  await beatWith('camp-a', HELD, 'back to heldAt 1')
  await settle()
  ok("F23: Briar Twin, a token's own creature, concentrating on Grasping Briars cast at the 3rd, its effect noting no scaling: no level until an update of its card names the concentration, then the 3rd, and none once the card is deleted, its own sheet sent once for each, never Brakka's")
}
{
  // F23, since module 0.63.0: each concentration by its own, several at once, at heldAt 2; at 1 and
  // for an app that reads none, each its id, name and item alone, byte for byte. Ember Wall, a
  // 2nd-level spell, held at its own level, then at the 4th: its check to cross it, which dnd5e
  // lists first and the sheet last, called for once it's cast; its wall, which casts it; its ring,
  // another way to cast it; its embers, a later roll that never spends a slot; and its free
  // casting, a forward. Its ring alone spends a slot while it isn't held, as the sheet has it: free
  // held, not free otherwise. With its ring's slot unticked, an empty list. Ember Glow, a 2nd-level
  // spell with one activity alone, as the 2024 Moonbeam, held at the 3rd: that level and an empty
  // list, its one activity neither held nor free, as a use of it casts it anew. Neither the level
  // nor a list for a cantrip; for the wall as a staff casts it, on the copy dnd5e keeps, two levels
  // up; for a feature that takes concentration; nor for a spell no longer on Thorin, which dnd5e
  // makes from what its effect keeps of it. And for Ember Wall begun by hand, its effect noting no
  // scaling and no card naming it, the list without the level, its ring held at its own level
  // still; noted `false`, as dnd5e notes of a spell that can't be cast higher, its own level.
  const activities = prefix => [
    { id: `${prefix}Cross`, type: 'check', activation: { type: '' }, check: { ability: 'str', dc: { calculation: '', formula: '13' } } },
    ...['Wall', 'Ring'].map(part => ({ id: `${prefix}${part}`, name: part, type: 'save', save: ['dex'], dc: 13, duration: { override: false }, damage: [{ number: 5, denomination: 8, types: ['radiant'] }] })),
    { id: `${prefix}Embers`, name: 'Embers', type: 'damage', spellSlot: false, damage: [{ number: 5, denomination: 8, types: ['radiant'] }] },
    { id: `${prefix}Free`, type: 'forward', name: 'Free casting', activity: { id: `${prefix}Wall` }, consumption: [{ type: 'activityUses', value: '1' }], uses: { max: 1, spent: 0, recovery: [{ period: 'lr' }] } },
  ]
  const spell = (id, name, prefix, level, fields = {}) => ({ id, name, type: 'spell', system: { level, method: 'spell', properties: ['concentration'] }, activities: activities(prefix), ...fields })
  const things = [
    spell('emberWall0000000', 'Ember Wall', 'ew', 2),
    spell('emberLight000000', 'Ember Light', 'el', 0),
    { id: 'emberStaff000000', name: 'Staff of Embers', type: 'consumable', system: { properties: [], quantity: 1, uses: { max: 3, spent: 0 } },
      activities: [{ id: 'esCast', type: 'cast', spell: { level: 2 }, consumption: [{ type: 'itemUses', value: '1' }] }] },
    spell('emberStaffCopy00', 'Ember Wall', 'es', 2, { flags: { dnd5e: { cachedFor: '.Item.emberStaff000000.Activity.esCast' } } }),
    { id: 'emberTrance00000', name: 'Ember Trance', type: 'feat', system: { level: 3 }, activities: activities('et') },
    spell('emberGlow0000000', 'Ember Glow', 'eo', 2, { activities: activities('eo').slice(1, 2) }),
  ]
  const gone = new Item5e(thorin, spell('emberGone0000000', 'Ember Gone', 'eg', 2))
  const held = thorin.concentration
  const made = []
  // The casting's scaling noted on its effect as dnd5e's use notes it, 0 at the spell's own level;
  // none noted for null, as by hand.
  const hold = async (item, id, scaling = 0) => {
    const effect = await thorin.beginConcentrating(item.system.activities.get(id), (scaling === null) ? {} : { 'flags.dnd5e.scaling': scaling })
    made.push(effect.id)
    return { id: effect.id, name: item.name, item: thorin.items.has(item.id) ? item.id : null }
  }
  const freeIn = sheet => rowOf(sheet, 'emberWall0000000').activities.filter(each => each.consumesSlot === false).map(each => each.id)
  for (const thing of things) thorin.items.set(thing.id, new Item5e(thorin, thing))
  try {
    const wall = thorin.items.get('emberWall0000000')
    assert.deepEqual([rowOf(heldSheet(2), wall.id).activities.map(each => each.id), freeIn(heldSheet(2))],
      [['ewWall', 'ewRing', 'ewEmbers', 'ewFree', 'ewCross'], ['ewEmbers', 'ewFree', 'ewCross']], 'Ember Wall not held: its check last, its wall and its ring not free')
    const conjure = { id: heldEffects('conjureLost')[0].id, name: 'Conjure Animals', item: 'conjureLost' }
    const own = await hold(wall, 'ewWall')
    const others = [
      await hold(thorin.items.get('emberLight000000'), 'elWall'),
      await hold(thorin.items.get('emberStaffCopy00'), 'esWall', 2),
      await hold(thorin.items.get('emberTrance00000'), 'etWall', 1),
      await hold(gone, 'egWall', 1),
    ]
    const glow = await hold(thorin.items.get('emberGlow0000000'), 'eoWall', 1)
    // The items dnd5e gives with them: those on him, and the one gone, made from its effect's data.
    thorin.concentration = { effects: held.effects, get items() { return new Set([...held.items, gone]) } }
    assert.deepEqual(others.map(({ item }) => item), ['emberLight000000', 'emberStaffCopy00', 'emberTrance00000', null], 'the last no longer on him')
    for (const heldAt of [0, 1]) {
      assert.equal(JSON.stringify(heldSheet(heldAt).concentration), JSON.stringify({ effects: [conjure, own, ...others, glow] }), `heldAt ${heldAt}: each its id, name and item alone`)
    }
    assert.deepEqual(heldSheet(2).concentration, { effects: [
      { ...conjure, level: 4, spendsSlot: ['caDexSave0000000'] }, { ...own, level: 2, spendsSlot: ['ewRing'] }, ...others,
      { ...glow, level: 3, spendsSlot: [] },
    ] }, 'each by its own: Conjure Animals at the 4th, Ember Wall at its own 2nd, Ember Glow at the 3rd, the rest neither')
    const single = rowOf(heldSheet(2), glow.item)
    assert.deepEqual([single.activity.type, ['activities', 'consumesSlot', 'heldAt'].filter(key => key in single)], ['save', []], "Ember Glow's one activity neither held nor free")
    assert.deepEqual(freeIn(heldSheet(2)), ['ewRing', 'ewEmbers', 'ewFree', 'ewCross'], 'its ring free held, as its embers, its free casting and its check always are')
    wall.updateSource({ 'system.activities.ewRing': { spellSlot: false } })
    assert.deepEqual(concentratedOn(heldSheet(2), wall.id), { ...own, level: 2, spendsSlot: [] }, 'its ring spending none either: an empty list')
    wall.updateSource({ 'system.activities.ewRing': { spellSlot: true } })
    // Held twice at once, the second two levels up: both say the level its parts are held at, the
    // first's; the first ended, the second's own, the 4th.
    const higher = await hold(wall, 'ewWall', 2)
    const twice = heldSheet(2)
    assert.deepEqual([twice.concentration.effects.filter(entry => entry.item === wall.id), rowOf(twice, wall.id).activities.find(each => each.id === 'ewRing').heldAt],
      [[own, higher].map(entry => ({ ...entry, level: 2, spendsSlot: ['ewRing'] })), 2], 'held twice, both at the level its ring is held at')
    await thorin.endConcentration(own.id)
    assert.deepEqual(concentratedOn(heldSheet(2), wall.id), { ...higher, level: 4, spendsSlot: ['ewRing'] }, 'held two levels up, the 4th')
    await thorin.endConcentration(higher.id)
    const byHand = await hold(wall, 'ewWall', null)
    const unsaid = heldSheet(2)
    assert.deepEqual([concentratedOn(unsaid, wall.id), rowOf(unsaid, wall.id).activities.find(each => each.id === 'ewRing').heldAt],
      [{ ...byHand, spendsSlot: ['ewRing'] }, 2], 'begun by hand, no level, its ring held at its own 2nd')
    await thorin.endConcentration(byHand.id)
    const fixed = await hold(wall, 'ewWall', false)
    assert.deepEqual(concentratedOn(heldSheet(2), wall.id), { ...fixed, level: 2, spendsSlot: ['ewRing'] }, "noted as one that can't be cast higher, its own 2nd")
  } finally {
    thorin.concentration = held
    for (const id of made) await thorin.endConcentration(id)
    for (const { id } of things) thorin.items.delete(id)
  }
  effectChanged()
  await settle()
  assert.deepEqual([heldSheet(2).concentration.effects.length, sheetOf('thorin').concentration.effects.length], [1, 1], 'Conjure Animals held alone again')
  ok("F23: several held at once, each by its own at heldAt 2: Ember Wall at its own 2nd and then at the 4th, its ring in spendsSlot, as the sheet has it free held and not otherwise, never its embers, its free casting or its check, an empty list with its ring's slot unticked; Ember Glow, one activity alone, at the 3rd with an empty list; begun by hand, nothing noted, no level, its ring still named, and noted false its own level; neither field for a cantrip, a staff's copy, a feature or a spell no longer on him; at 1 and 0 each its id, name and item alone, byte for byte")
}
{
  // F23 for an action the held part leads: Conjure Animals put on the Actions tab (Tidy 5e's
  // override) and its save given a bonus action of its own for this row, it is listed under Bonus
  // Actions led by the save. That action, as the save's entry, is free to both apps and held at the
  // 4th to Ashlands alone; under SLIM_CHECK, kept so through the slim sheet, its row, led by the
  // summon, carrying neither.
  const conjure = thorin.items.get('conjureLost')
  const bonusOf = sheet => (sheet?.actions ?? []).find(section => section.id === 'bonus')?.actions.find(action => action.id === 'conjureLost') ?? null
  const from = app.events.length
  conjure.updateSource({ flags: { 'tidy5e-sheet': { 'action-filter-override': true } }, 'system.activities.caDexSave0000000': { activation: { type: 'bonus', value: 1 } } })
  try {
    effectChanged()
    await until(() => bonusOf(sheetOf('thorin', 'camp-a', from)) && bonusOf(sheetOf('thorin', 'camp-b', from)), "Thorin's sheets again, the save a bonus action")
    await settle()
    const [ashlands, mirkwood] = [bonusOf(sheetOf('thorin', 'camp-a', from)), bonusOf(sheetOf('thorin', 'camp-b', from))]
    assert.deepEqual([ashlands.activationType, ashlands.consumesSlot, ashlands.heldAt, mirkwood.consumesSlot, 'heldAt' in mirkwood], ['bonus', false, 4, false, false],
      'the bonus action led by the save: free to both, held at the 4th to Ashlands alone')
    const row = rowOf(sheetOf('thorin', 'camp-a', from), 'conjureLost')
    assert.deepEqual(['consumesSlot' in row, 'heldAt' in row], [false, false], 'its row, led by the summon, neither')
  } finally {
    conjure.updateSource({ flags: { 'tidy5e-sheet': { 'action-filter-override': null } }, 'system.activities.caDexSave0000000': { activation: { type: 'action', value: 1 } } })
  }
  const back = app.events.length
  effectChanged()
  await until(() => sheetOf('thorin', 'camp-a', back) && !bonusOf(sheetOf('thorin', 'camp-a', back)), "Thorin's sheet again, off the Actions tab")
  await settle()
  ok(`F23: Conjure Animals on the Actions tab, its save given a bonus action, held: its Bonus Actions entry, led by the save, free to both apps and held at the 4th to Ashlands alone${process.env.SLIM_CHECK ? ', kept so through the slim sheet' : ''}; its row, led by the summon, neither`)
}
{
  // F24: the save sent at the 2nd, as the player may send it, is used at the 4th, held: no slot
  // spent, no concentration begun and none ended, Thorin at his limit of one, where dnd5e fills what
  // it would end. Under Midi-QOL through its workflow, told to begin and end none: its stand-in's own
  // beginning asked of the actor and refused by the module's hook, which is off again after.
  const before = slots(thorin)
  const effects = [...thorin.concentration.effects.keys()]
  const begun = []
  const begin = thorin.beginConcentrating
  thorin.beginConcentrating = async (...args) => {
    const effect = await begin(...args)
    begun.push(effect?.id ?? null)
    return effect
  }
  let used
  try {
    used = await usesThrough(activityTypes.save ?? SaveActivity, () => use('conjureLost', 'caDexSave0000000', { slot: 'spell2' }))
  } finally {
    thorin.beginConcentrating = begin
  }
  const { made, calls } = used
  assert.equal(made.status, 'done', JSON.stringify(made))
  assert.equal(calls.length, 1, 'used once')
  const { usage } = calls[0]
  assert.deepEqual([usage.spell?.slot, usage.consume?.spellSlot, usage.concentration], ['spell4', false, { begin: false, end: null }],
    'at the 4th, spending no slot, beginning and ending none')
  assert.equal(useCard(made.id)?.system?.scaling, 1, 'scaled to the 4th')
  assert.deepEqual(slots(thorin), before, 'no slot spent')
  assert.equal(effects.length, 1, 'at his limit of one')
  assert.deepEqual([...thorin.concentration.effects.keys()], effects, 'its one concentration kept, none begun')
  if (MIDI) {
    assert.deepEqual(midi.usages.at(-1).usage.concentration, { begin: false, end: null }, "Midi's usage")
    assert.deepEqual(begun, [null], "Midi's own beginning asked and refused")
    assert.equal((registry.get('dnd5e.preBeginConcentrating') ?? []).length, 0, 'no hook left on')
  } else {
    assert.deepEqual(begun, [], 'none asked')
  }
  ok(`F24: Conjure Animals' save sent at the 2nd, held, used at the 4th${MIDI ? " through Midi-QOL's workflow" : ''}: consume.spellSlot false, concentration {begin: false, end: null}, its card scaled 1, no slot spent, Thorin's one concentration kept${MIDI ? "; Midi's usage the same, its own beginning refused by the module's hook, none left on" : ''}`)
}
if (MIDI) {
  // F24 under Midi-QOL, the hook's reach: it refuses the held spell's concentration on Thorin alone.
  // Inside the held save's use, as Midi asks to begin its concentration, Brakka first begins hers on
  // Grasping Briars, another actor's, and Thorin his on Hedge Charm, another spell: both made, and
  // Midi's own refused after. A held part that takes no concentration, the save made so for this
  // row, which Midi begins none for, has no hook put on at all: Thorin's beginning of Conjure
  // Animals' concentration inside its use, as the Gamemaster might cast it again, is made.
  const begin = thorin.beginConcentrating
  const briarsHold = brakka.items.get('brakkaBriars000').system.activities.get('brakkaBriarsHold')
  const hedge = thorin.items.get('hedgeCharm00000').system.activities.get('hedgeCharmUse000')
  const others = []
  const begun = []
  thorin.beginConcentrating = async (activity, ...rest) => {
    if (activity.item.id === 'conjureLost') others.push(await brakka.beginConcentrating(briarsHold), await begin(hedge))
    const effect = await begin(activity, ...rest)
    begun.push(effect?.id ?? null)
    return effect
  }
  try {
    const made = await use('conjureLost', 'caDexSave0000000', { slot: 'spell2' })
    assert.equal(made.status, 'done', JSON.stringify(made))
    assert.deepEqual([others.length, others.map(effect => effect?.flags.dnd5e.item.id ?? null), begun],
      [2, ['brakkaBriars000', 'hedgeCharm00000'], [null]], "Brakka's and Hedge Charm's made, Midi's own refused")
    assert.equal((registry.get('dnd5e.preBeginConcentrating') ?? []).length, 0, 'no hook left on')
  } finally {
    thorin.beginConcentrating = begin
    if (others[0]) await brakka.endConcentration(others[0].id)
    if (others[1]) await thorin.endConcentration(others[1].id)
  }
  const conjure = thorin.items.get('conjureLost')
  conjure.updateSource({ 'system.activities.caDexSave0000000': { duration: { override: true, concentration: false } } })
  let inside = null
  const during = Hooks.once('dnd5e.preUseActivity', () => { inside = thorin.beginConcentrating(conjure.system.activities.get('phbsplConjureAni')) })
  let again = null
  try {
    assert.equal(conjure.system.activities.get('caDexSave0000000').requiresConcentration, false, 'the save takes none')
    const made = await use('conjureLost', 'caDexSave0000000', { slot: 'spell2' })
    assert.equal(made.status, 'done', JSON.stringify(made))
    again = await inside
    assert.deepEqual([again?.flags.dnd5e.item.id, heldEffects('conjureLost').length], ['conjureLost', 2], 'its concentration begun again inside the use, made')
    assert.equal((registry.get('dnd5e.preBeginConcentrating') ?? []).length, 0, 'no hook on')
  } finally {
    Hooks.off('dnd5e.preUseActivity', during)
    conjure.updateSource({ 'system.activities.caDexSave0000000': { duration: { override: false } } })
    if (again) await thorin.endConcentration(again.id)
  }
  await settle()
  ok("F24: under Midi-QOL, inside the held save's use, Brakka's concentration on Grasping Briars and Thorin's on Hedge Charm made, Midi's own refused after; a held part that takes no concentration has no hook put on, Conjure Animals' concentration begun inside its use made")
}
if (MIDI) {
  // F24 under Midi-QOL, the hook's two ways off. It comes off at its first refusal, Midi's one
  // beginning: Conjure Animals' concentration begun again inside the same use, after it, as the
  // Gamemaster might cast it again while the workflow waits, is made. And it comes off as the use
  // ends, however it ends: a held use that another module stops before Midi's checks, Midi
  // beginning nothing, leaves none on.
  const begin = thorin.beginConcentrating
  const summon = thorin.items.get('conjureLost').system.activities.get('phbsplConjureAni')
  const begun = []
  let again = null
  thorin.beginConcentrating = async (activity, ...rest) => {
    const effect = await begin(activity, ...rest)
    begun.push(effect?.id ?? null)
    if (begun.length === 1) again = await begin(summon)
    return effect
  }
  try {
    const made = await use('conjureLost', 'caDexSave0000000', { slot: 'spell2' })
    assert.equal(made.status, 'done', JSON.stringify(made))
    assert.deepEqual([begun, again?.flags.dnd5e.item.id], [[null], 'conjureLost'], "Midi's own refused, the spell's begun again after it made")
  } finally {
    thorin.beginConcentrating = begin
    if (again) await thorin.endConcentration(again.id)
  }
  const stop = Hooks.once('dnd5e.preUseActivity', () => false)
  try {
    const stopped = await use('conjureLost', 'caDexSave0000000', { slot: 'spell2' })
    assert.equal(stopped.status, 'failed', JSON.stringify(stopped))
    assert.equal((registry.get('dnd5e.preBeginConcentrating') ?? []).length, 0, 'no hook left on')
  } finally {
    Hooks.off('dnd5e.preUseActivity', stop)
  }
  await settle()
  ok("F24: under Midi-QOL, the module's hook off at Midi's own beginning, the spell's concentration begun again inside the same use made; a held use stopped before Midi's checks leaves none on")
}
{
  // F23 for a companion, whose sheet is built as a character's: while Brakka concentrates on
  // Grasping Briars, cast at the 3rd, its save after its first activity is free to both apps and
  // held at the 3rd to Ashlands alone, which reads heldAt; her concentration ended, neither. Since
  // module 0.63.0, Ashlands' answer of heldAt 2 sends her sheet once, what she concentrates on
  // saying level 3 and that save, nothing else changed, Mirkwood none; back at 1, as it was.
  const briarsSave = (campaign, from) => rowOf(companionSheet('brakka', campaign, from), 'brakkaBriars000')?.activities?.find(each => each.id === 'brakkaBriarsSave') ?? null
  let from = app.events.length
  const hold = brakka.items.get('brakkaBriars000').system.activities.get('brakkaBriarsHold')
  const effect = await brakka.beginConcentrating(hold, { 'flags.dnd5e.scaling': 1 })
  characterChanged(brakka)
  await until(() => (briarsSave('camp-a', from)?.consumesSlot === false) && (briarsSave('camp-b', from)?.consumesSlot === false), "Brakka's sheets again, her save free")
  await settle()
  const [ashlands, mirkwood] = [briarsSave('camp-a', from), briarsSave('camp-b', from)]
  assert.deepEqual([ashlands.consumesSlot, ashlands.heldAt, mirkwood.consumesSlot, 'heldAt' in mirkwood], [false, 3, false, false], 'free to both, held at the 3rd to Ashlands alone')
  const bare = { id: effect.id, name: 'Grasping Briars', item: 'brakkaBriars000' }
  const before = companionSheet('brakka', 'camp-a', from)
  for (const campaign of ['camp-a', 'camp-b']) {
    assert.equal(JSON.stringify(companionSheet('brakka', campaign, from).concentration), JSON.stringify({ effects: [bare] }), `${campaign}: its id, name and item alone`)
  }
  const told = campaign => ofType(since(from), 'companion.updated', campaign).length
  from = await beatWith('camp-a', HELD_LEVEL, "heldAt 2, a companion's spell held")
  await until(() => companionSheet('brakka', 'camp-a', from), "Brakka's sheet again, at heldAt 2")
  await settle()
  const after = companionSheet('brakka', 'camp-a', from)
  assert.deepEqual([told('camp-a'), told('camp-b')], [1, 0], "Brakka's to Ashlands once, to Mirkwood not")
  assert.deepEqual(after.concentration, { effects: [{ ...bare, level: 3, spendsSlot: ['brakkaBriarsSave'] }] }, 'held at the 3rd, its save a slot while it is not')
  assert.deepEqual(differences(before, after), ['/concentration/effects/0/level', '/concentration/effects/0/spendsSlot'], 'nothing else changed')
  from = await beatWith('camp-a', HELD, "back to heldAt 1, a companion's spell held")
  await until(() => companionSheet('brakka', 'camp-a', from), "Brakka's sheet again, back at heldAt 1")
  await settle()
  assert.deepEqual([told('camp-a'), told('camp-b')], [1, 0], 'back at 1: once, Mirkwood not')
  assert.equal(JSON.stringify(companionSheet('brakka', 'camp-a', from)), JSON.stringify(before), 'back at 1: the sheet it was, byte for byte')
  from = app.events.length
  await brakka.endConcentration(effect.id)
  characterChanged(brakka)
  await until(() => companionSheet('brakka', 'camp-a', from), "Brakka's sheet again, concentrating on nothing")
  await settle()
  const ended = briarsSave('camp-a', from)
  assert.deepEqual(['consumesSlot' in ended, 'heldAt' in ended], [false, false], 'neither free nor held')
  ok("F23: Brakka, a companion, concentrating on Grasping Briars cast at the 3rd: its save free to both apps, held at the 3rd to Ashlands alone; at heldAt 2 what she concentrates on says level 3 and that save, her sheet sent once for it and once back at 1, byte for byte as it was, Mirkwood's none; her concentration ended, neither")
}
{
  // F25: Conjure Animals cast again, its summon at the 3rd: never held, it spends a 3rd-level slot
  // and begins its concentration anew, ending the one held; held at the 3rd now, and so since
  // module 0.63.0 at heldAt 2 what he concentrates on says. A heartbeat's answer that drops heldAt
  // sends the sheet again without it, its save free still; with the concentration ended, sent again
  // with the save neither held nor free, and nothing concentrated on at any format.
  const before = slots(thorin)
  const [old] = heldEffects('conjureLost')
  let from = app.events.length
  const made = await use('conjureLost', 'phbsplConjureAni', { slot: 'spell3' })
  assert.equal(made.status, 'done', JSON.stringify(made))
  const anew = heldEffects('conjureLost')
  assert.deepEqual([slots(thorin).spell3, slots(thorin).spell4, anew.length, anew[0]?.id === old.id, thorin.concentration.effects.has(old.id)],
    [before.spell3 - 1, before.spell4, 1, false, false], 'a 3rd-level slot spent, its concentration begun anew, the held one ended')
  effectChanged()
  await until(() => conjureSave('camp-a', from)?.heldAt === 3, 'held at the 3rd')
  await settle()
  if (MIDI) assert.deepEqual([useCard(made.id).system.concentration, useCard(made.id).system.scaling], [anew[0].id, undefined], 'its card names it, with no scaling')
  assert.deepEqual(heldSheet(2).concentration, { effects: [{ id: anew[0].id, name: 'Conjure Animals', item: 'conjureLost', level: 3, spendsSlot: ['caDexSave0000000'] }] },
    'at heldAt 2, what he concentrates on at the 3rd, its own level')
  from = await beatWith('camp-a', ANY_KIND, 'heldAt dropped, a spell held')
  await until(() => sheetOf('thorin', 'camp-a', from), "Thorin's sheet again, heldAt dropped")
  await settle()
  const dropped = conjureSave('camp-a', from)
  assert.deepEqual([sent(from, 'thorin'), dropped.consumesSlot, 'heldAt' in dropped], [1, false, false], 'sent once, free still, without heldAt')
  from = app.events.length
  await thorin.endConcentration(anew[0].id)
  effectChanged()
  await until(() => sheetOf('thorin', 'camp-a', from), "Thorin's sheet again, concentrating on nothing")
  await settle()
  const ended = conjureSave('camp-a', from)
  assert.deepEqual(['consumesSlot' in ended, 'heldAt' in ended], [false, false], 'neither free nor held')
  assert.deepEqual([0, 1, 2].map(heldAt => heldSheet(heldAt).concentration), Array.from({ length: 3 }, () => ({ effects: [] })), 'nothing concentrated on, at any format')
  ok(`F25: Conjure Animals cast again at the 3rd${MIDI ? " through Midi-QOL's workflow" : ''}: a 3rd-level slot spent, its concentration begun anew, the held one ended, its save held at the 3rd, and at heldAt 2 what he concentrates on at level 3; a heartbeat's answer dropping heldAt sends the sheet once without it, consumesSlot false kept; the concentration ended, its save neither`)
}
{
  // F28, since module 0.64.0, from an app that says it counts on the spell being held (`held`).
  // Held, Conjure Animals' save is made as ever. Ended in Foundry since, Hedge Charm held in its
  // place, what would spend a slot and cast its spell anew isn't made, "concentration": the
  // player's, the Gamemaster's at that player's seat, an attack as a use, and a companion's; no
  // slot spent, nothing posted and Hedge Charm held still. One that never spends a slot is made all
  // the same, beginning and ending no concentration. Anything but true, false or nothing is
  // refused, "held". With nothing said, as from an older app, or false, the save casts its spell
  // anew, as before. And said of a free casting, a forward, or of a staff's Cast, it's ignored.
  const conjure = thorin.items.get('conjureLost')
  const bolt = new Item5e(thorin, {
    id: 'thornBolt000000', name: 'Thorn Bolt', type: 'spell', system: { level: 1, method: 'spell', properties: ['concentration'] },
    activities: [{ id: 'thornBoltCall000', type: 'utility', duration: { override: false } },
      { id: 'thornBoltHit0000', type: 'attack', ability: 'int', damage: [{ number: 1, denomination: 12, types: ['slashing'] }] },
      { id: 'thornBoltFree000', type: 'forward', name: 'Free casting', activity: { id: 'thornBoltCall000' } }],
  })
  thorin.items.set(bolt.id, bolt)
  const save = (fields = {}) => use('conjureLost', 'caDexSave0000000', { held: true, ...fields })
  const heldNow = () => [...thorin.concentration.effects.values()].map(effect => effect.flags.dnd5e.item.id)
  const now = () => [slots(thorin), messages.size, midi.made.length, heldNow()]
  const conjuring = await thorin.beginConcentrating(conjure.system.activities.get('phbsplConjureAni'), { 'flags.dnd5e.scaling': 1 })
  const before = slots(thorin)
  assert.equal((await save()).status, 'done', 'held: made')
  assert.deepEqual([slots(thorin), [...thorin.concentration.effects.keys()]], [before, [conjuring.id]], 'held: no slot spent, the same concentration')

  await thorin.endConcentration(conjuring.id)
  await thorin.beginConcentrating(thorin.items.get('hedgeCharm00000').system.activities.get('hedgeCharmUse000'))
  const ended = now()
  const refused = [
    await save(),
    await save({ by: 'gm' }),
    await use('thornBolt000000', 'thornBoltHit0000', { kind: 'attack', held: true, targets: null, target: null, mode: 0, explicit: false, extras: [], dice: [{ faces: 20, results: [15] }] }),
    await use('brakkaBriars000', 'brakkaBriarsSave', { held: true, actorId: 'brakka', of: 'thorin' }),
  ]
  assert.deepEqual(refused.map(refusalOf), refused.map(() => ['failed', 'concentration', null]), "ended: the player's, the Gamemaster's, an attack and a companion's not made")
  assert.deepEqual(refusalOf(await save({ held: 'yes' })), ['failed', 'invalid', 'held'], 'held: "yes"')
  assert.deepEqual(now(), ended, 'no slot spent, nothing posted, Hedge Charm held still')

  conjure.updateSource({ 'system.activities.caDexSave0000000': { spellSlot: false } })
  try {
    assert.equal((await save()).status, 'done', 'one that never spends a slot: made')
    assert.deepEqual([slots(thorin), heldNow()], [ended[0], ['hedgeCharm00000']], 'no slot spent, none begun or ended')
  } finally {
    conjure.updateSource({ 'system.activities.caDexSave0000000': { spellSlot: true } })
  }

  for (const held of [undefined, false]) {
    const { spell3 } = slots(thorin)
    assert.equal((await save({ held, slot: 'spell3' })).status, 'done', `held ${held}: made`)
    assert.deepEqual([slots(thorin).spell3, heldNow()], [spell3 - 1, ['conjureLost']], `held ${held}: cast anew, as before`)
    await thorin.endConcentration(heldEffects('conjureLost')[0].id)
  }
  const others = [await use('thornBolt000000', 'thornBoltFree000', { held: true }), await use('staffLost', 'slCast', { held: true })]
  assert.deepEqual(others.map(refusalOf), others.map(() => ['done', null, null]), "a forward and a staff's Cast: made")
  assert.deepEqual(heldNow(), ['thornBolt000000'], 'the free casting begun, as ever')
  await thorin.endConcentration(heldEffects('thornBolt000000')[0].id)
  thorin.items.delete(bolt.id)
  await settle()
  ok(`F28: Conjure Animals' save from an app that counts on its being held (held): made while it is; ended, Hedge Charm held since, refused "concentration"${MIDI ? ', no workflow made' : ''}, the Gamemaster's, an attack and a companion's alike, no slot spent, nothing posted, Hedge Charm held still; one that never spends a slot made, none begun or ended; "yes" refused, "held"; nothing said, or false, cast anew at the 3rd, as before; said of a free casting or a staff's Cast, ignored`)
}
if (MIDI) {
  // F13: Midi-QOL with its Replace dnd5e activities off: Midi registers its own beside dnd5e's, as
  // `midiTransform`, and the items' transformations are dnd5e's own, as the world is built after
  // the setting is read. Shape of the Wolf, built again so, is marked and used from the app through
  // dnd5e's own use, as without Midi: its card flagged with the Wolf, a use spent, nothing
  // transformed. Since module 0.62.0, at format 3, dnd5e's own says nothing of someone: Midi's
  // workflow, there all the same, transforms only with Midi's own.
  settings.set('ReplaceDefaultActivities', false)
  installTransformActivity()
  try {
    assert.deepEqual([activityTypes.transform, activityTypes.midiTransform?.name], [TransformActivity, 'MidiTransformActivity'], "dnd5e's in its place, Midi's beside it")
    thorin.items.set('shapeOfTheWolf0', new Item5e(thorin, oneFormItem()))
    const own = thorin.items.get('shapeOfTheWolf0').system.activities.get(ONE_FORM)
    assert.equal(typeof own.setupTargets, 'undefined', "dnd5e's own activity")
    assert.deepEqual(markOf(actionOf(characterSheet(thorin, undefined, { summons: true, inFoundry: true }), 'shapeOfTheWolf0')), TRANSFORMED, 'marked')
    assert.equal(actionOf(characterSheet(thorin, undefined, { summons: true, inFoundry: 3 }), 'shapeOfTheWolf0').targets.someone, undefined, "dnd5e's own, at format 3, says nothing of someone")
    const spent = usesOf(thorin, 'shapeOfTheWolf0')
    const { made, calls } = await usesThrough(TransformActivity, () => use('shapeOfTheWolf0', ONE_FORM))
    assert.equal(made.status, 'done', JSON.stringify(made))
    assert.deepEqual([calls.length, calls[0]?.dialog?.configure], [1, false], "dnd5e's own use, once, nothing asked")
    assert.deepEqual([useCard(made.id)?.flags.dnd5e?.transform?.uuid, usesOf(thorin, 'shapeOfTheWolf0'), thorin.name], [WOLF, spent + 1, 'Thorin'])
  } finally {
    settings.delete('ReplaceDefaultActivities')
    installTransformActivity()
  }
  ok("F13: with Midi-QOL's Replace dnd5e activities off, a transformation into one set creature is dnd5e's own, marked, at format 3 saying nothing of someone, and used from the app through dnd5e's use: its card flagged with the Wolf, a use spent, nothing transformed")
}
console.log(`in-foundry${MIDI ? ' (Midi)' : ''}${DND5E6 ? ' (dnd5e 6)' : ''}: done, ${oks} ok`)
process.exit(0)
