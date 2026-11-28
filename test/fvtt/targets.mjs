// Whom a spell from the app is used at, under Midi-QOL, where Midi would target an area around its
// user itself, and how many a spell takes at the slot it's cast with (module 0.55.0, items 115 and
// 114). The real module; dnd5e 5.3.3's real dice classes, or 6.0.5's with DND5E6=1; dnd5e's actors,
// items and activities ported (actor5e.mjs, activity5e.mjs); with MIDI=1, midi-fake.mjs's workflow,
// taught Midi's area around its user as the pinned source has it; a stand-in Foundry core and app.
// Run with --import ./unref-timers.mjs --import ./dnd5e-register.mjs, and SLIM_CHECK=1 (every full
// sheet posted slims and expands back).
//
// Item 114, every run: dnd5e's own Bless, the 2014 spell's `@item.level + 2` and the 2024 spell's
// `2 + @item.level`, its count on the spell and its activity not overriding it, copied field for
// field from dnd5e's packs (5.3.3's and 6.0.5's packs/_source/spells/1st-level/bless.yml and
// spells24/1st-level/bless.yml, which agree on these fields): how many it takes, and one more for
// each level higher, sent; four taken at a 2nd-level slot and a fifth refused; a Bless counting a
// plain "3" taking no more. The 6.0.5 runs reuse activity5e.mjs's port of 5.3.3's preparation
// (base-activity.mjs:829-839): they pin the port twice, not dnd5e 6's own.
//
// Areas, MIDI=1, midi-fake.mjs taught Midi's area around its user: a ranged sphere and a Self cone
// keep the picks. X=1: a Self radius and a sphere through dnd5e alone, the card naming the picks.
import assert from 'node:assert/strict'
import { settings, user, actors, combat, combatant } from './stub.mjs'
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
// The module's long waits, shortened a hundredfold.
const realSetTimeout = globalThis.setTimeout
globalThis.setTimeout = (fn, ms = 0, ...args) => realSetTimeout(fn, ms >= 1000 ? ms / 100 : ms, ...args)
globalThis.document = { hidden: false }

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
  damageTypes: { fire: { label: 'Fire' }, thunder: { label: 'Thunder' }, radiant: { label: 'Radiant' } },
  healingTypes: { healing: { label: 'Healing' } },
}
settings.set('messageMode', 'public')
settings.set('criticalDamageModifiers', false)
settings.set('criticalDamageMaxDice', false)
settings.set('attackRollVisibility', 'hideAC')
// Core's Localization#format and dnd5e 6's _loc, which its rolls' messages are labelled by.
game.i18n.format = function (key, data = {}) {
  return this.localize(key).replace(/\{(\w+)\}/g, (match, name) => ((name in data) ? String(data[name]) : match))
}
globalThis._loc ??= (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key))

