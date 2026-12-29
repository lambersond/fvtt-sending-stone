// Place area on an area use's card from the app (module 0.61.0, item 175): the hello's areaCheck;
// Place area for the Gamemaster in place of dnd5e's Place Template, once, and none for a player, an
// Assistant who may not make one or a Gamemaster viewing no scene; dnd5e's own placing of the
// activity as cast, linked to it without Midi-QOL and not under it; who it catches, each pick in
// it, outside it or elsewhere, or with no picks everyone it catches, in the card's line; any part
// of a token's space counting, each of an area's documents on its own (`insideArea`,
// `insideAnyArea`, `footprintOf`, a pure table); Select those inside; Place again, and a placing
// cancelled; a move of the area checked again on the bridge alone; none on a card posted as it is,
// a use with no area, a card not from the app, or an area Midi places around its user. Under
// Midi-QOL, Place area beside Midi's Place Measured Template where the card keeps it, cast under
// Auto Target off, with the line that tells them apart, whatever Auto Target is once it's drawn;
// under Auto Target on, none until the use is done with its targets, the Gamemaster's targets put
// back after, and the placing waiting its turn among uses from the app. The real module; dnd5e
// 5.3.3's real dice classes, or 6.0.5's with DND5E6=1; dnd5e's actors, items and activities ported
// (actor5e.mjs, activity5e.mjs, with its Place Template on); dnd5e's AbilityTemplate (5.3.3,
// canvas/ability-template.mjs:52-122, 141-281) and TemplatePlacement (6.0.5,
// canvas/template-placement.mjs:52-189) as their fromActivity hand the activity and its hooks the
// data, placed by a scripted step or cancelled, made a Region (effects-core.mjs's regionOn) with
// rings for its shapes or, at A12's switch, a MeasuredTemplate; scenes and tokens as v14 has them
// (token-core.mjs) on a square grid; with MIDI=1, midi-fake.mjs's workflow; a stand-in Foundry core
// and app. Run with --import ./unref-timers.mjs --import ./dnd5e-register.mjs, and SLIM_CHECK=1
// (every full sheet posted slims and expands back). Since module 0.62.0 (item 183), under dnd5e 6,
// the card as the app was told it by its type, its targets the module's own picks.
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
// The module's long waits, shortened a hundredfold.
const realSetTimeout = globalThis.setTimeout
globalThis.setTimeout = (fn, ms = 0, ...args) => realSetTimeout(fn, ms >= 1000 ? ms / 100 : ms, ...args)
const wait = ms => new Promise(resolve => realSetTimeout(resolve, ms))
const { window } = new JSDOM('', { pretendToBeVisual: true })
Object.assign(globalThis, { document: window.document, HTMLElement: window.HTMLElement })
// A4's clock, held at one minute while an area is placed.
let frozen = null
const realNow = Date.now
Date.now = () => frozen ?? realNow()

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
// dnd5e's areas and the shapes each release draws them as (5.3.3 config.mjs:2520-2566; 6.0.5's the
// same but its radius an emanation and a ring of its own), and core's cone angle.
const AREAS = {
  circle: 'circle', cone: 'cone', cube: 'rect', cylinder: 'circle', line: 'ray', radius: DND5E6 ? 'emanation' : 'circle',
  sphere: 'circle', square: 'rect', wall: 'ray', ...(DND5E6 && { ring: 'ring' }),
}
CONFIG.DND5E = {
  skills: { prc: { label: 'Perception', ability: 'wis' } },
  tools: {},
  abilities: Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(key => [key, { label: key.toUpperCase() }])),
  defaultAbilities: { initiative: 'dex' },
  spellcasting: { spell: { exclusive: { spells: false, slots: false } }, pact: { exclusive: { spells: false, slots: false } } },
  damageTypes: { fire: { label: 'Fire' }, thunder: { label: 'Thunder' }, radiant: { label: 'Radiant' } },
  healingTypes: { healing: { label: 'Healing' } },
  areaTargetTypes: Object.fromEntries(Object.entries(AREAS).map(([type, template]) => [type, { label: type, template }])),
}
CONFIG.MeasuredTemplate = { defaults: { angle: 53.13 } }
settings.set('messageMode', 'public')
settings.set('criticalDamageModifiers', false)
settings.set('criticalDamageMaxDice', false)
settings.set('attackRollVisibility', 'hideAC')
const lang = JSON.parse(readFileSync(`${MODULE}/lang/en.json`, 'utf8')).SENDINGSTONE
Object.assign(game.i18n.translations, {
  'DND5E.TARGET.Action.PlaceTemplate': 'Place Template',
  ...Object.fromEntries(Object.entries(lang.Area).map(([key, words]) => [`SENDINGSTONE.Area.${key}`, words])),
})
game.i18n.format = function (key, data = {}) {
  return this.localize(key).replace(/\{(\w+)\}/g, (match, name) => ((name in data) ? String(data[name]) : match))
}
globalThis._loc ??= (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key))

const { Actor5e } = await import('./actor5e.mjs')
const { Activity, AttackActivity, SaveActivity, DamageActivity, HealActivity, activityTypes, equip, port } = await import('./activity5e.mjs')
const { midi, placeables, installMidi } = await import('./midi-fake.mjs')

// ---- dnd5e's placing, scripted ----
// Each placing takes the next step: where the Gamemaster puts it, `x`, `y` and `rotation`; or a
// cancel; and, where given, a promise it waits on first, `hold`, as a Gamemaster still placing.
// `given` keeps the data each placing handed dnd5e's hook last, `activities` the activity, and
// `previews` what dnd5e 5.3.3's preview held of the activity as it drew. `template` makes a
// MeasuredTemplate in place of a Region (A12).
const placement = { steps: [], given: [], activities: [], previews: [], template: false }
const nextStep = () => placement.steps.shift() ?? { x: 0, y: 0, rotation: 0 }
const { deepClone, mergeObject } = foundry.utils

/** A polygon's points about a point, turned by degrees. */
const turned = (x, y, rotation, points) => {
  const [cos, sin] = [Math.cos((rotation * Math.PI) / 180), Math.sin((rotation * Math.PI) / 180)]
  return points.map(point => ({ x: x + (point.x * cos) - (point.y * sin), y: y + (point.x * sin) + (point.y * cos) }))
}
const circle = (x, y, radius, n = 72) => Array.from({ length: n }, (_, k) => ({
  x: x + (radius * Math.cos((2 * Math.PI * k) / n)), y: y + (radius * Math.sin((2 * Math.PI * k) / n)),
}))
const box = (left, top, right, bottom) => [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }]
const cone = (x, y, radius, angle, rotation = 0, n = 16) => [{ x, y }, ...Array.from({ length: n + 1 }, (_, k) => {
  const at = ((rotation - (angle / 2) + ((angle * k) / n)) * Math.PI) / 180
  return { x: x + (radius * Math.cos(at)), y: y + (radius * Math.sin(at)) }
})]
const line = (x, y, length, width, rotation = 0) => turned(x, y, rotation, box(0, -width / 2, length, width / 2))
/** A Region's shape's rings, as Foundry's polygons hold them: a ring with its hole. */
const ringsOfShape = (shape, grid) => {
  const { x = 0, y = 0, rotation = 0 } = shape
  switch (shape.type) {
    case 'circle': return [circle(x, y, shape.radius)]
    case 'emanation': {
      const half = ((shape.base?.width ?? 1) * grid.size) / 2
      return [circle((shape.base?.x ?? x) + half, (shape.base?.y ?? y) + half, shape.radius + half)]
    }
    case 'cone': return [cone(x, y, shape.radius, shape.angle, rotation)]
    case 'line': return [line(x, y, shape.length, shape.width, rotation)]
    case 'rectangle': return [turned(x, y, rotation, box(0, 0, shape.width, shape.height))]
    case 'ring': return [circle(x, y, shape.radius + (shape.outerWidth ?? 0)), circle(x, y, shape.radius - (shape.innerWidth ?? 0))]
    default: return []
  }
}
const flat = ring => ({ points: ring.flatMap(point => [point.x, point.y]) })
/** dnd5e 5.3.3's template data as a Region's shape, as Foundry v14 keeps a template's area. */
const shapeOfTemplate = (data, grid) => {
  const scale = grid.size / grid.distance
  const at = { x: data.x, y: data.y, rotation: data.direction ?? 0 }
  if (data.t === 'circle') return { ...at, type: 'circle', radius: data.distance * scale }
  if (data.t === 'cone') return { ...at, type: 'cone', angle: data.angle, radius: data.distance * scale }
  if (data.t === 'ray') return { ...at, type: 'line', length: data.distance * scale, width: data.width * scale }
  return { ...at, type: 'rectangle', width: data.width * scale, height: data.width * scale }
}

