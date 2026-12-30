// dnd5e's chat messages (module 0.30.0, its contract §3.7 F4): typed, with what they are in `system`
// (data/chat-message/_module.mjs), told, and their raw `system` sent with GM-only details on alone.
// Run with --import ./unref-timers.mjs --import ./dnd5e-register.mjs. The world is results-world.mjs;
// each message is made by dnd5e's own data model of its type, its origin a document as prepared, an id
// as stored. Module 0.31.0: with Hit/miss and save results in the app Always, outcomes told. Module
// 0.62.0 (item 183): the module's own attack, damage and card, its dnd5e flags on each, told by their
// type.
import assert from 'node:assert/strict'
import { d20, damage, descriptor, goblin, midiSettings, ok, settings, speakerOf, start, thorin, throwing, vex, withSettings } from './results-world.mjs'

const { told } = await start()
settings.set('gmContent', false)
settings.set('attackRollVisibility', 'hideAC')
settings.set('challengeVisibility', 'player')

/** dnd5e's typed message, by its own data model: `origin` the message it came of. */
const typed = (type, { origin, ...system }, fields = {}) => (
  ChatMessage.create({ type, system: { ...system, ...(origin && { origin: origin.id }) }, flags: {}, ...fields }))
const target = (who, ac) => ({ ac, actor: who.uuid, img: `${who.id}.webp`, name: who.name, token: `Scene.s.Token.t${who.id}` })

// ---- An attack ----
const attack = await typed('attack', {
  activity: { id: 'atk', name: 'Attack', type: 'attack', uuid: 'Actor.thorin.Item.axe.Activity.atk' },
  item: { id: 'axe', name: 'Battleaxe', type: 'weapon', uuid: 'Actor.thorin.Item.axe' },
  targets: [target(vex, 14), target(thorin, 20), target(vex, null)],
}, { author: 'alice', speaker: speakerOf(thorin), rolls: [await d20(12, { attack: true })] })
// Since module 0.60.0 (item 118): Thorin holds the Battleaxe, which the card is found to be of as dnd5e
// finds it, by its id on his actor (dice-core.mjs's getAssociatedItem, on every message), its name
// sent. A Map, as the stand-in reads `items.get` alone.
const axe = { id: 'axe', name: 'Battleaxe', type: 'weapon', uuid: 'Actor.thorin.Item.axe', system: {} }
thorin.items = new Map([[axe.id, axe]])
let sent = told(attack)
assert.equal(sent.dnd5e.messageType, 'attack')
assert.deepEqual(sent.dnd5e.roll, { type: 'attack' })
assert.deepEqual(sent.dnd5e.item, { id: 'axe', uuid: 'Actor.thorin.Item.axe', type: 'weapon', name: 'Battleaxe' })
assert.deepEqual(sent.dnd5e.targets, [
  { name: 'Vex', uuid: 'Actor.vex', outcome: 'hit' },
  { name: 'Thorin', uuid: 'Actor.thorin', outcome: 'miss' },
  { name: 'Vex', uuid: 'Actor.vex', outcome: 'miss' },
], 'total cover a miss, as dnd5e 6 draws it')
await withSettings({ attackRollVisibility: 'none' }, () => assert.ok(told(attack).dnd5e.targets.every(t => !('outcome' in t)), 'Hide all'))
ok("a dnd5e 6 attack is told from `system`: its kind, item and targets, each hit or missed under Show only results, total cover a miss; nothing under Hide all")
// Deleted, the axe is found no more: the card stored none of its data, so dnd5e finds no item, and no
// name is sent. Then Thorin as he was, with no items.
thorin.items.delete(axe.id)
assert.deepEqual(told(attack).dnd5e.item, { id: 'axe', uuid: 'Actor.thorin.Item.axe', type: 'weapon', name: null }, 'the axe deleted: no item found, no name')
delete thorin.items
ok("since module 0.60.0 (item 118): the attack's item found as dnd5e finds it, its name sent; once deleted, none")

