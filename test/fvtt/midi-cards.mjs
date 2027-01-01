// A card of Midi-QOL's on dnd5e 6, in every shape its author's two papers and its change log allow, its
// own code never read: whom it hit and who saved are told in each, nobody by a set that lists everyone;
// a roll the Gamemaster hides is told in none, even one no mark says is Midi's; and nothing Midi notes
// on it of the creatures goes to the app. What dnd5e 6.1.2 stores of a use is as its UsageMessageData
// has it: a card of dnd5e's own type keeps neither `system.midi` nor a target's `saved`.
// Run with MIDI=1 and --import ./unref-timers.mjs --import ./dnd5e-register.mjs.
import assert from 'node:assert/strict'
import { d20, damage, goblin, midiSettings, midiState, ok, orc, settings, speakerOf, start, thorin, tok, withMidi, withSettings } from './results-world.mjs'

globalThis._loc ??= key => game.i18n.localize(key) // dnd5e 6's dice ask for words by it
const { told } = await start()
settings.set('attackRollVisibility', 'hideAC')
settings.set('challengeVisibility', 'all')
settings.set('gmContent', false)
Object.assign(midiSettings, { autoCheckHit: 'all', autoCheckSaves: 'all' })

// ---- The shapes ----
const source = (id, name, type) => ({ id, name, type, img: 'a.webp', uuid: `Actor.thorin.Item.${id}` })
const activity = source('axe.Activity.atk', 'Attack', 'attack')
const target = (who, ac, more) => ({ ac, actor: who.uuid, img: 'a.webp', name: who.name, token: tok[who.id], ...more })
/** The Orc hit and failed, the Goblin missed and saved: a card's targets, and as Midi may mark them. */
const listed = [target(orc, 15), target(goblin, 20)]
const marked = [target(orc, 15, { saved: false, damage: 11 }), target(goblin, 20, { saved: true, damage: 0 })]
/** The flags of a card from before 14.6.9: on a new one each is read with a warning, and gone in 14.8.0. */
const flags = {
  messageType: 'attack', GMOnlyAttackRoll: false, hitTargetUuids: [tok.orc], hitECTargetUuids: [], targets: [{ uuid: tok.orc }, { uuid: tok.goblin }],
  saveUuids: [tok.goblin], failedSaveUuids: [tok.orc], isHit: true, isCritical: false, isFumble: false,
}
/** What a new card keeps: by the papers never to be read but through its workflow; what a record holds is made up. */
const midi = { state: { isCritical: false, isFumble: false }, attackRollCount: 1, records: { s: { torc: { hit: true, damage: 11, ac: 15 } } } }
const OWN = 'midi-qol.usage'

/** One of Midi's sets of tokens: read directly, those on the canvas, which draws no Goblin; by `uuids`, all. */
const set = (...whos) => Object.assign(new Set(whos.filter(who => who !== goblin).map(who => ({ document: { uuid: tok[who.id] } }))), { uuids: whos.map(who => tok[who.id]) })
/** How a workflow's state may be known: by Midi's own word for it, by its function's name, or, wrapped by another module, by the function alone. */
const NAMED = {
  word: state => ({ currentAction() {}, nameForState: () => state }),
  name: state => ({ currentAction: { [`WorkflowState_${state}`]() {} }[`WorkflowState_${state}`] }),
  wrapped: state => { const now = (() => () => {})(); return { currentAction: now, [`WorkflowState_${state}`]: now } },
}
/** Midi's workflow of a card, past its saves; or rebuilt from the card, as after a reload and of a player's use, with what the papers say it has then. */
const workflowOf = ({ state = 'Completed', by = 'word', ...more } = {}) => ({
  ...NAMED[by](state), suspended: false, outcome: 'ok', hasSave: true, activity: {}, isHit: true, whisperAttackCard: false,
  targets: set(orc, goblin), hitTargets: set(orc), hitTargetsEC: set(), saves: set(goblin), failedSaves: set(orc), ...more,
})
const REBUILT = { state: 'NoAction', suspended: true, outcome: undefined, whisperAttackCard: undefined }
const workflows = new Map()
globalThis.MidiQOL.Workflow = { getWorkflow: uuid => workflows.get(uuid) }

