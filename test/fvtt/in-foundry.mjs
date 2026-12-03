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
// and expands back).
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

const { companionActor, placeToken, scene } = await import('./token-core.mjs')

// ---- The users ----
users.activeGM = user('gm', 'Gamemaster', true)
users.get('gm').targets = new Set()
const alice = user('alice', 'Alice')
user('bob', 'Bob')
if (MIDI) installMidi()
// dnd5e's Transform activity, transform5e.mjs's port, registered after Midi, which puts its own in
// its place; and three kinds the module never uses from the app: an Order activity, another
// module's, and an enchantment with nothing to enchant with, which the sheet leaves to Foundry.
const { installTransformActivity, oneFormItem, twoFormsItem, TransformActivity } = await import('./transform5e.mjs')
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
    // Spectral Animals, a creature not found, then its Dexterity save.
    summonSpell('conjureLost', 'Conjure Animals', 3, { id: 'phbsplConjureAni', profiles: [profile('spectralProfile0', { uuid: LOST })] },
      { properties: ['concentration'] },
      [{ id: 'caDexSave0000000', type: 'save', save: ['dex'], dc: 13, affects: 'creature', damage: [{ number: 3, denomination: 8, types: ['slashing'] }] }]),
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
  gear: { items: [oneFormItem({ id: 'brakkaWolfShape' })] },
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
  // F10: what a use made as it is refuses.
  const cards = messages.size
  const before = slots(thorin)
  const refusals = [
    ['at a target', ['lostCall', 'lcSummon', { targets: [{ combatId: 'none', combatantId: 'none' }] }], ['failed', 'target', null]],
    ['at its user', ['lostCall', 'lcSummon', { self: true }], ['failed', 'target', null]],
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
  ok(`F10: a use made as it is is refused at a target or its user, "target"; with a creature or an enchantment chosen, "invalid"; from an app that reads no inFoundry, "activity"${MIDI ? '' : '; with no use left, "consume"'}; nothing posted or spent`)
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
if (MIDI) {
  // F13: Midi-QOL with its Replace dnd5e activities off: Midi registers its own beside dnd5e's, as
  // `midiTransform`, and the items' transformations are dnd5e's own, as the world is built after
  // the setting is read. Shape of the Wolf, built again so, is marked and used from the app through
  // dnd5e's own use, as without Midi: its card flagged with the Wolf, a use spent, nothing
  // transformed.
  settings.set('ReplaceDefaultActivities', false)
  installTransformActivity()
  try {
    assert.deepEqual([activityTypes.transform, activityTypes.midiTransform?.name], [TransformActivity, 'MidiTransformActivity'], "dnd5e's in its place, Midi's beside it")
    thorin.items.set('shapeOfTheWolf0', new Item5e(thorin, oneFormItem()))
    const own = thorin.items.get('shapeOfTheWolf0').system.activities.get(ONE_FORM)
    assert.equal(typeof own.setupTargets, 'undefined', "dnd5e's own activity")
    assert.deepEqual(markOf(actionOf(characterSheet(thorin, undefined, { summons: true, inFoundry: true }), 'shapeOfTheWolf0')), TRANSFORMED, 'marked')
    const spent = usesOf(thorin, 'shapeOfTheWolf0')
    const { made, calls } = await usesThrough(TransformActivity, () => use('shapeOfTheWolf0', ONE_FORM))
    assert.equal(made.status, 'done', JSON.stringify(made))
    assert.deepEqual([calls.length, calls[0]?.dialog?.configure], [1, false], "dnd5e's own use, once, nothing asked")
    assert.deepEqual([useCard(made.id)?.flags.dnd5e?.transform?.uuid, usesOf(thorin, 'shapeOfTheWolf0'), thorin.name], [WOLF, spent + 1, 'Thorin'])
  } finally {
    settings.delete('ReplaceDefaultActivities')
    installTransformActivity()
  }
  ok("F13: with Midi-QOL's Replace dnd5e activities off, a transformation into one set creature is dnd5e's own, marked and used from the app through dnd5e's use: its card flagged with the Wolf, a use spent, nothing transformed")
}
console.log(`in-foundry${MIDI ? ' (Midi)' : ''}${DND5E6 ? ' (dnd5e 6)' : ''}: done, ${oks} ok`)
process.exit(0)
