// A command that isn't a roll names its own fields (module 0.60.0, item 99): each of the twenty-one
// kinds `checkCommand` checks that aren't rolls, the plain roll among them, and a dice answer, refused
// for every field a roll or any other kind names, with its kind's own error, and taken with each left
// null and with fields no kind names. The fields are written out here, not read from the module, so
// that one dropped from its OWN_FIELDS fails this. The checks read nothing of dnd5e but its coins
// (`CONFIG.DND5E.currencies`), set here, so one release does. Run with --import ./unref-timers.mjs
// --import ./dnd5e-register.mjs.
import assert from 'node:assert/strict'
import './stub.mjs'

const MODULE = process.env.MODULE_DIR
const ok = msg => console.log('ok -', msg)

CONFIG.DND5E = { currencies: { gp: { label: 'Gold', abbreviation: 'gp' } } }
const { checkCommand } = await import(`${MODULE}/scripts/command-rolls.mjs`)
const { runDiceAnswer } = await import(`${MODULE}/scripts/later-dice.mjs`)

// Every field a roll names, PROTOCOL.md's "Rolls from the app": its key, combat and hit dice, its
// item, activity, targets, spell slot, that it counts on its spell being held, what it spends,
// attack mode and ammunition, the use its damage is of, its damage's kinds, changes and critical
// hit, a prompt, a description's link, an enchantment, a summoning's creature, a transformation's
// choice, and typed dice and kept rerolls.
const ROLL = [
  'key', 'combatId', 'denomination', 'hitDice', 'item', 'activity', 'target', 'targets', 'self', 'slot', 'held',
  'consume', 'ammunition', 'attackMode', 'use', 'types', 'modifiers', 'critical', 'prompt', 'text', 'link', 'enchant',
  'summon', 'transform', 'typed', 'rerolls',
]

// What every command names, a roll's dice among them, thrown as none.
const NO_DICE = { mode: 0, explicit: false, extras: [], dice: [] }
const TURN = { combatId: 'fight', round: 2, combatantId: 'thorinTurn' }
const COUNTER = { item: 'staff' }

// Each kind that isn't a roll, as PROTOCOL.md's kinds table and its section give it: a valid command,
// its own fields, and the error it's refused with.
const KINDS = [
  ['ask', { text: '0123456789abcd', link: 0 }, ['text', 'link'], 'text'],
  ['endEnchantment', { enchantment: { item: 'sword', effect: 'flames' } }, ['enchantment'], 'enchantment'],
  ['endConcentration', { concentration: { effect: 'bless' } }, ['concentration'], 'concentration'],
  ['spend', { counter: COUNTER, count: 1 }, ['counter', 'count'], 'counter'],
  ['restore', { counter: COUNTER, count: 1, from: 0 }, ['counter', 'count', 'from'], 'counter'],
  ['inspiration', { inspiration: 'use' }, ['inspiration'], 'inspiration'],
  ['spellSlot', { spellSlot: { op: 'spend', id: 'spell1', from: 2 } }, ['spellSlot'], 'spellSlot'],
  ['endTurn', { turn: TURN }, ['turn'], 'turn'],
  ['undoEndTurn', { undo: 'end-1', turn: TURN }, ['turn', 'undo'], 'turn'],
  ['transfer', { transfer: { from: 'thorin', to: 'company', items: [{ id: 'rope', quantity: 1 }] } }, ['transfer'], 'transfer'],
  ['remove', { remove: { item: 'rope', quantity: 1, held: 2 } }, ['remove'], 'remove'],
  ['favorite', { favorite: { op: 'add', type: 'item', id: 'rope' } }, ['favorite'], 'favorite'],
  ['note', {
    note: {
      book: 'personal', op: 'create', id: 'note000000000001', role: 'entry', base: null, writer: 'thorin', at: 1,
      title: 'The road', markdown: 'East.', chapter: null, createdAt: 1,
    },
  }, ['note'], 'note'],
  ['dish', {
    dish: {
      queuedAt: 1,
      body: { version: 1, dish: { id: 'stew', recipe: 'Stew', outcome: 'standard' }, cook: { name: 'Bram' }, message: '', effect: null },
    },
  }, ['dish'], 'dish'],
  ['effect', { effect: { op: 'disable', id: 'blessed' } }, ['effect'], 'effect'],
  ['wildShape', { wildShape: { op: 'revert' } }, ['wildShape'], 'wildShape'],
  ['summonCreatures', { summonCreatures: { item: 'conjure', activity: 'summon', profile: 'beasts', level: 3 } }, ['summonCreatures'], 'summonCreatures'],
  ['prepare', { prepare: { op: 'prepare', id: 'spell1' } }, ['prepare'], 'prepare'],
  ['hitPoints', { hitPoints: { op: 'set', value: 5, from: { value: 3 } } }, ['hitPoints'], 'hitPoints'],
  ['coins', { coins: { op: 'add', currency: { gp: 1 } } }, ['coins'], 'coins'],
  ['plainRoll', { plainRoll: { terms: [{ faces: 6, count: 1 }] }, dice: [{ faces: 6, results: [3] }] }, ['plainRoll', 'typed', 'rerolls'], 'plainRoll'],
]
assert.equal(KINDS.length, 21, 'twenty-one kinds')

