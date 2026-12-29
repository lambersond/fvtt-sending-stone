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
// Item 115, MIDI=1: a spell around its user, a Self radius or squareRadius that Midi places, or its
// emanation with no template, used at the creatures the player picked, and the caster only if Self
// was ticked, whatever Midi would target itself, at its own level and higher, and where Midi
// targets its template again before it confirms its targets (`midi.retargetsTemplate`, a supposed
// path); a use of the Gamemaster's own while the player's waits on its saves, its targets its own.
// And what was right before: a ranged sphere and a Self cone keep the picks. X=1: the same Self
// radius and a sphere through dnd5e alone, the card naming the picks.
//
// Item 121 (module 0.56.0), every run: more targets than a use's count, from an app that answers
// `moreTargets` 1 or later, as Foundry takes any number, the hello saying it does; an older app, and
// any answer but a whole number of 1 or more, refused more, as before; never any target for one
// used on its user alone, nor the same one twice; an area around its user, and an area attack, past
// their counts. Under MIDI=1, past a count Midi-QOL reads as a formula refused beforehand, as Midi
// would refuse it, and past any count while its Requires Targets applies ("always", "tokens" with
// tokens on the scene, "combat" with the caster in a fight). And the sheet's mark, `capped`, for
// that app alone: under MIDI=1, each use Midi holds to its count whatever the fight or the scene (a
// count it reads as a formula, or any while its Requires Targets is "always"), a forward's and a
// wand's Cast's too; never on one used on its user alone, even with a count, nor on a use with no
// count; never without Midi-QOL; the sheet sent again where the app's answer or Midi's settings
// change a mark, and once after a hello. (A companion's sheet and a Wild Shape form's carry the
// mark as a character's does: companions.mjs and wildshape.mjs pin those.)
//
// Items 101 and 124 (module 0.57.0), MIDI=1: Requires Targets "combat" read as Midi reads it, by
// any encounter Foundry has for the scene viewed (stub.mjs's `combats`): a caster only in a second
// encounter, up or not, begun or not, linked to that scene or to none, refused beforehand past a
// plain count and at no one; one linked to another scene, made. Called directly: a token's own
// creature found by its token alone, a world actor by the actor id its combatant stored, a Wild
// Shape form not by its druid's.
//
// Items 116 and 117 (module 0.57.0), MIDI=1: an area cast from the app whose Auto Target, the
// activity's own or Midi's, would have Midi target whoever is in a template placed from its card has
// no Place Template on its card, its save's button kept; with it off the button stays and a press
// changes no target; another card made meanwhile keeps its own; a saves-only area alike; the card's
// hook gone with the use. And an area's damage under Auto Target off refused (`"scene"`) while a
// target it was used at is off the Gamemaster's canvas, another scene's or another level's, unless
// they allow targets off their screen, and made once they're back; made as before for a target
// deleted since, a use from before 0.57.0, an area under Auto Target on, an area attack and one
// target; Auto Target read as the damage comes in, the activity's own before Midi's, "default" as
// Midi's; the scene the picks are on read with them, though the Gamemaster moves as it's cast.
//
// Item 176 (module 0.61.0), without Midi-QOL: under dnd5e 6, a use's card, a spell attack's card and
// roll, hit or missed, an area attack's, and the damage rolled later name the player's picks in
// dnd5e 6's own `system.targets`, whoever the Gamemaster targets, one used on its user alone naming
// her by no token; a card from before 0.61.0 rolls its damage as before. Under dnd5e 5, none.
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
// Item 121: the clock, moved on only between commands, for a heartbeat to fall due.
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
  damageTypes: { fire: { label: 'Fire' }, thunder: { label: 'Thunder' }, radiant: { label: 'Radiant' } },
  healingTypes: { healing: { label: 'Healing' } },
}
settings.set('messageMode', 'public')
settings.set('criticalDamageModifiers', false)
settings.set('criticalDamageMaxDice', false)
settings.set('attackRollVisibility', 'hideAC')
// Core's Localization#format and dnd5e 6's _loc, which its rolls' messages are labeled by.
game.i18n.format = function (key, data = {}) {
  return this.localize(key).replace(/\{(\w+)\}/g, (match, name) => ((name in data) ? String(data[name]) : match))
}
globalThis._loc ??= (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key))

const { Actor5e } = await import('./actor5e.mjs')
const { AttackActivity, SaveActivity, DamageActivity, HealActivity, Collection, equip, screen } = await import('./activity5e.mjs')
const { midi, placeables, installMidi, pressPlaceTemplate } = await import('./midi-fake.mjs')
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

const freeBless = bless('8dzaFree', '@item.level + 2', 'Cast')
freeBless.system.uses = { max: 1, spent: 0, recovery: [{ period: 'day' }] }
freeBless.activities.push({
  id: 'blessFreeCast', name: 'Cast (free casting)', type: 'forward', activity: { id: 'dnd5eactivity000' },
  consumption: [{ type: 'itemUses', target: '', value: '1' }],
})

// Lyra, Alice's bard: charisma +3, slots to the 3rd, twenty of each to the 3rd, as item 121's
// casts would run nine out and nothing here reads how many are left.
const lyra = add(new Actor5e({ id: 'lyra', name: 'Lyra', owners: ['alice'], mods: { cha: 3, dex: 2 }, hp: { value: 20, max: 20, temp: 0 } }))
alice.character = lyra
equip(lyra, {
  spells: {
    spell1: { value: 20, max: 20, level: 1 }, spell2: { value: 20, max: 20, level: 2 }, spell3: { value: 20, max: 20, level: 3 },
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
    // Item 121: one used on its user alone; an area around its user and an area attack, each
    // counting a plain 2.
    spell('ward', 'Self Ward', 1, { id: 'ward-self', type: 'utility', affects: 'self', effects: ['Warded'] }),
    spell('ring', 'Warding Ring', 1, {
      id: 'ring-save', type: 'save', range: 'self', template: 'radius', affects: 'creature', count: '2', save: ['wis'], dc: 16, effects: ['Warded'],
    }),
    spell('spray', 'Acid Spray', 1, {
      id: 'spray-attack', type: 'attack', ability: 'cha', range: 'ft', template: 'sphere', affects: 'creature', count: '2', damage: d6(1, 'fire'),
    }),
    // Item 121's marks, never on these whatever Midi holds: one used on its user alone whose
    // affects carries a count, and one at allies with no count at all.
    spell('mirror', 'Mirror Guard', 1, { id: 'mirror-self', type: 'utility', affects: 'self', count: '1', effects: ['Mirrored'] }),
    spell('help', 'Helping Hands', 1, { id: 'help-ally', type: 'utility', affects: 'ally', effects: ['Helped'] }),
    // Item 121's marks: a feature whose sum of targets is written on its activity, its item having
    // no target, which Midi doesn't read as a formula; and its twin overriding its item's target,
    // whose own count Midi does read as one.
    { id: 'wisps', name: 'Guiding Wisps', type: 'feat', system: { properties: [] }, activities: [{ id: 'wisps-guide', type: 'utility', affects: 'ally', count: '1 + 1' }] },
    { id: 'wispsOwn', name: 'Guiding Wisps', type: 'feat', system: { properties: [] }, activities: [{ id: 'wisps-own', type: 'utility', affects: 'ally', count: '1 + 1', targetOverride: true }] },
    // A free casting of the 2014 Bless, as dnd5e's spell-config.mjs adds one (activities.mjs builds
    // them so): a forward to its activity, spending a use a day.
    freeBless,
    // A wand that casts a 1st-level spell counting a formula of its level on the spell, as dnd5e's
    // own spells do, before the copy of the spell dnd5e keeps, as uses.mjs builds its wands.
    { id: 'sparks-wand', name: 'Wand of Sparks', type: 'consumable', system: { properties: [], quantity: 1, uses: { max: 7, spent: 0 } },
      activities: [{ id: 'cast-sparks', type: 'cast', spell: { level: 1 }, scaling: { allowed: true, max: 'min(@item.uses.value,3)' },
        consumption: [{ type: 'itemUses', value: '1', scaling: { mode: 'amount' } }] }] },
    { id: 'sparks', name: 'Guiding Sparks', type: 'spell', flags: { dnd5e: { cachedFor: '.Item.sparks-wand.Activity.cast-sparks' } },
      system: {
        level: 1, method: 'spell', properties: [],
        target: { affects: { type: 'creature', count: '@item.level + 1', choice: false, special: '' }, template: { units: '', contiguous: false, type: '' } },
      },
      activities: [{ id: 'sparks-guide', type: 'utility', duration: { override: false }, effects: ['Guided'] }] },
  ],
})
const vex = add(new Actor5e({ id: 'vex', name: 'Vex', owners: ['bob'], mods: { dex: 3 }, hp: { value: 20, max: 20, temp: 0 } }))
// Items 116 and 117: Vex's cantrips, so that Lyra's sheet, which item 121's rows read, is as it was:
// a ranged cube that asks saves and deals no damage, and damage at one target.
equip(vex, {
  items: [
    spell('mire', 'Sinking Mire', 0, { id: 'mire-pull', type: 'save', range: 'ft', template: 'cube', affects: 'creature', save: ['str'], dc: 17, effects: ['Restrained'] }),
    spell('lash', 'Thunder Lash', 0, { id: 'lash-crack', type: 'save', range: 'ft', affects: 'creature', count: 1, save: ['con'], dc: 18, damage: d6(1, 'thunder') }),
    // Item 176 (module 0.61.0): a spell attack at one creature.
    spell('bolt', 'Fire Bolt', 0, { id: 'bolt-attack', type: 'attack', ability: 'cha', range: 'ft', affects: 'creature', count: 1, damage: d6(1, 'fire') }),
  ],
})
bob.character = vex
// The Gamemaster's own shaman, with a curse at one creature.
const shaman = add(new Actor5e({ id: 'shaman', name: 'Shaman', mods: { wis: 3 }, hp: { value: 30, max: 30, temp: 0 } }))
shaman.type = 'npc'
equip(shaman, {
  items: [
    spell('curse', 'Curse', 1, { id: 'curse-hex', type: 'save', affects: 'creature', count: 1, save: ['wis'], dc: 12, effects: ['Cursed'] }),
    // Item 116: a ranged cube, whose card the Gamemaster's own use makes while a player's area is cast.
    spell('quake', 'Grasping Earth', 1, { id: 'quake-grasp', type: 'save', range: 'ft', template: 'cube', affects: 'creature', save: ['str'], dc: 11, effects: ['Restrained'] }),
  ],
})