/** Each shape, and what's told of the Orc and the Goblin: hit or missed, saved or failed. */
const BOTH = [['Orc', 'hit', 'failure'], ['Goblin', 'miss', 'success']]
const SHAPES = {
  'a new card, its workflow in memory': { type: OWN, midi, flags, workflow: {}, told: BOTH },
  'the same, its state known by its function’s name': { type: OWN, midi, flags, workflow: { by: 'name' }, told: BOTH },
  'the same, its state wrapped by another module': { type: OWN, midi, flags, workflow: { by: 'wrapped' }, told: BOTH },
  'the same, from 14.8.0, with no flags': { type: OWN, midi, workflow: {}, told: BOTH },
  'its workflow rebuilt, the flags still there': { type: OWN, midi, flags, targets: marked, workflow: REBUILT, warns: true, told: BOTH },
  'its workflow rebuilt, from 14.8.0': { type: OWN, midi, workflow: REBUILT, told: [['Orc', 'hit', null], ['Goblin', null, 'success']] },
  'a new card with no workflow': { type: OWN, midi, flags, targets: marked, warns: true, told: BOTH },
  'old chat, moved to dnd5e 6': { type: 'usage', flags, warns: true, told: [['Orc', 'hit', null], ['Goblin', 'miss', null]] },
}

/** Each old flag read of a card, as 14.7 warns of it in the console. */
const warned = []
const deprecated = flags => Object.defineProperties({}, Object.fromEntries(Object.entries(flags).map(([key, value]) => [key, { get() { warned.push(key); return value } }])))
async function card({ type, flags = {}, midi, workflow, targets = listed, by = thorin, author = 'alice', rolls, content = '' }) {
  const system = {
    activity, item: source('axe', 'Battleaxe', 'weapon'), targets: structuredClone(targets),
    ...((type !== 'attack') && { buttons: [], cause: '', deltas: null, effects: [], level: null, scaling: 0 }),
    ...(midi && { midi: structuredClone(midi) }),
  }
  const message = await ChatMessage.create({
    author, speaker: speakerOf(by), content, type,
    rolls: rolls ?? [await d20(12, { midi: true, target: 15 }), await damage('1d8 + 3', 'fire', { thrown: [8] })],
    system: { ...system, toObject: () => structuredClone(system) }, flags: {},
  })
  message.flags['midi-qol'] = deprecated(flags)
  if (workflow) workflows.set(message.uuid, workflowOf(workflow))
  return message
}
const results = message => (told(message).dnd5e?.targets ?? []).map(({ name, outcome = null, save = null }) => [name, outcome, save])

// ---- Hit and saved, in every shape ----
for (const [name, { told: expected, warns = false, ...shape }] of Object.entries(SHAPES)) {
  const message = await card(shape)
  warned.length = 0
  const sent = told(message)
  assert.equal(warned.length > 0, warns, `${name}: the old flags read: ${warned}`)
  assert.ok(!warned.includes('failedSaveUuids'), `${name}: nor its list of those who failed, everyone until they roll`)
  assert.deepEqual([sent.dnd5e?.messageType, sent.dnd5e?.item.id, sent.dnd5e?.activity.type], ['usage', 'axe', 'attack'], name)
  assert.deepEqual(results(message), expected, name)
  assert.deepEqual(sent.rolls.map(({ attack = false, total }) => [attack, total]), [[true, 17], [false, 11]], `${name}: a player's rolls whole`)
  assert.equal(sent.system, null, `${name}: nothing Midi notes of a creature, nor its armor class`)
}
ok(`a card of Midi-QOL's in each of ${Object.keys(SHAPES).length} shapes: its use, item and activity, who was hit and missed, who saved and failed, by its workflow first and its old flags last; nothing of Midi's own notes on the creatures`)