// ---- A save, by its origin ----
const gmCard = await ChatMessage.create({ author: 'gm', speaker: { actor: null, alias: 'Gamemaster' }, content: '' })
const aliceCard = await ChatMessage.create({ author: 'alice', speaker: speakerOf(thorin), content: '' })
const save = (origin, natural, fields = {}) => d20(natural, { formula: '1d20 + 2', target: 13 })
  .then(roll => typed('save', { ability: 'dex', type: 'ability', origin, targets: [], ...fields }, { author: 'alice', speaker: speakerOf(thorin), rolls: [roll] }))
assert.deepEqual(told(await save(aliceCard, 15)).dnd5e.save, { target: 'Actor.thorin', outcome: 'success' }, "a player's card")
assert.deepEqual(told(await save(gmCard, 15)).dnd5e.save, { target: 'Actor.thorin' }, "the Gamemaster's, under player")
assert.equal(told(await save(gmCard, 15)).dnd5e.originatingMessage, gmCard.id)
assert.deepEqual(told(await save(null, 15)).dnd5e.save, { target: 'Actor.thorin', outcome: 'success' }, 'no origin: the roll itself, a player\'s')
const concentration = await save(gmCard, 15, { type: 'concentration', ability: 'con' })
await withSettings({ challengeVisibility: 'all' }, () => assert.deepEqual(told(concentration).dnd5e.save, { target: 'Actor.thorin', outcome: 'success' }, 'concentration'))
const death = await save(null, 15, { type: 'death', ability: undefined })
assert.equal(told(death).dnd5e.roll.type, 'death')
assert.equal(told(death).dnd5e.save, undefined, 'a death save is no save')
ok("a dnd5e 6 save is told by `system.origin`: a player's card shows everyone, the Gamemaster's no player under Show only from other players, and none, the roll itself; concentration's among them, never a death save")
// The card's id alone, whether it's still there or not: dnd5e gives the card itself, or null once it's deleted. A turn's
// card names there what it tells of, a combat and a combatant (turn-message-data.mjs:27-30), which is no card.
const swept = await ChatMessage.create({ author: 'alice', speaker: speakerOf(thorin), content: '' })
const sweptSave = await save(swept, 15)
game.messages.delete(swept.id)
assert.deepEqual([sweptSave.system.origin, told(sweptSave).dnd5e.originatingMessage], [null, swept.id], 'its card deleted since')
const turn = await ChatMessage.create({ author: 'gm', speaker: { actor: null, alias: 'Gamemaster' }, content: '', type: 'turn', system: { origin: { combat: 'fightfightfight1', combatant: 'thorinthorinthor' } } })
assert.deepEqual([turn.system.origin.combat, told(turn).dnd5e.messageType, told(turn).dnd5e.originatingMessage], ['fightfightfight1', 'turn', null], "a turn's card")
ok("since module 0.65.0: a message says the id of the card it was rolled from, once that's deleted too; a turn's card, which names a combat there, says none")

// ---- A check ----
const skill = await d20(16, { target: 15 }).then(roll => typed('check', { ability: 'wis', skill: 'prc', tool: null, type: 'ability', origin: aliceCard, targets: [] }, { author: 'alice', speaker: speakerOf(thorin), rolls: [roll] }))
sent = told(skill)
assert.deepEqual(sent.dnd5e.roll, { type: 'skill', ability: 'wis', skillId: 'prc' })
assert.deepEqual(sent.dnd5e.check, { target: 'Actor.thorin', outcome: 'success' })
assert.equal(sent.dnd5e.save, undefined)
const tool = await d20(3, { target: 15 }).then(roll => typed('check', { ability: 'dex', skill: null, tool: 'thief', type: 'ability', origin: aliceCard, targets: [] }, { author: 'alice', speaker: speakerOf(thorin), rolls: [roll] }))
assert.deepEqual(told(tool).dnd5e.roll, { type: 'tool', ability: 'dex', toolId: 'thief' })
assert.deepEqual(told(tool).dnd5e.check, { target: 'Actor.thorin', outcome: 'failure' })
const initiative = await d20(10).then(roll => typed('check', { ability: 'dex', type: 'initiative', targets: [] }, { speaker: speakerOf(thorin), rolls: [roll] }))
assert.equal(told(initiative).dnd5e.roll, null, 'initiative is no check')
assert.equal(told(initiative).dnd5e.check, undefined)
ok("a dnd5e 6 check with `system.skill` is a skill's, with `system.tool` a tool's, told in `check` as a save is; initiative is none")