const { Actor5e } = await import('./actor5e.mjs')
const { AttackActivity, SaveActivity, DamageActivity, HealActivity, equip, screen } = await import('./activity5e.mjs')
const { midi, placeables, installMidi } = await import('./midi-fake.mjs')
globalThis.dnd5e = {
  settings: { rulesVersion: 'modern' },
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

// ---- The world ----
const users = game.users
users.activeGM = user('gm', 'Gamemaster', true)
users.get('gm').targets = new Set()
const alice = user('alice', 'Alice')
const bob = user('bob', 'Bob')
if (MIDI) installMidi()

const add = actor => { actors.set(actor.id, actor); return actor }
const spell = (id, name, level, activity, system = {}) => ({
  id, name, type: 'spell', system: { level, method: 'spell', properties: [], ...system }, activities: [activity],
})
const d6 = (number, type) => [{ number, denomination: 6, types: [type] }]
// dnd5e's Bless, each field the module reads copied from its packs' bless.yml: the spell's own
// target, its count a formula of the level it's cast at, and its one utility activity, its id
// dnd5e's, overriding none of it. The 2014 spell's activity stores the name "Cast"; the 2024
// spell's stores none.
const bless = (id, count, activityName) => ({
  id, name: 'Bless', type: 'spell',
  system: {
    level: 1, method: 'spell', properties: ['vocal', 'somatic', 'material', 'concentration'],
    activation: { type: 'action', value: null, condition: '' },
    duration: { value: '1', units: 'minute' },
    target: { affects: { type: 'creature', count, choice: false, special: '' }, template: { units: '', contiguous: false, type: '' } },
    range: { value: '30', units: 'ft', special: '' },
  },
  activities: [{ id: 'dnd5eactivity000', name: activityName, type: 'utility', duration: { override: false }, effects: ['Blessed'] }],
})

// Lyra, Alice's bard: charisma +3, slots to the 3rd.
const lyra = add(new Actor5e({ id: 'lyra', name: 'Lyra', owners: ['alice'], mods: { cha: 3, dex: 2 }, hp: { value: 20, max: 20, temp: 0 } }))
alice.character = lyra
equip(lyra, {
  spells: {
    spell1: { value: 9, max: 9, level: 1 }, spell2: { value: 9, max: 9, level: 2 }, spell3: { value: 9, max: 9, level: 3 },
    ...Object.fromEntries([4, 5, 6, 7, 8, 9].map(level => [`spell${level}`, { value: 0, max: 0, level }])),
  },
  items: [
    // Around its user, which Midi places and targets itself: a Thunderclap's radius and a
    // squareRadius, each a save with damage; a save with none, a 1st-level spell; and a spell
    // attack whose own Auto Target is "none".
    spell('clap', 'Thunderclap', 0, { id: 'clap-boom', type: 'save', range: 'self', template: 'radius', affects: 'creature', save: ['con'], dc: 13, damage: d6(1, 'thunder') }),
    spell('stomp', 'Stomp', 0, { id: 'stomp-quake', type: 'save', range: 'self', template: 'squareRadius', affects: 'creature', save: ['con'], dc: 13, damage: d6(1, 'thunder') }),
    spell('dread', 'Dread Ring', 1, { id: 'dread-ring', type: 'save', range: 'self', template: 'radius', affects: 'creature', save: ['wis'], dc: 14, effects: ['Frightened'] }),
    spell('halo', 'Searing Halo', 1, {
      id: 'halo-burn', type: 'attack', ability: 'cha', range: 'self', template: 'radius', affects: 'creature',
      damage: [{ number: 1, denomination: 6, types: ['fire'], scaling: 1 }], midiProperties: { autoTargetAction: 'none' },
    }),
    // Midi's emanation with no template: a save with no damage, and one with damage.
    spell('calm', 'Calming Aura', 1, { id: 'calm-aura', type: 'save', range: 'self', template: 'emanationNoTemplate', affects: 'creature', save: ['wis'], dc: 15, effects: ['Calmed'] }),
    spell('blaze', 'Burning Aura', 1, { id: 'blaze-aura', type: 'save', range: 'self', template: 'emanationNoTemplate', affects: 'creature', save: ['dex'], dc: 15, damage: d6(2, 'fire') }),
    // What was right before: a ranged sphere and a Self cone.
    spell('shatter', 'Shatter', 2, { id: 'shatter-burst', type: 'save', range: 'ft', template: 'sphere', affects: 'creature', save: ['con'], dc: 13, damage: d6(3, 'thunder') }),
    spell('hands', 'Burning Hands', 1, { id: 'hands-cone', type: 'save', range: 'self', template: 'cone', affects: 'creature', save: ['dex'], dc: 13, damage: d6(3, 'fire') }),
    // Item 114: dnd5e's own Blesses, and one counting a plain "3".
    bless('8dzaICjGy6mTUaUr', '@item.level + 2', 'Cast'),
    bless('phbsplBless00000', '2 + @item.level', ''),
    bless('blessThree000000', '3', ''),
  ],
})
const vex = add(new Actor5e({ id: 'vex', name: 'Vex', owners: ['bob'], mods: { dex: 3 }, hp: { value: 20, max: 20, temp: 0 } }))
equip(vex, {})
bob.character = vex
// The Gamemaster's own shaman, with a curse at one creature.
const shaman = add(new Actor5e({ id: 'shaman', name: 'Shaman', mods: { wis: 3 }, hp: { value: 30, max: 30, temp: 0 } }))
shaman.type = 'npc'
equip(shaman, { items: [spell('curse', 'Curse', 1, { id: 'curse-hex', type: 'save', affects: 'creature', count: 1, save: ['wis'], dc: 12, effects: ['Cursed'] })] })

// The tokens on the Gamemaster's canvas, each with its disposition, as Midi targets by it.
const place = (actor, disposition) => {
  const token = {
    id: `tok-${actor.id}`, name: actor.name, uuid: `Scene.scene.Token.tok-${actor.id}`, actor, hidden: false, disposition,
    texture: { src: `${actor.id}-token.webp` },
  }
  const placeable = { id: token.id, name: actor.name, document: token, actor }
  token.object = placeable
  placeables.set(token.id, placeable)
  return token
}
const foe = (id, name, ac) => {
  const actor = add(new Actor5e({ id, name, mods: {}, hp: { value: 40, max: 40, temp: 0 } }))
  actor.type = 'npc'
  equip(actor, { ac })
  return { actor, token: place(actor, -1) }
}
const tokens = { lyra: place(lyra, 1), vex: place(vex, 1), shaman: place(shaman, -1) }
const goblin = foe('goblin', 'Goblin', 13)
const ogre = foe('ogre', 'Ogre', 11)
const hobgoblin = foe('hobgoblin', 'Hobgoblin', 18)
const kobold = foe('kobold', 'Kobold', 12)
if (MIDI) canvas.scene.tokens.size = placeables.size

const fight = combat('fight')
combatant(fight, 'cb-lyra', lyra, { token: tokens.lyra })
combatant(fight, 'cb-vex', vex, { token: tokens.vex })
for (const [id, { actor, token }] of [['cb-gob', goblin], ['cb-ogre', ogre], ['cb-hob', hobgoblin], ['cb-kob', kobold]]) combatant(fight, id, actor, { token })
fight.getCombatantsByActor = actor => fight.combatants.filter(cb => cb.actor?.id === actor.id)
game.combat = fight

// ---- The app ----
const app = { events: [], polls: [], waiting: new Map(), wake: null }
const json = body => ({ ok: true, status: 200, statusText: 'OK', headers: new Headers({ 'content-type': 'application/json' }), json: async () => body })
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body)
  if (String(url).endsWith('/api/events')) {
    app.events.push(body)
    const announcing = ['bridge.hello', 'bridge.heartbeat'].includes(body.type)
    return announcing ? json({ features: { commands: true } }) : { ok: true, status: 204, statusText: 'No Content', headers: new Headers() }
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
let ids = 0
const target = combatantId => ({ combatId: 'fight', combatantId })
const queue = command => {
  app.waiting.set('camp-a', [...(app.waiting.get('camp-a') ?? []), command])
  app.wake?.()
}
const results = id => app.events.filter(e => (e.type === 'command.result') && (e.data.id === id)).map(e => e.data)
async function until(test, what, ms = 4000) {
  const end = Date.now() + ms
  while (!test()) {
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`)
    await new Promise(resolve => realSetTimeout(resolve, 5))
  }
}
async function send(command) {
  queue(command)
  await until(() => results(command.id).length, `the result of ${command.id}`)
  return results(command.id)[0]
}
const use = (item, activity, fields = {}) => send({ id: `use-${++ids}`, actorId: 'lyra', kind: 'use', item, activity, targets: [], slot: null, ...fields })
const attack = (item, activity, fields = {}) => send({
  id: `atk-${++ids}`, actorId: 'lyra', kind: 'attack', item, activity, mode: 0, explicit: false, extras: [], dice: [{ faces: 20, results: [19] }], ...fields,
})
const damage = (useId, dice) => send({ id: `dmg-${++ids}`, actorId: 'lyra', kind: 'damage', use: useId, dice })
// The dice a preview says, each showing the value given.
const diceFor = (preview, value) => preview.rolls.flatMap(roll => roll.dice)
  .map(({ faces, number }) => ({ faces, results: Array.from({ length: number }, () => Math.min(value, faces)) }))
const useCard = id => [...messages.values()].find(m => m.flags?.['sending-stone']?.use === id)
const workflowOf = id => midi.made.find(w => w.workflowOptions.sendingStone === id)
const idsOf = set => [...(set ?? [])].map(token => token.id).sort()
const gmTargets = () => idsOf(game.user.targets)
const savesAt = dc => midi.rolledSaves.filter(save => save.dc === dc).map(save => save.target).sort()
const hurt = () => midi.applied.map(hit => hit.target).sort()
const lastSheet = () => app.events.filter(e => (e.type === 'character.updated') && (e.data.character.id === 'lyra')).at(-1).data.character.sheet
const spellOf = id => lastSheet().spells.flatMap(section => section.spells).find(entry => entry.id === id)

// ---- Start-up ----
await import(`${MODULE}/scripts/module.mjs`)
await Hooks.callAll('init')
settings.set('listenerUrl', 'https://stone.example')
settings.set('campaignSecrets', { 'camp-a': 'ashlands-secret' })
settings.set('campaigns', [{ id: 'camp-a', title: 'Ashlands', characters: ['lyra', 'vex'], rolls: true, attacks: true }])
await Hooks.callAll('ready')
const { diceStatus } = await import(`${MODULE}/scripts/dice-plan.mjs`)
await until(() => app.polls.length > 0, 'the first fetch')
assert.equal(diceStatus.ready, true, `self-test: ${diceStatus.error}`)
await until(() => app.events.some(e => (e.type === 'character.updated') && (e.data.character.id === 'lyra')), 'the sheet after the hello')

// ---- Item 114: as many as a spell takes at the slot it's cast with ----
const BLESSES = [['8dzaICjGy6mTUaUr', 'the 2014 Bless, "@item.level + 2"'], ['phbsplBless00000', 'the 2024 Bless, "2 + @item.level"']]
for (const [id, which] of BLESSES) {
  assert.deepEqual(spellOf(id).activity.targets, { self: false, area: false, count: 3, perLevel: 1, affects: 'creature', fromSelf: false }, which)
}
assert.deepEqual(spellOf('blessThree000000').activity.targets, { self: false, area: false, count: 3, perLevel: null, affects: 'creature', fromSelf: false }, 'a plain "3"')
const four = [target('cb-vex'), target('cb-gob'), target('cb-ogre'), target('cb-hob')]
for (const [id, which] of BLESSES) {
  const blessed = await use(id, 'dnd5eactivity000', { targets: four, slot: 'spell2' })
  assert.equal(blessed.status, 'done', `${which}: ${JSON.stringify(blessed)}`)
  if (MIDI) assert.deepEqual(idsOf(workflowOf(blessed.id).targets), ['tok-goblin', 'tok-hobgoblin', 'tok-ogre', 'tok-vex'], `${which}: Midi's workflow`)
  else assert.equal(useCard(blessed.id).flags.dnd5e.targets.length, 4, `${which}: the card`)
  const five = await use(id, 'dnd5eactivity000', { targets: [...four, target('cb-kob')], slot: 'spell2' })
  assert.deepEqual([five.status, five.reason], ['failed', 'target'], `${which}: a fifth`)
}
const three = await use('blessThree000000', 'dnd5eactivity000', { targets: four, slot: 'spell2' })
assert.deepEqual([three.status, three.reason], ['failed', 'target'], 'a plain "3" at the 2nd level')
ok(`dnd5e's own Bless, its count on the spell, takes three and one more a level, said to the app and taken at a 2nd-level slot${MIDI ? ', all four in Midi\'s workflow' : ''}; a fifth refused, as is a fourth for a count of a plain "3"`)

// ---- Areas: used at those picked ----
// Each case: Midi's Auto Target as given, every token in the fight inside the area, the shaman's
// outside it, the Gamemaster targeting Vex beforehand.
const IN_AREA = ['tok-lyra', 'tok-vex', 'tok-goblin', 'tok-ogre', 'tok-hobgoblin', 'tok-kobold']
const fresh = (autoTarget = 'wallsBlock') => {
  Object.assign(midi.settings, { autoTarget })
  midi.inArea = IN_AREA
  midi.templates.length = 0
  midi.keepsTargets = false
  midi.rolledSaves.length = 0
  midi.applied.length = 0
  midi.saves.clear()
  game.user.targets = new Set([placeables.get('tok-vex')])
}
// 11: what was right before, through Midi and through dnd5e alone.
const unchanged = MIDI
  ? [['shatter', 'shatter-burst', 'a ranged sphere'], ['hands', 'hands-cone', 'a Self cone']]
  : [['clap', 'clap-boom', 'a Self radius'], ['shatter', 'shatter-burst', 'a ranged sphere']]
for (const [item, activity, why] of unchanged) {
  if (MIDI) fresh()
  const cast = await use(item, activity, { targets: [target('cb-gob'), target('cb-ogre')], slot: (item === 'shatter') ? 'spell2' : null })
  assert.equal(cast.status, 'done', `${why}: ${JSON.stringify(cast)}`)
  assert.deepEqual(useCard(cast.id).flags.dnd5e.targets.map(t => t.uuid), ['Actor.goblin', 'Actor.ogre'], `${why}: its card`)
  if (MIDI) assert.deepEqual(idsOf(workflowOf(cast.id).targets), ['tok-goblin', 'tok-ogre'], `${why}: Midi's workflow`)
  else assert.equal(screen.templates, 0, `${why}: nothing placed`)
}
ok(MIDI ? 'a ranged sphere and a Self cone keep the picks, as before' : 'through dnd5e alone, a Self radius and a sphere are used at the picks, the card naming them, nothing placed')

console.log(`targets${MIDI ? ' (Midi)' : ''}${DND5E6 ? ' (dnd5e 6)' : ''}: done, ${oks} ok`)
process.exit(0)