// ---- Never by a set that lists everyone, or no one ----
const bare = SHAPES['the same, from 14.8.0, with no flags']
const none = [['Orc', null, null], ['Goblin', null, null]]
const everyone = set(orc, goblin)
// Before Midi has checked: nobody hit yet, and everyone failing.
const unchecked = { hitTargets: set(), saves: set(), failedSaves: everyone, isHit: false }
const HITS = [['Orc', 'hit', null], ['Goblin', 'miss', null]]
const MISSED = [['Orc', 'miss', null], ['Goblin', 'miss', null]]
for (const [why, workflow, expected, rolls] of [
  ['its hits not checked yet', { ...unchecked, state: 'AttackRollComplete' }, none],
  ['its hits being written on the card', { ...unchecked, state: 'AttackRollComplete', hitTargets: set(orc) }, [['Orc', 'hit', null], ['Goblin', null, null]]],
  ['its saves being rolled', { state: 'WaitForSaves' }, [['Orc', 'hit', null], ['Goblin', 'miss', 'success']]],
  ['its saves not rolled yet', { state: 'WaitForDamageRoll', suspended: true, saves: set(), failedSaves: everyone }, HITS],
  ['its saves rolled, how it came out not said yet', { state: 'SavesComplete', outcome: undefined }, BOTH],
  ['rebuilt before its saves', { ...REBUILT, ...unchecked, state: 'Completed', hitTargets: set(orc) }, HITS],
  ['a use with no attack, its every target hit', { hitTargets: everyone }, [['Orc', null, 'failure'], ['Goblin', null, 'success']], [await damage('8d6', 'fire', { thrown: Array(8).fill(3) })]],
  ['a use with no save', { hasSave: false, failedSaves: everyone, saves: set() }, HITS],
  ['saves left to be checked by hand', { outcome: 'manualSaves', failedSaves: everyone, saves: set() }, HITS],
  ['a fumble, its sets emptied only after the damage', { isFumble: true, saves: set(), failedSaves: everyone }, MISSED],
  // A bite that misses, whose hit asks a save, as Midi pairs an attack with its item's other activity by itself.
  ['an attack that missed everyone, whose hit asks a save', { ...unchecked, outcome: 'allMissed' }, MISSED],
  ['the same, how it came out not said yet', { ...unchecked, outcome: undefined, state: 'RollFinished' }, MISSED],
  ['an attack called off before its check', { ...unchecked, outcome: 'aborted' }, none],
  ...['cancelled', 'invalid', 'aborted', 'split'].map(outcome => [`a use ${outcome}`, { outcome, hitTargets: everyone, saves: set(), failedSaves: everyone }, none, []]),
  ["a macro's own set of tokens", { hitTargets: new Set([...set(orc)]), hasSave: false }, HITS],
  ['a hit through EC alone', { hitTargets: set(), hitTargetsEC: set(orc), hasSave: false }, HITS],
]) assert.deepEqual(results(await card({ ...bare, workflow, rolls })), expected, why)
// Nor by its targets' own marks, should Midi mark them all as failed, as its list has them.
const failing = [target(orc, 15, { saved: false }), target(goblin, 20, { saved: false })]
for (const [why, workflow, expected] of [
  ['an attack that missed everyone', { ...unchecked, outcome: 'allMissed' }, MISSED],
  ['the same, rebuilt', { ...REBUILT, ...unchecked }, none],
  ['a use with no save', { hasSave: false }, HITS],
  ['a save checked again, which leaves its mark as it was', {}, BOTH],
]) assert.deepEqual(results(await card({ ...bare, targets: failing, workflow })), expected, `marked as failed: ${why}`)
assert.deepEqual(results(await card({ type: OWN, midi, flags: { ...flags, GMOnlyAttackRoll: true, hitTargetUuids: [] } })), none, 'by its flags, before Midi has checked')
assert.deepEqual(results(await card({ type: OWN, midi, flags: { ...flags, hitTargetUuids: undefined } })), none, 'its lists alone gone')
// The Gamemaster's words in place of the total, Hit or Miss: not before it's checked, when it isn't one yet.
await withMidi({ gmAttackDisplay: 'hitMiss' }, () => withSettings({ attackRollVisibility: 'none' }, async () => {
  for (const [workflow, outcome] of [[{ ...unchecked, state: 'AttackRollComplete' }, null], [{}, 'hit'], [REBUILT, 'hit']]) {
    const words = await card({ ...bare, by: goblin, author: 'gm', targets: [target(orc, 15)], workflow: { ...workflow, hasSave: false } })
    assert.deepEqual(results(words), [['Orc', outcome, null]], `the Gamemaster's words: ${JSON.stringify(workflow)}`)
  }
}))
// With Auto check if attack hits target off both hit sets are empty: told by the armor class, and always alone.
await withMidi({ autoCheckHit: 'none' }, async () => {
  const unhit = { ...bare, workflow: { hitTargets: set(), hasSave: false } }
  assert.deepEqual(results(await card(unhit)), none, 'hits not checked')
  await withSettings({ chatResults: 'always' }, async () => assert.deepEqual(results(await card(unhit)), HITS, 'told always: by each armor class'))
})
ok('nobody told as hit, missed, saved or failed by a set that isn’t so yet, or for good: before Midi has checked, of a use with no save, of saves or hits it leaves to the table, of a fumble, of an attack that missed or a use called off')