// The MeasuredTemplates made at A12's switch, by uuid.
const templates = new Map()
let templateIds = 0
/** A MeasuredTemplate as core keeps one, its placeable drawing its shape about its origin. */
function templateOn(on, data) {
  const id = `template${String(++templateIds).padStart(8, '0')}`
  const template = {
    ...deepClone(data), id, documentName: 'MeasuredTemplate', parent: on, uuid: `Scene.${on.id}.MeasuredTemplate.${id}`,
    async update(changes) {
      Object.assign(this, changes)
      await Hooks.callAll('updateMeasuredTemplate', this, changes, {}, game.user?.id)
      return this
    },
    async delete() {
      templates.delete(this.uuid)
      await Hooks.callAll('deleteMeasuredTemplate', this, {}, game.user?.id)
      return this
    },
  }
  template.object = { _computeShape: () => flat(ringsOfShape(shapeOfTemplate({ ...template, x: 0, y: 0 }, on.grid), on.grid)[0]) }
  templates.set(template.uuid, template)
  return template
}

/** dnd5e 5.3.3's AbilityTemplate, its fromActivity as the source has it, its preview scripted. */
class AbilityTemplate {
  constructor(data) { this.document = data }

  static fromActivity(activity, options = {}) {
    const target = activity.target?.template ?? {}
    const templateShape = dnd5e.config.areaTargetTypes[target.type]?.template
    if (!templateShape) return null
    const rollData = activity.getRollData()
    const templateData = mergeObject({
      t: templateShape, user: game.user.id, distance: target.size, direction: 0, x: 0, y: 0, fillColor: game.user.color,
      flags: { dnd5e: {
        dimensions: { size: target.size, width: target.width, height: target.height, adjustedSize: target.type === 'radius' },
        item: activity.item.uuid, origin: activity.uuid, spellLevel: rollData.item.level,
      } },
    }, options)
    if (templateShape === 'cone') templateData.angle = CONFIG.MeasuredTemplate.defaults.angle
    if (templateShape === 'rect') Object.assign(templateData, { width: target.size, t: 'ray' })
    if (templateShape === 'ray') templateData.width = target.width ?? canvas.dimensions.distance
    if (Hooks.call('dnd5e.preCreateActivityTemplate', activity, templateData) === false) return null
    placement.activities.push(activity)
    placement.given.push(deepClone(templateData))
    const created = Array.from({ length: target.count || 1 }, () => {
      const object = new this(deepClone(templateData))
      object.activity = activity
      object.item = activity.item
      return object
    })
    Hooks.callAll('dnd5e.createActivityTemplate', activity, created)
    return created
  }

  /** Resolved with what's made; a cancel rejects with nothing, as dnd5e's does. */
  async drawPreview() {
    const step = nextStep()
    placement.previews.push({ activity: this.activity, item: this.item })
    await step.hold
    if (step.cancel) return Promise.reject()
    const data = { ...this.document, x: step.x, y: step.y, direction: step.rotation ?? 0 }
    if (placement.template) return canvas.scene.createEmbeddedDocuments('MeasuredTemplate', [data])
    return canvas.scene.createEmbeddedDocuments('Region', [{ name: 'Template', shapes: [shapeOfTemplate(data, canvas.scene.grid)], flags: data.flags }])
  }
}

/** dnd5e 6.0.5's TemplatePlacement, its fromActivity as the source has it, its placing scripted. */
const TemplatePlacement = {
  createShapeData({ type, ...sizes }) {
    const scale = canvas.scene.grid.size / canvas.scene.grid.distance
    const [size, width] = [sizes.size * scale, sizes.width * scale]
    const data = { x: 0, y: 0, rotation: 0, type }
    switch (type) {
      case 'circle': return { ...data, radius: size }
      case 'cone': return { ...data, angle: CONFIG.MeasuredTemplate.defaults.angle, radius: size }
      case 'emanation': return { base: { ...data, width: 1, height: 1, type: 'token' }, radius: size, type: 'emanation' }
      case 'ray': case 'line': return { ...data, length: size, width, type: 'line' }
      case 'rect': case 'rectangle': return { ...data, width: size, height: size, type: 'rectangle' }
      case 'ring': return { ...data, radius: size, outerWidth: width, innerWidth: 0 }
      default: return data
    }
  },
  /** Each shape placed in turn, as `placeRegions` places each Region, a step each; a cancel places none. */
  async place(config) {
    const placed = []
    for (const shape of config.shapes) {
      const step = nextStep()
      await step.hold
      if (step.cancel) return []
      const made = this.createShapeData(shape)
      placed.push((made.type === 'emanation') ? { ...made, base: { ...made.base, x: step.x, y: step.y } } : { ...made, x: step.x, y: step.y, rotation: step.rotation ?? 0 })
    }
    return placed
  },
  async fromActivity(activity, { createData = {}, placementConfig = {} } = {}) {
    const target = activity.target?.template ?? {}
    const templateShape = dnd5e.config.areaTargetTypes[target.type]?.template
    if (!templateShape) return null
    const templateData = { type: templateShape, size: target.size || undefined, width: target.width || undefined, height: target.height || undefined }
    const config = mergeObject({ color: game.user.color, shapes: Array.from({ length: target.count || 1 }, () => deepClone(templateData)) }, placementConfig)
    if (Hooks.call('dnd5e.preCreateMeasuredTemplate', activity, config) === false) return null
    placement.activities.push(activity)
    const placements = await this.place(config)
    if (!placements?.length) return null
    const rollData = activity.getRollData()
    const regionData = [mergeObject({
      name: `${activity.item.name} [${game.user.name}]`, color: game.user.color, shapes: placements, levels: [canvas.level.id],
      restriction: { enabled: true, type: 'move' }, attachment: { token: undefined }, visibility: 2, highlightMode: 'coverage',
      flags: { dnd5e: {
        activity: activity.uuid, dimensions: { size: templateData.size, width: templateData.width, height: templateData.height, units: 'ft' },
        item: activity.item.uuid, origin: activity.getUsageToken?.()?.uuid, spellLevel: rollData.item.level,
      } },
    }, createData)]
    if (Hooks.call('dnd5e.createMeasuredTemplate', activity, regionData) === false) return null
    placement.given.push(deepClone(regionData[0]))
    const created = await canvas.scene.createEmbeddedDocuments('Region', regionData)
    Hooks.callAll('dnd5e.postCreateMeasuredTemplate', activity, created)
    return created
  },
}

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
  config: CONFIG.DND5E,
  canvas: { AbilityTemplate, TemplatePlacement },
}
globalThis.Item = { implementation: class { constructor(data) { Object.assign(this, data); this.system ??= {} } } }
// Foundry's fromUuidSync for Regions (effects-core.mjs), wrapped by token-core.mjs's for tokens, and
// here for the MeasuredTemplates A12 makes.
const { installEffectsCore, regionOn, regions } = await import('./effects-core.mjs')
installEffectsCore()
const { placeToken, scene } = await import('./token-core.mjs')
const sceneSync = globalThis.fromUuidSync
globalThis.fromUuidSync = (uuid, options) => templates.get(uuid) ?? sceneSync(uuid, options)

// ---- The users ----
users.activeGM = user('gm', 'Gamemaster', true)
const gm = users.get('gm')
gm.targets = new Set()
// Another Gamemaster's client, which isn't the bridge; and an Assistant, who may make neither a
// Region nor a template, as core's role permissions may have it.
const gm2 = user('gm2', 'Second Gamemaster', true)
Object.assign(gm2, { isActiveGM: false, targets: new Set() })
const asst = user('asst', 'Assistant', true, 3)
Object.assign(asst, { isActiveGM: false, targets: new Set(), can: right => !['REGION_CREATE', 'TEMPLATE_CREATE'].includes(right) })
// A player who may make templates and Regions, as core's defaults may let one: so only Place area's own
// check of a Gamemaster keeps it off her client, not dnd5e's rule.
const alice = user('alice', 'Alice')
alice.permissions = { REGION_CREATE: true, TEMPLATE_CREATE: true }
if (MIDI) installMidi()
// Another module's kind of activity, which the app doesn't use: posted as it is (asIs).
activityTypes.homebrew = class HomebrewActivity extends Activity { static type = 'homebrew'; static title = 'Homebrew' }