// The tokens on the Gamemaster's canvas, each with its disposition, as Midi targets by it; since
// module 0.57.0 its scene's tokens too, by id, as the scene the canvas shows holds them.
const sceneTokens = new Collection()
const place = (actor, disposition) => {
  const token = {
    id: `tok-${actor.id}`, name: actor.name, uuid: `Scene.scene.Token.tok-${actor.id}`, actor, hidden: false, disposition,
    texture: { src: `${actor.id}-token.webp` },
  }
  const placeable = { id: token.id, name: actor.name, document: token, actor }
  token.object = placeable
  placeables.set(token.id, placeable)
  sceneTokens.set(token.id, token)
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
// Item 121: each campaign's app answers as `app.answers` says: an older one, or one that sends more
// targets than a count.
const OLDER = { commands: true }
const READS = { commands: true, moreTargets: 1 }
const app = { events: [], polls: [], waiting: new Map(), wake: null, answers: { 'camp-a': OLDER } }
const json = body => ({ ok: true, status: 200, statusText: 'OK', headers: new Headers({ 'content-type': 'application/json' }), json: async () => body })
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body)
  if (String(url).endsWith('/api/events')) {
    app.events.push(body)
    const announcing = ['bridge.hello', 'bridge.heartbeat'].includes(body.type)
    return announcing ? json({ features: app.answers[body.campaign?.id] ?? OLDER }) : { ok: true, status: 204, statusText: 'No Content', headers: new Headers() }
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
  const end = realNow() + ms
  while (!test()) {
    if (realNow() > end) throw new Error(`Timed out waiting for ${what}`)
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
const damage = (useId, dice, fields = {}) => send({ id: `dmg-${++ids}`, actorId: 'lyra', kind: 'damage', use: useId, dice, ...fields })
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
assert.equal(diceStatus.modifiers, true, `modifiers self-test: ${diceStatus.modifiersError}`)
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

// ---- Item 115: an area around its user, used at those picked ----
// Each case: Midi's Auto Target as given, every token in the fight inside the area, the shaman's
// outside it, the Gamemaster targeting Vex beforehand.
const IN_AREA = ['tok-lyra', 'tok-vex', 'tok-goblin', 'tok-ogre', 'tok-hobgoblin', 'tok-kobold']
const fresh = (autoTarget = 'wallsBlock') => {
  Object.assign(midi.settings, { autoTarget })
  midi.inArea = IN_AREA
  midi.templates.length = 0
  midi.keepsTargets = false
  midi.retargetsTemplate = false
  midi.templateRetargets = 0
  midi.rolledSaves.length = 0
  midi.applied.length = 0
  midi.saves.clear()
  game.user.targets = new Set([placeables.get('tok-vex')])
}
// The states a workflow passed through, as Midi's hooks before each tell them.
const passed = new Map()
for (const state of ['AwaitTemplate', 'TemplatePlaced', 'AoETargetConfirmation']) {
  Hooks.on(`midi-qol.pre${state}`, workflow => { passed.set(workflow, [...(passed.get(workflow) ?? []), state]) })
}
// The Gamemaster's targets as Midi is about to confirm a workflow's, before the module's own hook,
// which is registered later, as each use is made.
const atConfirm = new Map()
Hooks.on('midi-qol.preAoETargetConfirmation', workflow => { atConfirm.set(workflow, gmTargets()) })

if (MIDI) {
  // 1, 2, 4: a Self radius, and a squareRadius, save with damage, at its own level; the caster
  // only where Self is ticked.
  for (const [item, activity, picks, self, want, why] of [
    ['clap', 'clap-boom', [target('cb-gob')], false, ['tok-goblin'], 'a Self radius (case 1)'],
    ['clap', 'clap-boom', [target('cb-gob')], true, ['tok-goblin', 'tok-lyra'], 'a Self radius, Self ticked (case 2)'],
    ['stomp', 'stomp-quake', [target('cb-ogre')], false, ['tok-ogre'], 'a squareRadius (case 4)'],
  ]) {
    fresh()
    const cast = await use(item, activity, { targets: picks, ...(self && { self: true }) })
    assert.equal(cast.status, 'done', `${why}: ${JSON.stringify(cast)}`)
    const workflow = workflowOf(cast.id)
    assert.deepEqual([idsOf(workflow.targets), idsOf(workflow.failedSaves)], [want, want], `${why}: the workflow's targets`)
    assert.equal(midi.templates.length, 1, `${why}: Midi drew its template`)
    assert.deepEqual(passed.get(workflow), ['AwaitTemplate', 'TemplatePlaced', 'AoETargetConfirmation'], `${why}: no wait for the template`)
    assert.deepEqual(gmTargets(), ['tok-vex'], `${why}: the Gamemaster's targets as they were`)
    const dealt = await damage(cast.id, diceFor(cast.damage, 4))
    assert.equal(dealt.status, 'done', `${why}: ${JSON.stringify(dealt)}`)
    await until(() => midi.applied.length >= want.length, `${why}: the damage`)
    assert.deepEqual([savesAt(13), hurt()], [want, want], `${why}: saves and damage`)
  }
  ok('a Self radius or squareRadius from the app, which Midi places and would target itself, is used at those picked alone, its user only where Self is ticked: their saves and damage; Midi\'s template drawn and not waited for; the Gamemaster\'s targets as they were')

  // 3: the activity's own Auto Target on, Midi's off.
  fresh('none')
  const dnd = lyra.items.get('clap').system.activities.get('clap-boom')
  dnd._data.midiProperties = { autoTargetAction: 'wallsBlock' }
  try {
    const cast = await use('clap', 'clap-boom', { targets: [target('cb-hob')] })
    assert.equal(cast.status, 'done', JSON.stringify(cast))
    assert.deepEqual(idsOf(workflowOf(cast.id).targets), ['tok-hobgoblin'], 'the activity\'s own Auto Target (case 3)')
    await damage(cast.id, diceFor(cast.damage, 2))
    await until(() => midi.applied.length >= 1, 'the damage')
    assert.deepEqual([savesAt(13), hurt()], [['tok-hobgoblin'], ['tok-hobgoblin']], 'its saves and damage (case 3)')
  } finally {
    delete dnd._data.midiProperties
  }
  ok('the same where the activity\'s own Auto Target is on and Midi\'s off')

  // 5, 6: a save with no damage, at its own level and a level higher, under Auto Target on and off.
  for (const [autoTarget, slot, why] of [
    ['wallsBlock', 'spell1', 'at its own level (case 5)'], ['wallsBlock', 'spell2', 'upcast, Auto Target on (case 6)'],
    ['none', 'spell2', 'upcast, Auto Target off (case 6)'],
  ]) {
    fresh(autoTarget)
    const cast = await use('dread', 'dread-ring', { targets: [target('cb-ogre')], slot })
    assert.equal(cast.status, 'done', `${why}: ${JSON.stringify(cast)}`)
    assert.deepEqual(savesAt(14), ['tok-ogre'], `${why}: only the pick is asked`)
    assert.deepEqual(gmTargets(), ['tok-vex'], `${why}: the Gamemaster's targets`)
  }
  ok('a save with no damage around its user asks those picked alone, at its own level or higher, Midi\'s Auto Target on or off')

  // 7, 7b: Midi's emanation with no template, which targets as it's used.
  fresh('none')
  const calm = await use('calm', 'calm-aura', { targets: [target('cb-gob')] })
  assert.equal(calm.status, 'done', JSON.stringify(calm))
  assert.deepEqual(savesAt(15), ['tok-goblin'], 'an emanation with no template asks the pick alone (case 7)')
  const card = useCard(calm.id)
  assert.deepEqual(card.flags.dnd5e.targets.map(t => t.uuid), ['Actor.goblin'], 'its card names the pick alone')
  // T176e (module 0.61.0, item 176): Midi's path as it was, its card naming the pick in dnd5e 6's shape.
  if (DND5E6) {
    assert.deepEqual(card.system.targets, [{ actor: 'Actor.goblin', ac: 13, img: 'goblin-token.webp', name: 'Goblin', token: 'Scene.scene.Token.tok-goblin' }],
      'and dnd5e 6\'s targets, in its own shape')
  }
  fresh()
  const blaze = await use('blaze', 'blaze-aura', { targets: [target('cb-kob')] })
  assert.equal(blaze.status, 'done', JSON.stringify(blaze))
  await damage(blaze.id, diceFor(blaze.damage, 3))
  await until(() => midi.applied.length >= 1, 'the damage')
  assert.deepEqual([savesAt(15), hurt()], [['tok-kobold'], ['tok-kobold']], 'with damage, Auto Target on (case 7b)')
  ok(`Midi's emanation with no template is used at the pick alone, its card naming them${DND5E6 ? ', dnd5e 6\'s targets too' : ''}; with damage, its saves and damage theirs`)

  // 8: the Gamemaster's own use while the player's waits on its saves.
  fresh()
  let theirs = null
  midi.beforeSaves = async () => {
    game.user.targets = new Set([placeables.get('tok-ogre')])
    theirs = await shaman.items.get('curse').system.activities.get('curse-hex').use({}, { configure: false }, {})
  }
  const waited = await use('dread', 'dread-ring', { targets: [target('cb-gob')] })
  assert.equal(waited.status, 'done', JSON.stringify(waited))
  assert.ok(theirs?.message, 'the Gamemaster\'s own use was made meanwhile')
  assert.deepEqual([savesAt(14), savesAt(12)], [['tok-goblin'], ['tok-ogre']], 'each use asks its own (case 8)')
  ok('a use of the Gamemaster\'s own, made while the player\'s waits on its saves, asks its own target, never the player\'s picks')

  // 10: a spell attack around its user, its own Auto Target "none", a level higher.
  fresh()
  const halo = await attack('halo', 'halo-burn', { targets: [target('cb-ogre')], slot: 'spell2' })
  assert.equal(halo.status, 'done', JSON.stringify(halo))
  assert.deepEqual(idsOf(workflowOf(halo.id).targets), ['tok-ogre'], 'only the pick is attacked (case 10)')
  ok('a spell attack around its user, its own Auto Target "none", cast higher, attacks the pick alone')

  // 12: a build that keeps the workflow's targets as Midi confirms them.
  fresh()
  midi.keepsTargets = true
  const kept = await use('dread', 'dread-ring', { targets: [target('cb-hob')] })
  assert.equal(kept.status, 'done', JSON.stringify(kept))
  assert.deepEqual(savesAt(14), ['tok-hobgoblin'], 'a build that keeps the workflow\'s targets (case 12)')
  midi.keepsTargets = false
  ok('the same where Midi keeps the workflow\'s targets as it confirms them, as a build may')

  // 13: everyone in Midi's template targeted again after Start, before Midi confirms its targets, as
  // a refresh of the template or a TemplatePlaced macro might: the picks, put back as Midi is about
  // to take them, still hold.
  fresh()
  midi.retargetsTemplate = true
  const again = await use('dread', 'dread-ring', { targets: [target('cb-gob')] })
  assert.equal(again.status, 'done', JSON.stringify(again))
  assert.deepEqual([midi.templateRetargets, atConfirm.get(workflowOf(again.id))], [1, [...IN_AREA].sort()], 'Midi targeted its template again before confirming (case 13)')
  assert.deepEqual([idsOf(workflowOf(again.id).targets), savesAt(14)], [['tok-goblin'], ['tok-goblin']], 'a template targeted again before its targets are confirmed (case 13)')
  assert.deepEqual(gmTargets(), ['tok-vex'], 'the Gamemaster\'s targets as they were (case 13)')
  midi.retargetsTemplate = false
  ok('the same where everyone in Midi\'s template is targeted again between Start and its targets\' confirmation')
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

// ---- Item 176 (module 0.61.0): under dnd5e 6 without Midi-QOL, a card names the player's picks ----
// dnd5e 6 names the Gamemaster's targets of the moment in a use's card's, an attack roll's and a
// damage roll's own `system.targets`, unless the message names its own (activity5e.mjs, as 6.0.5's
// mixin.mjs:239-245, attack.mjs:84, :163 and mixin.mjs:884 have it). X=1 DND5E6=1, T176a to T176d:
// the picks named there, in dnd5e 6's shape, while the Gamemaster targets someone else; the flags
// as before. X=1, T176f: dnd5e 5's cards and rolls get none. (T176e, MIDI=1 DND5E6=1: case 7's.)
if (!MIDI) {
  const sixth = ({ actor, token }) => ({ actor: actor.uuid, ac: actor.system.attributes.ac.value, img: token.texture.src, name: token.name, token: token.uuid })
  const rollOf = (card, type) => [...messages.values()].find(m => (m.flags?.dnd5e?.originatingMessage === card.id) && (m.flags?.dnd5e?.roll?.type === type))
  const targetsOf = message => message.system?.targets
  const gmOn = id => { game.user.targets = new Set([placeables.get(id)]) }

  // T176a, T176c: Shatter at the goblin and the ogre, the Gamemaster targeting Vex; its damage
  // rolled later while they target the hobgoblin.
  gmOn('tok-vex')
  const shatter = await use('shatter', 'shatter-burst', { targets: [target('cb-gob'), target('cb-ogre')], slot: 'spell2' })
  assert.equal(shatter.status, 'done', JSON.stringify(shatter))
  const shatterCard = useCard(shatter.id)
  assert.deepEqual(shatterCard.flags.dnd5e.targets.map(({ name, uuid, ac }) => [name, uuid, ac]), [['Goblin', 'Actor.goblin', 13], ['Ogre', 'Actor.ogre', 11]], 'T176a: the flags as before')
  gmOn('tok-hobgoblin')
  const shattered = await damage(shatter.id, diceFor(shatter.damage, 4))
  assert.equal(shattered.status, 'done', JSON.stringify(shattered))
  const shatterDamage = rollOf(shatterCard, 'damage')
  assert.deepEqual(shatterDamage.flags.dnd5e.targets.map(t => t.uuid), ['Actor.goblin', 'Actor.ogre'], 'T176c: the damage\'s flags as before')
  if (DND5E6) {
    assert.deepEqual(targetsOf(shatterCard), [sixth(goblin), sixth(ogre)], 'T176a: the card names the two picks in dnd5e 6\'s shape, not the Gamemaster\'s Vex')
    assert.deepEqual(targetsOf(shatterDamage), [sixth(goblin), sixth(ogre)], 'T176c: the damage rolled later, the picks, not the Gamemaster\'s hobgoblin')
  } else {
    assert.equal(targetsOf(shatterCard), undefined, 'T176f: no system.targets on dnd5e 5\'s card')
    assert.equal(targetsOf(shatterDamage), undefined, 'T176f: nor on its damage')
  }

  // T176c: a card from before 0.61.0, which kept no pickTokens, rolled as before: dnd5e 6's own
  // targets, the Gamemaster's.
  gmOn('tok-vex')
  const older = await use('shatter', 'shatter-burst', { targets: [target('cb-gob')], slot: 'spell2' })
  const olderCard = useCard(older.id)
  assert.deepEqual(olderCard.flags['sending-stone'].usage.pickTokens, ['Scene.scene.Token.tok-goblin'], 'the pick\'s token kept with the use')
  delete olderCard.flags['sending-stone'].usage.pickTokens
  gmOn('tok-kobold')
  assert.equal((await damage(older.id, diceFor(older.damage, 4))).status, 'done')
  assert.deepEqual(targetsOf(rollOf(olderCard, 'damage')), DND5E6 ? [sixth(kobold)] : undefined, 'T176c: a card from before 0.61.0, the Gamemaster\'s targets, as before')

  // T176b: Vex's spell attack at the goblin, hit and missed, the Gamemaster targeting the ogre; and
  // Lyra's area attack at the goblin and the ogre, while they target Vex.
  gmOn('tok-ogre')
  for (const [roll, outcome] of [[19, 'hit'], [2, 'miss']]) {
    const bolt = await attack('bolt', 'bolt-attack', { actorId: 'vex', target: target('cb-gob'), dice: [{ faces: 20, results: [roll] }] })
    assert.deepEqual([bolt.status, bolt.attack?.outcome], ['done', outcome], JSON.stringify(bolt))
    const boltCard = useCard(bolt.id)
    assert.deepEqual([targetsOf(boltCard), targetsOf(rollOf(boltCard, 'attack'))], DND5E6 ? [[sixth(goblin)], [sixth(goblin)]] : [undefined, undefined],
      `T176${DND5E6 ? 'b' : 'f'}: an attack ${outcome}, its card and its roll`)
  }
  gmOn('tok-vex')
  const sprayed = await attack('spray', 'spray-attack', { targets: [target('cb-gob'), target('cb-ogre')] })
  assert.equal(sprayed.status, 'done', JSON.stringify(sprayed))
  const sprayCard = useCard(sprayed.id)
  assert.deepEqual([targetsOf(sprayCard), targetsOf(rollOf(sprayCard, 'attack'))],
    DND5E6 ? [[sixth(goblin), sixth(ogre)], [sixth(goblin), sixth(ogre)]] : [undefined, undefined], `T176${DND5E6 ? 'b' : 'f'}: an area attack at two`)
  // T176c: its damage rolled later while the Gamemaster targets the hobgoblin: the picks again, read
  // from its card as the attack kept them (pickTokens), not the Gamemaster's.
  gmOn('tok-hobgoblin')
  const sprayDamage = await damage(sprayed.id, diceFor(sprayed.damage, 4))
  assert.equal(sprayDamage.status, 'done', JSON.stringify(sprayDamage))
  assert.deepEqual(targetsOf(rollOf(sprayCard, 'damage')), DND5E6 ? [sixth(goblin), sixth(ogre)] : undefined,
    `T176${DND5E6 ? 'c' : 'f'}: an attack's damage rolled later, the picks, not the Gamemaster's hobgoblin`)

  // T176d: one used on its user alone names her by no token, her actor's uuid.
  const ward = await use('ward', 'ward-self')
  assert.equal(ward.status, 'done', JSON.stringify(ward))
  const wardCard = useCard(ward.id)
  assert.deepEqual(wardCard.flags.dnd5e.targets.map(t => t.uuid), ['Actor.lyra'], 'its card\'s flags name its user')
  assert.deepEqual(targetsOf(wardCard), DND5E6 ? [{ ac: lyra.system.attributes?.ac?.value ?? null, actor: 'Actor.lyra', img: 'lyra.webp', name: 'Lyra', token: null }] : undefined,
    `T176${DND5E6 ? 'd' : 'f'}: its user, by no token`)
  game.user.targets = new Set()
  ok(DND5E6
    ? "under dnd5e 6 without Midi-QOL, a use's card, an attack's card and roll, an area attack's, and the damage rolled later, a use's and an attack's, name the player's picks in dnd5e 6's own shape, not the Gamemaster's targets, and one used on its user alone names her by no token; a card from before 0.61.0 rolls its damage as before (T176a to T176d)"
    : "under dnd5e 5, no system.targets on a use's card, an attack's card or roll, or a damage roll, a use's or an attack's (T176f)")
}

// ---- Items 116 and 117: an area's Place Template, and its damage, under Midi-QOL ----
// Each row: Midi's Auto Target as given, the template the Gamemaster would draw over the goblin
// alone, Lyra's Shatter at the goblin and the ogre at a 2nd-level slot, their saves left to fail.
if (MIDI) {
  assert.equal(canvas.scene.id, 'scene', "the Gamemaster's canvas shows the scene its tokens are on")
  const kept = {
    autoTarget: midi.settings.autoTarget, inArea: midi.inArea, slots: lyra.system.spells.spell2.value,
    firstSlots: lyra.system.spells.spell1.value,
  }
  const shatter = lyra.items.get('shatter').system.activities.get('shatter-burst')
  const quake = shaman.items.get('quake').system.activities.get('quake-grasp')
  const pair = [target('cb-gob'), target('cb-ogre')]
  const BOTH = ['tok-goblin', 'tok-ogre']
  // Lyra's 2nd-level slots filled again, for every row to cast with.
  const area = autoTarget => {
    fresh(autoTarget)
    midi.inArea = ['tok-goblin']
    lyra.system.spells.spell2.value = lyra.system.spells.spell2.max
  }
  // The buttons a card shows, by action: drawn into its content under dnd5e 5, listed in
  // `system.buttons` under dnd5e 6.
  const actionsOf = card => (DND5E6
    ? (card?.system?.buttons ?? []).map(button => button.action ?? button.dataset?.action)
    : [...String(card?.content ?? '').matchAll(/data-action="(\w+)"/g)].map(match => match[1]))
  // A cast, its card's buttons, a press of Place Template, then its damage: what the press did, who
  // saved and who was hurt.
  const castAndPress = async (item, activity, fields, dc, damaged = true) => {
    const cast = await use(item, activity, { targets: pair, ...fields })
    assert.equal(cast.status, 'done', `${item}: ${JSON.stringify(cast)}`)
    const card = useCard(cast.id)
    const buttons = actionsOf(card)
    const placed = midi.templates.length
    const pressed = await pressPlaceTemplate(card)
    const drawn = midi.templates.length - placed
    const workflow = workflowOf(cast.id)
    const targets = idsOf(workflow.targets)
    if (damaged) {
      const dealt = await damage(cast.id, diceFor(cast.damage, 4))
      assert.equal(dealt.status, 'done', `${item}'s damage: ${JSON.stringify(dealt)}`)
    }
    await until(() => workflow.currentAction === workflow.WorkflowState_Completed, `${item}'s workflow to end`)
    return { buttons, pressed, drawn, targets, saved: savesAt(dc), hurt: hurt() }
  }
  // Item 117: what the Gamemaster's canvas draws. The scene its tokens are on, every one drawn; or
  // another, where none is, each token's drawing torn down; or one token off the level viewed; or
  // another scene viewed while the documents keep a drawing, as a stale one would.
  const home = canvas.scene
  const drawn = new Map(placeables)
  const documents = new Map(sceneTokens.entries())
  const ALL = [...drawn.keys()]
  const drawOnly = ids => {
    placeables.clear()
    for (const [id, placeable] of drawn) if (ids.includes(id)) placeables.set(id, placeable)
    for (const token of sceneTokens) token.object = placeables.get(token.id) ?? null
  }
  const viewScene = id => {
    drawOnly((id === 'scene') ? ALL : [])
    canvas.scene = (id === 'scene') ? home : { id, tokens: { size: 0 } }
  }
  const offLevel = id => drawOnly(ALL.filter(other => other !== id))
  const onLevel = () => drawOnly(ALL)
  const staleAway = () => { canvas.scene = { id: 'away', tokens: { size: 0 } } }
  const putBack = () => {
    sceneTokens.clear()
    for (const [id, token] of documents) sceneTokens.set(id, token)
    viewScene('scene')
  }
  const NO_TEMPLATE = { buttons: ['rollSave'], pressed: false, drawn: 0, targets: BOTH, saved: BOTH, hurt: BOTH }
  const TEMPLATE = { buttons: ['rollSave', 'placeTemplate'], pressed: true, drawn: 1, targets: BOTH, saved: BOTH, hurt: BOTH }
  try {
    midi.placeTemplateButton = true

    // P1, P7: Midi's Auto Target on; meanwhile, as Lyra's area waits for its template, the
    // Gamemaster's own card for another area is made.
    area('wallsBlock')
    let theirs = null
    const meanwhile = Hooks.once('midi-qol.preAwaitTemplate', () => {
      theirs = quake._createUsageMessage({ create: false, data: { flags: {} } })
    })
    const cardHooks = () => (registry.get('dnd5e.preCreateUsageMessage') ?? []).length
    const hooked = cardHooks()
    const onP1 = await castAndPress('shatter', 'shatter-burst', { slot: 'spell2' }, 13)
    Hooks.off('midi-qol.preAwaitTemplate', meanwhile)
    assert.deepEqual(onP1, NO_TEMPLATE, 'Auto Target on (P1)')
    assert.equal(cardHooks(), hooked, "the hook that takes Place Template off its card, gone with the use (P1)")
    ok("under Midi's Auto Target, an area cast from the app has no Place Template on its card, its save's button kept: nothing to press, its saves and damage at the picks (P1)")
    assert.deepEqual(actionsOf(await theirs), ['rollSave', 'placeTemplate'], "the Gamemaster's own card made meanwhile (P7)")
    ok("a card of the Gamemaster's own made while it's cast keeps its Place Template (P7)")

    // P2: Midi's off, the spell's own on.
    area('none')
    shatter._data.midiProperties = { autoTargetAction: 'wallsBlock' }
    try {
      assert.deepEqual(await castAndPress('shatter', 'shatter-burst', { slot: 'spell2' }, 13), NO_TEMPLATE, "the spell's own Auto Target on (P2)")
    } finally {
      delete shatter._data.midiProperties
    }
    ok("the same where the spell's own Auto Target is on and Midi's off (P2)")

    // P3: Midi's off: the button stays, and a press draws the area and changes no target.
    area('none')
    assert.deepEqual(await castAndPress('shatter', 'shatter-burst', { slot: 'spell2' }, 13), TEMPLATE, 'Auto Target off (P3)')
    ok("with Midi's Auto Target off, the card keeps Place Template, and a press draws the area and changes no target: the saves and damage at the picks (P3)")

    // P4: Midi's on, the spell's own off.
    area('wallsBlock')
    shatter._data.midiProperties = { autoTargetAction: 'none' }
    try {
      assert.deepEqual(await castAndPress('shatter', 'shatter-burst', { slot: 'spell2' }, 13), TEMPLATE, "the spell's own Auto Target off (P4)")
    } finally {
      delete shatter._data.midiProperties
    }
    ok("the same where the spell's own Auto Target is off and Midi's on (P4)")

    // P5: a Self cone, which Midi neither places nor targets itself.
    area('wallsBlock')
    assert.deepEqual(await castAndPress('hands', 'hands-cone', { slot: 'spell1' }, 13), NO_TEMPLATE, 'a Self cone (P5)')
    ok('a Self cone under Auto Target alike: no Place Template, its save kept, its saves and damage at the picks (P5)')

    // P6: a ranged cube that asks saves and deals no damage, Vex's.
    area('wallsBlock')
    assert.deepEqual(await castAndPress('mire', 'mire-pull', { actorId: 'vex' }, 17, false), { ...NO_TEMPLATE, hurt: [] }, 'an area with saves and no damage (P6)')
    ok('an area that asks saves and deals no damage alike: no Place Template, its saves asked of the picks alone (P6)')

    // ---- Item 117: an area's damage while a target it was used at is off the Gamemaster's canvas ----
    game.scenes = new Collection([['scene', { id: 'scene', tokens: sceneTokens }]])
    const shatterAt = async () => {
      const cast = await use('shatter', 'shatter-burst', { targets: pair, slot: 'spell2' })
      assert.equal(cast.status, 'done', `Shatter: ${JSON.stringify(cast)}`)
      return cast
    }
    const rolled = (cast, fields) => damage(cast.id, diceFor(cast.damage, 4), fields)
    const ended = async id => {
      const workflow = workflowOf(id)
      await until(() => workflow.currentAction === workflow.WorkflowState_Completed, `${id}'s workflow to end`)
    }
    const done = (result, why) => assert.equal(result.status, 'done', `${why}: ${JSON.stringify(result)}`)
    const offScreen = (result, why) => assert.deepEqual([result.status, result.reason], ['failed', 'scene'], `${why}: ${JSON.stringify(result)}`)
    // Nothing of a damage refused was rolled: no save, no one hurt, the card not marked damaged, the
    // workflow still waiting for its damage, and the Gamemaster's targets as they were before it.
    const nothingRolled = (id, why, targets = ['tok-vex']) => {
      const workflow = workflowOf(id)
      assert.deepEqual(
        [midi.rolledSaves.length, midi.applied.length, useCard(id).flags['sending-stone'].damage ?? null, workflow.suspended, workflow.currentAction === workflow.WorkflowState_WaitForDamageRoll, gmTargets()],
        [0, 0, null, true, true, targets], `${why}: nothing rolled`)
    }

    // S1: another scene viewed, then back.
    area('none')
    let cast = await shatterAt()
    assert.equal(useCard(cast.id).flags['sending-stone'].usage.sceneId, 'scene', 'the scene the picks are on, kept on the card')
    viewScene('away')
    try {
      offScreen(await rolled(cast), 'another scene viewed (S1)')
      nothingRolled(cast.id, 'S1')
    } finally {
      viewScene('scene')
    }
    done(await rolled(cast), 'sent again, back on the scene (S1)')
    await ended(cast.id)
    assert.deepEqual([savesAt(13), hurt()], [BOTH, BOTH], 'its saves and damage, back on the scene (S1)')
    ok("under Auto Target off, an area's damage is refused while the Gamemaster views another scene, nothing rolled, and made at the picks once they're back (S1)")

    // S2: one pick on another level of the same scene, then drawn again.
    area('none')
    cast = await shatterAt()
    offLevel('tok-ogre')
    try {
      offScreen(await rolled(cast), 'a pick on another level (S2)')
      nothingRolled(cast.id, 'S2')
    } finally {
      onLevel('tok-ogre')
    }
    done(await rolled(cast), 'sent again, the level viewed (S2)')
    await ended(cast.id)
    assert.deepEqual([savesAt(13), hurt()], [BOTH, BOTH], 'its saves and damage, the level viewed (S2)')
    ok("the same while one pick is on a level the Gamemaster isn't viewing, and made at both once it's drawn (S2)")

    // S3: Allow targets off your screen on: made, at none Midi's canvas draws, its message naming both.
    await game.settings.set('sending-stone', 'offCanvasTargets', true)
    area('none')
    cast = await shatterAt()
    let named = null
    const naming = Hooks.once('dnd5e.preRollDamage', (config, dialog, message) => {
      named = (message?.data?.flags?.dnd5e?.targets ?? []).map(target => target.uuid)
    })
    viewScene('away')
    try {
      done(await rolled(cast), 'targets off the screen allowed (S3)')
      await ended(cast.id)
      assert.deepEqual([savesAt(13), hurt(), named], [[], [], ['Actor.goblin', 'Actor.ogre']], 'no saves, no one hurt, both named (S3)')
    } finally {
      Hooks.off('dnd5e.preRollDamage', naming)
      viewScene('scene')
      await game.settings.set('sending-stone', 'offCanvasTargets', false)
    }
    ok('with Allow targets off your screen on, the damage is made as before, its roll naming both picks for the Gamemaster to apply (S3)')

    // S4: a pick deleted since: gone, not off the screen.
    area('none')
    cast = await shatterAt()
    sceneTokens.delete('tok-goblin')
    offLevel('tok-goblin')
    try {
      done(await rolled(cast), 'a pick deleted since (S4)')
      await ended(cast.id)
      assert.deepEqual([savesAt(13), hurt()], [['tok-ogre'], ['tok-ogre']], 'its saves and damage at the other (S4)')
    } finally {
      putBack()
    }
    ok('a pick deleted since is gone, not off the screen: the damage is made at the other (S4)')

    // S5: a use from before 0.57.0, which kept no scene: rolled as before.
    area('none')
    cast = await shatterAt()
    delete useCard(cast.id).flags['sending-stone'].usage.sceneId
    viewScene('away')
    try {
      done(await rolled(cast), 'a use from before 0.57.0 (S5)')
      await ended(cast.id)
      assert.deepEqual([savesAt(13), hurt()], [[], []], 'as before, no saves (S5)')
    } finally {
      viewScene('scene')
    }
    ok('a use from before 0.57.0, which kept no scene, has its damage rolled as before (S5)')

    // S6: Auto Target on, which keeps the targets Midi took as it was used.
    area('wallsBlock')
    cast = await shatterAt()
    viewScene('away')
    try {
      done(await rolled(cast), 'Auto Target on (S6)')
      await ended(cast.id)
      assert.deepEqual([savesAt(13), hurt()], [BOTH, BOTH], 'the targets the workflow kept (S6)')
    } finally {
      viewScene('scene')
    }
    ok('under Auto Target on the damage is made as before, at the targets Midi kept from the cast (S6)')

    // S7: an area attack, whose targets Midi keeps from the cast.
    area('none')
    const sprayed = await attack('spray', 'spray-attack', { targets: pair, slot: 'spell1' })
    assert.equal(sprayed.status, 'done', `Acid Spray: ${JSON.stringify(sprayed)}`)
    viewScene('away')
    try {
      done(await rolled(sprayed), 'an area attack (S7)')
      await ended(sprayed.id)
      assert.deepEqual(hurt(), BOTH, 'both hurt (S7)')
    } finally {
      viewScene('scene')
    }
    ok('an area attack is made as before, at the targets Midi kept from the attack (S7)')

    // S8: one target, Vex's.
    area('none')
    const lashed = await use('lash', 'lash-crack', { actorId: 'vex', targets: [target('cb-gob')] })
    assert.equal(lashed.status, 'done', `Thunder Lash: ${JSON.stringify(lashed)}`)
    viewScene('away')
    try {
      done(await rolled(lashed, { actorId: 'vex' }), 'one target (S8)')
    } finally {
      viewScene('scene')
    }
    ok('damage at one target is made as before (S8)')

    // S9: another scene viewed while the documents keep a drawing.
    area('none')
    cast = await shatterAt()
    staleAway()
    try {
      offScreen(await rolled(cast), 'another scene viewed, a stale drawing kept (S9)')
      nothingRolled(cast.id, 'S9')
    } finally {
      viewScene('scene')
    }
    ok('refused alike while another scene is viewed though the picks keep a drawing (S9)')

    // S10: cast under Auto Target on, then Midi's turned off: read as the damage comes in, as Midi reads it.
    area('wallsBlock')
    cast = await shatterAt()
    midi.settings.autoTarget = 'none'
    viewScene('away')
    try {
      offScreen(await rolled(cast), 'Auto Target turned off after the cast (S10)')
      nothingRolled(cast.id, 'S10')
    } finally {
      viewScene('scene')
    }
    ok('Auto Target read as the damage comes in, as Midi reads it: turned off after the cast, the damage is refused off the screen (S10)')

    // S11: the spell's own Auto Target off, which Midi reads before its own setting, on.
    area('wallsBlock')
    shatter._data.midiProperties = { autoTargetAction: 'none' }
    try {
      cast = await shatterAt()
      viewScene('away')
      try {
        offScreen(await rolled(cast), "the spell's own Auto Target off, Midi's on (S11)")
        nothingRolled(cast.id, 'S11')
      } finally {
        viewScene('scene')
      }
      done(await rolled(cast), 'sent again, back on the scene (S11)')
      await ended(cast.id)
      assert.deepEqual([savesAt(13), hurt()], [BOTH, BOTH], 'its saves and damage, back on the scene (S11)')
    } finally {
      delete shatter._data.midiProperties
    }
    ok("the spell's own Auto Target read before Midi's as the damage comes in: off while Midi's is on, the damage is refused off the screen, and made once back (S11)")

    // S12: the spell's own on, Midi's off: Midi keeps the targets it took as it was used.
    area('none')
    shatter._data.midiProperties = { autoTargetAction: 'wallsBlock' }
    try {
      cast = await shatterAt()
      viewScene('away')
      try {
        done(await rolled(cast), "the spell's own Auto Target on, Midi's off (S12)")
        await ended(cast.id)
        assert.deepEqual([savesAt(13), hurt()], [BOTH, BOTH], 'the targets the workflow kept (S12)')
      } finally {
        viewScene('scene')
      }
    } finally {
      delete shatter._data.midiProperties
    }
    ok("the spell's own Auto Target on while Midi's is off: the damage is made as before, at the targets Midi kept from the cast (S12)")

    // S13: the spell's own "default", which has Midi read its own setting, off.
    area('none')
    shatter._data.midiProperties = { autoTargetAction: 'default' }
    try {
      cast = await shatterAt()
      assert.deepEqual(actionsOf(useCard(cast.id)), ['rollSave', 'placeTemplate'], `the spell's own Auto Target "default", Midi's off: its card (S13)`)
      viewScene('away')
      try {
        offScreen(await rolled(cast), `the spell's own Auto Target "default", Midi's off (S13)`)
        nothingRolled(cast.id, 'S13')
      } finally {
        viewScene('scene')
      }
      done(await rolled(cast), 'sent again, back on the scene (S13)')
      await ended(cast.id)
    } finally {
      delete shatter._data.midiProperties
    }
    ok(`the spell's own Auto Target "default" read as Midi's, off: the card keeps Place Template, and the damage is refused off the screen (S13)`)

    // S14: the Gamemaster moves to another scene while the area is cast, after its picks are taken
    // from their canvas: the card keeps the scene the picks are on.
    area('none')
    const moving = Hooks.once('midi-qol.preWaitForDamageRoll', () => { viewScene('away') })
    try {
      cast = await shatterAt()
      assert.equal(canvas.scene.id, 'away', 'the Gamemaster moved as it was cast (S14)')
      assert.equal(useCard(cast.id).flags['sending-stone'].usage.sceneId, 'scene', 'the scene the picks were taken on, kept on the card (S14)')
      offScreen(await rolled(cast), 'another scene viewed since the picks were taken (S14)')
      // Vex, put back as the cast ended, on a canvas that no longer draws it: none targeted.
      nothingRolled(cast.id, 'S14', [])
    } finally {
      Hooks.off('midi-qol.preWaitForDamageRoll', moving)
      viewScene('scene')
    }
    done(await rolled(cast), 'sent again, back on the scene (S14)')
    await ended(cast.id)
    assert.deepEqual([savesAt(13), hurt()], [BOTH, BOTH], 'its saves and damage, back on the scene (S14)')
    ok("the scene an area's picks are on is read with them: the Gamemaster moving as it's cast, the card keeps theirs, the damage is refused while they're away, and made once back (S14)")
  } finally {
    putBack()
    await game.settings.set('sending-stone', 'offCanvasTargets', false)
    delete game.scenes
    midi.placeTemplateButton = false
    Object.assign(midi.settings, { autoTarget: kept.autoTarget })
    midi.inArea = kept.inArea
    lyra.system.spells.spell2.value = kept.slots
    lyra.system.spells.spell1.value = kept.firstSlots
    delete shatter._data.midiProperties
  }
}

// ---- Item 121: more targets than a use's count, from an app that says it sends them ----
const { heartbeat } = await import(`${MODULE}/scripts/heartbeat.mjs`)
const settle = () => new Promise(resolve => realSetTimeout(resolve, 320))
// How many of Lyra's sheets were posted since an event: once as many as are wanted have come, or a
// while longer where none is.
const lyraSheets = async (from, want) => {
  const posted = () => app.events.slice(from).filter(e => (e.type === 'character.updated') && (e.data.character.id === 'lyra')).length
  if (want > 0) await until(() => posted() >= want, `${want} of Lyra's sheets`)
  await settle()
  if (want === 0) await settle()
  return posted()
}
// The port's actor is no Foundry document, so the module hears nothing of a concentration the port
// begins or ends, and the sheet last told may hold one she no longer has, or lack one she has.
// Ending them, and telling the module of a change to Lyra as Foundry's hook would, brings it up to
// date before the sheets an answer posts are counted.
const toldUpToDate = async () => {
  for (const effect of [...lyra.concentration.effects.values()]) await lyra.endConcentration(effect.id)
  await Hooks.callAll('updateActor', lyra, {}, {}, game.user.id)
  await until(() => !lastSheet().concentration?.effects?.length, "Lyra's sheet without her concentrations")
  await lyraSheets(app.events.length, 0)
}
// The app's answer to a heartbeat, the clock moved past the next beat.
const answer = async said => {
  app.answers['camp-a'] = said
  const from = app.events.length
  clock += 31_000
  heartbeat()
  await until(() => app.events.slice(from).some(e => e.type === 'bridge.heartbeat'), 'the heartbeat')
  await settle()
}
// Midi's Requires Targets, saved as its settings window saves them, a world setting's hooks called;
// how many of Lyra's sheets followed.
const savedSettings = new Set()
const midiConfig = async (rule, want = 0) => {
  const before = app.events.length
  const key = 'midi-qol.ConfigSettings'
  midi.settings.requiresTargets = rule
  await Hooks.callAll(savedSettings.has(key) ? 'updateSetting' : 'createSetting', { key })
  savedSettings.add(key)
  return lyraSheets(before, want)
}
const made = (result, why) => assert.equal(result.status, 'done', `${why}: ${JSON.stringify(result)}`)
const refused = (result, why) => assert.deepEqual([result.status, result.reason], ['failed', 'target'], `${why}: ${JSON.stringify(result)}`)
// How many a use was made at: in Midi's workflow, or on dnd5e's card.
const madeAt = id => (MIDI ? idsOf(workflowOf(id).targets) : useCard(id).flags.dnd5e.targets.map(t => t.uuid)).length
const foes = [target('cb-gob'), target('cb-ogre'), target('cb-hob'), target('cb-kob')]

// L1: the hello says the module takes more targets, last of its rolls; the item-114 block above, its
// app older, was refused more, as before.
// Changed on purpose (module 0.59.0, item 132): `transforms` after it, last.
// Changed on purpose (module 0.61.0, item 135): and `gmCreatures` after that, last.
// Changed on purpose (module 0.61.0, item 174): `asIsTargets` after that, last.
// Changed on purpose (module 0.61.0, item 175): `areaCheck` after that, last.
// Changed on purpose (module 0.64.0, item 203): `heldUses` after that, last.
const rollsSaid = app.events.filter(e => (e.type === 'bridge.hello') && (e.campaign.id === 'camp-a')).at(-1).data.features.rolls
assert.deepEqual([rollsSaid.moreTargets, Object.keys(rollsSaid).slice(-6)], [true, ['moreTargets', 'transforms', 'gmCreatures', 'asIsTargets', 'areaCheck', 'heldUses']],
  'the hello says moreTargets, then transforms, then gmCreatures, then asIsTargets, then areaCheck, then heldUses last')
// L7, an older app: an area attack past its count refused.
if (MIDI) fresh()
refused(await attack('spray', 'spray-attack', { targets: foes.slice(0, 3), slot: 'spell1' }), 'an area attack at three, its count 2, from an older app')
ok("the hello's rolls end with moreTargets, true; an older app is refused more than a count, a use's and an area attack's")

// M1: an older app is sent no mark, though under MIDI=1 the formula Blesses are Midi's to hold.
assert.equal(JSON.stringify(lastSheet()).includes('"capped"'), false, 'no mark for an older app')
ok('an older app is sent no mark of the counts the game holds')

// M2: the reader turned on. Under Midi-QOL the sheet is posted again, once, with its marks; without
// it nothing is marked, so the sheet is built as it was and nothing is posted.
{
  await toldUpToDate()
  let from = app.events.length
  await answer(READS)
  assert.equal(await lyraSheets(from, MIDI ? 1 : 0), MIDI ? 1 : 0, 'the sheet again where turning the reader on changes it')
  if (!MIDI) assert.equal(JSON.stringify(lastSheet()).includes('"capped"'), false, 'no mark without Midi-QOL')
  from = app.events.length
  await answer(READS)
  assert.equal(await lyraSheets(from, 0), 0, 'nothing again for the same answer')
  ok(MIDI ? "an answer that turns the reader on posts Lyra's sheet again, once, with its marks; the same answer again, nothing"
    : 'an answer that turns the reader on posts nothing without Midi-QOL, whose sheet marks nothing; the same answer again, nothing')
}

if (MIDI) {
  // M3: where Midi holds a count, Requires Targets "none": a count it reads as a formula.
  const targetsOf = id => spellOf(id).activity.targets
  const capped = targets => Boolean(targets && ('capped' in targets))
  const featureOf = id => lastSheet().features.flatMap(section => section.features).find(entry => entry.id === id)
  const inventoryOf = id => lastSheet().inventory.sections.flatMap(section => section.items).find(entry => entry.id === id)
  const freeCast = () => spellOf('8dzaFree').activities.find(entry => entry.id === 'blessFreeCast').activity.targets
  for (const [id, which] of BLESSES) {
    assert.deepEqual(targetsOf(id), { self: false, area: false, count: 3, perLevel: 1, affects: 'creature', fromSelf: false, capped: true }, `${which}, marked`)
  }
  const marks = () => ({
    plain: capped(targetsOf('blessThree000000')), spray: capped(spellOf('spray').attackArea), ring: capped(targetsOf('ring')),
    ward: capped(targetsOf('ward')), wisps: capped(featureOf('wisps').activity.targets), wispsOwn: capped(featureOf('wispsOwn').activity.targets),
    free: capped(freeCast()), wand: capped(inventoryOf('sparks-wand').activity.targets), copy: capped(targetsOf('sparks')),
    mirror: capped(targetsOf('mirror')), help: capped(targetsOf('help')),
  })
  // The two never marked are what they're meant to be: used on its user alone, with a count of 1;
  // at allies, with none.
  const shapeOf = ({ self, count }) => ({ self, count })
  assert.deepEqual([shapeOf(targetsOf('mirror')), shapeOf(targetsOf('help'))], [{ self: true, count: 1 }, { self: false, count: null }], 'Mirror Guard and Helping Hands as built')
  const formulas = { plain: false, spray: false, ring: false, ward: false, wisps: false, wispsOwn: true, free: true, wand: true, copy: true, mirror: false, help: false }
  assert.deepEqual(marks(), formulas, 'marked where Midi reads a formula')
  ok("under Midi-QOL, the uses Midi holds to a count it reads as a formula are marked: dnd5e's Blesses, a feature's own count, a free casting of a Bless, a wand's Cast and its copy; not a plain count, a sum Midi doesn't read, nor one used on its user alone")

  // M4: Requires Targets, saved in Midi's settings window: "always" marks every count but its
  // user's alone, with a count or without, and posts the sheet once, never one with no count;
  // "combat" marks as before, once; "tokens" and "none" change no mark, and post nothing.
  try {
    assert.equal(await midiConfig('always', 1), 1, 'the sheet again for "always"')
    assert.deepEqual(marks(), { ...formulas, plain: true, spray: true, ring: true, wisps: true }, 'marked while Requires Targets is "always"')
    assert.equal(await midiConfig('combat', 1), 1, 'the sheet again for "combat"')
    assert.deepEqual(marks(), formulas, 'marked as before under "combat"')
    assert.equal(await midiConfig('tokens', 0), 0, 'nothing again for "tokens"')
    assert.equal(await midiConfig('none', 0), 0, 'nothing again for "none"')
  } finally {
    await midiConfig('none')
  }
  ok('under Midi-QOL, Requires Targets "always" marks every count but one used on its user alone, even one whose affects carries a count, and never a use with no count, the sheet posted once; back to "combat", as before, once; "tokens" and "none", nothing posted')
}

// L2: to an app that answers moreTargets 1, a plain "3" at four, at 1st and 2nd, and at three with
// its caster: as Foundry takes any number. Lyra's own token is drawn, so all four reach Midi.
for (const slot of ['spell1', 'spell2']) {
  const cast = await use('blessThree000000', 'dnd5eactivity000', { targets: four, slot })
  made(cast, `a plain "3" at four, ${slot}`)
  assert.equal(madeAt(cast.id), 4, `a plain "3" at four, ${slot}: made at all four`)
}
const withSelf = await use('blessThree000000', 'dnd5eactivity000', { targets: four.slice(0, 3), self: true, slot: 'spell1' })
made(withSelf, 'a plain "3" at three and its caster')
assert.equal(madeAt(withSelf.id), 4, 'a plain "3" at three and its caster: made at all four')
ok(`to an app that answers moreTargets 1, a spell counting a plain 3 is made at four, at 1st and 2nd level, and at three with its caster${MIDI ? ', all in Midi\'s workflow' : ', all on its card'}`)

// L3: still none for one used on its user alone, and none twice.
refused(await use('ward', 'ward-self', { targets: [target('cb-vex')] }), 'one used on its user alone, at a target')
refused(await use('blessThree000000', 'dnd5eactivity000', { targets: [target('cb-vex'), target('cb-vex')], slot: 'spell1' }), 'the same target twice')
ok('one used on its user alone is still refused any target, and none is taken twice')

// L4: dnd5e's own 2014 Bless, its count a formula on the spell, at five at 2nd: Foundry takes them;
// Midi-QOL refuses them, so the module refuses them first, nothing spent, no warning of Midi's.
{
  const slots = lyra.system.spells.spell2.value
  const warned = screen.notifications.length
  const five = await use('8dzaICjGy6mTUaUr', 'dnd5eactivity000', { targets: [...four, target('cb-kob')], slot: 'spell2' })
  if (MIDI) {
    refused(five, 'a formula count, past it, under Midi')
    assert.equal(screen.notifications.slice(warned).includes('midi-qol.wrongNumberTargets'), false, 'refused before Midi warned')
    assert.equal(lyra.system.spells.spell2.value, slots, 'no slot spent')
  } else {
    made(five, 'a formula count, past it, through dnd5e')
    assert.equal(madeAt(five.id), 5, 'on its card, all five')
  }
  ok(MIDI ? 'past a count Midi-QOL reads as a formula, as dnd5e\'s own Bless\'s, refused beforehand: no slot spent, no warning of Midi\'s' : 'past a count written as a formula, through dnd5e alone, made at all five')
}

// L5: Midi-QOL's Requires Targets, as it applies at cast: past a plain "3" refused while it does.
if (MIDI) {
  assert.equal(lyra.inCombat, true, 'Lyra fights in the encounter the Gamemaster has up')
  try {
    for (const [rule, takes] of [['always', false], ['tokens', false], ['combat', false], ['none', true]]) {
      await midiConfig(rule)
      const cast = await use('blessThree000000', 'dnd5eactivity000', { targets: four, slot: 'spell1' })
      if (takes) made(cast, `Requires Targets "${rule}"`)
      else refused(cast, `Requires Targets "${rule}"`)
    }
  } finally {
    await midiConfig('none')
  }
  ok('under Midi-QOL, past a plain count refused while Requires Targets applies, "always", "tokens" with tokens on the scene, "combat" with the caster in a fight; made with it "none"')
}

// L9: items 101 and 124 (module 0.57.0), Requires Targets "combat" read as Midi reads it: Lyra only
// in a second encounter, never begun and not up, as linked to the scene viewed, to another and to
// none; then back in the encounter up.
if (MIDI) {
  const order = [...fight.combatants.entries()]
  const cbLyra = fight.combatants.get('cb-lyra')
  fight.combatants.delete('cb-lyra')
  const second = combat('second')
  second.active = false
  combatant(second, 'cb2-lyra', lyra, { token: tokens.lyra })
  try {
    await midiConfig('combat')
    assert.equal(lyra.inCombat, false, 'Lyra not in the encounter the Gamemaster has up, by Foundry\'s reading')
    for (const [link, refusedHere] of [['scene', true], ['ridge', false], [null, true]]) {
      second._source.scene = link
      const warned = screen.notifications.length
      const slots = lyra.system.spells.spell1.value
      const past = await use('blessThree000000', 'dnd5eactivity000', { targets: four, slot: 'spell1' })
      const none = await use('blessThree000000', 'dnd5eactivity000', { targets: [], slot: 'spell1' })
      if (refusedHere) {
        refused(past, `past a plain "3", the second encounter linked to ${link}`)
        refused(none, `at no one, the second encounter linked to ${link}`)
        assert.deepEqual(screen.notifications.slice(warned).filter(n => String(n).startsWith('midi-qol.')), [], `no warning of Midi's, linked to ${link}`)
        assert.equal(lyra.system.spells.spell1.value, slots, `no slot spent, linked to ${link}`)
      } else {
        made(past, `past a plain "3", the second encounter linked to ${link}`)
        made(none, `at no one, the second encounter linked to ${link}`)
        assert.deepEqual([madeAt(past.id), madeAt(none.id)], [4, 0], `made at four and at no one, linked to ${link}`)
      }
    }
    // Back in the encounter up, the second gone: refused at no one (L5 has past a count).
    fight.combatants.clear()
    for (const [id, cb] of order) fight.combatants.set(id, cb)
    game.combats.delete('second')
    refused(await use('blessThree000000', 'dnd5eactivity000', { targets: [], slot: 'spell1' }), 'at no one, in the encounter up')
  } finally {
    fight.combatants.clear()
    for (const [id, cb] of order) fight.combatants.set(id, cb)
    assert.equal(fight.combatants.get('cb-lyra'), cbLyra, 'Lyra back in the fight')
    game.combats.delete('second')
    await midiConfig('none')
  }
  ok('under Midi-QOL, Requires Targets "in combat" read as Midi reads it: a caster only in an encounter other than the one up, never begun, linked to the scene viewed or to none, refused beforehand past a plain count and at no one, nothing spent and no warning of Midi\'s; linked to another scene, made; in the encounter up, refused at no one')
}

// L10: who is in a fight as Midi reads one, called directly: an encounter of its own, linked to the
// scene viewed and not up, its tokens and ids its own, where a Wolf's combatant stored its token
// and its base actor's id. A druid's combatant, in the encounter up, stored her id, its actor now
// her form, as core's follows the token: Foundry's `inCombat` finds the form by it, as
// activity5e.mjs's and transform5e.mjs's read it (the encounter up, by its combatant's actor now)
// [core, unverified], and Midi's reading doesn't, so the module reading `inCombat` beside Midi's
// would show here.
if (MIDI) {
  const { midiRequiresTargets } = await import(`${MODULE}/scripts/target-counts.mjs`)
  const third = combat('third')
  third.active = false
  const form = { id: 'form', uuid: 'Actor.form', inCombat: true }
  combatant(third, 'cb3-wolf', null, { actorId: 'wolfBase', tokenId: 'tok-wolfA' })
  combatant(fight, 'cb-druid', form, { actorId: 'druid' })
  try {
    const rule = { requiresTargets: 'combat' }
    const rows = [
      ['a token\'s own creature, by its token', { id: 'wolfBase', uuid: 'Scene.scene.Token.tok-wolfA.Actor.wolfBase' }, true],
      ['another token of the same actor, though a combatant stored its id', { id: 'wolfBase', uuid: 'Scene.scene.Token.tok-wolfB.Actor.wolfBase' }, false],
      ['the world actor, by the actor id stored', { id: 'wolfBase', uuid: 'Actor.wolfBase' }, true],
      ['a Wild Shape form, though Foundry\'s inCombat finds it by its druid\'s combatant in the encounter up', form, false],
      ['the druid, by the actor id stored', { id: 'druid', uuid: 'Actor.druid' }, true],
      ['no actor', null, false],
    ]
    for (const [what, actor, fights] of rows) assert.equal(midiRequiresTargets(actor, rule), fights, what)
  } finally {
    fight.combatants.delete('cb-druid')
    game.combats.delete('third')
  }
  ok("who is in a fight as Midi reads one: a token's own creature by its token alone, a world actor by the actor id its combatant stored, a Wild Shape form not by the combatant that stored its druid's, though Foundry's inCombat finds it there")
}

// L6: an area around its user, past its plain count of 2: made at all four picked, Midi's template
// trim notwithstanding, put back as Midi confirms them.
{
  if (MIDI) fresh()
  const ring = await use('ring', 'ring-save', { targets: foes })
  made(ring, 'an area around its user at four, its count 2')
  const picked = ['tok-goblin', 'tok-hobgoblin', 'tok-kobold', 'tok-ogre']
  if (MIDI) {
    const workflow = workflowOf(ring.id)
    assert.equal(atConfirm.get(workflow).length, 2, "Midi's template trim kept two")
    assert.deepEqual([idsOf(workflow.targets), savesAt(16)], [picked, picked], 'all four in its workflow, asked their saves')
  } else {
    assert.equal(madeAt(ring.id), 4, 'all four on its card')
    assert.equal(screen.templates, 0, 'nothing placed')
  }
  ok(`an area around its user is made at more than its count${MIDI ? ', all four in Midi\'s workflow and asked their saves, though its template trim kept two' : ', all four on its card, nothing placed'}`)
}

// L7: an area attack past its count, to an app that answers moreTargets 1.
if (MIDI) fresh()
const sprayed = await attack('spray', 'spray-attack', { targets: foes.slice(0, 3), slot: 'spell1' })
made(sprayed, 'an area attack at three, its count 2')
assert.equal(madeAt(sprayed.id), 3, 'made at all three')
ok('an area attack is made at more than its count, to an app that answers moreTargets 1')

// L8: the app's answer read only as a whole number of 1 or more, as quiet and summons are.
for (const [said, takes] of [[2, true], [true, false], ['1', false], [0, false], [1.5, false], [undefined, false], [1, true]]) {
  await answer((said === undefined) ? OLDER : { ...OLDER, moreTargets: said })
  const cast = await use('blessThree000000', 'dnd5eactivity000', { targets: four, slot: 'spell1' })
  if (takes) made(cast, `moreTargets ${JSON.stringify(said)}`)
  else refused(cast, `moreTargets ${JSON.stringify(said)}`)
}
ok('moreTargets read as a whole number of 1 or more: 2 and 1 take more; true, "1", 0, 1.5 and nothing do not')

// M5: the reader turned off, the sheet posted again without its marks where it had any; then a
// hello answered moreTargets 1, which forgets what was told, its sheets posted once after it.
{
  await toldUpToDate()
  let from = app.events.length
  await answer(OLDER)
  assert.equal(await lyraSheets(from, MIDI ? 1 : 0), MIDI ? 1 : 0, 'the sheet again where turning the reader off changes it')
  assert.equal(JSON.stringify(lastSheet()).includes('"capped"'), false, 'no mark once the reader is off')
  const { HELLO_WANTED_HOOK } = await import(`${MODULE}/scripts/constants.mjs`)
  from = app.events.length
  app.answers['camp-a'] = READS
  await Hooks.callAll(HELLO_WANTED_HOOK, 'camp-a')
  await until(() => app.events.slice(from).some(e => (e.type === 'bridge.hello') && (e.campaign?.id === 'camp-a')), 'the hello')
  assert.equal(await lyraSheets(from, 1), 1, "the hello's sheet, once")
  assert.equal(JSON.stringify(lastSheet()).includes('"capped"'), MIDI, MIDI ? 'with its marks' : 'with no mark without Midi-QOL')
  ok(MIDI ? "an answer that turns the reader off posts Lyra's sheet again, unmarked; a hello answered moreTargets 1, her sheet once, marked"
    : "an answer that turns the reader off posts nothing without Midi-QOL; a hello answered moreTargets 1, Lyra's sheet once, unmarked")
}

console.log(`targets${MIDI ? ' (Midi)' : ''}${DND5E6 ? ' (dnd5e 6)' : ''}: done, ${oks} ok`)
process.exit(0)