// ---- A hit Midi whispers to the Gamemaster, before a reload and after it ----
const hitsOf = async workflow => results(await card({ ...bare, workflow: { hasSave: false, ...workflow } })).map(([, outcome]) => outcome)
const KEPT = { state: 'WaitForDamageRoll', suspended: true }
for (const autoCheckHit of ['whisper', 'gmOnly', 'all']) {
  await withMidi({ autoCheckHit }, async () => {
    const [live, reloaded] = [{ ...KEPT, whisperAttackCard: true }, { ...KEPT, whisperAttackCard: undefined }]
    assert.deepEqual(await hitsOf(live), [null, null], `${autoCheckHit}: as Foundry shows them`)
    // Under "all" it's whispered as the Gamemaster's own rolls are private: Midi's card forgets it.
    assert.deepEqual(await hitsOf(reloaded), (autoCheckHit === 'all') ? ['hit', 'miss'] : [null, null], `${autoCheckHit}: the same after a reload`)
    for (const more of [{ chatResults: 'always' }, { gmContent: true }]) {
      await withSettings(more, async () => {
        assert.deepEqual([await hitsOf(live), await hitsOf(reloaded)], [['hit', 'miss'], ['hit', 'miss']], `${autoCheckHit}, ${Object.keys(more)}: told, whispered or not`)
      })
    }
  })
}
// Rebuilt, on a card whose old flag still says that the hits are the Gamemaster's alone.
const gmOnly = { type: OWN, midi, flags: { ...flags, GMOnlyAttackRoll: true }, workflow: { ...REBUILT, hasSave: false } }
assert.deepEqual(results(await card(gmOnly)), none, 'by its old flag, the Gamemaster’s alone')
const writing = { ...unchecked, state: 'AttackRollComplete', hitTargets: set(orc), whisperAttackCard: true, hasSave: false }
assert.deepEqual(results(await card({ ...bare, workflow: writing })), none, 'whispered, as Midi writes them')
await withSettings({ chatResults: 'always' }, async () => {
  assert.deepEqual(results(await card(gmOnly)), [['Orc', 'hit', null], ['Goblin', null, null]], 'told always, whispered or not')
})
await withMidi({ autoCheckHit: 'whisper', autoCheckSaves: 'whisper' }, async () => {
  for (const [name, shape] of Object.entries(SHAPES)) assert.deepEqual(results(await card(shape)), none, `${name}: only the Gamemaster sees results`)
})
ok("a hit Midi whispers to the Gamemaster is told no player, before a reload or after it, by Midi's own setting; and told always, or with GM-only details, both times")