// A dice answer's own: the ask it answers, and that its dice are typed in, as each is.
const ANSWER = ['diceAsk', 'typed']

// Every field a roll or any kind names, once each.
const NAMED = [...new Set([...ROLL, ...KINDS.flatMap(([, , own]) => own), ...ANSWER])]

// Where checkCommand refuses a field before the kind's own check, as it did before: an item or an
// activity on a kind that may name one, `"item"`, a plain roll on any other kind, and on the ask an
// enchantment, a summoning's creature or a transformation's choice, each by its own name.
const before = (kind, field) => {
  if (['item', 'activity'].includes(field) && ['ask', 'plainRoll'].includes(kind)) return 'item'
  if (field === 'plainRoll') return 'plainRoll'
  if ((kind === 'ask') && ['enchant', 'summon', 'transform'].includes(field)) return field
  return null
}

for (const [kind, fields, own, error] of KINDS) {
  const valid = { id: `${kind}-1`, actorId: 'thorin', kind, ...NO_DICE, ...fields }
  assert.equal(checkCommand(valid), null, `${kind}: as the app sends it`)
  const others = NAMED.filter(field => !own.includes(field))
  const given = others.map(field => [field, checkCommand({ ...valid, [field]: 1 })])
  assert.deepEqual(given, others.map(field => [field, before(kind, field) ?? error]), `${kind}: each field another kind names`)
  const left = others.map(field => [field, checkCommand({ ...valid, [field]: null })])
  assert.deepEqual(left, others.map(field => [field, null]), `${kind}: each such field null, as left out`)
  const first = others.filter(field => before(kind, field)).map(field => `${field} "${before(kind, field)}"`).join(', ')
  ok(`${kind}: refused "${error}" for each of the ${others.length} fields a roll or another kind names, given, but ${first} as before its check; taken with each null`)
}

// A dice answer never passes checkCommand: its own check refuses it, before it looks for the ask. With
// no ask open, one shaped as an answer is refused as gone.
const refusal = result => [result.reason, result.error]
const answer = {
  id: 'answer-1', actorId: 'thorin', kind: 'dice', diceAsk: 'ask1', dice: [{ roll: 0, term: 0, results: [3] }],
  mode: 0, explicit: false, extras: [], typed: true,
}
const campaign = { id: 'erebor' }
assert.deepEqual(refusal(await runDiceAnswer(answer, campaign)), ['diceAsk', 'gone'], 'an answer, shaped as one')
const others = NAMED.filter(field => !ANSWER.includes(field))
const given = []
const left = []
for (const field of others) {
  given.push([field, refusal(await runDiceAnswer({ ...answer, [field]: 1 }, campaign))])
  left.push([field, refusal(await runDiceAnswer({ ...answer, [field]: null }, campaign))])
}
assert.deepEqual(given, others.map(field => [field, ['invalid', 'diceAsk']]), 'an answer: each field another kind names')
assert.deepEqual(left, others.map(field => [field, ['diceAsk', 'gone']]), 'an answer: each such field null, as left out')
ok(`a dice answer: refused invalid "diceAsk" for each of the ${others.length} fields a roll or another kind names, given; with each null, shaped as one`)

// Fields no kind names are ignored, as an app's label is, or one a later app may add.
const UNNAMED = { label: 'Stew for the road', later: 1 }
const taken = KINDS.map(([kind, fields]) => [kind, checkCommand({ id: `${kind}-2`, actorId: 'thorin', kind, ...NO_DICE, ...fields, ...UNNAMED })])
assert.deepEqual(taken, KINDS.map(([kind]) => [kind, null]), 'each kind with fields no kind names')
assert.deepEqual(refusal(await runDiceAnswer({ ...answer, ...UNNAMED }, campaign)), ['diceAsk', 'gone'], 'an answer with them')
ok('fields no kind names, a label and one a later app may add, ignored by every kind and a dice answer')
