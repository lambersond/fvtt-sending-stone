/**
 * dnd5e's own steps of a use and of its rolls, lent to activity5e.mjs's stand-ins: `use` itself, what it
 * costs and what it spends written down, the card it posts and that card's buttons, a button's action, an
 * attack, damage, healing and a formula rolled and posted. The stand-ins keep what a case gives them, and
 * their data; what is spent and what is said in chat is dnd5e's own work, so that a new dnd5e shows its own
 * changes.
 *
 * Some of those steps are private methods of dnd5e's (`#createActionActivity`, `#applyUsageUpdates`), which
 * only what its classes have made may call. So each stand-in is handed through dnd5e's own constructors,
 * which give it them and nothing else (`ownSteps`).
 */
import { DND5E } from './paths.mjs'
import { activities5e } from './dice-core.mjs'

const { default: BaseActivityData } = await import(`${DND5E}/module/data/activity/base-activity.mjs`)
/** dnd5e's field of uses, whose `rollRecharge` rolls a spent recharge. */
export const { default: UsesField } = await import(`${DND5E}/module/data/shared/uses-field.mjs`)

/** What a use costs: its error, and its cost and level as dnd5e works them out. */
const { ConsumptionTargetData, ConsumptionError: CostError } = await import(`${DND5E}/module/data/activity/fields/consumption-targets-field.mjs`)
export const ConsumptionError = CostError
export const lendCost = Target => lend(ConsumptionTargetData, Target, ['hasZeroCost', 'resolveCost', 'resolveLevel', '_resolveScaledRoll'])

/** The browser's window, by which dnd5e says where a dialog would open. */
globalThis.window ??= { innerWidth: 1920, innerHeight: 1080 }

/** At the root of dnd5e's activities, in place of Foundry's DataModel: what's made is the stand-in itself. */
class Handed { constructor(activity) { return activity } }
Object.setPrototypeOf(BaseActivityData, Handed)

const Own = activities5e.UtilityActivity
/** ActivityMixin's class, where every kind's common steps are. */
const Common = Object.getPrototypeOf(Own)

/** @param {Activity} activity   A stand-in, which gets dnd5e's private methods. */
export function ownSteps(activity) { new Own(activity) }

/** What dnd5e's own `use` waits on where it would open its dialog: `opened` says so, and the use ends there. */
const dialogOf = opened => ({ async create() { opened(); throw new Error('closed') } })

/** A step where dnd5e's class has it, its own or of those it extends. */
function stepOf(Class, name) {
  for (let at = Class.prototype; at; at = Object.getPrototypeOf(at)) {
    const step = Object.getOwnPropertyDescriptor(at, name)
    if (step) return step
  }
  return null
}

/**
 * @param {typeof BaseActivity} from   dnd5e's class.
 * @param {typeof Activity} to         The stand-in for it.
 * @param {string[]} names             The steps the stand-in takes from it: gone from dnd5e's, and it fails at once.
 */
export function lend(from, to, names) {
  for (const name of names) {
    const step = stepOf(from, name)
    if (!step) throw new Error(`dnd5e's ${from.name} has no ${name} any more`)
    Object.defineProperty(to.prototype, name, step)
  }
}

/** A step that asks whose the card's old context is, which dnd5e takes for its own where no kind has changed it. */
const { getDefiningClass } = foundry.utils
foundry.utils.getDefiningClass = (object, name) => (
  (object[name] === Common.prototype[name]) ? Common : getDefiningClass?.(object, name))

/**
 * @param {Record<string, typeof Activity>} kinds   The stand-ins: Activity, AttackActivity and the rest.
 * @param {object} screen                           What the Gamemaster's screen would show (activity5e.mjs).
 */
export function lendOwnSteps({ Activity, AttackActivity, SaveActivity, DamageActivity, HealActivity, UtilityActivity, CheckActivity }, screen) {
  lend(Common, Activity, [
    'messageSources', 'hasOutcomes', 'use', 'consume', 'refund', '_prepareUsageScaling', '_requiresConfigurationDialog',
    '_finalizeMessageConfig', '_usageChatButtons', 'shouldHideChatButton', '_createUsageMessage', '_usageChatContext',
    '_finalizeUsage', 'getDamageConfig', '_getDamageParts', 'rollDamage', '_buildDamageConfig', 'onChatAction', '_onChatAction',
    '_prepareConsumeResourceUsageConfig', 'createConsumedFlag', '_prepareUsageConfig', '_prepareUsageUpdates', '_mergeActivityUpdates',
  ])
  // What dnd5e says as it refuses a use is kept on the screen, whatever a harness hears its notices with.
  const prepareUpdates = Activity.prototype._prepareUsageUpdates
  Activity.prototype._prepareUsageUpdates = async function (config, { returnErrors = false } = {}) {
    const made = await prepareUpdates.call(this, config, { returnErrors: true })
    if (returnErrors || !Array.isArray(made)) return made
    screen.notifications.push(...made.map(error => error.message))
    return false
  }
  lend(activities5e.AttackActivity, AttackActivity, ['_usageChatButtons', 'getDamageConfig', '_getDamageParts', 'rollAttack', '_buildAttackConfig', '_getAbilityOptions'])
  lend(activities5e.SaveActivity, SaveActivity, ['hasOutcomes', '_usageChatButtons', 'getDamageConfig', 'rollDamage'])
  lend(activities5e.DamageActivity, DamageActivity, ['_usageChatButtons', 'getDamageConfig'])
  lend(activities5e.HealActivity, HealActivity, ['_usageChatButtons', 'getDamageConfig', 'rollDamage'])
  lend(activities5e.UtilityActivity, UtilityActivity, ['_usageChatButtons', 'rollFormula'])
  lend(activities5e.CheckActivity, CheckActivity, ['hasOutcomes', '_usageChatButtons'])
  // A template is placed on the Gamemaster's canvas, which waits for them (canvas/template-placement.mjs, stood in for).
  globalThis.__placed = () => { screen.templates++; return ['template'] }
}

/** What a kind's `metadata` says of its use, as dnd5e's own class says it: its buttons' actions, and its dialog. */
export function usageOf(type, screen) {
  const own = Object.values(activities5e).find(Class => Class.metadata.type === type) ?? Own
  return { ...own.metadata.usage, dialog: dialogOf(() => screen.notifications.push('usage dialog')) }
}

/**
 * What a use's card says of its item (data/abstract/item-data-model.mjs:224-266, spell.mjs:523-537), as far
 * as whoever reads a card could want it: a real item's description, properties and usage are drawn from data
 * the stand-ins don't have.
 * @param {Item5e} item
 * @param {Activity} activity
 */
export function cardDataOf(item, activity) {
  const { activity: source, item: own } = activity.messageSources
  return {
    identified: item.system.identified ?? null,
    activity: { ...source, chatFlavor: activity._data?.chatFlavor ?? '' },
    concealed: false,
    description: item.system.description?.chat || item.system.description?.value || '',
    item: { ...own, properties: [...(item.system.properties ?? [])] },
    level: (item.type === 'spell') ? (activity.getRollData()?.item?.level ?? item.system.level ?? null) : null,
    properties: [], subtitle: [],
  }
}
