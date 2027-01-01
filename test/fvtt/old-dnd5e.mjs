// A world whose dnd5e is older than the first the module works under (module 0.65.0): OLD=5.3.3 or
// OLD=6.0.5. Each Gamemaster is told once, a player nothing; no setting and no hook is registered, and
// nothing is sent. With no OLD, dnd5e 6.1.0, the first: it works as ever; another system is never too
// old, whatever its version; and under a dnd5e 7 nothing is set up for the dice the game rolls later.
// The real module and its own words for it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { actor, message, registered, settings, settle, user, users } from './stub.mjs'

const MODULE = process.env.MODULE_DIR
const { OLD } = process.env
const ok = said => console.log('ok -', said)
const sent = []
globalThis.fetch = async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 204, statusText: 'No Content', headers: new Headers() } }
const told = []
ui.notifications.warn = (said, options) => told.push([said, options])
console.warn = said => told.push(said)
const words = JSON.parse(readFileSync(`${MODULE}/lang/en.json`, 'utf8')).SENDINGSTONE.Notify.OldDnd5e
game.i18n.format = (key, data) => ((key === 'SENDINGSTONE.Notify.OldDnd5e') ? words.replaceAll('{version}', data.version) : key)
game.system.version = OLD ?? '6.1.0'
users.activeGM = user('gm', 'Gamemaster', true)
user('alice', 'Alice')
actor('thorin', 'Thorin', ['alice'])
/** The hooks the module waits on, by name. */
const waiting = []
const { on } = Hooks
Hooks.on = function (name, fn) { waiting.push(name); return on.call(this, name, fn) }
await import(`${MODULE}/scripts/module.mjs`)
settings.set('listenerUrl', 'https://stone.example')
settings.set('chatEvents', true)
settings.set('campaigns', [{ id: 'camp-a', title: 'Ashlands', characters: ['thorin'] }])
await Hooks.callAll('init')
await Hooks.callAll('ready')
await settle()
await Hooks.callAll('createChatMessage', message('m1', { whisper: ['alice'] }))
await Hooks.callAll('userConnected', users.get('alice'), true)
await settle()
if (OLD) {
  const said = `Sending Stone needs D&D Fifth Edition 6.1 or later. This world has ${OLD}, so nothing is sent to the app. Update the game system; or to stay on ${OLD}, install Sending Stone 0.64.0, the last version that works with it.`
  assert.deepEqual(told, [`sending-stone | ${said}`, [said, { permanent: true }]], 'told once, in the console and by a notice that stays')
  assert.deepEqual([sent, registered.size, waiting], [[], 0, ['init', 'ready']], 'nothing sent, no setting, and no hook but the two that ask')
  ok(`under dnd5e ${OLD} the Gamemaster is told once what to do, and nothing is registered or sent`)
  told.length = 0
  Object.defineProperty(game, 'user', { configurable: true, get: () => users.get('alice') })
  await Hooks.callAll('ready')
  assert.deepEqual([told, sent], [[], []])
  ok('a player is told nothing')
} else {
  assert.deepEqual([sent.map(event => event.type).slice(0, 2), registered.size > 0], [['bridge.hello', 'character.updated'], true])
  assert.equal(sent.at(-1).type, 'chat.message.created')
  assert.deepEqual(told.filter(each => String(each).includes('0.64.0')), [], 'no word of an older dnd5e')
  ok('under dnd5e 6.1.0 it works as ever')
  const { dnd5eTooOld } = await import(`${MODULE}/scripts/dnd5e-release.mjs`)
  Object.assign(game.system, { id: 'other', version: '2.3.1' })
  assert.equal(dnd5eTooOld(), false)
  // The script afresh, by an address of its own, as it's set up once.
  const { installLaterDice, laterDiceStatus } = await import(`${MODULE}/scripts/later-dice.mjs?untried`)
  Object.assign(game.system, { id: 'dnd5e', version: '7.0.0' })
  const hooks = waiting.length
  installLaterDice()
  assert.deepEqual([laterDiceStatus.ready, laterDiceStatus.reason, waiting.length], [false, 'system', hooks])
  ok('another system is never too old; under a dnd5e 7 nothing is set up for later dice')
}