// ---- A roll the Gamemaster hides ----
const HIDDEN = {
  ...SHAPES,
  'a use of dnd5e’s type nothing marks': { type: 'usage' },
  'a type of its own nothing marks': { type: OWN },
  'an untyped message nothing marks': { type: 'base' },
}
await withMidi({ gmAttackDisplay: 'hidden', gmDamageDisplay: 'hidden' }, async () => {
  for (const [name, shape] of Object.entries(HIDDEN)) {
    for (const tag of ['tagged by Midi', 'tagged by dnd5e alone', 'tagged by neither']) {
      const [byMidi, byDnd5e] = [tag === 'tagged by Midi', tag === 'tagged by dnd5e alone']
      const rolls = [await d20(12, { midi: byMidi, attack: byDnd5e, target: 15 }), await damage('1d8 + 3', 'fire', { thrown: [8], section: byMidi ? 'defaultDamage' : null })]
      for (const so of [rolls, rolls.slice(0, 1), rolls.slice(1)]) { // the attack and its damage; the attack alone, its damage not rolled yet; the damage alone
        const sent = told(await card({ ...shape, by: goblin, author: 'gm', rolls: so, content: '<div class="anything">17 to hit, 11 fire</div>' }))
        assert.deepEqual(sent.rolls.map(({ formula, dice, total }) => [formula, dice.length, total]), so.map(() => ['', 0, null]), `${name}, ${tag}, ${so.length} of its rolls`)
        assert.ok(!/\b(17|11|12|1d20|1d8)\b/.test(JSON.stringify({ ...sent, id: '', uuid: '', timestamp: 0 })), `${name}: no number of it anywhere: ${JSON.stringify(sent)}`)
      }
    }
  }
  // What isn't Midi's to hide: dnd5e's own attack.
  const own = told(await card({ type: 'attack', by: goblin, author: 'gm' }))
  assert.equal(own.rolls[0].total, 17, "dnd5e's own card of an attack, as Foundry shows it")
  // Nor a check, by Midi's tag or by dnd5e's own, on a message with no type.
  for (const options of [{ 'midi-qol': { rollType: 'check' } }, { rollType: 'check' }]) {
    const roll = await d20(12, { formula: '1d20 + 2' })
    Object.assign(roll.options, options)
    const message = await ChatMessage.create({ author: 'gm', speaker: speakerOf(goblin), type: 'base', rolls: [roll] })
    assert.equal(told(message).rolls[0].total, 14, `a check, as ${Object.keys(options)} says`)
  }
  // Nor initiative, which core posts with no type, and dnd5e 6 types by the ability its roll names: none
  // for a combatant with no actor.
  for (const ability of ['dex', undefined]) {
    const roll = await d20(12, { formula: '1d20 + 2' })
    Object.assign(roll.options, { ability })
    const message = await ChatMessage.create({ author: 'gm', speaker: speakerOf(goblin), type: 'base', rolls: [roll], flags: { core: { initiativeRoll: true } } })
    assert.deepEqual([message.type, told(message).rolls[0].total], [ability ? 'check' : 'base', 14], 'a roll of initiative, its creature known or not')
  }
})
ok(`GM Attack and Damage Roll Display Hidden: not one number of a Gamemaster's attack goes to the app in any of ${Object.keys(HIDDEN).length} shapes, three of them known by nothing, its rolls tagged or not`)

