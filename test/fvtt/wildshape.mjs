// Wild Shape from the app (module 0.40.0, its contract §2, §3, §4.1, §6, §10.2): the hello's
// `features.wildShape`, after `effects`, by the campaign's own switch under D&D Fifth Edition; the
// fetching it needs with every other switch off, and the app's answer `wildShape: 1`; a 2024 druid's
// `wildShape` block and a shaped character's sheet, its form's, under her own id with `form`; the
// Beasts she may learn from the campaign's compendiums (`forms`), learning one (`learn`) and replacing
// one after a Long Rest; changing (`transform`) with dnd5e's own Wild Shape preset, the use spent on
// her own feature, the record on the form, her tokens on every scene, and the chat line; the module's
// temporary hit points and Circle of the Moon's armor class floor; returning (`revert`) and what comes
// back, as sums, of what she spent and gained in form, and since 0.49.0 the effects others put on the
// form kept on her and those taken off it taken off her (11e; with MIDI=1, a caster's concentration
// under Midi-QOL's own hook as each ending deletes the form); a party's Long Rest while shaped;
// changing while shaped; the endings (time, 0 hit points, Incapacitated) on the bridge alone;
// transformations made in Foundry, the deletion safety net and a player's leftover form; the refusals,
// the queue; the seat while shaped (case 10: rolls, attacks, initiative, End Turn, chat, prompts,
// charges, the cook, concentration and combats follow the form, for the character's seat, and
// favorites, effects, moves and removals wait); Manage Campaigns and the settings row; since 0.54.0
// known forms from anywhere, another compendium or a world actor, by Foundry's own gates (15b); since
// 0.59.0 a form's chat cards of her own items pointed at her own copy as the form goes, their buttons
// and the app's Damage working after the return (11g); and
// dnd5e's condition effects and a token's `level`. The real module and its language file; dnd5e's real
// dice classes for the self-test; a stand-in Foundry core and app; dnd5e's transformation ported in
// transform5e.mjs, with dnd5e 5.3.3's own Beasts. MIDI=1 adds the Midi-QOL stand-ins, midi-fake.mjs's
// workflow with midi-saves.mjs's saves, and with them case 10's Midi save and concentration card asked
// of a form, the seat's (round 0.40.0 §4.2). Timers of a second or more run a hundred times faster;
// since module 0.60.0 a case may hold the bridge's settle after a form's deletion until what it waits
// on has happened, as it happens within the settle's two seconds at the table (`holdSettle`, item 94),
// and since module 0.60.0 (item 155) a deletion by hand waits for the ending the sweep notes. Run with
// SLIM_CHECK=1 and --import ./unref-timers.mjs --import ./dnd5e-register.mjs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { settings, user, users, actors } from './stub.mjs'
import { find, openSettings, save, settingRow, tick, view, warningsOf } from './settings-app.mjs'

const MODULE = process.env.MODULE_DIR
const MIDI = Boolean(process.env.MIDI)
import { DND5E } from './paths.mjs'
const DICE = `${DND5E}/module/dice`
const ok = message => console.log('ok -', message)

// ---- Foundry ----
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
// While `settling` holds a list, a timer set for the bridge's settle after a form's deletion
// (FORM_GONE_SETTLE, or twice it) is kept there, unset, until `letSettleGo`.
let settling = null
globalThis.setTimeout = (fn, ms = 0, ...args) => {
  if (settling && [FORM_GONE_SETTLE, 2 * FORM_GONE_SETTLE].includes(ms)) {
    const kept = { fn, ms, args }
    settling.push(kept)
    return kept
  }
  return realSetTimeout(fn, ms >= 1000 ? ms / 100 : ms, ...args)
}
/**
 * Hold the bridge's settle after a form's deletion from now on: `formDeleted`'s three timers are
 * kept, not set, so that a case can let what the settle waits on happen first, however slow the
 * machine, as the settle's two seconds let it at the table. The module keeps no handle of them, so
 * nothing clears one.
 */
const holdSettle = () => { settling = [] }
/**
 * Stop holding, and set each kept timer in the order it was set, for its own length as every timer
 * here (a hundredth): resolved once each has run.
 * @returns {Promise<void>}
 */
const letSettleGo = () => {
  const kept = settling ?? []
  settling = null
  return Promise.all(kept.map(({ fn, ms, args }) => new Promise(resolve => realSetTimeout(() => { fn(...args); resolve() }, ms / 100))))
}
const realSetInterval = globalThis.setInterval
globalThis.setInterval = (fn, ...args) => ((fn?.name === 'heartbeat') ? { unref() {}, ref() {} } : realSetInterval(fn, ...args))
foundry.utils.debounce = (fn, ms) => {
  let timer
  return (...args) => { clearTimeout(timer); timer = realSetTimeout(() => fn(...args), Math.max(1, ms / 10)) }
}
const { window } = new JSDOM('', { pretendToBeVisual: true })
Object.assign(globalThis, { document: window.document, HTMLElement: window.HTMLElement })
game.documentTypes = { Actor: ['character', 'npc', 'group'], Item: ['weapon', 'equipment', 'consumable', 'feat', 'spell', 'class', 'subclass'] }

const { messages } = await import('./dice-core.mjs')
const { default: BasicDie } = await import(`${DICE}/basic-die.mjs`)
const { default: BasicRoll } = await import(`${DICE}/basic-roll.mjs`)
const { default: D20Die } = await import(`${DICE}/d20-die.mjs`)
const { default: D20Roll } = await import(`${DICE}/d20-roll.mjs`)
const { default: DamageRoll } = await import(`${DICE}/damage-roll.mjs`)
Object.assign(CONFIG.Dice, { BasicDie, BasicRoll, D20Die, D20Roll, DamageRoll })
CONFIG.Dice.terms.d = BasicDie
CONFIG.DND5E = { tools: {}, defaultAbilities: { initiative: 'dex', concentration: 'con' } }
CONFIG.specialStatusEffects = { CONCENTRATING: 'concentrating' }
globalThis.dnd5e = { settings: { rulesVersion: 'modern' } }
settings.set('messageMode', 'public')
settings.set('challengeVisibility', 'player')

// The module's own words, from its language file, as Foundry's i18n gives them.
const flat = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) => (typeof value === 'object')
  ? flat(value, `${prefix}${key}.`) : [[`${prefix}${key}`, value]])
const words = Object.fromEntries(flat(JSON.parse(readFileSync(`${MODULE}/lang/en.json`, 'utf8'))))
game.i18n.localize = key => words[key] ?? key
game.i18n.has = key => Object.hasOwn(words, key)
game.i18n.format = (key, data = {}) => (words[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(data[name] ?? ''))
foundry.applications.ux.TextEditor = { implementation: { async enrichHTML(html) { return html } } }
ui.notifications.error = () => {}
ui.notifications.info = () => {}

if (MIDI) {
  const fake = await import('./midi-fake.mjs')
  fake.installMidi()
  game.modules.set('midi-qol', { active: true, version: '13.0.60' })
  // Midi's saves on its workflow, and its concentration card, so that case 10 asks one of a form.
  globalThis.DOMParser ??= window.DOMParser
  const { Actor5e } = await import('./actor5e.mjs')
  const { Character } = await import('./dnd5e-cards.mjs')
  const saves = await import('./midi-saves.mjs')
  saves.installMidiSaves({ actorClasses: [Actor5e], concentrationClass: Character })
}

const tokenCore = await import('./token-core.mjs')
const { scene, placeToken, combatOf, faults: tokenFaults } = tokenCore
const t5 = await import('./transform5e.mjs')
const { port, installTransformCore, transformWorld, withTokenBatches, beastUuid, packs, rest, partyOf, TransformationSetting, CR_PROFILES } = t5
installTransformCore()
const { setWorldTime } = await import('./dish-core.mjs')

// ---- The world: the Gamemaster, the bridge, three players, two scenes ----
users.activeGM = user('gm', 'Gamemaster', true)
const alice = user('alice', 'Alice')
user('bob', 'Bob')
user('carol', 'Carol')
const { elowen, rowan, oak, fern, thorin, ogre } = transformWorld()
const hall = withTokenBatches(scene('hall', { active: true, name: 'The Hall' }))
const forest = withTokenBatches(scene('forest', { name: 'The Forest' }))
// The Gamemaster views the Forest, so dnd5e's own switch reaches the Forest's tokens alone.
tokenFaults.canvasScene = 'forest'
const tokenOf = (on, base, id) => {
  const token = placeToken(on, base, { id, actorLink: true })
  Object.assign(token, { bar1: { attribute: 'attributes.hp' }, displayBars: 40, disposition: 1, rotation: 0, elevation: 0, flags: {}, level: 2 })
  return token
}
const elowenHall = tokenOf(hall, elowen, 'elowenHallToken0')
const elowenForest = tokenOf(forest, elowen, 'elowenForestTkn0')
tokenOf(hall, rowan, 'rowanHallToken00')
tokenOf(hall, thorin, 'thorinHallToken0')
const fight = combatOf('fight', [{ id: 'cbElowen', actor: elowen, token: elowenHall, fields: { follows: elowenHall } }])
fight.round = 1
fight.turn = 0

// ---- The app: it says it takes Wild Shape, unless told to say otherwise ----
const app = { events: [], polls: [], waiting: new Map(), wake: null, features: new Map(), open: new Map() }
const json = body => ({ ok: true, status: 200, statusText: 'OK', headers: new Headers({ 'content-type': 'application/json' }), json: async () => body })
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body)
  const id = body.campaign?.id
  if (String(url).endsWith('/api/events')) {
    app.events.push(body)
    return ['bridge.hello', 'bridge.heartbeat'].includes(body.type)
      ? json({ features: app.features.get(id) ?? { commands: true, wildShape: 1 } })
      : { ok: true, status: 204, statusText: 'No Content', headers: new Headers() }
  }
  if (String(url).endsWith('/api/bridge/commands')) {
    app.polls.push(id)
    if (!app.waiting.get(id)?.length) {
      await new Promise(resolve => {
        const timer = realSetTimeout(resolve, 30)
        app.wake = () => { clearTimeout(timer); resolve() }
        init.signal?.addEventListener('abort', resolve, { once: true })
      })
    }
    const commands = app.waiting.get(id) ?? []
    app.waiting.set(id, [])
    return json({ commands, open: app.open.get(id) ?? [] })
  }
  throw new TypeError(`Unexpected fetch of ${url}`)
}
async function until(test, what, ms = 4000) {
  const end = Date.now() + ms
  while (!test()) {
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`)
    await new Promise(resolve => realSetTimeout(resolve, 5))
  }
}
const settle = (ms = 40) => new Promise(resolve => realSetTimeout(resolve, ms))
const sent = (type, id = 'camp-a') => app.events.filter(e => (e.type === type) && (e.campaign?.id === id))
const helloOf = (id = 'camp-a') => sent('bridge.hello', id).at(-1).data
const resultIndex = id => app.events.findIndex(e => (e.type === 'command.result') && (e.data.id === id))

let ids = 0
const BASE = { actorId: 'elowen', kind: 'wildShape', mode: 0, explicit: false, extras: [], dice: [] }
/** A Wild Shape, as the app hands it over. */
const shaping = (wildShape, fields = {}) => ({ id: `shape-${++ids}`, ...BASE, wildShape, ...fields })
const transform = (form, fields) => shaping({ op: 'transform', form }, fields)
const revert = fields => shaping({ op: 'revert' }, fields)
const learn = (uuid, replace = null, fields) => shaping({ op: 'learn', uuid, replace }, fields)
const listing = fields => shaping({ op: 'forms' }, fields)
/** Hand the module commands in one fetch; resolve once each has its result, with what was posted meanwhile. */
async function fetched(...commands) {
  const from = app.events.length
  app.waiting.set('camp-a', [...(app.waiting.get('camp-a') ?? []), ...commands])
  app.wake?.()
  await until(() => commands.every(command => resultIndex(command.id) >= 0), `the result of ${commands.map(c => c.id).join(', ')}`)
  return commands.map(command => {
    const index = resultIndex(command.id)
    return { command, result: app.events[index].data, after: app.events.slice(from, index) }
  })
}
const made = async command => (await fetched(command))[0]
const refusal = ({ result }) => [result.status, result.reason, result.error]
const DONE = { status: 'done', reason: null, error: null, rolls: [] }
const DONE_NOT_SHAPED = ['done', null, null]
/** The sheets of a character sent between a command's fetch and its result. */
const sheetsIn = ({ after }, id = 'elowen') => after.filter(e => (e.type === 'character.updated') && (e.data.character.id === id))
/** The last sheet sent of a character. */
const lastSheet = (id = 'elowen') => sent('character.updated').filter(e => e.data.character.id === id).at(-1)?.data.character.sheet
/** The uuid of a Beast of the 2024 Actors. */
const uuidOf = name => beastUuid(name)
/** A character's Wild Shape item, and its known forms' profiles. */
const WILD_SHAPE = 'phbdrdWildShape0'
const ACTIVITY = 'FsDnynyqno8XNHgf'
const shapeItem = (actor = elowen) => actor.items.get(WILD_SHAPE)
const profilesOf = (actor = elowen) => shapeItem(actor).system.activities.get(ACTIVITY).profiles
const formOf = (actor = elowen) => game.actors.find(each => (each.flags?.dnd5e?.isPolymorphed === true) && (each.flags.dnd5e.originalActor === actor.id)
  && !game.actors.some(other => (other.flags?.dnd5e?.previousActorIds ?? []).includes(each.id)))
const recordOf = form => form?.flags?.['sending-stone']?.form
const endedOf = (actor = elowen) => shapeItem(actor).flags?.['sending-stone']?.wildShape?.ended ?? null
const linesSince = mark => [...messages.values()].slice(mark).filter(m => m.flags?.['sending-stone']?.wildShape).map(m => m.content)
/** Become the Gamemaster again, or another user, as that user's client. */
const as = who => Object.defineProperty(game, 'user', { configurable: true, get: () => users.get(who) })

// ---- Start-up, as Foundry would ----
await import(`${MODULE}/scripts/module.mjs`)
await Hooks.callAll('init')
settings.set('listenerUrl', 'https://stone.example')
settings.set('campaignSecrets', { 'camp-a': 'ashlands-secret' })
const CAMPAIGN = {
  id: 'camp-a', title: 'Ashlands', characters: ['elowen', 'rowan', 'oak', 'fern', 'thorin'], groups: [],
  rolls: false, attacks: false, transfers: false, dishes: false, effects: false,
}
settings.set('campaigns', [CAMPAIGN])
await Hooks.callAll('ready')
await until(() => sent('bridge.hello').length, 'the hello')
await settle(80)
const { announce } = await import(`${MODULE}/scripts/bridge.mjs`)
const { getCampaigns } = await import(`${MODULE}/scripts/campaigns.mjs`)
const { wildShapeReader } = await import(`${MODULE}/scripts/wild-shape.mjs`)
const { diceStatus } = await import(`${MODULE}/scripts/dice-plan.mjs`)
const { campaignCharacterId, candidateActors, activeForm } = await import(`${MODULE}/scripts/characters.mjs`)
const { characterSheet } = await import(`${MODULE}/scripts/sheet.mjs`)
const { eligible, wildShapeRules } = await import(`${MODULE}/scripts/wild-shape.mjs`)
const { formBlock } = await import(`${MODULE}/scripts/sheet-wild-shape.mjs`)
const { FORM_GONE_SETTLE } = await import(`${MODULE}/scripts/constants.mjs`)
assert.equal(diceStatus.ready, true, `self-test: ${diceStatus.error}`)

/** Change the campaign, as Manage Campaigns saves it, and wait for the hello that follows. */
async function campaignAs(fields) {
  const hellos = sent('bridge.hello').length
  await game.settings.set('sending-stone', 'campaigns', getCampaigns().map(campaign => ({
    ...campaign, characters: [...campaign.characters], groups: [...campaign.groups], ...fields,
  })))
  await until(() => sent('bridge.hello').length > hellos, 'the hello after a change')
  await settle()
}
/** Send the campaign its hello, and wait for what follows it. */
async function hello() {
  const hellos = sent('bridge.hello').length
  announce({ campaignId: 'camp-a' })
  await until(() => sent('bridge.hello').length > hellos, 'the hello')
  await settle(80)
}

/* -------------------------------------------- */
/*  1. The hello                                */
/* -------------------------------------------- */

const OFF = { enabled: false, kinds: [], reason: 'off' }
const ON = { enabled: true, kinds: ['wildShape'], reason: null }
const SYSTEM = { enabled: false, kinds: [], reason: 'system' }
assert.deepEqual(helloOf().features.wildShape, OFF, 'off by default, a campaign saved without the field')
// Changed on purpose (module 0.44.0, the v0.44 plan's item 4): `features.hitPoints`, whether its players set their hit points from the app, after Wild Shape.
// Changed on purpose (module 0.50.0, item 58): `features.health`, whether its players see how hurt other creatures are, after coins.
assert.deepEqual(Object.keys(helloOf().features), ['rolls', 'transfers', 'removals', 'notes', 'companions', 'favorites', 'dishes', 'effects', 'wildShape', 'hitPoints', 'coins', 'health'])
await campaignAs({ wildShape: true })
assert.deepEqual(helloOf().features.wildShape, ON, 'a saved switch sends the hello again, on')
assert.ok(!helloOf().features.rolls.kinds.includes('wildShape') && !helloOf().features.companions.kinds.includes('wildShape'), "never among the rolls' kinds, nor a companion's")
game.system.id = 'pf2e'
await hello()
assert.deepEqual(helloOf().features.wildShape, SYSTEM, 'under another system')
game.system.id = 'dnd5e'
await campaignAs({ wildShape: false })
game.system.id = 'pf2e'
await hello()
assert.deepEqual(helloOf().features.wildShape, OFF, '"off" before "system"')
game.system.id = 'dnd5e'
await campaignAs({ wildShape: true })
assert.deepEqual(helloOf().features.wildShape, ON)
ok(`the hello's features.wildShape, last, after effects: off with the switch off, a campaign saved without it among them; "system" with it on under another system, "off" before it; on under dnd5e; a saved switch sends the hello again; never among the rolls' or a companion's kinds`)

/**
 * Round 0.42.1 §U.7.1 case 10 (11c): one of her spell slots spent from the app, for an app that takes
 * Wild Shape, is refused while she's shaped, neither her own pool nor the form's changed and nothing
 * posted; once she's back, it's spent from her own. While she's shaped, a count gone stale and a pool
 * she lacks are refused "shaped" as well, since §U.3.2 checks the form before the pool and its count
 * ("slot", "changed"). The campaign, her Wild Shape's uses, hit points and slots are left as they were.
 * @param {string} formId   The known form she takes.
 */
async function slotWhileShaped(formId) {
  await campaignAs({ rolls: true, attacks: true })
  const was = { spent: shapeItem().system.uses.spent, hp: elowen.system.attributes.hp.value, temp: elowen.system.attributes.hp.temp }
  await shapeItem().update({ 'system.uses.spent': 0 })
  const slot = (from, id = 'spell1') => ({ id: `slot-${++ids}`, actorId: 'elowen', kind: 'spellSlot', spellSlot: { op: 'spend', id, from }, mode: 0, explicit: false, extras: [], dice: [] })
  assert.equal((await made(transform(formId))).result.status, 'done')
  const form = formOf()
  const pools = () => [elowen.system.spells.spell1.value, form.system.spells?.spell1?.value]
  const before = pools()
  const mark = messages.size
  const shaped = await made(slot(elowen.system.spells.spell1.value))
  assert.deepEqual(refusal(shaped), ['failed', 'shaped', null])
  const stale = await made(slot(elowen.system.spells.spell1.value + 1))
  assert.deepEqual(refusal(stale), ['failed', 'shaped', null], 'a count it isn\'t: "shaped" before "changed"')
  const lacking = await made(slot(0, 'spell9'))
  assert.deepEqual(refusal(lacking), ['failed', 'shaped', null], 'a pool she lacks: "shaped" before "slot"')
  assert.deepEqual([pools(), messages.size], [before, mark], "neither her pool nor the form's changed, and nothing posted")
  assert.equal((await made(revert())).result.status, 'done')
  const left = elowen.system.spells.spell1.value
  const back = await made(slot(left))
  assert.deepEqual([back.result.status, elowen.system.spells.spell1.value, messages.get(back.result.messageId)?.content],
    ['done', left - 1, '<p>Spends a spell slot · spell1</p>'], 'spent from her own once she is back')
  await elowen.update({ 'system.spells.spell1.value': left, 'system.attributes.hp.value': was.hp, 'system.attributes.hp.temp': was.temp })
  await shapeItem().update({ 'system.uses.spent': was.spent })
  await campaignAs({ rolls: false, attacks: false })
}

/**
 * Round 0.42.1 §P.6.1 (11d), after 0.42.1's spell slot: one of her spells prepared from the app is
 * refused while she's shaped, neither her spell nor a copy her form holds changed and nothing posted;
 * once she's back, her own is prepared. While she's shaped, a spell she lacks, her quarterstaff and a
 * spell she doesn't prepare are refused "shaped" as well, since §P.2.2 checks the form before the spell
 * ("gone") and whether it prepares ("prepare"). Her Moonbeam is made one she prepares, unprepared, for
 * the case: `method` "spell" and `canPrepare` as dnd5e's getter gives it, then put back as it was. The
 * campaign, her Wild Shape's uses and hit points are left as they were.
 * @param {string} formId   The known form she takes.
 */
async function prepareWhileShaped(formId) {
  await campaignAs({ rolls: true, attacks: true })
  const was = { spent: shapeItem().system.uses.spent, hp: elowen.system.attributes.hp.value, temp: elowen.system.attributes.hp.temp }
  await shapeItem().update({ 'system.uses.spent': 0 })
  const moonbeam = () => elowen.items.get('elowenMoonbeam00')
  await moonbeam().update({ 'system.method': 'spell', 'system.canPrepare': true, 'system.prepared': 0 })
  const preparing = (id = 'elowenMoonbeam00') => ({ id: `prepare-${++ids}`, actorId: 'elowen', kind: 'prepare', prepare: { op: 'prepare', id }, mode: 0, explicit: false, extras: [], dice: [] })
  assert.equal((await made(transform(formId))).result.status, 'done')
  const form = formOf()
  const states = () => [moonbeam().system.prepared, form.items.find(item => item.name === 'Moonbeam')?.system.prepared ?? null]
  const before = states()
  const mark = messages.size
  const shaped = await made(preparing())
  assert.deepEqual(refusal(shaped), ['failed', 'shaped', null])
  for (const [id, why] of [['nope', 'a spell she lacks: "shaped" before "gone"'], ['elowenStaff00000', 'her quarterstaff, no spell: "shaped" before "gone"']]) {
    assert.deepEqual(refusal(await made(preparing(id))), ['failed', 'shaped', null], why)
  }
  // Her Moonbeam, for a moment one whose casting doesn't prepare.
  await moonbeam().update({ 'system.canPrepare': false })
  assert.deepEqual(refusal(await made(preparing())), ['failed', 'shaped', null], 'a spell she doesn\'t prepare: "shaped" before "prepare"')
  await moonbeam().update({ 'system.canPrepare': true })
  assert.deepEqual([states(), messages.size], [before, mark], "neither her spell nor the form's copy changed, and nothing posted")
  assert.equal((await made(revert())).result.status, 'done')
  const returned = messages.size
  const back = await made(preparing())
  assert.deepEqual([back.result.status, back.result.messageId, moonbeam().system.prepared, messages.size], ['done', null, 1, returned], 'her own prepared once she is back, nothing posted')
  await moonbeam().update({ 'system.method': undefined, 'system.canPrepare': undefined, 'system.prepared': undefined })
  await elowen.update({ 'system.attributes.hp.value': was.hp, 'system.attributes.hp.temp': was.temp })
  await shapeItem().update({ 'system.uses.spent': was.spent })
  await campaignAs({ rolls: false, attacks: false })
}

/**
 * Module 0.44.0 (the v0.44 plan's item 4, 13b): hit points set from the app while she's shaped, for an
 * app that takes Wild Shape and hit points, are set on her form, the sheet she's sent, her own actor
 * untouched until the return carries them back; one from a number the form no longer has is refused
 * "changed"; and the form set to 0 ends her Wild Shape at 0 hit points, with its line, once the setting
 * is done, never before its result; held after its write, the form at 0, it isn't ended until the
 * setting is done, by her queue alone. She starts at her maximum, and her Wild Shape's uses and hit
 * points are put back as they were.
 * @param {string} formId   The known form she takes.
 */
async function hitPointsWhileShaped(formId) {
  app.features.set('camp-a', { commands: true, wildShape: 1, hitPoints: 1 })
  await hello()
  const was = { spent: shapeItem().system.uses.spent, hp: elowen.system.attributes.hp.value, temp: elowen.system.attributes.hp.temp }
  await shapeItem().update({ 'system.uses.spent': 0 })
  await elowen.update({ 'system.attributes.hp.value': elowen.system.attributes.hp.max, 'system.attributes.hp.temp': 0 })
  const setting = (to, from) => ({ id: `hp-${++ids}`, actorId: 'elowen', kind: 'hitPoints', hitPoints: { op: 'set', ...to, from }, mode: 0, explicit: false, extras: [], dice: [] })
  assert.equal((await made(transform(formId))).result.status, 'done')
  const form = formOf()
  const own = elowen.system.attributes.hp.value
  const shown = form.system.attributes.hp.value
  let it = await made(setting({ value: shown - 4 }, { value: shown }))
  assert.deepEqual([it.result.status, it.result.hitPoints.value, form.system.attributes.hp.value, elowen.system.attributes.hp.value],
    ['done', shown - 4, shown - 4, own], 'set on her form, her own actor untouched')
  assert.deepEqual([sheetsIn(it).at(-1)?.data.character.sheet.hp.value, Boolean(sheetsIn(it).at(-1)?.data.character.sheet.form)], [shown - 4, true],
    "the form's sheet, under her id, ahead of the result")
  assert.deepEqual(refusal(await made(setting({ value: 1 }, { value: shown }))), ['failed', 'changed', null], "from a number the form hasn't now")
  assert.equal((await made(revert())).result.status, 'done')
  assert.equal(elowen.system.attributes.hp.value, shown - 4, 'carried back on the return')
  // At 0, once the setting is done.
  assert.equal((await made(transform(formId))).result.status, 'done')
  const second = formOf()
  const mark = messages.size
  let told = null
  const returning = Hooks.on('dnd5e.revertOriginalForm', () => { told ??= resultIndex(command.id) })
  const command = setting({ value: 0 }, { value: second.system.attributes.hp.value })
  it = await made(command)
  assert.deepEqual([it.result.status, it.result.hitPoints.value], ['done', 0])
  await until(() => !game.actors.get(second.id), 'the 0 hit points ending')
  await settle(80)
  Hooks.off('dnd5e.revertOriginalForm', returning)
  assert.ok(told >= 0, 'ended once the setting was told, never before')
  assert.deepEqual([endedOf().why, linesSince(mark)], ['hp', ["<p>Elowen's Wild Shape ends at 0 hit points.</p>"]], 'ended at 0 hit points, with its line')
  // Held after the write, its form at 0: her queue, not the next tick, keeps the ending back. A
  // setting on a queue of its own would end her form here, with the setting still on its way.
  await elowen.update({ 'system.attributes.hp.value': elowen.system.attributes.hp.max })
  await shapeItem().update({ 'system.uses.spent': 0 })
  assert.equal((await made(transform(formId))).result.status, 'done')
  const third = formOf()
  let release
  const gate = new Promise(resolve => { release = resolve })
  let held = false
  const holding = Hooks.on('updateActor', async actor => {
    if ((actor.id !== third.id) || held) return
    held = true
    await gate
  })
  const heldSetting = setting({ value: 0 }, { value: third.system.attributes.hp.value })
  app.waiting.set('camp-a', [heldSetting])
  app.wake?.()
  await until(() => held, 'the setting held after its write')
  await settle(120)
  assert.deepEqual([third.system.attributes.hp.value, Boolean(game.actors.get(third.id)), resultIndex(heldSetting.id)], [0, true, -1],
    'at 0 while her setting is on its way: not ended, nothing told')
  release()
  Hooks.off('updateActor', holding)
  await until(() => resultIndex(heldSetting.id) >= 0, 'the held setting told')
  await until(() => !game.actors.get(third.id), 'ended once the held setting is done')
  assert.equal(endedOf().why, 'hp', 'at 0 hit points')
  await elowen.update({ 'system.attributes.hp.value': was.hp, 'system.attributes.hp.temp': was.temp })
  await shapeItem().update({ 'system.uses.spent': was.spent })
  app.features.delete('camp-a')
  await hello()
}

/**
 * An effect another put on a form (module 0.49.0, item 29): a concentration of Rowan's, Bob's, and
 * the effect it keeps up, made on the form as dnd5e 5 applies one (its `origin` and
 * `flags.dnd5e.dependentOn` the concentration, a duration with rounds gone, a change, Midi-QOL's and
 * DAE's flags). `gone()` takes both away again, wherever the effect is by then.
 * @param {object} form   The form it is put on.
 * @param {string} tag    Two characters that make its ids its own.
 * @param {object} [fields]   Over the effect's data.
 * @returns {Promise<{id: string, conc: object, data: object, gone: () => Promise<void>}>}
 */
async function gainedOn(form, tag, fields = {}) {
  const { PlainEffect, concentrateOn } = await import('./effects-core.mjs')
  const conc = concentrateOn(rowan, new PlainEffect(rowan, {
    _id: `rowanConc${tag}`.padEnd(16, '0'), name: 'Concentrating: Shield of Faith', origin: 'Actor.rowan.Item.rowanBless000000', disabled: false,
    duration: { value: 10, units: 'minutes', expiry: null, seconds: 600, remaining: 600 }, type: 'condition',
  }))
  const data = {
    _id: `sofOnForm${tag}`.padEnd(16, '0'), name: 'Shield of Faith', img: 'icons/magic/defensive/shield-barrier-glowing-triangle-blue.webp', disabled: false,
    origin: conc.uuid, start: { time: game.time.worldTime - 42, combat: null, combatant: null, initiative: null, round: 3, turn: 1 },
    duration: { value: 100, units: 'rounds', expiry: null, rounds: 100, remaining: 93 },
    changes: [{ key: 'system.attributes.ac.bonus', mode: 2, value: '2' }],
    flags: { dnd5e: { dependentOn: conc.uuid, spellLevel: 1 }, 'midi-qol': { castData: { baseLevel: 1, castLevel: 1 } }, dae: { stackable: 'noneName' } },
    ...fields,
  }
  await form.createEmbeddedDocuments('ActiveEffect', [data], { keepId: true })
  const gone = async () => {
    for (const actor of game.actors.values()) for (const effect of [...(actor.effects ?? [])]) if (effect.id === data._id) await effect.delete()
    const at = rowan.effects.indexOf(conc)
    if (at >= 0) rowan.effects.splice(at, 1)
  }
  return { id: data._id, conc, data, gone }
}

/**
 * What of her effects had been sent for creation as dnd5e's own hook of a return came back (module
 * 0.49.0): the ids of each such batch. dnd5e goes from that hook to its deletion of the form with one
 * token write between at most, and with nothing between where the canvas isn't ready (D5
 * documents/actor/actor.mjs:3155, :3213-3237; D6 :3233, :3291-3316), so on a return made in Foundry
 * the kept effects' creation has to be sent from inside the hook, with nothing awaited first. Read by
 * a listener put on after the module's own: Hooks.callAll runs it in the same turn, once the module's
 * has returned. Since module 0.58.0, with `updates`, the ids of the effects written by then too
 * (effects-core.mjs's `writes` of op "update"), as what a concentration begun in form keeps up is
 * tied to her copy: `{created, updated}`.
 * @param {() => Promise<unknown>} returning   Makes the return, and waits for it.
 * @param {{updates?: boolean}} [options]
 * @returns {Promise<string[][]|{created: string[][]|null, updated: string[]|null}|null>}   Null where
 *                                                                                     dnd5e's hook never fired.
 */
async function sentInHook(returning, { updates = false } = {}) {
  const { writes: effectWrites } = await import('./effects-core.mjs')
  const mark = port.effectWrites.length
  const updateMark = effectWrites.length
  let sent = null
  let updated = null
  const listener = Hooks.on('dnd5e.revertOriginalForm', () => {
    sent ??= port.effectWrites.slice(mark).filter(write => (write.actor === 'elowen') && (write.op === 'create')).map(write => write.data.map(each => each._id))
    updated ??= effectWrites.slice(updateMark).filter(write => write.op === 'update').map(write => write.id)
  })
  try {
    await returning()
  } finally {
    Hooks.off('dnd5e.revertOriginalForm', listener)
  }
  return updates ? { created: sent, updated } : sent
}

/**
 * Module 0.49.0 (item 29): effects carried back from Wild Shape. Those others put on the form are kept
 * on her, with their ids, time left and tie to the caster's concentration; those of hers taken off the
 * form, or run out on it, are taken off her; never a status effect's own or the form's own doing, but
 * since module 0.58.0 a concentration begun in form on a spell of hers, and what it keeps up (11f); one
 * bad effect never costs the rest, be it one that can't be made or one that can't be read; a return
 * refused leaves nothing of them on her, and one that fails never leaves her marked as ending; dnd5e's
 * rider conditions never come back with a copy; on a return made in Foundry their creation is sent from
 * inside dnd5e's own hook (`sentInHook`), and the bridge's sweep after it is never run on a character
 * deleted meanwhile; and dnd5e's `system.origin`; with MIDI=1, a caster's concentration under
 * Midi-QOL's own hook as each kind of ending deletes the form. Her Wild Shape's uses, hit points,
 * effects, Rowan's concentrations, the pack's Wolf, the faults and the status effects are left as they
 * were.
 * @param {string} formId   The known form she takes, the Wolf.
 */
async function effectsCarriedBack(formId) {
  const { PlainEffect, concentrateOn, writes: fxWrites, faults: fxFaults } = await import('./effects-core.mjs')
  const { snapshot, carryBack, endWildShape, leftover } = await import(`${MODULE}/scripts/wild-shape.mjs`)
  const staticID = id => dnd5e.utils.staticID(`dnd5e${id}`)
  const [BLINDED, POISONED, EXHAUSTION, ENCUMBERED, BLOODIED] = ['blinded', 'poisoned', 'exhaustion', 'encumbered', 'bloodied'].map(staticID)
  const OWN = { sendingStone: 'wildShape' }
  const hers = id => elowen.effects.get(id)
  const count = id => elowen.effects.filter(effect => effect.id === id).length
  const put = (actor, data) => { const effect = new PlainEffect(actor, { disabled: false, ...data }); actor.effects.push(effect); return effect }
  const clear = async (...ids) => { for (const id of ids) if (hers(id)) await hers(id).delete() }
  const onForm = (form, ...list) => form.createEmbeddedDocuments('ActiveEffect', list.map(data => ({ disabled: false, ...data })), { keepId: true })
  const elowenWrites = from => port.effectWrites.slice(from).filter(write => write.actor === 'elowen')
  const shapeAs = async () => {
    await shapeItem().update({ 'system.uses.spent': 0 })
    await elowen.update({ 'system.attributes.hp.value': elowen.system.attributes.hp.max, 'system.attributes.hp.temp': 0 })
    const changed = await made(transform(formId))
    assert.equal(changed.result.status, 'done', JSON.stringify(changed.result))
    return formOf()
  }
  const back = async () => {
    const returned = await made(revert())
    assert.equal(returned.result.status, 'done', JSON.stringify(returned.result))
    return returned
  }
  const rowsOf = sheet => sheet.effects.flatMap(section => section.effects)
  const rounds = (n, left = n) => ({ value: n, units: 'rounds', expiry: null, rounds: n, remaining: left })
  const ROWAN_BLESS = 'Actor.rowan.Item.rowanBless000000'
  const LUCKY_ID = 'elowenLucky00000'
  const luckySpent = actor => actor.items.get(LUCKY_ID).system.uses.spent
  const luckyWas = luckySpent(elowen)
  // dnd5e's own fixed ids and its Encumbered, a status effect of its encumbrance (D5 dnd5e.mjs:437-439,
  // documents/active-effect.mjs:32-36): Bloodied is in no list of status effects.
  const statusList = Array.isArray(CONFIG.statusEffects)
  const encumbered = { id: 'encumbered', _id: ENCUMBERED, name: 'Encumbered', hud: false }
  if (statusList) CONFIG.statusEffects.push(encumbered)
  else CONFIG.statusEffects.encumbered = encumbered
  const effectConfig = CONFIG.ActiveEffect
  CONFIG.ActiveEffect = { ...(effectConfig ?? {}), documentClass: { ID: { BLOODIED, ENCUMBERED, EXHAUSTION } } }
  const errors = []
  const realError = console.error
  console.error = (...args) => { errors.push(args) }
  const wolfSource = packs.get('dnd5e.actors24').sources.get(uuidOf('Wolf').split('.').at(-1))
  try {
    // 1. Gained, by kind: tied to a caster's concentration; a potion's, its item used up; one made on the
    // form's own sheet; one with no origin, turned off.
    let wolf = await shapeAs()
    const sof = await gainedOn(wolf, 'c1')
    const POTION = 'potionOnWolf0000'
    const BOON = 'boonOnWolf000000'
    const HEX = 'hexOnWolf0000000'
    const potionEffect = 'Actor.thorin.Item.potionHeroism000.ActiveEffect.heroismEffect000'
    await onForm(wolf,
      { _id: POTION, name: 'Potion of Heroism', origin: potionEffect, duration: { value: 1, units: 'hours', expiry: null, seconds: 3600, remaining: 3000 }, flags: { dnd5e: { dependentOn: potionEffect } } },
      { _id: BOON, name: 'Blessing of the Grove', origin: wolf.uuid },
      { _id: HEX, name: 'Hex of Weariness', disabled: true })
    const FOUR = [sof.id, POTION, BOON, HEX]
    const asOnForm = Object.fromEntries(FOUR.map(id => [id, wolf.effects.get(id).toObject()]))
    let mark = port.effectWrites.length
    let atDelete = null
    const onGone = Hooks.on('deleteActor', actor => { if (actor.id === wolf.id) atDelete = elowenWrites(mark).length })
    let it = await back()
    Hooks.off('deleteActor', onGone)
    assert.deepEqual(FOUR.map(id => count(id)), [1, 1, 1, 1], 'all four on her, each once, with its id')
    assert.deepEqual(FOUR.map(id => hers(id).toObject()), [asOnForm[sof.id], asOnForm[POTION], { ...asOnForm[BOON], origin: 'Actor.elowen' }, asOnForm[HEX]],
      "each as it was on the form: origin, start, duration, changes and every flag; the one made on the form's sheet with her as its origin")
    assert.deepEqual(elowenWrites(mark).map(write => [write.op, write.data.map(each => [each._id, each.disabled]), write.options]), [
      ['create', FOUR.map(id => [id, true]), { keepId: true, ...OWN }],
      ['update', [sof.id, POTION, BOON].map(id => [id, false]), OWN],
    ], 'two writes: one create of four, each turned off, with their ids kept; one turning on the three that were on; no third')
    assert.equal(atDelete, 2, 'both before dnd5e deletes the form')
    const backRows = rowsOf(sheetsIn(it).at(-1).data.character.sheet)
    assert.deepEqual([backRows.find(row => row.id === sof.id)?.ops, backRows.find(row => row.id === BOON)?.ops], [['disable', 'delete'], []],
      "on her sheet before the result: Rowan's Shield of Faith hers to turn off or delete, the one made on the sheet the Gamemaster's")
    // 7. Again: a second return, and a second pass of the carry-back, as another client's would be.
    mark = port.effectWrites.length
    it = await made(revert())
    assert.deepEqual([it.result.status, it.result.wildShape, elowenWrites(mark)], ['done', { op: 'revert', form: null }, []], 'again: done, nothing created')
    // 2. The tie: it ends with the caster's concentration.
    assert.ok(sof.conc.getDependents().includes(hers(sof.id)), "her copy among what Rowan's concentration keeps up")
    await rowan.endConcentration(sof.conc)
    assert.deepEqual([count(sof.id), count(POTION)], [0, 1], 'Rowan ends his concentration: Shield of Faith leaves her, the rest stays')
    await clear(POTION, BOON, HEX)

    // 3. Never carried.
    wolfSource.effects.push({ _id: 'wolfKeenSenses00', name: 'Keen Hearing and Smell', disabled: false })
    wolf = await shapeAs()
    wolfSource.effects.length = 0
    assert.deepEqual(recordOf(wolf).baseline.formEffects, ['wolfKeenSenses00'], "the record's formEffects: the creature's own actor effect")
    const inForm = `${wolf.uuid}.ActiveEffect.wolfConcInForm00`
    const NEVER = {
      expiredOnWolf000: { name: 'Guiding Bolt (Glimmer)', origin: ROWAN_BLESS, duration: { ...rounds(1, 0), expired: true } },
      wolfBiteEffect00: { name: 'Bite (Bleeding)', origin: `${wolf.uuid}.Item.mmBite0000000000` },
      luckyOnWolf00000: { name: 'Lucky', origin: `${wolf.uuid}.Item.elowenLucky00000` },
      relativeOnWolf00: { name: 'Pack Tactics', origin: '.Item.mmPackTactics000.Activity.packTactics00000' },
      // Changed on purpose (module 0.58.0, item 76): a bare id to depend on that names a concentration
      // which isn't hers, the one on the Wolf's Bite, where the bare tie below names hers and comes back.
      bareOtherOnWolf0: { name: 'Faerie Fire (Lingering)', origin: ROWAN_BLESS, flags: { dnd5e: { dependentOn: 'wolfConcOther000' } } },
      wolfConcOther000: { name: 'Concentrating: Guidance', statuses: ['concentrating'], origin: 'Actor.elowen.Item.elowenMoonbeam00', flags: { dnd5e: { item: { type: 'weapon', id: 'mmBite0000000000' } } } },
      [BLOODIED]: { name: 'Bloodied', statuses: ['bloodied'] },
    }
    // Changed on purpose (module 0.58.0, item 76): a concentration begun in form on her Moonbeam, and
    // what depends on it by its origin, by its dependentOn alone and by a bare id, come back with her.
    const BEGUN = {
      bareTieOnWolf000: { name: 'Faerie Fire', origin: ROWAN_BLESS, flags: { dnd5e: { dependentOn: 'wolfConcInForm00' } } },
      wolfConcInForm00: { name: 'Concentrating: Moonbeam', statuses: ['concentrating'], origin: `${wolf.uuid}.Item.elowenMoonbeam00`,
        flags: { dnd5e: { item: { type: 'spell', id: 'elowenMoonbeam00', uuid: `${wolf.uuid}.Item.elowenMoonbeam00` } } } },
      moonlitOnWolf000: { name: 'Moonbeam (Glow)', origin: inForm, flags: { dnd5e: { dependentOn: inForm } } },
      tiedInFormOnWolf: { name: 'Faerie Fire (Outline)', origin: ROWAN_BLESS, flags: { dnd5e: { dependentOn: inForm } } },
    }
    await onForm(wolf, ...Object.entries({ ...NEVER, ...BEGUN }).map(([_id, data]) => ({ _id, ...data })))
    // And one whose time has run out though nothing has marked it so yet: its duration says so only
    // once brought up to date, as core's updateDuration does, which the carry-back asks of it first.
    const STALE = 'staleOnWolf00000'
    await onForm(wolf, { _id: STALE, name: 'Guiding Bolt (Fading)', origin: ROWAN_BLESS, duration: rounds(1, 0) })
    wolf.effects.get(STALE).updateDuration = function () { this.duration.expired = true }
    assert.equal(wolf.effects.get(STALE).duration.expired, false, 'not marked run out yet')
    await wolf.toggleStatusEffect('blinded', { active: true })
    mark = port.effectWrites.length
    await back()
    assert.deepEqual([...Object.keys(NEVER), STALE, 'wolfKeenSenses00'].filter(id => hers(id)), [],
      "never on her: one run out, the form's own item's, its copy of her Lucky's, a relative origin, a bare id to depend on a concentration not hers, a concentration on the Wolf's own Bite, of any origin, Bloodied, one found run out once its duration is brought up to date, the creature's own")
    const herConc = `${elowen.uuid}.ActiveEffect.wolfConcInForm00`
    assert.deepEqual(Object.keys(BEGUN).map(id => [id, count(id), hers(id)?.flags.dnd5e.dependentOn ?? null]),
      [['bareTieOnWolf000', 1, 'wolfConcInForm00'], ['wolfConcInForm00', 1, null], ['moonlitOnWolf000', 1, herConc], ['tiedInFormOnWolf', 1, herConc]],
      'since 0.58.0, a concentration begun in form on her Moonbeam on her, and what depends on it tied to hers, the bare tie kept bare, naming hers on her')
    assert.deepEqual(elowenWrites(mark).filter(write => (write.op === 'create') && write.options.sendingStone).flatMap(write => write.data.map(each => each._id)).sort(), Object.keys(BEGUN).sort(),
      "the module's own creation of her effects: only those four")
    // The bare tie ends with it here because effects-core.mjs's registry names a bare id on the
    // dependent's own actor; dnd5e's names one only among an item's effects (D5 and D6
    // module/registry.mjs, #resolveDependentID), which a world actor's own effect never is.
    await elowen.endConcentration('wolfConcInForm00')
    assert.deepEqual(Object.keys(BEGUN).map(id => count(id)), [0, 0, 0, 0], 'ending it ends what depends on it, the bare tie too')
    assert.equal(count(BLINDED), 1, 'Blinded, gained in form, one effect on her, by the condition path')
    await elowen.toggleStatusEffect('blinded', { active: false })

    // 3b. The tie, where the concentration is an unlinked creature's, its uuid beginning with its scene
    // and token: one that is there no longer is not carried, as it ended with its concentration; one
    // whose tie can't be read at all is taken as still tied, carried, and left by the bridge's sweep.
    wolf = await shapeAs()
    const GONE_TIE = 'Scene.hall.Token.cultistToken0000.Actor.cultist000000000.ActiveEffect.cultistConc00000'
    const UNREAD_TIE = 'Scene.hall.Token.acolyteToken0000.Actor.acolyte000000000.ActiveEffect.acolyteConc00000'
    const [BANE, SANCTUARY] = ['baneOnWolf000000', 'sanctuaryOnWolf0']
    await onForm(wolf,
      { _id: BANE, name: 'Bane', origin: ROWAN_BLESS, flags: { dnd5e: { dependentOn: GONE_TIE } } },
      { _id: SANCTUARY, name: 'Sanctuary', origin: ROWAN_BLESS, flags: { dnd5e: { dependentOn: UNREAD_TIE } } })
    const readSync = globalThis.fromUuidSync
    globalThis.fromUuidSync = (uuid, options) => {
      if (uuid === UNREAD_TIE) throw new Error('This document cannot be read')
      return readSync(uuid, options)
    }
    try {
      await back()
      await settle(120)
    } finally {
      globalThis.fromUuidSync = readSync
    }
    assert.deepEqual([count(BANE), count(SANCTUARY)], [0, 1], "one tied to an unlinked creature's concentration that is gone, not carried; one whose tie can't be read, carried and still hers once the deletion has settled")
    await clear(SANCTUARY)

    // 4. Taken off: one deleted on the form, one run out on it; one still on it is left alone.
    const [GUIDANCE, RESISTANCE, AID] = ['guidanceOnElow00', 'resistOnElowen00', 'aidOnElowen00000']
    put(elowen, { _id: GUIDANCE, name: 'Guidance', origin: ROWAN_BLESS, duration: rounds(10, 9) })
    put(elowen, { _id: RESISTANCE, name: 'Resistance', origin: ROWAN_BLESS, duration: rounds(10, 1) })
    put(elowen, { _id: AID, name: 'Aid', origin: ROWAN_BLESS, duration: { value: 8, units: 'hours', expiry: null, seconds: 28800, remaining: 20000 } })
    wolf = await shapeAs()
    assert.ok([GUIDANCE, RESISTANCE, AID].every(id => wolf.effects.get(id) && recordOf(wolf).baseline.effects.includes(id)), 'all three on the form, hers going in')
    await wolf.effects.get(GUIDANCE).delete()
    await wolf.effects.get(RESISTANCE).update({ 'duration.expired': true })
    mark = port.effectWrites.length
    let fxMark = fxWrites.length
    await back()
    assert.deepEqual([count(GUIDANCE), count(RESISTANCE), count(AID)], [0, 0, 1], 'Guidance, deleted on the form, and Resistance, run out on it, gone from her; Aid, still on it, hers')
    assert.deepEqual(elowenWrites(mark).map(write => [write.op, write.data]), [['delete', [GUIDANCE]], ['delete', [RESISTANCE]]], 'two deletes, and nothing else written of her effects')
    assert.deepEqual(fxWrites.slice(fxMark).filter(write => [GUIDANCE, RESISTANCE, AID].includes(write.id) && (write.op === 'delete')).map(write => [write.id, write.options]),
      [[GUIDANCE, OWN], [RESISTANCE, OWN]], "each the module's own write; Aid not written")
    await clear(AID)

    // 4b. One of hers deleted from her own actor meanwhile, as on her own sheet, and still on the form:
    // the form was made with it, so it is never read as gained and put back on her.
    put(elowen, { _id: AID, name: 'Aid', origin: ROWAN_BLESS, duration: { value: 8, units: 'hours', expiry: null, seconds: 28800, remaining: 20000 } })
    wolf = await shapeAs()
    await hers(AID).delete()
    assert.deepEqual([Boolean(wolf.effects.get(AID)), count(AID)], [true, 0], 'Aid on the form still, hers gone')
    mark = port.effectWrites.length
    await back()
    assert.deepEqual([count(AID), elowenWrites(mark)], [0, []], 'deleted from her own actor meanwhile: not put back on her, nothing written')

    // 4c. One taken off that can't be deleted from her never stops the next: each on its own.
    put(elowen, { _id: GUIDANCE, name: 'Guidance', origin: ROWAN_BLESS, duration: rounds(10, 9) })
    put(elowen, { _id: RESISTANCE, name: 'Resistance', origin: ROWAN_BLESS, duration: rounds(10, 9) })
    wolf = await shapeAs()
    assert.deepEqual(recordOf(wolf).baseline.effects.filter(id => [GUIDANCE, RESISTANCE].includes(id)), [GUIDANCE, RESISTANCE], 'both hers going in, Guidance first')
    await wolf.effects.get(GUIDANCE).delete()
    await wolf.effects.get(RESISTANCE).delete()
    await wolf.update({ 'system.attributes.hp.value': 30 })
    fxFaults.throwOn.set(GUIDANCE, 'before')
    errors.length = 0
    it = await made(revert())
    fxFaults.throwOn.delete(GUIDANCE)
    assert.deepEqual([it.result.status, count(GUIDANCE), count(RESISTANCE)], ['done', 1, 0], "Guidance, which can't be deleted, still hers; Resistance, after it, gone all the same")
    assert.deepEqual(errors.map(args => String(args[0])), ['sending-stone | Could not take Guidance off Elowen'], 'one failure logged, by name')
    assert.deepEqual([elowenHall.actorId, elowenForest.actorId, elowen.system.attributes.hp.value, endedOf()?.why, formOf()], ['elowen', 'elowen', 30, 'app', undefined],
      'and the rest of the return went on: her tokens hers, her hit points the form\'s, the ending noted')
    await clear(GUIDANCE)
    errors.length = 0

    // 4d. One of hers that had already run out before she shaped, as dnd5e 5.3.3 leaves an expired
    // effect on a character: nothing happened to it in form, so it stays as it was; one beside it
    // that ran out in form is taken off her.
    const MARK = 'markOfGroveOnElo'
    put(elowen, { _id: MARK, name: 'Mark of the Grove', origin: ROWAN_BLESS, duration: { ...rounds(10, 0), expired: true } })
    put(elowen, { _id: RESISTANCE, name: 'Resistance', origin: ROWAN_BLESS, duration: rounds(10, 1) })
    wolf = await shapeAs()
    assert.deepEqual([recordOf(wolf).baseline.expired, [MARK, RESISTANCE].map(id => wolf.effects.get(id)?.duration.expired)], [[MARK], [true, false]],
      "both on the form, the first run out already, as the record's expired says")
    await wolf.effects.get(RESISTANCE).update({ 'duration.expired': true })
    mark = port.effectWrites.length
    await back()
    assert.deepEqual([count(MARK), count(RESISTANCE), elowenWrites(mark).map(write => [write.op, write.data])], [1, 0, [['delete', [RESISTANCE]]]],
      'the one run out before she shaped still hers, not written; the one that ran out in form gone')
    await clear(MARK)

    // 4e. A condition or a concentration of hers that has only run out on the form is left: those two
    // are taken off only where they are gone from it, as before 0.49.0.
    const STONE_CONC = 'stoneskinConc000'
    await elowen.toggleStatusEffect('poisoned', { active: true })
    concentrateOn(elowen, put(elowen, { _id: STONE_CONC, name: 'Concentrating: Stoneskin', origin: 'Actor.elowen.Item.elowenMoonbeam00', duration: rounds(100, 1) }))
    wolf = await shapeAs()
    assert.deepEqual(recordOf(wolf).baseline.effects.filter(id => [POISONED, STONE_CONC].includes(id)).sort(), [POISONED, STONE_CONC].sort(), 'her Poisoned and her concentration both hers going in')
    await wolf.effects.get(POISONED).update({ 'duration.expired': true })
    await wolf.effects.get(STONE_CONC).update({ 'duration.expired': true })
    const endedBefore4e = elowen.ended.length
    mark = port.effectWrites.length
    await back()
    assert.deepEqual([count(POISONED), count(STONE_CONC), elowen.ended.length - endedBefore4e, elowenWrites(mark)], [1, 1, 0, []],
      'her Poisoned and her concentration, only run out on the form, both still hers: nothing written, no concentration ended')
    await elowen.toggleStatusEffect('poisoned', { active: false })
    await clear(STONE_CONC)

    // 5. dnd5e's own: Encumbered and Exhaustion are never deleted from her; exhaustion is counted.
    put(elowen, { _id: ENCUMBERED, name: 'Encumbered', statuses: ['encumbered'] })
    put(elowen, { _id: EXHAUSTION, name: 'Exhaustion', statuses: ['exhaustion'], type: 'condition' })
    await elowen.update({ 'system.attributes.exhaustion': 1 })
    wolf = await shapeAs()
    assert.ok(wolf.effects.get(ENCUMBERED) && wolf.effects.get(EXHAUSTION) && (wolf.system.attributes.exhaustion === 1), 'both on the form, exhaustion 1')
    await wolf.effects.get(ENCUMBERED).delete()
    await wolf.update({ 'system.attributes.exhaustion': 0 })
    await wolf.effects.get(EXHAUSTION).delete()
    mark = port.effectWrites.length
    errors.length = 0
    await back()
    assert.deepEqual([count(ENCUMBERED), count(EXHAUSTION), elowen.system.attributes.exhaustion, elowenWrites(mark), errors], [1, 1, 0, [], []],
      "her Encumbered, deleted on the form as dnd5e does a wolf's, still hers; exhaustion cured in form 0 by the sum, its effect not deleted by the module; nothing logged")
    await clear(ENCUMBERED, EXHAUSTION)

    // 5a. Since module 0.65.0, on a druid who keeps her exhaustion as dnd5e 6 does, twice: the level is
    // the condition's (D6 data/actor/templates/attributes.mjs:454-456), a number stored beside it follows
    // (D6 documents/actor/actor.mjs:3485-3561, :3688-3693; data/active-effect/condition.mjs:139-164), and
    // a right click on the condition changes the first alone. Both are the same once she's back, so that
    // the next long rest, which writes the level less one (D6 documents/actor/actor.mjs:2424-2428), takes
    // one off.
    class KeptTwice {
      name = 'Elowen'
      items = new Map()
      effects = new Map()
      constructor(level, stored) { this.stored = stored; if (level) this.effects.set(EXHAUSTION, { id: EXHAUSTION, level, statuses: new Set(['exhaustion']) }) }
      get level() { return this.effects.get(EXHAUSTION)?.level ?? 0 }
      get system() { return { attributes: { exhaustion: this.level, death: {}, inspiration: false } } }
      get _source() { return { system: { attributes: { exhaustion: this.stored } } } }
      async update({ 'system.attributes.exhaustion': number }) {
        if ((number === undefined) || (number === this.stored)) return
        const by = number - this.level
        this.stored = number
        if (by) await this.toggleStatusEffect('exhaustion', { levels: by })
      }
      async toggleStatusEffect(id, { levels = 1 } = {}) {
        const level = Math.min(6, this.level + levels)
        const [had, mine] = [this.level > 0, this.effects.get(EXHAUSTION) ?? { id: EXHAUSTION, statuses: new Set(['exhaustion']) }]
        if (level > 0) this.effects.set(EXHAUSTION, Object.assign(mine, { level }))
        else this.effects.delete(EXHAUSTION)
        if (!had && (level > 0) && !this.stored) await this.update({ 'system.attributes.exhaustion': 1 })
        else if (had && (level <= 0)) await this.update({ 'system.attributes.exhaustion': 0 })
      }
    }
    const tiredness = exhaustion => ({ exhaustion, items: {}, hd: {}, death: {}, inspiration: false, effects: [], expired: [], conditions: [], changed: [], gained: [] })
    for (const [what, level, stored, after, want] of [
      ['none, two gained in the form', 0, 0, 2, 2], ['two, one taken off by a click, one gained in it', 1, 2, 2, 2],
      ['two, one cured in it', 2, 2, 1, 1], ['one, cured in it', 1, 1, 0, 0], ['five, one gained in it', 5, 5, 6, 6],
      ['one, one gained in it', 1, 1, 2, 2], ['one, one more by a click, one gained in it', 2, 1, 3, 3], ['one, one more by a click, one cured in it', 2, 1, 1, 1],
    ]) {
      const druid = new KeptTwice(level, stored)
      await carryBack({ baseline: tiredness(level), form: tiredness(after) }, druid)
      assert.deepEqual([druid.level, druid.stored], [want, want], `exhaustion after a form, the level and the number stored: ${what}`)
    }

    // 5b. Since module 0.58.0 (item 78, the owner's Q1 B), the status effects that are no condition and
    // that a Gamemaster puts on from the token's menu (D5 config.mjs:3806-3880): Dodging, Ethereal,
    // Hiding, Marked, Sleeping, Stable and the covers come back as conditions do, and Burrowing, Flying
    // and Hovering stay the beast's. Her Hiding taken off the form is taken off her; Marked put on the
    // form is put on her; Flying put on the form is not; and Sleeping put on the form ends Wild Shape,
    // as it makes the form Incapacitated, and she comes back Sleeping.
    const [HIDING, MARKED, FLYING, SLEEPING] = ['hiding', 'marked', 'flying', 'sleeping'].map(staticID)
    const putByHand = [{ id: 'hiding', _id: HIDING, name: 'Hiding' }, { id: 'marked', _id: MARKED, name: 'Marked' }, { id: 'flying', _id: FLYING, name: 'Flying' }]
    for (const status of putByHand) {
      if (statusList) CONFIG.statusEffects.push(status)
      else CONFIG.statusEffects[status.id] = status
    }
    try {
      put(elowen, { _id: HIDING, name: 'Hiding', statuses: ['hiding'] })
      wolf = await shapeAs()
      assert.ok(wolf.effects.get(HIDING) && recordOf(wolf).baseline.effects.includes(HIDING), 'her Hiding on the form, hers going in')
      await wolf.effects.get(HIDING).delete()
      await wolf.toggleStatusEffect('marked', { active: true })
      await wolf.toggleStatusEffect('flying', { active: true })
      assert.ok(wolf.effects.get(MARKED) && wolf.effects.get(FLYING), 'Marked and Flying on the form')
      mark = port.effectWrites.length
      fxMark = fxWrites.length
      errors.length = 0
      await back()
      assert.deepEqual([count(HIDING), count(MARKED), count(FLYING), errors], [0, 1, 0, []],
        "her Hiding, taken off the form, taken off her; Marked, put on the form, on her; Flying, the beast's, not; nothing logged")
      assert.deepEqual([elowenWrites(mark).map(write => [write.op, write.data.map(each => each._id ?? each)]), fxWrites.slice(fxMark).filter(write => write.id === HIDING).map(write => write.op)],
        [[['create', [MARKED]], ['delete', [HIDING]]], ['delete']], 'Marked made on her by its status, and her Hiding deleted once: nothing else written of her effects')
      assert.deepEqual([hers(MARKED).statuses.has('marked'), hers(MARKED).name], [true, 'Marked'], 'her Marked, the status effect')
      await elowen.toggleStatusEffect('marked', { active: false })
      wolf = await shapeAs()
      await wolf.toggleStatusEffect('sleeping', { active: true })
      await until(() => !game.actors.get(wolf.id), 'the Wolf ended by Sleeping')
      await until(() => endedOf()?.why === 'incapacitated', 'the ending noted, as Incapacitated')
      await until(() => count(SLEEPING) === 1, 'her Sleeping')
      // Since round 2 of the build the stand-in makes a status's own riders, as dnd5e does: her
      // Sleeping, Unconscious among its statuses, brings Prone with it.
      const PRONE5B = staticID('prone')
      await until(() => count(PRONE5B) === 1, 'her Prone, dnd5e\'s rider')
      await settle(40)
      assert.deepEqual([formOf(), count(SLEEPING), count(PRONE5B), ['sleeping', 'incapacitated', 'unconscious', 'prone'].map(status => elowen.statuses.has(status)), errors],
        [undefined, 1, 1, [true, true, true, true], []],
        'Sleeping put on the form ends Wild Shape, and she comes back Sleeping and Prone, each once, Incapacitated and Unconscious among her statuses; nothing logged')
      await elowen.toggleStatusEffect('sleeping', { active: false })
      await elowen.toggleStatusEffect('prone', { active: false })
    } finally {
      for (const status of putByHand) {
        if (statusList) CONFIG.statusEffects.splice(CONFIG.statusEffects.indexOf(status), 1)
        else delete CONFIG.statusEffects[status.id]
      }
    }

    // 5b, every status the owner named (Q1 B), each by its status's static id as dnd5e gives it: the
    // eight but Sleeping, which ends the form as it is put on (above), put on the Wolf come back on
    // her, and hers taken off the Wolf are taken off her; Burrowing, Flying and Hovering put on the
    // Wolf stay the beast's, and hers taken off the Wolf stay hers.
    const KEPT_BY_Q1 = ['coverHalf', 'coverThreeQuarters', 'coverTotal', 'dodging', 'ethereal', 'hiding', 'marked', 'stable']
    const THE_BEASTS = ['burrowing', 'flying', 'hovering']
    const listedNow = () => (statusList ? CONFIG.statusEffects : Object.values(CONFIG.statusEffects))
    const addedStatuses = [...KEPT_BY_Q1, ...THE_BEASTS].filter(id => !listedNow().some(status => status.id === id))
      .map(id => ({ id, _id: staticID(id), name: id.charAt(0).toUpperCase() + id.slice(1) }))
    for (const status of addedStatuses) {
      if (statusList) CONFIG.statusEffects.push(status)
      else CONFIG.statusEffects[status.id] = status
    }
    try {
      const all = [...KEPT_BY_Q1, ...THE_BEASTS]
      const onHer = () => all.map(id => [id, count(staticID(id)), Boolean(hers(staticID(id))?.statuses.has(id))])
      wolf = await shapeAs()
      for (const id of all) await wolf.toggleStatusEffect(id, { active: true })
      errors.length = 0
      await back()
      assert.deepEqual([onHer(), errors], [[...KEPT_BY_Q1.map(id => [id, 1, true]), ...THE_BEASTS.map(id => [id, 0, false])], []],
        'put on the Wolf: each the owner named on her, by its status; Burrowing, Flying and Hovering not; nothing logged')
      for (const id of KEPT_BY_Q1) await elowen.toggleStatusEffect(id, { active: false })
      for (const id of all) await elowen.toggleStatusEffect(id, { active: true })
      wolf = await shapeAs()
      assert.deepEqual(all.filter(id => !(wolf.effects.get(staticID(id)) && recordOf(wolf).baseline.effects.includes(staticID(id)))), [], 'each of hers on the Wolf, hers going in')
      for (const id of all) await wolf.toggleStatusEffect(id, { active: false })
      await back()
      assert.deepEqual([onHer(), errors], [[...KEPT_BY_Q1.map(id => [id, 0, false]), ...THE_BEASTS.map(id => [id, 1, true])], []],
        'hers taken off the Wolf: each the owner named taken off her; Burrowing, Flying and Hovering still hers; nothing logged')
      for (const id of THE_BEASTS) await elowen.toggleStatusEffect(id, { active: false })
    } finally {
      for (const status of addedStatuses) {
        if (statusList) CONFIG.statusEffects.splice(CONFIG.statusEffects.indexOf(status), 1)
        else delete CONFIG.statusEffects[status.id]
      }
    }
    ok("0.58.0, item 78, the owner's Q1 B whole: Dodging, Ethereal, Hiding, Marked, Stable and the three covers put on the Wolf come back on her, each by its status, and hers taken off the Wolf are taken off her (Sleeping, which ends the form, above); Burrowing, Flying and Hovering put on the Wolf stay the beast's, and hers taken off the Wolf stay hers; nothing logged")

    // 5c. Beside it, dnd5e's 2024 Sleep spell: its effect, of its own id, Incapacitated and tied to its
    // caster's concentration, put on the form ends Wild Shape too, and comes back on her, as it has since
    // module 0.49.0.
    wolf = await shapeAs()
    const slept = await gainedOn(wolf, 'sl', { name: 'Sleep', statuses: ['incapacitated'], changes: [] })
    await until(() => !game.actors.get(wolf.id), 'the Wolf ended by the Sleep spell')
    await until(() => endedOf()?.why === 'incapacitated', 'the ending noted, as Incapacitated')
    await until(() => count(slept.id) === 1, 'the Sleep spell\'s effect on her')
    assert.deepEqual([formOf(), hers(slept.id).origin, hers(slept.id).flags.dnd5e.dependentOn, elowen.statuses.has('incapacitated')], [undefined, slept.conc.uuid, slept.conc.uuid, true],
      "the Sleep spell's effect, put on the form, on her as it was, tied to its caster's concentration: she is Incapacitated")
    await slept.gone()

    // 6. One gone meanwhile: her concentration and what it keeps up on herself, both taken off in form.
    const [BARK_CONC, BARK] = ['barkskinConc0000', 'barkskinOnSelf00']
    const barkConc = concentrateOn(elowen, put(elowen, { _id: BARK_CONC, name: 'Concentrating: Barkskin', origin: 'Actor.elowen.Item.elowenMoonbeam00' }))
    put(elowen, { _id: BARK, name: 'Barkskin', origin: barkConc.uuid, flags: { dnd5e: { dependentOn: barkConc.uuid } } })
    wolf = await shapeAs()
    assert.deepEqual(recordOf(wolf).baseline.effects.filter(id => [BARK_CONC, BARK].includes(id)), [BARK_CONC, BARK], 'both hers going in')
    await wolf.effects.get(BARK).delete()
    await wolf.effects.get(BARK_CONC).delete()
    const endedBefore = elowen.ended.length
    fxMark = fxWrites.length
    errors.length = 0
    await back()
    assert.deepEqual([count(BARK_CONC), count(BARK), elowen.ended.length - endedBefore, errors], [0, 0, 1, []], 'her concentration ended once, with what it kept up; nothing logged')
    assert.equal(fxWrites.slice(fxMark).filter(write => (write.id === BARK) && (write.op === 'delete')).length, 1, 'one delete of what it kept up, the concentration\'s own: never a second of one gone meanwhile')

    // 7, the second pass: the carry-back run again over the same form writes nothing.
    wolf = await shapeAs()
    const twice = await gainedOn(wolf, 'c7')
    const kept = snapshot(wolf, elowen)
    await back()
    mark = port.effectWrites.length
    await carryBack(kept, elowen)
    assert.deepEqual([count(twice.id), elowenWrites(mark)], [1, []], 'a second pass over the same form, as a second client\'s would be: hers once, nothing written')
    await twice.gone()

    // 8. One bad effect never costs the rest.
    put(elowen, { _id: GUIDANCE, name: 'Guidance', origin: ROWAN_BLESS, duration: rounds(10, 9) })
    wolf = await shapeAs()
    const sof8 = await gainedOn(wolf, 'c8')
    await onForm(wolf,
      { _id: POTION, name: 'Potion of Heroism', origin: potionEffect, flags: { dnd5e: { dependentOn: potionEffect } } },
      { _id: BOON, name: 'Blessing of the Grove', origin: wolf.uuid },
      { _id: HEX, name: 'Hex of Weariness', disabled: true })
    await wolf.effects.get(GUIDANCE).delete()
    await wolf.update({ 'system.attributes.hp.value': 30 })
    port.faults.refuseEffect = 'Blessing of the Grove'
    mark = port.effectWrites.length
    errors.length = 0
    await back()
    port.faults.refuseEffect = null
    assert.deepEqual([sof8.id, POTION, BOON, HEX, GUIDANCE].map(id => count(id)), [1, 1, 0, 1, 0], 'three kept, the bad one not; the one taken off gone')
    assert.deepEqual(elowenWrites(mark).filter(write => write.op === 'create').map(write => write.data.length), [4, 1, 1, 1, 1], 'the batch, then each alone')
    assert.deepEqual(elowenWrites(mark).filter(write => write.op === 'update').map(write => write.data.map(each => each._id)), [[sof8.id, POTION]],
      'one update, turning on the two made that were on: never the one that could not be made, which was on too')
    assert.deepEqual([errors.length, String(errors[0]?.[0])], [1, 'sending-stone | Could not keep Blessing of the Grove on Elowen'], 'one failure logged, by name')
    assert.deepEqual([elowenHall.actorId, elowenForest.actorId, elowen.system.attributes.hp.value, endedOf()?.why, formOf()], ['elowen', 'elowen', 30, 'app', undefined],
      'and the rest of the return went on: her tokens hers, her hit points the form\'s, the ending noted')
    await sof8.gone()
    await clear(POTION, HEX)
    errors.length = 0

    // 8b. One gone again as it is made: Rowan's concentration ends in that moment, and Shield of Faith
    // with it. The writes that turn the kept effects on and put their time right name it no more,
    // and nothing is logged of it: it simply ended.
    wolf = await shapeAs()
    const sof8b = await gainedOn(wolf, 'cf')
    await onForm(wolf, { _id: POTION, name: 'Potion of Heroism', origin: potionEffect, flags: { dnd5e: { dependentOn: potionEffect } },
      start: { time: game.time.worldTime - 600, combat: null, combatant: null, initiative: null, round: null, turn: null },
      duration: { value: 1, units: 'hours', expiry: null, seconds: 3600, remaining: 3000 } })
    const endsAsMade = Hooks.on('createActiveEffect', async effect => {
      if ((effect.parent?.id === 'elowen') && (effect.id === sof8b.id)) await rowan.endConcentration(sof8b.conc)
    })
    port.faults.resetEffectStart = true
    mark = port.effectWrites.length
    await back()
    port.faults.resetEffectStart = false
    Hooks.off('createActiveEffect', endsAsMade)
    assert.deepEqual([rowan.effects.includes(sof8b.conc), count(sof8b.id), count(POTION), hers(POTION)?.disabled], [false, 0, 1, false], 'Shield of Faith ended as it was made; the potion\'s effect kept, and on')
    assert.deepEqual(elowenWrites(mark).map(write => [write.op, write.data.map(each => each._id ?? each)]),
      [['create', [sof8b.id, POTION]], ['delete', [sof8b.id]], ['update', [POTION]], ['update', [POTION]]],
      'made, the one that ended deleted with its concentration, then the turning-on and the time written for the other alone')
    assert.deepEqual(errors, [], 'nothing logged')
    await sof8b.gone()
    await clear(POTION)

    // 8c. One on the form that can't be read, its duration throwing as it is brought up to date, as
    // another module's might: it is left out and logged by name, once, and never costs the rest, on
    // the app's return or for a form deleted by hand; and one of hers whose time can't be read on the
    // form is taken as not run out, and stays hers. dnd5e hides these two from her player, so that
    // only the carry-back asks their durations: a sheet asks that of every effect it lists
    // (sheet-effects.mjs), and one sent meanwhile is not this case's to try.
    const ODD = 'oddOnWolf0000000'
    const cannot = () => { throw new Error('This effect cannot bring its duration up to date') }
    const unreadable = form => { put(form, { _id: ODD, name: 'Odd Module Effect', system: { isConcealed: true } }).updateDuration = cannot }
    put(elowen, { _id: AID, name: 'Aid', origin: ROWAN_BLESS, duration: rounds(10, 9), system: { isConcealed: true } })
    await elowen.items.get(LUCKY_ID).update({ 'system.uses.spent': 0 })
    wolf = await shapeAs()
    const sof8c = await gainedOn(wolf, 'cj')
    unreadable(wolf)
    wolf.effects.get(AID).updateDuration = cannot
    errors.length = 0
    mark = port.effectWrites.length
    await back()
    assert.deepEqual([count(sof8c.id), hers(sof8c.id)?.disabled, count(ODD), count(AID), elowenWrites(mark).filter(write => write.op === 'delete')], [1, false, 0, 1, []],
      "the app's return made: Shield of Faith on her and on, the one that can't be read left out; hers whose time can't be read on the form still hers, nothing deleted")
    assert.deepEqual(errors.map(args => String(args[0])), ['sending-stone | Could not keep Odd Module Effect on Elowen'], 'one failure logged, by name, once')
    await sof8c.gone()
    await clear(AID)
    errors.length = 0
    wolf = await shapeAs()
    await wolf.items.get(LUCKY_ID).update({ 'system.uses.spent': 1 })
    unreadable(wolf)
    assert.equal(endedOf(), null, 'nothing ended before the deletion')
    await wolf.delete()
    await until(() => endedOf()?.formId === wolf.id, 'the deletion by hand noted as it settled')
    assert.deepEqual([formOf(), luckySpent(elowen), endedOf()?.why, count(ODD)], [undefined, 1, 'foundry', 0],
      'deleted by hand: the use spent in form carried back and the ending noted all the same')
    assert.deepEqual(errors.map(args => String(args[0])), ['sending-stone | Could not keep Odd Module Effect on Elowen'], 'and logged by name, once')
    await elowen.items.get(LUCKY_ID).update({ 'system.uses.spent': luckyWas })
    errors.length = 0
    // And where the reading of the form itself throws, whatever it couldn't read, that return fails
    // and she isn't left marked as ending: the next return is made as any other.
    wolf = await shapeAs()
    wolf.getFlag = function (scope, key) {
      if ((scope === 'sending-stone') && (key === 'form')) throw new Error('This form cannot be read')
      return Object.getPrototypeOf(this).getFlag.call(this, scope, key)
    }
    const unread8c = endWildShape(wolf, 'app')
    delete wolf.getFlag
    await assert.rejects(unread8c, /This form cannot be read/, "a return whose reading of the form throws fails with what was thrown")
    it = await made(revert())
    assert.deepEqual([it.result.status, formOf()], ['done', undefined], 'the next return is made: she was not left marked as ending')

    // 9. A return refused: what was put on her for it is taken off again.
    wolf = await shapeAs()
    const sof9 = await gainedOn(wolf, 'c9')
    port.faults.refuseRevert = true
    mark = port.effectWrites.length
    it = await made(revert())
    assert.deepEqual([refusal(it), formOf()?.id, count(sof9.id), Boolean(wolf.effects.get(sof9.id))], [['failed', 'cancelled', null], wolf.id, 0, true],
      'refused: still the Wolf, nothing of it on her, the form\'s still there')
    assert.deepEqual(elowenWrites(mark).map(write => [write.op, write.data.map(each => each._id ?? each), write.options]),
      [['create', [sof9.id], { keepId: true, ...OWN }], ['update', [sof9.id], OWN], ['delete', [sof9.id], OWN]], 'put on her, then taken off again')
    await back()
    assert.equal(count(sof9.id), 1, 'the next return carries it, once')
    await sof9.gone()

    // 9b. A return that throws: the same, and the failure logged.
    wolf = await shapeAs()
    const sof9b = await gainedOn(wolf, 'cd')
    port.faults.throwOnRevert = true
    mark = port.effectWrites.length
    errors.length = 0
    it = await made(revert())
    assert.deepEqual([refusal(it), formOf()?.id, count(sof9b.id), Boolean(wolf.effects.get(sof9b.id))], [['failed', 'cancelled', null], wolf.id, 0, true],
      'the return threw: still the Wolf, nothing of it on her, the form\'s still there')
    assert.deepEqual(elowenWrites(mark).map(write => [write.op, write.data.map(each => each._id ?? each), write.options]),
      [['create', [sof9b.id], { keepId: true, ...OWN }], ['update', [sof9b.id], OWN], ['delete', [sof9b.id], OWN]], 'put on her, then taken off again')
    assert.deepEqual(errors.map(args => String(args[0])), ['sending-stone | Could not end the Wild Shape of Elowen'], 'the failure logged, once')
    errors.length = 0
    await back()
    assert.equal(count(sof9b.id), 1, 'the next return carries it, once')
    await sof9b.gone()

    // 9c. A return refused, and one of the two put on her for it can't be taken off again: the other
    // is, and the one left is logged by name; the next return makes only the one she lacks.
    wolf = await shapeAs()
    const sof9c = await gainedOn(wolf, 'ce')
    await onForm(wolf, { _id: POTION, name: 'Potion of Heroism', origin: potionEffect, flags: { dnd5e: { dependentOn: potionEffect } } })
    elowen.deleteEmbeddedDocuments = function (type, list = [], options = {}) {
      if (list.includes(POTION)) return Promise.reject(new Error('Potion of Heroism could not be deleted'))
      return Object.getPrototypeOf(this).deleteEmbeddedDocuments.call(this, type, list, options)
    }
    port.faults.refuseRevert = true
    it = await made(revert())
    delete elowen.deleteEmbeddedDocuments
    assert.deepEqual([refusal(it), formOf()?.id, count(sof9c.id), count(POTION)], [['failed', 'cancelled', null], wolf.id, 0, 1],
      "refused: Shield of Faith taken off her again; the potion's, which can't be, left")
    assert.deepEqual(errors.map(args => String(args[0])), ['sending-stone | Could not take Potion of Heroism off Elowen'], 'one failure logged, by name')
    errors.length = 0
    mark = port.effectWrites.length
    await back()
    assert.deepEqual([count(sof9c.id), count(POTION), elowenWrites(mark).filter(write => write.op === 'create').map(write => write.data.map(each => each._id))], [1, 1, [[sof9c.id]]],
      'the next return: both on her once, only the one she lacked made')
    await sof9c.gone()
    await clear(POTION)

    // 9d. A return that throws, the one put on her for it gone again already, its caster's
    // concentration ended as it was made: nothing is left to take off, so nothing more is written,
    // and only the return is logged.
    wolf = await shapeAs()
    const sof9d = await gainedOn(wolf, 'cg')
    const endsAsMade9d = Hooks.on('createActiveEffect', async effect => {
      if ((effect.parent?.id === 'elowen') && (effect.id === sof9d.id)) await rowan.endConcentration(sof9d.conc)
    })
    port.faults.throwOnRevert = true
    mark = port.effectWrites.length
    errors.length = 0
    it = await made(revert())
    Hooks.off('createActiveEffect', endsAsMade9d)
    assert.deepEqual([refusal(it), formOf()?.id, count(sof9d.id)], [['failed', 'cancelled', null], wolf.id, 0], 'the return threw: still the Wolf, nothing of it on her')
    assert.deepEqual(elowenWrites(mark).map(write => [write.op, write.data.map(each => each._id ?? each)]), [['create', [sof9d.id]], ['delete', [sof9d.id]]],
      'made, then deleted with its concentration: no update, and no second delete of one already gone')
    assert.deepEqual(errors.map(args => String(args[0])), ['sending-stone | Could not end the Wild Shape of Elowen'], 'only the return logged')
    errors.length = 0
    await back()
    await sof9d.gone()

    // 9e. A return refused, where one of three couldn't be made and the other two were made one by one:
    // those two are taken off again all the same, in one delete that names exactly them.
    wolf = await shapeAs()
    const sof9e = await gainedOn(wolf, 'ch')
    await onForm(wolf,
      { _id: POTION, name: 'Potion of Heroism', origin: potionEffect, flags: { dnd5e: { dependentOn: potionEffect } } },
      { _id: BOON, name: 'Blessing of the Grove', origin: wolf.uuid })
    port.faults.refuseEffect = 'Blessing of the Grove'
    port.faults.refuseRevert = true
    mark = port.effectWrites.length
    errors.length = 0
    it = await made(revert())
    port.faults.refuseEffect = null
    assert.deepEqual([refusal(it), formOf()?.id, [sof9e.id, POTION, BOON].map(id => count(id))], [['failed', 'cancelled', null], wolf.id, [0, 0, 0]],
      'refused after one of three could not be made: still the Wolf, none of the three on her')
    assert.deepEqual(elowenWrites(mark).filter(write => write.op !== 'update').map(write => [write.op, write.data.map(each => each._id ?? each)]),
      [['create', [sof9e.id, POTION, BOON]], ['create', [sof9e.id]], ['create', [POTION]], ['create', [BOON]], ['delete', [sof9e.id, POTION]]],
      'the batch, then each alone, then one delete of exactly the two that were made')
    assert.deepEqual(errors.map(args => String(args[0])), ['sending-stone | Could not keep Blessing of the Grove on Elowen'], 'the one that could not be made logged, and nothing of the taking off')
    errors.length = 0
    await back()
    assert.deepEqual([sof9e.id, POTION, BOON].map(id => count(id)), [1, 1, 1], 'the next return, nothing refused, carries all three once')
    await sof9e.gone()
    await clear(POTION, BOON)

    // 10. Riders: a condition an effect brought with it, cured in form, never comes back with the copy.
    const VENOM = 'venomOnWolf00000'
    wolf = await shapeAs()
    await onForm(wolf, { _id: VENOM, name: 'Giant Spider Venom', origin: 'Actor.hiddenOgre000000.Item.ogreVenom0000000',
      system: { rider: { statuses: ['poisoned'] } } })
    await until(() => wolf.effects.get(POISONED), 'the rider, Poisoned, on the form')
    await wolf.toggleStatusEffect('poisoned', { active: false })
    await back()
    await settle(60)
    assert.deepEqual([count(VENOM), hers(VENOM)?.disabled, count(POISONED)], [1, false, 0], 'the effect on her, on, and no Poisoned')
    await clear(VENOM)

    // 11. Time left, where creating an effect or turning one on starts its time afresh.
    wolf = await shapeAs()
    const sof11 = await gainedOn(wolf, 'cb')
    const keys11 = Object.keys(wolf.effects.get(sof11.id).toObject()).sort()
    port.faults.resetEffectStart = true
    mark = port.effectWrites.length
    await back()
    port.faults.resetEffectStart = false
    assert.deepEqual([hers(sof11.id).toObject().start, hers(sof11.id).toObject().duration], [sof11.data.start, sof11.data.duration], "its start and duration the form's")
    assert.deepEqual(elowenWrites(mark).map(write => [write.op, Object.keys(write.data[0]).sort()]),
      [['create', keys11], ['update', ['_id', 'disabled']], ['update', ['_id', 'duration', 'start']]], 'three writes, the third its time put right')
    await sof11.gone()

    // 12. With core's other reading of a deleted actor's effects, and no Midi-QOL hook: carried and tied.
    wolf = await shapeAs()
    const sof12 = await gainedOn(wolf, 'cc')
    port.faults.cascadeEffects = true
    await back()
    port.faults.cascadeEffects = false
    assert.deepEqual([count(sof12.id), rowan.effects.includes(sof12.conc)], [1, true], 'carried, Rowan still concentrating')
    await rowan.endConcentration(sof12.conc)
    assert.equal(count(sof12.id), 0, 'and gone when he ends it')

    // 12b. A return made in Foundry, the Gamemaster's own Restore, with the canvas not ready, so that
    // dnd5e goes from its hook to the form's deletion with nothing between, and a use spent in form,
    // which the carry-back writes too: her copy's creation is sent from inside dnd5e's hook all the
    // same, ahead of that write and of the deletion.
    await elowen.items.get(LUCKY_ID).update({ 'system.uses.spent': 0 })
    wolf = await shapeAs()
    const sof12b = await gainedOn(wolf, 'ci')
    await wolf.items.get(LUCKY_ID).update({ 'system.uses.spent': 1 })
    port.faults.noCanvas = true
    const sent12b = await sentInHook(() => wolf.revertOriginalForm())
    port.faults.noCanvas = false
    await settle(120)
    assert.deepEqual(sent12b, [[sof12b.id]], "a return made in Foundry: her copy's creation already sent as dnd5e's own hook came back, before the use spent in form is written and before dnd5e deletes the form")
    assert.deepEqual([formOf(), count(sof12b.id), hers(sof12b.id)?.disabled, luckySpent(elowen), elowenHall.actorId, elowenForest.actorId, rowan.effects.includes(sof12b.conc)],
      [undefined, 1, false, 1, 'elowen', 'elowen', true], 'and carried: on her once and on, the use with it, her tokens hers though dnd5e wrote none, Rowan still concentrating')
    await elowen.items.get(LUCKY_ID).update({ 'system.uses.spent': luckyWas })
    await sof12b.gone()

    // 12c. The bridge's sweep, once the form's deletion by a return made in Foundry has settled: her
    // copy, whose caster's concentration has gone by then, is taken off her; but where she has been
    // deleted from the world by then too, nothing is written of a character that is no longer there.
    // Both go as the form's deletion is told, after the module has heard of it and before the settle.
    for (const deleted of [false, true]) {
      wolf = await shapeAs()
      const swept = await gainedOn(wolf, deleted ? 'cl' : 'ck')
      const worldGet = game.actors.get
      const asTold = Hooks.on('deleteActor', actor => {
        if (actor.id !== wolf.id) return
        const at = rowan.effects.indexOf(swept.conc)
        if (at >= 0) rowan.effects.splice(at, 1)
        if (deleted) game.actors.get = function (id) { return (id === 'elowen') ? undefined : worldGet.call(this, id) }
      })
      mark = port.effectWrites.length
      // The settle held until her copy is made, as it is well within the two seconds at the table;
      // let go, the sweep has read the world by the time it resolves, while the deleted row's hides her.
      holdSettle()
      await wolf.revertOriginalForm()
      await until(() => count(swept.id) === 1, 'her copy made')
      await letSettleGo()
      Hooks.off('deleteActor', asTold)
      if (deleted) delete game.actors.get
      else await until(() => count(swept.id) === 0, 'the sweep taking her copy off')
      assert.deepEqual([game.actors.get('elowen') === elowen, count(swept.id), elowenWrites(mark).filter(write => write.op === 'delete').map(write => write.data)],
        [true, ...(deleted ? [1, []] : [0, [[swept.id]]])],
        deleted ? 'she deleted from the world by the time the deletion settled: her copy never swept, nothing deleted' : "its concentration gone by the time the deletion settled: her copy swept off her, in one delete")
      await swept.gone()
    }
    assert.deepEqual(errors, [], 'nothing else logged')
    ok('0.49.0, effects carried back: four put on the Wolf by others (one tied to Rowan\'s concentration, a potion\'s with its item used up, one made on the form\'s own sheet, one with no origin and turned off) are on her after the return with their ids, each as the form had it, the sheet-made one with her as its origin, in two writes before dnd5e deletes the form (created turned off with their ids kept, then the three that were on turned on), Shield of Faith hers to turn off or delete on her sheet before the result and the sheet-made one the Gamemaster\'s; a second return and a second pass of the carry-back write nothing; it leaves her when Rowan ends his concentration; never carried: one run out (marked so, or found so once its duration is brought up to date), the form\'s own item\'s, its copy of her Lucky\'s, a relative origin, a bare id to depend on a concentration not hers, a concentration on the form\'s own item, of any origin, Bloodied, and the creature\'s own, which the record\'s formEffects names, while Blinded gained in form is one effect, and since 0.58.0 a concentration begun in form on her Moonbeam and what depends on it, by its origin, its dependentOn alone or a bare id, are on her, tied to hers, and go when she ends it; one tied to an unlinked creature\'s concentration that is gone is not carried, and one whose tie can\'t be read is, and stays; taken off: one deleted on the form and one run out on it are deleted from her, one still on it not written; one of hers deleted from her own actor meanwhile and still on the form is not put back; one taken off that can\'t be deleted from her is logged by name and the next deleted all the same, the return going on; one of hers that had already run out before she shaped, which the record\'s expired names, is left as it was; a condition and a concentration of hers that have only run out on the form are left, taken off only where gone; her Encumbered and her Exhaustion effect are never deleted, her exhaustion 0 by the sum; since 0.58.0 the status effects kept as conditions are put on her and taken off her as conditions are, her Hiding taken off the form taken off her and Marked put on the form on her, while Flying put on the form is not, and Sleeping put on the form ends Wild Shape and she comes back Sleeping, Incapacitated and Unconscious, and Prone, made by dnd5e; the 2024 Sleep spell\'s effect put on the form ends it too and is on her after, tied to its caster\'s concentration; her concentration and what it kept up on herself, both taken off in form, end once with no second delete; one effect that can\'t be made, which was on, is logged by name and the other three kept, no update naming it, the rest of the return going on; one ended again as it was made, with its caster\'s concentration, is named by neither the turning-on nor the time put right, and nothing is logged of it; one on the form that can\'t be read, its duration throwing as it is brought up to date, is left out and logged by name, once, the other kept, on the app\'s return and for a form deleted by hand, whose spending is carried back and ending noted all the same, and one of hers whose time can\'t be read on the form is taken as not run out and stays hers; a return whose reading of the form itself throws fails, and the next is made, she not left marked as ending; a return refused, and one that throws (logged), each leave nothing of it on her, and the next carries it once; where one put on her for a refused return can\'t be taken off again it is logged by name and the other taken off, and where it is gone again already nothing more is written or logged; where one of three could not be made and the return is then refused, the two made one by one are taken off again in one delete; a rider condition cured in form does not come back with its effect; where creating or enabling starts an effect\'s time afresh, a third write puts its start and duration right; with a deleted actor\'s effects each told of, carried and tied all the same; on a return made in Foundry with the canvas not ready and a use spent in form, her copy\'s creation is sent from inside dnd5e\'s own hook, ahead of the use\'s write and of the form\'s deletion, and carried; once the deletion by a return made in Foundry has settled, her copy whose caster\'s concentration has gone by then is swept off her in one delete, and nothing is written where she has been deleted from the world by then too')

    // 13. dnd5e 6.0.5: the origin in `system.origin`.
    {
      wolf = await shapeAs()
      const conc6 = concentrateOn(rowan, put(rowan, { _id: 'rowanConc6000000', name: 'Concentrating: Shield of Faith', type: 'condition', origin: ROWAN_BLESS }))
      const SIX = {
        sofSixOnWolf0000: { name: 'Shield of Faith', duration: rounds(100, 93),
          system: { origin: { activity: `${ROWAN_BLESS}.Activity.castShieldFaith0`, effect: conc6.uuid, message: 'ChatMessage.sofCard000000000', profile: 'sofProfile000000' },
            changes: [{ key: 'system.attributes.ac.bonus', type: 'add', value: '2' }] },
          flags: { dnd5e: { dependentOn: conc6.uuid, spellLevel: 1 } } },
        noOriginOnWolf00: { name: 'Blessing of the Grove' },
        sheetSixOnWolf00: { name: 'Mark of the Pack', system: { origin: { actor: wolf.uuid } } },
        charmSixOnWolf00: { name: 'Charmed', type: 'condition', statuses: ['charmed'], system: { origin: { item: ROWAN_BLESS } } },
        itemSixOnWolf000: { name: 'Bite (Bleeding)', system: { origin: { item: `${wolf.uuid}.Item.mmBite0000000000` } } },
        relSixOnWolf0000: { name: 'Pack Tactics', system: { origin: { activity: '.Item.mmPackTactics000.Activity.packTactics00000' } } },
        effSixOnWolf0000: { name: 'Moonbeam (Glow)', system: { origin: { effect: `${wolf.uuid}.ActiveEffect.wolfConcSix00000` } } },
      }
      await onForm(wolf, ...Object.entries(SIX).map(([_id, data]) => ({ _id, ...data })))
      const sixOnForm = Object.fromEntries(Object.keys(SIX).map(id => [id, wolf.effects.get(id).toObject()]))
      await back()
      assert.deepEqual(Object.keys(SIX).map(id => count(id)), [1, 1, 1, 1, 0, 0, 0],
        'carried: one tied by system.origin, one with no origin at all, one whose system.origin.actor is the form, a spell\'s own condition effect; not: the form\'s item\'s, a relative activity, one whose system.origin.effect is an effect on the form')
      assert.deepEqual(['sofSixOnWolf0000', 'noOriginOnWolf00', 'charmSixOnWolf00'].map(id => hers(id).toObject()), ['sofSixOnWolf0000', 'noOriginOnWolf00', 'charmSixOnWolf00'].map(id => sixOnForm[id]), 'each as the form had it')
      assert.deepEqual(hers('sheetSixOnWolf00').toObject(), { ...sixOnForm.sheetSixOnWolf00, system: { origin: { actor: 'Actor.elowen' } } }, 'the form as origin written as her')
      const rows6 = rowsOf(characterSheet(elowen))
      assert.deepEqual([rows6.find(row => row.id === 'sofSixOnWolf0000')?.ops, rows6.find(row => row.id === 'noOriginOnWolf00')?.ops], [['disable', 'delete'], []],
        "Rowan's hers to turn off or delete, by system.origin; the one with no origin the Gamemaster's")
      await rowan.endConcentration(conc6)
      assert.equal(count('sofSixOnWolf0000'), 0, "gone when Rowan's concentration ends")
      await clear('noOriginOnWolf00', 'sheetSixOnWolf00', 'charmSixOnWolf00')
      ok('0.49.0: an effect whose origin is in system.origin (the caster\'s activity and concentration) is carried as it was, hers to turn off or delete, and ends with that concentration; one with no origin at all is carried, the Gamemaster\'s; one whose system.origin.actor is the form is carried with her as its origin; a spell\'s type "condition" effect with an id of its own is carried; one whose system.origin.item is on the form, one with a relative system.origin.activity, and one whose system.origin.effect is an effect on the form, are not')
    }


    // 0.58.0: what she begins in form, for 11f and case 14.
    const { regionOn, regions } = await import('./effects-core.mjs')
    const MOONBEAM = 'elowenMoonbeam00'
    const HER_MOONBEAM = `${elowen.uuid}.Item.${MOONBEAM}`
    const HER_ACTIVITY = `${HER_MOONBEAM}.Activity.moonbeamSave0000`
    const minutes = (n, left = n * 60) => ({ value: n, units: 'minute', expiry: null, seconds: n * 60, rounds: n * 10, remaining: left })
    const herUuid = id => `${elowen.uuid}.ActiveEffect.${id}`
    const wildshapeSetting = () => new TransformationSetting({ ...CONFIG.DND5E.transformation.presets.wildshape.settings, preset: 'wildshape' })
    const polymorphSetting = () => new TransformationSetting({ ...CONFIG.DND5E.transformation.presets.polymorph.settings, preset: 'polymorph' })
    const anywhere = id => Array.from(game.actors.values()).flatMap(actor => Array.from(actor.effects ?? [])).filter(effect => effect.id === id)
    /**
     * A concentration of hers begun on a form: on her Moonbeam, as dnd5e's
     * createConcentrationEffectData makes one on the form (D5 documents/active-effect.mjs:693-718, D6
     * :921-955: Concentrating, its origin and dnd5e's item and activity the form's copy of the spell,
     * its description embedding it, its duration, dnd5e 6's `system.type`); an effect applied from its
     * card to the form itself, and "Moonbeam (Glow)" on Rowan, each tied to it as dnd5e ties one
     * (D5 applications/components/effect-application.mjs:182-214: its origin and `dependentOn`; D6
     * :232-265: `dependentOn`, and `system.origin`'s effect and the caster's activity); and with
     * `region`, under MIDI=1, a Region of the scene tied to it, tracked, as Midi-QOL ties and tracks a
     * template's (its Workflow.ts:1827, patching.ts:107-221). `gone()` takes them all away again.
     */
    const begunOn = async (form, tag, { region = false, data = {} } = {}) => {
      const id = stem => `${stem}${tag}`.padEnd(16, '0')
      const itemUuid = `${form.uuid}.Item.${MOONBEAM}`
      const activityUuid = `${itemUuid}.Activity.moonbeamSave0000`
      const concId = id('begunConc')
      const concUuid = `${form.uuid}.ActiveEffect.${concId}`
      const conc = {
        _id: concId, name: 'Concentrating: Moonbeam', img: 'systems/dnd5e/icons/svg/statuses/concentrating.svg', statuses: ['concentrating'],
        origin: itemUuid, description: `<p>You are concentrating on Moonbeam.</p><hr><p>@Embed[${itemUuid} inline]</p>`,
        start: { time: game.time.worldTime - 12, combat: null, combatant: null, initiative: null, round: null, turn: null }, duration: minutes(10, 588),
        flags: { dnd5e: { activity: { type: 'save', id: 'moonbeamSave0000', uuid: activityUuid }, item: { type: 'spell', id: MOONBEAM, uuid: itemUuid }, spellLevel: 2 } },
        system: { type: 'concentrating' }, ...data,
      }
      const applied = fields => ({ ...fields, flags: { dnd5e: { dependentOn: concUuid } }, system: { origin: { effect: concUuid, activity: activityUuid } } })
      const [selfId, glowId] = [id('begunSelf'), id('begunGlow')]
      await onForm(form, conc, applied({ _id: selfId, name: 'Moonlit', duration: minutes(10, 588) }))
      await rowan.createEmbeddedDocuments('ActiveEffect', [{ disabled: false, ...applied({ _id: glowId, name: 'Moonbeam (Glow)', duration: minutes(10, 588) }) }], { keepId: true })
      const zone = (region && MIDI) ? regionOn(hall, { _id: id('begunZone'), name: 'Moonbeam', flags: { dnd5e: { dependentOn: concUuid } } }, { tracked: true }) : null
      const gone = async () => {
        for (const actor of Array.from(game.actors.values())) {
          for (const effect of [...(actor.effects ?? [])]) if ([concId, selfId, glowId].includes(effect.id) && actor.effects.includes(effect)) await effect.delete()
        }
        if (zone && regions.has(zone.uuid)) await zone.delete()
      }
      return { concId, selfId, glowId, concUuid, conc, glow: () => rowan.effects.get(glowId) ?? null, zone, gone }
    }
    /** What row 1 asks of her after the return: her copy naming her Moonbeam with its time, and what it keeps up tied to it. */
    const movedToHer = (b, how) => {
      const mine = hers(b.concId)?.toObject()
      assert.ok(mine, `${how}: the concentration begun in form on her, with its id`)
      assert.deepEqual([mine.origin, mine.flags.dnd5e.item.uuid, mine.flags.dnd5e.activity.uuid, mine.description.includes(`@Embed[${HER_MOONBEAM} inline]`), mine.description.includes(b.concUuid.split('.ActiveEffect')[0])],
        [HER_MOONBEAM, HER_MOONBEAM, HER_ACTIVITY, true, false], `${how}: its origin, dnd5e's item and activity and its description naming her own Moonbeam, never the form's`)
      assert.deepEqual([mine.duration, mine.start, mine.disabled], [b.conc.duration, b.conc.start, false], `${how}: its time left as on the form, and on`)
      assert.deepEqual(characterSheet(elowen).concentration.effects.find(each => each.id === b.concId), { id: b.concId, name: 'Moonbeam', item: MOONBEAM }, `${how}: on her sheet as a concentration on Moonbeam`)
      const self = hers(b.selfId)?.toObject()
      const glow = b.glow()?.toObject()
      const tiedSo = each => [each?.flags?.dnd5e?.dependentOn, each?.system?.origin?.effect, each?.system?.origin?.activity]
      const want = [herUuid(b.concId), herUuid(b.concId), HER_ACTIVITY]
      assert.deepEqual([tiedSo(self), tiedSo(glow)], [want, want], `${how}: her copy of the effect on herself, and Rowan's Glow, tied to her copy`)
    }
    /** Ending her copy ends what it keeps up, on her and on Rowan. */
    const endsAll = async (b, how) => {
      await elowen.endConcentration(b.concId)
      assert.deepEqual([count(b.concId), count(b.selfId), b.glow()], [0, 0, null], `${how}: ending hers ends what it keeps up, on her and on Rowan`)
    }
    const LEFTOVER_UPDATE = { flags: { dnd5e: { '-=isPolymorphed': null, '-=previousActorIds': null } } }
    const BEAR_ADDED = 'begunBear0000000'
    let bearId = profilesOf().find(profile => profile.name === 'Black Bear')?._id
    if (!bearId) {
      await shapeItem().update({ [`system.activities.${ACTIVITY}.profiles`]: [...profilesOf(), { _id: BEAR_ADDED, name: 'Black Bear', uuid: uuidOf('Black Bear') }] })
      bearId = BEAR_ADDED
    }

    // Every ending, for 11f's row 1 and 11g's: each given the Wolf she is, each ends it. Her player's
    // own return notes what her player's client wrote of an effect in `writtenByHer`.
    let writtenByHer = null
    const everyEnding = {
      "the app's return": async () => { await back() },
      time: async wolf => {
        await setWorldTime(game.time.worldTime + 7200)
        await until(() => !game.actors.get(wolf.id), 'the time ending')
      },
      "the Gamemaster's sidebar return": async wolf => { await wolf.revertOriginalForm() },
      "the Gamemaster's sidebar return with the canvas not ready, a use spent in form": async wolf => {
        await wolf.items.get(LUCKY_ID).update({ 'system.uses.spent': 1 })
        port.faults.noCanvas = true
        await wolf.revertOriginalForm()
        port.faults.noCanvas = false
      },
      "her player's own return": async wolf => {
        as('alice')
        const fromHers = fxWrites.length
        await wolf.revertOriginalForm()
        await settle(40)
        // What her player's client wrote of an effect: never one on another creature, which only a
        // Gamemaster may write, and which the bridge ties to her copy in its place.
        writtenByHer = fxWrites.slice(fromHers).filter(write => write.op === 'update').map(write => write.id)
        as('gm')
        await Hooks.callAll('updateActor', wolf, LEFTOVER_UPDATE, {}, 'alice')
        await until(() => !game.actors.get(wolf.id), 'the leftover deleted by the bridge')
        // Its fetching stopped while this client was her player's: the next hello starts it again.
        await hello()
      },
      'deleted by hand': async wolf => {
        assert.equal(endedOf(), null, 'nothing ended before the deletion')
        await wolf.delete()
        await until(() => endedOf()?.formId === wolf.id, 'the deletion by hand noted as it settled')
      },
      'a change': async () => { assert.equal((await made(transform(bearId))).result.status, 'done') },
    }

    // 11f. What she began in form (module 0.58.0, items 76, 77 and 78), in both runs.
    {
      // Row 1, 76a: every ending moves it to her.
      let tag11f = 0
      for (const [how, end] of Object.entries(everyEnding)) {
        await elowen.items.get(LUCKY_ID).update({ 'system.uses.spent': 0 })
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `a${++tag11f}`)
        await end(wolf)
        await settle(160)
        if (how === "her player's own return") assert.equal(writtenByHer.includes(b.glowId), false, "her player's own return: nothing written of Rowan's Glow from her player's client")
        const bear = formOf()
        if (how === 'a change') {
          assert.ok(bear?.effects.get(b.concId) && recordOf(bear).baseline.effects.includes(b.concId), 'a change: on the Black Bear too, as hers going in')
          await back()
        }
        movedToHer(b, how)
        await endsAll(b, how)
        await b.gone()
      }
      // Since module 0.65.0, one begun under dnd5e 5 in a world moved while she is in form: dnd5e 6's
      // migration has put its origin in `system.origin`.
      {
        const wolf = await shapeAs()
        const moved = { origin: null, system: { type: 'concentrating', origin: { item: `${wolf.uuid}.Item.${MOONBEAM}` } } }
        const b = await begunOn(wolf, 'moved', { data: moved })
        await back()
        const mine = hers(b.concId)
        assert.deepEqual([mine?._source.origin, mine?._source.system.origin.item, mine?.origin], [null, HER_MOONBEAM, HER_MOONBEAM], 'moved from dnd5e 5 in form: from her own Moonbeam')
        await endsAll(b, 'moved from dnd5e 5 in form')
        await b.gone()
      }
      await elowen.items.get(LUCKY_ID).update({ 'system.uses.spent': luckyWas })
      ok("0.58.0, item 76: a concentration of hers begun on the Wolf, on her Moonbeam, comes back on her with its id, its time left, and its origin, dnd5e's item and activity and description naming her own Moonbeam, on her sheet as a concentration on Moonbeam; the effect it put on the Wolf comes back tied to her copy, and Rowan's Glow is tied to her copy; ending hers ends both; on the app's return, time, the Gamemaster's sidebar return, that return with the canvas not ready and a use spent in form, her player's own return and the bridge's deletion of the leftover (nothing written of the Glow from her player's client), a deletion by hand, and a change (on the Black Bear too, as hers going in)")

      // Row 2, 76b (Q2 b): at 0 hit points, or Incapacitated (Stunned), every concentration on the
      // form ends first, through dnd5e's own, with what it keeps up: the one begun in form, the effect
      // it put on the Wolf and Rowan's Glow, none of it on her; and hers from before the change, its
      // Bless on Rowan with it. She comes back concentrating on nothing.
      const HER_OWN = 'herBarkskinConc0'
      const BLESS = 'blessOnRowan0000'
      const endings2 = {
        '0 hit points': wolf => wolf.update({ 'system.attributes.hp.value': 0 }),
        Stunned: wolf => wolf.toggleStatusEffect('stunned', { active: true }),
      }
      for (const [how, end] of Object.entries(endings2)) {
        const hp = elowen.system.attributes.hp.value
        await elowen.createEmbeddedDocuments('ActiveEffect', [{
          _id: HER_OWN, name: 'Concentrating: Barkskin', statuses: ['concentrating'], duration: minutes(60), system: { type: 'concentrating' },
        }], { keepId: true })
        await rowan.createEmbeddedDocuments('ActiveEffect', [{
          _id: BLESS, name: 'Bless', disabled: false, duration: minutes(1),
          system: { origin: { effect: herUuid(HER_OWN) } }, flags: { dnd5e: { dependentOn: herUuid(HER_OWN) } },
        }], { keepId: true })
        const wolf = await shapeAs()
        assert.ok(wolf.effects.get(HER_OWN), `${how}: her own concentration carried onto the Wolf`)
        const b = await begunOn(wolf, `b${++tag11f}`)
        errors.length = 0
        const promptsFrom = port.prompts.length
        await end(wolf)
        await until(() => !game.actors.get(wolf.id), `the ${how} ending`)
        await settle(160)
        assert.deepEqual([endedOf().why, count(b.concId), count(b.selfId), b.glow(), anywhere(b.concId)], [how === 'Stunned' ? 'incapacitated' : 'hp', 0, 0, null, []],
          `${how}: the concentration begun in form ended with the form, what it kept up on the Wolf and on Rowan with it, none of it on her`)
        assert.deepEqual([count(HER_OWN), Boolean(rowan.effects.get(BLESS)), characterSheet(elowen).concentration.effects], [0, false, []],
          `${how}: her own from before ended too, its Bless with it: she comes back concentrating on nothing`)
        assert.deepEqual(errors, [], `${how}: nothing logged`)
        // dnd5e 6 asks an actor's owners to end its concentration as it is Incapacitated: her own from
        // before is ended before her Stunned is put on, so it never asks her (the Wolf it may ask).
        assert.deepEqual(port.prompts.slice(promptsFrom).filter(prompt => prompt.actor === 'elowen'), [],
          `${how}: dnd5e 6 asks her nothing, her concentration ended before her conditions are put on`)
        if (how === 'Stunned') await elowen.toggleStatusEffect('stunned', { active: false })
        await elowen.update({ 'system.attributes.hp.value': hp })
        await b.gone()
        for (const effect of [elowen.effects.get(HER_OWN), rowan.effects.get(BLESS)]) if (effect) await effect.delete()
      }
      ok("0.58.0, item 76, by the rules: at 0 hit points or Incapacitated (Stunned), every concentration on the form ends with the form, through dnd5e's own: the one begun as a beast, with the effect it put on the Wolf and Rowan's Glow, none of it on her; and hers from before the change, with its Bless on Rowan, ended before her conditions are put on, so that dnd5e 6 asks her nothing; she comes back concentrating on nothing, nothing logged")

      // Row 2b (items 76 and 78): a status that brings dnd5e's rider, Unconscious its Prone and so
      // Sleeping too, put on the Wolf from the token's menu while it concentrates on Moonbeam begun
      // as a beast: the form's concentration ends first (Q2 b), so its Prone, made as the rider, is
      // among the conditions it ends with, after the status that brought it. She comes back with that
      // status and Prone, each once, Prone made by dnd5e's rider as the status is put on her, never by
      // the module beside it; her tokens are hers again and the chat line is posted, nothing logged.
      const PRONE11F = staticID('prone')
      for (const status of ['sleeping', 'unconscious']) {
        assert.equal(count(PRONE11F), 0, `${status}: she isn't Prone going in`)
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `r${++tag11f}`)
        const mark = messages.size
        const writesFrom = port.effectWrites.length
        errors.length = 0
        await wolf.toggleStatusEffect(status, { active: true })
        await until(() => !game.actors.get(wolf.id), `${status} ends the Wolf`)
        await until(() => count(PRONE11F) === 1, `${status}: her Prone`)
        await settle(160)
        assert.ok(wolf.effects.some(effect => effect.id === PRONE11F), `${status}: the Wolf held Prone, dnd5e's rider, as it ended`)
        assert.deepEqual([endedOf().why, count(staticID(status)), count(PRONE11F), ['incapacitated', 'unconscious', 'prone'].map(each => elowen.statuses.has(each))],
          ['incapacitated', 1, 1, [true, true, true]], `${status}: she comes back ${status} and Prone, each once, Incapacitated and Unconscious among her statuses`)
        const madeProne = elowenWrites(writesFrom).filter(write => (write.op === 'create') && write.data.some(data => data._id === PRONE11F))
        assert.equal(madeProne.length, 1, `${status}: her Prone made once, by dnd5e's rider, the module making none beside it`)
        assert.deepEqual([elowenHall.actorId, elowenForest.actorId, linesSince(mark), errors],
          ['elowen', 'elowen', ["<p>Elowen's Wild Shape ends: Elowen is Incapacitated.</p>"], []], `${status}: her tokens hers, the chat line posted, nothing logged`)
        for (const id of [staticID(status), PRONE11F, staticID('incapacitated'), staticID('unconscious')]) while (hers(id)) await hers(id).delete()
        await b.gone()
      }
      ok("0.58.0, items 76 and 78: the Wolf put to Sleep, or knocked Unconscious, from the token's menu while it concentrates on Moonbeam begun as a beast, the form's concentration ended first: she comes back Sleeping, or Unconscious, and Prone, each once, Prone made by dnd5e's rider as the status is put on her and never by the module beside it; her tokens hers again, the chat line posted, nothing logged")

      // Module 0.65.0 (item 134): in a fight dnd5e's own Auto-Apply Downed knocks the Wolf Unconscious
      // at 0 hit points, and marks that condition as its own, to take it off above 0. She comes back
      // with the mark on hers, so that healed she wakes; one put on by hand has none, and stays.
      for (const downed of [true, false]) {
        const hp = elowen.system.attributes.hp.value
        const wolf = await shapeAs()
        errors.length = 0
        if (downed) {
          await wolf.createEmbeddedDocuments('ActiveEffect', [{
            _id: staticID('unconscious'), name: 'Unconscious', statuses: ['unconscious', 'incapacitated'], flags: { dnd5e: { autoDowned: true } },
            type: 'condition', system: { type: 'unconscious' },
          }], { keepId: true })
        } else await wolf.toggleStatusEffect('unconscious', { active: true })
        if (game.actors.get(wolf.id)) await wolf.update({ 'system.attributes.hp.value': 0 }).catch(() => null)
        await until(() => !game.actors.get(wolf.id), 'Unconscious ends the Wolf')
        await settle(160)
        assert.deepEqual([count(staticID('unconscious')), hers(staticID('unconscious'))?.getFlag('dnd5e', 'autoDowned') ?? null, errors], [1, downed || null, []], downed ? "dnd5e's own" : 'put on by hand')
        for (const id of [staticID('unconscious'), PRONE11F, staticID('incapacitated')]) while (hers(id)) await hers(id).delete()
        await elowen.update({ 'system.attributes.hp.value': hp })
      }
      ok("0.65.0, item 134: a druid whose beast dnd5e itself knocked Unconscious comes back Unconscious with dnd5e's own mark on it, by which dnd5e wakes her as she's healed; one put on by hand has none")

      // Row 2c: what can't be put on or taken off at the return never stops the rest of it. Blinded
      // refused as it is put on her: logged by its name, Poisoned after it put on all the same. A
      // condition made meanwhile by another write that lands first, as dnd5e's rider could: nothing
      // logged. Her Poisoned and her concentration from before, gone from the Wolf at a Stunned
      // ending, that can't be taken off her: each logged by its name, the rest of the return made.
      {
        const wolf = await shapeAs()
        await wolf.toggleStatusEffect('blinded', { active: true })
        await wolf.toggleStatusEffect('poisoned', { active: true })
        port.faults.refuseEffect = 'Blinded'
        errors.length = 0
        await back()
        port.faults.refuseEffect = null
        assert.deepEqual([count(BLINDED), count(POISONED), errors.map(args => String(args[0]))], [0, 1, ['sending-stone | Could not keep Blinded on Elowen']],
          'Blinded refused as it is put on her: logged by its name, and Poisoned, after it, on her all the same')
        assert.deepEqual([elowenHall.actorId, elowenForest.actorId, endedOf()?.why, formOf()], ['elowen', 'elowen', 'app', undefined], 'and the rest of the return made')
        await elowen.toggleStatusEffect('poisoned', { active: false })
      }
      {
        const wolf = await shapeAs()
        await wolf.toggleStatusEffect('blinded', { active: true })
        await wolf.toggleStatusEffect('poisoned', { active: true })
        const elsewhere = Hooks.on('createActiveEffect', effect => {
          if ((effect.parent === elowen) && (effect.id === BLINDED)) void elowen.toggleStatusEffect('poisoned', { active: true })
        })
        errors.length = 0
        await back()
        Hooks.off('createActiveEffect', elsewhere)
        await settle(40)
        assert.deepEqual([count(BLINDED), count(POISONED), errors], [1, 1, []],
          'Poisoned made by another write that lands first: hers once, the module\'s own refused, and nothing logged')
        await elowen.toggleStatusEffect('blinded', { active: false })
        await elowen.toggleStatusEffect('poisoned', { active: false })
      }
      {
        const HER_OWN_2C = 'herBarkskinConc2'
        await elowen.toggleStatusEffect('poisoned', { active: true })
        await elowen.createEmbeddedDocuments('ActiveEffect', [{
          _id: HER_OWN_2C, name: 'Concentrating: Barkskin', statuses: ['concentrating'], duration: minutes(60), system: { type: 'concentrating' },
        }], { keepId: true })
        const wolf = await shapeAs()
        await wolf.effects.get(POISONED).delete()
        await settle(40)
        const mark = messages.size
        fxFaults.throwOn.set(POISONED, 'before')
        elowen.endConcentration = async () => { throw new Error('Concentrating: Barkskin could not be ended') }
        errors.length = 0
        try {
          await wolf.toggleStatusEffect('stunned', { active: true })
          await until(() => !game.actors.get(wolf.id), 'the Stunned ending')
          await until(() => count(staticID('stunned')) === 1, 'her Stunned')
          await settle(160)
        } finally {
          fxFaults.throwOn.delete(POISONED)
          delete elowen.endConcentration
        }
        assert.deepEqual(errors.map(args => String(args[0])).sort(),
          ['sending-stone | Could not take Concentrating: Barkskin off Elowen', 'sending-stone | Could not take Poisoned off Elowen'],
          'her Poisoned and her concentration, gone from the Wolf, that can\'t be taken off her: each logged by its name')
        assert.deepEqual([count(POISONED), count(HER_OWN_2C), count(staticID('stunned')), elowenHall.actorId, elowenForest.actorId, endedOf()?.why, linesSince(mark)],
          [1, 1, 1, 'elowen', 'elowen', 'incapacitated', ["<p>Elowen's Wild Shape ends: Elowen is Incapacitated.</p>"]],
          'and the rest of the return made: her Stunned, her tokens hers, the ending noted, the chat line posted')
        for (const id of [POISONED, HER_OWN_2C, staticID('stunned'), staticID('incapacitated')]) while (hers(id)) await hers(id).delete()
      }
      ok("0.58.0: what can't be put on or taken off at the return never stops the rest of it: Blinded refused as it is put on her is logged by its name and Poisoned after it put on; Poisoned made meanwhile by another write that lands first is hers once, nothing logged; her Poisoned and her concentration from before, gone from the Wolf at a Stunned ending, that can't be taken off her are each logged by name, and her Stunned, her tokens, the ending and its chat line are all made")

      // Row 3, 76c: core's other reading of a deleted actor's effects: what was tied to her copy
      // survives the form's deletion; deleted by hand, it goes with the form.
      port.faults.cascadeEffects = true
      try {
        for (const [how, end] of [["the app's return", async () => { await back() }], ["the Gamemaster's sidebar return", async wolf => { await wolf.revertOriginalForm() }]]) {
          const wolf = await shapeAs()
          const b = await begunOn(wolf, `c${++tag11f}`)
          await end(wolf)
          await settle(160)
          movedToHer(b, `${how}, a deleted actor's effects each told of`)
          await endsAll(b, how)
          await b.gone()
        }
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `c${++tag11f}`)
        assert.equal(endedOf(), null, 'nothing ended before the deletion')
        await wolf.delete()
        await until(() => endedOf()?.formId === wolf.id, 'the deletion by hand noted as it settled')
        assert.deepEqual([count(b.concId), b.glow(), count(b.selfId)], [1, null, 1],
          'deleted by hand, a deleted actor\'s effects each told of: the Glow went with the form\'s copy, her concentration comes back keeping up only what was on the form itself')
        await b.gone()
      } finally {
        port.faults.cascadeEffects = false
      }
      ok("0.58.0, item 76, with a deleted actor's effects each told of: on the app's return and the Gamemaster's sidebar return, Rowan's Glow, tied to her copy and no longer listed under the form's, survives the form's deletion; deleted by hand, it goes with the form's copy, and her concentration comes back keeping up only what was on the form")

      // Row 4, 76d: on a return made in Foundry with the canvas not ready, the Glow's tie is sent from
      // inside dnd5e's own hook, with her copies' creation.
      {
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `d${++tag11f}`)
        port.faults.noCanvas = true
        const sentThere = await sentInHook(() => wolf.revertOriginalForm(), { updates: true })
        port.faults.noCanvas = false
        await settle(120)
        assert.deepEqual(sentThere, { created: [[b.concId, b.selfId]], updated: [b.glowId] }, "her copies' creation and the Glow's tie both sent by the time dnd5e's own hook came back")
        movedToHer(b, 'the sidebar return with the canvas not ready')
        await endsAll(b, 'the sidebar return with the canvas not ready')
        await b.gone()
      }

      // Row 5, 76e: a return refused, or one that throws: her copy taken off again, and the Glow
      // tied to the Wolf's copy again before it is, so its deletion ends nothing.
      for (const fault of ['refuseRevert', 'throwOnRevert']) {
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `e${++tag11f}`)
        port.faults[fault] = true
        errors.length = 0
        const it5 = await made(revert())
        assert.deepEqual([refusal(it5), formOf()?.id, count(b.concId), count(b.selfId)], [['failed', 'cancelled', null], wolf.id, 0, 0], `${fault}: still the Wolf, her copies taken off`)
        const glow = b.glow()?.toObject()
        assert.deepEqual([Boolean(glow), glow?.flags.dnd5e.dependentOn, glow?.system.origin.effect], [true, b.concUuid, b.concUuid], `${fault}: the Glow tied to the Wolf's copy again, still on Rowan`)
        errors.length = 0
        await back()
        await settle(120)
        movedToHer(b, `${fault}, then the next return`)
        await endsAll(b, `${fault}, then the next return`)
        await b.gone()
      }

      // Row 6, 76e2: her copy can't be made: logged by its name, once; what it would keep up ended as
      // its end would, the Glow deleted and the effect on herself taken off again; nothing left tied to
      // a concentration that isn't there.
      {
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `f${++tag11f}`)
        port.faults.refuseEffect = 'Concentrating: Moonbeam'
        errors.length = 0
        await back()
        port.faults.refuseEffect = null
        await settle(120)
        assert.deepEqual(errors.map(args => String(args[0])), ['sending-stone | Could not keep Concentrating: Moonbeam on Elowen'], 'logged by its name, once')
        assert.deepEqual([count(b.concId), count(b.selfId), b.glow()], [0, 0, null], 'not on her; the Glow deleted, the effect on herself taken off her')
        const tiedToNothing = Array.from(game.actors.values()).flatMap(actor => Array.from(actor.effects ?? [])).filter(effect => [herUuid(b.concId), b.concUuid].includes(effect.flags?.dnd5e?.dependentOn))
        assert.deepEqual(tiedToNothing, [], 'nothing tied to a concentration that is not there')
        errors.length = 0
        await b.gone()
      }

      // Row 7, 76f: one that has run out on the form is not moved, and the Glow is left as it was.
      {
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `g${++tag11f}`, { data: { duration: { ...minutes(10, 0), expired: true } } })
        await back()
        await settle(120)
        assert.deepEqual([count(b.concId), count(b.selfId), b.glow()?.flags.dnd5e.dependentOn], [0, 0, b.concUuid], 'run out on the form: not on her, the Glow untouched')
        await b.gone()
      }

      // Row 8, 76g: a chain, the Black Bear made in Foundry from the Wolf, then the app's return: the
      // Glow, tied to the Wolf's copy, tied to hers and alive, with a deleted actor's effects each told
      // of or not.
      for (const cascade of [false, true]) {
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `h${++tag11f}`)
        await wolf.transformInto(await fromUuid(uuidOf('Black Bear')), wildshapeSetting())
        const bear = formOf()
        assert.ok(bear && (bear.id !== wolf.id) && bear.effects.get(b.concId), 'the Black Bear made from the Wolf, its copy with it')
        port.faults.cascadeEffects = cascade
        await back()
        port.faults.cascadeEffects = false
        await settle(120)
        assert.deepEqual([game.actors.get(wolf.id), game.actors.get(bear.id)], [undefined, undefined], 'both forms gone')
        movedToHer(b, `a chain${cascade ? ", a deleted actor's effects each told of" : ''}`)
        await endsAll(b, 'a chain')
        await b.gone()
      }
      ok("0.58.0, item 76: on a return made in Foundry with the canvas not ready, her copies' creation and the Glow's tie are both sent from inside dnd5e's own hook; a return refused, or one that throws, takes her copies off again and ties the Glow to the Wolf's copy again first, and the next return moves them; her copy that can't be made is logged once by its name, the Glow deleted and the effect on herself taken off her, nothing left tied to it; one run out on the form is not moved, the Glow untouched; along a chain, a Black Bear made in Foundry from the Wolf, the Glow tied to the Wolf's copy is tied to hers and alive, with a deleted actor's effects told of or not")

      // Row 9, 76h: the two copies of a concentration of hers from before end together while she is
      // shaped, on the bridge's next look: ended on the Wolf, hers ends, its Bless on Rowan with it,
      // before any return; ended on her own actor, the Wolf's copy ends; ended from the app, each copy
      // is ended once, by the command, the bridge's look waiting on her queue, nothing logged; on a
      // second Gamemaster's client, nothing is ended.
      {
        const HER_OWN = 'herBarkskinConc9'
        const BLESS = 'blessOnRowan0009'
        const concentrating = async () => {
          await elowen.createEmbeddedDocuments('ActiveEffect', [{
            _id: HER_OWN, name: 'Concentrating: Barkskin', statuses: ['concentrating'], duration: minutes(60), system: { type: 'concentrating' },
          }], { keepId: true })
          await rowan.createEmbeddedDocuments('ActiveEffect', [{
            _id: BLESS, name: 'Bless', disabled: false, duration: minutes(1),
            system: { origin: { effect: herUuid(HER_OWN) } }, flags: { dnd5e: { dependentOn: herUuid(HER_OWN) } },
          }], { keepId: true })
          const wolf = await shapeAs()
          assert.ok(wolf.effects.get(HER_OWN), 'her concentration carried onto the Wolf')
          return wolf
        }
        errors.length = 0
        let wolf = await concentrating()
        await wolf.endConcentration(HER_OWN)
        // Both waited for: what hers keeps up is deleted a turn of the event loop after hers is.
        await until(() => !elowen.effects.get(HER_OWN) && !rowan.effects.get(BLESS), "hers ended at the bridge's next look, its Bless with it")
        assert.deepEqual([formOf()?.id, Boolean(rowan.effects.get(BLESS))], [wolf.id, false], 'ended on the Wolf: hers ended too, its Bless with it, while she is still the Wolf')
        await back()
        await settle(80)
        assert.deepEqual([count(HER_OWN), characterSheet(elowen).concentration.effects], [0, []], 'ended on the Wolf: not back on her after the return')
        wolf = await concentrating()
        await elowen.endConcentration(HER_OWN)
        await until(() => !wolf.effects.get(HER_OWN), "the Wolf's copy ended at the bridge's next look")
        assert.deepEqual([formOf()?.id, Boolean(rowan.effects.get(BLESS)), count(HER_OWN)], [wolf.id, false, 0], 'ended on her own actor: the Wolf\'s copy ended too, while she is still the Wolf')
        await back()
        await settle(80)
        assert.equal(count(HER_OWN), 0, 'ended on her own actor: not back on her after the return')
        // From the app, the write to her own copy slow: the bridge's look waits on her queue, so the
        // command alone ends each.
        wolf = await concentrating()
        const campaignsWere = getCampaigns().map(each => ({ ...each, characters: [...each.characters], groups: [...each.groups] }))
        const rollsOff = campaignsWere.some(each => !each.rolls)
        if (rollsOff) await campaignAs({ rolls: true })
        const realEnd = elowen.endConcentration
        let endsOfHers = 0
        elowen.endConcentration = async function (...args) {
          endsOfHers++
          await settle(60)
          return realEnd.apply(this, args)
        }
        let ended9
        try {
          ended9 = await made({ id: `begun9-${++tag11f}`, actorId: 'elowen', kind: 'endConcentration', concentration: { effect: HER_OWN }, mode: 0, explicit: false, extras: [], dice: [] })
          await settle(160)
        } finally {
          elowen.endConcentration = realEnd
        }
        if (rollsOff) {
          const hellos = sent('bridge.hello').length
          await game.settings.set('sending-stone', 'campaigns', campaignsWere)
          await until(() => sent('bridge.hello').length > hellos, 'the hello after the campaigns are put back')
          await settle()
        }
        assert.deepEqual([ended9.result.status, count(HER_OWN), Boolean(wolf.effects.get(HER_OWN)), Boolean(rowan.effects.get(BLESS)), endsOfHers, errors],
          ['done', 0, false, false, 1, []], 'ended from the app while shaped: both copies ended, hers once, by the command; nothing logged')
        await back()
        // Returned in Foundry, a deleted actor's effects each told of: the Wolf's copy goes with the
        // Wolf, and hers stays, with its Bless.
        wolf = await concentrating()
        port.faults.cascadeEffects = true
        try {
          await wolf.revertOriginalForm()
          await until(() => !game.actors.get(wolf.id), 'the Wolf gone')
          await settle(160)
        } finally {
          port.faults.cascadeEffects = false
        }
        assert.deepEqual([count(HER_OWN), Boolean(rowan.effects.get(BLESS))], [1, true], "returned in Foundry, a deleted actor's effects each told of: hers stays, with its Bless")
        await elowen.endConcentration(HER_OWN)
        // A second Gamemaster's client, not the bridge: nothing is ended there; the bridge, at its
        // next look.
        wolf = await concentrating()
        const other = users.get('gm9') ?? user('gm9', 'Other Gamemaster', true)
        other.isActiveGM = false
        as('gm9')
        await wolf.endConcentration(HER_OWN)
        await settle(80)
        as('gm')
        assert.deepEqual([count(HER_OWN), Boolean(rowan.effects.get(BLESS))], [1, true], "a second Gamemaster's client ends nothing")
        await Hooks.callAll('updateActor', wolf, {}, {}, 'gm9')
        await until(() => !elowen.effects.get(HER_OWN), "the bridge's look ending hers")
        // Its fetching stopped while this client wasn't the bridge: the next hello starts it again.
        await hello()
        await back()
        assert.deepEqual(errors, [], 'nothing logged')
        for (const effect of [elowen.effects.get(HER_OWN), rowan.effects.get(BLESS)]) if (effect) await effect.delete()
      }
      ok("0.58.0, item 76: while she is shaped the two copies of a concentration of hers from before end together, on the bridge's next look: ended on the Wolf, hers ends with its Bless on Rowan before any return; ended on her own actor, the Wolf's copy ends; ended from the app, the command ends each once, the bridge's look waiting on her queue, nothing logged; returned in Foundry with a deleted actor's effects each told of, hers stays; a second Gamemaster's client ends nothing, the bridge at its next look")

      // Row 10, 76i: never moved: under a Polymorph; on the Wolf's own item; one the form was made
      // with; and a form recorded before 0.49.0, with no formEffects.
      {
        const ape = await (async () => {
          await elowen.transformInto(await fromUuid(uuidOf('Giant Ape')), polymorphSetting())
          return formOf()
        })()
        const b = await begunOn(ape, `i${++tag11f}`)
        assert.deepEqual([recordOf(ape).kind, snapshot(ape, elowen).form.moved], ['other', []], 'a Polymorph: nothing moved')
        as('alice')
        await ape.revertOriginalForm()
        await settle(40)
        as('gm')
        await Hooks.callAll('updateActor', ape, LEFTOVER_UPDATE, {}, 'alice')
        await until(() => !game.actors.get(ape.id), 'the leftover ape deleted by the bridge')
        await hello()
        assert.deepEqual([count(b.concId), b.glow()?.flags.dnd5e.dependentOn], [0, b.concUuid], "a Polymorph's leftover: nothing of it on her, the Glow neither ended nor tied to her")
        await b.gone()
      }
      {
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `j${++tag11f}`, { data: { flags: { dnd5e: { item: { type: 'weapon', id: 'mmBite0000000000', uuid: `${wolf.uuid}.Item.mmBite0000000000` } } } } })
        await back()
        await settle(120)
        assert.deepEqual([count(b.concId), count(b.selfId), b.glow()?.flags.dnd5e.dependentOn], [0, 0, b.concUuid], "on the Wolf's own Bite: not moved, ending with the form")
        await b.gone()
      }
      {
        const SAVED = 'wolfSavedConc000'
        wolfSource.effects.push({ _id: SAVED, name: 'Concentrating: Moonbeam', statuses: ['concentrating'], flags: { dnd5e: { item: { type: 'spell', id: MOONBEAM } } } })
        const wolf = await shapeAs()
        wolfSource.effects.length = 0
        assert.ok(recordOf(wolf).baseline.formEffects.includes(SAVED), "a Wolf saved concentrating: its concentration among the record's formEffects")
        await back()
        await settle(120)
        assert.equal(count(SAVED), 0, 'one the form was made with: not moved')
      }
      {
        const wolf = await shapeAs()
        await wolf.update({ 'flags.sending-stone.form.baseline.-=formEffects': null })
        assert.equal(recordOf(wolf).baseline.formEffects, undefined, 'a form recorded as before 0.49.0')
        const b = await begunOn(wolf, `k${++tag11f}`)
        await back()
        await settle(120)
        assert.deepEqual([count(b.concId), count(b.selfId)], [0, 0], 'a form recorded with no formEffects: nothing moved')
        await b.gone()
      }
      ok("0.58.0, item 76: never moved: a concentration begun under a Polymorph (its leftover deleted, the Glow neither ended nor tied to her), one on the Wolf's own Bite, one the Wolf was saved with, and one on a form recorded with no formEffects")

      // Row 1b: what it keeps up on Rowan with its origin the Wolf's copy of the spell's activity, as a
      // module may write one (dnd5e's and Midi-QOL's name the concentration): its origin names her own
      // Moonbeam's activity after the return, as an effect carried onto her does, and it ends with hers.
      {
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `p${++tag11f}`)
        const MARKED = `begunMark${tag11f}`.padEnd(16, '0')
        await rowan.createEmbeddedDocuments('ActiveEffect', [{
          _id: MARKED, name: 'Moonbeam (Marked)', disabled: false, duration: minutes(10, 588),
          origin: `${wolf.uuid}.Item.${MOONBEAM}.Activity.moonbeamSave0000`, flags: { dnd5e: { dependentOn: b.concUuid } },
        }], { keepId: true })
        await back()
        await settle(120)
        const marked = rowan.effects.get(MARKED)?.toObject()
        assert.deepEqual([marked?.origin, marked?.flags.dnd5e.dependentOn], [HER_ACTIVITY, herUuid(b.concId)], "its origin names her own Moonbeam's activity, its tie her copy")
        await endsAll(b, 'its origin the Wolf\'s activity')
        assert.equal(rowan.effects.get(MARKED) ?? null, null, 'gone with hers')
        await b.gone()
      }

      // Row 6b, 76e2 on her player's own return: her copy can't be made on her player's client, which
      // logs it once and takes what it kept up on herself off her; the bridge, before it deletes the
      // leftover, ends the Wolf's copy through dnd5e's own, so the Glow goes with it and nothing is
      // left tied to a copy that is gone. Two updates of the leftover heard one after the other, the
      // second while the first is seen to, make one request to delete it and end the Wolf's copy once.
      {
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `l${++tag11f}`)
        errors.length = 0
        as('alice')
        port.faults.refuseEffect = 'Concentrating: Moonbeam'
        try {
          await wolf.revertOriginalForm()
          await settle(40)
        } finally {
          port.faults.refuseEffect = null
          as('gm')
        }
        let deletions = 0
        wolf.delete = function (...args) {
          deletions++
          return Object.getPrototypeOf(this).delete.apply(this, args)
        }
        const mark = fxWrites.length
        leftover(wolf)
        leftover(wolf)
        await until(() => !game.actors.get(wolf.id), 'the leftover deleted by the bridge')
        await settle(160)
        delete wolf.delete
        // Its fetching stopped while this client was her player's: the next hello starts it again.
        await hello()
        assert.deepEqual(errors.map(args => String(args[0])), ['sending-stone | Could not keep Concentrating: Moonbeam on Elowen'], "her player's own return: logged by its name, once")
        assert.deepEqual([count(b.concId), count(b.selfId), b.glow()], [0, 0, null], "her player's own return: not on her; the Wolf's copy ended by the bridge, the Glow with it")
        const tiedToNothing = Array.from(game.actors.values()).flatMap(actor => Array.from(actor.effects ?? [])).filter(effect => [herUuid(b.concId), b.concUuid].includes(effect.flags?.dnd5e?.dependentOn))
        assert.deepEqual(tiedToNothing, [], "her player's own return: nothing tied to a concentration that is not there")
        assert.deepEqual([deletions, fxWrites.slice(mark).filter(write => (write.op === 'delete') && (write.id === b.concId)).length], [1, 1],
          'two updates of the leftover: one request to delete it, the Wolf\'s copy ended once')
        errors.length = 0
        await b.gone()
      }

      // Row 8b: a Glow tied since to another concentration, Rowan's own, that dnd5e's registry still
      // lists under the Wolf's copy, as it forgets a dependent only as it is deleted: neither tied to
      // her copy nor written by the return, and it ends with Rowan's, not hers.
      {
        const ROWAN_OWN = `rowanOwn${++tag11f}`.padEnd(16, '0')
        await rowan.createEmbeddedDocuments('ActiveEffect', [{
          _id: ROWAN_OWN, name: 'Concentrating: Bless', statuses: ['concentrating'], duration: minutes(1), system: { type: 'concentrating' },
        }], { keepId: true })
        const rowansOwn = rowan.effects.get(ROWAN_OWN).uuid
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `n${tag11f}`)
        await b.glow().update({ 'flags.dnd5e.dependentOn': rowansOwn, 'system.origin.effect': rowansOwn })
        assert.ok(wolf.effects.get(b.concId).getDependents().includes(b.glow()), "the Glow still listed under the Wolf's copy")
        const mark = fxWrites.length
        await back()
        await settle(120)
        const glow = b.glow()?.toObject()
        assert.deepEqual([count(b.concId), glow?.flags.dnd5e.dependentOn, glow?.system.origin.effect, fxWrites.slice(mark).filter(write => write.id === b.glowId)],
          [1, rowansOwn, rowansOwn, []], "tied since to Rowan's own: left tied to it, nothing written of it")
        await elowen.endConcentration(b.concId)
        assert.ok(b.glow(), "her copy ended: Rowan's Glow stays")
        await rowan.endConcentration(ROWAN_OWN)
        assert.equal(b.glow(), null, 'gone with Rowan\'s own')
        await b.gone()
      }

      // Row 6c: on her player's own return, the bridge's reading of the leftover throws as it sees to
      // what began in it: logged once, and the leftover deleted all the same, as before 0.58.0.
      {
        const wolf = await shapeAs()
        const b = await begunOn(wolf, `o${++tag11f}`)
        as('alice')
        try {
          await wolf.revertOriginalForm()
          await settle(40)
        } finally {
          as('gm')
        }
        errors.length = 0
        const itemsWere = Object.getOwnPropertyDescriptor(wolf, 'items')
        Object.defineProperty(wolf, 'items', { configurable: true, get() { throw new Error('This leftover cannot be read') } })
        try {
          leftover(wolf)
        } finally {
          Object.defineProperty(wolf, 'items', itemsWere)
        }
        await until(() => !game.actors.get(wolf.id), 'the leftover deleted all the same')
        await settle(160)
        await hello()
        assert.deepEqual(errors.map(args => [String(args[0]), String(args[1]?.message)]), [[`sending-stone | Could not keep what Elowen began as ${wolf.name}`, 'This leftover cannot be read']],
          'the throw logged once, by her name and the form\'s')
        assert.deepEqual([count(b.concId), b.glow()?.flags.dnd5e.dependentOn], [1, b.concUuid], 'her copy, made by her player\'s client, on her; the Glow left as it was')
        errors.length = 0
        await b.gone()
      }
      ok("0.58.0, item 76: what it keeps up on Rowan with its origin the Wolf's copy of the spell's activity names her own after the return, and ends with hers; her copy that can't be made on her player's own return is logged once by its name, the bridge ending the Wolf's copy before it deletes the leftover, the Glow with it, nothing left tied to it; two updates of the leftover heard one after the other make one request to delete it and end the Wolf's copy once; a Glow tied since to Rowan's own concentration, though still listed under the Wolf's copy, is neither tied to her copy nor written, and ends with Rowan's; where the bridge's reading of a leftover throws as it sees to what began in it, that is logged once and the leftover deleted all the same")

      // Row 12, item 77: one of her own effects the Wolf carried, changed on the Wolf, comes back as
      // the Wolf left it; one changed on her own actor meanwhile is left as it is.
      {
        const { faults: effectFaults } = await import('./effects-core.mjs')
        const [LS, GUARD, CONC, SELF] = ['herLongstrider77', 'herGuardian77000', 'herConc77e000000', 'herSelf77e000000']
        const startOf = time => ({ time, combat: null, combatant: null, initiative: null, round: null, turn: null })
        const sameJSON = (a, b) => JSON.stringify(a) === JSON.stringify(b)
        const own = data => elowen.createEmbeddedDocuments('ActiveEffect', [{ disabled: false, duration: minutes(60, 1800), start: startOf(game.time.worldTime - 100), ...data }], { keepId: true })
        const updatesOf = (mark, id) => port.effectWrites.slice(mark).filter(write => (write.actor === 'elowen') && (write.op === 'update') && write.data.some(each => each._id === id))
        await own({ _id: LS, name: 'Longstrider', changes: [{ key: 'system.attributes.movement.walk', mode: 2, value: '10' }] })
        // 77a: applied again on the Wolf, as dnd5e 5 refreshes an effect it finds there.
        let wolf = await shapeAs()
        await wolf.effects.get(LS).update({ duration: minutes(60), start: startOf(game.time.worldTime), disabled: false, flags: { dnd5e: { refreshed: 1 } } })
        await until(() => recordOf(wolf).changed?.[LS], "77a: the change noted on the Wolf's record")
        assert.deepEqual(recordOf(wolf).changed, { [LS]: { duration: true, start: true, disabled: true, flags: true } }, "77a: the fields noted on the Wolf's record")
        let left = wolf.effects.get(LS).toObject()
        await back()
        await settle(80)
        let mine = hers(LS).toObject()
        assert.deepEqual([mine.duration, mine.start, mine.disabled, mine.flags?.dnd5e?.refreshed], [left.duration, left.start, false, 1], '77a: applied again on the Wolf, hers comes back with its new time and flags')
        // 77b: turned off, and a change edited, on the Wolf.
        wolf = await shapeAs()
        await wolf.effects.get(LS).update({ disabled: true })
        await wolf.effects.get(LS).update({ changes: [{ key: 'system.attributes.movement.walk', mode: 2, value: '20' }] })
        await until(() => recordOf(wolf).changed?.[LS]?.disabled && recordOf(wolf).changed[LS].changes, '77b: both changes noted')
        await back()
        await settle(80)
        assert.deepEqual([hers(LS).disabled, hers(LS).toObject().changes[0].value], [true, '20'], '77b: turned off and edited on the Wolf, hers comes back so')
        await hers(LS).update({ disabled: false })
        // 77c: changed on her own actor meanwhile, untouched on the Wolf: nothing written over it.
        wolf = await shapeAs()
        await hers(LS).update({ name: 'Longstrider (hers)' })
        assert.equal(recordOf(wolf).changed, undefined, '77c: a change to her own actor noted nowhere')
        let mark = port.effectWrites.length
        await back()
        await settle(80)
        assert.deepEqual([hers(LS).name, updatesOf(mark, LS)], ['Longstrider (hers)', []], '77c: changed on her own actor, untouched on the Wolf: left as it is, nothing written')
        // 77d: the Wolf's copies started afresh as the Wolf is made: nothing noted, nothing written.
        await hers(LS).update({ start: startOf(game.time.worldTime - 50) })
        const startWas = hers(LS).toObject().start
        port.faults.resetEffectStart = true
        try {
          wolf = await shapeAs()
        } finally {
          port.faults.resetEffectStart = false
        }
        assert.deepEqual([recordOf(wolf).changed, sameJSON(wolf.effects.get(LS).toObject().start, startWas)], [undefined, false], "77d: the Wolf's copy started afresh as it was made, noted nowhere")
        mark = port.effectWrites.length
        await back()
        await settle(80)
        assert.deepEqual([hers(LS).toObject().start, updatesOf(mark, LS)], [startWas, []], '77d: her start as it was, nothing written')
        // 77e: as Midi-QOL re-points a copied dependent to the form's copy of its concentration (its
        // Hooks.ts:360-366), her effect tied to her concentration is changed on the Wolf: it comes back
        // tied to her own, and ends with it.
        await own({ _id: CONC, name: 'Concentrating: Barkskin', statuses: ['concentrating'], system: { type: 'concentrating' } })
        await own({ _id: SELF, name: 'Barkskin', flags: { dnd5e: { dependentOn: herUuid(CONC) } } })
        wolf = await shapeAs()
        await wolf.effects.get(SELF).update({ 'flags.dnd5e.dependentOn': wolf.effects.get(CONC).uuid })
        await until(() => recordOf(wolf).changed?.[SELF]?.flags, '77e: the re-pointing noted')
        await back()
        await settle(80)
        assert.equal(hers(SELF)?.flags.dnd5e.dependentOn, herUuid(CONC), "77e: re-pointed on the Wolf to the Wolf's copy, hers comes back tied to her own concentration")
        await elowen.endConcentration(CONC)
        assert.deepEqual([count(CONC), count(SELF)], [0, 0], '77e: ending hers ends it')
        // 77f: changed on the Wolf, then the Black Bear made in Foundry from it, returned from the Bear.
        wolf = await shapeAs()
        await wolf.effects.get(LS).update({ disabled: true })
        await until(() => recordOf(wolf).changed?.[LS]?.disabled, "77f: noted on the Wolf's record")
        await wolf.transformInto(await fromUuid(uuidOf('Black Bear')), wildshapeSetting())
        const bear = formOf()
        assert.deepEqual([bear?.id !== wolf.id, recordOf(bear)?.changed], [true, { [LS]: { disabled: true } }], "77f: the Black Bear's record keeps what the Wolf's noted")
        await back()
        await settle(80)
        assert.equal(hers(LS).disabled, true, '77f: returned from the Black Bear, hers comes back turned off')
        await hers(LS).update({ disabled: false })
        // 77g: one whose write throws: logged by its name, the rest written. And one changed on the
        // Wolf, then taken off it: taken off her, never written first.
        await own({ _id: GUARD, name: 'Guardian', changes: [] })
        wolf = await shapeAs()
        await wolf.effects.get(LS).update({ disabled: true })
        await wolf.effects.get(GUARD).update({ disabled: true })
        await until(() => recordOf(wolf).changed?.[LS]?.disabled && recordOf(wolf).changed[GUARD]?.disabled, '77g: both noted')
        effectFaults.throwOn.set(GUARD, true)
        errors.length = 0
        try {
          await back()
          await settle(80)
        } finally {
          effectFaults.throwOn.delete(GUARD)
        }
        assert.deepEqual([errors.map(args => String(args[0])), hers(LS).disabled, hers(GUARD).disabled], [['sending-stone | Could not keep Guardian on Elowen'], true, false],
          '77g: the one whose write throws logged by its name, the rest written')
        errors.length = 0
        await hers(LS).update({ disabled: false })
        wolf = await shapeAs()
        await wolf.effects.get(GUARD).update({ disabled: true })
        await wolf.effects.get(GUARD).delete()
        mark = port.effectWrites.length
        await back()
        await settle(80)
        assert.deepEqual([count(GUARD), updatesOf(mark, GUARD)], [0, []], '77g: changed on the Wolf, then taken off it: taken off her, never written first')
        // 77h: turned off and on again on the Wolf, noted, but as hers: nothing written. One changed on
        // the Wolf, then run out on it: taken off her, never written first. And neither a write the
        // module makes itself, as its own, nor a change to a status effect's own (her Poisoned), which
        // comes back by its condition, is noted.
        await own({ _id: GUARD, name: 'Guardian', changes: [] })
        await elowen.toggleStatusEffect('poisoned', { active: true })
        wolf = await shapeAs()
        await wolf.effects.get(LS).update({ disabled: true })
        await wolf.effects.get(LS).update({ disabled: false })
        await wolf.effects.get(GUARD).update({ disabled: true })
        await wolf.effects.get(GUARD).update({ 'duration.expired': true })
        await wolf.effects.get(POISONED).update({ name: 'Poisoned (worse)' })
        const lsName = hers(LS).name
        await wolf.effects.get(LS).update({ name: 'Longstrider (its own)' }, OWN)
        await wolf.effects.get(LS).update({ name: lsName }, OWN)
        await until(() => recordOf(wolf).changed?.[LS]?.disabled && recordOf(wolf).changed[GUARD]?.duration, '77h: the changes noted')
        await settle(40)
        assert.deepEqual([recordOf(wolf).changed[LS], recordOf(wolf).changed[POISONED]], [{ disabled: true }, undefined],
          "77h: the module's own write on the Wolf, and the change to her Poisoned there, noted nowhere")
        mark = port.effectWrites.length
        await back()
        await settle(80)
        assert.deepEqual([hers(LS).disabled, hers(LS).name, updatesOf(mark, LS), count(GUARD), updatesOf(mark, GUARD), hers(POISONED)?.name], [false, lsName, [], 0, [], 'Poisoned'],
          '77h: turned off and on again on the Wolf, hers as it was, nothing written; changed and then run out on the Wolf, taken off her, never written first; her Poisoned as it was')
        await elowen.toggleStatusEffect('poisoned', { active: false })
        for (const id of [LS, GUARD, CONC, SELF]) if (hers(id)) await hers(id).delete()
      }
      ok("0.58.0, item 77: one of her own effects the Wolf carried comes back as the Wolf left it: applied again with a new time and flags, turned off, a change edited; one changed on her own actor meanwhile is left as it is, and one the Wolf's making started afresh noted nowhere, nothing written; one re-pointed on the Wolf to the Wolf's copy of her concentration comes back tied to her own and ends with it; along a chain, the Black Bear's record keeps what the Wolf's noted; one whose write throws is logged by its name and the rest written; one changed and then taken off the Wolf, or run out on it, is taken off her, never written first; one turned off and on again on the Wolf is left as it is, nothing written; and neither the module's own write on the Wolf nor a change to a status effect's own there is noted")
    }

    // 11g. A spell's card from Wild Shape (module 0.59.0, item 133), in both runs: as a form is
    // deleted, the bridge points its chat cards of her own items at her own copy. Her Moonbeam is
    // given a save activity with its damage here alone, taking no concentration of its own (11f's
    // rows begin hers), and the app is sent the item's name, found as dnd5e finds it, as on every
    // message in every harness since module 0.60.0 (dice-core.mjs's `associatedItem`); chat sent to the
    // app, and the campaign's rolls and attacks on for the app's use and its damage. All as they were
    // after.
    {
      const { messageWrites } = await import('./dice-core.mjs')
      const { Item5e } = await import('./activity5e.mjs')
      const { endedForms, speakerCharacterId } = await import(`${MODULE}/scripts/characters.mjs`)
      const ACT = 'moonbeamSave0000'
      const ROWAN_MOONBEAM = 'Actor.rowan.Item.rowanMoonbeam000'
      const formMoonbeam = form => `${form.uuid}.Item.${MOONBEAM}`
      /**
       * Her Moonbeam's copy on a form, with its id, as a Circle of the Moon druid's form keeps it by its
       * spell list (dnd5e's Wild Shape preset); Elowen isn't one, so her form is given it here, for a
       * card's buttons to find before the return and for the app's use.
       */
      const withMoonbeam = form => {
        form.items.set(MOONBEAM, new Item5e(form, foundry.utils.deepClone(elowen.items.get(MOONBEAM)._source)))
        return form
      }
      const herMoonbeam = elowen.items.get(MOONBEAM)
      const campaignWas = (({ rolls, attacks }) => ({ rolls, attacks }))(getCampaigns()[0])
      const chatWas = settings.get('chatEvents')
      elowen.items.set(MOONBEAM, new Item5e(elowen, {
        ...foundry.utils.deepClone(herMoonbeam._source),
        activities: [{ id: ACT, type: 'save', name: 'Save', save: ['con'], dc: 13, concentration: false, damage: [{ number: 2, denomination: 10, types: ['radiant'], scaling: 1 }] }],
      }))
      settings.set('chatEvents', true)
      await campaignAs({ rolls: true, attacks: true })
      /** Foundry's ChatMessage#speakerActor, read each time, as `foundryLike` reads it in case 10. */
      const readsSpeaker = message => Object.defineProperty(message, 'speakerActor', { configurable: true, get() {
        const { scene: sceneId, token: tokenId, actor: actorId } = this.speaker ?? {}
        const placed = (sceneId && tokenId) ? game.scenes.get(sceneId)?.tokens?.get(tokenId) : null
        return placed?.actor ?? game.actors.get(actorId) ?? null
      } })
      /**
       * A card of an item, by an actor, as dnd5e makes one: a use's, or with `rolledFrom` a damage roll
       * from that use's card; dnd5e's `system` alone (mixin.mjs:171-182, :776, :884 of 6.0.5), its
       * `concentration` the one given; spoken by the token given, or by the actor alone, as a use from
       * the app while the Gamemaster views another scene is, or by the `speaker` given whole; with
       * `usage`, the app's use's (`flags["sending-stone"].usage`).
       */
      const cardOf = async (by, itemUuid, { token = null, concentration = null, rolledFrom = null, kind = 'save', activity = ACT, type = 'spell', speaker: given = null, usage = null } = {}) => {
        const item = { type, id: itemUuid.split('.').at(-1), uuid: itemUuid }
        const act = { type: kind, id: activity, uuid: `${itemUuid}.Activity.${activity}` }
        const speaker = given ?? { actor: by.id, ...(token && { token: token.id, scene: token.parent.id }), alias: by.name }
        const data = rolledFrom ? { type: 'damage', system: { item, activity: act, origin: rolledFrom.id } } : { type: 'usage', system: { item, activity: act, concentration, scaling: 0, effects: [] } }
        if (usage) data.flags = { ...data.flags, 'sending-stone': { usage } }
        return readsSpeaker(await ChatMessage.create({ speaker, ...data }))
      }
      /** dnd5e's item and activity uuids on a card; and in the flags dnd5e 5 kept them in, which nothing writes. */
      const refsOf = message => [message.system?.item?.uuid, message.system?.activity?.uuid]
      const flagged = message => [message.flags?.dnd5e?.item?.uuid, message.flags?.dnd5e?.activity?.uuid]
      const asStored = message => JSON.stringify([message.speaker, message.flags, message.system])
      const updatedOf = (from, message) => sent('chat.message.updated').filter(e => (app.events.indexOf(e) >= from) && (e.data.message.id === message.id)).at(-1)?.data.message
      /**
       * dnd5e's lookup of a card's item and activity (its documents/chat-message.mjs's
       * getAssociatedItem and getAssociatedActivity), by `system`'s uuids: the item by fromUuidSync, its
       * activity by the id that ends the activity's uuid, with no other way to it, as these cards store
       * no item data. Not the stand-in's getAssociatedActivity, which finds hers by id on the speaker's
       * actor whatever the uuid says.
       */
      const asDnd5eFinds = message => {
        const itemUuid = message.system?.item?.uuid
        const activityUuid = message.system?.activity?.uuid
        const item = fromUuidSync(itemUuid, { strict: false }) ?? null
        return { item, activity: item?.system.activities.get(String(activityUuid).split('.').at(-1)) ?? null }
      }
      const use = () => made({ id: `use-${++ids}`, actorId: 'elowen', kind: 'use', item: MOONBEAM, activity: ACT, targets: [], slot: null })
      const damage = used => made({ id: `dmg-${++ids}`, actorId: 'elowen', kind: 'damage', use: used.command.id,
        dice: (used.result.damage?.rolls ?? []).flatMap(roll => roll.dice).map(({ faces, number }) => ({ faces, results: Array.from({ length: number }, () => 3) })) })
      const rolledOf = it => messages.get(it.result.messageId)
      const unknown = ['failed', 'unknown', null]
      let tag11g = 0
      try {
        // Row 1: every ending. Two cards of her Moonbeam by the Wolf, one by its token and one with no
        // token, and a damage roll from the second; a card of the Wolf's Bite; and Rowan's of his own.
        for (const [how, end] of Object.entries(everyEnding)) {
          await elowen.items.get(LUCKY_ID).update({ 'system.uses.spent': 0 })
          const wolf = await shapeAs()
          const b = await begunOn(wolf, `q${++tag11g}`)
          const byToken = await cardOf(wolf, formMoonbeam(wolf), { token: elowenHall, concentration: b.concId })
          const bare = await cardOf(wolf, formMoonbeam(wolf), { concentration: b.concId })
          const rolled = await cardOf(wolf, formMoonbeam(wolf), { rolledFrom: bare })
          const bite = await cardOf(wolf, `${wolf.uuid}.Item.mmBite0000000000`, { kind: 'attack', activity: 'xWlMeXFjELfSUWX9', type: 'weapon' })
          const rowans = await cardOf(rowan, ROWAN_MOONBEAM)
          const left = [bite, rowans].map(asStored)
          const [mark, from] = [messageWrites.batches.length, app.events.length]
          await end(wolf)
          await settle(160)
          if (how === 'a change') await back()
          assert.deepEqual([byToken, bare, rolled].map(refsOf), Array(3).fill([HER_MOONBEAM, HER_ACTIVITY]), `${how}: both cards and the damage roll name her own Moonbeam and its activity`)
          assert.deepEqual([byToken, bare, rolled].map(flagged), Array(3).fill([undefined, undefined]), `${how}: no uuid written into dnd5e 5's flags`)
          assert.deepEqual([byToken.speaker, bare.speaker, rolled.speaker],
            [{ actor: 'elowen', token: elowenHall.id, scene: 'hall', alias: wolf.name }, { actor: 'elowen', alias: wolf.name }, { actor: 'elowen', alias: wolf.name }],
            `${how}: their speaker's actor hers, its alias and token kept`)
          assert.deepEqual([bare.system?.concentration ?? null, Boolean(hers(b.concId))], [b.concId, true], `${how}: the concentration a card names, by its id, hers`)
          assert.deepEqual([bite, rowans].map(asStored), left, `${how}: the Wolf's Bite's card and Rowan's untouched`)
          assert.deepEqual(messageWrites.batches.slice(mark), [{ user: 'gm', ids: [byToken.id, bare.id, rolled.id] }], `${how}: in one write, from the bridge`)
          for (const card of [byToken, bare]) {
            const told = updatedOf(from, card)
            assert.deepEqual([told?.dnd5e?.item?.uuid, told?.dnd5e?.item?.name, told?.character], [HER_MOONBEAM, 'Moonbeam', 'elowen'], `${how}: the app sent it updated, Moonbeam, hers`)
          }
          endedForms.delete(wolf.id)
          assert.deepEqual([speakerCharacterId(bare, getCampaigns()[0]), speakerCharacterId({ speaker: { actor: wolf.id }, speakerActor: null }, getCampaigns()[0])], ['elowen', null],
            `${how}: the one with no token hers with the Wolf's id forgotten, as a reload leaves it, where one naming the Wolf would be no one's`)
          endedForms.set(wolf.id, 'elowen')
          await b.gone()
        }
        await elowen.items.get(LUCKY_ID).update({ 'system.uses.spent': luckyWas })
        // Row 1, what isn't the form's, on the app's return: a card of the Wolf's copy of her Moonbeam
        // spoken by Rowan, and one by an alias alone, keep their speaker; a use's card whose usage.actor
        // names Rowan keeps it, where the Wolf's is made hers; each one's uuids hers.
        {
          const wolf = await shapeAs()
          const byRowan = await cardOf(rowan, formMoonbeam(wolf))
          const byAlias = await cardOf(null, formMoonbeam(wolf), { speaker: { alias: 'A voice in the wood' } })
          const rowansUse = await cardOf(wolf, formMoonbeam(wolf), { usage: { actor: rowan.uuid, path: 'dnd5e' } })
          const wolfsUse = await cardOf(wolf, formMoonbeam(wolf), { usage: { actor: wolf.uuid, path: 'dnd5e' } })
          const spoken = [byRowan, byAlias].map(card => foundry.utils.deepClone(card.speaker))
          await back()
          await settle(160)
          assert.deepEqual([byRowan, byAlias, rowansUse, wolfsUse].map(refsOf), Array(4).fill([HER_MOONBEAM, HER_ACTIVITY]), 'what isn\'t the form\'s: each card names her own Moonbeam and its activity')
          assert.deepEqual([byRowan, byAlias].map(card => card.speaker), spoken, 'one spoken by Rowan, and one by an alias alone, keep their speaker')
          assert.deepEqual([rowansUse, wolfsUse].map(card => card.flags['sending-stone'].usage.actor), [rowan.uuid, elowen.uuid], "a use's naming Rowan keeps its usage.actor, the Wolf's made hers")
        }
        // Row 1, a Wild Shape with no hours: Fern's, a 2014 druid's, made in Foundry, whose form's record
        // has `hours` null (no 2024 rules): its card of her own Moonbeam pointed at hers as it goes.
        fern.items.set(MOONBEAM, new Item5e(fern, foundry.utils.deepClone(elowen.items.get(MOONBEAM)._source)))
        try {
          await fern.transformInto(await fromUuid(uuidOf('Wolf')), wildshapeSetting())
          const fernWolf = formOf(fern)
          assert.deepEqual([recordOf(fernWolf)?.kind, recordOf(fernWolf)?.hours], ['wildShape', null], "Fern's Wild Shape, with no hours")
          const card = await cardOf(fernWolf, `${fernWolf.uuid}.Item.${MOONBEAM}`)
          await fernWolf.revertOriginalForm()
          await settle(160)
          assert.deepEqual([game.actors.get(fernWolf.id), ...refsOf(card), card.speaker.actor], [undefined, `${fern.uuid}.Item.${MOONBEAM}`, `${fern.uuid}.Item.${MOONBEAM}.Activity.${ACT}`, 'fern'],
            "a Wild Shape with no hours: Fern's card of her Moonbeam hers as the form goes")
        } finally {
          fern.items.delete(MOONBEAM)
        }
        ok(`0.59.0, item 133: as the Wolf goes, its cards of her own Moonbeam, one spoken by its token and one with no token, and a damage roll from one, name her own Moonbeam and its activity, no uuid written where its release keeps none, their speaker's actor hers, alias and token kept, in one write from the bridge, sent to the app updated as Moonbeam and hers; the one with no token hers with the Wolf forgotten; the Bite's card and Rowan's untouched; on the app's return, time, the Gamemaster's sidebar return, that return with the canvas not ready, her player's own return, a deletion by hand and a change; one of the Wolf's copy spoken by Rowan or by an alias alone keeps its speaker, and a use's naming Rowan its usage.actor, their uuids hers; and Fern's 2014 Wild Shape, with no hours, has its card pointed at hers too`)

        // Row 2: its buttons as dnd5e finds them: none where the write is stopped, as module 0.58.0
        // leaves it; hers once written, its Save hers and its Damage rolled from hers.
        {
          const wolf = withMoonbeam(await shapeAs())
          const [stopped, pointed] = [await cardOf(wolf, formMoonbeam(wolf)), await cardOf(wolf, formMoonbeam(wolf))]
          const before = asDnd5eFinds(pointed)
          assert.equal(before.item?.actor, wolf, "before the return, the Wolf's copy")
          messageWrites.throwOn.add(stopped.id)
          errors.length = 0
          try {
            await back()
            await settle(160)
          } finally {
            messageWrites.throwOn.delete(stopped.id)
          }
          assert.equal(errors.length, 1, 'the stopped one logged')
          errors.length = 0
          assert.deepEqual(asDnd5eFinds(stopped), { item: null, activity: null }, 'not written: dnd5e finds no item and no activity, as module 0.58.0 leaves every card')
          const found = asDnd5eFinds(pointed)
          assert.deepEqual([found.item === elowen.items.get(MOONBEAM), found.activity?.id, found.activity?.item.actor === elowen, [...(found.activity?.save.ability ?? [])], found.activity?.save.dc.value],
            [true, ACT, true, ['con'], 13], 'written: her own Moonbeam and its save activity, its Save her DC and ability')
          const mark = messages.size
          await found.activity.rollDamage({}, { configure: false }, { data: { flags: { dnd5e: { originatingMessage: pointed.id } } } })
          const roll = messages.contents.at(-1)
          assert.deepEqual([messages.size - mark, roll.speaker.actor, roll.system.item.uuid, roll.rolls[0]?.formula], [1, 'elowen', HER_MOONBEAM, '2d10'], 'its Damage rolled from hers, spoken by her')
        }
        ok("0.59.0, item 133: as dnd5e finds a card's item and activity, by their uuids: none where the bridge's write is stopped, as module 0.58.0 leaves it; written, her own Moonbeam's, its Save her ability and DC, its Damage rolled from hers")

        // Row 3: the app's Damage of its use as the Wolf, after the app's return: rolled from her
        // Moonbeam; under Midi-QOL refused "unknown" as before, its workflow the form's, while dnd5e's
        // uuids are hers.
        {
          const wolf = withMoonbeam(await shapeAs())
          const used = await use()
          assert.equal(used.result.status, 'done', JSON.stringify(used.result))
          const card = messages.get(used.result.messageId)
          assert.deepEqual([card.flags['sending-stone'].usage.actor, card.flags['sending-stone'].usage.path, card.system.item.uuid], [wolf.uuid, MIDI ? 'midi' : 'dnd5e', formMoonbeam(wolf)], "the use's card, the Wolf's")
          await back()
          await settle(160)
          assert.deepEqual([card.flags['sending-stone'].usage.actor, ...refsOf(card), card.speaker.actor],
            [MIDI ? wolf.uuid : elowen.uuid, HER_MOONBEAM, HER_ACTIVITY, 'elowen'], MIDI ? "under Midi-QOL its usage.actor the form's, as its workflow was, dnd5e's uuids hers" : 'its usage.actor, dnd5e\'s uuids and its speaker hers')
          const rolled = await damage(used)
          if (MIDI) assert.deepEqual(refusal(rolled), unknown, 'under Midi-QOL the Damage refused "unknown", as before')
          else {
            assert.deepEqual([rolled.result.status, rolledOf(rolled)?.speaker.actor, rolledOf(rolled)?.system.item.uuid, rolledOf(rolled)?.system?.origin?.id],
              ['done', 'elowen', HER_MOONBEAM, card.id], `the Damage rolled from her own Moonbeam on its card: ${JSON.stringify(rolled.result)}`)
          }
        }
        ok(MIDI ? "0.59.0, item 133: under Midi-QOL, the app's use of her Moonbeam as the Wolf keeps its usage.actor the form's after the return, dnd5e's uuids hers, and its Damage is refused \"unknown\" as before"
          : "0.59.0, item 133: the app's Damage of its use of her Moonbeam as the Wolf rolls after the app's return, from her own Moonbeam, where module 0.58.0 refused it \"unknown\"")

        // Row 4: a write that fails. The batch throws, then one of its two cards alone: logged once by
        // its item's name, the other written, the return made. And a batch that throws whole, each
        // written alone then, nothing logged.
        for (const named of [true, false]) {
          const wolf = await shapeAs()
          const [one, other] = [await cardOf(wolf, formMoonbeam(wolf)), await cardOf(wolf, formMoonbeam(wolf))]
          const mark = messageWrites.batches.length
          if (named) messageWrites.throwOn.add(one.id)
          else messageWrites.batchThrows = true
          errors.length = 0
          try {
            await back()
            await settle(160)
          } finally {
            messageWrites.throwOn.delete(one.id)
            messageWrites.batchThrows = false
          }
          assert.deepEqual(messageWrites.batches.slice(mark).map(batch => batch.ids), [[one.id, other.id], [one.id], [other.id]], 'the batch, then each alone')
          assert.deepEqual([refsOf(one), refsOf(other)], [named ? [formMoonbeam(wolf), `${formMoonbeam(wolf)}.Activity.${ACT}`] : [HER_MOONBEAM, HER_ACTIVITY], [HER_MOONBEAM, HER_ACTIVITY]],
            named ? 'the one that throws left as it was, the other written' : 'each written alone')
          assert.deepEqual(errors.map(args => [String(args[0]), String(args[1]?.message)]), named ? [['sending-stone | Could not point the card of Moonbeam at Elowen', `The message ${one.id} cannot be written`]] : [],
            named ? 'logged once, by its name' : 'nothing logged')
          assert.deepEqual([game.actors.get(wolf.id), formOf(), lastSheet().form], [undefined, undefined, undefined], 'the return made')
          errors.length = 0
        }
        ok('0.59.0, item 133: where the one write throws, each card is written alone; one that throws alone is logged once by its item\'s name, the other written, the return made; a batch that throws whole has each written alone, nothing logged')

        // Row 5: a chain. The Black Bear made in Foundry from the Wolf, a card from each, then the app's
        // return: both pointed at her as dnd5e deletes both. And the app's change from the Wolf into the
        // Black Bear: the Wolf's card pointed at her as the Wolf goes; the tray's Damage of its use
        // refused "unknown" while she is the Bear, then rolled after the return (under Midi-QOL refused
        // still).
        {
          const wolf = await shapeAs()
          const fromWolf = await cardOf(wolf, formMoonbeam(wolf))
          await wolf.transformInto(await fromUuid(uuidOf('Black Bear')), wildshapeSetting())
          const bear = formOf()
          assert.ok(bear && (bear.id !== wolf.id), 'the Black Bear made from the Wolf')
          const fromBear = await cardOf(bear, formMoonbeam(bear))
          const mark = messageWrites.batches.length
          await back()
          await settle(160)
          assert.deepEqual([game.actors.get(wolf.id), game.actors.get(bear.id)], [undefined, undefined], 'both forms gone')
          assert.deepEqual([fromWolf, fromBear].map(card => [...refsOf(card), card.speaker.actor]), Array(2).fill([HER_MOONBEAM, HER_ACTIVITY, 'elowen']), "the Wolf's card and the Bear's both hers")
          assert.deepEqual(messageWrites.batches.slice(mark).map(batch => batch.ids).sort(), [[fromBear.id], [fromWolf.id]].sort(), 'each as its own form is deleted')
        }
        {
          const wolf = withMoonbeam(await shapeAs())
          const used = await use()
          assert.equal(used.result.status, 'done', JSON.stringify(used.result))
          const card = messages.get(used.result.messageId)
          assert.equal((await made(transform(bearId))).result.status, 'done')
          await settle(160)
          assert.deepEqual([game.actors.get(wolf.id), formOf()?.name, refsOf(card), card.speaker.actor], [undefined, 'Elowen (Black Bear)', [HER_MOONBEAM, HER_ACTIVITY], 'elowen'], "a change: the Wolf's card hers as the Wolf goes")
          assert.deepEqual(refusal(await damage(used)), unknown, "while she is the Black Bear, the Wolf's use's Damage refused \"unknown\", the command the Bear's")
          await back()
          await settle(160)
          const rolled = await damage(used)
          assert.deepEqual(MIDI ? refusal(rolled) : [rolled.result.status, rolledOf(rolled)?.system.item.uuid], MIDI ? unknown : ['done', HER_MOONBEAM],
            MIDI ? 'after the return, under Midi-QOL, refused still' : 'after the return, rolled from her own Moonbeam')
        }
        ok(`0.59.0, item 133: along a chain, the Black Bear made in Foundry from the Wolf, each form's card pointed at her as dnd5e deletes it; after the app's change from the Wolf into the Black Bear, the Wolf's card hers as the Wolf goes, the Damage of its use refused "unknown" while she is the Bear and ${MIDI ? 'under Midi-QOL refused still after the return' : 'rolled from her own Moonbeam after the return'}`)

        // Row 6: nothing pointed: under a Polymorph (its leftover deleted by the bridge); a card she
        // made as herself before; with no Moonbeam of hers, deleted meanwhile; and no write at all where
        // nothing changed.
        {
          await elowen.transformInto(await fromUuid(uuidOf('Giant Ape')), polymorphSetting())
          const ape = formOf()
          const fromApe = await cardOf(ape, formMoonbeam(ape))
          const mine = await cardOf(elowen, HER_MOONBEAM)
          const left = [fromApe, mine].map(asStored)
          const mark = messageWrites.batches.length
          as('alice')
          await ape.revertOriginalForm()
          await settle(40)
          as('gm')
          await Hooks.callAll('updateActor', ape, LEFTOVER_UPDATE, {}, 'alice')
          await until(() => !game.actors.get(ape.id), 'the leftover ape deleted by the bridge')
          await hello()
          assert.deepEqual([recordOf(ape).kind, [fromApe, mine].map(asStored), messageWrites.batches.length], ['other', left, mark], "a Polymorph's card, and one she made as herself before: untouched, nothing written")
        }
        {
          const wolf = await shapeAs()
          const fromWolf = await cardOf(wolf, formMoonbeam(wolf))
          const bite = await cardOf(wolf, `${wolf.uuid}.Item.mmBite0000000000`, { kind: 'attack', activity: 'xWlMeXFjELfSUWX9', type: 'weapon' })
          const left = [fromWolf, bite].map(asStored)
          const ours = elowen.items.get(MOONBEAM)
          elowen.items.delete(MOONBEAM)
          const mark = messageWrites.batches.length
          try {
            await back()
            await settle(160)
          } finally {
            elowen.items.set(MOONBEAM, ours)
          }
          assert.deepEqual([[fromWolf, bite].map(asStored), messageWrites.batches.length], [left, mark], 'with no Moonbeam of hers, deleted meanwhile, and the Bite\'s: untouched, nothing written')
        }
        ok("0.59.0, item 133: nothing pointed and nothing written for a Polymorph's card, one she made as herself before, one of a Moonbeam she no longer holds, or one of the Wolf's Bite")
      } finally {
        elowen.items.set(MOONBEAM, herMoonbeam)
        settings.set('chatEvents', chatWas)
        Object.assign(messageWrites, { batchThrows: false })
        messageWrites.throwOn.clear()
      }
      await campaignAs(campaignWas)
    }

    if (bearId === BEAR_ADDED) await shapeItem().update({ [`system.activities.${ACTIVITY}.profiles`]: profilesOf().filter(profile => profile._id !== BEAR_ADDED) })

    // 14. Midi-QOL at its defaults: it deletes a caster's concentration once the last effect it keeps up
    // is deleted (its src/module/Hooks.ts:236-252, settings.ts:226), and a form's effects are deleted
    // with the form (its Hooks.ts:256-257), core's other reading here. Not modelled: its own end of
    // every concentration of an actor dropped to 0 hit points, on the client that dropped them
    // (its Hooks.ts:122-135, removeConcentration), beside the bridge's at the same ending.
    if (MIDI) {
      const { midi } = await import('./midi-fake.mjs')
      const midiHook = Hooks.on('deleteActiveEffect', (deleted, options = {}) => {
        if (options.undo || !game.user?.isGM || (deleted.parent?.documentName !== 'Actor')) return
        const origin = deleted.origin ? fromUuidSync(deleted.origin, { strict: false }) : null
        if ((origin?.documentName !== 'ActiveEffect') || options.noConcentrationCheck) return
        if (origin.statuses?.has(CONFIG.specialStatusEffects.CONCENTRATING) && (origin.getDependents()?.length === 0) && ((origin.duration?.remaining ?? 1) > 0)) void origin.delete()
      })
      port.faults.cascadeEffects = true
      try {
        // She hasn't learned it yet: put on her as this file does before.
        if (!profilesOf().some(profile => profile.name === 'Black Bear')) await shapeItem().update({ [`system.activities.${ACTIVITY}.profiles`]: [...profilesOf(), { _id: 'blackBearAdded00', name: 'Black Bear', uuid: uuidOf('Black Bear') }] })
        const bearId = profilesOf().find(profile => profile.name === 'Black Bear')?._id
        assert.ok(bearId, 'she knows the Black Bear')
        const endings = {
          "the app's return": async () => { await back() },
          'a change': async () => { assert.equal((await made(transform(bearId))).result.status, 'done') },
          '0 hit points': async shape => { await shape.update({ 'system.attributes.hp.value': 0 }) },
          time: async () => { await setWorldTime(game.time.worldTime + 7200) },
          "the Gamemaster's sidebar return": async shape => { await shape.revertOriginalForm() },
          // The least dnd5e ever leaves between its hook and the form's deletion: no token written,
          // and the carry-back with a write of its own to make, the use spent in form.
          "the Gamemaster's sidebar return with the canvas not ready, a use spent in form": async shape => {
            await shape.items.get(LUCKY_ID).update({ 'system.uses.spent': 1 })
            port.faults.noCanvas = true
            await shape.revertOriginalForm()
            port.faults.noCanvas = false
          },
        }
        let tag = 0
        for (const [how, end] of Object.entries(endings)) {
          await elowen.items.get(LUCKY_ID).update({ 'system.uses.spent': 0 })
          wolf = await shapeAs()
          const tiedTo = await gainedOn(wolf, `m${++tag}`)
          const sent = await sentInHook(async () => {
            await end(wolf)
            await until(() => !game.actors.get(wolf.id), `the Wolf gone by ${how}`)
          })
          await settle(120)
          assert.deepEqual(sent, [[tiedTo.id]], `${how}: her copy's creation sent by the time dnd5e's own hook came back, ahead of its deletion of the form`)
          assert.deepEqual([rowan.effects.includes(tiedTo.conc), count(tiedTo.id)], [true, 1], `${how}: Rowan still concentrating, the effect on her`)
          const bear = formOf()
          if (how === 'a change') assert.ok(bear?.effects.get(tiedTo.id) && recordOf(bear).baseline.effects.includes(tiedTo.id), 'and on the Black Bear, as hers going in')
          await rowan.endConcentration(tiedTo.conc)
          assert.deepEqual([count(tiedTo.id), Boolean(bear?.effects.get(tiedTo.id))], [0, false], `${how}: gone when he ends it`)
          if (bear) await back()
          await tiedTo.gone()
        }
        // Since module 0.58.0, a concentration begun on the Wolf keeping up a Region of the scene, tied
        // and tracked as Midi-QOL ties and tracks a template's, over the same endings: the Region tied
        // to her copy, alive, her concentration not ended by Midi-QOL's hook, and gone when she ends it.
        tag = 0
        for (const [how, end] of Object.entries(endings)) {
          await elowen.items.get(LUCKY_ID).update({ 'system.uses.spent': 0 })
          wolf = await shapeAs()
          const zoned = await begunOn(wolf, `z${++tag}`, { region: true })
          await end(wolf)
          await until(() => !game.actors.get(wolf.id), `the Wolf gone by ${how}`)
          await settle(120)
          if (formOf()) await back()
          if (how === '0 hit points') {
            // By the rules (Q2 b), every concentration on the form ends with it at 0 hit points.
            assert.deepEqual([regions.has(zoned.zone.uuid), count(zoned.concId)], [false, 0], `${how}: the concentration ended with the form, the Region with it`)
            await zoned.gone()
            continue
          }
          assert.deepEqual([regions.has(zoned.zone.uuid), zoned.zone.flags.dnd5e?.dependentOn, count(zoned.concId)], [true, herUuid(zoned.concId), 1],
            `${how}: the Region alive and tied to her copy, her concentration not ended by Midi-QOL's hook`)
          movedToHer(zoned, `${how}, a Region kept up`)
          await elowen.endConcentration(zoned.concId)
          assert.equal(regions.has(zoned.zone.uuid), false, `${how}: the Region gone when she ends it`)
          await zoned.gone()
        }
        await elowen.items.get(LUCKY_ID).update({ 'system.uses.spent': luckyWas })
        // The sidebar return again, her copy's creation slow: the caster's concentration goes with the
        // form's copy, and the bridge sweeps hers once the deletion has settled.
        // Since module 0.60.0 (item 94) the settle is held until her copy is made after Rowan's
        // concentration went, as it is within its two seconds at the table, however slow the machine.
        wolf = await shapeAs()
        const slow = await gainedOn(wolf, 'm8')
        port.faults.slowEffects = 8
        holdSettle()
        await wolf.revertOriginalForm()
        await until(() => (count(slow.id) === 1) && !rowan.effects.includes(slow.conc), "her copy made after Rowan's concentration went")
        port.faults.slowEffects = 0
        await letSettleGo()
        await until(() => count(slow.id) === 0, 'the sweep taking her copy off')
        assert.deepEqual([rowan.effects.includes(slow.conc), count(slow.id)], [false, 0], "her copy made too late: Rowan's concentration gone, and nothing of it left on her")
        await slow.gone()
        // Deleted by hand: always too late. The settle held until Midi-QOL's hook has deleted Rowan's
        // concentration, then waited out to the ending it notes, after its carry-back.
        wolf = await shapeAs()
        const byHand = await gainedOn(wolf, 'm9')
        mark = port.effectWrites.length
        holdSettle()
        await wolf.delete()
        await until(() => !rowan.effects.includes(byHand.conc), "Rowan's concentration gone with the form")
        await letSettleGo()
        await until(() => endedOf()?.formId === wolf.id, 'the deletion by hand noted as it settled')
        assert.deepEqual([rowan.effects.includes(byHand.conc), count(byHand.id), elowenWrites(mark)], [false, 0, []], 'deleted by hand: its concentration went with the form, so it is never put on her')
        await byHand.gone()
        // Midi-QOL's Bonus Action marker, a status effect of its own with the form as its origin
        // (its src/midi-qol.ts:1867-1883, src/module/utils.ts:7257-7286): never carried as an effect.
        const MARKER = staticID('bonusaction')
        const marker = { id: 'bonusaction', _id: MARKER, name: 'Bonus Action Used' }
        if (statusList) CONFIG.statusEffects.push(marker)
        else CONFIG.statusEffects.bonusaction = marker
        wolf = await shapeAs()
        await onForm(wolf, { _id: MARKER, name: 'Bonus Action Used', statuses: ['bonusaction'], origin: wolf.uuid, duration: { value: 1, units: 'turns', expiry: 'targetStart' } })
        const [viewed, enforced] = [game.combat, midi.settings.enforceBonusActions]
        game.combat = fight
        midi.settings.enforceBonusActions = 'all'
        midi.usedBonus.clear()
        const marksBefore = midi.bonusMarks.length
        await back()
        assert.deepEqual([count(MARKER), midi.bonusMarks.slice(marksBefore)], [0, ['elowen']], "the form's marker never carried: her Bonus Action marked once, through Midi-QOL's own call")
        midi.usedBonus.clear()
        midi.settings.enforceBonusActions = enforced
        game.combat = viewed
        if (statusList) CONFIG.statusEffects.splice(CONFIG.statusEffects.indexOf(marker), 1)
        else delete CONFIG.statusEffects.bonusaction
        assert.deepEqual(errors, [], 'nothing logged')
        ok("0.49.0, Midi-QOL at its defaults, a deleted form's effects each told of: Shield of Faith on the Wolf alone, the last thing Rowan's concentration keeps up, and the app's return, a change, 0 hit points, time, the Gamemaster's sidebar return, and that return with the canvas not ready and a use spent in form, each leave Rowan concentrating and the effect on her (on the Black Bear too after a change), gone when he ends it, her copy's creation sent each time by the time dnd5e's own hook came back; since 0.58.0, over the same endings, a concentration begun on the Wolf keeping up a Region of the scene comes back on her, the Region tied to her copy and alive, not ended by Midi-QOL's hook, and gone when she ends it; where her copy is made too late on a sidebar return, his concentration goes and the bridge sweeps hers off her; deleted by hand, it went with its concentration and is never put on her; Midi-QOL's Bonus Action marker on the form is never carried, her Bonus Action marked once through Midi-QOL")
      } finally {
        Hooks.off('deleteActiveEffect', midiHook)
        Object.assign(port.faults, { cascadeEffects: false, slowEffects: 0, noCanvas: false })
      }
    }
  } finally {
    console.error = realError
    Object.assign(port.faults, { refuseEffect: null, refuseRevert: false, resetEffectStart: false, cascadeEffects: false, slowEffects: 0, noCanvas: false })
    wolfSource.effects.length = 0
    if (statusList) CONFIG.statusEffects.splice(CONFIG.statusEffects.indexOf(encumbered), 1)
    else delete CONFIG.statusEffects.encumbered
    CONFIG.ActiveEffect = effectConfig
  }
  await shapeItem().update({ 'system.uses.spent': 0 })
  await elowen.update({ 'system.attributes.hp.value': elowen.system.attributes.hp.max, 'system.attributes.hp.temp': 0 })
}

/**
 * Since 0.52.0, over the live form: a world's own ability with no type, Luck, is the creature's, as
 * dnd5e keeps only a physical or a mental one; Honor, mental, hers under Wild Shape; with her
 * physical kept, as a transformation of the Gamemaster's may keep them, the mental ones, Honor and
 * Luck the creature's; and with her whole self kept, as Appearance keeps it, none. dnd5e's
 * configuration of both is put back after.
 * Run with the Wolf's sheet, case 7, and again in section 18.
 */
function untypedAbilityCase() {
  const shape = formOf()
  const config = CONFIG.DND5E.abilities
  const before = { luc: config.luc, hon: config.hon }
  config.luc = { label: 'Luck', abbreviation: 'luc' }
  config.hon = { label: 'Honor', abbreviation: 'hon', type: 'mental' }
  try {
    const system = { ...shape.system, abilities: { ...shape.system.abilities, luc: { value: 18, mod: 4 }, hon: { value: 8, mod: -1 } } }
    const form = Object.create(shape, { system: { value: system } })
    assert.deepEqual(formBlock(form, elowen, getCampaigns()[0]).beast.abilities, ['str', 'dex', 'con', 'luc'], 'Luck the form\'s, Honor hers')
    const options = shape.getFlag('dnd5e', 'transformOptions')
    /** The form, its flag saying its transformation kept `keep` of her. */
    const keeping = keep => Object.create(form, { getFlag: { value: (scope, key) =>
      ((scope === 'dnd5e') && (key === 'transformOptions')) ? { ...options, keep } : shape.getFlag(scope, key) } })
    assert.deepEqual(formBlock(keeping(['physical']), elowen, getCampaigns()[0]).beast.abilities, ['int', 'wis', 'cha', 'luc', 'hon'], 'her physical kept: her mental ones, Luck and Honor the form\'s')
    assert.deepEqual(formBlock(keeping(['self']), elowen, getCampaigns()[0]).beast.abilities, [], 'her whole self kept: none the form\'s')
  } finally {
    for (const [key, value] of Object.entries(before)) if (value === undefined) delete config[key]; else config[key] = value
  }
  ok("since 0.52.0, a world's own ability with no type is the form's, as dnd5e keeps only a physical or a mental one; Honor, mental, hers; her physical kept, the mental ones, Honor and Luck the form's; her whole self kept, as Appearance keeps it, none")
}

/**
 * Since 0.65.0, over the live form: a level of exhaustion on the form alone, or on her alone, moves no
 * mark. dnd5e 6 takes 2 a level off each one's own saves and skills, by its conditionRollReduction, and
 * leaves no merged skill of a form's below hers (D6 templates/common.mjs:364, creature.mjs:307-316).
 */
function exhaustionMarksCase() {
  const shape = formOf()
  const less = (of, levels, raised = total => total) => Object.create(of, {
    conditionRollReduction: { value: -2 * levels },
    system: { value: { ...of.system,
      abilities: Object.fromEntries(Object.entries(of.system.abilities).map(([key, ability]) => [key, { ...ability, save: { value: ability.save.value - (2 * levels) } }])),
      skills: Object.fromEntries(Object.entries(of.system.skills).map(([key, skill]) => [key, { ...skill, total: raised(skill.total - (2 * levels), key) }])),
    } },
  })
  const marks = (form, hers) => {
    const her = less(elowen, hers)
    const { saves, skills } = formBlock(less(shape, form, (total, key) => Math.max(total, her.system.skills[key].total)), her, getCampaigns()[0]).beast
    return { saves, skills }
  }
  const rested = marks(0, 0)
  assert.ok(rested.saves.length && (rested.saves.length < 6) && rested.skills.length && (rested.skills.length < Object.keys(elowen.system.skills).length), 'some the Wolf\'s, some hers')
  assert.deepEqual(marks(1, 1), rested, 'both a level')
  assert.deepEqual(marks(0, 1), rested, 'hers alone, as after it\'s cured in form')
  const above = key => shape.system.skills[key].total - 4 > elowen.system.skills[key].total
  assert.deepEqual(marks(2, 0), { saves: rested.saves, skills: rested.skills.filter(above) }, 'two on the form alone: a skill dnd5e then raises to hers is hers')
  ok("since module 0.65.0, exhaustion on the form alone or on her alone marks none of her saves or skills as the creature's, nor the creature's as hers, but a skill dnd5e raises to hers")
}

/**
 * Module 0.54.0 (item 60), case 15b, after 15: known forms from anywhere, H0 to Hz. Elowen is herself,
 * a Wolf of the 2024 Actors among her known forms; the world is left as it was found.
 * @returns {Promise<void>}
 */
async function formsFromAnywhere() {
  // Module 0.54.0 (item 60, the owner's answer forms-Q1 A): a known form from another Actor
  // compendium or a world actor, put on her Wild Shape in Foundry, is used from the app, for an app
  // that says `wildShape` 2, where each of her players could use it in Foundry: they own her, may
  // observe it (the world actor, or its compendium), dnd5e's Allow Transformation is on and they
  // have core's Create New Actors; any other carries why not, the first that holds. As 15b starts
  // the app answers `wildShape` 1, Elowen is herself with her profiles `before`, Allow
  // Transformation and the compendiums' configuration have never been stored, and no player may
  // create actors, as core's defaults are.
  assert.equal(app.features.get('camp-a'), undefined, 'the app answers { commands: true, wildShape: 1 }')
  assert.deepEqual([settings.has('allowPolymorphing'), game.permissions.ACTOR_CREATE, game.user.id], [false, undefined, 'gm'])
  const fromAnywhere = new Set()
  const { send } = await import(`${MODULE}/scripts/transport.mjs`)
  const before = profilesOf().map(profile => ({ ...profile, movement: [], sizes: [], types: [] }))
  /** A druid's Wild Shape uses back, and her hit points at their maximum, as case 8's `reset`. */
  async function freshUses(actor = elowen) {
    await actor.items.get(WILD_SHAPE).update({ 'system.uses.spent': 0 })
    await actor.update({ 'system.attributes.hp.value': actor.system.attributes.hp.max, 'system.attributes.hp.temp': 0 })
  }
  /**
   * A world setting changed as core changes it: its value first, then `createSetting` the first
   * time, `updateSetting` after.
   */
  const setting = (key, hook) => Hooks.callAll(hook, { key })
  /**
   * Core's Create New Actors given to these roles, as core does: the hook first, `game.permissions`
   * after.
   */
  async function grant(roles, hook) {
    await Hooks.callAll(hook, { key: 'core.permissions' })
    game.permissions = { ...game.permissions, ACTOR_CREATE: roles }
  }
  /**
   * Do something, then wait for the character's sheet sent after it, and what follows it to settle:
   * a sheet still settling from before (character-sync.mjs's SETTLE_AFTER, 250 ms) is sent first,
   * so that only one this sends counts.
   */
  async function posts(action, what, id = 'elowen') {
    await settle(300)
    const mark = app.events.length
    await action()
    await until(() => sent('character.updated').some(e => (app.events.indexOf(e) >= mark) && (e.data.character.id === id)), what)
    await settle(80)
  }
  /**
   * The campaign's app answers a heartbeat with this format of Wild Shape: the character's sheet
   * after it.
   */
  const answerAs = (format, id = 'elowen') => posts(() => {
    app.features.set('camp-a', { commands: true, wildShape: format })
    send('bridge.heartbeat', {}, getCampaigns()[0], { sequenced: false })
  }, `${id}'s sheet after an answer of wildShape ${format}`, id)
  /**
   * Allow Transformation turned on or off, as its setting is stored: the character's sheet after
   * it.
   */
  const transformation = (on, hook, id = 'elowen') => posts(async () => {
    settings.set('allowPolymorphing', on)
    await setting('dnd5e.allowPolymorphing', hook)
  }, `${id}'s sheet, Allow Transformation ${on ? 'on' : 'off'} by ${hook}`, id)
  const bob = users.get('bob')
  const { NONE, OBSERVER, OWNER } = CONST.DOCUMENT_OWNERSHIP_LEVELS
  const knownAt = (id, who = 'elowen') => lastSheet(who).wildShape.known.find(each => each.id === id)
  /**
   * A change into a known form from anywhere else, Elowen herself with a use left: refused for this
   * reason, no use spent, dnd5e's change never asked, and she still herself.
   */
  async function refusedInto(id, reason, what) {
    const [spent, asked] = [shapeItem().system.uses.spent, port.transforms.length]
    assert.ok((shapeItem().system.uses.value > 0) && !formOf(), `${what}: herself, with a use left`)
    assert.deepEqual([refusal(await made(transform(id))), shapeItem().system.uses.spent, port.transforms.length, formOf()],
      [['failed', reason, null], spent, asked, undefined], what)
  }
  // The world: a folder named Summons, and three world actors copied from the 2024 Actors, each one
  // Alice may observe.
  const actors24Source = name => structuredClone(packs.get('dnd5e.actors24').sources.get(uuidOf(name).split('.').at(-1)))
  const worldBeast = (name, fields) => Actor.implementation.create({ ...actors24Source(name), folder: null, ownership: { default: 0, alice: 2 }, ...fields }, { keepId: true })
  game.folders.set('summonsFolder000', { id: 'summonsFolder000', name: 'Summons', folder: null })
  const greyWolf = await worldBeast('Wolf', { _id: 'greyWolf00000000', name: 'Grey Wolf' })
  await worldBeast('Giant Ape', { _id: 'worldApe00000000' })
  await worldBeast('Wolf', { _id: 'summonWolf000000', name: 'Pack Wolf', folder: 'summonsFolder000' })
  // And a world compendium of Items, which holds no form.
  const staves = new t5.PackStandIn({ collection: 'world.staves', title: 'Staves', packageType: 'world' })
  staves.documentName = 'Item'
  packs.set(staves.collection, staves)
  const MONSTERS_WOLF = beastUuid('Wolf', 'dnd5e.monsters')
  const ANYWHERE = [
    { _id: 'anyGreyWolf00000', name: 'Grey Wolf', uuid: 'Actor.greyWolf00000000' },
    { _id: 'anyMonWolf000000', name: 'Wolf', uuid: MONSTERS_WOLF },
    { _id: 'anyThorin0000000', name: 'Thorin', uuid: 'Actor.thorin' },
    { _id: 'anyHare000000000', name: 'Moon Hare', uuid: 'Compendium.world.secret-beasts.Actor.secretHare000000' },
    { _id: 'anySecretGone000', name: 'Lost Hare', uuid: 'Compendium.world.secret-beasts.Actor.nothing000000000' },
    { _id: 'anyMonGone000000', name: 'Gone Wolf', uuid: 'Compendium.dnd5e.monsters.Actor.nothing000000000' },
    { _id: 'anyApe0000000000', name: 'Giant Ape', uuid: 'Actor.worldApe00000000' },
    { _id: 'anyPackWolf00000', name: 'Pack Wolf', uuid: 'Actor.summonWolf000000' },
    { _id: 'anyLateWolf00000', name: 'Late Wolf', uuid: 'Actor.lateWolf00000000' },
    { _id: 'anyNoPack0000000', name: 'Lost Wolf', uuid: 'Compendium.world.nothing.Actor.abcdefghijklmnop' },
    { _id: 'anyToken00000000', name: 'Token Wolf', uuid: 'Scene.hall.Token.elowenHallToken0.Actor.x' },
    { _id: 'anyItem000000000', name: 'Staff', uuid: 'Item.abcdefghijklmnop' },
    { _id: 'anyEmbedded00000', name: 'Wolf Fang', uuid: 'Actor.greyWolf00000000.Item.abcdefghijklmnop' },
    { _id: 'anyPackItem00000', name: 'Wolf Pelt', uuid: 'Compendium.dnd5e.monsters.Item.abcdefghijklmnop' },
    { _id: 'anyPackEmbed0000', name: 'Wolf Bite', uuid: `${MONSTERS_WOLF}.Item.abcdefghijklmnop` },
    { _id: 'anyItemPack00000', name: 'Staff Wolf', uuid: 'Compendium.world.staves.Actor.abcdefghijklmnop' },
  ]
  const anywhereMark = port.fromUuid.length
  const loadedSince = (uuids, from = anywhereMark) => port.fromUuid.slice(from).filter(uuid => uuids.includes(uuid))
  /**
   * Each form from anywhere else, by its profile's id: why not, or "pool" where it's taken from
   * here.
   */
  const reads = () => Object.fromEntries(ANYWHERE.map(({ _id }) => [_id, knownAt(_id)?.why ?? (knownAt(_id)?.pool ? 'pool' : 'none')]))
  /**
   * Each as it reads to an app that takes them, Allow Transformation off: H1's, with the changes
   * given.
   */
  const asH1 = (changes = {}) => ({
    anyGreyWolf00000: 'transformation', anyMonWolf000000: 'transformation', anyThorin0000000: 'permission', anyHare000000000: 'permission',
    anySecretGone000: 'permission', anyMonGone000000: 'transformation', anyApe0000000000: 'transformation', anyPackWolf00000: 'transformation',
    anyLateWolf00000: 'gone', anyNoPack0000000: 'gone', anyToken00000000: 'source', anyItem000000000: 'source',
    anyEmbedded00000: 'source', anyPackItem00000: 'source', anyPackEmbed0000: 'source', anyItemPack00000: 'gone', ...changes,
  })
  const USABLE = ['anyGreyWolf00000', 'anyMonWolf000000', 'anyMonGone000000', 'anyApe0000000000', 'anyPackWolf00000']
  const each = (ids, why) => Object.fromEntries(ids.map(id => [id, why]))
  const NEVER_LOADED = ['Actor.thorin', ANYWHERE[3].uuid, ANYWHERE[4].uuid, 'Actor.greyWolf00000000', 'Actor.worldApe00000000', 'Actor.summonWolf000000']

  // H0, at format 1: each by its profile's name alone, with no why, never loaded, and a change
  // refused "form".
  await posts(() => shapeItem().update({ [`system.activities.${ACTIVITY}.profiles`]: [...before, ...ANYWHERE] }), 'her sheet with the forms from anywhere')
  assert.deepEqual(ANYWHERE.map(({ _id }) => knownAt(_id)), ANYWHERE.map(({ _id, name }) => ({ id: _id, name, pool: false })), 'H0: an app that says wildShape 1: by name alone, no why')
  await refusedInto('anyGreyWolf00000', 'form', 'H0: a change into one refused "form"')
  assert.deepEqual(loadedSince(ANYWHERE.map(profile => profile.uuid)), [], 'H0: none loaded')
  fromAnywhere.add('H0')

  // H1, wildShape 2: the sheet sent again with no hello; each reads why, the form's own reasons
  // first.
  let hellos = sent('bridge.hello').length
  await answerAs(2)
  assert.equal(sent('bridge.hello').length, hellos, 'H1: with no hello')
  assert.deepEqual(reads(), asH1(), 'H1: Thorin, the Gamemaster\'s hare and a hare gone from that pack "permission"; those she could see "transformation"; a world actor and a compendium that aren\'t there, and a compendium of Items, "gone"; a token\'s actor, an item, and an item of a world actor or of a compendium\'s or in one "source"')
  assert.deepEqual(knownAt('anyThorin0000000'), { id: 'anyThorin0000000', name: 'Thorin', pool: false, why: 'permission' }, 'H1: by name, with why')
  assert.deepEqual(loadedSince(ANYWHERE.map(profile => profile.uuid)), [], 'H1: none loaded')
  // The same answer again sends nothing: only a change of the format sends every character again.
  const sameMark = app.events.length
  send('bridge.heartbeat', {}, getCampaigns()[0], { sequenced: false })
  await settle(500)
  assert.deepEqual(sent('character.updated').filter(e => app.events.indexOf(e) >= sameMark), [], 'H1: wildShape 2 again: no sheet sent')
  // A change into one her players couldn't use in Foundry refused "form" by its gate alone, as each
  // fits her and is there: the Gamemaster's own Moon Hare, and the Grey Wolf, Allow Transformation
  // off.
  await refusedInto('anyHare000000000', 'form', 'H1: into the Moon Hare, "permission": "form"')
  await refusedInto('anyGreyWolf00000', 'form', 'H1: into the Grey Wolf, "transformation": "form"')
  fromAnywhere.add('H1')

  // H2, the druid's players: none; then Alice hers by assignment alone, with no level on her, then
  // her Owner, then only her Observer; then Bob assigned her too, her Owner through her default,
  // while Alice is still only her Observer. Each of her players must be her Owner, as Foundry lets
  // only an Owner use her sheet: "owner" wherever one isn't.
  const OWNER_READS = each(['anyGreyWolf00000', 'anyMonWolf000000', 'anyThorin0000000', 'anyHare000000000', 'anySecretGone000', 'anyMonGone000000', 'anyApe0000000000',
    'anyPackWolf00000'], 'owner')
  await posts(() => elowen.update({ 'ownership.-=alice': null }), 'her sheet, no player')
  assert.deepEqual(reads(), asH1(OWNER_READS), 'H2: a druid with no player: "owner", after the form\'s own reasons')
  alice.character = elowen
  await Hooks.callAll('updateUser', alice, { character: 'elowen' }, {}, 'gm')
  await settle(500)
  assert.deepEqual(reads(), asH1(OWNER_READS), 'H2: assigned to Alice, who has no level on her: "owner"')
  await posts(() => elowen.update({ 'ownership.alice': OWNER }), 'her sheet, Alice her Owner again')
  assert.deepEqual(reads(), asH1(), 'H2: assigned to Alice, her Owner: H1\'s')
  await posts(() => elowen.update({ 'ownership.alice': OBSERVER }), 'her sheet, Alice her Observer alone')
  assert.deepEqual(reads(), asH1(OWNER_READS), 'H2: assigned to Alice, her Observer, not her Owner: "owner"')
  await refusedInto('anyGreyWolf00000', 'form', 'H2: into the Grey Wolf, Alice her Observer alone, "owner": "form"')
  bob.character = elowen
  await Hooks.callAll('updateUser', bob, { character: 'elowen' }, {}, 'gm')
  await elowen.update({ 'ownership.default': OWNER })
  await settle(500)
  assert.deepEqual(reads(), asH1(OWNER_READS), 'H2: Bob assigned her too and her Owner through her default, Alice still her Observer alone: "owner"')
  await posts(() => elowen.update({ 'ownership.default': NONE, 'ownership.alice': OWNER }), 'her sheet, Alice her Owner again, and no default')
  alice.character = null
  bob.character = null
  await Hooks.callAll('updateUser', alice, { character: null }, {}, 'gm')
  await Hooks.callAll('updateUser', bob, { character: null }, {}, 'gm')
  await settle(80)
  assert.deepEqual([reads(), elowen.ownership.default, elowen.ownership.alice], [asH1(), NONE, OWNER], 'H2: back to H1\'s')
  fromAnywhere.add('H2')

  // H3, Allow Transformation: stored the first time by createSetting, then updated.
  await transformation(true, 'createSetting')
  assert.deepEqual(reads(), asH1(each(USABLE, 'create')), 'H3: on: "create", none of her players having Create New Actors')
  await refusedInto('anyGreyWolf00000', 'form', 'H3: into the Grey Wolf, "create": "form"')
  await transformation(false, 'updateSetting')
  assert.deepEqual(reads(), asH1(), 'H3: off again: "transformation"')
  await transformation(true, 'updateSetting')
  assert.deepEqual(reads(), asH1(each(USABLE, 'create')), 'H3: on again')
  fromAnywhere.add('H3')

  // H4, Create New Actors for every role: each she could use in Foundry listed as one from the
  // campaign's compendiums is, a world actor's read as it stands, never through fromUuid.
  await posts(() => grant([1, 2, 3, 4], 'createSetting'), 'her sheet, Create New Actors given')
  await until(() => (knownAt('anyMonWolf000000')?.ac !== undefined) && (knownAt('anyMonGone000000')?.found === false), "the Monsters' Wolf's summary, and the gone one's")
  const poolWolf = knownAt(profilesOf().find(profile => profile.uuid === uuidOf('Wolf'))._id)
  assert.deepEqual(knownAt('anyGreyWolf00000'), {
    id: 'anyGreyWolf00000', uuid: 'Actor.greyWolf00000000', name: 'Grey Wolf', img: poolWolf.img, size: 'Medium', cr: 0.25, ac: poolWolf.ac,
    speeds: poolWolf.speeds, attack: poolWolf.attack, pool: true, fits: true,
  }, 'H4: the world\'s Grey Wolf, with its numbers, fitting her')
  const monWolf = knownAt('anyMonWolf000000')
  assert.deepEqual([monWolf.uuid, monWolf.pool, monWolf.fits, monWolf.cr, typeof monWolf.ac], [MONSTERS_WOLF, true, true, 0.25, 'number'], "H4: the Monsters' Wolf, loaded, with its numbers")
  assert.deepEqual(knownAt('anyMonGone000000'), { id: 'anyMonGone000000', uuid: ANYWHERE[5].uuid, name: 'Gone Wolf', pool: true, fits: false, found: false }, 'H4: an entry gone from a compendium she could see: found false')
  assert.deepEqual([knownAt('anyApe0000000000').pool, knownAt('anyApe0000000000').fits, knownAt('anyApe0000000000').cr], [true, false, 7], 'H4: the Giant Ape, above her CR: fits false')
  assert.deepEqual([knownAt('anyPackWolf00000').pool, knownAt('anyPackWolf00000').fits], [true, false], 'H4: the Pack Wolf, in a world folder named Summons: fits false')
  assert.deepEqual(reads(), asH1(each(USABLE, 'pool')), 'H4: Thorin, the hare and the hare gone still "permission"')
  assert.deepEqual(loadedSince(NEVER_LOADED), [], 'H4: no world actor, nor what she can\'t see, loaded')
  // Each of Foundry's gates closed while the app still holds the Grey Wolf usable, unseen by any
  // hook, as between a change in Foundry and the sheet it sends: a change into it refused "form"
  // all the same, each command checked against her and the world as they are when it's made.
  const granted = game.permissions
  for (const [what, close, open] of [
    ['Alice her Observer alone', () => { elowen.ownership.alice = OBSERVER }, () => { elowen.ownership.alice = OWNER }],
    ['the Grey Wolf unshared', () => { greyWolf.ownership.alice = NONE }, () => { greyWolf.ownership.alice = OBSERVER }],
    ['Allow Transformation off', () => settings.set('allowPolymorphing', false), () => settings.set('allowPolymorphing', true)],
    ['Create New Actors taken away', () => { game.permissions = { ...granted, ACTOR_CREATE: [] } }, () => { game.permissions = granted }],
  ]) {
    close()
    assert.deepEqual([knownAt('anyGreyWolf00000').pool, knownAt('anyGreyWolf00000').fits], [true, true], `H4: ${what}, the app still holding the Grey Wolf usable`)
    await refusedInto('anyGreyWolf00000', 'form', `H4: into the Grey Wolf, ${what} and the app not told: "form"`)
    open()
  }
  // Every gate open, a uuid of another shape refused all the same: "form" for a token's actor, an
  // item of the Grey Wolf, there, one in the Monsters and one of its Wolf; "gone" for a compendium
  // of Items.
  for (const [id, what] of [['anyToken00000000', "a token's actor"], ['anyEmbedded00000', "the Grey Wolf's item"],
    ['anyPackItem00000', 'an item in the Monsters'], ['anyPackEmbed0000', "the Monsters' Wolf's item"]]) {
    await refusedInto(id, 'form', `H4: into ${what}, "source": "form"`)
  }
  await refusedInto('anyItemPack00000', 'gone', 'H4: into an entry of a compendium of Items, "gone": "gone"')
  fromAnywhere.add('H4')

  // H5, a second player, and Limited: each of her players must observe the form.
  const USABLE_READS = asH1(each(USABLE, 'pool'))
  await posts(() => elowen.update({ 'ownership.bob': CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER }), 'her sheet, Bob her Owner too')
  assert.deepEqual(reads(), { ...USABLE_READS, anyGreyWolf00000: 'permission', anyApe0000000000: 'permission', anyPackWolf00000: 'permission' }, 'H5: Bob may not observe the world\'s actors: "permission"')
  await greyWolf.update({ 'ownership.bob': CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED })
  await settle(500)
  assert.equal(knownAt('anyGreyWolf00000').why, 'permission', 'H5: Bob Limited on the Grey Wolf: "permission"')
  await posts(() => greyWolf.update({ 'ownership.bob': CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }), "her sheet, the Grey Wolf's change")
  assert.deepEqual([knownAt('anyGreyWolf00000').pool, knownAt('anyGreyWolf00000').fits], [true, true], 'H5: Bob an Observer: usable')
  // Bob's own Create New Actors taken away, as a user's own permissions are, Alice's still hers:
  // each of her players must have it.
  const BOB_SEES = { ...USABLE_READS, anyApe0000000000: 'permission', anyPackWolf00000: 'permission' }
  await posts(async () => {
    bob.permissions = { ...bob.permissions, ACTOR_CREATE: false }
    await Hooks.callAll('updateUser', bob, { permissions: { ACTOR_CREATE: false } }, {}, 'gm')
  }, 'her sheet, Bob without Create New Actors')
  assert.deepEqual(reads(), { ...BOB_SEES, anyGreyWolf00000: 'create', anyMonWolf000000: 'create', anyMonGone000000: 'create' }, 'H5: Bob without Create New Actors, Alice with it: "create"')
  await posts(async () => {
    delete bob.permissions.ACTOR_CREATE
    await Hooks.callAll('updateUser', bob, { permissions: { '-=ACTOR_CREATE': null } }, {}, 'gm')
  }, "her sheet, Bob's Create New Actors his role's again")
  assert.deepEqual(reads(), BOB_SEES, 'H5: Bob with it again: usable')
  await posts(() => elowen.update({ 'ownership.-=bob': null }), 'her sheet, Bob gone')
  await greyWolf.update({ 'ownership.-=bob': null })
  await settle(80)
  assert.deepEqual(reads(), USABLE_READS, 'H5: back to H4\'s')
  fromAnywhere.add('H5')

  // H6, a compendium's sharing, kept in the world's compendium configuration.
  const monsters = packs.get('dnd5e.monsters')
  await posts(async () => {
    monsters.gmOnly = true
    await setting('core.compendiumConfiguration', 'createSetting')
  }, 'her sheet, the Monsters hidden')
  assert.deepEqual(reads(), { ...USABLE_READS, anyMonWolf000000: 'permission', anyMonGone000000: 'permission' }, 'H6: the Monsters the Gamemaster\'s alone: "permission"')
  await posts(async () => {
    monsters.gmOnly = false
    await setting('core.compendiumConfiguration', 'updateSetting')
  }, 'her sheet, the Monsters shared again')
  assert.deepEqual(reads(), USABLE_READS, 'H6: shared again: usable')
  fromAnywhere.add('H6')

  // H7, a permission that can't be read is not held, and never drops her Wild Shape.
  await posts(async () => {
    monsters.testUserPermission = () => { throw new Error('unreadable') }
    await setting('core.compendiumConfiguration', 'updateSetting')
  }, 'her sheet, the Monsters unreadable')
  assert.ok(lastSheet().wildShape, 'H7: her Wild Shape still sent')
  assert.deepEqual(reads(), { ...USABLE_READS, anyMonWolf000000: 'permission', anyMonGone000000: 'permission' }, 'H7: "permission", the rest as in H4')
  await posts(async () => {
    delete monsters.testUserPermission
    await setting('core.compendiumConfiguration', 'updateSetting')
  }, 'her sheet, the Monsters readable again')
  assert.deepEqual(reads(), USABLE_READS)
  fromAnywhere.add('H7')

  // H8, a change into the world's Grey Wolf, as into a Beast of the campaign's compendiums.
  assert.deepEqual(loadedSince([MONSTERS_WOLF]), [MONSTERS_WOLF], "H8: the Monsters' Wolf loaded once, from S0 on")
  await freshUses()
  const messageMark = messages.size
  let it = await made(transform('anyGreyWolf00000'))
  const grey = formOf()
  assert.deepEqual([it.result.status, it.result.wildShape.form], ['done', { id: 'anyGreyWolf00000', name: 'Grey Wolf', uuid: 'Actor.greyWolf00000000' }], 'H8: done')
  assert.equal(port.transforms.at(-1).source, 'Actor.greyWolf00000000', "H8: dnd5e's own change, into the world's actor")
  assert.deepEqual([recordOf(grey).uuid, recordOf(grey).profile, shapeItem().system.uses.spent], ['Actor.greyWolf00000000', 'anyGreyWolf00000', 1], 'H8: the record, a use spent')
  assert.deepEqual(linesSince(messageMark), ['<p>Elowen uses Wild Shape and becomes a Grey Wolf.</p>'], 'H8: the chat line')
  assert.deepEqual([elowenHall.actorId, elowenForest.actorId, lastSheet().form?.name], [grey.id, grey.id, 'Grey Wolf'], 'H8: both her tokens, and her sheet, the form\'s')
  await transformation(false, 'updateSetting')
  assert.deepEqual([knownAt('anyGreyWolf00000').why, lastSheet().form?.name], ['transformation', 'Grey Wolf'], 'H8: no longer usable while she is in it')
  it = await made(revert())
  assert.deepEqual([it.result.status, formOf(), elowenHall.actorId, elowenForest.actorId], ['done', undefined, 'elowen', 'elowen'], 'H8: her return never refused for it')
  await transformation(true, 'updateSetting')
  assert.equal((await made(transform('anyMonWolf000000'))).result.status, 'done', "H8: into the Monsters' Wolf")
  assert.equal((await made(revert())).result.status, 'done')
  await freshUses()
  fromAnywhere.add('H8')

  // H9, a world actor read as it stands, each change of it sending her sheet again.
  await posts(() => greyWolf.update({ name: 'Dire Pup' }), 'her sheet, the Grey Wolf renamed')
  assert.deepEqual(knownAt('anyGreyWolf00000').name, 'Dire Pup', 'H9: renamed in Foundry, renamed here')
  assert.deepEqual(reads(), USABLE_READS, 'H9: nothing else changed')
  await posts(() => greyWolf.update({ name: 'Grey Wolf' }), 'her sheet, the Grey Wolf named again')
  await posts(() => greyWolf.update({ 'ownership.alice': CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE }), 'her sheet, the Grey Wolf unshared')
  assert.equal(knownAt('anyGreyWolf00000').why, 'permission', 'H9: unshared: "permission"')
  await posts(() => greyWolf.update({ 'ownership.alice': CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }), 'her sheet, the Grey Wolf shared again')
  assert.deepEqual(reads(), USABLE_READS)
  // The campaign's switch off: her sheet sent again all the same as the Grey Wolf changes, and as
  // Allow Transformation does, as her Wild Shape is on it whatever the switch.
  await campaignAs({ wildShape: false })
  assert.deepEqual([getCampaigns()[0].wildShape, helloOf().features.wildShape, reads()], [false, OFF, USABLE_READS], 'H9: the switch off, the hello saying so, her known forms as before')
  await posts(() => greyWolf.update({ name: 'Dire Pup' }), 'her sheet, the switch off, the Grey Wolf renamed')
  assert.equal(knownAt('anyGreyWolf00000').name, 'Dire Pup', 'H9: the switch off: renamed in Foundry, renamed here')
  await transformation(false, 'updateSetting')
  assert.equal(knownAt('anyGreyWolf00000').why, 'transformation', 'H9: the switch off: Allow Transformation off, "transformation"')
  await transformation(true, 'updateSetting')
  await posts(() => greyWolf.update({ name: 'Grey Wolf' }), 'her sheet, the switch off, the Grey Wolf named again')
  await campaignAs({ wildShape: true })
  assert.deepEqual(reads(), USABLE_READS, 'H9: the switch on again: as before')
  fromAnywhere.add('H9')

  // H10, a world actor deleted, and one made: "gone", and usable; an entry gone refused "gone" on
  // its change.
  await posts(() => Actor.implementation.deleteDocuments(['greyWolf00000000']), 'her sheet, the Grey Wolf deleted')
  assert.equal(knownAt('anyGreyWolf00000').why, 'gone', 'H10: deleted: "gone"')
  await refusedInto('anyGreyWolf00000', 'gone', 'H10: a change into it "gone"')
  await posts(() => worldBeast('Wolf', { _id: 'lateWolf00000000', name: 'Late Wolf' }), 'her sheet, the Late Wolf made')
  assert.deepEqual([knownAt('anyLateWolf00000').pool, knownAt('anyLateWolf00000').fits, knownAt('anyLateWolf00000').cr], [true, true, 0.25], 'H10: made: usable')
  await refusedInto('anyMonGone000000', 'gone', 'H10: an entry gone from the Monsters: "gone"')
  fromAnywhere.add('H10')

  // H11, the rules, as for any known form.
  for (const [id, why] of [['anyApe0000000000', 'the Giant Ape, above her CR'], ['anyPackWolf00000', 'the Pack Wolf, in a world folder named Summons']]) {
    await refusedInto(id, 'form', `H11: ${why}: "form"`)
  }
  fromAnywhere.add('H11')

  // H12, the Moon's floor: a world beast's own armor class known wherever his players may observe
  // it.
  const ironSource = actors24Source('Brown Bear')
  ironSource.system.attributes.ac = { calc: 'natural', flat: 16 }
  const ironBear = await Actor.implementation.create({ ...ironSource, _id: 'ironBear00000000', name: 'Iron Bear', folder: null, ownership: { default: 0, bob: 2 } }, { keepId: true })
  const IRON_BEAR = { _id: 'anyIronBear00000', name: 'Iron Bear', uuid: 'Actor.ironBear00000000' }
  // Rowan's Wild Shape links forms once he has learned one (as dnd5e 6's run hasn't made him yet).
  assert.equal((await made(learn(uuidOf('Brown Bear'), null, { actorId: 'rowan' }))).result.status, 'done')
  const rowanBefore = profilesOf(rowan).map(profile => ({ ...profile, movement: [], sizes: [], types: [] }))
  // Rowan knowing the Iron Bear alone, a form from anywhere else and none of the campaign's: sent
  // again as it changes, and as Allow Transformation does, as Elowen is.
  await posts(() => shapeItem(rowan).update({ [`system.activities.${ACTIVITY}.profiles`]: [IRON_BEAR] }), "Rowan's sheet, the Iron Bear his one known form", 'rowan')
  assert.deepEqual(lastSheet('rowan').wildShape.known.map(each => [each.id, each.pool, each.fits]), [['anyIronBear00000', true, true]], 'H12: Rowan knowing the Iron Bear alone: usable')
  await posts(() => ironBear.update({ name: 'Iron Sow' }), "Rowan's sheet, the Iron Bear renamed", 'rowan')
  assert.equal(knownAt('anyIronBear00000', 'rowan').name, 'Iron Sow', 'H12: renamed in Foundry, renamed on the sheet of a druid who knows it alone')
  await posts(() => ironBear.update({ name: 'Iron Bear' }), "Rowan's sheet, the Iron Bear named again", 'rowan')
  await transformation(false, 'updateSetting', 'rowan')
  assert.equal(knownAt('anyIronBear00000', 'rowan').why, 'transformation', 'H12: Allow Transformation off: Rowan, who knows none of the campaign\'s, sent again')
  await transformation(true, 'updateSetting', 'rowan')
  assert.equal(knownAt('anyIronBear00000', 'rowan').pool, true, 'H12: on again: usable')
  await posts(() => shapeItem(rowan).update({ [`system.activities.${ACTIVITY}.profiles`]: [...rowanBefore, IRON_BEAR] }), "Rowan's sheet, the Brown Bear and the Iron Bear", 'rowan')
  await freshUses(rowan)
  it = await made(transform('anyIronBear00000', { actorId: 'rowan' }))
  assert.deepEqual([it.result.status, formOf(rowan).system.attributes.ac.value, lastSheet('rowan').form?.flooredAc], ['done', 16, false], "H12: AC 16, the Iron Bear's own, not the Moon's floor")
  await transformation(false, 'updateSetting', 'rowan')
  assert.deepEqual([knownAt('anyIronBear00000', 'rowan').why, lastSheet('rowan').form?.flooredAc], ['transformation', false], 'H12: Allow Transformation off: still its own')
  // While he is the Iron Bear: an app that says wildShape 1 is sent the floor as for any form from
  // anywhere else, its own armor class never read; one that says 3 as one that says 2.
  await answerAs(1, 'rowan')
  assert.deepEqual([knownAt('anyIronBear00000', 'rowan'), lastSheet('rowan').form?.flooredAc], [{ id: 'anyIronBear00000', name: 'Iron Bear', pool: false }, true], 'H12: at wildShape 1, by name alone, and his armor class taken for the Moon\'s floor')
  await answerAs(3, 'rowan')
  await until(() => knownAt('anyThorin0000000')?.why, "Elowen's sheet at wildShape 3")
  assert.deepEqual([knownAt('anyIronBear00000', 'rowan').why, lastSheet('rowan').form?.flooredAc], ['transformation', false], 'H12: at wildShape 3, as at 2')
  assert.deepEqual(reads(), { ...USABLE_READS, anyGreyWolf00000: 'gone', anyMonWolf000000: 'transformation', anyMonGone000000: 'transformation', anyApe0000000000: 'transformation',
    anyPackWolf00000: 'transformation', anyLateWolf00000: 'transformation' }, 'H12: Elowen\'s at wildShape 3, as at 2, Allow Transformation off')
  // With no player, Bob no longer his Owner nor his form's, none may observe the Iron Bear: his
  // armor class is taken for the Moon's floor.
  const ironForm = formOf(rowan)
  await posts(async () => {
    await ironForm.update({ 'ownership.-=bob': null })
    await rowan.update({ 'ownership.-=bob': null })
  }, "Rowan's sheet, no player", 'rowan')
  assert.deepEqual([knownAt('anyIronBear00000', 'rowan').why, lastSheet('rowan').form?.flooredAc], ['owner', true], 'H12: no player: "owner", and the Moon\'s floor')
  await posts(async () => {
    await rowan.update({ 'ownership.bob': OWNER })
    await ironForm.update({ 'ownership.bob': OWNER })
  }, "Rowan's sheet, Bob his Owner again", 'rowan')
  assert.equal(lastSheet('rowan').form?.flooredAc, false)
  assert.equal((await made(revert({ actorId: 'rowan' }))).result.status, 'done')
  await transformation(true, 'updateSetting')
  fromAnywhere.add('H12')

  // Hz, back to wildShape 1, every check passing: each by name alone again, a change refused
  // "form".
  await answerAs(1)
  assert.deepEqual(ANYWHERE.map(({ _id }) => knownAt(_id)), ANYWHERE.map(({ _id, name }) => ({ id: _id, name, pool: false })), 'Hz: wildShape 1 again: by name alone, no why')
  await refusedInto('anyLateWolf00000', 'form', 'Hz: a change into a world actor she could use "form"')
  fromAnywhere.add('Hz')

  // R, the world put back as 15b found it.
  app.features.delete('camp-a')
  settings.set('allowPolymorphing', false)
  await setting('dnd5e.allowPolymorphing', 'updateSetting')
  await Hooks.callAll('updateSetting', { key: 'core.permissions' })
  delete game.permissions.ACTOR_CREATE
  await Actor.implementation.deleteDocuments(['lateWolf00000000', 'worldApe00000000', 'summonWolf000000', 'ironBear00000000'])
  game.folders.delete('summonsFolder000')
  packs.delete('world.staves')
  await posts(() => shapeItem().update({ [`system.activities.${ACTIVITY}.profiles`]: before }), 'her sheet, her profiles put back')
  await shapeItem(rowan).update({ [`system.activities.${ACTIVITY}.profiles`]: rowanBefore })
  await freshUses()
  await freshUses(rowan)
  await settle(80)
  assert.deepEqual([formOf(), formOf(rowan), lastSheet().wildShape.known.length, game.permissions.ACTOR_CREATE], [undefined, undefined, before.length, undefined], 'R: put back')
  ok(`known forms from anywhere (0.54.0; ${[...fromAnywhere].join(', ')}): to an app that says wildShape 1, by name alone with no why and refused "form"; at 2, sent again with no hello, and nothing sent for the same answer again; at 3 as at 2; each with why not, the form's own reasons first ("source" a token's actor, an item, or an item of a world actor or of a compendium's or in one, "gone" a world actor or compendium not there or a compendium of Items, "owner" no player or one not her Owner, an assigned player with no level on her or only her Observer, or beside another assigned her who is Owner through her default, "permission" one may not observe it, Limited or a hidden compendium, never telling an entry missing from it, "transformation", then "create", one player without Create New Actors of his own beside one with it), each usable listed with its numbers, a world actor's read as it stands and never through fromUuid, a compendium's loaded once, an entry gone found false; Allow Transformation and the compendiums' configuration watched by createSetting and updateSetting, a world actor's creation, change and deletion, for a druid who knows only forms from anywhere else too, and whatever the campaign's switch; a permission that can't be read not held, her Wild Shape kept; a change into the world's Grey Wolf as into a Beast of the compendiums, its record, use, line and tokens, a return never refused once unusable; a deleted one "gone", an entry gone refused "gone", the rules' "form" (CR, a world folder named Summons); the Moon's floor from a world beast's own armor class, at 2 or 3 where his players may observe it, never at 1 or with no player; back at 1 as before`)
}



/* -------------------------------------------- */
/*  2. Fetching                                 */
/* -------------------------------------------- */

const { send } = await import(`${MODULE}/scripts/transport.mjs`)
const pollsOf = () => app.polls.filter(id => id === 'camp-a').length
const polling = async () => { const before = pollsOf(); await settle(150); return pollsOf() > before + 1 }
// Since module 0.60.0 (item 155): fetched for once two polls more come, waited for up to four
// seconds; not fetched for, as fewer come in 150 ms (`polling`).
const pollsCome = () => {
  const before = pollsOf()
  return until(() => pollsOf() > before + 1, 'fetches of commands').then(() => true, () => false)
}
const campaign = () => getCampaigns()[0]
assert.deepEqual([campaign().rolls, campaign().transfers, campaign().dishes, campaign().effects], [false, false, false, false], 'every other switch off')
assert.equal(await pollsCome(), true, 'fetched for, the answer {commands: true, wildShape: 1} alone')
for (const [features, why] of [
  [{ wildShape: 1 }, 'without commands'], [{ commands: true, wildShape: 0 }, 'wildShape: 0'], [{ commands: true, wildShape: '1' }, 'wildShape: "1"'],
  [{ commands: true, wildShape: true }, 'wildShape: true'], [{ commands: true }, 'an answer without wildShape'],
]) {
  app.features.set('camp-a', features)
  await hello()
  await settle(60)
  assert.equal(await polling(), false, why)
}
assert.equal(wildShapeReader('camp-a'), false, 'the reader dropped by an answer without wildShape')
// A heartbeat's answer that gains it sends the campaign's sheets again, with no hello.
let mark = app.events.length
app.features.delete('camp-a')
send('bridge.heartbeat', {}, campaign(), { sequenced: false })
await until(() => wildShapeReader('camp-a'), 'the reader on')
await until(() => sent('character.updated').filter(e => app.events.indexOf(e) >= mark).length >= 5, "the campaign's sheets again")
assert.deepEqual(new Set(sent('character.updated').filter(e => app.events.indexOf(e) >= mark).map(e => e.data.character.id)),
  new Set(['elowen', 'rowan', 'oak', 'fern', 'thorin']), 'every character')
assert.equal(sent('bridge.hello').filter(e => app.events.indexOf(e) >= mark).length, 0, 'with no hello')
assert.ok(lastSheet('elowen').wildShape, 'with her Wild Shape now')
assert.equal(await pollsCome(), true, 'fetched again')
await campaignAs({ wildShape: false })
await settle(60)
assert.equal(await polling(), false, 'the switch off: not fetched for, the app taking Wild Shape though it does')
await campaignAs({ wildShape: true })
await settle(60)
assert.equal(await pollsCome(), true)
ok('with every other switch off, the campaign is fetched for where its switch is on and the answer says wildShape: 1 with commands; 0, "1", true, none or no commands don\'t count, and an answer without it drops the reader; a heartbeat\'s answer gaining it sends every character\'s sheet again with no hello; the switch off, not fetched for')

/* -------------------------------------------- */
/*  3. The block                                */
/* -------------------------------------------- */

const blockOf = id => lastSheet(id).wildShape
const ELOWEN_BLOCK = {
  item: WILD_SHAPE, uses: { value: 2, max: 2 }, level: 5, circle: null, limits: { count: 6, cr: 0.5, fly: false }, hours: 2, temp: 5,
  acFloor: null, known: [], swap: false, resurgence: true, ended: null,
}
assert.deepEqual(blockOf('elowen'), ELOWEN_BLOCK, "Elowen's")
assert.deepEqual(Object.keys(blockOf('elowen')), Object.keys(ELOWEN_BLOCK), 'its keys in their order')
const rowanBlock = blockOf('rowan')
assert.deepEqual([rowanBlock.level, rowanBlock.circle, rowanBlock.limits, rowanBlock.hours, rowanBlock.temp, rowanBlock.acFloor, rowanBlock.uses, rowanBlock.resurgence],
  [6, 'moon', { count: 6, cr: 2, fly: false }, 3, 18, 16, { value: 3, max: 3 }, false], "Rowan's, of the Moon")
assert.deepEqual([blockOf('oak').limits, blockOf('oak').hours, blockOf('oak').temp], [{ count: 8, cr: 1, fly: true }, 4, 8], "Oak's")
assert.equal(blockOf('fern'), undefined, "Fern's, a 2014 druid's: none")
assert.equal(blockOf('thorin'), undefined, "Thorin's: none")
assert.equal(lastSheet('elowen').form, undefined, 'no form while she is herself')
app.features.set('camp-a', { commands: true })
await hello()
assert.equal(blockOf('elowen'), undefined, 'to an app that takes no Wild Shape: none')
app.features.delete('camp-a')
await hello()
assert.deepEqual(blockOf('elowen'), ELOWEN_BLOCK)
ok("the wildShape block: Elowen's {level 5, limits {count 6, cr 0.5, fly false}, hours 2, temp 5, acFloor null, known [], swap false, resurgence true, ended null}, its keys in order; Rowan's of the Moon {cr 2, temp 18, acFloor 16}; Oak's {fly true, count 8}; none for Fern (2014) or Thorin, nor to an app that takes no Wild Shape")

/* -------------------------------------------- */
/*  4. forms                                    */
/* -------------------------------------------- */

const ELOWEN_FORMS = ['Rat', 'Spider', 'Panther', 'Riding Horse', 'Wolf', 'Black Bear', 'Crocodile', 'Reef Shark']
let writes = port.tokenWrites.length
let items = 0
const countItems = Hooks.on('updateItem', () => { items++ })
let it = await made(listing())
assert.deepEqual(it.result, { id: it.command.id, ...DONE, messageId: null, visible: true, wildShape: it.result.wildShape })
assert.deepEqual(Object.keys(it.result.wildShape), ['op', 'forms', 'more', 'limits'])
assert.deepEqual([it.result.wildShape.op, it.result.wildShape.more, it.result.wildShape.limits], ['forms', false, { count: 6, cr: 0.5, fly: false }])
assert.deepEqual(it.result.wildShape.forms.map(form => form.name), ELOWEN_FORMS, 'by Challenge Rating, then name')
const wolfRow = it.result.wildShape.forms.find(form => form.name === 'Wolf')
assert.deepEqual(wolfRow, {
  uuid: uuidOf('Wolf'), name: 'Wolf', img: 'systems/dnd5e/tokens/beast/Wolf.webp', size: 'Medium', cr: 0.25, ac: 12, speeds: ['Walk 40 ft'], known: false,
}, "the Wolf's row, its armor class worked out from its Dexterity")
assert.ok(it.result.wildShape.forms.every(form => Number.isFinite(form.ac) && form.speeds.length), 'each with its armor class and speeds')
// Read from the index as dnd5e 5.3.3 saves every 2024 Beast's speeds (wolf.yml:353-356): each a formula,
// "40", and no units, which only a prepared document has as 40 and "ft".
const wolfSaved = packs.get('dnd5e.actors24').index.get(uuidOf('Wolf').split('.').at(-1)).system.attributes.movement
assert.deepEqual([wolfSaved.walk, wolfSaved.units], ['40', null], "the Wolf's index entry as saved")
assert.deepEqual(it.result.wildShape.forms.find(form => form.name === 'Black Bear').speeds, ['Walk 30 ft', 'Climb 30 ft', 'Swim 30 ft'],
  "the Black Bear's three speeds, as dnd5e labels them")
assert.equal(it.result.wildShape.forms.find(form => form.name === 'Crocodile').ac, 12, "the Crocodile's natural armor")
assert.deepEqual([sheetsIn(it), items, port.tokenWrites.length - writes], [[], 0, 0], 'nothing written, no sheet sent')
it = await made(listing({ actorId: 'oak' }))
const oakForms = it.result.wildShape.forms.map(form => form.name)
assert.deepEqual(oakForms, ['Rat', 'Spider', 'Giant Bat', 'Panther', 'Riding Horse', 'Wolf', 'Black Bear', 'Crocodile', 'Giant Wasp', 'Reef Shark', 'Brown Bear', 'Dire Wolf'],
  "Oak's adds the Giant Bat and Giant Wasp (fly at level 8), the Brown Bear and Dire Wolf (CR 1)")
assert.ok(!oakForms.includes('Giant Eagle'), 'still no Giant Eagle, a Celestial')
assert.deepEqual(it.result.wildShape.limits, { count: 8, cr: 1, fly: true })
// The Giant Insect, a Beast with no Challenge Rating, is in the Summons' folder too: by its CR alone, outside it, never.
const insect = packs.get('dnd5e.actors24').index.get('phbmobGiantInsec')
assert.deepEqual([eligible(insect, wildShapeRules(oak), packs.get('dnd5e.actors24')), eligible({ ...insect, folder: null }, wildShapeRules(oak), null)], [false, false],
  'a Beast with no Challenge Rating, in a summon\'s folder or not')
Hooks.off('updateItem', countItems)
// A flying Beast saved under dnd5e 6, its speeds under movement.speeds as a compendium the Gamemaster
// built holds them, the index unmigrated: never listed, learned or taken below level 8.
const HAWK = {
  _id: 'hawkSix000000000', name: 'Hawk Six', type: 'npc', img: 'icons/hawk.webp',
  system: {
    abilities: { str: { value: 5 }, dex: { value: 16 }, con: { value: 8 }, int: { value: 2 }, wis: { value: 14 }, cha: { value: 6 } },
    attributes: { ac: { calc: 'natural', flat: 13 }, hp: { value: 1, max: 1 }, movement: { speeds: { fly: '60', walk: '10' } } },
    details: { cr: 0, type: { value: 'beast' } }, traits: { size: 'tiny' },
  },
}
const homebrew = new t5.PackStandIn({ collection: 'world.homebrew', title: 'Homebrew', packageType: 'world', documents: [HAWK] })
packs.set(homebrew.collection, homebrew)
await campaignAs({ wildShapePacks: ['dnd5e.actors24', 'world.homebrew'] })
const hawk = 'Compendium.world.homebrew.Actor.hawkSix000000000'
await homebrew.getIndex({ fields: ['system.attributes.movement', 'system.details.cr', 'system.details.type'] })
assert.deepEqual(homebrew.index.get(HAWK._id).system.attributes.movement.speeds, { fly: '60', walk: '10' }, 'its index as saved, dnd5e 6\'s shape')
assert.deepEqual([eligible(homebrew.index.get(HAWK._id), wildShapeRules(elowen), homebrew), eligible(homebrew.index.get(HAWK._id), wildShapeRules(oak), homebrew)], [false, true],
  "a Fly Speed under movement.speeds: refused below level 8, Oak's at 8")
assert.ok(!(await made(listing())).result.wildShape.forms.some(form => form.name === 'Hawk Six'), "not among Elowen's Beasts")
assert.ok((await made(listing({ actorId: 'oak' }))).result.wildShape.forms.some(form => form.name === 'Hawk Six'), "among Oak's")
assert.deepEqual(refusal(await made(learn(hawk))), ['failed', 'form', null], 'not learned by Elowen')
// More than MOST_FORMS Beasts in the ticked compendiums: the first 200 by Challenge Rating then name, and more.
const HORDE = Array.from({ length: 205 }, (_, n) => ({
  _id: `hordeBeast${String(n).padStart(6, '0')}`, name: `Horde Beast ${String(n).padStart(3, '0')}`, type: 'npc',
  system: { attributes: { movement: { walk: 30 } }, details: { cr: 0.125, type: { value: 'beast' } }, traits: { size: 'sm' } },
}))
const horde = new t5.PackStandIn({ collection: 'world.horde', title: 'Horde', packageType: 'world', documents: HORDE })
packs.set(horde.collection, horde)
await campaignAs({ wildShapePacks: ['dnd5e.actors24', 'world.horde'] })
it = await made(listing())
assert.deepEqual([it.result.wildShape.forms.length, it.result.wildShape.more], [200, true], 'at most 200, more: true past it')
assert.deepEqual(it.result.wildShape.forms.map(form => form.name), ['Rat', 'Spider', ...HORDE.slice(0, 198).map(beast => beast.name)],
  'the first 200 by Challenge Rating (0, then ⅛), then name')
await campaignAs({ wildShapePacks: ['dnd5e.actors24'] })
packs.delete('world.homebrew')
packs.delete('world.horde')
// A forms sent while a roll of Elowen's is held is answered before it: its own queue.
await campaignAs({ rolls: true })
elowen.hang = true
const held = { id: 'roll-held', actorId: 'elowen', kind: 'skill', key: 'prc', mode: 0, explicit: false, extras: [], dice: [{ faces: 20, results: [12] }] }
const behind = listing()
app.waiting.set('camp-a', [held, behind])
app.wake?.()
await until(() => resultIndex(behind.id) >= 0, 'the forms behind the held roll')
assert.equal(resultIndex(held.id), -1, 'answered while the roll is still held')
await until(() => resultIndex(held.id) >= 0, "the held roll's watchdog", 8000)
elowen.hang = false
await campaignAs({ rolls: false })
ok("forms: Elowen's eight Beasts by Challenge Rating then name, each with its armor class (the Wolf's 12, worked out) and speeds, read from the index as dnd5e 5.3.3 saves them (\"40\", no units) and labelled as a prepared sheet's (\"Walk 40 ft\"), none flying, above CR ½, a Celestial, a swarm, CR-less, in a spell's, an item's or a summon's folder, or from dnd5e.monsters; Oak's adds the Giant Bat, Giant Wasp, Brown Bear and Dire Wolf, never the Giant Eagle; a flying Beast saved in dnd5e 6's shape (movement.speeds.fly) refused below level 8, listed for Oak, never learned by Elowen; past 200 Beasts, the first 200 by CR then name and more: true; nothing written, no sheet sent; answered while a roll of Elowen's is held, on its own queue")

/* -------------------------------------------- */
/*  5. learn                                    */
/* -------------------------------------------- */

const itemWrites = []
Hooks.on('updateItem', (item, changes, options) => itemWrites.push({ actor: item.actor?.id, item: item.id, changes, options }))
const knownOf = (id = 'elowen') => lastSheet(id).wildShape.known
mark = itemWrites.length
it = await made(learn(uuidOf('Wolf')))
const wolfId = profilesOf()[0]?._id
assert.deepEqual(it.result, { id: it.command.id, ...DONE, messageId: null, visible: true,
  wildShape: { op: 'learn', form: { id: wolfId, name: 'Wolf', uuid: uuidOf('Wolf') }, replaced: null } })
const activity = shapeItem().system.activities.get(ACTIVITY)
assert.equal(activity.transform.mode, '', 'her Wild Shape now links its forms')
assert.deepEqual(activity.profiles.map(profile => [profile.name, profile.uuid]), [['Wolf', uuidOf('Wolf')]], 'one profile, the CR profiles gone')
assert.ok(!activity.profiles.some(profile => CR_PROFILES.includes(profile._id)))
assert.match(wolfId, /^[A-Za-z0-9]{16}$/)
assert.deepEqual(itemWrites.slice(mark).map(each => [each.item, each.options.sendingStone]), [[WILD_SHAPE, 'wildShape']], 'one write of her Wild Shape, marked')
assert.ok(sheetsIn(it).length >= 1, 'the sheet before the result')
assert.deepEqual(sheetsIn(it).at(-1).data.character.sheet.wildShape.known.map(each => each.name), ['Wolf'])
await until(() => knownOf()[0]?.ac === 12, "the Wolf's summary, once loaded")
assert.deepEqual(knownOf()[0], {
  id: wolfId, uuid: uuidOf('Wolf'), name: 'Wolf', img: 'systems/dnd5e/tokens/beast/Wolf.webp', size: 'Medium', cr: 0.25, ac: 12,
  speeds: ['Walk 40 ft'], attack: { name: 'Bite', toHit: 4, damage: '1d6 + 2' }, pool: true, fits: true,
}, "known[0], the Wolf, as dnd5e's own stat block has it")
for (const name of ['Black Bear', 'Panther', 'Rat', 'Spider', 'Reef Shark']) {
  it = await made(learn(uuidOf(name)))
  assert.equal(it.result.status, 'done', name)
}
assert.deepEqual(profilesOf().map(profile => profile.name), ['Wolf', 'Black Bear', 'Panther', 'Rat', 'Spider', 'Reef Shark'], 'six, in the order learned')
assert.equal(profilesOf()[0]._id, wolfId, "the Wolf's id kept")
const profileId = name => profilesOf().find(profile => profile.name === name)._id
mark = itemWrites.length
for (const [command, reason, why] of [
  [learn(uuidOf('Crocodile')), 'full', 'the seventh'],
  [learn(uuidOf('Brown Bear')), 'form', 'the Brown Bear, CR 1'],
  [learn(uuidOf('Giant Bat')), 'form', 'the Giant Bat, flying'],
  [learn(uuidOf('Giant Eagle')), 'form', 'the Giant Eagle, a Celestial'],
  [learn(uuidOf('Swarm of Rats')), 'form', 'a swarm'],
  [learn(uuidOf('Phantom Steed')), 'form', "a spell's creature"],
  [learn(uuidOf('Giant Insect')), 'form', 'a summon with no CR'],
  [learn(beastUuid('Wolf', 'dnd5e.monsters')), 'form', 'the 2014 Wolf, not among the packs'],
  [learn('Compendium.dnd5e.actors24.Actor.nothing000000000'), 'gone', 'an id not in the pack'],
  [learn(uuidOf('Crocodile'), profileId('Panther')), 'swap', 'a replacement with no Long Rest'],
]) {
  it = await made(command)
  assert.deepEqual(refusal(it), ['failed', reason, null], why)
  assert.deepEqual(sheetsIn(it), [], `${why}: no sheet`)
}
it = await made(learn(uuidOf('Wolf')))
assert.deepEqual(it.result.wildShape, { op: 'learn', form: { id: wolfId, name: 'Wolf', uuid: uuidOf('Wolf') }, replaced: null }, 'the Wolf again: done')
assert.deepEqual([itemWrites.slice(mark), sheetsIn(it)], [[], []], 'nothing written for any, no sheet')
ok('learn: the first Wolf switches her Wild Shape to linked forms with one profile {name, uuid}, the CR profiles gone, one write marked, the sheet before the result and then known[0] with ac 12 and the Bite; six learned in order; the seventh "full"; CR 1, flying, a Celestial, a swarm, a spell\'s or CR-less creature and dnd5e.monsters\' Wolf "form"; an id not in the pack "gone"; a replacement with no Long Rest "swap"; the Wolf again done; nothing written for any')

/* -------------------------------------------- */
/*  6. The Long Rest                            */
/* -------------------------------------------- */

const swapOf = (actor = elowen) => shapeItem(actor).flags?.['sending-stone']?.wildShape?.swap
await rest(elowen, { type: 'short' })
await settle()
assert.notEqual(swapOf(), true, 'a short rest: no replacement')
await rest(elowen, { type: 'long' })
await until(() => swapOf() === true, 'the replacement after a Long Rest')
await until(() => lastSheet().wildShape.swap === true, 'swap: true on her sheet')
// A druid of no campaign, with known forms, the switch on: nothing written.
const willow = new t5.TActor({ ...oak.toObject(), _id: 'willow', name: 'Willow' })
actors.set('willow', willow)
await willow.items.get(WILD_SHAPE).update({ [`system.activities.${ACTIVITY}.transform.mode`]: '', [`system.activities.${ACTIVITY}.profiles`]: [{ _id: 'willowWolf000000', name: 'Wolf', uuid: uuidOf('Wolf') }] })
mark = itemWrites.length
await rest(willow, { type: 'long' })
await settle()
assert.deepEqual([itemWrites.slice(mark).filter(each => each.options?.sendingStone), swapOf(willow)], [[], undefined], 'a druid of no campaign: nothing written')
actors.delete('willow')
const pantherId = profileId('Panther')
mark = itemWrites.length
it = await made(learn(uuidOf('Riding Horse'), pantherId))
assert.deepEqual(it.result.wildShape, { op: 'learn', form: { id: pantherId, name: 'Riding Horse', uuid: uuidOf('Riding Horse') }, replaced: { id: pantherId, name: 'Panther' } })
assert.deepEqual(profilesOf().map(profile => [profile._id, profile.name]).find(([id]) => id === pantherId), [pantherId, 'Riding Horse'], "the profile's id kept")
assert.equal(profilesOf().length, 6)
const written = itemWrites.slice(mark).filter(each => each.item === WILD_SHAPE)
assert.equal(written.length, 1, 'one write')
assert.equal(written[0].changes.flags['sending-stone'].wildShape.swap, false, 'swap: false in the same update')
assert.ok(written[0].changes.system.activities[ACTIVITY].profiles, '…as the profiles')
assert.deepEqual(refusal(await made(learn(uuidOf('Crocodile'), profileId('Rat')))), ['failed', 'swap', null], 'a second replacement')
ok('the Long Rest: a short rest gives no replacement; a Long Rest sets swap, on her sheet too; a druid of no campaign, the switch on, gets nothing written; Panther replaced by the Riding Horse keeps its profile\'s id, swap false in the same update; a second replacement "swap"')

/* -------------------------------------------- */
/*  7. transform                                */
/* -------------------------------------------- */

const { PlainEffect, concentrateOn } = await import('./effects-core.mjs')
// Before her first change: Elowen Prone, and concentrating on Moonbeam, which keeps up a glow on Thorin.
await elowen.toggleStatusEffect('prone', { active: true })
await elowen.update({ 'system.attributes.inspiration': true })
const PRONE = dnd5e.utils.staticID('dnd5eprone')
const MOONBEAM = 'moonbeamConc0000'
const glow = new PlainEffect(thorin, { _id: 'moonbeamGlow0000', name: 'Moonbeam (Glow)', origin: 'Actor.elowen.Item.elowenMoonbeam00' })
thorin.effects.push(glow)
concentrateOn(elowen, new PlainEffect(elowen, {
  _id: MOONBEAM, name: 'Concentrating: Moonbeam', origin: 'Actor.elowen.Item.elowenMoonbeam00',
  flags: { dnd5e: { item: { id: 'elowenMoonbeam00', type: 'spell', uuid: 'Actor.elowen.Item.elowenMoonbeam00' } } },
}), [glow])
// And Bless from Rowan, Bob's, an effect the party put on her, which her own sheet lets her player turn off.
const BLESS = 'rowanBlessOnElow'
elowen.effects.push(new PlainEffect(elowen, { _id: BLESS, name: 'Bless', origin: 'Actor.rowan.Item.rowanBless000000', duration: { rounds: 10, value: 10, units: 'rounds', remaining: 10 } }))
await settle(80)
assert.deepEqual(characterSheet(elowen).effects.flatMap(section => section.effects).find(row => row.id === BLESS)?.ops, ['disable', 'delete'], 'Bless offered on her own sheet')
const order = []
const orderItem = Hooks.on('updateItem', (item, changes) => { if ((item.actor?.id === 'elowen') && changes.system?.uses) order.push(`spent ${item.system.uses.spent}`) })
const orderCreate = Hooks.on('createActor', actor => order.push(`created ${actor.name}`))
let tokenMark = port.tokenWrites.length
let messageMark = messages.size
const combatMark = app.events.length
const started = game.time.worldTime
it = await made(transform(wolfId))
Hooks.off('updateItem', orderItem)
Hooks.off('createActor', orderCreate)
const wolf = formOf()
assert.ok(wolf, 'a form')
assert.equal(wolf.name, 'Elowen (Wolf)')
assert.deepEqual(order, ['spent 1', 'created Elowen (Wolf)'], 'one use spent on her own Wild Shape, 2 → 1, before the form exists')
assert.deepEqual([shapeItem().system.uses.value, wolf.items.get(WILD_SHAPE).system.uses.value], [1, 1], 'one left, on hers and on the form\'s copy')
const call = port.transforms.at(-1)
assert.deepEqual([call.host, call.source], ['elowen', uuidOf('Wolf')])
assert.deepEqual(call.settings, {
  effects: ['otherOrigin', 'origin', 'feat', 'spell', 'class', 'background'], keep: ['bio', 'class', 'feats', 'hp', 'languages', 'mental', 'tempHP', 'type'],
  merge: ['saves', 'skills'], other: [], minimumAC: '0', preset: 'wildshape', spellLists: ['subclass:circle-moon'], tempFormula: '5', transformTokens: false,
}, "dnd5e's Wild Shape preset, the module's numbers, no token switch of dnd5e's")
assert.deepEqual(call.options, { renderSheet: false, sendingStone: { request: it.command.id, profile: wolfId } })
const record = recordOf(wolf)
assert.deepEqual(Object.keys(record), ['kind', 'uuid', 'name', 'img', 'cr', 'type', 'size', 'startedAt', 'hours', 'endsAt', 'profile', 'request', 'baseline'])
assert.deepEqual({ ...record, baseline: undefined }, {
  kind: 'wildShape', uuid: uuidOf('Wolf'), name: 'Wolf', img: 'systems/dnd5e/tokens/beast/Wolf.webp', cr: 0.25, type: 'Beast', size: 'Medium',
  startedAt: started, hours: 2, endsAt: started + 7200, profile: wolfId, request: it.command.id, baseline: undefined,
})
assert.deepEqual(record.baseline, {
  hp: 38, temp: 0,
  items: {
    elowenClass00000: { spent: 0, activities: {} }, [WILD_SHAPE]: { spent: 1, activities: { [ACTIVITY]: 0 } }, phbdrdWildResurg: { spent: 0, activities: {} },
    elowenLucky00000: { spent: 0, activities: {} }, elowenFeyStep000: { spent: 0, activities: { feyStepUse000000: 0 } },
  },
  hd: { elowenClass00000: 0 }, inspiration: true, exhaustion: 0, death: { success: 0, failure: 0 }, effects: [PRONE, MOONBEAM, BLESS],
  spells: { spell1: 4, spell2: 3, spell3: 2 }, formEffects: [], expired: [],
}, 'what she had going in: her uses, hit dice, hit points, the effects the form carries and her spell slots; and, since 0.49.0, the effects the form is made with that are not hers, none for a Wolf, and those of hers it carries that had already run out, none')
// Her tokens on both scenes, from dnd5e's own partial token data.
const tokenWrites = port.tokenWrites.slice(tokenMark)
assert.deepEqual(tokenWrites.map(each => each.scene).sort(), ['forest', 'hall'], 'one write on each scene: the viewed one and the other')
for (const { updates } of tokenWrites) {
  for (const update of updates) {
    assert.deepEqual([update.actorId, update.actorLink, update.name], [wolf.id, true, 'Elowen (Wolf)'])
    assert.ok(!('light' in update) && !('occlusion' in update), "no light or occlusion from the form's prototype")
    assert.ok(update.flags.dnd5e.previousTokenData && update.flags.dnd5e.isPolymorphed && (update.flags.dnd5e.originalActor === 'elowen'))
    assert.equal(update.texture.src, 'systems/dnd5e/tokens/beast/Wolf.webp')
  }
}
assert.deepEqual([elowenHall.actorId, elowenForest.actorId], [wolf.id, wolf.id], 'both her tokens are the Wolf')
assert.equal(elowenHall.flags.dnd5e.previousTokenData.name, 'Elowen')
// The combat again, her combatant hers.
const combats = app.events.slice(combatMark).filter(e => (e.type === 'combat.created') && (e.campaign?.id === 'camp-a'))
assert.ok(combats.length >= 1, 'the combat sent again')
assert.equal(combats.at(-1).data.combat.combatants.find(cb => cb.id === 'cbElowen').character, 'elowen', 'her combatant, the Wolf\'s token, hers')
assert.deepEqual(linesSince(messageMark), ['<p>Elowen uses Wild Shape and becomes a Wolf.</p>'], 'the chat line')
const line = [...messages.values()].at(-1)
assert.deepEqual([line.author?.id, line.speaker.actor, line.flags['sending-stone'].wildShape], ['alice', 'elowen', { op: 'transform', form: 'Wolf', why: null }])
// Her sheet, under her own id, is the form's.
const shaped = sheetsIn(it).at(-1)?.data.character
assert.ok(shaped, 'the sheet before the result')
assert.deepEqual([shaped.id, shaped.name], ['elowen', 'Elowen'], 'under her own id and name')
assert.deepEqual([shaped.sheet.ac, shaped.sheet.speed, shaped.sheet.hp.value, shaped.sheet.hp.temp], [12, { value: 40, units: 'ft' }, 38, 5], "the Wolf's AC and speed, her hit points, 5 temporary")
assert.deepEqual(shaped.sheet.form, {
  kind: 'wildShape', name: 'Wolf', img: 'systems/dnd5e/tokens/beast/Wolf.webp', size: 'Medium', cr: 0.25, type: 'Beast', profile: wolfId,
  hours: 2, minutesLeft: 120, flooredAc: false, beast: shaped.sheet.form.beast,
})
assert.deepEqual(shaped.sheet.form.beast.abilities, ['str', 'dex', 'con'])
untypedAbilityCase()
exhaustionMarksCase()
assert.ok(shaped.sheet.form.beast.skills.includes('ste'), 'Stealth the Wolf\'s, above hers')
assert.equal(shaped.sheet.wildShape.uses.value, 1, 'her Wild Shape on the form\'s sheet, one use left')
const rows = shaped.sheet.effects.flatMap(section => section.effects)
assert.ok(rows.some(row => row.id === BLESS) && rows.every(row => Array.isArray(row.ops) && !row.ops.length), "ops [] on every effect, Rowan's Bless on the form among them")
assert.deepEqual(it.result, { id: it.command.id, ...DONE, messageId: line.id, visible: true,
  wildShape: { op: 'transform', form: { id: wolfId, name: 'Wolf', uuid: uuidOf('Wolf') }, temp: 5, hours: 2 } })
// Time left, in whole minutes: a sheet at most once a world minute.
const sheetsSince = from => sent('character.updated').filter(e => (app.events.indexOf(e) >= from) && (e.data.character.id === 'elowen'))
await setWorldTime(started + 1)
await until(() => lastSheet().form.minutesLeft === 119, '119 minutes left')
await settle(80)
mark = app.events.length
await setWorldTime(started + 31)
await settle(120)
assert.equal(sheetsSince(mark).length, 0, '30 s on: no new sheet, minutesLeft unchanged')
await setWorldTime(started + 91)
await until(() => sheetsSince(mark).length, 'a sheet a minute on')
await settle(120)
assert.deepEqual(sheetsSince(mark).map(e => e.data.character.sheet.form.minutesLeft), [118], 'one, a minute on')
// A replacement of the form she's in.
await shapeItem().update({ 'flags.sending-stone.wildShape.swap': true })
assert.deepEqual(refusal(await made(learn(uuidOf('Crocodile'), wolfId))), ['failed', 'shaped', null], "the Wolf's profile, while she's the Wolf: shaped")
await shapeItem().update({ 'flags.sending-stone.wildShape.swap': false })
ok('transform into the Wolf: one use spent on her own Wild Shape (2 → 1) before the form exists; transformInto with the preset, tempFormula "5", minimumAC "0", transformTokens false, renderSheet false; "Elowen (Wolf)" with its record {kind, name, hours 2, endsAt startedAt + 7200, profile, request, baseline}; her tokens switched on both scenes from dnd5e\'s partial token data with previousTokenData; the combat sent again, her combatant hers; the chat line; her sheet under her own id the form\'s (AC 12, walk 40, her hit points, 5 temporary) with form {minutesLeft 120, flooredAc false, beast} and no effect ops; done {form, temp 5, hours 2}; a sheet a world minute, not 30 s, on; a replacement of the form she\'s in "shaped"')

// Since 0.52.0 (item 65): a form's check activity on Sanity is sent with its check to an app that
// reads checks on any ability the game has, as a heartbeat's answer says, and never to one before
// it; as is one of Rowan's own, unshaped, to an app that takes Wild Shape.
{
  const { Item5e } = await import('./activity5e.mjs')
  CONFIG.DND5E.abilities.san = { label: 'Sanity', abbreviation: 'san' }
  const witsItem = (actor, id) => new Item5e(actor, {
    id, name: 'Keen Wits', type: 'feat', system: { properties: [] },
    activities: [{ id: `${id.slice(0, 13)}Chk`, type: 'check', affects: '', range: 'self', check: { ability: 'san', associated: [], dc: { formula: '12' } } }],
  })
  wolf.items.set('wolfKeenWits0000', witsItem(wolf, 'wolfKeenWits0000'))
  rowan.items.set('rowanKeenWits000', witsItem(rowan, 'rowanKeenWits000'))
  const witsOf = (id, itemId) => lastSheet(id).actions?.flatMap(section => section.actions).find(action => action.id === itemId)
  const answered = async (features, why) => {
    const from = app.events.length
    if (features) app.features.set('camp-a', features)
    else app.features.delete('camp-a')
    send('bridge.heartbeat', {}, campaign(), { sequenced: false })
    await until(() => sheetsSince(from).length && sent('character.updated').some(e => (app.events.indexOf(e) >= from) && (e.data.character.id === 'rowan')), why)
    await settle(80)
  }
  const SANITY = { checks: [{ type: 'check', ability: 'san' }], dc: 12, own: true }
  await answered({ commands: true, wildShape: 1, anyAbility: 1 }, "her form's sheet and Rowan's again, with checks on any ability")
  assert.deepEqual([lastSheet().form?.name, witsOf('elowen', 'wolfKeenWits0000')?.check], ['Wolf', SANITY], `the form's Sanity check: ${JSON.stringify(witsOf('elowen', 'wolfKeenWits0000'))}`)
  assert.deepEqual([lastSheet('rowan').form, witsOf('rowan', 'rowanKeenWits000')?.check], [undefined, SANITY], "Rowan's own, unshaped")
  await answered(null, "her form's sheet and Rowan's again, without them")
  assert.deepEqual([lastSheet().form?.name, Boolean(witsOf('elowen', 'wolfKeenWits0000')), witsOf('elowen', 'wolfKeenWits0000')?.check], ['Wolf', true, undefined], 'to an app before 0.52.0, no check')
  assert.deepEqual([Boolean(witsOf('rowan', 'rowanKeenWits000')), witsOf('rowan', 'rowanKeenWits000')?.check], [true, undefined], "nor Rowan's")
  wolf.items.delete('wolfKeenWits0000')
  rowan.items.delete('rowanKeenWits000')
  delete CONFIG.DND5E.abilities.san
}
ok("since 0.52.0, a form's check activity on Sanity, and one of an unshaped character's, sent with its check once a heartbeat's answer says the app reads checks on any ability, and without it once it doesn't")

// Since 0.56.0 (item 121): a form's sheet marks, `capped`, each use Midi-QOL holds to its count, for
// an app that answers moreTargets 1, as a character's own does (targets.mjs); as does Rowan's own,
// unshaped, to an app that takes Wild Shape. Each is given a Bless of its own, its count written as a
// formula on the spell as dnd5e writes its own (Rowan's own Bless, which effects here name as
// their origin, is left as it is). Without Midi-QOL nothing is marked. Dropped, the form's sheet is
// sent again unmarked under Midi-QOL, as an older app is sent it.
{
  const { Item5e } = await import('./activity5e.mjs')
  const blessItem = (actor, id) => new Item5e(actor, {
    id, name: 'Bless', type: 'spell',
    system: {
      level: 1, method: 'spell', properties: [], description: { value: '<p>A blessing.</p>' },
      target: { affects: { type: 'creature', count: '@item.level + 2', choice: false, special: '' }, template: { units: '', contiguous: false, type: '' } },
    },
    activities: [{ id: `${id.slice(0, 12)}Cast`, type: 'utility', duration: { override: false }, effects: ['Blessed'] }],
  })
  wolf.items.set('wolfBlessing0000', blessItem(wolf, 'wolfBlessing0000'))
  rowan.items.set('rowanBlessing000', blessItem(rowan, 'rowanBlessing000'))
  // A use's targets on a sheet, wherever it lists the activity.
  const targetsOn = (sheet, activityId) => {
    let found
    const walk = value => {
      if (found || !value || (typeof value !== 'object')) return
      if (value.activity?.id === activityId) found = value.activity.targets
      else Object.values(value).forEach(walk)
    }
    walk(sheet)
    return found
  }
  const sheetsOf = (from, id) => sent('character.updated').filter(e => (app.events.indexOf(e) >= from) && (e.data.character.id === id))
  const answer = features => {
    const from = app.events.length
    app.features.set('camp-a', features)
    send('bridge.heartbeat', {}, campaign(), { sequenced: false })
    return from
  }
  let from = answer({ commands: true, wildShape: 1, moreTargets: 1 })
  // Both sent again, as the Bless new on each changes them, and under Midi-QOL its mark.
  await until(() => sheetsOf(from, 'elowen').some(e => targetsOn(e.data.character.sheet, 'wolfBlessingCast'))
    && sheetsOf(from, 'rowan').some(e => targetsOn(e.data.character.sheet, 'rowanBlessinCast')), "her form's sheet and Rowan's again, with their Blesses")
  await settle(80)
  const [formBless, rowanBless] = [targetsOn(lastSheet(), 'wolfBlessingCast'), targetsOn(lastSheet('rowan'), 'rowanBlessinCast')]
  assert.deepEqual([lastSheet().form?.name, formBless?.count, formBless?.capped], ['Wolf', 3, MIDI ? true : undefined], `the form's Bless: ${JSON.stringify(formBless)}`)
  assert.deepEqual([lastSheet('rowan').form, rowanBless?.count, rowanBless?.capped], [undefined, 3, MIDI ? true : undefined], `Rowan's own Bless, unshaped: ${JSON.stringify(rowanBless)}`)
  from = answer({ commands: true, wildShape: 1 })
  if (MIDI) await until(() => sheetsOf(from, 'elowen').length && sheetsOf(from, 'rowan').length, "her form's sheet and Rowan's again, unmarked")
  await settle(MIDI ? 80 : 320)
  assert.deepEqual([lastSheet().form?.name, JSON.stringify(lastSheet()).includes('"capped"'), JSON.stringify(lastSheet('rowan')).includes('"capped"')], ['Wolf', false, false], 'no mark to an app before 0.56.0')
  assert.deepEqual([sheetsOf(from, 'elowen').length, sheetsOf(from, 'rowan').length], MIDI ? [1, 1] : [0, 0], MIDI ? 'each sent again once, as its mark goes' : 'nothing to send again without Midi-QOL')
  wolf.items.delete('wolfBlessing0000')
  rowan.items.delete('rowanBlessing000')
  app.features.delete('camp-a')
}
ok(MIDI ? "since 0.56.0, a form's Bless and an unshaped character's, their counts formulas as Midi-QOL reads one, marked capped once a heartbeat's answer says the app sends more targets than a count; dropped, each sheet sent again unmarked"
  : "since 0.56.0, a form's sheet and an unshaped character's marked nothing without Midi-QOL, whatever the app's answer says of more targets")

/* -------------------------------------------- */
/*  11. revert                                  */
/* -------------------------------------------- */

// In form: Lucky spent, a hit die spent, Fey Step's own use spent, Heroic Inspiration used, 8 damage
// taken; her own Prone gone and Blinded gained; Moonbeam's concentration broken.
await wolf.items.get('elowenLucky00000').update({ 'system.uses.spent': 1 })
await wolf.items.get('elowenClass00000').update({ 'system.hd.spent': 1 })
await wolf.items.get('elowenFeyStep000').update({ 'system.activities.feyStepUse000000.uses.spent': 1 })
await wolf.update({ 'system.attributes.inspiration': false, 'system.attributes.hp.value': 30 })
await wolf.toggleStatusEffect('prone', { active: false })
await wolf.toggleStatusEffect('blinded', { active: true })
await wolf.effects.get(MOONBEAM).delete()
// Since 0.58.0 hers ends too at the bridge's next look, with its glow on Thorin, while she is
// shaped: both waited for, as the glow is deleted a turn of the event loop after hers.
await until(() => !elowen.effects.get(MOONBEAM) && !thorin.effects.includes(glow), "her own concentration ended at the bridge's next look, its glow with it")
assert.equal(thorin.effects.includes(glow), false, 'its glow on Thorin with it, while she is shaped')
// While she is the Wolf, the Gamemaster hides and turns her token on the Hall, the scene not viewed, and
// turns the Forest's: kept so on the return, never what they were at the change.
assert.ok(['rotation', 'elevation', 'hidden', 'level'].every(key => !(key in elowenHall.flags.dnd5e.previousTokenData)), 'where it stands not kept at the change')
Object.assign(elowenHall, { hidden: true, rotation: 90, elevation: 10 })
Object.assign(elowenForest, { hidden: true, rotation: 45 })
const BLINDED = dnd5e.utils.staticID('dnd5eblinded')
const deletes = []
const onDelete = Hooks.on('deleteActor', (actor, options) => deletes.push({ id: actor.id, options }))
tokenMark = port.tokenWrites.length
messageMark = messages.size
it = await made(revert())
Hooks.off('deleteActor', onDelete)
assert.equal(game.actors.get(wolf.id), undefined, 'the form deleted')
assert.deepEqual(deletes, [{ id: wolf.id, options: {} }], "by dnd5e's own return, with no options")
assert.deepEqual([elowenHall.actorId, elowenForest.actorId, elowenHall.name, elowenForest.name], ['elowen', 'elowen', 'Elowen', 'Elowen'], 'her tokens hers again on both scenes')
assert.equal(elowenHall.flags?.dnd5e?.previousTokenData, undefined, 'and their previous token data gone')
assert.deepEqual([elowenHall.hidden, elowenHall.rotation, elowenHall.elevation, elowenForest.hidden, elowenForest.rotation], [true, 90, 10, true, 45],
  'each where it stands now: the Hall\'s hidden and turned by the module, the Forest\'s turned by dnd5e')
Object.assign(elowenHall, { hidden: false, rotation: 0, elevation: 0 })
Object.assign(elowenForest, { hidden: false, rotation: 0 })
assert.deepEqual(port.tokenWrites.slice(tokenMark).map(each => [each.scene, each.options]).sort(),
  [['forest', { diff: false, recursive: false }], ['hall', { diff: false, recursive: false }]], "dnd5e's on the viewed scene, the module's on the other, as dnd5e writes them")
const hp = elowen.system.attributes.hp
assert.deepEqual([hp.value, hp.temp], [30, 5], 'her hit points as the form had them, and the 5 temporary kept')
assert.deepEqual([shapeItem().system.uses.spent, elowen.items.get('elowenLucky00000').system.uses.spent, elowen.items.get('elowenClass00000').system.hd.spent,
  elowen.items.get('elowenFeyStep000').system.activities.get('feyStepUse000000').uses.spent, elowen.system.attributes.inspiration],
[1, 1, 1, 1, false], "her Wild Shape's use as spent, Lucky's, a hit die, Fey Step's and her Heroic Inspiration carried back")
assert.deepEqual([elowen.effects.some(effect => effect.id === PRONE), elowen.effects.filter(effect => effect.id === BLINDED).length], [false, 1],
  'her Prone, removed in form, gone from her; Blinded, gained in form, hers, one effect')
assert.deepEqual([elowen.effects.some(effect => effect.id === MOONBEAM), thorin.effects.includes(glow), elowen.ended.at(-1)], [false, false, 'Concentrating: Moonbeam'],
  'Moonbeam broken in form: her own concentration ended, with what it kept up')
const ended = endedOf()
assert.deepEqual({ ...ended, at: undefined }, { form: 'Wolf', why: 'app', at: undefined, formId: wolf.id })
assert.ok(Math.abs(ended.at - Date.now()) < 5000, 'at the real time')
await settle(80)
assert.deepEqual(endedOf(), ended, 'after FORM_GONE_SETTLE still "app": no "foundry" written over it')
assert.deepEqual(linesSince(messageMark), ['<p>Elowen is no longer a Wolf: Wild Shape ends.</p>'])
const back = sheetsIn(it).at(-1)?.data.character.sheet
assert.ok(back && (back.form === undefined) && (back.ac === 12) && (back.speed.value === 30), 'her own sheet before the result, no form')
assert.deepEqual(back.wildShape.ended, { form: 'Wolf', why: 'app', at: ended.at, formId: wolf.id })
assert.deepEqual(it.result.wildShape, { op: 'revert', form: { name: 'Wolf' } })
it = await made(revert())
assert.deepEqual([it.result.status, it.result.wildShape, sheetsIn(it)], ['done', { op: 'revert', form: null }, []], 'again: done, form null')
ok('revert: the form deleted by dnd5e with no options, then her tokens back on both scenes, each hidden and turned as the Gamemaster left it while she was shaped; her hit points as the form had them, 5 temporary kept; the uses, the hit die and the activity\'s use she spent in form and her Heroic Inspiration used carried back; Prone, removed in form, gone from her; Blinded, gained in form, one effect on her; Moonbeam broken in form ends her concentration and its glow on Thorin (since 0.58.0 while she is still shaped); ended {form: Wolf, why: app, formId}, still after FORM_GONE_SETTLE; the chat line; her own sheet before the result; again, done with form null')

/* -------------------------------------------- */
/*  8. The higher temporary hit points          */
/* -------------------------------------------- */

await elowen.toggleStatusEffect('blinded', { active: false })
const reset = async (actor = elowen) => {
  await actor.items.get(WILD_SHAPE).update({ 'system.uses.spent': 0 })
  await actor.update({ 'system.attributes.hp.value': actor.system.attributes.hp.max, 'system.attributes.hp.temp': 0 })
}
for (const [temp, formula] of [[9, '9'], [2, '5']]) {
  await reset()
  await elowen.update({ 'system.attributes.hp.temp': temp })
  it = await made(transform(wolfId))
  assert.equal(port.transforms.at(-1).settings.tempFormula, formula, `with ${temp}: "${formula}"`)
  assert.deepEqual([it.result.wildShape.temp, formOf().system.attributes.hp.temp], [Number(formula), Number(formula)])
  assert.equal((await made(revert())).result.status, 'done')
}
ok('the higher temporary hit points: Elowen with 9 changes with tempFormula "9", with 2 "5"; done says which')

/* -------------------------------------------- */
/*  9. The Moon                                 */
/* -------------------------------------------- */

for (const name of ['Black Bear', 'Brown Bear']) assert.equal((await made(learn(uuidOf(name), null, { actorId: 'rowan' }))).result.status, 'done', name)
const bearId = profilesOf(rowan).find(profile => profile.name === 'Black Bear')._id
const brownId = profilesOf(rowan).find(profile => profile.name === 'Brown Bear')._id
it = await made(transform(bearId, { actorId: 'rowan' }))
const bear = formOf(rowan)
assert.deepEqual([port.transforms.at(-1).settings.minimumAC, port.transforms.at(-1).settings.tempFormula], ['16', '18'], "the Moon's floor, 13 + Wis 3, and three times his level")
assert.deepEqual([bear.system.attributes.ac.value, bear.system.attributes.ac.calc, bear.system.attributes.hp.temp], [16, 'natural', 18])
assert.ok(bear.items.some(item => item.name === 'Moonbeam') && !bear.items.some(item => item.name === 'Shillelagh'), 'the Moon\'s spells kept, no other')
const rowanSheet = sheetsIn(it, 'rowan').at(-1).data.character.sheet
assert.deepEqual([rowanSheet.ac, rowanSheet.form.flooredAc, rowanSheet.form.name, rowanSheet.hp.temp], [16, true, 'Black Bear', 18], "his sheet: AC 16, the Moon's floor")
assert.deepEqual(it.result.wildShape, { op: 'transform', form: { id: bearId, name: 'Black Bear', uuid: uuidOf('Black Bear') }, temp: 18, hours: 3 })
it = await made(transform(brownId, { actorId: 'rowan' }))
assert.deepEqual([it.result.status, formOf(rowan).name], ['done', 'Rowan (Brown Bear)'], 'the Brown Bear, CR 1 within his 2')
assert.equal((await made(revert({ actorId: 'rowan' }))).result.status, 'done')
ok('the Moon: Rowan into the Black Bear (AC 11) with minimumAC "16": AC 16, flooredAc true, 18 temporary, the Moon\'s spells kept; into the Brown Bear, CR 1 within his 2, allowed')

/* -------------------------------------------- */
/*  11r. Wild Shape restored in form (0.58.0)    */
/* -------------------------------------------- */

// Since module 0.58.0 a use restored from the app while shaped is restored on the form's copy, as a
// spend is spent there, and carried back to her on her return.
await reset()
await campaignAs({ rolls: true, attacks: true })
it = await made(transform(wolfId))
const restoredIn = formOf()
assert.deepEqual([shapeItem().system.uses.spent, restoredIn.items.get(WILD_SHAPE).system.uses.spent], [1, 1], "one spent, on hers and on the form's copy")
it = await made({ id: `restore-${++ids}`, actorId: 'elowen', kind: 'restore', counter: { item: WILD_SHAPE }, count: 1, from: 1, mode: 0, explicit: false, extras: [], dice: [] })
assert.deepEqual([it.result.status, it.result.reason, restoredIn.items.get(WILD_SHAPE).system.uses.spent, shapeItem().system.uses.spent], ['done', null, 0, 1],
  "restored on the form's copy, hers as it was until her return")
assert.equal(messages.get(it.result.messageId)?.content, '<p>Regains 1 · Wild Shape</p>')
assert.equal((await made(revert())).result.status, 'done')
await settle(40)
assert.equal(shapeItem().system.uses.spent, 0, 'carried back on her return: 2 of 2 left')
await campaignAs({ rolls: true })
ok('0.58.0: Wild Shape restored from the app while shaped: on the form\'s copy, "Regains 1 · Wild Shape", and hers on her return')

/* -------------------------------------------- */
/*  11b. A party's Long Rest while shaped        */
/* -------------------------------------------- */

const LUCKY = 'elowenLucky00000'
const CLASS = 'elowenClass00000'
const spentOf = (actor, id) => actor.items.get(id).system.uses.spent
const hdOf = actor => actor.items.get(CLASS).system.hd.spent
await reset()
await elowen.items.get(LUCKY).update({ 'system.uses.spent': 2 })
await elowen.items.get(CLASS).update({ 'system.hd.spent': 1 })
await elowen.update({ 'system.attributes.hp.temp': 3, 'system.spells.spell1.value': 2, 'system.spells.spell2.value': 1 })
it = await made(transform(wolfId))
let form = formOf()
await form.items.get(LUCKY).update({ 'system.uses.spent': 3 })
await form.items.get(CLASS).update({ 'system.hd.spent': 2 })
await form.update({ 'system.attributes.hp.value': 30, 'system.spells.spell1.value': 1 })
messageMark = messages.size
const party = partyOf('party', 'The Company', [elowen, thorin])
const clock = game.time.worldTime
await party.rest({ type: 'long' })
assert.equal(game.time.worldTime, clock + 8 * 3600, 'the clock advanced 8 hours')
await until(() => !formOf(), 'the time ending the clock reached')
await settle(80)
assert.deepEqual([spentOf(elowen, LUCKY), hdOf(elowen), shapeItem().system.uses.spent], [1, 1, 0],
  'rested, less only what she spent in form: Lucky 0 + (3 − 2), a hit die 0 + (2 − 1); her Wild Shape back')
assert.deepEqual([elowen.system.attributes.hp.value, elowen.system.attributes.hp.temp], [30, 0], 'her maximum less the 8 taken in form; temp 0, as the rest left it')
assert.deepEqual([elowen.system.spells.spell1.value, elowen.system.spells.spell2.value, elowen.system.spells.spell3.value], [3, 3, 2],
  "her spell slots rested, less the one spent in form: 4 + (1 − 2), 3 + (1 − 1), the third's as it was")
await elowen.update({ 'system.spells.spell1.value': 4 })
assert.deepEqual([endedOf().why, linesSince(messageMark)], ['time', ["<p>Elowen's Wild Shape ends: its 2 hours ran out.</p>"]])
ok("a party's Long Rest while shaped rests her own actor and advances the clock 8 hours to the time ending: after it she is rested, less only what she spent in form (sums, not values), her hit points her maximum less the damage taken in form, temp 0, her spell slots rested less the one spent in form")

/* -------------------------------------------- */
/*  11c. A spell slot while shaped (0.42.1)      */
/* -------------------------------------------- */

await slotWhileShaped(wolfId)
ok('0.42.1: a spell slot spent from the app while she is shaped, for an app that takes Wild Shape, "shaped", from a count gone stale or of a pool she lacks too, her pool and the form\'s unchanged, nothing posted; once she is back, spent from her own')
// PROTOCOL.md says so wherever it tells what a shaped character's commands do (round 0.42.1 §U.8.1,
// its review fixes): the charges section's Wild Shape paragraph, which said every command of the
// section acts on the form's copy, excepts spell slots, and the seat while shaped lists them among
// what's refused "shaped" for every listener. Its paragraphs are read with their lines joined.
{
  const protocol = readFileSync(`${MODULE}/PROTOCOL.md`, 'utf8')
  const section = protocol.slice(protocol.indexOf('\n### Concentration, charges and Heroic Inspiration\n'))
  const paragraphs = text => text.split(/\n\s*\n/).map(each => each.replace(/\s+/g, ' ').trim())
  const inForm = paragraphs(section.slice(0, section.indexOf('\n### ', 1))).find(each => each.startsWith('Since module 0.40.0, while the character is in Wild Shape'))
  assert.match(inForm, /these, but spell slots, act on the form's copy/)
  assert.match(inForm, /A spell slot spent or restored, since module 0\.42\.1, is refused `"shaped"` while the character is transformed, for any listener/)
  const seat = paragraphs(protocol).find(each => each.startsWith('**The seat while shaped.**'))
  assert.match(seat, /Refused `"shaped"`, for every listener, while the character is transformed: [^;]*, and since module 0\.42\.1 a spell slot spent or restored[,;]/)
  ok('0.42.1, PROTOCOL.md: the charges section\'s Wild Shape paragraph excepts spell slots from what acts on the form, refused "shaped" for any listener, and the seat while shaped lists a spell slot spent or restored among what is refused "shaped" for every listener')
}

/* -------------------------------------------- */
/*  11d. A spell prepared while shaped (0.42.1)  */
/* -------------------------------------------- */

await prepareWhileShaped(wolfId)
ok('0.42.1: one of her spells prepared from the app while she is shaped "shaped", as are a spell she lacks, her quarterstaff and a spell she doesn\'t prepare, her spell and any copy of the form\'s unchanged, nothing posted; once she is back, her own prepared')
// PROTOCOL.md's seat while shaped lists a spell prepared or unprepared among what's refused "shaped"
// for every listener, beside the spell slot (round 0.42.1 §P.7.1, its review fixes), and a listener
// before 0.40.0 shows neither, as it never sends them. Its paragraphs are read with their lines joined.
{
  const protocol = readFileSync(`${MODULE}/PROTOCOL.md`, 'utf8')
  const seat = protocol.split(/\n\s*\n/).map(each => each.replace(/\s+/g, ' ').trim()).find(each => each.startsWith('**The seat while shaped.**'))
  assert.match(seat, /Refused `"shaped"`, for every listener, while the character is transformed: [^;]*, and since module 0\.42\.1 a spell slot spent or restored, [^;]*, and a spell prepared or unprepared[,;]/)
  assert.match(seat, /a listener before 0\.40\.0, sent the character's own sheet, shows all but the spell slot and the spell prepared, which it never sends/)
  ok('0.42.1, PROTOCOL.md: the seat while shaped lists a spell prepared or unprepared beside the spell slot among what is refused "shaped" for every listener, neither shown by a listener before 0.40.0')
}

/* -------------------------------------------- */
/*  11e. Effects carried back (0.49.0)           */
/* -------------------------------------------- */

await effectsCarriedBack(wolfId)

/* -------------------------------------------- */
/*  12. Change while shaped                     */
/* -------------------------------------------- */

await elowen.items.get(LUCKY).update({ 'system.uses.spent': 0 })
await elowen.items.get(CLASS).update({ 'system.hd.spent': 0 })
await reset()
await shapeItem().update({ 'system.uses.spent': 1 })
it = await made(transform(wolfId))
const wolf3 = formOf()
assert.equal(shapeItem().system.uses.value, 0, 'her last use spent on the Wolf')
// Wild Resurgence in form: a use back on the form's copy, which the change's return carries back first.
await wolf3.items.get(WILD_SHAPE).update({ 'system.uses.spent': 1 })
// 0.49.0: and an effect another put on the Wolf, which that return puts on her, so the Black Bear takes it as hers.
const onWolf3 = await gainedOn(wolf3, 'g2')
const blackBearId = profileId('Black Bear')
messageMark = messages.size
it = await made(transform(blackBearId))
const blackBear = formOf()
assert.equal(game.actors.get(wolf3.id), undefined, "the Wolf's form returned")
assert.deepEqual([blackBear.name, game.actors.filter(actor => recordOf(actor) && (actor.flags.dnd5e.originalActor === 'elowen')).length], ['Elowen (Black Bear)', 1],
  'one form, of her own, never "(Wolf) (Black Bear)"')
assert.deepEqual([shapeItem().system.uses.spent, shapeItem().system.uses.value], [2, 0], "the Wolf's carry-back awaited (a use back), then one spent: 1 → 0")
assert.deepEqual(linesSince(messageMark), ['<p>Elowen uses Wild Shape again and becomes a Black Bear.</p>'])
assert.deepEqual([...messages.values()].at(-1).flags['sending-stone'].wildShape, { op: 'transform', form: 'Black Bear', why: 'change' })
assert.equal(endedOf(), null, 'no ending noted')
assert.equal(it.result.wildShape.form.name, 'Black Bear')
assert.deepEqual([Boolean(blackBear.effects.get(onWolf3.id)), recordOf(blackBear).baseline.effects.includes(onWolf3.id), elowen.effects.filter(effect => effect.id === onWolf3.id).length], [true, true, 1],
  "0.49.0: what another put on the Wolf is on the Black Bear, hers going in by its record, and on her")
assert.deepEqual(refusal(await made(transform(blackBearId))), ['failed', 'form', null], 'the current form')
assert.deepEqual(refusal(await made(transform(wolfId))), ['failed', 'consume', null], 'no use left')
assert.equal((await made(revert())).result.status, 'done')
assert.equal(elowen.effects.filter(effect => effect.id === onWolf3.id).length, 1, '0.49.0: and the return leaves it on her, once')
await onWolf3.gone()
// Polymorphed by Thorin's ally into the Giant Ape: a transform is refused, the ape stays, no use spent.
await reset()
const polymorph = new TransformationSetting({ ...CONFIG.DND5E.transformation.presets.polymorph.settings, preset: 'polymorph' })
await elowen.transformInto(await fromUuid(uuidOf('Giant Ape')), polymorph)
const ape = formOf()
assert.deepEqual([ape.name, recordOf(ape).kind, recordOf(ape).hours], ['Elowen (Giant Ape)', 'other', null])
it = await made(transform(wolfId))
assert.deepEqual([refusal(it), formOf()?.id, shapeItem().system.uses.spent], [['failed', 'transformed', null], ape.id, 0], 'transformed: the ape stays, no use spent')
assert.deepEqual(refusal(await made(revert())), ['failed', 'transformed', null], "a Polymorph's return is Foundry's")
await ape.revertOriginalForm()
await settle(80)
ok('change while shaped: the Wolf to the Black Bear returns the Wolf first, its carry-back awaited (a use Wild Resurgence gave back in form), then spends one use (1 → 0), one form "Elowen (Black Bear)", the BecameAgain line, ended null; since 0.49.0 an effect another put on the Wolf is on the Black Bear as hers going in, and on her once after the return; the current form "form"; no use left "consume"; Polymorphed into the Giant Ape, a transform "transformed", the ape kept and no use spent, and its revert "transformed"')

/* -------------------------------------------- */
/*  13. Endings                                 */
/* -------------------------------------------- */

const endsWith = async (why, act, line) => {
  await reset()
  it = await made(transform(wolfId))
  const shape = formOf()
  messageMark = messages.size
  await act(shape)
  await until(() => !game.actors.get(shape.id), `the ${why} ending`)
  await settle(80)
  assert.deepEqual([endedOf().why, linesSince(messageMark)], [why, [line]], why)
  return shape
}
await endsWith('time', () => setWorldTime(game.time.worldTime + 7200), "<p>Elowen's Wild Shape ends: its 2 hours ran out.</p>")
// 0.49.0: with an effect another put on the form, which is on her once it has ended.
let onDying = null
await endsWith('hp', async shape => { onDying = await gainedOn(shape, 'g3'); await shape.update({ 'system.attributes.hp.value': 0 }) }, "<p>Elowen's Wild Shape ends at 0 hit points.</p>")
assert.equal(elowen.effects.filter(effect => effect.id === onDying.id).length, 1, '0.49.0: what another put on the form is on her, once, after it ended at 0 hit points')
await onDying.gone()
const PARALYZED = dnd5e.utils.staticID('dnd5eparalyzed')
const INCAPACITATED = dnd5e.utils.staticID('dnd5eincapacitated')
await endsWith('incapacitated', shape => shape.toggleStatusEffect('paralyzed', { active: true }), "<p>Elowen's Wild Shape ends: Elowen is Incapacitated.</p>")
assert.deepEqual([elowen.effects.filter(effect => effect.id === PARALYZED).length, elowen.effects.some(effect => effect.id === INCAPACITATED), elowen.statuses.has('incapacitated')],
  [1, false, true], 'on her, one Paralyzed effect and no separate Incapacitated')
assert.deepEqual(refusal(await made(transform(wolfId))), ['failed', 'incapacitated', null], 'no Wild Shape while Paralyzed')
await elowen.toggleStatusEffect('paralyzed', { active: false })
assert.equal((await made(transform(wolfId))).result.status, 'done', 'once it is removed, she can again')
assert.equal((await made(revert())).result.status, 'done')
// A druid of level 2: its hour.
await oak.items.get('oakClass00000000').update({ 'system.levels': 2 })
assert.equal((await made(learn(uuidOf('Rat'), null, { actorId: 'oak' }))).result.status, 'done')
await reset(oak)
it = await made(transform(profilesOf(oak).find(profile => profile.name === 'Rat')._id, { actorId: 'oak' }))
assert.equal(it.result.wildShape.hours, 1)
messageMark = messages.size
await setWorldTime(game.time.worldTime + 3600)
await until(() => !formOf(oak), "Oak's hour")
await settle(80)
assert.deepEqual(linesSince(messageMark), ["<p>Oak's Wild Shape ends: its hour ran out.</p>"])
await oak.items.get('oakClass00000000').update({ 'system.levels': 8 })
// On the bridge alone: a second Gamemaster's client does nothing; the bridge, once.
const gm2 = user('gm2', 'Second Gamemaster', true)
gm2.isActiveGM = false
await reset()
await made(transform(wolfId))
let shape = formOf()
let reverts = port.reverts.length
messageMark = messages.size
as('gm2')
await setWorldTime(game.time.worldTime + 7200)
await settle(80)
assert.ok(game.actors.get(shape.id), "a second Gamemaster's client ends nothing")
as('gm')
await Hooks.callAll('updateWorldTime', game.time.worldTime, 0, {}, 'gm2')
await until(() => !game.actors.get(shape.id), 'the bridge ending it')
await settle(80)
assert.deepEqual([port.reverts.length - reverts, linesSince(messageMark).length], [1, 1], 'once')
// Its fetching stopped while this client wasn't the bridge: the next hello starts it again.
await hello()
// Time run out while no bridge: ended once one is.
await reset()
await made(transform(wolfId))
shape = formOf()
users.get('gm').isActiveGM = false
await Hooks.callAll('userConnected', users.get('gm'), false)
await setWorldTime(game.time.worldTime + 7200 + 600)
await settle(80)
assert.ok(game.actors.get(shape.id), 'no bridge: nothing ends')
assert.equal(formBlock(shape, elowen, campaign()).minutesLeft, 0, 'ten minutes past its end, never below 0 minutes left')
users.get('gm').isActiveGM = true
await Hooks.callAll('userConnected', users.get('gm'), true)
await until(() => !game.actors.get(shape.id), 'ended at checkBridge')
await until(() => wildShapeReader('camp-a'), 'the reader again after the hello')
await settle(120)
// 0 hit points while a roll of hers is held: ended once that roll is done.
await campaignAs({ rolls: true })
await reset()
await made(transform(wolfId))
shape = formOf()
elowen.hang = true
shape.hang = true
const heldRoll = { id: 'roll-held-2', actorId: 'elowen', kind: 'skill', key: 'prc', mode: 0, explicit: false, extras: [], dice: [{ faces: 20, results: [12] }] }
app.waiting.set('camp-a', [heldRoll])
app.wake?.()
await settle(60)
await shape.update({ 'system.attributes.hp.value': 0 })
await settle(80)
assert.ok(game.actors.get(shape.id), 'not while her roll is held')
await until(() => resultIndex(heldRoll.id) >= 0, "the held roll's watchdog", 8000)
await until(() => !game.actors.get(shape.id), 'ended once the roll is done')
elowen.hang = false
await campaignAs({ rolls: false })
await settle(80)
// The switch off: nothing ends.
await reset()
await made(transform(wolfId))
shape = formOf()
const offMark = app.events.length
await campaignAs({ wildShape: false })
await until(() => sheetsSince(offMark).length, 'her sheet after the switch is off')
const offSheet = sheetsSince(offMark).at(-1).data.character.sheet
assert.deepEqual([offSheet.form?.kind, offSheet.form?.hours, offSheet.form?.minutesLeft, Boolean(offSheet.wildShape)], ['wildShape', 2, null, true],
  'the switch off: her sheet still the form\'s, untimed (minutesLeft null), her Wild Shape on it')
await setWorldTime(game.time.worldTime + 7200)
await shape.update({ 'system.attributes.hp.value': 0 })
await settle(120)
assert.ok(game.actors.get(shape.id), 'the switch off: nothing ends')
await campaignAs({ wildShape: true })
await shape.revertOriginalForm()
await settle(80)
// Fern's 2014 Wild Shape, made in Foundry: never ended here, no time left on her sheet.
const wildshape = () => new TransformationSetting({ ...CONFIG.DND5E.transformation.presets.wildshape.settings, preset: 'wildshape' })
await fern.transformInto(await fromUuid(uuidOf('Wolf')), wildshape())
const fernWolf = formOf(fern)
assert.deepEqual([recordOf(fernWolf).kind, recordOf(fernWolf).hours], ['wildShape', null])
await fernWolf.toggleStatusEffect('stunned', { active: true })
await setWorldTime(game.time.worldTime + 7200)
await settle(120)
assert.ok(game.actors.get(fernWolf.id), 'Fern, Stunned: not returned')
await until(() => lastSheet('fern')?.form, "Fern's form on her sheet")
assert.deepEqual([lastSheet('fern').form.kind, lastSheet('fern').form.hours, lastSheet('fern').form.minutesLeft], ['wildShape', null, null])
await fernWolf.revertOriginalForm()
await settle(80)
ok('endings: 2 hours of world time ("time"), 0 hit points ("hp", and since 0.49.0 an effect another put on the form on her once it has ended) and Paralyzed ("incapacitated", one Paralyzed effect on her after, no separate Incapacitated, and Wild Shape again once it is gone), each with its line; a druid of level 2 "its hour ran out"; on the bridge alone, a second Gamemaster\'s client ending nothing, once; time run out with no bridge ended at checkBridge, minutesLeft 0 and never below past its end; 0 hit points while her roll is held ended once it is done; the switch off, nothing ends, her sheet the form\'s with minutesLeft null and her Wild Shape; Fern\'s 2014 Wild Shape Stunned not returned, minutesLeft null')

/* -------------------------------------------- */
/*  13b. Hit points while shaped (0.44.0)        */
/* -------------------------------------------- */

await hitPointsWhileShaped(wolfId)
ok('0.44.0: hit points set from the app while she is shaped, for an app that takes Wild Shape and hit points, set on her form, the sheet she is sent, her own untouched until the return carries them back; one from a number the form has no longer "changed"; set to 0, her Wild Shape ends at 0 hit points, with its line, once the setting is told; held after its write at 0, not ended until it is done, her queue keeping it back')

/* -------------------------------------------- */
/*  14. Made in Foundry                         */
/* -------------------------------------------- */

const bridgeTokens = () => [elowenHall.actorId, elowenForest.actorId]
// dnd5e's own Wild Shape by the Gamemaster: recorded, followed, timed, returnable from the app.
await reset()
await elowen.transformInto(await fromUuid(uuidOf('Wolf')), wildshape())
form = formOf()
assert.deepEqual([recordOf(form).kind, recordOf(form).hours, recordOf(form).profile, recordOf(form).request], ['wildShape', 2, wolfId, null])
assert.deepEqual(bridgeTokens(), ['elowen', form.id], "dnd5e's own switch: the viewed scene's token alone")
await until(() => lastSheet().form?.minutesLeft === 120, 'followed and timed')
assert.equal(lastSheet().form.kind, 'wildShape')
it = await made(revert())
assert.deepEqual([it.result.status, formOf(), bridgeTokens()], ['done', undefined, ['elowen', 'elowen']], 'returned from the app')
// A Polymorph: another kind, untimed, its return Foundry's.
await elowen.transformInto(await fromUuid(uuidOf('Giant Ape')), polymorph)
form = formOf()
await until(() => lastSheet().form?.name === 'Giant Ape', "the ape on Elowen's sheet")
assert.deepEqual([lastSheet().form.kind, lastSheet().form.hours, lastSheet().form.minutesLeft], ['other', null, null])
assert.deepEqual(refusal(await made(revert())), ['failed', 'transformed', null])
await form.revertOriginalForm()
await settle(80)
// A Moon druid's Wild Shape made in Foundry into a Beast from outside the campaign's compendiums, the
// Gamemaster's own pack's: its armor class the Moon's floor, the Beast never loaded on the bridge to
// compare its own against the floor.
const hareUuid = 'Compendium.world.secret-beasts.Actor.secretHare000000'
const hare = await fromUuid(hareUuid)
const askedHare = port.fromUuid.length
await rowan.transformInto(hare, wildshape())
const rowanHare = formOf(rowan)
await until(() => lastSheet('rowan').form?.name === 'Moon Hare', "the hare on Rowan's sheet")
await settle(80)
assert.deepEqual([rowanHare.system.attributes.ac.calc, rowanHare.system.attributes.ac.value, lastSheet('rowan').ac, lastSheet('rowan').form.flooredAc],
  ['natural', 16, 16, true], "the Moon's floor over the hare's 13, flooredAc")
assert.ok(!port.fromUuid.slice(askedHare).includes(hareUuid), 'the hare never loaded on the bridge')
await rowanHare.revertOriginalForm()
await settle(80)
// The sidebar's return by the Gamemaster of an app-made form with tokens on two scenes.
await reset()
await made(transform(wolfId))
form = formOf()
assert.deepEqual(bridgeTokens(), [form.id, form.id])
const onSidebar = await gainedOn(form, 'ga')
await form.items.get(LUCKY).update({ 'system.uses.spent': 1 })
await form.toggleStatusEffect('prone', { active: true })
await elowen.items.get(LUCKY).update({ 'system.uses.spent': 0 })
// A slot spent in form, and her own second level's spent on her own actor meanwhile.
await form.update({ 'system.spells.spell1.value': 3 })
await elowen.update({ 'system.spells.spell2.value': 2 })
const sidebarSent = await sentInHook(() => form.revertOriginalForm())
await settle(120)
assert.deepEqual([spentOf(elowen, LUCKY), elowen.effects.filter(effect => effect.id === PRONE).length], [1, 1], 'carried back once: Lucky, and one Prone where the form had one')
assert.equal(elowen.effects.filter(effect => effect.id === onSidebar.id).length, 1, "0.49.0: and what another put on the form, once, by the client that returned her")
assert.deepEqual(sidebarSent, [[onSidebar.id]], "0.49.0: its creation sent from inside dnd5e's own hook, before Lucky's use is written, so ahead of dnd5e's deletion of the form")
await onSidebar.gone()
assert.deepEqual([elowen.system.spells.spell1.value, elowen.system.spells.spell2.value], [3, 2],
  "her slots: the form's spent first level as dnd5e copied it, her own second level's spent meanwhile kept over dnd5e's copy")
await elowen.update({ 'system.spells.spell1.value': 4, 'system.spells.spell2.value': 3 })
assert.deepEqual(bridgeTokens(), ['elowen', 'elowen'], "both tokens hers: dnd5e's on the viewed scene, the module's on the other")
assert.deepEqual([endedOf().why, endedOf().formId], ['foundry', form.id], "'foundry', written by that client's hook")
await elowen.toggleStatusEffect('prone', { active: false })
await elowen.items.get(LUCKY).update({ 'system.uses.spent': 0 })
// The Gamemaster's sidebar Restore of Thorin's Polymorph: his temporary hit points untouched.
await thorin.transformInto(await fromUuid(uuidOf('Giant Ape')), polymorph)
const thorinApe = formOf(thorin)
assert.ok(thorinApe.system.attributes.hp.temp > 0, "the ape's temporary hit points on the form")
await thorinApe.revertOriginalForm()
await settle(120)
assert.equal(thorin.system.attributes.hp.temp, 0, "Thorin's own temporary hit points as they were")
// A player's own return in Foundry: the leftover form deleted by the bridge, no "foundry" written over.
await reset()
await made(transform(wolfId))
form = formOf()
await form.update({ 'system.attributes.hp.value': 31 })
const onPlayers = await gainedOn(form, 'gb')
const makers = []
const onMade = Hooks.on('createActiveEffect', (effect, _options, userId) => { if ((effect.parent?.id === 'elowen') && (effect.id === onPlayers.id)) makers.push(userId) })
as('alice')
const playerSent = await sentInHook(() => form.revertOriginalForm())
await settle(40)
as('gm')
Hooks.off('createActiveEffect', onMade)
assert.deepEqual([makers, elowen.effects.filter(effect => effect.id === onPlayers.id).length], [['alice'], 1], "0.49.0: what another put on the form is put on her by her player's own client, once")
assert.deepEqual(playerSent, [[onPlayers.id]], "0.49.0: its creation sent from inside dnd5e's own hook on her player's client too")
assert.ok(game.actors.get(form.id) && !form.flags.dnd5e.isPolymorphed, "her player's return unflags the form, which stays")
const playerEnded = endedOf()
assert.deepEqual([playerEnded.why, playerEnded.formId], ['foundry', form.id], "noted by her player's client")
await Hooks.callAll('updateActor', form, { flags: { dnd5e: { '-=isPolymorphed': null, '-=previousActorIds': null } } }, {}, 'alice')
await until(() => !game.actors.get(form.id), 'the leftover form deleted by the bridge')
await settle(120)
assert.equal(elowen.system.attributes.hp.value, 31, 'her hit points as dnd5e copied them')
assert.deepEqual(endedOf(), playerEnded, 'no "foundry" written over it')
assert.equal(elowen.effects.filter(effect => effect.id === onPlayers.id).length, 1, "0.49.0: still hers, once, after the bridge deleted the leftover form and swept")
await onPlayers.gone()
assert.deepEqual(bridgeTokens(), ['elowen', 'elowen'])
// Its fetching stopped while this client was her player's: the next hello starts it again.
await hello()
// The form deleted by hand from the sidebar: tokens put back, hit points and temporary ones carried back.
await reset()
await made(transform(wolfId))
form = formOf()
await form.update({ 'system.attributes.hp.value': 30, 'system.spells.spell1.value': 3 })
const onDeleted = await gainedOn(form, 'gc')
await form.delete()
assert.equal(elowen.effects.filter(effect => effect.id === onDeleted.id).length, 0, '0.49.0: nothing of it on her as the form goes')
await settle(120)
assert.equal(elowen.effects.filter(effect => effect.id === onDeleted.id).length, 1, '0.49.0: what another put on the form carried by the bridge once the deletion settled, its concentration still there')
await onDeleted.gone()
assert.deepEqual(bridgeTokens(), ['elowen', 'elowen'], 'tokens put back on both scenes')
assert.deepEqual([elowen.system.attributes.hp.value, elowen.system.attributes.hp.temp], [30, 5], "the form's hit points and temporary ones carried back")
assert.equal(elowen.system.spells.spell1.value, 3, 'and the slot it spent, as dnd5e\'s return would have copied it')
await elowen.update({ 'system.spells.spell1.value': 4 })
assert.deepEqual([endedOf().why, endedOf().formId], ['foundry', form.id])
// dnd5e's chain: the newest is the active form, with the first's baseline; past the first's end, before the newest's, nothing ends.
await reset()
await made(transform(wolfId))
const first = formOf()
const firstRecord = recordOf(first)
await setWorldTime(game.time.worldTime + 3600)
await first.transformInto(await fromUuid(uuidOf('Black Bear')), wildshape())
const second = game.actors.find(actor => actor.flags?.dnd5e?.previousActorIds?.includes(first.id))
assert.ok(second && game.actors.get(first.id), 'the chain: both forms in the world')
assert.equal(activeForm(elowen)?.id, second.id, 'activeForm the newest')
assert.deepEqual(recordOf(second).baseline, firstRecord.baseline, "its baseline the first's")
const hpBefore = elowen.system.attributes.hp.value
await setWorldTime(firstRecord.endsAt + 60)
await settle(120)
assert.ok(game.actors.get(first.id) && game.actors.get(second.id), "past the first's end and before the newest's: nothing ends")
assert.equal(elowen.system.attributes.hp.value, hpBefore, 'her hit points stay')
assert.equal((await made(revert())).result.status, 'done')
assert.deepEqual([game.actors.get(first.id), game.actors.get(second.id), bridgeTokens()], [undefined, undefined, ['elowen', 'elowen']], 'both gone, her tokens hers')
// The clock set back between the two changes: still the chain's newest, by dnd5e's own previousActorIds.
await reset()
await made(transform(wolfId))
const early = formOf()
const clockThen = game.time.worldTime
await setWorldTime(clockThen - 600)
await early.transformInto(await fromUuid(uuidOf('Black Bear')), wildshape())
const late = game.actors.find(actor => actor.flags?.dnd5e?.previousActorIds?.includes(early.id))
assert.ok(recordOf(late).startedAt < recordOf(early).startedAt, 'the newest started earlier by the clock')
assert.equal(activeForm(elowen)?.id, late.id, 'with the clock set back: still the newest of the chain')
assert.equal((await made(revert())).result.status, 'done')
await setWorldTime(clockThen)
// A chain returned in Foundry: the Wolf from the app, Lucky, a hit die, 5 hit points and a slot spent in it,
// then a Black Bear made from it by dnd5e's own Wild Shape, then the Gamemaster's sidebar Restore of
// the Bear, which deletes both: carried back once, from the Bear, which holds the Wolf's spending.
const spentInWolf = async shape => {
  await shape.items.get(LUCKY).update({ 'system.uses.spent': 1 })
  await shape.items.get(CLASS).update({ 'system.hd.spent': 1 })
  await shape.update({ 'system.attributes.hp.value': 33, 'system.spells.spell1.value': 3 })
}
const afterChain = () => [spentOf(elowen, LUCKY), hdOf(elowen), elowen.system.attributes.hp.value, elowen.system.spells.spell1.value]
const unspend = async () => {
  await elowen.items.get(LUCKY).update({ 'system.uses.spent': 0 })
  await elowen.items.get(CLASS).update({ 'system.hd.spent': 0 })
  await elowen.update({ 'system.spells.spell1.value': 4 })
}
// 0.49.0: each creature with an effect of its own, and an effect another put on each form: both of
// those carried once, from the Bear, neither creature's own.
const packSource = name => packs.get('dnd5e.actors24').sources.get(uuidOf(name).split('.').at(-1))
const CREATURES_OWN = ['wolfKeenSenses00', 'bearKeenSmell000']
packSource('Wolf').effects.push({ _id: CREATURES_OWN[0], name: 'Keen Hearing and Smell', disabled: false })
packSource('Black Bear').effects.push({ _id: CREATURES_OWN[1], name: 'Keen Smell', disabled: false })
// And one of hers, taken off the Wolf before dnd5e makes the Bear of it: the Bear's baseline names
// it still, so it is taken off her when the Bear returns.
const TAKEN_OFF_WOLF = 'chainGuidance000'
elowen.effects.push(new PlainEffect(elowen, { _id: TAKEN_OFF_WOLF, name: 'Guidance', disabled: false, origin: 'Actor.rowan.Item.rowanBless000000' }))
await reset()
await made(transform(wolfId))
let chainWolf = formOf()
await spentInWolf(chainWolf)
await chainWolf.effects.get(TAKEN_OFF_WOLF).delete()
const onChainWolf = await gainedOn(chainWolf, 'gd')
// And two more on the Wolf, which dnd5e's change copies to the Bear with their origins as they are:
// one made on the Wolf's own sheet, and one a feature of the Wolf's own gave it. The Wolf is an
// earlier form of the Bear's chain, so the first comes back as hers and the second never does.
const [ON_WOLF_SHEET, WOLFS_OWN_DOING] = ['madeOnWolfSheet0', 'wolfsLuckyEffect']
await chainWolf.createEmbeddedDocuments('ActiveEffect', [
  { _id: ON_WOLF_SHEET, name: 'Blessing of the Grove', disabled: false, origin: chainWolf.uuid },
  { _id: WOLFS_OWN_DOING, name: 'Lucky', disabled: false, origin: `${chainWolf.uuid}.Item.${LUCKY}` },
], { keepId: true })
await chainWolf.transformInto(await fromUuid(uuidOf('Black Bear')), wildshape())
let chainBear = game.actors.find(actor => actor.flags?.dnd5e?.previousActorIds?.includes(chainWolf.id))
for (const name of ['Wolf', 'Black Bear']) packSource(name).effects.length = 0
const onChainBear = await gainedOn(chainBear, 'ge')
assert.deepEqual([recordOf(chainWolf).baseline.formEffects, recordOf(chainBear).baseline.formEffects, CREATURES_OWN.map(id => Boolean(chainBear.effects.get(id)))],
  [[CREATURES_OWN[0]], CREATURES_OWN, [true, true]], "0.49.0: the Bear's formEffects name both creatures' own effects, which it holds")
assert.deepEqual([chainBear.effects.get(ON_WOLF_SHEET)?.origin, chainBear.effects.get(WOLFS_OWN_DOING)?.origin], [chainWolf.uuid, `${chainWolf.uuid}.Item.${LUCKY}`],
  'both on the Bear, each with the Wolf in its origin still')
assert.deepEqual([Boolean(chainBear.effects.get(TAKEN_OFF_WOLF)), recordOf(chainBear).baseline.effects.includes(TAKEN_OFF_WOLF), elowen.effects.filter(effect => effect.id === TAKEN_OFF_WOLF).length], [false, true, 1],
  "her Guidance, taken off the Wolf, not on the Bear, whose baseline names it still; hers until the return")
const chainSent = await sentInHook(() => chainBear.revertOriginalForm())
await settle(120)
assert.deepEqual(chainSent?.map(ids => [...ids].sort()), [[onChainWolf.id, onChainBear.id, ON_WOLF_SHEET].sort()],
  "0.49.0: one creation of all three kept from the chain, sent from inside dnd5e's own hook, before Lucky's use and the hit die are written")
assert.deepEqual([elowen.effects.filter(effect => effect.id === onChainWolf.id).length, elowen.effects.filter(effect => effect.id === onChainBear.id).length, CREATURES_OWN.filter(id => elowen.effects.get(id))], [1, 1, []],
  "0.49.0: what another put on the Wolf and on the Bear each carried once, from the newest; neither creature's own")
assert.deepEqual([elowen.effects.filter(effect => effect.id === ON_WOLF_SHEET).map(effect => effect.toObject().origin), elowen.effects.filter(effect => effect.id === WOLFS_OWN_DOING).length], [['Actor.elowen'], 0],
  "0.49.0: one made on the Wolf's own sheet, an earlier form of the chain, carried with her as its origin; one the Wolf's own feature gave it never carried")
assert.equal(elowen.effects.filter(effect => effect.id === TAKEN_OFF_WOLF).length, 0, "0.49.0: her Guidance, taken off the Wolf before the Bear was made of it, taken off her by the Bear's return")
await elowen.effects.get(ON_WOLF_SHEET).delete()
await onChainWolf.gone()
await onChainBear.gone()
assert.deepEqual([game.actors.get(chainWolf.id), game.actors.get(chainBear.id), bridgeTokens()], [undefined, undefined, ['elowen', 'elowen']], 'both deleted, her tokens hers')
assert.deepEqual(afterChain(), [1, 1, 33, 3], "a chain's Foundry return: Lucky, the hit die, the damage and the slot carried back once")
assert.deepEqual([endedOf().form, endedOf().why, endedOf().formId], ['Black Bear', 'foundry', chainBear.id], 'the ending the Bear\'s, never the Wolf\'s over it')
await unspend()
// The same with a Polymorph cast on the shaped Wolf: the Wolf's spending carried back once (the ape
// keeps none of her features), her hit points as dnd5e copied the ape's, never the damage again.
await reset()
await made(transform(wolfId))
chainWolf = formOf()
await spentInWolf(chainWolf)
const onShapedWolf = await gainedOn(chainWolf, 'gf')
await chainWolf.transformInto(await fromUuid(uuidOf('Giant Ape')), polymorph)
const chainApe = game.actors.find(actor => actor.flags?.dnd5e?.previousActorIds?.includes(chainWolf.id))
assert.deepEqual([recordOf(chainApe).kind, chainApe.system.attributes.hp.value], ['other', 33], "a Polymorph on the Wolf, the Wolf's hit points kept")
const onApe = await gainedOn(chainApe, 'gg')
await chainApe.revertOriginalForm()
await settle(120)
assert.deepEqual([elowen.effects.filter(effect => effect.id === onShapedWolf.id).length, elowen.effects.filter(effect => effect.id === onApe.id).length], [1, 0], "0.49.0: what the Wolf held when it was polymorphed is carried; what was put on the ape, another kind of form, is not")
await onShapedWolf.gone()
await onApe.gone()
assert.deepEqual(afterChain(), [1, 1, 33, 3], "a Polymorph on the Wolf returned: Lucky, the hit die and the Wolf's slot once (the ape's return copies no slots), the ape's hit points as dnd5e copied them")
assert.deepEqual([endedOf().form, endedOf().why], ['Wolf', 'foundry'])
await unspend()
// The Gamemaster deletes the chain's Wolf by hand while she is the Bear: nothing carried back nor
// noted yet; the Bear's return from the app carries everything back once.
await reset()
await made(transform(wolfId))
chainWolf = formOf()
await spentInWolf(chainWolf)
await chainWolf.transformInto(await fromUuid(uuidOf('Black Bear')), wildshape())
chainBear = game.actors.find(actor => actor.flags?.dnd5e?.previousActorIds?.includes(chainWolf.id))
await chainWolf.delete()
await settle(120)
assert.deepEqual([afterChain(), endedOf(), activeForm(elowen)?.id], [[0, 0, 38, 4], null, chainBear.id], "the Wolf deleted while she's the Bear: nothing carried back, no ending")
assert.equal((await made(revert())).result.status, 'done')
assert.deepEqual(afterChain(), [1, 1, 33, 3], 'the Bear returned: everything carried back once')
assert.equal(endedOf().why, 'app')
await unspend()
// 0.49.0: a chain whose second change keeps only effects of no origin leaves her Bless behind on the
// Wolf: left behind is not taken off, so it stays on her.
await reset()
await made(transform(wolfId))
chainWolf = formOf()
await chainWolf.transformInto(await fromUuid(uuidOf('Black Bear')),
  new TransformationSetting({ ...CONFIG.DND5E.transformation.presets.wildshape.settings, effects: ['origin'], preset: 'wildshape' }))
chainBear = game.actors.find(actor => actor.flags?.dnd5e?.previousActorIds?.includes(chainWolf.id))
assert.deepEqual([Boolean(chainWolf.effects.get(BLESS)), Boolean(chainBear.effects.get(BLESS)), recordOf(chainWolf).baseline.effects.includes(BLESS), recordOf(chainBear).baseline.effects.includes(BLESS)],
  [true, false, true, false], "her Bless on the Wolf and not on the Bear, whose baseline names it no longer")
assert.equal((await made(revert())).result.status, 'done')
assert.equal(elowen.effects.filter(effect => effect.id === BLESS).length, 1, "0.49.0: her Bless, left behind by the later change, still hers")
// 0.49.0: a form recorded before it, with no formEffects: nothing gained is carried, as the creature's
// own can't be told from it; an effect of hers taken off the form is still taken off her.
await reset()
// And one of hers that has only run out on such a form is left: its record doesn't say which of hers
// had run out already, so none is taken off for that.
elowen.effects.push(new PlainEffect(elowen, { _id: 'oldGuidance00000', name: 'Guidance', disabled: false, origin: 'Actor.rowan.Item.rowanBless000000' }))
elowen.effects.push(new PlainEffect(elowen, { _id: 'oldResistance000', name: 'Resistance', disabled: false, origin: 'Actor.rowan.Item.rowanBless000000', duration: { value: 10, units: 'rounds', expiry: null, rounds: 10, remaining: 1 } }))
await made(transform(wolfId))
form = formOf()
const AS_BEFORE_049 = { 'flags.sending-stone.form.baseline.-=formEffects': null, 'flags.sending-stone.form.baseline.-=expired': null }
await form.update(AS_BEFORE_049)
assert.deepEqual(['formEffects' in recordOf(form).baseline, 'expired' in recordOf(form).baseline], [false, false], 'recorded as 0.47.0 did')
const onOldForm = await gainedOn(form, 'gh')
await form.effects.get('oldGuidance00000').delete()
await form.effects.get('oldResistance000').update({ 'duration.expired': true })
assert.equal((await made(revert())).result.status, 'done')
assert.deepEqual([elowen.effects.filter(effect => effect.id === onOldForm.id).length, elowen.effects.filter(effect => effect.id === 'oldGuidance00000').length, elowen.effects.filter(effect => effect.id === 'oldResistance000').length], [0, 0, 1],
  "0.49.0: nothing gained carried from a form recorded before it; her Guidance, taken off the form, taken off her; her Resistance, only run out on it, left")
await elowen.effects.get('oldResistance000').delete()
await onOldForm.gone()
// 0.49.0: a Wolf recorded before it, and one with no record at all, each made into a Black Bear by
// dnd5e's own Wild Shape, each creature with an effect of its own: the Bear's record gets no
// formEffects either, the Wolf's own being no longer told from what was gained, so nothing gained
// is carried from the Bear and neither creature's own effect is ever put on her.
const UNRECORDED = { 'recorded before 0.49.0': AS_BEFORE_049, 'with no record at all': { 'flags.sending-stone.-=form': null } }
for (const [how, stripped] of Object.entries(UNRECORDED)) {
  packSource('Wolf').effects.push({ _id: CREATURES_OWN[0], name: 'Keen Hearing and Smell', disabled: false })
  packSource('Black Bear').effects.push({ _id: CREATURES_OWN[1], name: 'Keen Smell', disabled: false })
  await reset()
  await made(transform(wolfId))
  chainWolf = formOf()
  await chainWolf.update(stripped)
  assert.equal(recordOf(chainWolf)?.baseline?.formEffects, undefined, `the Wolf ${how}`)
  await chainWolf.transformInto(await fromUuid(uuidOf('Black Bear')), wildshape())
  chainBear = game.actors.find(actor => actor.flags?.dnd5e?.previousActorIds?.includes(chainWolf.id))
  for (const name of ['Wolf', 'Black Bear']) packSource(name).effects.length = 0
  const onUnrecorded = await gainedOn(chainBear, how.startsWith('with') ? 'gj' : 'gi')
  assert.deepEqual([recordOf(chainBear).kind, 'formEffects' in recordOf(chainBear).baseline, 'expired' in recordOf(chainBear).baseline, CREATURES_OWN.map(id => Boolean(chainBear.effects.get(id)))], ['wildShape', false, false, [true, true]],
    `a Bear made from a Wolf ${how}: no formEffects and no expired in its record, both creatures' own effects on it`)
  assert.equal((await made(revert())).result.status, 'done')
  assert.deepEqual([formOf(), CREATURES_OWN.filter(id => elowen.effects.get(id)), elowen.effects.filter(effect => effect.id === onUnrecorded.id).length], [undefined, [], 0],
    `0.49.0: returned from a chain begun by a Wolf ${how}: neither creature's own effect on her, and nothing gained carried`)
  await onUnrecorded.gone()
}
// A token dnd5e itself switched on the scene then viewed, which the Gamemaster hides once viewing
// another: put back by the module, hidden still, over the visibility dnd5e kept of it at the change.
await reset()
await elowen.transformInto(await fromUuid(uuidOf('Wolf')), wildshape())
form = formOf()
assert.equal(elowenForest.flags.dnd5e.previousTokenData.hidden, false, "dnd5e 5.3.3's own switch keeps where it stood")
tokenFaults.canvasScene = 'hall'
Object.assign(elowenForest, { hidden: true, rotation: 90 })
assert.equal((await made(revert())).result.status, 'done')
assert.deepEqual([elowenForest.actorId, elowenForest.hidden, elowenForest.rotation], ['elowen', true, 90], 'put back on the Forest, hidden and turned still')
tokenFaults.canvasScene = 'forest'
Object.assign(elowenForest, { hidden: false, rotation: 0 })
// A player's own return while no Gamemaster is connected: the leftover stays until one connects,
// then the bridge deletes it and puts back her token on the scene the player wasn't viewing.
await reset()
await made(transform(wolfId))
form = formOf()
users.get('gm').isActiveGM = false
await Hooks.callAll('userConnected', users.get('gm'), false)
as('alice')
await form.revertOriginalForm()
await settle(40)
as('gm')
assert.ok(game.actors.get(form.id) && !form.flags.dnd5e.isPolymorphed, 'the leftover, unflagged')
assert.deepEqual(bridgeTokens(), [form.id, 'elowen'], "the Hall's token, on the scene the player wasn't viewing, still the form's")
users.get('gm').isActiveGM = true
await Hooks.callAll('userConnected', users.get('gm'), true)
await until(() => !game.actors.get(form.id), 'the leftover deleted once a Gamemaster connects')
await settle(120)
assert.deepEqual(bridgeTokens(), ['elowen', 'elowen'], 'both tokens hers')
await until(() => wildShapeReader('camp-a'), 'the reader again after the hello')
await settle(120)
ok('made in Foundry: dnd5e\'s own Wild Shape by the Gamemaster recorded "wildShape" with its hours, followed, timed and returned from the app; a Polymorph "other", minutesLeft null, revert "transformed"; a Moon druid\'s Wild Shape into a Beast of the Gamemaster\'s own pack, flooredAc at the floor, the Beast never loaded on the bridge; the sidebar\'s return of an app-made form carried back once, both tokens hers, "foundry" by that client\'s hook, one Prone; Thorin\'s Polymorph restored, his temporary hit points untouched; a player\'s return leaves a form the bridge deletes, her hit points as dnd5e copied them, no "foundry" over it; a form deleted by hand puts back her tokens, hit points and temporary ones, "foundry"; dnd5e\'s chain: activeForm the newest with the first\'s baseline, even with the clock set back between, nothing ending past the first\'s end, her hit points kept; a chain returned in Foundry (a Black Bear, or a Polymorph, on the Wolf) carried back once, the ending the newest\'s, the damage counted once; its Wolf deleted by hand while she\'s the Bear carries nothing back until the Bear returns; her slots carried back as sums on a Foundry return and by hand; a token dnd5e switched, hidden on a scene no longer viewed, put back hidden; a player\'s return with no Gamemaster connected leaves a leftover the bridge deletes once one connects, both tokens hers; since 0.49.0 an effect another put on the form is carried once by the Gamemaster\'s sidebar return, by her player\'s own return (as that player), and after the settle for a form deleted by hand, its creation sent on each return made in Foundry from inside dnd5e\'s own hook, before anything the form spent is written; along dnd5e\'s chain one put on each form is carried once from the newest, neither creature\'s own, the newest\'s formEffects naming both; under a Polymorph on the Wolf what the Wolf held is carried and what was put on the ape is not; one made on the Wolf\'s own sheet and copied to the Bear is carried with her as its origin, one the Wolf\'s own feature gave it never is, and one of hers taken off the Wolf before the Bear was made is taken off her; a chain whose second change leaves her Bless behind leaves it on her; a form recorded as before 0.49.0, with no formEffects and no expired, has nothing gained carried, an effect taken off it still taken off her and one only run out on it left; a Bear made by dnd5e from a Wolf recorded so, or with no record at all, gets neither list, so nothing gained and neither creature\'s own is put on her')

/* -------------------------------------------- */
/*  14b. Forms dnd5e didn't make                */
/* -------------------------------------------- */

// A player owns their own actor, and may write dnd5e's flags on it: what names her as its original but
// isn't a form dnd5e made of her is never followed, ended, returned, deleted or carried back by the
// bridge, a Gamemaster.
{
  await reset()
  const revertsBefore = port.reverts.length
  const deletedBefore = port.deleted.length
  const heard = async (actor, changes, who) => {
    as('gm')
    await Hooks.callAll('updateActor', actor, changes, {}, who)
    await setWorldTime(game.time.worldTime + 1)
    await settle(120)
  }
  const forged = (previous, hp) => ({
    'flags.dnd5e.isPolymorphed': true, 'flags.dnd5e.originalActor': 'elowen', 'flags.dnd5e.previousActorIds': previous,
    'flags.dnd5e.transformOptions': { keep: ['hp', 'tempHP'], spellLists: [] },
    'flags.sending-stone.form': { kind: 'wildShape', name: 'Wolf', hours: 2, startedAt: 0, endsAt: 0, profile: null, request: null, baseline: {
      hp: 38, temp: 0, items: { elowenLucky00000: { spent: 3, activities: {} } }, hd: {}, inspiration: false, exhaustion: 0, death: { success: 0, failure: 0 }, effects: [], spells: {},
    } },
    'system.attributes.hp.value': hp,
  })
  // Carol's Thorin flagged as a form of Elowen, naming the hidden Ogre among her earlier forms, its time run out.
  as('carol')
  const thorinChanges = forged(['elowen', 'hiddenOgre000000'], 1)
  await thorin.update(thorinChanges)
  await heard(thorin, thorinChanges, 'carol')
  // A decoy of Carol's, no campaign's character, at 0 hit points, naming Bob's Rowan.
  const decoy = new t5.TActor({ _id: 'carolDecoy000000', name: 'Decoy', type: 'character', ownership: { default: 0, carol: 3 }, system: { attributes: { hp: { value: 5, max: 5 } } } })
  actors.set(decoy.id, decoy)
  as('carol')
  const decoyChanges = forged(['rowan'], 0)
  await decoy.update(decoyChanges)
  await heard(decoy, decoyChanges, 'carol')
  // Alice's own decoy, naming her as its first and Rowan as an earlier form: not hers either.
  const own = new t5.TActor({ _id: 'aliceDecoy000000', name: 'Elowen (Wolf)', type: 'character', ownership: { default: 0, alice: 3 }, system: { attributes: { hp: { value: 0, max: 5 } } } })
  actors.set(own.id, own)
  as('alice')
  const ownChanges = forged(['elowen', 'rowan'], 0)
  await own.update(ownChanges)
  await heard(own, ownChanges, 'alice')
  // Carol's own decoy naming only Elowen before it, at 0 hit points: not owned as hers.
  const carols = new t5.TActor({ _id: 'carolDecoy200000', name: 'Elowen (Rat)', type: 'character', ownership: { default: 0, carol: 3 }, system: { attributes: { hp: { value: 5, max: 5 } } } })
  actors.set(carols.id, carols)
  as('carol')
  const carolsChanges = forged(['elowen'], 0)
  await carols.update(carolsChanges)
  await heard(carols, carolsChanges, 'carol')
  // Alice's other character, Fern, flagged as Elowen's form: a campaign's character is never one.
  as('alice')
  const fernChanges = forged(['elowen'], 0)
  await fern.update(fernChanges)
  await heard(fern, fernChanges, 'alice')
  assert.equal(activeForm(elowen), null, 'none of them her active form')
  assert.deepEqual([campaignCharacterId(thorin, campaign()), campaignCharacterId(fern, campaign()), campaignCharacterId(own, campaign())], ['thorin', 'fern', null],
    "each stands for itself: Thorin's and Fern's chat, saves and combatants their own, never Elowen's")
  assert.equal(lastSheet().form, undefined, 'her sheet her own')
  assert.deepEqual([port.reverts.length - revertsBefore, port.deleted.length - deletedBefore], [0, 0], 'nothing returned, nothing deleted')
  assert.ok(['hiddenOgre000000', 'thorin', 'rowan', 'fern', decoy.id, own.id, carols.id].every(id => game.actors.get(id)),
    'the Ogre, Thorin, Rowan, Fern and the decoys all there')
  assert.deepEqual([elowen.system.attributes.hp.value, spentOf(elowen, LUCKY)], [38, 0], "her hit points and Lucky untouched")
  // Its fetching stopped while this client was a player's: the next hello starts it again.
  await hello()
  assert.deepEqual(refusal(await made(revert())), DONE_NOT_SHAPED, 'a return from the app finds no form of hers')
  // Unflagged as dnd5e's player return leaves one: never deleted as a leftover either.
  as('carol')
  const unflag = { 'flags.dnd5e.-=isPolymorphed': null, 'flags.dnd5e.-=previousActorIds': null }
  await thorin.update(unflag)
  await heard(thorin, unflag, 'carol')
  assert.ok(game.actors.get('thorin'), 'Thorin, unflagged with the record left on him, never deleted as a leftover')
  as('carol')
  await thorin.update({ 'flags.dnd5e.-=originalActor': null, 'flags.dnd5e.-=transformOptions': null, 'flags.sending-stone.-=form': null, 'system.attributes.hp.value': 49 })
  as('alice')
  await fern.update({ 'flags.dnd5e.-=isPolymorphed': null, 'flags.dnd5e.-=previousActorIds': null, 'flags.dnd5e.-=originalActor': null,
    'flags.dnd5e.-=transformOptions': null, 'flags.sending-stone.-=form': null, 'system.attributes.hp.value': 31 })
  as('gm')
  for (const each of [decoy, own, carols]) actors.delete(each.id)
  await hello()
  // A copy of her form, as the Gamemaster's sidebar Duplicate makes one, newer: never her active form.
  await made(transform(wolfId))
  const wolf = formOf()
  const copy = new t5.TActor({ ...wolf.toObject(), _id: 'wolfCopy00000000', name: 'Elowen (Wolf) (Copy)' })
  copy._stats.duplicateSource = wolf.uuid
  copy._stats.createdTime = wolf._stats.createdTime + 1000
  actors.set(copy.id, copy)
  await Hooks.callAll('createActor', copy, {}, 'gm')
  assert.equal(activeForm(elowen)?.id, wolf.id, 'the duplicate never her active form')
  actors.delete(copy.id)
  assert.equal((await made(revert())).result.status, 'done')
}
ok("forms dnd5e didn't make: Carol's Thorin flagged as Elowen's form naming the hidden Ogre, decoys of Carol's at 0 hit points naming Rowan or Elowen alone, Alice's own decoy naming Rowan, and Alice's Fern, another of the campaign's characters, are never her active form, ended, returned or deleted, nor anything they name; her hit points and uses untouched; Thorin unflagged is no leftover to delete; a sidebar duplicate of her form is never her active form")

/* -------------------------------------------- */
/*  15. Refusals                                */
/* -------------------------------------------- */

await reset()
for (const [command, error, why] of [
  [transform(wolfId, { by: 'gm' }), 'by', "the Gamemaster's"],
  [transform(wolfId, { of: 'wolf' }), 'of', "a companion's"],
  [shaping({ op: 'transform', form: wolfId, extra: 1 }), 'wildShape', 'an extra key'],
  [shaping({ op: 'polymorph', form: wolfId }), 'wildShape', 'a bad op'],
  [shaping({ op: 'transform', form: 'short' }), 'wildShape', 'not a profile id'],
  [shaping({ op: 'revert', form: wolfId }), 'wildShape', 'a revert naming a form'],
  [learn('Actor.hiddenOgre000000'), 'wildShape', "a world actor's uuid in learn"],
  [shaping({ op: 'learn', uuid: uuidOf('Rat') }), 'wildShape', 'learn without replace'],
  [shaping('transform'), 'wildShape', 'a string'],
  [transform(wolfId, { key: 'prc' }), 'wildShape', "a roll's field"],
  [transform(wolfId, { effect: { op: 'disable', id: 'x' } }), 'wildShape', 'an effect beside it'],
  [transform(wolfId, { dice: [{ faces: 20, results: [12] }] }), 'dice', 'a die'],
]) {
  it = await made(command)
  assert.deepEqual(refusal(it), ['failed', 'invalid', error], why)
}
const { articled, runWildShapeCommand } = await import(`${MODULE}/scripts/command-wildshape.mjs`)
const stale = campaign()
await campaignAs({ wildShape: false })
let answer = await runWildShapeCommand(transform(wolfId), stale)
assert.deepEqual([answer.status, answer.reason], ['failed', 'off'], 'the switch off after it was fetched')
await campaignAs({ wildShape: true })
game.system.id = 'pf2e'
answer = await runWildShapeCommand(transform(wolfId), campaign())
game.system.id = 'dnd5e'
assert.deepEqual([answer.status, answer.reason], ['failed', 'off'], 'another system')
const company = {
  documentName: 'Actor', id: 'company', name: 'The Company', type: 'group', uuid: 'Actor.company', img: 'company.webp', flags: {},
  ownership: { default: 0, alice: 3 }, system: { members: [], description: { full: '', summary: '' } }, effects: [], items: new Map(),
  getUserLevel(u) { return u.isGM ? 3 : (this.ownership[u.id] ?? this.ownership.default ?? 0) },
  testUserPermission(u, level) { return this.getUserLevel(u) >= CONST.DOCUMENT_OWNERSHIP_LEVELS[level] },
  getFlag() { return undefined }, *allApplicableEffects() {},
}
actors.set('company', company)
await campaignAs({ characters: [...CAMPAIGN.characters, 'company'], groups: ['company'] })
assert.deepEqual(refusal(await made(listing({ actorId: 'company' }))), ['failed', 'unknown', null], 'a group')
await campaignAs({ characters: CAMPAIGN.characters, groups: [] })
actors.delete('company')
assert.deepEqual(refusal(await made(listing({ actorId: 'hiddenOgre000000' }))), ['failed', 'unknown', null], 'an actor not in the campaign')
assert.deepEqual(refusal(await made(listing({ actorId: 'thorin' }))), ['failed', 'gone', null], 'Thorin, no Wild Shape')
assert.deepEqual(refusal(await made(transform(wolfId, { actorId: 'fern' }))), ['failed', 'gone', null], "Fern's 2014 Wild Shape")
await elowen.toggleStatusEffect('incapacitated', { active: true })
assert.deepEqual(refusal(await made(transform(wolfId))), ['failed', 'incapacitated', null], 'Incapacitated')
await elowen.toggleStatusEffect('incapacitated', { active: false })
await elowen.update({ 'system.attributes.hp.value': 0 })
assert.deepEqual(refusal(await made(transform(wolfId))), ['failed', 'incapacitated', null], 'at 0 hit points')
await reset()
// A known form whose pack entry was deleted.
const actors24 = packs.get('dnd5e.actors24')
const crocodile = uuidOf('Crocodile')
const crocodileId = crocodile.split('.').at(-1)
const crocodileSource = actors24.sources.get(crocodileId)
const withProfiles = async extra => shapeItem().update({ [`system.activities.${ACTIVITY}.profiles`]: [...profilesOf().map(profile => ({ ...profile, movement: [], sizes: [], types: [] })), ...extra] })
const before = profilesOf().map(profile => ({ ...profile, movement: [], sizes: [], types: [] }))
await withProfiles([{ _id: 'crocProfile00000', name: 'Crocodile', uuid: crocodile }])
actors24.remove(crocodileId)
assert.deepEqual(refusal(await made(transform('crocProfile00000'))), ['failed', 'gone', null], 'a known form whose pack entry was deleted')
actors24.sources.set(crocodileId, crocodileSource)
await actors24.getIndex()
await shapeItem().update({ [`system.activities.${ACTIVITY}.profiles`]: before })
// A hook stopping the use's update: cancelled, no form.
const stop = Hooks.on('preUpdateItem', item => ((item.id === WILD_SHAPE) ? false : undefined))
it = await made(transform(wolfId))
Hooks.off('preUpdateItem', stop)
assert.deepEqual([refusal(it), formOf(), shapeItem().system.uses.spent], [['failed', 'cancelled', null], undefined, 0], 'cancelled, no form')
// transformInto throwing: the use refunded.
port.faults.throwOnTransform = true
it = await made(transform(wolfId))
assert.deepEqual([refusal(it), formOf(), shapeItem().system.uses.spent], [['failed', 'error', 'The transformation failed'], undefined, 0], 'error, the use refunded')
// A throw in switchTokens once the form exists: done, the use kept, the line and her sheet all the same.
port.faults.throwOnTokens = true
messageMark = messages.size
it = await made(transform(wolfId))
assert.deepEqual([it.result.status, Boolean(formOf()), shapeItem().system.uses.spent], ['done', true, 1], 'done, the use kept')
assert.deepEqual(linesSince(messageMark), ['<p>Elowen uses Wild Shape and becomes a Wolf.</p>'], 'its chat line all the same')
assert.equal(it.result.messageId, [...messages.values()].at(-1).id)
assert.ok(sheetsIn(it).some(e => e.data.character.sheet.form?.name === 'Wolf'), 'her shaped sheet before the result all the same')
assert.equal((await made(revert())).result.status, 'done')
await reset()
// Known forms put there in Foundry from outside the campaign's compendiums, or outside the rules.
const OUTSIDE = [
  { _id: 'thorinProfile000', name: 'Thorin', uuid: 'Actor.thorin' },
  { _id: 'ogreProfile00000', name: 'Ogre', uuid: 'Actor.hiddenOgre000000' },
  { _id: 'hareProfile00000', name: 'Moon Hare', uuid: 'Compendium.world.secret-beasts.Actor.secretHare000000' },
  { _id: 'apeProfile000000', name: 'Giant Ape', uuid: uuidOf('Giant Ape') },
]
const asked = port.fromUuid.length
await withProfiles(OUTSIDE)
await until(() => knownOf().find(each => each.id === 'apeProfile000000')?.ac !== undefined, "the Giant Ape's summary")
const outside = knownOf().filter(each => OUTSIDE.some(profile => profile._id === each.id))
assert.deepEqual(outside.slice(0, 3), [
  { id: 'thorinProfile000', name: 'Thorin', pool: false }, { id: 'ogreProfile00000', name: 'Ogre', pool: false }, { id: 'hareProfile00000', name: 'Moon Hare', pool: false },
], 'listed by name alone: no stats or art')
assert.deepEqual([outside[3].pool, outside[3].fits, outside[3].cr], [true, false, 7], 'the pack beast above her CR: fits false')
assert.ok(!port.fromUuid.slice(asked).some(uuid => ['Actor.thorin', 'Actor.hiddenOgre000000', OUTSIDE[2].uuid].includes(uuid)), 'never loaded on the bridge')
for (const { _id, name } of OUTSIDE) {
  assert.deepEqual(refusal(await made(transform(_id))), ['failed', 'form', null], `transform into ${name}`)
}
assert.ok(!port.fromUuid.slice(asked).some(uuid => ['Actor.thorin', 'Actor.hiddenOgre000000', OUTSIDE[2].uuid].includes(uuid)), 'nor by a transform')
assert.equal(formOf(), undefined)
await shapeItem().update({ [`system.activities.${ACTIVITY}.profiles`]: before })
// Known forms added as dnd5e's own sheet adds a dropped creature, with no name: named as the player
// could see them already, never blank, never loaded for it.
const FROM_FOUNDRY = words['SENDINGSTONE.WildShape.FromFoundry']
// A bare name, as a Beast's is: the app puts "a" or "an" before any form's name ("Replace a Wolf").
assert.ok(FROM_FOUNDRY && !/^(a|an|the)\s/i.test(FROM_FOUNDRY), `"${FROM_FOUNDRY}": a bare name, no article of its own`)
await rowan.update({ 'ownership.alice': CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER })
const DROPPED = [
  { _id: 'dropThorin000000', uuid: 'Actor.thorin' }, { _id: 'dropRowan0000000', uuid: 'Actor.rowan' },
  { _id: 'dropHare00000000', uuid: OUTSIDE[2].uuid }, { _id: 'dropMonWolf00000', uuid: beastUuid('Wolf', 'dnd5e.monsters') },
  { _id: 'dropDire00000000', uuid: uuidOf('Dire Wolf') }, { _id: 'dropCroc00000000', uuid: uuidOf('Crocodile') },
  { _id: 'dropGone00000000', uuid: 'Compendium.dnd5e.actors24.Actor.nothing000000000' },
  { _id: 'dropRowanItem000', uuid: 'Actor.rowan.Item.abcdefghijklmnop' },
]
const askedDropped = port.fromUuid.length
const droppedMark = app.events.length
await withProfiles(DROPPED)
await until(() => knownOf().find(each => each.id === 'dropGone00000000')?.found === false, 'the gone one, once its load fails')
const nameOf = (sheet, id) => sheet.wildShape.known.find(each => each.id === id)?.name
const sheetsAfter = sheetsSince(droppedMark).map(e => e.data.character.sheet).filter(sheet => sheet.wildShape?.known?.some(each => each.id === 'dropDire00000000'))
assert.ok(sheetsAfter.length && sheetsAfter.every(sheet => sheet.wildShape.known.every(each => (typeof each.name === 'string') && each.name.trim())), 'never a blank name, from the first sheet on')
assert.equal(nameOf(sheetsAfter[0], 'dropDire00000000'), 'Dire Wolf', "a pool form's from its compendium's index, before its summary loads")
assert.deepEqual(DROPPED.map(({ _id }) => nameOf(sheetsAfter.at(-1), _id)), [FROM_FOUNDRY, 'Rowan', FROM_FOUNDRY, 'Wolf', 'Dire Wolf', 'Crocodile', FROM_FOUNDRY, FROM_FOUNDRY],
  "Carol's Thorin and the Gamemaster's own Beast as a form from Foundry; Rowan, whom Alice may observe, and the Monsters' Wolf by name; the gone one, and an item of Rowan's, as a form from Foundry")
assert.ok(!port.fromUuid.slice(askedDropped).some(uuid => ['Actor.thorin', 'Actor.rowan', OUTSIDE[2].uuid, beastUuid('Wolf', 'dnd5e.monsters')].includes(uuid)), 'never loaded for its name')
it = await made(learn(uuidOf('Crocodile')))
assert.deepEqual(it.result.wildShape, { op: 'learn', form: { id: 'dropCroc00000000', name: 'Crocodile', uuid: uuidOf('Crocodile') }, replaced: null }, 'known already: named')
await shapeItem().update({ 'flags.sending-stone.wildShape.swap': true })
it = await made(learn(uuidOf('Panther'), 'dropThorin000000'))
assert.deepEqual(it.result.wildShape.replaced, { id: 'dropThorin000000', name: FROM_FOUNDRY }, 'a replaced one: named')
await shapeItem().update({ [`system.activities.${ACTIVITY}.profiles`]: before, 'flags.sending-stone.wildShape.swap': false })
await rowan.update({ 'ownership.-=alice': null })
ok('refusals: "invalid" for the Gamemaster\'s (by), a companion\'s (of), an extra key, a bad op, a world actor\'s uuid in learn, anything else beside it (wildShape) and dice (dice); "off" with the switch off after it was fetched and under another system; "unknown" for a group or an actor outside the campaign; "gone" for Thorin and Fern\'s 2014 Wild Shape, and a known form whose pack entry was deleted; "incapacitated" Incapacitated or at 0 hit points; "cancelled" for a hook stopping the use, no form; "error" for transformInto throwing, the use refunded; done for a throw in switchTokens, the use kept; known forms put there in Foundry naming Thorin, the hidden Ogre and a Beast of the Gamemaster\'s own pack listed by name alone and never loaded, the Giant Ape fits false, and a transform into each "form"; known forms with no name, as dnd5e\'s drop adds them, named as her player could see them already (an index entry, an actor or compendium they may observe, never an actor\'s item as the actor) or "Foundry form", a bare name with no article of its own, never blank, never loaded, in learn\'s result too; a throw in switchTokens leaves the line and her sheet sent')
// "a" or "an" before a form's name in its chat lines as it's said (0.60.0), as the app has it, after
// its own table (its src/utils/articles.test.ts): before 0.60.0, "an" before any vowel.
for (const [said, names] of [
  ['a', ['Wolf', 'Grey Wolf', 'Hound', 'Hawk', 'Honey Badger', 'Utility', 'Use Magic Device', 'Usual', 'Unicorn', 'Uniform', 'Unique',
    'Utensil', 'Utopia', 'Utahraptor', 'Uranium', 'Ureter', 'Urine', 'Uvula', 'European', 'Eurypterid', 'One', 'One-Eyed', '1st',
    '1st-level spell slot', '3', '3rd', '110', '180', 'DC 12 Honor check']],
  ['an', ['Ape', 'Owl', 'elk', 'Onyx', 'Unarmed Strike', 'Umber Hulk', 'Undead', 'Unidentified', 'Uninvited', 'Unimpressed', 'Unironic',
    'Urchin', 'Urban', 'Usher', 'Utter', 'Utmost', 'Onerous', 'Oneiric', 'Ioun Stone', 'Ammunition', 'Honor', 'Honour', 'Honest Fool', 'hour',
    'Honor (Etiquette) check', 'Heir', '8', '8th-level spell slot', '80', '11', '11th', '18', '18th']],
]) {
  for (const name of names) assert.equal(articled(name), `${said} ${name}`, name)
}
ok('"a" or "an" as a form\'s name is said, as the app says it: "a Wolf", "a Honey Badger", "a Usual", "a Unicorn", "a Utopia", "a Uranium", "a European", "a One-Eyed", "a 110"; "an Ape", "an Umber Hulk", "an Undead", "an Unironic", "an Urchin", "an Usher", "an Utter", "an Oneiric", "an Honor", "an hour", "an Heir", "an 8", "an 80", "an 11", "an 18"')

/* -------------------------------------------- */
/*  15b. Known forms from anywhere (0.54.0)     */
/* -------------------------------------------- */

await formsFromAnywhere()

/* -------------------------------------------- */
/*  16. Queue                                   */
/* -------------------------------------------- */

await campaignAs({ rolls: true })
elowen.hang = true
const held2 = { ...held, id: 'roll-held-3' }
const change = transform(wolfId)
const [heldResult, changed] = await fetched(held2, change)
elowen.hang = false
assert.equal(heldResult.result.reason, 'timeout', "the held roll's watchdog")
assert.ok(resultIndex(held2.id) < resultIndex(change.id), "the transform waits behind Elowen's held roll")
assert.equal(changed.result.status, 'done')
assert.equal((await made(revert())).result.status, 'done')
await campaignAs({ rolls: false })
ok("queue: a transform waits behind the same character's held roll, by its actorId (a forms doesn't, case 4)")

/* -------------------------------------------- */
/*  10. The seat while shaped                   */
/* -------------------------------------------- */

{
  // Every switch the seat's commands need, chat for the campaign's own speakers alone, and the fight up.
  await campaignAs({ rolls: true, attacks: true, prompts: true, transfers: true, effects: true, dishes: true })
  settings.set('chatEvents', true)
  settings.set('combatEvents', true)
  settings.set('chatScope', 'connected')
  game.combat = fight
  await reset()
  // Elowen concentrating on Moonbeam as herself, which her form then holds a copy of.
  const moonGlow = new PlainEffect(thorin, { _id: 'moonGlowTen00000', name: 'Moonbeam (Glow)', origin: 'Actor.elowen.Item.elowenMoonbeam00' })
  thorin.effects.push(moonGlow)
  const MOON = 'moonbeamConcTen0'
  concentrateOn(elowen, new PlainEffect(elowen, {
    _id: MOON, name: 'Concentrating: Moonbeam', origin: 'Actor.elowen.Item.elowenMoonbeam00',
    flags: { dnd5e: { item: { id: 'elowenMoonbeam00', type: 'spell', uuid: 'Actor.elowen.Item.elowenMoonbeam00' } } },
  }), [moonGlow])
  await settle(60)
  assert.equal((await made(transform(wolfId))).result.status, 'done')
  const wolf = formOf()
  const roll = (fields, d20 = 10) => ({ id: `seat-${++ids}`, actorId: 'elowen', mode: 0, explicit: false, extras: [], dice: [{ faces: 20, results: [d20] }], ...fields })
  const speakerOf = result => messages.get(result.messageId)?.speaker?.actor ?? null
  const chatOf = id => sent('chat.message.created').find(e => e.data.message.id === id)?.data.message
  // Foundry's ChatMessage#speakerActor, read each time (the stand-in's is fixed when it's made): the
  // actor of its speaker's token on its scene, else the world actor of its id.
  const foundryLike = (message, { tokenless = false, token = null } = {}) => {
    if (tokenless) { delete message.speaker.token; delete message.speaker.scene }
    if (token) Object.assign(message.speaker, { token: token.id, scene: token.parent.id })
    Object.defineProperty(message, 'speakerActor', { configurable: true, get() {
      const { scene: sceneId, token: tokenId, actor: actorId } = this.speaker ?? {}
      const placed = (sceneId && tokenId) ? game.scenes.get(sceneId)?.tokens?.get(tokenId) : null
      return placed?.actor ?? game.actors.get(actorId) ?? null
    } })
    return message
  }

  // A skill and a save, on the form: its Stealth and Strength, the Wolf's, above hers.
  assert.ok(wolf.system.skills.ste.total > elowen.system.skills.ste.total, "the Wolf's Stealth above hers")
  it = await made(roll({ kind: 'skill', key: 'ste' }))
  assert.deepEqual([it.result.status, it.result.rolls[0].total, speakerOf(it.result)], ['done', 10 + wolf.system.skills.ste.total, wolf.id], 'Stealth, rolled on the form')
  assert.notEqual(wolf.system.abilities.str.save.value, elowen.system.abilities.str.save.value)
  it = await made(roll({ kind: 'save', key: 'str' }))
  assert.deepEqual([it.result.status, it.result.rolls[0].total, speakerOf(it.result)], ['done', 10 + wolf.system.abilities.str.save.value, wolf.id], 'a Strength save, rolled on the form')
  // Module 0.42.0 (its contract §8.2.11): Bless on the form, adding its d4 to the form's saves, is
  // listed on her seat's sheet, the form's; and a save she types in, made on the form, takes it.
  {
    const formBless = new PlainEffect(wolf, {
      _id: 'formBlessed00000', name: 'Blessed', origin: 'Actor.rowan.Item.rowanBless000000',
      system: { changes: [{ key: 'system.rolls.ability.save.bonus', type: 'add', value: '1d4', phase: 'initial' }] },
    })
    wolf.effects.push(formBless)
    const rolls = wolf.system.rolls.ability.save
    const before = rolls.bonus
    rolls.bonus = '1d4'
    await Hooks.callAll('createActiveEffect', formBless, {}, 'gm')
    await until(() => lastSheet()?.effectDice?.some(each => each.effect === formBless.id), "her seat's sheet with the form's Bless")
    assert.deepEqual(lastSheet().effectDice, [{ name: 'Bless', effect: formBless.id, faces: 4, count: 1, sign: 1, on: ['save', 'death', 'concentration'] }])
    it = await made(roll({ kind: 'save', key: 'str', typed: true, effectDice: [{ faces: 4, sign: 1, results: [3] }] }))
    const blessedSave = messages.get(it.result.messageId)?.rolls[0]
    assert.deepEqual([it.result.status, blessedSave?.dice.filter(die => die.faces === 4).map(die => die.results.map(r => r.result)), it.result.rolls[0].total],
      ['done', [[3]], 10 + wolf.system.abilities.str.save.value + 3], "a typed save on the form takes Bless's d4")
    wolf.effects.splice(wolf.effects.indexOf(formBless), 1)
    rolls.bonus = before
    await Hooks.callAll('deleteActiveEffect', formBless, {}, 'gm')
    await settle(60)
  }
  // A chat card the form speaks is hers, in scope under Connected.
  const card = chatOf(it.result.messageId)
  assert.deepEqual([card?.speaker.actorId, card?.character], [wolf.id, 'elowen'], "the form's card, hers, under Connected")
  const formCard = foundryLike(messages.get(it.result.messageId), { tokenless: true })
  // The Wolf's Bite, the form's item, as the form's sheet names it.
  const bite = [...wolf.items].find(item => item.name === 'Bite')
  const biting = [...bite.system.activities].find(activity => activity.type === 'attack')
  assert.ok(bite && !elowen.items.get(bite.id), 'a Bite of the form\'s, none of hers')
  it = await made(roll({ kind: 'attack', item: bite.id, activity: biting.id }, 15))
  assert.equal(it.result.status, 'done', JSON.stringify(it.result))
  assert.equal(speakerOf(it.result), wolf.id, "the Bite, the form's")
  // Initiative: the form's combatant, its token's.
  const cb = fight.combatants.get('cbElowen')
  assert.equal(cb.actor?.id, wolf.id, "her combatant's actor the form, as its token's")
  cb.initiative = null
  it = await made(roll({ kind: 'initiative', combatId: 'fight' }, 12))
  assert.deepEqual([it.result.status, cb.initiative], ['done', 12 + wolf.system.attributes.init.total], "the form's combatant's initiative")
  // End Turn on the form's turn: the old Known limit gone.
  const turnWas = { round: fight.round, combatantId: fight.combatant?.id }
  assert.equal(turnWas.combatantId, 'cbElowen')
  it = await made({ id: `seat-${++ids}`, actorId: 'elowen', kind: 'endTurn', turn: { combatId: 'fight', ...turnWas }, mode: 0, explicit: false, extras: [], dice: [] })
  assert.deepEqual([it.result.status, it.result.reason, fight.round], ['done', null, turnWas.round + 1], "the form's turn ended from her seat")
  // A familiar her form summoned with its copy of her Wild Shape, as Wild Companion does: hers while the form exists.
  const { companionsOf } = await import(`${MODULE}/scripts/creatures.mjs`)
  const owl = tokenCore.companionActor('wildOwl000000000', 'Owl', { linked: false })
  placeToken(hall, owl, { id: 'wildOwlToken0000', name: 'Owl', delta: { flags: { dnd5e: { summon: { origin: `Actor.${wolf.id}.Item.${WILD_SHAPE}`, activity: ACTIVITY } } } } })
  const familiar = companionsOf(campaign()).find(({ entry }) => entry.actorId === owl.id)?.entry
  assert.deepEqual([familiar?.of, familiar?.kind, familiar?.summon], [['elowen'], 'summoned', { itemId: WILD_SHAPE, item: 'Wild Shape', activityId: ACTIVITY }],
    'a familiar her form summoned, hers')
  hall.tokens.delete('wildOwlToken0000')
  actors.delete(owl.id)
  // A dnd5e save card targeting the form: asked of Elowen, answered from her seat, the save the form's.
  // Under Midi-QOL its saves are left to the card's buttons for this one, as dnd5e's own.
  const midiSettings = MIDI ? MidiQOL.configSettings() : {}
  const checkSaves = midiSettings.autoCheckSaves
  midiSettings.autoCheckSaves = 'none'
  const { saveCard } = await import('./dnd5e-cards.mjs')
  const net = { id: 'thorinNet0000000', name: 'Net', img: 'icons/net.webp', uuid: 'Actor.thorin.Item.thorinNet0000000' }
  const opened = () => sent('roll.prompt.opened').map(e => e.data.prompt)
  const closed = id => sent('roll.prompt.closed').find(e => e.data.id === id)?.data
  let asked = opened().length
  const netCard = await saveCard({ by: thorin, item: net, dc: 13, abilities: ['str'], targets: [wolf] })
  await until(() => opened().length > asked, 'the prompt of the card at the form')
  let prompt = opened().at(-1)
  assert.deepEqual([prompt.id, prompt.actorId, prompt.messageId], [`${netCard.id}-elowen`, 'elowen', netCard.id], 'asked of Elowen, by her id')
  it = await made(roll({ kind: 'save', key: 'str', prompt: prompt.id }, 9))
  assert.deepEqual([it.result.status, it.result.reason, it.result.error], ['done', null, null], 'answered from her seat')
  assert.deepEqual([it.result.rolls[0].total, speakerOf(it.result), messages.get(it.result.messageId).system?.origin?.id],
    [9 + wolf.system.abilities.str.save.value, wolf.id, netCard.id], 'the save rolled on the form, from the card')
  await until(() => closed(prompt.id), 'the prompt closed')
  assert.deepEqual(closed(prompt.id), { id: prompt.id, reason: 'answered' })
  await hello()
  assert.ok(!helloOf().prompts.some(each => each.id === prompt.id), 'closed in the open list')
  midiSettings.autoCheckSaves = checkSaves
  // A concentration card the form speaks, of the Moonbeam it holds a copy of: hers, answered the same.
  // Under Midi-QOL, in its "chat" mode, it's Midi's own card, asked in the app as Midi's, while she's
  // open there in an app that reads Midi's prompts.
  if (MIDI) {
    app.features.set('camp-a', { commands: true, wildShape: 1, midiPrompts: 1 })
    app.open.set('camp-a', ['elowen'])
    await hello()
    const polled = pollsOf()
    await until(() => pollsOf() >= polled + 2, 'the open list taken')
  }
  asked = opened().length
  const concentration = await wolf.challengeConcentration({ dc: 10 })
  await until(() => opened().length > asked, 'the prompt of the concentration card')
  prompt = opened().at(-1)
  assert.deepEqual([prompt.id.endsWith('-elowen'), prompt.actorId, prompt.messageId, prompt.type], [true, 'elowen', concentration.id, 'concentration'],
    MIDI ? "Midi's concentration card, asked of Elowen" : "dnd5e's concentration card, asked of Elowen")
  if (!MIDI) assert.equal(prompt.id, `${concentration.id}-elowen`)
  it = await made(roll({ kind: 'save', key: prompt.abilities[0], prompt: prompt.id }, 15))
  assert.deepEqual([it.result.status, speakerOf(it.result)], ['done', wolf.id], "the concentration check, the form's")
  await until(() => closed(prompt.id), 'the concentration prompt closed')
  if (MIDI) {
    // Midi's save asked of the form's token reaches the app as Elowen's, is taken, and rolled on the form.
    const { midiSaves, runSaves, saveActivity, saveWorkflow } = await import('./midi-saves.mjs')
    midiSettings.autoCheckSaves = 'all'
    const hold = { id: 'thorinHold000000', name: 'Hold Beast', type: 'spell', uuid: 'Actor.thorin.Item.thorinHold000000', flags: {}, system: { description: { value: '' } } }
    const token = { id: elowenForest.id, name: wolf.name, uuid: `Scene.forest.Token.${elowenForest.id}`, actor: wolf, hidden: false, disposition: 1, isLinked: true }
    const placeable = { id: token.id, name: wolf.name, document: token, actor: wolf }
    token.object = placeable
    asked = opened().length
    const workflow = await saveWorkflow({ actor: thorin, item: hold, activity: saveActivity({ item: hold, abilities: ['str'], dc: 14 }), targets: [placeable] })
    const running = runSaves(workflow)
    await until(() => opened().length > asked, "Midi's save asked in the app")
    prompt = opened().at(-1)
    assert.deepEqual([prompt.id.endsWith('-elowen'), prompt.actorId, prompt.source, prompt.abilities], [true, 'elowen', 'midi', ['str']], "Midi's save at the form, asked of Elowen")
    it = await made(roll({ kind: 'save', key: 'str', prompt: prompt.id }, 11))
    await running
    assert.deepEqual([it.result.status, it.result.reason], ['done', null], 'taken')
    const processed = midiSaves.processed.find(each => each.workflow === workflow)
    assert.equal(processed.results[0][0].total, 11 + wolf.system.abilities.str.save.value, "the roll Midi waited on, the form's")
    midiSettings.autoCheckSaves = checkSaves
    app.features.delete('camp-a')
    app.open.delete('camp-a')
    await hello()
  }
  // Refused while shaped, whatever else: a favorite, an effect, a move to her and from her, a removal.
  const { withFavorites } = await import('./favorites-core.mjs')
  withFavorites(elowen)
  const STAFF = 'elowenStaff00000'
  const plain = { mode: 0, explicit: false, extras: [], dice: [] }
  for (const [command, why] of [
    [{ kind: 'favorite', favorite: { op: 'add', type: 'item', id: STAFF } }, 'a favorite added'],
    // Module 0.47.0: and her favorites put in order.
    [{ kind: 'favorite', favorite: { op: 'order', order: [{ type: 'item', id: STAFF }], was: [{ type: 'item', id: STAFF }] } }, 'her favorites put in order'],
    [{ kind: 'effect', effect: { op: 'disable', id: 'rowanBlessOnElow' } }, 'an effect turned off'],
    [{ kind: 'transfer', transfer: { from: 'elowen', to: 'thorin', items: [{ id: STAFF, quantity: 1 }] } }, 'a move from her'],
    [{ kind: 'transfer', transfer: { from: 'thorin', to: 'elowen', items: [{ id: 'thorinClass00000', quantity: 1 }] }, actorId: 'thorin' }, 'a move to her'],
    [{ kind: 'remove', remove: { item: STAFF, quantity: 1, held: 1 } }, 'a removal'],
  ]) {
    it = await made({ id: `seat-${++ids}`, actorId: 'elowen', ...plain, ...command })
    assert.deepEqual(refusal(it), ['failed', 'shaped', null], why)
  }
  // End concentration: the form's copy, then her own, with what it kept up.
  assert.ok(wolf.concentration.effects.size && elowen.effects.get(MOON), 'two copies of Moonbeam')
  it = await made({ id: `seat-${++ids}`, actorId: 'elowen', kind: 'endConcentration', concentration: { effect: MOON }, ...plain })
  assert.equal(it.result.status, 'done')
  assert.deepEqual([wolf.effects.some(effect => effect.id === MOON), elowen.effects.some(effect => effect.id === MOON), thorin.effects.includes(moonGlow)],
    [false, false, false], 'both copies ended, and the glow it kept up on Thorin')
  // Charges spent by hand on the form's copies, an item's and an activity's, her sheet before the result.
  const LUCKY = 'elowenLucky00000'
  const FEY = 'elowenFeyStep000'
  const STEP = 'feyStepUse000000'
  it = await made({ id: `seat-${++ids}`, actorId: 'elowen', kind: 'spend', counter: { item: LUCKY }, count: 1, ...plain })
  assert.deepEqual([it.result.status, wolf.items.get(LUCKY).system.uses.spent, elowen.items.get(LUCKY).system.uses.spent], ['done', 1, 0], "Lucky's use spent on the form's copy")
  assert.ok(sheetsIn(it).length, 'her sheet before the result')
  it = await made({ id: `seat-${++ids}`, actorId: 'elowen', kind: 'spend', counter: { item: FEY, activity: STEP }, count: 1, ...plain })
  assert.deepEqual([it.result.status, wolf.items.get(FEY).system.activities.get(STEP).uses.spent, elowen.items.get(FEY).system.activities.get(STEP).uses.spent],
    ['done', 1, 0], "Fey Step's own use spent on the form's copy")
  // Heroic Inspiration used from the app on the form's copy, hers untouched until the return.
  await wolf.update({ 'system.attributes.inspiration': true })
  await elowen.update({ 'system.attributes.inspiration': true })
  it = await made({ id: `seat-${++ids}`, actorId: 'elowen', kind: 'inspiration', inspiration: 'use', ...plain })
  assert.deepEqual([it.result.status, wolf.system.attributes.inspiration, elowen.system.attributes.inspiration], ['done', false, true],
    "Heroic Inspiration used on the form, hers kept")
  await elowen.update({ 'system.attributes.inspiration': false })
  // The form's concentration ended in Foundry closes the prompt its card asked of her; her own copy
  // ended alone, the form still concentrating, leaves it open.
  if (!MIDI) {
    const HELD = 'heldConcTen00000'
    const held = () => ({ _id: HELD, name: 'Concentrating: Moonbeam', origin: 'Actor.elowen.Item.elowenMoonbeam00',
      flags: { dnd5e: { item: { id: 'elowenMoonbeam00', type: 'spell', uuid: 'Actor.elowen.Item.elowenMoonbeam00' } } } })
    concentrateOn(elowen, new PlainEffect(elowen, held()))
    concentrateOn(wolf, new PlainEffect(wolf, held()))
    asked = opened().length
    const heldCard = await wolf.challengeConcentration({ dc: 10 })
    await until(() => opened().length > asked, 'the prompt of the held concentration card')
    const heldPrompt = opened().at(-1)
    // Her own spell's name, as the form keeps the concentration and not the spell.
    assert.deepEqual([heldPrompt.id, heldPrompt.label], [`${heldCard.id}-elowen`, 'Moonbeam'])
    await elowen.effects.get(HELD).delete()
    await settle(60)
    assert.equal(closed(heldPrompt.id), undefined, 'her own copy ended, the form still concentrating: still open')
    // Since 0.65.0 a spell begun in the form, which holds it as a Moon druid's does, is named too.
    wolf.items.set('elowenMoonbeam00', elowen.items.get('elowenMoonbeam00'))
    asked = opened().length
    await wolf.challengeConcentration({ dc: 10 })
    await until(() => opened().length > asked, 'the prompt of the concentration the form alone holds')
    assert.equal(opened().at(-1).label, 'Moonbeam')
    wolf.items.delete('elowenMoonbeam00')
    await wolf.effects.get(HELD).delete()
    await until(() => closed(heldPrompt.id), "the prompt closed as the form's concentration ends")
    assert.deepEqual(closed(heldPrompt.id), { id: heldPrompt.id, reason: 'gone' }, "the form's concentration ended in Foundry: gone")
  }
  // A dish cooked while shaped: its card spoken by Elowen, her id the cook's.
  const dishBody = {
    version: 1, dish: { id: 'cmhwildshape00000000000001', recipe: 'Fireberry Glazed Skewers', status: 'success', outcome: 'standard', cookedOnDay: 4, consumedOnDay: 4 },
    cook: { name: 'Elowen' }, message: 'Tasty, if nothing more.', effect: null,
  }
  it = await made({ id: 'dish-cmrowwildshape00000000001', actorId: 'elowen', kind: 'dish', dish: { queuedAt: Date.now(), body: dishBody }, ...plain })
  const dishCard = messages.get(it.result.messageId)
  assert.deepEqual([it.result.status, dishCard?.speaker.actor, dishCard?.speaker.alias, dishCard?.flags['sending-stone'].dish.cookId],
    ['done', 'elowen', 'Elowen', 'elowen'], 'the dish card spoken by Elowen, her id the cook')
  // To an app that takes no Wild Shape, which was sent her own sheet: a skill rolled on her own actor.
  app.features.set('camp-a', { commands: true })
  await hello()
  it = await made(roll({ kind: 'skill', key: 'ste' }))
  assert.deepEqual([it.result.status, it.result.rolls[0].total, speakerOf(it.result)], ['done', 10 + elowen.system.skills.ste.total, 'elowen'], 'on her own actor')
  // Its End concentration ends both copies, as for any app; its spend is on her own item, the sheet it shows.
  const FRESH = 'freshConcTen0000'
  const fresh = () => ({ _id: FRESH, name: 'Concentrating: Moonbeam', origin: 'Actor.elowen.Item.elowenMoonbeam00',
    flags: { dnd5e: { item: { id: 'elowenMoonbeam00', type: 'spell', uuid: 'Actor.elowen.Item.elowenMoonbeam00' } } } })
  concentrateOn(elowen, new PlainEffect(elowen, fresh()))
  concentrateOn(wolf, new PlainEffect(wolf, fresh()))
  it = await made({ id: `seat-${++ids}`, actorId: 'elowen', kind: 'endConcentration', concentration: { effect: FRESH }, ...plain })
  assert.deepEqual([it.result.status, wolf.effects.some(effect => effect.id === FRESH), elowen.effects.some(effect => effect.id === FRESH)], ['done', false, false],
    'to an app that takes no Wild Shape: End concentration ends both copies')
  const luckyWolf = wolf.items.get(LUCKY).system.uses.spent
  const luckyHers = elowen.items.get(LUCKY).system.uses.spent
  it = await made({ id: `seat-${++ids}`, actorId: 'elowen', kind: 'spend', counter: { item: LUCKY }, count: 1, ...plain })
  assert.deepEqual([it.result.status, wolf.items.get(LUCKY).system.uses.spent, elowen.items.get(LUCKY).system.uses.spent], ['done', luckyWolf, luckyHers + 1],
    'to an app that takes no Wild Shape: Lucky spent on her own item')
  await elowen.items.get(LUCKY).update({ 'system.uses.spent': luckyHers })
  // Its initiative still the form's combatant's, and a card's save at the form still rolled on the form.
  cb.initiative = null
  it = await made(roll({ kind: 'initiative', combatId: 'fight' }, 8))
  assert.deepEqual([it.result.status, cb.initiative], ['done', 8 + wolf.system.attributes.init.total], "the form's combatant found from her own actor")
  midiSettings.autoCheckSaves = 'none'
  asked = opened().length
  const netAgain = await saveCard({ by: thorin, item: net, dc: 13, abilities: ['str'], targets: [wolf] })
  await until(() => opened().length > asked, 'the prompt of the second card at the form')
  prompt = opened().at(-1)
  it = await made(roll({ kind: 'save', key: 'str', prompt: prompt.id }, 9))
  assert.deepEqual([prompt.id, it.result.status, it.result.rolls[0].total, speakerOf(it.result)], [`${netAgain.id}-elowen`, 'done', 9 + wolf.system.abilities.str.save.value, wolf.id],
    'answered from her seat and rolled on the form, for an app that takes no Wild Shape too')
  // A card names the token it's at, in a scene the bridge isn't viewing, by which dnd5e counts who saved: asked of herself and
  // answered as the Wolf, whom the card doesn't name, or asked of the Wolf and answered as herself once it's gone (below), the
  // save is spoken by that token. (Midi names each save's speaker itself, a linked actor's without its token.)
  const netAt = actor => saveCard({ by: thorin, item: net, dc: 13, abilities: ['str'], targets: [{ name: actor.name, img: actor.img, uuid: actor.uuid, token: elowenHall }] })
  const counted = result => {
    const { speaker, system } = messages.get(result.messageId) ?? {}
    return [result.status, result.reason, result.rolls?.[0]?.total, speaker?.actor, speaker?.token, system?.origin?.id]
  }
  const hall1 = MIDI ? undefined : elowenHall.id
  const netAsHerself = await netAt(elowen)
  await settle(60)
  it = await made(roll({ kind: 'save', key: 'str', prompt: `${netAsHerself.id}-elowen` }, 9))
  assert.deepEqual(counted(it.result), ['done', null, 9 + wolf.system.abilities.str.save.value, wolf.id, hall1, netAsHerself.id],
    'asked of herself, answered as the Wolf')
  const netAsWolf = await netAt(wolf)
  await settle(60)
  midiSettings.autoCheckSaves = checkSaves
  app.features.delete('camp-a')
  await hello()
  // A concentration card the form speaks through her token, answered from the app, its save message
  // with no token, as the bridge's are where its canvas doesn't show her: after the return, Foundry's
  // speaker of that save is no actor, yet it's hers, so the prompt stays answered.
  let throughToken = null
  if (!MIDI) {
    const KEEP = 'keepConcTen00000'
    const keep = () => ({ _id: KEEP, name: 'Concentrating: Moonbeam', origin: 'Actor.elowen.Item.elowenMoonbeam00',
      flags: { dnd5e: { item: { id: 'elowenMoonbeam00', type: 'spell', uuid: 'Actor.elowen.Item.elowenMoonbeam00' } } } })
    concentrateOn(elowen, new PlainEffect(elowen, keep()))
    concentrateOn(wolf, new PlainEffect(wolf, keep()))
    asked = opened().length
    const keepCard = foundryLike(await wolf.challengeConcentration({ dc: 10 }), { token: elowenForest })
    await until(() => opened().length > asked, 'the prompt of the card through her token')
    throughToken = opened().at(-1)
    assert.equal(throughToken.id, `${keepCard.id}-elowen`)
    it = await made(roll({ kind: 'save', key: throughToken.abilities[0], prompt: throughToken.id }, 15))
    assert.equal(it.result.status, 'done')
    foundryLike(messages.get(it.result.messageId), { tokenless: true })
  }
  // Fights whose only combatant is the Wolf's, its actor read as core's reads it: from its token on
  // the scene the bridge isn't viewing, which names the form until the module puts it back after the
  // return; and from no token at all (one made by its actor), which reads its stored id.
  const lair = combatOf('lair', [])
  Object.assign(lair, { round: 1, turn: 0 })
  const tokenless = { get actor() { return game.actors.get(wolf.id) ?? null } }
  await lair.createEmbeddedDocuments('Combatant', [
    { id: 'cbLairHall', actor: wolf, token: elowenHall, fields: { followsOnly: elowenHall } },
  ])
  const nest = combatOf('nest', [])
  Object.assign(nest, { round: 1, turn: 0 })
  await nest.createEmbeddedDocuments('Combatant', [{ id: 'cbNestWolf', actor: wolf, fields: { followsOnly: tokenless, tokenId: 'noSuchToken00000', sceneId: 'forest' } }])
  await until(() => ['lair', 'nest'].every(id => sent('combat.created').some(e => e.data.combat.id === id)), 'the fights told to the campaign')
  // A combatant made from the Wolf's token while shaped, in a fight of its own: the 0 hit points ending
  // returns her, her token on the viewed scene hers again before the form is deleted, and the fight
  // stays the campaign's throughout.
  const den = combatOf('den', [])
  Object.assign(den, { round: 1, turn: 0 })
  const combatFrom = app.events.length
  await den.createEmbeddedDocuments('Combatant', [{ id: 'cbDenWolf', actor: wolf, token: elowenForest, fields: { follows: elowenForest } }])
  await until(() => sent('combat.created').some(e => e.data.combat.id === 'den'), 'the fight told to the campaign')
  const denWolf = den.combatants.get('cbDenWolf')
  assert.deepEqual([denWolf.actorId, denWolf.actor?.id], [wolf.id, wolf.id], "the combatant the form's")
  assert.equal(sent('combat.created').filter(e => e.data.combat.id === 'den').at(-1).data.combat.combatants[0].character, 'elowen', 'hers')
  await wolf.update({ 'system.attributes.hp.value': 0 })
  await until(() => !game.actors.get(wolf.id), 'the 0 hit points ending')
  await settle(120)
  assert.equal(denWolf.actor?.id, 'elowen', 'her token hers again, its combatant hers')
  assert.deepEqual(app.events.slice(combatFrom).filter(e => (e.type === 'combat.ended') && (e.campaign?.id === 'camp-a') && (e.data.combat.id === 'den')), [],
    'the fight never ended for the campaign')
  await hello()
  assert.equal(helloOf().combats.find(each => each.id === 'den')?.combatants[0].character, 'elowen', "still the campaign's, her combatant hers")
  midiSettings.autoCheckSaves = 'none'
  it = await made(roll({ kind: 'save', key: 'str', prompt: `${netAsWolf.id}-elowen` }, 9))
  midiSettings.autoCheckSaves = checkSaves
  assert.deepEqual(counted(it.result), ['done', null, 9 + elowen.system.abilities.str.save.value, 'elowen', hall1, netAsWolf.id],
    'asked of the Wolf, answered as herself')
  game.combats.delete('den')
  const endedOfFight = id => app.events.slice(combatFrom).filter(e => (e.type === 'combat.ended') && (e.campaign?.id === 'camp-a') && (e.data.combat.id === id))
  assert.deepEqual([endedOfFight('lair'), endedOfFight('nest')], [[], []], "the fights whose combatant's token names the deleted form, or that has none, never ended")
  assert.ok(['lair', 'nest'].every(id => helloOf().combats.some(each => each.id === id)), "still the campaign's at the next hello")
  assert.equal(helloOf().combats.find(each => each.id === 'lair').combatants[0].character, 'elowen', 'the combatant whose token is hers again, hers')
  // The one with no token still names the deleted form, which core reads as no actor: hers all the
  // same, with her hit points, and its turn hers to end.
  const nestWolf = helloOf().combats.find(each => each.id === 'nest').combatants[0]
  assert.deepEqual([nest.combatants.get('cbNestWolf').actor, nestWolf.character, nestWolf.hp?.value], [null, 'elowen', elowen.system.attributes.hp.value],
    'the combatant with no token, naming the deleted form, hers')
  it = await made({ id: `seat-${++ids}`, actorId: 'elowen', kind: 'endTurn', turn: { combatId: 'nest', round: 1, combatantId: 'cbNestWolf' }, mode: 0, explicit: false, extras: [], dice: [] })
  assert.deepEqual([it.result.status, it.result.reason, nest.round], ['done', null, 2], 'its turn ended from her seat')
  game.combats.delete('lair')
  game.combats.delete('nest')
  if (throughToken) assert.ok(!helloOf().prompts.some(each => each.id === throughToken.id), 'the card through her token, answered by the form: not open again')
  // The form's card with no token, once the form is gone: still hers, updated and deleted in the app.
  const chatFrom = app.events.length
  await formCard.update({ flavor: 'A Strength save, after the return' })
  const updated = sent('chat.message.updated').filter(e => (app.events.indexOf(e) >= chatFrom) && (e.data.message.id === formCard.id))
  assert.deepEqual(updated.map(e => e.data.message.character), ['elowen'], "updated under Connected, still hers")
  await formCard.delete()
  await Hooks.callAll('deleteChatMessage', formCard, {}, 'gm')
  assert.ok(sent('chat.message.deleted').some(e => (app.events.indexOf(e) >= chatFrom) && (e.data.id === formCard.id)), 'its deletion sent')
  // The form deleted by hand from the sidebar, a fight's only combatant its token's on the viewed
  // scene: still the campaign's.
  await reset()
  assert.equal((await made(transform(wolfId))).result.status, 'done')
  const byHandWolf = formOf()
  const cave = combatOf('cave', [])
  Object.assign(cave, { round: 1, turn: 0 })
  await cave.createEmbeddedDocuments('Combatant', [{ id: 'cbCaveWolf', actor: byHandWolf, token: elowenForest, fields: { followsOnly: elowenForest } }])
  await until(() => sent('combat.created').some(e => e.data.combat.id === 'cave'), 'the cave told to the campaign')
  const caveFrom = app.events.length
  await byHandWolf.delete()
  await settle(120)
  assert.deepEqual(app.events.slice(caveFrom).filter(e => (e.type === 'combat.ended') && (e.data.combat.id === 'cave')), [], 'the form deleted by hand: its fight never ended')
  game.combats.delete('cave')
  // A concentration check asked of her in one shape is answered in the other: of herself through her token, then as the Wolf,
  // whose copy of the concentration is newer than the card; and of the Wolf by a card that names no token, as where the
  // bridge's canvas doesn't show her, then as herself.
  if (!MIDI) {
    await reset()
    concentrateOn(elowen, new PlainEffect(elowen, {
      _id: 'bothConcTen00000', name: 'Concentrating: Moonbeam', origin: 'Actor.elowen.Item.elowenMoonbeam00',
      flags: { dnd5e: { item: { id: 'elowenMoonbeam00', type: 'spell', uuid: 'Actor.elowen.Item.elowenMoonbeam00' } } },
    }))
    const checked = async (actor, speaker) => {
      asked = opened().length
      foundryLike(await actor.challengeConcentration({ dc: 10 }), speaker)
      await until(() => opened().length > asked, 'the prompt of a concentration card')
      return opened().at(-1)
    }
    const answered = async ({ id, abilities }) => {
      const { result } = await made(roll({ kind: 'save', key: abilities[0], prompt: id }, 15))
      return [result.status, result.reason, speakerOf(result)]
    }
    const asHerself = await checked(elowen, { token: elowenForest })
    assert.equal((await made(transform(wolfId))).result.status, 'done')
    const shaped = formOf()
    assert.deepEqual(await answered(asHerself), ['done', null, shaped.id], 'a concentration check asked of herself, answered as the Wolf')
    const asWolf = await checked(shaped, { tokenless: true })
    assert.equal((await made(revert())).result.status, 'done')
    assert.deepEqual(await answered(asWolf), ['done', null, 'elowen'], 'a concentration check asked of the Wolf, answered as herself')
  }
  // As it was: her hit points and uses, the campaign's switches, chat and the fight.
  await reset()
  await campaignAs({ rolls: false, attacks: false, prompts: false, transfers: false, effects: false, dishes: false })
  for (const key of ['chatEvents', 'chatScope', 'combatEvents']) settings.delete(key)
  game.combat = null
}
ok(`the seat while shaped: a skill and a save rolled on the form, its card hers under Connected; since 0.42.0 Bless on the form listed on her seat's sheet, the form's, its d4 taken by a save typed on the form; the Bite on the form's item; initiative its combatant's; End Turn on its turn done; a familiar her form summoned hers; a dnd5e save card at the form asked of Elowen (<card>-elowen), answered from her seat, the save the form's, closed and gone from the open list; the form's concentration card answered the same${MIDI ? "; Midi-QOL's save asked of the form reaches the app as Elowen's, is answered, and rolled on the form" : ''}; a favorite, since 0.47.0 her favorites put in order, an effect, a move to and from her and a removal "shaped"; End concentration ends both copies and what they kept up; charges and an activity's use spent on the form's copies, her sheet first; a dish's card spoken by Elowen, her id the cook's; to an app that takes no Wild Shape, a skill on her own actor, End concentration on both copies, a spend on her own item, her initiative the form's combatant's and a card's save at the form rolled on it; since 0.65.0 a card's save asked in one shape and answered in the other, on the shape she has, spoken by the token the card names; Heroic Inspiration used on the form's copy${MIDI ? '' : "; the form's concentration ended in Foundry closes its card's prompt, her own copy alone leaves it open; a card through her token answered by the form stays answered after the return; since 0.65.0 a concentration check asked in one shape is answered in the other"}; a fight with only the Wolf's combatant stays the campaign's through the 0 hit points ending, the combatant hers, as do fights whose combatant's token names the deleted form or that has none, that combatant with no token hers with her hit points and its turn hers to end, and one whose form is deleted by hand; the form's card with no token stays hers after the return, updated and deleted`)

/* -------------------------------------------- */
/*  17. Manage Campaigns and the settings row   */
/* -------------------------------------------- */

const label = 'Allow Players to use Wild Shape from the app'
let win = await openSettings()
await view(win, 'campaign', { campaignId: 'camp-a', tab: 'actions' })
assert.equal(settingRow(win, 'wildShape').querySelector('label[for="sending-stone-wild-shape"]').textContent.trim(), label)
// Changed on purpose (module 0.62.0, item 194): in one box with companions and summons, its compendiums
// right under it.
assert.equal(settingRow(win, 'wildShape').closest('fieldset').querySelector('legend').textContent.trim(), 'Companions, summons and Wild Shape')
assert.equal(settingRow(win, 'wildShape').nextElementSibling, settingRow(win, 'wildShapePacks'))
assert.equal(settingRow(win, 'wildShapePacks').querySelector('#sending-stone-wild-shape-packs').textContent.trim(), 'Beasts come from')
assert.equal(find(win, '[name="campaign.wildShape"]').checked, true, 'ticked, as saved')
const boxes = () => [...settingRow(win, 'wildShapePacks').querySelectorAll('.sending-stone-packs input[type="checkbox"]')].map(box => [box.name, box.checked])
assert.deepEqual(boxes(), [
  ['campaign.wildShapePacks.dnd5e.actors24', true], ['campaign.wildShapePacks.dnd5e.monsters', false], ['campaign.wildShapePacks.world.secret-beasts', false],
], "the world's Actor compendiums, the system's first, the 2024 Actors ticked by default")
const group = settingRow(win, 'wildShapePacks').querySelector('.sending-stone-packs')
assert.deepEqual([group.getAttribute('role'), group.getAttribute('aria-labelledby')], ['group', 'sending-stone-wild-shape-packs'])
assert.deepEqual(warningsOf(win, 'wildShape'), [], 'no warning: the app takes Wild Shape')
tick(win, 'campaign.wildShapePacks.world.secret-beasts')
await save(win)
assert.deepEqual(settings.get('campaigns')[0].wildShapePacks, ['dnd5e.actors24', 'world.secret-beasts'], "saved by prefix, a pack id's dots kept")
win = await openSettings()
await view(win, 'campaign', { campaignId: 'camp-a', tab: 'actions' })
tick(win, 'campaign.wildShape', false)
tick(win, 'campaign.wildShapePacks.world.secret-beasts', false)
await save(win)
assert.deepEqual([settings.get('campaigns')[0].wildShape, settings.get('campaigns')[0].wildShapePacks], [false, ['dnd5e.actors24']], 'saved off, the pack unticked')
// Since module 0.58.0 (item 130), U28: Summoning's Summoned creatures come from (since 0.59.0, Summoned
// and transformed creatures come from), a box for each of the world's Actor compendiums, the system's
// first, dnd5e's Monsters (SRD) and Actors ticked by default, a campaign saved before having none;
// saved by its own prefix, the Beasts' as they were; a pack it names that isn't an Actor compendium,
// so shown no box, kept where it was.
{
  const summoning = () => settingRow(win, 'summonPacks')
  const summonBoxes = () => [...summoning().querySelectorAll('.sending-stone-packs input[type="checkbox"]')].map(box => [box.name, box.checked])
  win = await openSettings()
  await view(win, 'campaign', { campaignId: 'camp-a', tab: 'actions' })
  // Changed on purpose (module 0.59.0, item 132): the setting names a transformation's creatures too.
  assert.equal(summoning().querySelector('#sending-stone-summon-packs').textContent.trim(), 'Summoned and transformed creatures come from')
  assert.equal(summoning().querySelector('.hint').textContent.trim(), words['SENDINGSTONE.Config.Actions.SummonPacksHint'])
  assert.deepEqual(summonBoxes(), [
    ['campaign.summonPacks.dnd5e.actors24', true], ['campaign.summonPacks.dnd5e.monsters', true], ['campaign.summonPacks.world.secret-beasts', false],
  ], "the world's Actor compendiums, the system's first, Monsters (SRD) and Actors ticked by default")
  const summonGroup = summoning().querySelector('.sending-stone-packs')
  assert.deepEqual([summonGroup.getAttribute('role'), summonGroup.getAttribute('aria-labelledby')], ['group', 'sending-stone-summon-packs'])
  tick(win, 'campaign.summonPacks.dnd5e.monsters', false)
  tick(win, 'campaign.summonPacks.world.secret-beasts')
  await save(win)
  assert.deepEqual([settings.get('campaigns')[0].summonPacks, settings.get('campaigns')[0].wildShapePacks], [['dnd5e.actors24', 'world.secret-beasts'], ['dnd5e.actors24']],
    "saved by its own prefix, a pack id's dots kept, the Beasts' as they were")
  packs.set('world.scrolls', { collection: 'world.scrolls', documentName: 'Item', title: 'Scrolls', metadata: { packageType: 'world', packageName: 'world' } })
  settings.set('campaigns', settings.get('campaigns').map((campaign, i) => (i ? campaign : { ...campaign, summonPacks: ['world.scrolls', 'dnd5e.actors24'] })))
  win = await openSettings()
  await view(win, 'campaign', { campaignId: 'camp-a', tab: 'actions' })
  assert.deepEqual(summonBoxes().map(([name]) => name).includes('campaign.summonPacks.world.scrolls'), false, 'no box for an Item compendium')
  tick(win, 'campaign.summonPacks.dnd5e.monsters')
  await save(win)
  assert.deepEqual(settings.get('campaigns')[0].summonPacks, ['world.scrolls', 'dnd5e.actors24', 'dnd5e.monsters'], 'the pack shown no box kept, first, as it was')
  packs.delete('world.scrolls')
  settings.set('campaigns', settings.get('campaigns').map((campaign, i) => {
    if (i) return campaign
    const { summonPacks, ...rest } = campaign
    return rest
  }))
  ok('U28 (module 0.58.0): Summoned and transformed creatures come from, every Actor compendium a box, Monsters (SRD) and Actors ticked by default; saved by its own prefix, the Beasts\' untouched; a pack it names with no box kept')
}
win = await openSettings()
await view(win, 'campaign', { campaignId: 'camp-a', tab: 'actions' })
assert.equal(find(win, '[name="campaign.wildShape"]').checked, false)
tick(win, 'campaign.wildShape')
await save(win)
assert.equal(settings.get('campaigns')[0].wildShape, true, 'saved on')
await until(() => helloOf().features.wildShape.enabled, 'the hello after the save')
// An app with commands that doesn't take Wild Shape: Manage Campaigns says so; then one that does.
app.features.set('camp-a', { commands: true })
await hello()
win = await openSettings()
await view(win, 'campaign', { campaignId: 'camp-a', tab: 'actions' })
assert.deepEqual(warningsOf(win, 'wildShape'), [words['SENDINGSTONE.Config.Actions.WildShapeApp']])
await win.close()
app.features.delete('camp-a')
await hello()
win = await openSettings()
await view(win, 'campaign', { campaignId: 'camp-a', tab: 'actions' })
assert.deepEqual(warningsOf(win, 'wildShape'), [], 'none once it says wildShape: 1')
await win.close()
game.system.id = 'pf2e'
win = await openSettings()
await view(win, 'campaign', { campaignId: 'camp-a', tab: 'actions' })
assert.ok(warningsOf(win, 'wildShape').includes('Not available in this game: it needs the D&D Fifth Edition system.'), 'under another system')
await win.close()
game.system.id = 'dnd5e'
const rowsOf = () => helloOf().settings.sections.find(section => section.id === 'campaign').rows
await hello()
// Changed on purpose (module 0.44.0, the v0.44 plan's item 4): the hit points switch's row, after Wild Shape's.
// Changed on purpose (module 0.50.0, item 58): the rows of other creatures' health and their hit points, after companions' initiative.
assert.deepEqual(rowsOf().map(each => each.id), ['rolls', 'attacks', 'prompts', 'manualDice', 'transfers', 'dishes', 'effects', 'wildShape', 'hitPoints', 'coins', 'coinChange', 'companionInitiative', 'health', 'healthHitPoints', 'groups'])
assert.deepEqual(rowsOf().find(each => each.id === 'wildShape'), { id: 'wildShape', label, value: true, text: 'On' })
game.system.id = 'pf2e'
await hello()
assert.deepEqual(rowsOf().find(each => each.id === 'wildShape'), { id: 'wildShape', label, value: true, text: 'On', note: 'it needs the D&D Fifth Edition system.' })
game.system.id = 'dnd5e'
await hello()
// A form is no candidate character.
await made(transform(wolfId))
assert.ok(formOf() && !candidateActors().includes(formOf()), 'a form is never offered as a character')
assert.ok(candidateActors().includes(elowen))
assert.equal(campaignCharacterId(formOf(), campaign()), 'elowen', "a form stands for its character")
assert.equal((await made(revert())).result.status, 'done')
ok("Manage Campaigns: the Wild Shape switch, the user's words, with the compendiums its Beasts come from right under it, ticked and saved either way; the packs' boxes for every Actor compendium, the 2024 Actors ticked by default, saved by prefix so a pack id's dots survive; WildShapeApp with an app that has commands but no wildShape, none once it says wildShape: 1; Not available under another system; the settings row after effects, with its note; a form is no candidate character")

/* -------------------------------------------- */
/*  19. Midi-QOL's Bonus Actions (0.41.0)       */
/* -------------------------------------------- */

// Round 0.41.0 §8.2.1: where Midi-QOL makes uses and enforces Bonus Actions, a change and a return
// are refused once one is used in a fight, and mark one used: on the form, or on her once back.
{
  // Since module 0.53.0 it imports constants.mjs alone, for the module's id in a failure's words.
  const leaf = readFileSync(`${MODULE}/scripts/midi-economy.mjs`, 'utf8')
  const imports = leaf.split('\n').filter(line => /^\s*import\b/.test(line))
  assert.ok(imports.every(line => line === 'import { MODULE_ID } from "./constants.mjs";') && !/\bimport\s*\(/.test(leaf), 'midi-economy.mjs imports only constants.mjs')
  const uses = await import(`${MODULE}/scripts/command-uses.mjs`)
  assert.equal(typeof uses.midiActivities, 'function', 'command-uses.mjs still exports midiActivities')
  ok('the economy is a leaf but for constants.mjs: midi-economy.mjs imports only that, and command-uses.mjs still exports midiActivities')
}
if (MIDI) {
  const { midi } = await import('./midi-fake.mjs')
  const viewed = game.combat
  game.combat = fight
  await reset()
  assert.equal(formOf(), undefined, 'herself to begin with')
  const blackBearId = profileId('Black Bear')
  const used = (...ids) => { midi.usedBonus.clear(); for (const id of ids) midi.usedBonus.add(id) }
  const marks = () => [...midi.bonusMarks]
  const back = async () => {
    used()
    if (formOf()) assert.equal((await made(revert())).result.status, 'done', 'back to herself')
    used()
    await reset()
  }
  // Since module 0.53.0: `fn` run while her combatant reads her own actor, not her token's, as core's
  // Combatant#actor would with no token of hers to follow, so that only her own actor finds the fight.
  const herOwn = async fn => {
    const cb = fight.combatants.get('cbElowen')
    const follows = Object.getOwnPropertyDescriptor(cb, 'actor')
    Object.defineProperty(cb, 'actor', { configurable: true, enumerable: true, get: () => elowen })
    try {
      return await fn()
    } finally {
      Object.defineProperty(cb, 'actor', follows)
    }
  }
  // 1. Enforced for all, her Bonus Action used: refused, nothing written.
  midi.settings.enforceBonusActions = 'all'
  used('elowen')
  let writes = 0
  const counting = Hooks.on('updateItem', item => { if (item.actor?.id === 'elowen') writes++ })
  let shape = await made(transform(wolfId))
  Hooks.off('updateItem', counting)
  assert.deepEqual(refusal(shape), ['failed', 'bonus-action', null], 'her Bonus Action used: refused')
  assert.deepEqual([formOf(), shapeItem().system.uses.spent, elowenHall.actorId, elowenForest.actorId, writes], [undefined, 0, 'elowen', 'elowen', 0],
    'no form, no use spent, her tokens hers, no item written')
  // 2. Unused: changed, the Bonus Action marked on the form, never on her.
  used()
  let from = marks().length
  shape = await made(transform(wolfId))
  const wolf = formOf()
  assert.equal(shape.result.status, 'done', JSON.stringify(shape.result))
  assert.deepEqual(marks().slice(from), [wolf.id], "marked once, on the form, never 'elowen'")
  // 3. Returning in the same turn, the form's Bonus Action used: refused, still a Wolf.
  shape = await made(revert())
  assert.deepEqual([refusal(shape), formOf()?.id], [['failed', 'bonus-action', null], wolf.id], 'Return refused, still a Wolf')
  // 4. At her next turn: returned, marked on her once back.
  used()
  from = marks().length
  shape = await made(revert())
  assert.deepEqual([shape.result.status, formOf(), marks().slice(from)], ['done', undefined, ['elowen']], 'returned, marked on her')
  ok("Midi-QOL's Enforce bonus actions \"all\" in a fight: her Bonus Action used, a change refused \"bonus-action\" with nothing written (no form, no use spent, her tokens hers, no item update); unused, the change made and marked once, on the form; a Return in the same turn refused, the Wolf kept; at her next turn returned and marked on her")

  // 5. "displayOnly": never refused, the form marked once.
  await reset()
  midi.settings.enforceBonusActions = 'displayOnly'
  used('elowen')
  from = marks().length
  shape = await made(transform(wolfId))
  assert.deepEqual([shape.result.status, marks().slice(from)], ['done', [formOf().id]], 'displayOnly: changed, the form marked once')
  await back()
  // 6. "character": enforced for her; "npc": neither refused nor marked.
  midi.settings.enforceBonusActions = 'character'
  used('elowen')
  assert.deepEqual(refusal(await made(transform(wolfId))), ['failed', 'bonus-action', null], '"character": enforced for her')
  midi.settings.enforceBonusActions = 'npc'
  from = marks().length
  shape = await made(transform(wolfId))
  assert.deepEqual([shape.result.status, marks().slice(from)], ['done', []], '"npc": neither refused nor marked')
  await back()
  // 7. Out of a fight: neither checked nor marked. Since module 0.53.0 a fight begun counts though
  // the Gamemaster hasn't it up (7b): out of every fight, it hasn't begun.
  midi.settings.enforceBonusActions = 'all'
  game.combat = null
  const roundWas = fight.round
  fight.round = 0
  used('elowen')
  from = marks().length
  shape = await made(transform(wolfId))
  assert.deepEqual([shape.result.status, marks().slice(from)], ['done', []], 'out of a fight: neither')
  shape = await made(revert())
  assert.deepEqual([shape.result.status, marks().slice(from)], ['done', []], 'nor its return')
  fight.round = roundWas
  game.combat = fight
  await reset()
  ok('"displayOnly": never refused, the form marked once; "character" enforced for her; "npc" neither refused nor marked; out of a fight, neither checked nor marked, a change or a return')

  // 7b. Since module 0.53.0, a fight begun and its scene's chosen one, which the Gamemaster hasn't up:
  // a change checked and marked there as in the encounter up, and the module's mark on the form taken
  // off as her next turn there begins.
  game.combat = null
  used('elowen')
  assert.deepEqual(refusal(await made(transform(wolfId))), ['failed', 'bonus-action', null], 'none up, the fight begun: her Bonus Action used, refused')
  used()
  from = marks().length
  shape = await made(transform(wolfId))
  const away = formOf()
  assert.deepEqual([shape.result.status, marks().slice(from)], ['done', [away.id]], 'unused: changed, marked once, on the form')
  const removals = midi.bonusRemovals.length
  await fight.setTurn(fight.round + 1, fight.turns.findIndex(cb => cb.id === 'cbElowen'))
  assert.deepEqual([midi.bonusRemovals.slice(removals), midi.usedBonus.has(away.id)], [[away.id], false], 'taken off as her next turn there begins')
  // Her return there too, with none up: refused while the form's Bonus Action is used; unused, made and
  // marked on her, and the module's mark on her taken off as her next turn there begins.
  used(away.id)
  assert.deepEqual([refusal(await made(revert())), formOf()?.id], [['failed', 'bonus-action', null], away.id], "none up, the form's Bonus Action used: its return refused")
  used()
  from = marks().length
  shape = await made(revert())
  assert.deepEqual([shape.result.status, formOf(), marks().slice(from)], ['done', undefined, ['elowen']], 'none up: returned, marked on her')
  const herRemovals = midi.bonusRemovals.length
  await fight.setTurn(fight.round + 1, fight.turns.findIndex(cb => cb.id === 'cbElowen'))
  assert.deepEqual([midi.bonusRemovals.slice(herRemovals), midi.usedBonus.has('elowen')], [['elowen'], false], 'her mark taken off as her next turn there begins')
  game.combat = fight
  await back()
  ok("since module 0.53.0, the fight begun and chosen while the Gamemaster has none up: a change refused bonus-action with her Bonus Action used, unused made and marked once on the form by the module, the mark taken off as her next turn there begins; her return there refused with the form's used, unused made and marked on her, that mark taken off as her next turn begins")

  // 8. A change while shaped: the Wolf's Bonus Action used, refused, the Wolf kept and no use spent;
  // at its next turn the Black Bear, one Bonus Action and one mark, on the new form.
  used()
  shape = await made(transform(wolfId))
  const wolf2 = formOf()
  assert.equal(shape.result.status, 'done')
  const spentThen = shapeItem().system.uses.spent
  shape = await made(transform(blackBearId))
  assert.deepEqual([refusal(shape), formOf()?.id, shapeItem().system.uses.spent], [['failed', 'bonus-action', null], wolf2.id, spentThen], 'the Wolf marked: refused, kept, no use spent')
  used()
  from = marks().length
  shape = await made(transform(blackBearId))
  const bear = formOf()
  assert.deepEqual([shape.result.status, bear?.name, marks().slice(from)], ['done', 'Elowen (Black Bear)', [bear.id]], 'one mark, on the new form')
  await back()
  // 9. "none": no refusal, no mark.
  midi.settings.enforceBonusActions = 'none'
  used('elowen')
  from = marks().length
  shape = await made(transform(wolfId))
  assert.deepEqual([shape.result.status, marks().slice(from)], ['done', []], '"none": neither')
  await back()
  // 10. No uses left and her Bonus Action used: "consume", the use's check first.
  midi.settings.enforceBonusActions = 'all'
  await shapeItem().update({ 'system.uses.spent': shapeItem().system.uses.max })
  used('elowen')
  assert.deepEqual(refusal(await made(transform(wolfId))), ['failed', 'consume', null], 'no uses left: consume, not bonus-action')
  await reset()
  ok('a change while shaped: the Wolf\'s Bonus Action used, refused, the Wolf kept and no use spent; next turn the Black Bear, one mark, on the new form; "none" neither; no uses left "consume" before "bonus-action"')

  // 11. Core matching a combatant by the actor it stored (her own), not its token's (the form's):
  // a change while shaped still checked, her own actor in the fight.
  port.faults.storedActorId = true
  used()
  shape = await made(transform(wolfId))
  assert.equal(shape.result.status, 'done')
  assert.deepEqual([formOf().inCombat, elowen.inCombat], [false, true], "the form not in the fight by core's reading, she is")
  shape = await made(transform(blackBearId))
  assert.deepEqual([refusal(shape), formOf()?.name], [['failed', 'bonus-action', null], 'Elowen (Wolf)'], 'still checked, by her own actor in the fight')
  // Since module 0.53.0, her combatant reading her own actor too, not her token's: only her own actor
  // finds the fight, and the change while shaped is checked by it all the same.
  shape = await herOwn(() => made(transform(blackBearId)))
  assert.deepEqual([refusal(shape), formOf()?.name], [['failed', 'bonus-action', null], 'Elowen (Wolf)'], 'her combatant reading her own actor: still checked, by her')
  port.faults.storedActorId = false
  await back()
  // 12. Midi not making uses (ReplaceDefaultActivities off): neither checked nor marked.
  settings.set('ReplaceDefaultActivities', false)
  used('elowen')
  from = marks().length
  shape = await made(transform(wolfId))
  assert.deepEqual([shape.result.status, marks().slice(from)], ['done', []], "Midi's activities off: neither")
  settings.delete('ReplaceDefaultActivities')
  await back()
  ok("core matching a combatant by its stored actor: a change while shaped still checked, by her own actor in the fight, and since module 0.53.0 so where her combatant reads her own actor too; Midi-QOL not making uses: neither checked nor marked")

  // 11b. Since module 0.53.0, core matching a combatant by the actor it stored (her own), and Midi
  // reading her turn by it: the form's Bite from the app is checked by her own combatant, so on her
  // turn it's no opportunity attack, and on another's it is.
  {
    const { combatant } = await import('./stub.mjs')
    const cbFoe = combatant(fight, 'cbFoe', thorin, { initiative: 99 })
    const byActor = fight.getCombatantsByActor
    const was = { aoo: midi.settings.recordAOO, reactions: midi.settings.enforceReactions, turn: fight.turn }
    port.faults.storedActorId = true
    fight.getCombatantsByActor = actor => [...fight.combatants.values()].filter(cb => cb.actorId === actor.id)
    Object.assign(midi.settings, { recordAOO: 'all', enforceReactions: 'all' })
    await campaignAs({ rolls: true, attacks: true })
    try {
      used()
      assert.equal((await made(transform(wolfId))).result.status, 'done')
      const shaped = formOf()
      const bite = [...shaped.items].find(item => item.name === 'Bite')
      const biting = [...bite.system.activities].find(activity => activity.type === 'attack')
      assert.equal(typeof biting.setupTargets, 'function', "the form's Bite one of Midi's activities")
      const bitten = () => made({ id: `seat-${++ids}`, actorId: 'elowen', kind: 'attack', item: bite.id, activity: biting.id, mode: 0, explicit: false, extras: [], dice: [{ faces: 20, results: [15] }] })
      const reactionMarks = () => [...midi.reactionMarks]
      // Her turn, the form's reaction used: no opportunity attack, made, nothing marked.
      fight.turn = fight.turns.findIndex(cb => cb.id === 'cbElowen')
      midi.usedReaction.clear()
      midi.usedReaction.add(shaped.id)
      let reactionsFrom = reactionMarks().length
      let bit = await bitten()
      assert.deepEqual([bit.result.status, reactionMarks().slice(reactionsFrom)], ['done', []], `her turn: made, nothing marked (${JSON.stringify(bit.result)})`)
      // The foe's turn, the form's reaction used: an opportunity attack, refused.
      fight.turn = fight.turns.findIndex(cb => cb.id === 'cbFoe')
      assert.deepEqual(refusal(await bitten()), ['failed', 'reaction', null], "the foe's turn, its reaction used: refused")
      // The foe's turn, unused: made, and the form's reaction marked once.
      midi.usedReaction.clear()
      reactionsFrom = reactionMarks().length
      bit = await bitten()
      assert.deepEqual([bit.result.status, reactionMarks().slice(reactionsFrom)], ['done', [shaped.id]], `the foe's turn, unused: made, marked once on the form (${JSON.stringify(bit.result)})`)
      // Her combatant reading her own actor too: only her own actor finds the fight, and the Bite on
      // the foe's turn, the form's reaction used, is still refused.
      assert.deepEqual(refusal(await herOwn(bitten)), ['failed', 'reaction', null], "her combatant reading her own actor, the foe's turn, its reaction used: refused")
    } finally {
      midi.usedReaction.clear()
      port.faults.storedActorId = false
      fight.getCombatantsByActor = byActor
      fight.combatants.delete(cbFoe.id)
      fight.turn = was.turn
      Object.assign(midi.settings, { recordAOO: was.aoo, enforceReactions: was.reactions })
    }
    await back()
    await campaignAs({ rolls: false, attacks: false })
    ok("since module 0.53.0, core matching combatants by the actor they stored: the form's Bite from the app on her own turn no opportunity attack, made, nothing marked; on the foe's turn, its reaction used, refused reaction; unused, made and marked once on the form; her combatant reading her own actor, refused all the same")
  }

  // 13. Midi with no marker effect (enforcement turned on without a reload): done, nothing marked.
  midi.noMarker = true
  used()
  from = marks().length
  shape = await made(transform(wolfId))
  assert.deepEqual([shape.result.status, marks().slice(from), midi.usedBonus.size], ['done', [], 0], 'no marker: done, nothing marked')
  midi.noMarker = false
  await back()
  // 14. Midi throwing as it marks: done, the form made, the failure logged.
  const errors = []
  const logged = console.error
  console.error = (...args) => errors.push(args.map(String).join(' '))
  const setter = MidiQOL.setBonusActionUsed
  MidiQOL.setBonusActionUsed = async () => { throw new Error('Midi broke') }
  shape = await made(transform(wolfId))
  MidiQOL.setBonusActionUsed = setter
  console.error = logged
  assert.deepEqual([shape.result.status, formOf()?.name], ['done', 'Elowen (Wolf)'], 'done, the form made')
  assert.ok(errors.some(line => line.includes("Could not mark Elowen's Bonus Action for Midi-QOL")), 'the failure logged')
  await back()
  // A change that fails once checked (transformInto throwing): refunded, nothing marked.
  used()
  from = marks().length
  port.faults.throwOnTransform = true
  shape = await made(transform(wolfId))
  assert.deepEqual([refusal(shape)[1], formOf(), shapeItem().system.uses.spent, marks().slice(from)], ['error', undefined, 0, []], 'refunded, nothing marked')
  midi.settings.enforceBonusActions = 'none'
  used()
  game.combat = viewed
  ok('Midi-QOL with no marker effect: done, nothing marked; Midi throwing as it marks: done, the form made, the failure logged; a change that fails once checked: refunded, nothing marked')

  // Damage on its own from the form, with consume (round 0.41.0 §2.5.3.2, §2.6.6): a Bonus Action of
  // the form's is checked and marked on the form, where Midi keeps it, never on Elowen, even where core
  // finds only Elowen's own actor in the fight, by the id the form's combatant stores.
  const activity5e = await import('./activity5e.mjs')
  const documents = globalThis.dnd5e.documents
  globalThis.dnd5e.documents = { activity: { AttackActivity: activity5e.AttackActivity, SaveActivity: activity5e.SaveActivity, DamageActivity: activity5e.DamageActivity, HealActivity: activity5e.HealActivity } }
  await campaignAs({ rolls: true, attacks: true })
  game.combat = fight
  midi.settings.enforceBonusActions = 'all'
  port.faults.storedActorId = true
  used()
  shape = await made(transform(wolfId))
  assert.equal(shape.result.status, 'done', JSON.stringify(shape.result))
  const shaped = formOf()
  assert.deepEqual([shaped.inCombat, elowen.inCombat], [false, true], "the form not in the fight by core's reading, Elowen is")
  const bite = [...shaped.items].find(item => item.name === 'Bite')
  const biting = [...bite.system.activities].find(activity => activity.type === 'attack')
  biting.activation = { type: 'bonus', value: 1 }
  const alone = () => ({ id: `alone-${++ids}`, actorId: 'elowen', kind: 'itemDamage', item: bite.id, activity: biting.id, consume: true, mode: 0, explicit: false, extras: [], dice: [{ faces: 6, results: [3] }] })
  used(shaped.id)
  assert.deepEqual(refusal(await made(alone())), ['failed', 'bonus-action', null], "the form's Bonus Action used: refused")
  used('elowen')
  from = marks().length
  shape = await made(alone())
  assert.deepEqual([shape.result.status, marks().slice(from)], ['done', [shaped.id]], "only Elowen's own used: rolled, marked once, on the form")
  // Since module 0.53.0, her combatant reading her own actor too: only her own actor finds the fight,
  // and the form's Bonus Action, now used, still refuses it. (The Bite's activity is made again as its
  // item is written: a Bonus Action again.)
  ;[...shaped.items.get(bite.id).system.activities].find(activity => activity.type === 'attack').activation = { type: 'bonus', value: 1 }
  assert.deepEqual(refusal(await herOwn(() => made(alone()))), ['failed', 'bonus-action', null], "her combatant reading her own actor, the form's Bonus Action used: refused")
  port.faults.storedActorId = false
  await back()
  midi.settings.enforceBonusActions = 'none'
  if (documents === undefined) delete globalThis.dnd5e.documents
  else globalThis.dnd5e.documents = documents
  await campaignAs({ rolls: false, attacks: false })
  game.combat = viewed
  ok("damage on its own from the form, a Bonus Action with consume, under Enforce bonus actions \"all\" and core matching the form's combatant by Elowen's stored id: refused \"bonus-action\" while the form's is used; with only Elowen's own used, rolled and marked once, on the form; since module 0.53.0, her combatant reading her own actor, refused all the same")
} else {
  // 15. Without Midi-QOL: changed and returned in a fight as before, nothing asked of it.
  const viewed = game.combat
  game.combat = fight
  await reset()
  assert.equal(globalThis.MidiQOL, undefined, 'no Midi-QOL')
  assert.equal((await made(transform(wolfId))).result.status, 'done')
  assert.equal((await made(revert())).result.status, 'done')
  game.combat = viewed
  ok('without Midi-QOL: a change and a return in a fight as before')
}

/* ------------------------------------------ */
/*  18. A token's level, a condition effect   */
/* ------------------------------------------ */
{
  const learned = await made(learn(uuidOf('Wolf')))
  assert.equal(learned.result.status, 'done')
  const wolf6Id = profilesOf()[0]._id
  const tokenMark6 = port.tokenWrites.length
  const changed6 = await made(transform(wolf6Id))
  const wolf6 = formOf()
  assert.deepEqual([changed6.result.status, wolf6?.name, elowenHall.actorId, elowenForest.actorId], ['done', 'Elowen (Wolf)', wolf6.id, wolf6.id], 'transformed, both tokens switched')
  assert.ok(port.tokenWrites.slice(tokenMark6).every(each => each.updates.every(update => update.level === 2)), "each token's level kept in the switch")
  assert.deepEqual([elowenHall.level, elowenForest.level], [2, 2])
  untypedAbilityCase()
  await wolf6.toggleStatusEffect('prone', { active: true })
  const prone6 = wolf6.effects.find(effect => effect.statuses.has('prone'))
  assert.equal(prone6.type, 'condition', "dnd5e 6's Prone, a condition effect")
  // While she is the Wolf, the Hall's token, on the scene not viewed, moved to another level and hidden.
  assert.ok(!('level' in elowenHall.flags.dnd5e.previousTokenData) && !('hidden' in elowenHall.flags.dnd5e.previousTokenData), "where it stands not kept at the change, as dnd5e 6's")
  // Module 0.47.0: her favorites put in order while she is the Wolf, "shaped" under dnd5e 6.0.5 too.
  const { withFavorites } = await import('./favorites-core.mjs')
  withFavorites(elowen, { favorites: [{ type: 'item', id: '.Item.elowenStaff00000', sort: 1 }] })
  const staffOnly = [{ type: 'item', id: 'elowenStaff00000' }]
  const ordered6 = await made({ id: `seat-${++ids}`, actorId: 'elowen', kind: 'favorite', favorite: { op: 'order', order: staffOnly, was: staffOnly }, mode: 0, explicit: false, extras: [], dice: [] })
  assert.deepEqual([refusal(ordered6), elowen.system.favorites.map(f => f.sort)], [['failed', 'shaped', null], [1]], 'her favorites put in order: "shaped", nothing written')
  Object.assign(elowenHall, { level: 3, hidden: true })
  const reverted6 = await made(revert())
  assert.deepEqual([reverted6.result.status, formOf(), elowenHall.actorId, elowenForest.actorId], ['done', undefined, 'elowen', 'elowen'], 'returned, her tokens hers')
  assert.deepEqual([elowenHall.level, elowenHall.hidden, elowenForest.level], [3, true, 2], 'each level kept as it is now, the Hall\'s hidden still')
  const prones = elowen.effects.filter(effect => effect.statuses.has('prone'))
  assert.deepEqual([prones.length, prones[0]?.type, prones[0]?.id], [1, 'condition', dnd5e.utils.staticID('dnd5eprone')], 'the type "condition" Prone carried back, one effect')
  assert.deepEqual(lastSheet().form, undefined)
}
ok('transform and return as cases 7 and 11, each token keeping its level, and on the return the level and visibility it has then; a type "condition" Prone gained in form carried back as one condition effect; since 0.47.0 her favorites put in order while shaped "shaped"')
process.exit(0)