const add = actor => { actors.set(actor.id, actor); return actor }
const spell = (id, name, level, activity) => ({ id, name, type: 'spell', system: { level, method: 'spell', properties: [] }, activities: [activity] })
const d6 = (number, type) => [{ number, denomination: 6, types: [type] }]
// Ember, Alice's sorcerer: a Fireball, a 20-foot sphere, upcast with a die a level; Fire Breath, a
// feature's 30-foot cone from herself; a cube that asks saves and deals no damage; another module's
// sphere; a save at one creature, with no area; an attack at a 20-foot sphere; Spirit Guardians, a
// Self radius, which Midi-QOL places around her; Twin Flares, two 10-foot spheres; and under
// Midi-QOL its emanation with no template.
const ember = add(new Actor5e({ id: 'ember', name: 'Ember', owners: ['alice'], mods: { cha: 3, dex: 2 }, hp: { value: 30, max: 30, temp: 0 } }))
alice.character = ember
equip(ember, {
  spells: {
    ...Object.fromEntries([1, 2, 3, 4].map(level => [`spell${level}`, { value: 20, max: 20, level }])),
    ...Object.fromEntries([5, 6, 7, 8, 9].map(level => [`spell${level}`, { value: 0, max: 0, level }])),
  },
  items: [
    spell('fireball', 'Fireball', 3, {
      id: 'fireball-blast', type: 'save', range: 'ft', template: 'sphere', templateSize: 20, affects: 'creature', save: ['dex'], dc: 15,
      damage: [{ number: 8, denomination: 6, types: ['fire'], scaling: 1 }],
    }),
    { id: 'breath', name: 'Fire Breath', type: 'feat', system: { properties: [] },
      activities: [{ id: 'breath-cone', type: 'save', range: 'self', template: 'cone', templateSize: 30, affects: 'creature', save: ['dex'], dc: 13, damage: d6(2, 'fire') }] },
    spell('mire', 'Sinking Mire', 1, { id: 'mire-pull', type: 'save', range: 'ft', template: 'cube', templateSize: 20, affects: 'creature', save: ['str'], dc: 14, effects: ['Restrained'] }),
    spell('hexburst', 'Hex Burst', 1, { id: 'hexburst-use', type: 'homebrew', range: 'ft', template: 'sphere', templateSize: 10, affects: 'creature', count: 2 }),
    spell('lash', 'Thunder Lash', 0, { id: 'lash-crack', type: 'save', range: 'ft', affects: 'creature', count: 1, save: ['con'], dc: 13, damage: d6(1, 'thunder') }),
    spell('spray', 'Acid Spray', 1, { id: 'spray-attack', type: 'attack', ability: 'cha', range: 'ft', template: 'sphere', templateSize: 20, affects: 'creature', damage: d6(1, 'fire') }),
    spell('guardians', 'Spirit Guardians', 3, { id: 'guardians-aura', type: 'save', range: 'self', template: 'radius', templateSize: 15, affects: 'creature', save: ['wis'], dc: 15, damage: d6(3, 'radiant') }),
    spell('flares', 'Twin Flares', 2, { id: 'flares-burst', type: 'save', range: 'ft', template: 'sphere', templateSize: 10, templateCount: 2, affects: 'creature', save: ['dex'], dc: 13, damage: d6(2, 'fire') }),
    ...(MIDI ? [
      spell('calm', 'Calming Aura', 1, { id: 'calm-aura', type: 'save', range: 'self', template: 'emanationNoTemplate', affects: 'creature', save: ['wis'], dc: 15, effects: ['Calmed'] }),
    ] : []),
  ],
})
const foe = (id, name) => {
  const actor = add(new Actor5e({ id, name, mods: {}, hp: { value: 60, max: 60, temp: 0 } }))
  actor.type = 'npc'
  equip(actor, { ac: 12 })
  return actor
}
const [goblin, orc, wolf, bandit] = [foe('goblin', 'Goblin'), foe('orc', 'Orc'), foe('wolf', 'Wolf'), foe('bandit', 'Bandit')]

// ---- The scenes: square grids of 100 pixels to 5 feet ----
const GRID = { size: 100, sizeX: 100, sizeY: 100, distance: 5, units: 'ft', type: 1, isSquare: true, isHexagonal: false, isGridless: false }
const viewed = []
const home = scene('scene', { active: true })
const far = scene('far')
for (const each of [home, far]) {
  Object.assign(each, {
    grid: GRID,
    /** As core's: the Gamemaster's canvas made to show it. */
    async view() {
      viewed.push(this.id)
      canvas.scene = this
    },
    /** As core's, its documents made, then each one's hook. */
    async createEmbeddedDocuments(type, data) {
      const made = data.map(each => ((type === 'Region') ? regionOn(this, each) : templateOn(this, each)))
      for (const document of made) {
        if (type === 'Region') {
          Object.defineProperty(document, 'polygons', {
            configurable: true, get() { return (this._source.shapes ?? []).flatMap(shape => ringsOfShape(shape, GRID)).map(flat) },
          })
        }
        await Hooks.callAll((type === 'Region') ? 'createRegion' : 'createMeasuredTemplate', document, {}, game.user?.id)
      }
      return made
    },
  })
}
const put = (on, actor, x, y) => Object.assign(placeToken(on, actor, { id: `tok-${actor.id}`, actorLink: true }), { x, y, width: 1, height: 1, disposition: -1 })
const tokens = {
  ember: put(home, ember, 100, 1700), goblin: put(home, goblin, 900, 900), orc: put(home, orc, 1300, 1000),
  wolf: put(home, wolf, 1600, 1600), bandit: put(far, bandit, 300, 300),
}
// The Bandit on another scene: no drawing on the Gamemaster's canvas.
tokens.bandit.object = null

const fight = combat('fight')
for (const [id, actor, token, sceneId] of [
  ['cb-gob', goblin, tokens.goblin, 'scene'], ['cb-orc', orc, tokens.orc, 'scene'], ['cb-wolf', wolf, tokens.wolf, 'scene'],
  ['cb-bandit', bandit, tokens.bandit, 'far'],
]) combatant(fight, id, actor, { token, tokenId: token.id, sceneId })
fight.getCombatantsByActor = actor => fight.combatants.filter(cb => cb.actor?.id === actor.id)
game.combat = fight

// The Gamemaster's canvas: the scene viewed, its grid, its level; its targets. Under Midi-QOL, its
// placeables the home scene's tokens, Midi's stand-in targeting them.
const canvasOf = { grid: GRID, dimensions: { distance: 5, size: 100 }, level: { id: 'level' } }
if (MIDI) {
  for (const token of home.tokens) placeables.set(token.id, token.object)
  Object.assign(canvas, canvasOf, { scene: home })
} else {
  globalThis.canvas = {
    ...canvasOf, scene: home,
    tokens: { setTargets(ids) { game.user.targets = new Set(ids.map(id => canvas.scene?.tokens.get(id)?.object).filter(Boolean)) } },
  }
  // dnd5e's Place Template on an area's card, which a use from the app goes without.
  port.placeTemplate = true
}
// dnd5e reads the canvas through `game.canvas` (mixin.mjs:775).
Object.defineProperty(game, 'canvas', { configurable: true, get: () => globalThis.canvas })