// ---- `system`, with GM-only details alone ----
const usage = await typed('usage', {
  buttons: [
    { action: 'rollSave', dataset: { dc: 15, ability: 'dex' }, label: { hidden: 'DEX Saving Throw', value: 'DC 15 DEX Saving Throw' }, icon: 'x' },
    { action: 'rollDamage', label: { value: 'Damage' } },
  ],
  targets: [target(vex, 14)],
}, { author: 'gm', speaker: { actor: null, alias: 'Gamemaster' } })
for (const challengeVisibility of ['none', 'player', 'all']) {
  await withSettings({ challengeVisibility, attackRollVisibility: 'all' }, () => {
    for (const message of [usage, attack]) {
      sent = told(message)
      assert.equal(sent.system, null)
      assert.ok(!/"(?:ac|dc)"/.test(JSON.stringify(sent)), JSON.stringify(sent))
    }
  })
}
sent = await withSettings({ gmContent: true }, () => told(usage))
assert.deepEqual([sent.system.targets[0].ac, sent.system.buttons[0].dataset.dc, sent.system.buttons[0].label.value], [14, 15, 'DC 15 DEX Saving Throw'])
ok("since module 0.65.0: a dnd5e message's raw `system` is sent with GM-only details on alone, as it is; else null, and no armor class or DC anywhere in the message")

// ---- dnd5e's prompts: a roll request and a concentration check ----
// Each has its DC on the button itself (D6 data/chat-message/prompt-message-data.mjs:28-66;
// enrichers.mjs:1778-1814), and no text: each client draws its labels, with the DC only where it shows
// them (:86-100). Posted by the Gamemaster, as a request is, and whispered to the owners of a
// concentrating actor, as dnd5e whispers its check (documents/actor/actor.mjs:1249-1262).
const LABELS = { save: 'Dexterity saving throw', skill: 'Wisdom (Perception) check', concentration: 'Concentration', endConcentration: 'Break Concentration' }
dnd5e.enrichers = { createRollLabel: ({ type, dc, hideDC }) => `${(dc && !hideDC) ? `DC ${dc} ` : ''}${LABELS[type] ?? ''}` }
const prompt = (system, fields) => typed('prompt', system, fields)
const byGm = { author: 'gm', speaker: { actor: null, alias: 'Gamemaster' } }
const requested = await prompt({ broadcast: true, buttons: [{ type: 'save', ability: 'dex', dc: 17, format: 'long', visibility: 'all' }] }, byGm)
const checked = await prompt({ broadcast: true, buttons: [{ type: 'skill', ability: 'wis', skill: 'prc', dc: 12, format: 'long', visibility: 'all' }] }, byGm)
const hers = { author: 'gm', speaker: speakerOf(thorin), whisper: ['alice'] }
const concentrating = await prompt({ broadcast: false, buttons: [{ dc: 13, format: 'short', type: 'concentration', ability: 'con', visibility: 'all' }] }, hers)
const breaking = await prompt({ broadcast: false, buttons: [{ type: 'endConcentration', visibility: 'all' }] }, hers)
const said = message => { const { text, ask, system } = told(message); return [text, ask, system] }
for (const challengeVisibility of ['none', 'player']) {
  await withSettings({ challengeVisibility }, () => {
    assert.deepEqual(said(requested), ['Dexterity saving throw', { type: 'save', abilities: ['dex'] }, null], challengeVisibility)
    assert.deepEqual(said(checked), ['Wisdom (Perception) check', { type: 'check', checks: [{ type: 'skill', ability: 'wis', skill: 'prc' }] }, null], challengeVisibility)
    assert.deepEqual(said(concentrating), ['Concentration', null, null], challengeVisibility)
  })
}
await withSettings({ challengeVisibility: 'all' }, () => {
  assert.deepEqual(said(requested), ['DC 17 Dexterity saving throw', { type: 'save', abilities: ['dex'], dc: 17 }, null])
  assert.deepEqual(said(checked)[1].dc, 12)
  assert.deepEqual(said(concentrating), ['DC 13 Concentration', null, null])
})
assert.deepEqual(said(breaking), ['Break Concentration', null, null])
assert.deepEqual(told(concentrating).audience.characters, ['thorin'], 'whispered to its owner')
await withSettings({ gmContent: true }, () => assert.deepEqual([requested, concentrating].map(message => told(message).system.buttons[0].dc), [17, 13]))
// A check on Honor: asked of an app that reads checks on any ability, of no other.
{
  const { noteAnyAbilityFormat } = await import(`${process.env.MODULE_DIR}/scripts/check-abilities.mjs`)
  CONFIG.DND5E.abilities.hon = { label: 'Honor', abbreviation: 'hon' }
  const honor = await prompt({ broadcast: true, buttons: [{ type: 'check', ability: 'hon', dc: 12, format: 'long', visibility: 'all' }] }, byGm)
  assert.equal(told(honor).ask, null)
  noteAnyAbilityFormat('camp-a', { anyAbility: 1 })
  assert.deepEqual(told(honor).ask, { type: 'check', checks: [{ type: 'check', ability: 'hon' }] })
  noteAnyAbilityFormat('camp-a', {})
  delete CONFIG.DND5E.abilities.hon
}
ok("since module 0.65.0: dnd5e's prompts say what they ask, in its own words, with a DC only where Challenge Visibility shows it, and a request asks it of the app, a check on Honor of one that reads any ability; a concentration check and Break Concentration ask nothing in chat")