// ---- A roll Midi shows as "??", and the saves it rolls for the Gamemaster's creatures ----
async function saveOf({ by = goblin, author = 'gm', flags = {}, origin = null, thrown = 12 } = {}) {
  const system = { ability: 'dex', origin: origin?.id ?? null, targets: [], type: 'ability' }
  return ChatMessage.create({
    author, speaker: speakerOf(by), content: '14', type: 'save', rolls: [await d20(thrown, { formula: '1d20 + 2', target: 13 })],
    system: { ...system, toObject: () => structuredClone(system) }, flags,
  })
}
const shownOf = message => { const { rolls: [{ formula, dice, total }], text } = told(message); return [formula, dice.length, total, text] }
const savedOf = message => told(message).dnd5e.save?.outcome ?? null
const whole = ['1d20 + 2', 1, 14, '14']
const hidden = ['', 0, null, '']
for (const [by, author] of [[thorin, 'alice'], [goblin, 'gm']]) {
  assert.deepEqual(shownOf(await saveOf({ by, author, flags: { 'midi-qol': { obscureRoll: true } } })), hidden, `${author}'s, shown as "??"`)
  await withSettings({ chatResults: 'always' }, async () => assert.deepEqual(shownOf(await saveOf({ by, author, flags: { 'midi-qol': { obscureRoll: true } } })), hidden, 'told always: still'))
}
const fireball = await card({ ...bare, by: thorin })
const swept = { id: 'sweptcard0000001' } // a card deleted since, whose id the save keeps
for (const [check, seen] of [['none', whole], ['allShow', whole], ['all', ['', 0, 14, '']], ['allNoRoll', hidden], ['whisper', hidden], ['gmOnly', hidden]]) {
  await withMidi({ autoCheckSaves: check }, async () => {
    assert.deepEqual(shownOf(await saveOf({ origin: fireball })), seen, `the Goblin's save against Midi's card, Auto check Saves ${check}`)
    assert.deepEqual(shownOf(await saveOf({ origin: swept })), seen, `the same told again once that card is deleted, ${check}`)
    assert.deepEqual(shownOf(await saveOf({ by: thorin, author: 'alice', origin: fireball })), whole, `a player's own, ${check}`)
    assert.deepEqual(shownOf(await saveOf({ by: thorin, author: 'gm', origin: fireball })), whole, `a player's character's, which the Gamemaster's Foundry rolled, ${check}`)
    assert.deepEqual(shownOf(await saveOf()), whole, `the Goblin's, rolled from no card of Midi's, ${check}`)
    // Its result too, where its number is hidden: only as Midi's card tells players the Goblin's.
    const onCard = seen !== hidden || (check === 'allNoRoll')
    assert.equal(savedOf(await saveOf({ origin: fireball })), onCard ? 'success' : null, `whether the Goblin saved, ${check}`)
    assert.equal(savedOf(await saveOf({ by: thorin, author: 'alice', origin: fireball })), 'success', `whether a player's own did, ${check}`)
    await withSettings({ chatResults: 'always' }, async () => assert.equal(savedOf(await saveOf({ origin: fireball })), 'success', `told always, ${check}`))
    await withSettings({ challengeVisibility: 'player' }, async () => {
      assert.equal(savedOf(await saveOf({ origin: fireball })), (seen === hidden) ? null : 'success', `against a player's card, players' alone shown, ${check}`)
    })
  })
}
// A natural 20 or 1 isn't given away beside the number that's hidden.
const naturalsOf = async shape => {
  const { rolls: [{ critical, fumble }] } = told(await saveOf(shape))
  return [critical, fumble]
}
for (const thrown of [20, 1]) {
  assert.deepEqual(await naturalsOf({ thrown }), [thrown === 20, thrown === 1], `a ${thrown} shown`)
  assert.deepEqual(await naturalsOf({ thrown, flags: { 'midi-qol': { obscureRoll: true } } }), [false, false], `a ${thrown} shown as "??"`)
  await withMidi({ autoCheckSaves: 'whisper' }, async () => {
    assert.deepEqual(await naturalsOf({ thrown, origin: fireball }), [false, false], `a ${thrown} of a creature whose save is the Gamemaster's alone`)
  })
}
midiState.throws = true
assert.deepEqual(shownOf(await saveOf({ origin: fireball })), hidden, "the Goblin's save, Midi's settings not to be read")
midiState.throws = false
ok('a roll Midi shows players as "??" goes without its number, results told always or not; and a save it rolls for a creature of the Gamemaster\'s, and whether it saved, as its Auto check Saves says players see it, or not at all where that can\'t be read')

// ---- And what else such a card, or dnd5e's own, says ----
const { getWorkflow } = globalThis.MidiQOL.Workflow
globalThis.MidiQOL.Workflow.getWorkflow = () => { throw new Error('no such workflow') }
assert.deepEqual(results(await card({ type: OWN, midi, flags, targets: marked })), BOTH, 'Midi failing to find its workflow: by the card')
globalThis.MidiQOL.Workflow.getWorkflow = getWorkflow
const { askedSave } = await import(`${process.env.MODULE_DIR}/scripts/chat-data.mjs`)
const askedBy = async action => askedSave(await ChatMessage.create({
  author: 'gm', speaker: speakerOf(goblin), content: '', type: 'usage',
  system: { targets: [], buttons: [{ action, visibility: 'all', dataset: { ability: 'dex', dc: 13 }, label: { value: 'DC 13 DEX', hidden: 'DEX' } }] },
}))?.type ?? null
assert.deepEqual([await askedBy('rollSave'), await askedBy('rollCheck')], ['save', null], "a card's Check button asks no save")
const endedOf = async (type, outcome) => told(await ChatMessage.create({
  author: 'alice', speaker: speakerOf(thorin), content: '', type: 'save', rolls: [await d20(2, { formula: '1d20 + 2', target: 10 })],
  system: { ability: 'con', outcome, targets: [], type },
})).dnd5e.roll.outcome ?? null
assert.deepEqual([await endedOf('death', 'death'), await endedOf('concentration', 'broken')], ['death', null], "how it ended is told of a death save's alone")
ok("a card is read by what it keeps where Midi fails to find its workflow; a Check button asks no save; a death save's end alone is told as its outcome")
console.log('midi-cards: done')
process.exit(0)