// ---- The app ----
const READS = { commands: true, inFoundry: 2 }
const app = { events: [], polls: [], waiting: new Map(), wake: null }
const json = body => ({ ok: true, status: 200, statusText: 'OK', headers: new Headers({ 'content-type': 'application/json' }), json: async () => body })
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body)
  if (String(url).endsWith('/api/events')) {
    app.events.push(body)
    const announcing = ['bridge.hello', 'bridge.heartbeat'].includes(body.type)
    return announcing ? json({ features: READS }) : { ok: true, status: 204, statusText: 'No Content', headers: new Headers() }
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
const pick = combatantId => ({ combatId: 'fight', combatantId })
const PICKS = [pick('cb-gob'), pick('cb-orc'), pick('cb-wolf'), pick('cb-bandit')]
const queue = command => {
  app.waiting.set('camp-a', [...(app.waiting.get('camp-a') ?? []), command])
  app.wake?.()
}
const results = id => app.events.filter(e => (e.type === 'command.result') && (e.data.id === id)).map(e => e.data)
async function until(test, what, ms = 4000) {
  const end = realNow() + ms
  while (!test()) {
    if (realNow() > end) throw new Error(`Timed out waiting for ${what}`)
    await wait(5)
  }
}
async function send(command) {
  queue(command)
  await until(() => results(command.id).length, `the result of ${command.id}`)
  return results(command.id)[0]
}
const use = (item, activity, fields = {}) => send({ id: `use-${++ids}`, actorId: 'ember', kind: 'use', item, activity, targets: [], slot: null, ...fields })
const attack = (item, activity, fields = {}) => send({
  id: `atk-${++ids}`, actorId: 'ember', kind: 'attack', item, activity, mode: 0, explicit: false, extras: [], dice: [{ faces: 20, results: [19] }], ...fields,
})
const damage = (useId, dice) => send({ id: `dmg-${++ids}`, actorId: 'ember', kind: 'damage', use: useId, dice })
const diceFor = (preview, value) => preview.rolls.flatMap(roll => roll.dice)
  .map(({ faces, number }) => ({ faces, results: Array.from({ length: number }, () => Math.min(value, faces)) }))
const useCard = id => [...messages.values()].find(m => m.flags?.['sending-stone']?.use === id)
const checkOf = card => card?.flags?.['sending-stone']?.areaCheck ?? null
const workflowOf = id => midi.made.find(w => w.workflowOptions.sendingStone === id)
const ended = workflow => workflow.currentAction === workflow.WorkflowState_Completed
const idsOf = set => [...(set ?? [])].map(token => token.id).sort()
const activityOf = (item, id) => ember.items.get(item).system.activities.get(id)
// The buttons a card shows, by action: drawn into its content under dnd5e 5, listed in
// `system.buttons` under dnd5e 6.
const actionsOf = card => [
  ...[...String(card?.content ?? '').matchAll(/data-action="(\w+)"/g)].map(match => match[1]),
  ...(card?.system?.buttons ?? []).map(button => button.action ?? button.dataset?.action),
]
// Every chat event the app was sent of a message.
const chatEvents = id => app.events.filter(e => ['chat.message.created', 'chat.message.updated'].includes(e.type) && (e.data.message?.id === id))

// A card drawn as a client's chat log draws it, and dnd5e's hook fired with it, as the user given.
const swapped = async (viewer, run) => {
  const was = Object.getOwnPropertyDescriptor(game, 'user')
  Object.defineProperty(game, 'user', { configurable: true, get: () => viewer })
  try {
    return await run()
  } finally {
    Object.defineProperty(game, 'user', was)
  }
}
async function render(card, viewer = gm) {
  const html = document.createElement('li')
  html.className = 'chat-message message'
  html.innerHTML = `<header class="message-header"></header><div class="message-content">${card.content ?? ''}</div>`
  await swapped(viewer, () => Hooks.callAll('dnd5e.renderChatMessage', card, html))
  return html
}
const placesOf = html => html.querySelectorAll('.sending-stone-area-place')
const whichOf = html => html.querySelectorAll('.sending-stone-area-which')
const lineOf = html => html.querySelector('.sending-stone-area-line:not(.sending-stone-area-which)')?.textContent.replace(/ /g, ' ') ?? null
// A button pressed, and its work waited on, as it's disabled while it runs.
async function press(button) {
  button.click()
  await until(() => !button.disabled, 'the button to finish')
}
// Place area pressed on a card, at the step given.
async function placeOn(card, step) {
  placement.steps.push(step)
  const html = await render(card)
  const [button] = placesOf(html)
  assert.ok(button, `a Place area to press on ${card.id}`)
  await press(button)
  return checkOf(card)
}
// The writes to a card, as core tells each client of them.
const writes = new Map()
Hooks.on('updateChatMessage', message => { writes.set(message.id, (writes.get(message.id) ?? 0) + 1) })

// ---- Start-up ----
await import(`${MODULE}/scripts/module.mjs`)
await Hooks.callAll('init')
settings.set('listenerUrl', 'https://stone.example')
settings.set('campaignSecrets', { 'camp-a': 'ashlands-secret' })
settings.set('campaigns', [{ id: 'camp-a', title: 'Ashlands', characters: ['ember'], rolls: true, attacks: true }])
settings.set('chatEvents', true)
// The Bandit, on another scene, is used at all the same, as the Gamemaster allows.
if (MIDI) settings.set('offCanvasTargets', true)
await Hooks.callAll('ready')
const { diceStatus } = await import(`${MODULE}/scripts/dice-plan.mjs`)
const { rollFeatures } = await import(`${MODULE}/scripts/commands.mjs`)
const { AREA_SLACK, footprintOf, insideAnyArea, insideArea } = await import(`${MODULE}/scripts/area-check.mjs`)
await until(() => app.polls.length > 0, 'the first fetch')
assert.equal(diceStatus.ready, true, `self-test: ${diceStatus.error}`)
await until(() => app.events.some(e => (e.type === 'character.updated') && (e.data.character.id === 'ember')), 'the sheet after the hello')

// ---- A1: the hello ----
{
  const said = app.events.filter(e => (e.type === 'bridge.hello') && (e.campaign.id === 'camp-a')).at(-1).data.features.rolls
  // Changed on purpose (module 0.64.0, item 203): `heldUses` after it, last.
  assert.deepEqual([said.areaCheck, Object.keys(said).slice(-2)], [true, ['areaCheck', 'heldUses']], "the hello's rolls say areaCheck, then heldUses last")
  assert.deepEqual([rollFeatures({ rolls: false }).areaCheck, rollFeatures({ rolls: true, attacks: true }).areaCheck], [true, true], 'rolls off and on')
  assert.deepEqual(Object.keys(rollFeatures({ rolls: false })).slice(-4), ['asIsTargets', 'areaCheck', 'heldUses', 'reason'], 'rolls off: areaCheck after asIsTargets, then heldUses, then the reason')
  ok('A1: the hello says areaCheck true, last of its rolls but heldUses, with rolls on and off (off, after asIsTargets, the reason last)')
}

// ---- A2, A3, A4: Ember's Fireball at the Goblin, the Orc, the Wolf and the Bandit ----
const fireball = await use('fireball', 'fireball-blast', { targets: PICKS, slot: 'spell4' })
assert.equal(fireball.status, 'done', JSON.stringify(fireball))
const card = useCard(fireball.id)
{
  if (!MIDI) assert.ok(!actionsOf(card).includes('placeTemplate'), `no Place Template on the card: ${actionsOf(card)}`)
  const drawn = await render(card)
  assert.equal(placesOf(drawn).length, 1, "one Place area on the Gamemaster's client")
  assert.equal(placesOf(drawn)[0].textContent.trim(), 'Place area', 'its words')
  // dnd5e 5.3.3's card keeps its row of buttons, Place Template taken off it: Place area is put in it.
  if (!MIDI && !DND5E6) assert.ok(placesOf(drawn)[0].parentElement.matches('.card-buttons'), "Place area in the card's row of buttons")
  await swapped(gm, () => Hooks.callAll('dnd5e.renderChatMessage', card, drawn))
  assert.equal(placesOf(drawn).length, 1, 'drawn again, still one')
  assert.equal(placesOf(await render(card, alice)).length, 0, "none on a player's")
  // Under Midi-QOL with Auto Target off, as here, but Midi's Place Measured Template not on its card
  // (`midi.placeTemplateButton` off): nothing to tell Place area from.
  assert.equal(whichOf(drawn).length, 0, MIDI ? "no line telling the buttons apart where Midi's card has no Place Measured Template" : 'no line telling the buttons apart without Midi-QOL')
  ok(`A2: ${MIDI ? "Midi's" : `dnd5e ${DND5E6 ? 6 : 5}'s`} card of a Fireball from the app${MIDI ? '' : ', which has no Place Template,'} has one Place area for the Gamemaster, still one drawn twice, and none for a player${MIDI ? "; no line telling the buttons apart, with no Place Measured Template on it, Auto Target off" : ''}`)
}
// The same picks attacked with Acid Spray, an area attack: its card too has Place area in place of
// dnd5e's Place Template (dnd5eAttack's own hook, as dnd5eUse's).
const sprayed = await attack('spray', 'spray-attack', { targets: PICKS, slot: 'spell1' })
assert.equal(sprayed.status, 'done', JSON.stringify(sprayed))
const sprayCard = useCard(sprayed.id)
{
  if (!MIDI) assert.ok(!actionsOf(sprayCard).includes('placeTemplate'), `no Place Template on the attack's card: ${actionsOf(sprayCard)}`)
  assert.equal(placesOf(await render(sprayCard)).length, 1, "one Place area on the attack's card")
  ok(`A2: the card of an area attack from the app${MIDI ? '' : ', which has no Place Template,'} has one Place area too`)
}
{
  assert.equal(placesOf(await render(card, asst)).length, 0, 'an Assistant who may make no Region')
  const viewing = canvas.scene
  canvas.scene = null
  try {
    assert.equal(placesOf(await render(card)).length, 0, 'no scene viewed')
  } finally {
    canvas.scene = viewing
  }
  ok('A3: no Place area where dnd5e would hide its own Place Template: for a user who may not make one, or with no scene viewed')
}
{
  const told = chatEvents(card.id).length
  const before = chatEvents(card.id).at(-1).data.message
  // Since module 0.62.0 (item 183): under dnd5e 6, the card as the app was told it is told by its
  // type, its targets the four picks the module's flags name; under Midi-QOL, whose card's `system`
  // names only the three drawn, the Bandit, on another scene, kept by the flags alone.
  const picked = ['Goblin', 'Orc', 'Wolf', 'Bandit']
  if (DND5E6) {
    assert.deepEqual([before.dnd5e.messageType, before.dnd5e.roll], ['usage', null], 'the card told by its type')
    assert.deepEqual(before.dnd5e.targets.map(target => target.name), picked, "the card's targets the four picks")
    assert.deepEqual(card.system.targets.map(target => target.name), MIDI ? picked.slice(0, 3) : picked, MIDI ? '`system` naming the three drawn' : '`system` naming the four')
  }
  frozen = new Date(2026, 11, 16, 20, 12).getTime()
  let check
  try {
    check = await placeOn(card, { x: 1100, y: 1100 })
  } finally {
    frozen = null
  }
  const [activity, given] = [placement.activities.at(-1), placement.given.at(-1)]
  assert.deepEqual([activity?.id, activity?.item.flags.dnd5e?.scaling, given.flags.dnd5e.spellLevel], ['fireball-blast', 1, 4], "dnd5e's placing given the activity as cast, at the 4th level")
  const activityUuid = `${ember.uuid}.Item.fireball.Activity.fireball-blast`
  const links = DND5E6 ? [given.flags.dnd5e.activity] : [given.flags.dnd5e.item, given.flags.dnd5e.origin]
  if (MIDI) assert.deepEqual(links, DND5E6 ? [undefined] : [undefined, undefined], 'unlinked under Midi-QOL')
  else assert.deepEqual(links, DND5E6 ? [activityUuid] : [`${ember.uuid}.Item.fireball`, activityUuid], 'linked to the activity')
  assert.equal(given.flags['sending-stone'].area, card.id, "the card's id in its flags")
  assert.equal(check.areas.length, 1, 'one area')
  const area = regions.get(check.areas[0])
  assert.equal(area?.flags['sending-stone'].area, card.id, 'the Region made, flagged')
  assert.deepEqual([check.sceneId, check.inside, check.outside, check.elsewhere, check.insideTokens],
    ['scene', ['Goblin', 'Orc'], ['Wolf'], ['Bandit'], [tokens.goblin.uuid, tokens.orc.uuid]], 'who it catches')
  const drawn = await render(card)
  assert.equal(lineOf(drawn), 'Area placed at 8:12 PM. In it: Goblin, Orc. Outside it: Wolf. Elsewhere: Bandit.', 'the line')
  assert.deepEqual([...drawn.querySelectorAll('.sending-stone-area-buttons button')].map(button => button.textContent.trim()),
    ['Select those inside', 'Place again'], 'Select those inside and Place again beneath it')
  // Placed, the line and then its buttons are put after the card's row of buttons, where it has one
  // (dnd5e 5.3.3's, without Midi-QOL), or else at the end of its content.
  const row = drawn.querySelector('.card-buttons')
  const [line, buttons] = [drawn.querySelector('.sending-stone-area-line'), drawn.querySelector('.sending-stone-area-buttons')]
  assert.equal(Boolean(row), !MIDI && !DND5E6, "a row of buttons on dnd5e 5.3.3's card alone")
  if (row) assert.deepEqual([row.nextElementSibling, line?.nextElementSibling], [line, buttons], "the line, then its buttons, after the card's row of buttons")
  else assert.deepEqual([line?.parentElement, line?.nextElementSibling], [drawn.querySelector('.message-content'), buttons], 'the line, then its buttons, in the content')
  const after = chatEvents(card.id).slice(told)
  assert.deepEqual(after.map(e => [e.type, e.data.changes]), [['chat.message.updated', ['flags']]], 'the app told once, of its flags')
  assert.deepEqual(after[0].data.message, before, 'the message as the app was told it before')
  ok(`A4: dnd5e's placing of the Fireball as cast, ${MIDI ? 'unlinked under Midi-QOL' : 'linked to its activity'}, the card's id in its flags; the line "Area placed at 8:12 PM. In it: Goblin, Orc. Outside it: Wolf. Elsewhere: Bandit."; the app told only that its flags changed`)
  if (DND5E6) ok(`A4, since module 0.62.0 (item 183): under dnd5e 6 the card as the app was told it has messageType "usage", roll none, and its targets the four picks${MIDI ? ", the Bandit kept by the module's flags where Midi's card names the three drawn in `system`" : ''}`)
}
{
  // Acid Spray's area placed alike: the attack kept its picks (pickTokens) as a use does, so the Wolf
  // is outside it and the Bandit elsewhere, not left out as a card with no picks would leave them.
  const check = await placeOn(sprayCard, { x: 1100, y: 1100 })
  assert.equal(check.areas.length, 1, "one area for the attack's card")
  assert.deepEqual([check.inside, check.outside, check.elsewhere], [['Goblin', 'Orc'], ['Wolf'], ['Bandit']], 'who the attack\'s area catches, of its picks')
  ok('A4: an area attack\'s area placed alike: in it the Goblin and the Orc, outside it the Wolf, the Bandit elsewhere, from the picks the attack kept')
}
{
  // Sinking Mire's 20-foot cube over [1000, 1400] each way, its picks moved to its right edge as the
  // check is made with the scene's slack, a hundredth of its 100-pixel square: the Goblin edge-on
  // to it, the Orc a pixel in, the Wolf half a pixel in, within the slack.
  const mired = await use('mire', 'mire-pull', { targets: [pick('cb-gob'), pick('cb-orc'), pick('cb-wolf')], slot: 'spell1' })
  assert.equal(mired.status, 'done', JSON.stringify(mired))
  const homes = ['goblin', 'orc', 'wolf'].map(name => [name, { x: tokens[name].x, y: tokens[name].y }])
  await tokens.goblin.update({ x: 1400, y: 1000 })
  await tokens.orc.update({ x: 1399, y: 1100 })
  await tokens.wolf.update({ x: 1399.5, y: 1200 })
  try {
    // dnd5e 5.3.3 draws a cube as a ray as wide as it's long, from the middle of one side.
    const check = await placeOn(useCard(mired.id), DND5E6 ? { x: 1000, y: 1000 } : { x: 1000, y: 1200 })
    assert.deepEqual([check.inside, check.outside], [['Orc'], ['Goblin', 'Wolf']], 'edge-on and within the slack outside, a pixel in inside')
  } finally {
    for (const [name, home] of homes) await tokens[name].update(home)
  }
  ok("A4: the scene's slack, a hundredth of a square: a token edge-on to the area, or half a pixel in, outside it; one a pixel in, inside")
}

// ---- A5: inside, pure ----
{
  const slack = AREA_SLACK * GRID.size
  assert.equal(slack, 1, 'a hundredth of a square')
  const square = (left, top, size = 100) => [box(left, top, left + size, top + size)]
  // A hex grid, pointy-top, odd rows shifted, its hexes 100 pixels from point to point.
  const [w, h] = [Math.sqrt(3) * 50, 100]
  const hexGrid = {
    isHexagonal: true, isGridless: false, size: 100,
    getVertices({ i, j }) {
      const [cx, cy] = [(j * w) + ((i % 2) ? w / 2 : 0) + (w / 2), (i * 0.75 * h) + (h / 2)]
      return Array.from({ length: 6 }, (_, k) => ({ x: cx + (50 * Math.cos(((60 * k) - 90) * Math.PI / 180)), y: cy + (50 * Math.sin(((60 * k) - 90) * Math.PI / 180)) }))
    },
  }
  const large = { parent: { grid: hexGrid }, x: 0, y: 0, width: 2, height: 2, getOccupiedGridSpaceOffsets: () => [{ i: 0, j: 0 }, { i: 0, j: 1 }, { i: 1, j: 0 }] }
  const gridless = { isHexagonal: false, isGridless: true, size: 100 }
  // Its shape about its own origin, as a token's placeable holds it; the token at (300, 200).
  const ellipse = { parent: { grid: gridless }, x: 300, y: 200, width: 1, height: 1, object: { shape: flat(circle(50, 50, 50, 48)) } }
  const boxed = { parent: { grid: GRID }, x: 200, y: 300, width: 2, height: 1 }
  const rows = [
    ['a corner clipped by a circle, between the test points', [circle(80, -20, 40)], square(100, 0), true],
    ["a circle across an edge, between its corners", [circle(150, -100, 110)], square(100, 0), true],
    ['a box edge-on to a square area', [box(0, 0, 200, 100)], square(200, 0), false],
    ['the same a pixel in', [box(0, 0, 200, 100)], square(199, 0), true],
    ['the same half a pixel in, within the slack', [box(0, 0, 200, 100)], square(199.5, 0), false],
    ["wholly in a ring's hole", [circle(0, 0, 300), circle(0, 0, 200)], [box(-50, -50, 50, 50)], false],
    ['across a ring', [circle(0, 0, 300), circle(0, 0, 200)], [box(150, -50, 250, 50)], true],
    ['a box larger than the area round it', [circle(500, 500, 50)], [box(400, 400, 700, 700)], true],
    ["beside a cone's side, within its bounding box", [cone(0, 0, 600, 53.13)], square(200, 160), false],
    ["a line's far end", [line(0, 0, 600, 100)], square(550, 0), true],
    ['a thin bar across a token, no corner of either in the other, their edges crossing', [box(-50, 95, 250, 105)], [box(0, 0, 200, 200)], true],
    ['the same bar beside the token, its ends past it, no edges crossing', [box(-50, 205, 250, 215)], [box(0, 0, 200, 200)], false],
    ['a large token on a hex grid, its box corner in a circle but none of its hexes', [circle(-5, -5, 20)], footprintOf(large), false],
    ['the same, one hex clipped', [circle(w, 190, 30)], footprintOf(large), true],
    ['gridless, an elliptical token whose box corner is in the area but not its shape', [circle(295, 195, 20)], footprintOf(ellipse), false],
    ['gridless, the same token caught at its shape, about its position', [circle(350, 250, 20)], footprintOf(ellipse), true],
  ]
  for (const [why, rings, footprint, inside] of rows) assert.equal(insideArea(rings, footprint, slack), inside, why)
  // Two of dnd5e 5's templates overlapping, a token in both: each checked on its own catches it; their
  // rings taken as one, even-odd, would take it for one in a hole.
  const [left, right, both] = [[box(0, 0, 200, 200)], [box(100, 0, 300, 200)], [box(120, 50, 180, 150)]]
  assert.equal(insideAnyArea([left, right], both, slack), true, 'a token where two areas overlap: caught')
  assert.equal(insideArea([...left, ...right], both, slack), false, 'their rings as one, even-odd: not')
  assert.equal(insideAnyArea([left, right], [box(250, 50, 290, 150)], slack), true, 'in the second alone: caught')
  assert.equal(insideAnyArea([left, right], [box(320, 50, 380, 150)], slack), false, 'in neither: not')
  assert.deepEqual(footprintOf(boxed), [box(200, 300, 400, 400)], 'a square grid: its box')
  assert.deepEqual(footprintOf(large).map(hex => hex.length), [6, 6, 6], "a hex grid: each of its hexes, from the grid's vertices")
  assert.deepEqual(footprintOf(large)[2], hexGrid.getVertices({ i: 1, j: 0 }), 'its third')
  assert.deepEqual(footprintOf(ellipse), [circle(50, 50, 50, 48).map(({ x, y }) => ({ x: x + 300, y: y + 200 }))], 'gridless: its shape, about its position')
  ok(`A5: inside, any part of a token's space: ${rows.map(([why, , , inside]) => `${why}, ${inside ? 'in' : 'out'}`).join('; ')}; where two areas overlap, in the second alone, in neither; a token's space its box, its hexes or its shape`)
}

// ---- A6: Select those inside ----
{
  const select = async () => {
    const [button] = (await render(card)).querySelectorAll('.sending-stone-area-select')
    assert.ok(button, 'Select those inside')
    return button
  }
  // The Gamemaster targeting the Wolf, outside the area: Select those inside sets the targets.
  canvas.tokens.setTargets(['tok-wolf'])
  assert.deepEqual(idsOf(game.user.targets), ['tok-wolf'], 'the Wolf targeted first')
  await press(await select())
  assert.deepEqual(idsOf(game.user.targets), ['tok-goblin', 'tok-orc'], 'the Goblin and the Orc targeted, the Wolf no longer')
  game.user.targets = new Set()
  await far.view()
  const views = viewed.length
  await press(await select())
  assert.deepEqual([viewed.slice(views), canvas.scene.id, idsOf(game.user.targets)], [['scene'], 'scene', ['tok-goblin', 'tok-orc']], "another scene viewed: the area's viewed first")
  if (MIDI) {
    // A use from the app in flight, held as its saves are asked: Select waits for it.
    let release = null
    let asked = false
    midi.beforeSaves = async () => { asked = true; await new Promise(resolve => { release = resolve }) }
    const held = use('mire', 'mire-pull', { targets: [pick('cb-wolf')], slot: 'spell1' })
    await until(() => asked, 'the mire to ask its saves')
    const button = await select()
    button.click()
    await wait(60)
    assert.deepEqual([button.disabled, idsOf(game.user.targets)], [true, ['tok-wolf']], 'Select waiting on the use in flight, its target the Wolf')
    release()
    assert.equal((await held).status, 'done', 'the mire made')
    await until(() => !button.disabled, 'Select')
    assert.deepEqual(idsOf(game.user.targets), ['tok-goblin', 'tok-orc'], 'then the Goblin and the Orc')
  }
  ok(`A6: Select those inside targets the Goblin and the Orc in place of the Wolf the Gamemaster targeted, the area's scene viewed first where another is${MIDI ? ', after a use from the app in flight' : ''}`)
}

// ---- A7: Place again ----
{
  const was = deepClone(checkOf(card))
  const order = []
  const created = Hooks.on('createRegion', region => { order.push(['create', region.uuid]) })
  const deleted = Hooks.on('deleteRegion', region => { order.push(['delete', region.uuid]) })
  let check
  try {
    assert.equal(placesOf(await render(card))[0].textContent.trim(), 'Place again', 'Place again')
    check = await placeOn(card, { x: 1150, y: 1150 })
  } finally {
    Hooks.off('createRegion', created)
    Hooks.off('deleteRegion', deleted)
  }
  assert.notEqual(check.areas[0], was.areas[0], 'a new area')
  assert.deepEqual(order, [['create', check.areas[0]], ['delete', was.areas[0]]], 'made, then the earlier deleted')
  assert.deepEqual([regions.has(was.areas[0]), regions.has(check.areas[0]), check.inside], [false, true, ['Goblin', 'Orc']], 'the earlier gone')
  const kept = deepClone(checkOf(card))
  const html = await render(card)
  const cancelled = await placeOn(card, { cancel: true })
  assert.deepEqual([cancelled, regions.has(kept.areas[0]), lineOf(await render(card))], [kept, true, lineOf(html)], 'cancelled: the area and its line kept')
  ok('A7: Place again makes a new area, then deletes the earlier; a placing cancelled keeps the area and its line')
}

// ---- A8: no picks ----
{
  const breath = await use('breath', 'breath-cone', { targets: [] })
  assert.equal(breath.status, 'done', JSON.stringify(breath))
  const breathCard = useCard(breath.id)
  const check = await placeOn(breathCard, { x: 1500, y: 1300, rotation: 90 })
  assert.deepEqual([check.inside, check.outside, check.elsewhere], [['Wolf'], [], []], 'Fire Breath at no one: everyone its cone catches')
  assert.match(lineOf(await render(breathCard)), /^Area placed at .+\. In it: Wolf\.$/, 'its line')
  // Picks with no token by the time the area is placed, listed under Elsewhere by their stored names:
  // the Orc's kept with none (an actor with no token on a scene), and the Wolf's a token, in the
  // area, deleted before the placing; no token looked up for a pick that kept none.
  const gone = await use('fireball', 'fireball-blast', { targets: PICKS, slot: 'spell3' })
  assert.equal(gone.status, 'done', JSON.stringify(gone))
  const goneCard = useCard(gone.id)
  const spare = Object.assign(placeToken(home, wolf, { id: 'tok-wolf-spare' }), { x: 1000, y: 1100, width: 1, height: 1 })
  const usage = goneCard.flags['sending-stone'].usage
  usage.pickTokens = [usage.pickTokens[0], null, spare.uuid, usage.pickTokens[3]]
  await spare.delete()
  const lookups = []
  const sync = globalThis.fromUuidSync
  globalThis.fromUuidSync = (uuid, options) => {
    lookups.push(uuid)
    return sync(uuid, options)
  }
  let goneCheck
  try {
    goneCheck = await placeOn(goneCard, { x: 1100, y: 1100 })
  } finally {
    globalThis.fromUuidSync = sync
  }
  assert.deepEqual([goneCheck.inside, goneCheck.outside, goneCheck.elsewhere], [['Goblin'], [], ['Orc', 'Wolf', 'Bandit']], 'picks with no token, or a token deleted, elsewhere')
  assert.deepEqual(lookups.filter(uuid => !uuid), [], 'no lookup for a pick that kept no token')
  const older = await use('fireball', 'fireball-blast', { targets: PICKS, slot: 'spell3' })
  const olderCard = useCard(older.id)
  delete olderCard.flags['sending-stone'].usage.pickTokens
  // A token with no actor in the area too, its actor gone: not one of everyone it catches.
  const marker = Object.assign(placeToken(home, { id: 'gone', name: 'Marker' }, { id: 'tok-marker', actorLink: true }), { x: 1000, y: 1150, width: 1, height: 1 })
  let all
  try {
    all = await placeOn(olderCard, { x: 1100, y: 1100 })
  } finally {
    await marker.delete()
  }
  assert.deepEqual([all.inside, all.outside, all.elsewhere], [['Goblin', 'Orc'], [], []], 'a card that kept no picks: everyone with an actor it catches')
  ok("A8: a feature's area used at no one, and a card that kept no picks, list everyone the area catches who has an actor; picks that kept no token, or whose token is deleted, elsewhere")
}

// ---- A9: none where it mustn't be ----
{
  const none = async (made, why) => {
    const html = await render(made)
    assert.deepEqual([placesOf(html).length, html.querySelectorAll('.sending-stone-area-line').length], [0, 0], `${why}: no Place area, no line`)
  }
  const hex = await use('hexburst', 'hexburst-use', { targets: [pick('cb-gob')], slot: 'spell1' })
  assert.equal(hex.status, 'done', JSON.stringify(hex))
  const hexCard = useCard(hex.id)
  assert.equal(hexCard.flags['sending-stone'].usage.asIs, true, 'posted as it is')
  if (!MIDI) assert.ok(actionsOf(hexCard).includes('placeTemplate'), "it keeps dnd5e's Place Template")
  await none(hexCard, 'a card posted as it is')
  const lash = await use('lash', 'lash-crack', { targets: [pick('cb-gob')] })
  await none(useCard(lash.id), 'a use with no area')
  const own = await activityOf('fireball', 'fireball-blast')._createUsageMessage({ data: { flags: { dnd5e: activityOf('fireball', 'fireball-blast').messageFlags } } })
  if (!MIDI) assert.ok(actionsOf(own).includes('placeTemplate'), "the Gamemaster's own card keeps dnd5e's Place Template")
  await none(own, 'a card not from the app')
  if (MIDI) {
    const calm = await use('calm', 'calm-aura', { targets: [pick('cb-gob')] })
    assert.equal(calm.status, 'done', JSON.stringify(calm))
    await none(useCard(calm.id), "Midi's emanation with no template")
    for (const autoTarget of ['none', 'wallsBlock']) {
      midi.settings.autoTarget = autoTarget
      try {
        const drawn = midi.templates.length
        const guardians = await use('guardians', 'guardians-aura', { targets: [pick('cb-gob')], slot: 'spell3' })
        assert.equal(guardians.status, 'done', JSON.stringify(guardians))
        await damage(guardians.id, diceFor(guardians.damage, 6))
        const workflow = workflowOf(guardians.id)
        await until(() => ended(workflow), "Spirit Guardians' workflow to end")
        await none(useCard(guardians.id), `a Self radius Midi places around its user, Auto Target ${autoTarget}`)
        assert.equal(midi.templates.length, drawn + 1, `Midi's own area drawn, Auto Target ${autoTarget}`)
      } finally {
        midi.settings.autoTarget = 'none'
      }
    }
  } else {
    // Without Midi-QOL nothing places a Self radius around its user: Spirit Guardians' card has Place
    // area, as any area's, for midiAreaAroundUser is asked on Midi's path alone.
    const guardians = await use('guardians', 'guardians-aura', { targets: [pick('cb-gob')], slot: 'spell3' })
    assert.equal(guardians.status, 'done', JSON.stringify(guardians))
    const guardiansCard = useCard(guardians.id)
    assert.ok(!actionsOf(guardiansCard).includes('placeTemplate'), `no Place Template on Spirit Guardians' card: ${actionsOf(guardiansCard)}`)
    const check = await placeOn(guardiansCard, { x: 900, y: 900 })
    assert.deepEqual([check.areas.length, check.inside, check.outside], [1, ['Goblin'], []], "Spirit Guardians' area placed about the Goblin")
  }
  ok(`A9: no Place area and no line on a card posted as it is${MIDI ? '' : ", which keeps dnd5e's Place Template"}, a use with no area, or a card not from the app${MIDI ? "; nor on Midi's emanation with no template, nor a Self radius Midi places around its user, Auto Target off or on" : "; but a Self radius without Midi-QOL, Spirit Guardians, has Place area, its area about the Goblin"}`)
}

// ---- A10: under Midi-QOL with Auto Target off ----
if (MIDI) {
  midi.placeTemplateButton = true
  try {
    const cast = await use('fireball', 'fireball-blast', { targets: PICKS, slot: 'spell3' })
    assert.equal(cast.status, 'done', JSON.stringify(cast))
    const midiCard = useCard(cast.id)
    assert.ok(actionsOf(midiCard).includes('placeTemplate'), "Midi's Place Measured Template kept")
    const html = await render(midiCard)
    assert.equal(placesOf(html).length, 1, 'Place area')
    if (!DND5E6) assert.ok(placesOf(html)[0].closest('.card-buttons')?.querySelector('[data-action="placeTemplate"]'), "beside Midi's, in its row")
    assert.deepEqual([...whichOf(html)].map(each => each.textContent), ['Place area checks who the area catches; Place Measured Template only draws it.'], 'the line beneath, once')
    const workflow = workflowOf(cast.id)
    const [targets, drawn] = [idsOf(workflow.targets), midi.templates.length]
    await placeOn(midiCard, { x: 1100, y: 1100 })
    const given = placement.given.at(-1)
    assert.deepEqual([given.flags.dnd5e.item, given.flags.dnd5e.origin, given.flags.dnd5e.activity], [undefined, undefined, undefined], 'placed with no item, origin or activity')
    if (!DND5E6) assert.deepEqual(placement.previews.at(-1), { activity: undefined, item: undefined }, "dnd5e 5's preview holding neither")
    assert.deepEqual([idsOf(workflow.targets), midi.templates.length], [targets, drawn], "the workflow's targets and Midi's areas as they were")
    assert.deepEqual(checkOf(midiCard).inside, ['Goblin', 'Orc'], 'who it catches')
    // A use from the app in flight, held as its saves are asked: with Auto Target off Midi takes no
    // targets from the area, so Place again places at once, not after it.
    let release = null
    let asked = false
    let settled = false
    midi.beforeSaves = async () => { asked = true; await new Promise(resolve => { release = resolve }) }
    const held = use('mire', 'mire-pull', { targets: [pick('cb-wolf')], slot: 'spell1' })
    held.then(() => { settled = true })
    try {
      await until(() => asked, 'the mire to ask its saves')
      placement.steps.push({ x: 1100, y: 1100 })
      const [again] = placesOf(await render(midiCard))
      assert.equal(again?.textContent.trim(), 'Place again', 'Place again')
      again.click()
      await until(() => !again.disabled, 'Place again, the use in flight still held')
      assert.deepEqual([settled, checkOf(midiCard).inside], [false, ['Goblin', 'Orc']], 'placed again while the use is held')
    } finally {
      release?.()
    }
    assert.equal((await held).status, 'done', 'the mire made')
  } finally {
    midi.placeTemplateButton = false
  }
  ok("A10: under Midi-QOL with Auto Target off, Place area beside Midi's Place Measured Template and, once, the line that tells them apart; placed with no link to the activity, its item or its user, the workflow's targets and Midi's areas as they were; placed again at once while a use from the app is in flight")
}

// ---- A11: under Midi-QOL with Auto Target on ----
if (MIDI) {
  // The line telling the buttons apart follows the card, not Auto Target now: a mire cast with Auto
  // Target off keeps Midi's Place Measured Template, and one cast with it on has it taken off
  // (command-uses.mjs's `templateRetargets`), whatever Auto Target is once each is drawn.
  midi.placeTemplateButton = true
  let kept = null
  let taken = null
  try {
    kept = await use('mire', 'mire-pull', { targets: [pick('cb-wolf')], slot: 'spell1' })
  } finally {
    midi.placeTemplateButton = false
  }
  assert.equal(kept.status, 'done', JSON.stringify(kept))
  assert.ok(actionsOf(useCard(kept.id)).includes('placeTemplate'), `Auto Target off: Midi's Place Measured Template kept: ${actionsOf(useCard(kept.id))}`)
  await until(() => ended(workflowOf(kept.id)), "the mire's workflow to end, Auto Target off")
  midi.settings.autoTarget = 'wallsBlock'
  try {
    midi.placeTemplateButton = true
    try {
      taken = await use('mire', 'mire-pull', { targets: [pick('cb-wolf')], slot: 'spell1' })
    } finally {
      midi.placeTemplateButton = false
    }
    assert.equal(taken.status, 'done', JSON.stringify(taken))
    assert.ok(!actionsOf(useCard(taken.id)).includes('placeTemplate'), `Auto Target on: Midi's Place Measured Template taken off: ${actionsOf(useCard(taken.id))}`)
    await until(() => ended(workflowOf(taken.id)), "the mire's workflow to end, Auto Target on")
    const keptHtml = await render(useCard(kept.id))
    assert.deepEqual([placesOf(keptHtml).length, whichOf(keptHtml).length], [1, 1], "cast with Auto Target off, drawn with it on: Place area and the line, Midi's Place Measured Template still on the card")

    const cast = await use('fireball', 'fireball-blast', { targets: PICKS, slot: 'spell3' })
    assert.equal(cast.status, 'done', JSON.stringify(cast))
    const autoCard = useCard(cast.id)
    const workflow = workflowOf(cast.id)
    assert.deepEqual([placesOf(await render(autoCard)).length, placesOf(await render(autoCard, gm2)).length], [0, 0], 'before the damage, none on either client')
    let release = null
    let asked = false
    midi.beforeSaves = async () => { asked = true; await new Promise(resolve => { release = resolve }) }
    const dealt = damage(cast.id, diceFor(cast.damage, 6))
    await until(() => autoCard.flags['sending-stone']?.damage && asked, 'the damage, the saves held')
    assert.deepEqual([placesOf(await render(autoCard, gm2)).length, placesOf(await render(autoCard)).length], [1, 0],
      "the damage in: one on another Gamemaster's client, none on the bridge while its workflow runs")
    release()
    assert.equal((await dealt).status, 'done', 'the damage made')
    await until(() => ended(workflow), 'the workflow to end')
    const html = await render(autoCard)
    assert.deepEqual([placesOf(html).length, whichOf(html).length], [1, 0], 'its workflow ended: one on the bridge, no line telling the buttons apart')
    ok("A11: under Midi-QOL with Auto Target on, no Place area until the damage is in, and on the bridge its workflow ended; another Gamemaster's client, which ran no workflow, reads the card alone")

    const mire = await use('mire', 'mire-pull', { targets: [pick('cb-wolf')], slot: 'spell1' })
    assert.equal(mire.status, 'done', JSON.stringify(mire))
    await until(() => ended(workflowOf(mire.id)), "the mire's workflow to end")
    assert.equal(placesOf(await render(useCard(mire.id))).length, 1, 'a save-only area: one at once')
    ok('A11: a save-only area, with no damage to wait for, has Place area once its use is done')

    canvas.tokens.setTargets(['tok-wolf'])
    midi.retargetsArea = true
    let seen = null
    const seeing = Hooks.on('createRegion', () => { seen = idsOf(game.user.targets) })
    try {
      await placeOn(autoCard, { x: 1100, y: 1100 })
    } finally {
      Hooks.off('createRegion', seeing)
      midi.retargetsArea = false
    }
    assert.deepEqual([seen, idsOf(game.user.targets)], [[...placeables.keys()].sort(), ['tok-wolf']], "everyone targeted as the area's made, the Wolf put back after")
    ok("A11: the Gamemaster's targets, changed as the area is made, put back after")

    let hold = null
    placement.steps.push({ x: 1100, y: 1100, hold: new Promise(resolve => { hold = resolve }) })
    const [button] = placesOf(await render(autoCard))
    button.click()
    const lashed = use('lash', 'lash-crack', { targets: [pick('cb-orc')] })
    await wait(120)
    assert.equal(results(`use-${ids}`).length, 0, 'a use from the app sent meanwhile waits')
    hold()
    assert.equal((await lashed).status, 'done', 'made once the area is placed')
    await until(() => !button.disabled, 'the placing')
    ok('A11: a use from the app sent while an area is placed is made only after')
  } finally {
    midi.settings.autoTarget = 'none'
  }
  const takenHtml = await render(useCard(taken.id))
  assert.deepEqual([placesOf(takenHtml).length, whichOf(takenHtml).length], [1, 0], "cast with Auto Target on, drawn with it off: Place area, no line, with no Place Measured Template on the card")
  ok("A11: the line telling the buttons apart where the card keeps Midi's Place Measured Template, as it was cast with Auto Target off, whatever Auto Target is once it's drawn; none where it was taken off")
}

// ---- A12: moving the area ----
{
  const area = regions.get(checkOf(card).areas[0])
  const shapes = deepClone(area._source.shapes)
  const moved = shapes.map(shape => ({ ...shape, x: 700, y: 1000 }))
  const written = writes.get(card.id) ?? 0
  await area.update({ shapes: moved })
  await until(() => checkOf(card).inside.length === 1, 'the check written again')
  assert.match(lineOf(await render(card)), /In it: Goblin\. Outside it: Orc, Wolf\. Elsewhere: Bandit\.$/, 'the line: the Orc outside')
  assert.equal(writes.get(card.id), written + 1, 'written once')
  const kept = deepClone(checkOf(card))
  await swapped(gm2, () => area.update({ shapes }))
  await wait(30)
  assert.deepEqual([writes.get(card.id), checkOf(card)], [written + 1, kept], "moved on another Gamemaster's client: nothing written")
  // Renamed on the bridge, its shapes not in the change: not checked again, though the check (the Orc
  // outside) is no longer the area's, moved back on the other client.
  const told = chatEvents(card.id).length
  await area.update({ name: 'Renamed' })
  await wait(30)
  assert.deepEqual([writes.get(card.id), checkOf(card), chatEvents(card.id).length], [written + 1, kept, told], 'renamed on the bridge: nothing written, the app told nothing')
  // A copy of the area, its flag naming the card but not among the check's areas, moved on the bridge:
  // not the card's, so the card's check (the Orc outside) isn't written again from its areas.
  const [copy] = await home.createEmbeddedDocuments('Region', [{ name: 'Copy', shapes: deepClone(area._source.shapes), flags: deepClone(area._source.flags) }])
  try {
    await copy.update({ shapes: moved })
    await wait(30)
    assert.deepEqual([writes.get(card.id), checkOf(card), chatEvents(card.id).length], [written + 1, kept, told], "a copy of the area moved on the bridge, not among the check's areas: nothing written, the app told nothing")
  } finally {
    await copy.delete()
  }
  await tokens.orc.update({ x: 800 })
  await wait(30)
  assert.equal(writes.get(card.id), written + 1, "a token's move: nothing written")
  await tokens.orc.update({ x: 1300 })
  if (!MIDI && !DND5E6) {
    placement.template = true
    try {
      const check = await placeOn(card, { x: 1100, y: 1100 })
      const template = templates.get(check.areas[0])
      assert.deepEqual([template?.documentName, template?.flags['sending-stone'].area, check.inside], ['MeasuredTemplate', card.id, ['Goblin', 'Orc']], 'a MeasuredTemplate made, flagged')
      const before = writes.get(card.id)
      await template.update({ x: 700, y: 1000 })
      await until(() => checkOf(card).inside.length === 1, 'the check written again')
      assert.deepEqual([checkOf(card).inside, checkOf(card).outside], [['Goblin'], ['Orc', 'Wolf']], 'moved: the Orc outside')
      await swapped(gm2, () => template.update({ x: 1100, y: 1100 }))
      await wait(30)
      assert.equal(writes.get(card.id), before + 1, "on another Gamemaster's client: nothing written")
      const movedCheck = deepClone(checkOf(card))
      await template.update({ fillColor: '#ff0000' })
      await wait(30)
      assert.deepEqual([writes.get(card.id), checkOf(card)], [before + 1, movedCheck], 'its colour changed on the bridge: nothing written')
    } finally {
      placement.template = false
    }
  }
  ok(`A12: an area moved on the bridge checked again, the Orc now outside; moved on another Gamemaster's client, renamed on the bridge, a copy of it moved, or a token moved, nothing written${(!MIDI && !DND5E6) ? "; under dnd5e 5.3.3 a MeasuredTemplate placed in place of a Region, flagged, its move checked on the bridge alone, its colour changed not" : ''}`)
}

// ---- A13: an area of two templates ----
// Twin Flares, two 10-foot spheres (its template's count 2), at the Goblin, the Orc and the Wolf:
// dnd5e 5.3.3 draws each of AbilityTemplate's previews in turn, an area each; dnd5e 6.0.5's
// TemplatePlacement places each shape in turn and makes the shapes no token holds one Region. Then,
// under dnd5e 5, the two placed overlapping, the Orc in both, each area checked on its own: not run
// under dnd5e 6, where they are one Region, whose shapes v14 unions into its polygons and the
// stand-in's Region doesn't. Under Midi-QOL too, where under dnd5e 5 each preview is drawn holding
// neither the activity nor its item, not the first alone.
{
  const flared = await use('flares', 'flares-burst', { targets: [pick('cb-gob'), pick('cb-orc'), pick('cb-wolf')], slot: 'spell2' })
  assert.equal(flared.status, 'done', JSON.stringify(flared))
  const flaresCard = useCard(flared.id)
  placement.steps.push({ x: 950, y: 950 })
  const drew = placement.previews.length
  const check = deepClone(await placeOn(flaresCard, { x: 1650, y: 1650 }))
  assert.equal(placement.steps.length, 0, 'a step for each sphere, none left')
  if (!DND5E6) {
    const held = MIDI ? [undefined, undefined] : ['flares-burst', 'flares']
    assert.deepEqual(placement.previews.slice(drew).map(each => [each.activity?.id, each.item?.id]), [held, held],
      MIDI ? "dnd5e 5's two previews, each holding neither the activity nor its item" : "dnd5e 5's two previews, each holding the activity and its item")
  }
  assert.deepEqual([check.inside, check.outside], [['Goblin', 'Wolf'], ['Orc']], 'the Goblin in one sphere, the Wolf in the other, the Orc in neither')
  if (DND5E6) assert.deepEqual([check.areas.length, regions.get(check.areas[0])?._source.shapes.length], [1, 2], 'one Region of two shapes')
  else {
    assert.equal(check.areas.length, 2, 'two areas')
    placement.steps.push({ x: 950, y: 950 })
    const part = await placeOn(flaresCard, { cancel: true })
    assert.deepEqual([part.areas.length, part.inside, part.outside], [1, ['Goblin'], ['Orc', 'Wolf']], 'the second cancelled: the first kept, the check of it alone')
    assert.deepEqual(check.areas.map(uuid => regions.has(uuid)), [false, false], 'the earlier two deleted')
    placement.steps.push({ x: 1300, y: 1050 })
    const overlapping = await placeOn(flaresCard, { x: 1400, y: 1050 })
    assert.deepEqual([overlapping.areas.length, overlapping.inside, overlapping.outside], [2, ['Orc'], ['Goblin', 'Wolf']], 'the two overlapping, the Orc in both: inside')
    // Place again, cancelled at the first preview: as dnd5e's own Place Template stops at the throw,
    // the second isn't drawn, and the two areas and their check stay as they were.
    const [shown, before] = [placement.previews.length, deepClone(checkOf(flaresCard))]
    const stopped = await placeOn(flaresCard, { cancel: true })
    assert.deepEqual([placement.previews.length - shown, placement.steps.length], [1, 0], 'one preview drawn, cancelled; the second not drawn')
    assert.deepEqual([stopped, before.areas.map(uuid => regions.has(uuid))], [before, [true, true]], 'the check and its two areas as they were')
  }
  ok(`A13: Twin Flares, two spheres, placed as both: in them the Goblin and the Wolf, the Orc outside; ${DND5E6 ? 'under dnd5e 6 one Region of two shapes' : `under dnd5e 5.3.3 two areas, each preview drawn in turn${MIDI ? ', each holding neither the activity nor its item' : ''}, a cancel at the second keeping the first, the two overlapping, the Orc in both, inside, and a cancel at the first drawing no second and changing nothing`}`)
}

console.log(`area-check${MIDI ? ' (Midi)' : ''}${DND5E6 ? ' (dnd5e 6)' : ''}: done, ${oks} ok`)
process.exit(0)