// ---- What else dnd5e says of itself ----
const shownItem = concealed => typed('item', { item: { id: 'stone', name: 'Stone’s Endurance', type: 'feat', uuid: 'Actor.thorin.Item.stone' }, description: '<p>Focus your stone to shrug off injury.</p>', concealed }, { title: 'Stone’s Endurance', ...byGm })
assert.equal(told(await shownItem(false)).text, 'Focus your stone to shrug off injury.')
const concealed = await shownItem(true)
assert.ok(!JSON.stringify(told(concealed)).includes('shrug'), 'concealed from players')
assert.equal(await withSettings({ gmContent: true }, () => told(concealed).text), 'Focus your stone to shrug off injury.')
ok("since module 0.65.0: an item with nothing to use says its description, as dnd5e's card shows it, but never one the Gamemaster conceals")
const ended = await typed('save', { type: 'death', outcome: 'revive', targets: [] }, { author: 'alice', speaker: speakerOf(thorin), rolls: [await d20(20)] })
assert.deepEqual(told(ended).dnd5e.roll, { type: 'death', outcome: 'revive' })
assert.deepEqual(told(death).dnd5e.roll, { type: 'death' })
ok('since module 0.65.0: a death save that ends them says how, as dnd5e writes it on the save')
throwing(4)
game.time ??= { worldTime: 0 }
const day = await typed('timePassed', { changes: [{ uuid: goblin.uuid, deltas: { deleted: [{ name: 'Hidden Amulet' }] } }] }, { ...byGm, title: 'Passage of Time', content: 'A new day has begun.', rolls: [await new CONFIG.Dice.BasicRoll('1d6').evaluate()] })
sent = told(day)
assert.deepEqual([sent.text, sent.rolls, sent.system], ['A new day has begun.', [], null])
assert.equal((await withSettings({ gmContent: true }, () => told(day))).rolls.length, 1)
ok("since module 0.65.0: a day's passing says so, and nothing of what each creature regained")
{
  // Another module's own type, its data made from dnd5e's use, as Midi-QOL 14.7's card may be.
  const own = CONFIG.ChatMessage.dataModels
  CONFIG.ChatMessage.dataModels = { ...own, 'midi-qol.usage': class extends own.usage { } }
  const theirs = await ChatMessage.create({ type: 'midi-qol.usage', flags: {}, ...byGm, system: { targets: [target(vex, 14)] } })
  sent = told(theirs)
  assert.deepEqual([sent.type, sent.dnd5e.messageType, sent.dnd5e.targets, sent.system], ['midi-qol.usage', 'usage', [{ name: 'Vex', uuid: 'Actor.vex' }], null])
  CONFIG.ChatMessage.dataModels = own
}
ok("since module 0.65.0: another module's card made from dnd5e's use is told as dnd5e's use")
{
  const theirs = await ChatMessage.create({ ...byGm, content: 'Boom', flags: { dnd5e: { targets: { vex: true } } } })
  sent = told(theirs)
  assert.deepEqual([sent.text, sent.dnd5e.targets], ['Boom', []])
}
ok('a message whose dnd5e flags hold no list of targets is told all the same, with none')

// ---- A legendary resistance ----
const resisted = await save(aliceCard, 4, { resisted: true })
assert.deepEqual(told(resisted).dnd5e.save, { target: 'Actor.thorin', outcome: 'success' })
assert.deepEqual(told(await save(aliceCard, 4)).dnd5e.save, { target: 'Actor.thorin', outcome: 'failure' })
ok('a dnd5e 6 save resisted with a legendary resistance is a success')

// ---- Module 0.31.0: Hit/miss and save results in the app, Always ----
await withSettings({ chatResults: 'always', attackRollVisibility: 'none', challengeVisibility: 'none' }, async () => {
  sent = told(attack)
  assert.deepEqual(sent.dnd5e.targets, [
    { name: 'Vex', uuid: 'Actor.vex', outcome: 'hit' },
    { name: 'Thorin', uuid: 'Actor.thorin', outcome: 'miss' },
    { name: 'Vex', uuid: 'Actor.vex', outcome: 'miss' },
  ], 'every target told, under Hide all')
  assert.deepEqual(told(await save(gmCard, 15)).dnd5e.save, { target: 'Actor.thorin', outcome: 'success' }, "the Gamemaster's card, under Hide all: to everyone")
  assert.deepEqual(told(skill).dnd5e.check, { target: 'Actor.thorin', outcome: 'success' }, 'a check, to everyone')
  assert.deepEqual([usage, attack, requested, concentrating].map(message => told(message).system), [null, null, null, null])
})
ok('with Hit/miss and save results in the app Always and GM-only details off: every attack target told, and saves and checks to everyone, under Hide all; no `system`')

// ---- The module's own attack, damage and use card (item 183) ----
// The player's picks are in `system.targets` of a use's card, of its attack and of its damage from the
// app, and the card in `system.origin` (command-uses.mjs's dnd5eUse, dnd5eAttack and dnd5eDamage). A
// module before 0.65.0 wrote both in `flags.dnd5e` too, as here. Since module 0.62.0 each is told by its
// type, as dnd5e 6's own are, and since 0.65.0 its targets by its data alone, whatever its flags.
{
  const sources = {
    activity: { id: 'atk', img: 'atk.webp', name: 'Attack', type: 'attack', uuid: 'Actor.thorin.Item.axe.Activity.atk' },
    item: { id: 'axe', img: 'axe.webp', name: 'Battleaxe', type: 'weapon', uuid: 'Actor.thorin.Item.axe' },
  }
  const picks = [target(vex, 14), target(thorin, 20), target(vex, null)]
  const flagged = [descriptor(vex, 14), descriptor(thorin, 20), descriptor(vex, null)]
  const named = [{ name: 'Vex', uuid: 'Actor.vex' }, { name: 'Thorin', uuid: 'Actor.thorin' }, { name: 'Vex', uuid: 'Actor.vex' }]
  const fromApp = { author: 'alice', speaker: speakerOf(thorin) }
  const card = await typed('usage', { ...sources, targets: picks }, { ...fromApp, flags: { dnd5e: { targets: flagged } } })
  const own = { dnd5e: { originatingMessage: card.id, targets: flagged } }
  const ownAttack = await typed('attack', { ...sources, targets: picks }, { ...fromApp, rolls: [await d20(12, { attack: true })], flags: own })
  sent = told(ownAttack)
  assert.deepEqual([sent.dnd5e.messageType, sent.dnd5e.roll], ['attack', { type: 'attack' }], "the module's own attack, by its type")
  assert.equal(sent.dnd5e.originatingMessage, card.id, 'its card')
  assert.deepEqual(sent.dnd5e.targets, [
    { name: 'Vex', uuid: 'Actor.vex', outcome: 'hit' },
    { name: 'Thorin', uuid: 'Actor.thorin', outcome: 'miss' },
    { name: 'Vex', uuid: 'Actor.vex', outcome: 'miss' },
  ], 'each pick hit or missed, total cover a miss, as dnd5e 6 draws it')
  const ownDamage = await typed('damage', { ...sources, targets: picks }, { ...fromApp, rolls: [await damage('1d8 + 3', 'piercing', { section: null, thrown: [5] })], flags: own })
  sent = told(ownDamage)
  assert.deepEqual([sent.dnd5e.messageType, sent.dnd5e.roll, sent.dnd5e.originatingMessage], ['damage', { type: 'damage' }, card.id], 'its damage, by its type')
  assert.deepEqual(sent.dnd5e.targets, named, "the damage's targets the picks")
  sent = told(card)
  assert.deepEqual([sent.dnd5e.messageType, sent.dnd5e.roll], ['usage', null], 'its card, by its type')
  assert.deepEqual(sent.dnd5e.targets, named, "the card's targets the picks")
  ok("since module 0.62.0 (item 183): under dnd5e 6 the module's own attack, damage and card, with its flags on each, told by their type: the attack's picks hit or missed, total cover a miss, its card its origin; each one's targets the picks")

  // Since module 0.65.0: what a target that saves takes of a spell's damage, which dnd5e 6 keeps in `system.onSave`.
  for ( const onSave of ['half', 'none'] ) {
    const burst = await typed('damage', { ...sources, targets: picks, onSave }, { ...fromApp, rolls: [await damage('8d6', 'fire', { section: null, thrown: [1, 2, 3, 4, 5, 6, 1, 2] })] })
    assert.deepEqual(told(burst).dnd5e.roll, { type: 'damage', damageOnSave: onSave })
  }
  ok("since module 0.65.0: damage says what a target that saves takes of it, as dnd5e 6's `system.onSave` has it; none where it says nothing")

  // Since module 0.65.0 a card of the module's own is read as any other of dnd5e 6's, by the targets in
  // its `system`: where it names no one, as an enchantment's, it writes none there.
  const none = await typed('usage', { ...sources, targets: [target(goblin, 12)] }, { ...fromApp, flags: { dnd5e: { targets: [] } } })
  sent = told(none)
  assert.deepEqual([sent.dnd5e.messageType, sent.dnd5e.roll, sent.dnd5e.targets], ['usage', null, [{ name: 'Goblin', uuid: 'Actor.goblin' }]], "a card's targets, by its `system` alone")
  // A hit die from the app, with the module's roll flag alone (command-rolls.mjs's rollHitDie), as
  // dnd5e 6 types it, naming no targets.
  throwing(6)
  const hitDie = await typed('hitDie', { targets: [] }, { ...fromApp, rolls: [await new CONFIG.Dice.BasicRoll('1d10 + 2').evaluate()], flags: { dnd5e: { roll: { type: 'hitDie' } } } })
  sent = told(hitDie)
  assert.deepEqual([sent.dnd5e.messageType, sent.dnd5e.roll, sent.dnd5e.targets], ['hitDie', { type: 'hitDie' }, []], 'a hit die from the app, by its type')
  ok("since module 0.65.0 a card is told the targets its `system` names, whatever its flags name; since module 0.62.0 (item 183) a hit die from the app with the module's roll flag is told as dnd5e 6 types it")

  // A damage roll whose dnd5e flags name another kind, as a world module's or Midi-QOL's might:
  // told by its type, the flags' `messageType` and `roll` never read on a typed message.
  const otherKind = await typed('damage', { ...sources, targets: picks }, { ...fromApp, rolls: [await damage('1d8 + 3', 'piercing', { section: null, thrown: [5] })], flags: { dnd5e: { messageType: 'roll', roll: { type: 'attack' }, targets: flagged } } })
  sent = told(otherKind)
  assert.deepEqual([sent.dnd5e.messageType, sent.dnd5e.roll], ['damage', { type: 'damage' }], "flags naming another kind: told by its type, not the flags'")
  ok("since module 0.62.0 (item 183): under dnd5e 6 a typed message whose dnd5e flags name another kind is told by its type, not by its flags")

  // While Midi-QOL is active, which draws no tray of targets on any message (F7), the module's own
  // attack, as on an activity not Midi's: at one pick told by dnd5e's highlight of its total
  // against the d20's target, its armor class, and at two told nothing. Midi stands in by its
  // settings alone, as results-world.mjs has it under MIDI=1.
  game.modules.set('midi-qol', { id: 'midi-qol', title: 'Midi QOL', version: '14.1.2', active: true })
  globalThis.MidiQOL = { configSettings: () => midiSettings }
  try {
    const attackAt = async (...picked) => told(await typed('attack', { ...sources, targets: picked.map(([who, ac]) => target(who, ac)) }, {
      ...fromApp,
      rolls: [await d20(12, { attack: true, target: (picked.length === 1) ? picked[0][1] : undefined })],
      flags: { dnd5e: { originatingMessage: card.id, targets: picked.map(([who, ac]) => descriptor(who, ac)) } },
    })).dnd5e
    sent = await attackAt([vex, 14])
    assert.deepEqual([sent.messageType, sent.roll, sent.targets], ['attack', { type: 'attack' }, [{ name: 'Vex', uuid: 'Actor.vex', outcome: 'hit' }]], 'at one pick, by its highlight')
    sent = await attackAt([vex, 14], [thorin, 20])
    assert.deepEqual(sent.targets, [{ name: 'Vex', uuid: 'Actor.vex' }, { name: 'Thorin', uuid: 'Actor.thorin' }], 'at two, nothing')
  } finally {
    game.modules.delete('midi-qol')
    delete globalThis.MidiQOL
  }
  ok("since module 0.62.0 (item 183): under dnd5e 6 with Midi-QOL active, the module's own attack told by its type, at one pick by dnd5e's highlight of its total, at two nothing")

  // A card whose `system` names no item or activity, its flags an item gone from the actor and that
  // item's activity, which dnd5e can find neither of: the flags' item and activity, with no names.
  const goneItem = { id: 'gone', uuid: 'Actor.thorin.Item.gone', type: 'consumable' }
  const goneActivity = { id: 'use', uuid: 'Actor.thorin.Item.gone.Activity.use', type: 'utility' }
  const goneCard = await typed('usage', { targets: [] }, { ...fromApp, flags: { dnd5e: { targets: [], item: goneItem, activity: goneActivity } } })
  sent = told(goneCard)
  assert.deepEqual(sent.dnd5e.item, { ...goneItem, name: null }, "no item in `system`: the flags' item")
  assert.deepEqual(sent.dnd5e.activity, { ...goneActivity, name: null }, "no activity in `system`: the flags' activity")
  // Where `system` names an item and an activity, its own are told, whatever its flags name.
  const namedCard = await typed('usage', { ...sources, targets: [] }, { ...fromApp, flags: { dnd5e: { targets: [], item: goneItem, activity: goneActivity } } })
  sent = told(namedCard)
  assert.deepEqual([sent.dnd5e.item?.id, sent.dnd5e.activity?.id], ['axe', 'atk'], "an item and activity in `system`: its own, not the flags'")
  ok("since module 0.62.0 (item 183): under dnd5e 6 a typed card whose `system` names no item or activity has its flags' item and activity, where dnd5e finds neither; one whose `system` names them, its own")
}

console.log('dnd5e 6: done')
process.exit(0)
