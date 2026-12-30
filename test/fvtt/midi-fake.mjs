// A stand-in for Midi-QOL 14's workflow, as far as players' attacks, spells and features from the app
// meet it, modelled on Midi-QOL's v14 source: its activities' use and setupTargets
// (MidiActivityMixin.ts:697-910, 1538-1600), preChatChecks' target rules (1795-1860), its attack
// activity's rollAttack with a workflow (AttackActivity.ts:358-600), its rollDamage and getDamageConfig
// (MidiActivityMixin.ts:979-1110, 1255-1295), and the workflow's states from Start to Completed
// (Workflow.ts:1990-2420). It reproduces what the module must cope with: use() resolving before the
// attack is rolled, the Gamemaster's targets rewritten and read again (for an area once its damage is
// rolled, and when its saving throws are, unless told not to), a workflow waiting for a template, an
// abort with no change of state, the card deleted on abort, the card's rolls written late,
// getDamageConfig's side effects, the damage dialog forced for a choice of types, deferred
// concentration and placeable hit targets. Its rolls are tagged as Midi tags them
// (Workflow.ts:7590-7760) and written on its card as displayDamageRolls writes them, every roll in
// chatRolls' order, through an update of the card (module 0.28.0). Since module 0.44.0, modelled on
// Midi's v14 source (GitLab 2ac2f66) for the module's later dice: an attack activity paired with its
// item's one other activity (MidiActivityMixin.ts:2264-2294), whose damage is rolled with the item's
// through dnd5e's rollDamage with a copy of the damage call's settings, its workflow and tag among them
// (1084-1090, 1146-1236), or, where that activity spends something and hits are checked, deferred until
// the saves are (1119-1137), when its cost is checked and thrown away, then spent
// (Workflow.ts:2494-2575, 2592-2610); and a bonus damage macro's formulas rolled by rollBonusDamage
// after its callMacros has returned (4078-4105, 4110-4125); and a use's check of what it would spend,
// thrown away before dnd5e's use spends it (MidiActivityMixin.ts:776-779, 949-966). Since module
// 0.49.0, its look for reactions as an attack's targets are attacked, then hit or missed
// (utils.ts:5925-6105, Workflow.ts:7299-7301, 7337, 7371), and its Cast activity's activation
// (CastActivity.ts:44-61). Since module 0.54.0 its summon activity inherits activity5e.mjs's port of
// dnd5e's, card, Summon button and dialog alike, as Midi keeps dnd5e's (SummonActivity.ts:35-56). Since
// module 0.55.0, its activities' titles, "Midi Attack" and the like while its Activity Prefix is on,
// and dnd5e's beside them (`midiTitled`); and Midi's area around its user, placed or ranged: targeted
// as Midi targets it as the card is made and after; no wait for a template Midi places; and its state
// hooks. Modelled on the pinned source (GitLab 2ac2f66): the workflow filed under the activity dnd5e's
// preUseActivity is given, and, as midi-dnd6 does, the scaled one its consumption gives too
// (MidiActivityMixin.ts:797, midi-dnd6 :805-807); a Self `radius` or `squareRadius` placed and targeted
// as `_placeEmanationTemplate` does (:1943-2007), through Midi's own Auto Target where the workflow
// isn't found or the activity's own setting isn't "none" (`selectTargetsFromTemplates`' defaults,
// activityHelpers.ts:529-560), and an emanation without a template targeted by `setRangedTargets`
// (utils.ts:9937-9985), both as the card is made (`_usageChatContext`, :2157-2176); the after-card
// `selectAllTemplateTargets` (Workflow.ts:1787-1806); the templates a workflow expects (:1543-1547,
// 1231-1233); and the `midi-qol.pre<State>` hook before each state, a false stopping it (:1938-1945;
// the suffixed and premades hooks and on-use macros aren't modelled). AoETargetConfirmation copies the
// Gamemaster's targets as the 5 build's `postTemplateConfirmTargets` does (activityHelpers.ts:333-354):
// midi-dnd6's helpers aren't on disk to read; `midi.keepsTargets` stands for a build that keeps the
// targets the workflow holds there, a supposed build, not one read. Midi's refreshMeasuredTemplate hook
// (Hooks.ts:88-117) isn't modelled as it fires; `midi.retargetsTemplate` stands for its retargeting, or
// a TemplatePlaced macro's, between Start and the targets' confirmation, a supposed path. It can't
// stand for Midi itself. Since module 0.57.0, under `midi.placeTemplateButton`, dnd5e's Place Template
// on the card of an area Midi neither places nor targets as it's used, and the Gamemaster's press of
// it (`pressPlaceTemplate`, `processPlacedTemplates`, Workflow.ts:1747-1785,
// MidiActivityMixin.ts:613-641). Since module 0.65.0, by what two papers of Midi's author say of 14.7,
// whose code wasn't read ("Midi's papers" here: docs/flowchart.md and docs/workflowfields-2026-11-17.md
// in its repository): its states' names, none of them for an abort, a workflow's outcome, its sets of
// tokens, its stop at saves left to be checked by hand, a workflow rebuilt from its card, and the card,
// of a kind of its own that keeps its workflow (`ownKind`). Install it before the module is imported.

import {
  AttackActivity, CastActivity, CheckActivity, DamageActivity, ForwardActivity, HealActivity, SaveActivity, SummonActivity,
  UtilityActivity, activityTypes, screen,
} from './activity5e.mjs'

export const midi = {
  settings: {
    autoCheckHit: 'all',
    autoTarget: 'none',
    requiresTargets: 'none',
    enforceReactions: 'none',
    enforceBonusActions: 'none',
    recordAOO: 'none',
    gmAutoAttack: false,
    gmAutoDamage: 'none',
    averageDamage: 'none',
    // Module 0.30.0 reads these to tell what Midi shows players (the 0.30.0 contract §3.6, §3.9): at Midi's
    // own defaults (MQX settings:117, 182-185, 204, 209-210), which a world keeps unless changed.
    highlightSuccess: true,
    highLightCriticalAttackOnly: false,
    gmAttackDisplay: 'full',
    gmDamageDisplay: 'full',
    mergeCardMultiDamage: false,
    addFakeDice: false,
    // Workflow.ts:2308-2315: whether a workflow waits, its damage rolled, for the Gamemaster to
    // confirm it, at Midi's own default, which waits for none.
    confirmAttackDamage: 'none',
    // Since module 0.44.0: whether an attack activity whose own pairing is unset is paired with its
    // item's one other activity. Midi's own default is "auto" (settings.ts:150); the stand-in's is
    // "none", so that the harnesses before the later dice roll as they did; later-dice.mjs sets "auto".
    defaultOtherActivity: 'none',
    // Since module 0.44.0: whether a Gamemaster's use spends what it uses without its dialog, where
    // the workflow's options don't say (utils.ts:4421-4424), at Midi's own default (settings.ts:191).
    gmConsumeResource: 'none',
    // Since module 0.49.0: whether reactions are looked for among a workflow's targets, where the
    // target's player is a Gamemaster (utils.ts:4498-4501). Midi's own default is "all"
    // (settings.ts:192); the stand-in's is "none", so that the harnesses before it roll as they did,
    // tick for tick; later-dice.mjs sets "all". The players' own setting (`doReactions`,
    // settings.ts:175) isn't modelled: this one is read for every target.
    gmDoReactions: 'none',
    // Since module 0.55.0: Midi's Activity Prefix, which titles each of its activities "Midi Attack",
    // "Midi Use" and the like (settings.ts:121; AttackActivity.ts:133-134 and its like). Midi's own
    // default is on; the stand-in's is off, so that every other harness and the e2e keep their
    // names. A case that turns it on builds its items after, as Midi fixes its titles as its
    // classes are set up (`midiTitled`).
    activityNamePrefix: false,
  },
  /**
   * Midi's client setting AutoRemoveTargets (settings.ts:1860-1869, 988-991), at its default: which
   * targets a change of turn releases (Hooks.ts:408-412). "allGM" releases a Gamemaster's every
   * target; any but "none" those at 0 hit points.
   */
  autoRemoveTargets: 'dead',
  activeDefence: false,
  usedReaction: new Set(),
  usedBonus: new Set(),
  /**
   * Module 0.41.0: the actors Midi was told used a Bonus Action or a reaction, by their ids, in order,
   * through `setBonusActionUsed` and `setReactionUsed`; and `noMarker`, a world whose enforcement was
   * turned on without a reload, which has no marker effect, so that neither writes anything
   * (utils.ts:7072-7073).
   */
  bonusMarks: [],
  reactionMarks: [],
  noMarker: false,
  /**
   * Since module 0.53.0, the actors whose Bonus Action or reaction marker was taken off through
   * `removeBonusActionUsed` and `removeReactionUsed`, by their ids, in order, forced or not.
   */
  bonusRemovals: [],
  reactionRemovals: [],
  /** How many times Midi's damage roll modifiers were added to a damage configuration. */
  modifiersMade: 0,
  /** Abort the next attack without a change of state, as Midi does for a weapon with no ammunition. */
  abortNext: false,
  /** Hold the next attack this long, in milliseconds, as a prompt to the Gamemaster would; or for ever. */
  holdNext: 0,
  /** Every workflow made, in order. */
  made: [],
  /** The usage each of Midi's activities was used with, as given, in order: { activity, usage }. */
  usages: [],
  /** Damage applied: { target, amount }. */
  applied: [],
  /** Healing applied: { target, amount }. */
  healed: [],
  /** Each target's saving throw, by token id: true for a success. A target not named fails. */
  saves: new Map(),
  /** Saving throws rolled: { target, ability, dc, success }. */
  rolledSaves: [],
  /** Each target's check, by token id: true for a success. A target not named fails. */
  checks: new Map(),
  /** Checks rolled, as below: { target, rollType, keys, dc, success }. */
  rolledChecks: [],
  /** Effects applied: { target, effect }. */
  effects: [],
  /**
   * Damage a bonus macro adds to each workflow's damage, as Sneak Attack's: [{ formula, type, flavor? }
   * or { roll }], or none. Made as rollBonusDamage makes a macro's (Workflow.ts:4066-4098), its
   * flavor the type where the macro names none; `roll` makes a Roll of the macro's own, which Midi
   * keeps as it is, so that a plain Roll stays a plain Roll (4073-4074, 7697-7718).
   */
  bonusDamage: null,
  /** Other damage each workflow rolls with its damage, as a poisoned blade's on a failed save: [{ formula, type }], or none. */
  otherDamage: null,
  /** Since module 0.44.0, each other activity whose deferred cost was spent, by its id, in order. */
  otherConsumed: [],
  /**
   * Since module 0.44.0, each activity whose use Midi checked before dnd5e spent it, as its
   * checkAutoConsume does, working out what it would spend and throwing that away, by its id, in order.
   */
  consumeChecks: [],
  /**
   * Since module 0.49.0, each reaction Midi looked for, working out what its use would spend and
   * keeping only whether that could be paid, as its doReactions does: { activity, trigger }, in order.
   */
  reactionChecks: [],
  /**
   * Since module 0.49.0, the reaction each target takes, once, by its token's id: its activity's id.
   * Midi's reaction dialog isn't modelled: the one named is used as the dialog uses the one chosen.
   */
  reactions: new Map(),
  /**
   * Since module 0.44.0: called with each bonus damage entry's index, and the workflow, just before
   * rollBonusDamage builds its roll, where nothing of Midi's own runs: a roll a test makes then stands
   * for another client's or module's, made in that instant. None by default.
   */
  beforeBonusRoll: null,
  /**
   * Since module 0.44.0: called with the workflow, and awaited, as it finishes its roll
   * (Workflow.ts:3202, WorkflowState_RollFinished), where Midi calls the item's postActiveEffects
   * macros (3416-3420): a homebrew macro may roll more of the item's dice in the workflow then. None
   * by default.
   */
  postActiveEffects: null,
  /**
   * Since module 0.44.0: whether an attack's loaded ammunition's own activity is rolled with its
   * damage, as Midi's other damage is (MidiActivityMixin.ts:170-177, 1085, 1157-1158, 2258-2262).
   * Midi always does; off by default, so that the harnesses before the later dice, whose arrows carry
   * activities of their own, roll as they did; later-dice.mjs turns it on.
   */
  ammunitionActivities: false,
  /**
   * The ammunition each attack activity last fired in a workflow, by its uuid, as Midi keeps it on the
   * activity (AttackActivity.ts:535-536, 576) and adds to its damage rolled after (:268-279), module
   * 0.36.0's damage on its own among them.
   */
  ammunition: new Map(),
  /**
   * Since module 0.55.0: the ids of the tokens inside the area Midi draws around its user, a template
   * it places or the range of an emanation without one; null, every token on the canvas.
   */
  inArea: null,
  /** Since module 0.55.0: each template Midi placed around its user, in order: { uuid, activity }. */
  templates: [],
  /**
   * Since module 0.55.0: AoETargetConfirmation keeps the targets the workflow holds, as a build whose
   * `postTemplateConfirmTargets` doesn't copy the Gamemaster's would. Supposed, not read; off.
   */
  keepsTargets: false,
  /**
   * Since module 0.55.0: everyone in a template Midi placed around its user targeted again on the
   * Gamemaster's canvas as its workflow reaches TemplatePlaced, after Start and before Midi
   * confirms the targets, as Midi's template refresh or a TemplatePlaced macro might. Supposed, not
   * traced; off.
   */
  retargetsTemplate: false,
  /** Since module 0.55.0: how many times `midi.retargetsTemplate` targeted a template again. */
  templateRetargets: 0,
  /**
   * Since module 0.61.0: every token on the Gamemaster's canvas targeted as an area is made on the
   * scene, a Region or a measured template, whatever made it, as Midi's Auto Target might target
   * those in an area placed from Place area. Supposed, not traced; off.
   */
  retargetsArea: false,
  /**
   * Since module 0.55.0: called with the workflow, and awaited, once, as its saving throws are asked
   * (Workflow.ts:2373-2420), where Midi may wait on its players' saves: what a harness does then is
   * done while the use is still under way. None by default; cleared as it's called.
   */
  beforeSaves: null,
  /**
   * Since module 0.57.0: dnd5e's Place Template on a use's card, as Midi leaves it on the card of an
   * area it neither places nor targets itself. Off unless a harness turns it on.
   */
  placeTemplateButton: false,
  /**
   * Since module 0.65.0: with Auto Check Hits off, an attack ends without waiting for its damage, as
   * Midi's change log says of 14.7.1, by its words alone. Off unless a harness turns it on.
   */
  endsUnrolled: false,
}

/**
 * MidiActivityMixin.ts:1297-1320 (getDamageRollModifiers): the damage roll modifiers the actor's
 * effects give a roll, `flags.midi-qol.rollModifiers.damage.<action or item type>.<damage type>`, by
 * priority.
 * @param {Activity} activity
 * @param {object} roll   A roll's configuration.
 * @returns {string[]}
 */
function damageRollModifiers(activity, roll) {
  const actionType = activity.actionType ?? activity.getActionType?.()
  const itemType = activity.item?.type
  const types = roll.options?.types ?? []
  const changes = []
  for (const effect of activity.actor?.allApplicableEffects?.() ?? []) {
    if (effect.disabled || effect.isSuppressed) continue
    for (const change of effect.system?.changes ?? []) {
      if (change.key.startsWith('flags.midi-qol.rollModifiers.damage.')) changes.push(change)
    }
  }
  changes.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
  return changes.filter(change => {
    const [, , , , actionOrItem, damageType] = change.key.split('.')
    return ['all', actionType, itemType].includes(actionOrItem) && ((damageType === 'all') || types.includes(damageType))
  }).map(change => change.value)
}

/**
 * patching.ts:1198-1208, 1347 (applyDamageModifiers, from Midi's configureDamage wrapper): a
 * roll's Midi modifiers added to each of its dice. Install it once the module's scripts are loaded
 * and before it sets up its dice plans, as midi-critical.mjs is.
 * @param {typeof Roll} DamageRoll   dnd5e's.
 */
export function installMidiDamageModifiers(DamageRoll) {
  const configure = DamageRoll.prototype.configureDamage
  DamageRoll.prototype.configureDamage = function (...args) {
    const modifiers = this.options?.['midi-qol']?.modifiers ?? []
    if (modifiers.length && !this.options['midi-qol'].applied) {
      for (const term of this.terms) {
        if (term instanceof foundry.dice.terms.DiceTerm) term.modifiers = [...(term.modifiers ?? []), ...modifiers]
      }
      this.options['midi-qol'].applied = true
      this.resetFormula?.()
    }
    return configure.apply(this, args)
  }
}

/** Midi's tag on a roll it keeps, which message.rolls keeps with it (Workflow.ts:293-296). */
const tag = (roll, rollType) => foundry.utils.setProperty(roll, 'options.midi-qol.rollType', rollType)

/** Damage of Midi's own making, a macro's bonus or an item's other damage, rolled as a DamageRoll. */
const damageRolls = (activity, entries, options) => Promise.all(entries.map(entry =>
  new CONFIG.Dice.DamageRoll(entry.formula, activity.getRollData(), options(entry)).evaluate()))

/** The token placeables on the Gamemaster's canvas, by id. */
export const placeables = new Map()

function setTargets(ids) {
  game.user.targets = new Set(ids.map(id => placeables.get(id)).filter(Boolean))
}

/** utils.ts:9543-9545 */
const hasArea = activity => !!activity.target?.template?.type

/**
 * Since module 0.55.0, utils.ts:9240-9246 (getActivityAutoTargetAction): the activity's own Auto
 * Target, unless unset or "default", else Midi's.
 * @param {Activity} activity
 * @returns {string}
 */
export function autoTargetOf(activity) {
  const own = activity?.midiProperties?.autoTargetAction
  return (!own || (own === 'default')) ? midi.settings.autoTarget : own
}

/** Since module 0.55.0, utils.ts:9268-9270: an area Midi places around its user itself. */
const autoPlaced = activity => ['self', undefined].includes(activity?.range?.units)
  && ['radius', 'squareRadius'].includes(activity?.target?.template?.type)

/** Since module 0.55.0, utils.ts:9272-9274: Midi's emanation without a template. */
const rangedArea = activity => activity?.target?.template?.type === 'emanationNoTemplate'

/** Since module 0.55.0: the token on the canvas of an activity's user, as Midi's getToken finds it. */
const userToken = activity => [...placeables.values()].find(token => token.actor?.id === activity?.actor?.id) ?? null

/** Since module 0.55.0: the tokens inside the area around its user, `midi.inArea`'s, or every one. */
const tokensInArea = () => [...placeables.values()].filter(token => !midi.inArea || midi.inArea.includes(token.id))

/** Since module 0.55.0: does an activity's target carry Midi's "-self", which leaves its user out? */
const leavesSelf = activity => String(activity?.target?.affects?.special ?? '').split(';').map(s => s.trim()).includes('-self')

/**
 * Since module 0.56.0, activityHelpers.ts:176-188 (activityHasScaledTargetCount): is an activity's
 * count of targets a formula, as Midi reads one? The count as typed, the activity's own where it
 * overrides its item's target (`target.override`), else its item's (`system._source`), with no
 * fallback to the activity's own: a string, not empty, with a character outside 0-9 and ".".
 * midi-dnd6 imports the same (Workflow.ts:123, MidiActivityMixin.ts:83), its body taken to be this.
 * @param {Activity} activity
 * @returns {boolean}
 */
const scaledCount = activity => {
  const typed = activity?.target?.override
    ? activity._source?.target?.affects?.count
    : activity?.item?.system?._source?.target?.affects?.count
  return (typeof typed === 'string') && (typed !== '') && /[^0-9.]/.test(typed)
}

/**
 * Since module 0.57.0, utils.ts:7172-7187 (isInCombat; midi-dnd6 imports it,
 * MidiActivityMixin.ts:57, its body taken to be this): is this actor in any encounter Foundry has
 * for the scene viewed (`game.combats.combats`), a token's own creature by its token, any other by
 * the actor id its combatants stored? The stand-in's own copy, sharing no code with the module's.
 * @param {Actor} actor
 * @returns {boolean}
 */
function isInCombat(actor) {
  const actorUuid = actor.uuid ?? ''
  let combats
  if (actorUuid.startsWith('Scene')) { // actor is a token synthetic actor
    const tokenId = actorUuid.split('.')[3]
    combats = game.combats?.combats.filter(combat =>
      combat.combatants.filter(combatant => combatant?.tokenId === tokenId).length !== 0
    )
  } else { // actor is not a synthetic actor so can use actor Uuid
    const actorId = actor.id
    combats = game.combats?.combats.filter(combat =>
      combat.combatants.filter(combatant => combatant?.actorId === actorId).length !== 0
    )
  }
  return (combats?.length ?? 0) > 0
}

/**
 * Since module 0.56.0, MidiActivityMixin.ts:1762-1764 (midi-dnd6 :1785-1787): does Midi's Requires
 * Targets apply to a use by this actor now? "always"; "tokens" with tokens on the scene; "combat"
 * with the actor in any encounter Foundry has for the scene viewed, those linked to none among
 * them, as Midi's `isInCombat` reads it (since module 0.57.0).
 * @param {Actor} actor
 * @returns {boolean}
 */
const requiresTargets = actor => {
  const rule = midi.settings.requiresTargets
  return (rule === 'always')
    || ((rule === 'tokens') && ((globalThis.canvas?.scene?.tokens?.size ?? 0) > 0))
    || ((rule === 'combat') && Boolean(actor) && isInCombat(actor))
}

/**
 * Since module 0.55.0, utils.ts:9248-9261 (getAoETargetType) and activityHelpers.ts:529-560: the
 * tokens in the template around an activity's user Midi would target, its user left out by "-self",
 * of the activity's kind of target or Midi's own for it (`midiProperties.autoTargetType`).
 * @param {Activity} activity
 * @returns {object[]}
 */
function templateTokens(activity) {
  const self = userToken(activity)
  const own = self?.document?.disposition
  const type = activity.midiProperties?.autoTargetType
  const kind = (type && (type !== 'any')) ? type : (({ ally: 'ally', enemy: 'enemy' })[activity.target?.affects?.type] ?? 'any')
  return tokensInArea().filter(token => !(leavesSelf(activity) && (token === self))
    && ((kind !== 'ally') || (token.document?.disposition === own))
    && ((kind !== 'enemy') || (token.document?.disposition === -own)))
}

/** Since module 0.55.0: the workflow each activity instance was filed under, as Midi's `useWorkflows`. */
const filed = new WeakMap()

/** How many templates Midi placed, for their ids. */
let templatesPlaced = 0

/**
 * Since module 0.44.0, utils.ts:28-40, labels aside: a damage type as Midi reads it, no type at all
 * being "none", one of dnd5e's damage or healing types itself, any other none.
 */
function damageTypeOf(name) {
  if ((name ?? '') === '') return 'none'
  const { damageTypes = {}, healingTypes = {} } = CONFIG.DND5E ?? {}
  return (Object.hasOwn(damageTypes, name) || Object.hasOwn(healingTypes, name)) ? name : undefined
}

/**
 * Since module 0.44.0, utils.ts:4421-4424 and MidiActivityMixin.ts:920-947, activity overrides
 * aside: does a use spend what it uses without its dialog, by its workflow's own option, else the
 * Gamemaster's setting?
 */
function autoConsumes(activity, workflow) {
  const setting = workflow.workflowOptions?.autoConsumeResource ?? midi.settings.gmConsumeResource
  const spell = activity.item?.type === 'spell'
  return (setting === 'both') || ((setting === 'spell') && spell) || ((setting === 'item') && !spell)
}

/** Since module 0.49.0, utils.ts:4498-4501, 5935: are reactions looked for, for this target? */
const looksForReactions = target => !!target?.actor && (midi.settings.gmDoReactions !== 'none')

/**
 * Since module 0.49.0, Midi-QOL v14 (GitLab 2ac2f66) utils.ts:5925-6105 (doReactions), as far as
 * what it rolls: for each activity of the target's items a reaction activates, as Midi reads that
 * (5954-5955), but a spell kept for a Cast activity (5951) and, once the creature has used its
 * reaction, one that costs a reaction (5960), what its use would spend is worked out with a
 * configuration that creates nothing, a spell's without its slot, and only whether that could be
 * paid is kept (5993-5996). Then the reaction `midi.reactions` names for the target, where it's
 * among those, is used as the reaction dialog uses the one chosen (6308-6326), without its usage
 * dialog. Left out: the players' own setting (4498-4501), an incapacitated target (5932), an item
 * that needs attunement (5961), an unprepared spell and one above the caster's slots (5976-5986),
 * each reaction's condition (5997-6004), the filter hook (6022), the optional bonuses counted with
 * them (6027-6035), and the prompt, its chat line and its timeout (6039-6088): a harness that needs
 * one of those adds it first.
 * @param {object} target        The token attacked.
 * @param {Workflow} workflow    The attack's.
 * @param {string} triggerType   "reactionattacked", "reaction" or "reactionmissed".
 * @returns {Promise<{name?: string, uuid?: string}>}
 */
async function doReactions(target, workflow, triggerType) {
  const usedReaction = midi.usedReaction.has(target.actor.id)
  const reactions = []
  for (const item of [...(target.actor.items.values?.() ?? target.actor.items)]) {
    if (!item.system?.activities) continue
    if (item.getFlag?.('dnd5e', 'cachedFor')) continue
    for (const activity of item.system.activities.values()) {
      const activationType = activity.effectiveActivationType ?? activity.activation?.type
      if (!activationType?.includes('reaction')) continue
      if (((activity.activation?.value ?? 1) > 0) && usedReaction) continue
      const config = activity._prepareUsageConfig({ create: false })
      if (item.type === 'spell') foundry.utils.setProperty(config, 'consume.spellSlot', false)
      midi.reactionChecks.push({ activity: activity.id, trigger: triggerType })
      const canUse = await activity._prepareUsageUpdates(config, { returnErrors: true })
      if (Array.isArray(canUse)) continue
      reactions.push(activity)
    }
  }
  const chosen = reactions.find(activity => activity.id === midi.reactions.get(target.id))
  if (!chosen) return {}
  midi.reactions.delete(target.id)
  await chosen.use({ midiOptions: { isReaction: true, workflowOptions: { targetConfirmation: 'none' } } }, { configure: false }, {})
  return { name: chosen.name, uuid: chosen.uuid }
}

/**
 * Midi's papers (module 0.65.0): its sets of tokens, read directly as the canvas's tokens, and by
 * their uuids the same in every version.
 */
class TokenDocumentSet extends Set {
  get uuids() { return [...this].map(token => token.document.uuid) }
}

class Workflow {
  static workflows = new Map()
  static getWorkflow(id) { return Workflow.workflows.get(id) }
  static addWorkflow(workflow) { Workflow.workflows.set(workflow.id, workflow) }
  static removeWorkflow(id) { Workflow.workflows.delete(id) }

  /**
   * Midi's papers (module 0.65.0): the Gamemaster's Foundry loaded again, each workflow rebuilt from
   * its card with what the card keeps and what's worked out from it, `suspended`, as one that hasn't
   * begun; not `whisperAttackCard`, which is in neither. Supposed: that its state is NoAction.
   */
  static reload() {
    for (const [id, was] of Workflow.workflows) {
      const { targets, hitTargets, hitTargetsEC, saves, failedSaves, isCritical, isFumble, attackRoll, damageRolls, chatCard } = was
      Workflow.workflows.set(id, Object.assign(new Workflow(was.actor, was.activity, was), {
        id, targets, hitTargets, hitTargetsEC, saves, failedSaves, isCritical, isFumble, attackRoll, damageRolls, chatCard, suspended: true,
      }))
    }
  }

  constructor(actor, activity, { workflowOptions = {} } = {}) {
    Object.assign(this, { actor, activity, id: activity.uuid })
    // Workflow.ts: the other damage put off until consumption is checked (module 0.44.0).
    this.otherDamageConfig = undefined
    this.otherDamageDialog = undefined
    this.rollOptions = {}
    this.workflowOptions = {
      autoRollAttack: midi.settings.gmAutoAttack,
      autoRollDamage: midi.settings.gmAutoDamage,
      ...workflowOptions,
    }
    this.targets = new TokenDocumentSet()
    this.hitTargets = new TokenDocumentSet()
    this.hitTargetsEC = new TokenDocumentSet()
    this.failedSaves = new TokenDocumentSet()
    this.saves = new TokenDocumentSet()
    this.suspended = false
    // Midi's papers (module 0.65.0): NoAction before it starts, and its outcome once it has one.
    this.currentAction = this.WorkflowState_NoAction
    this.outcome = undefined
    this.aborted = false
    this.damageRollCount = 0
    this.isCritical = false
    this.isFumble = false
    this.attackRoll = null
    this.damageRolls = null
    this.bonusDamageRolls = null
    this.otherDamageRolls = null
    this.utilityRolls = null
    // Workflow.ts:1395: draws the card's own damage as its other damage (4691-4704, 4736-4741),
    // and is never set in the source to hand; a harness may set it, to show it changes no roll.
    this.useOther = undefined
    this.whisperAttackCard = false
    this.chatCard = null
    this.itemUseComplete = false
    this.deferredConcentration = null
    // Workflow.ts:1541-1547: an area waits for its templates; since module 0.55.0, one Midi places
    // around its user itself expects none.
    this.expectedTemplateCount = (hasArea(activity) && !autoPlaced(activity))
      ? (Number(activity.target?.template?.count) || 1) : 0
    this.templateUuids = []
    midi.made.push(this)
  }

  /** Workflow.ts:1231-1233: since module 0.55.0, by the templates it expects and has. */
  get needTemplate() { return (this.expectedTemplateCount > 0) && (this.templateUuids.length < this.expectedTemplateCount) }

  /**
   * Workflow.ts:1327-1338: since module 0.55.0 every target failing its save until it's rolled, and
   * none hit.
   */
  setTargets(targets) {
    this.targets = new TokenDocumentSet(targets)
    this.saves = new TokenDocumentSet()
    this.failedSaves = new TokenDocumentSet(this.targets)
    this.hitTargets = new TokenDocumentSet()
    this.hitTargetsEC = new TokenDocumentSet()
  }

  /**
   * Since module 0.55.0, Workflow.ts:1787-1806 and utils.ts:9248-9261: after the card, those in the
   * templates placed become the Gamemaster's targets and the workflow's, unless the activity's Auto
   * Target is "none": its user left out by "-self", of the activity's kind of target or Midi's own
   * for it, so many as it takes.
   * @param {Activity} activity
   */
  selectAllTemplateTargets(activity = this.activity) {
    if (autoTargetOf(activity) === 'none') return
    let tokens = templateTokens(activity)
    const most = Number(activity.target?.affects?.count) || 0
    if (most > 0) tokens = tokens.slice(0, most)
    setTargets(tokens.map(token => token.id))
    this.setTargets(new Set(game.user.targets))
  }

  /**
   * Since module 0.57.0, Workflow.ts:1747-1785, the regions' behaviors and their clean-up aside:
   * templates placed from the card, taken only where as many as the activity's are placed, then
   * those in them targeted, unless its Auto Target is "none" (`selectAllTemplateTargets`, which
   * makes them the workflow's targets, none of them hit); and a workflow waiting for them goes on.
   * @param {string[]} uuids        The templates placed.
   * @param {Activity} [activity]   The activity their button is on.
   * @returns {Promise<boolean>}
   */
  async processPlacedTemplates(uuids, activity = this.activity) {
    if (!uuids?.length || (uuids.length < (Number(activity?.target?.template?.count) || 1))) return false
    for (const uuid of uuids) if (!this.templateUuids.includes(uuid)) this.templateUuids.push(uuid)
    this.placedTemplateCount = uuids.length
    this.selectAllTemplateTargets(activity)
    if (this.suspended && (this.currentAction === this.WorkflowState_AwaitTemplate)) this.unSuspend()
    return true
  }

  /** Midi's papers (module 0.65.0): a state's name, as "WaitForSaves". */
  nameForState(state) { return state.name.replace(/^WorkflowState_/, '') }

  /** Midi's papers: whether its activity, or its other one, has a save or a check. */
  get hasSave() { return [this.activity, this.otherActivity].some(activity => activity?.save || activity?.check) }

  /** The workflow's item, as Midi keeps it. */
  get item() { return this.activity?.item }

  /** Workflow.ts: its activity's other activity (module 0.44.0). */
  get otherActivity() { return this.activity?.otherActivity ?? undefined }

  /** Workflow.ts:7590-7596 */
  setAttackRoll(roll) {
    this.attackRoll = roll
    tag(roll, 'attack')
  }

  /** Workflow.ts:7598-7610 */
  setUtilityRolls(rolls) {
    this.utilityRolls = rolls
    for (const roll of rolls) tag(roll, 'utility')
  }

  /**
   * Workflow.ts:938-942: Midi merges its utility rolls into one with the first's options
   * (utils.ts:9086); a utility here rolls one.
   */
  get utilityRoll() { return this.utilityRolls?.[0] }

  /** Workflow.ts:7663-7695: its flavor cleared. */
  setDamageRolls(rolls) {
    this.damageRolls = rolls
    for (const roll of rolls) {
      tag(roll, 'defaultDamage')
      foundry.utils.setProperty(roll, 'options.flavor', '')
    }
  }

  /** Workflow.ts:7697-7724: a roll not yet evaluated is evaluated, and none is made a DamageRoll. */
  async setBonusDamageRolls(rolls) {
    for (let i = 0; i < rolls.length; i++) if (!rolls[i]._evaluated) rolls[i] = await rolls[i].evaluate()
    this.bonusDamageRolls = rolls
    for (const roll of rolls) tag(roll, 'bonusDamage')
  }

  /** Workflow.ts:7730-7757 */
  setOtherDamageRolls(rolls) {
    this.otherDamageRolls = rolls
    for (const roll of rolls) tag(roll, 'otherDamage')
  }

  /** Workflow.ts:5028-5036: every roll the card holds, in order. */
  get chatRolls() {
    const rolls = []
    if (this.attackRoll) rolls.push(this.attackRoll)
    if (this.utilityRoll) rolls.push(this.utilityRoll)
    if (this.damageRolls) rolls.push(...this.damageRolls)
    if (this.bonusDamageRolls) rolls.push(...this.bonusDamageRolls)
    if (this.otherDamageRolls) rolls.push(...this.otherDamageRolls)
    return rolls
  }

  /**
   * Workflow.ts's callMacros, as far as bonus damage: the DamageBonus macros, here midi.bonusDamage,
   * each returning `{ damageRoll, damageType, flavor }`, or a Roll of its own (module 0.44.0).
   */
  async callMacros(item, macros, tag, macroPass) {
    if ((tag !== 'DamageBonus') || !midi.bonusDamage?.length) return []
    return midi.bonusDamage.map(entry => entry.roll?.() ?? { damageRoll: entry.formula, damageType: entry.type, flavor: entry.flavor })
  }

  /** Workflow.ts: the DamageBonus macros it calls, where there are any. */
  getDamageBonusMacros() { return midi.bonusDamage?.length ? 'damageBonus' : undefined }

  /**
   * Workflow.ts:4078-4105: each formula a macro returned evaluated in turn as a DamageRoll with the
   * item's roll data, its flavor its type where it names none; a macro's own Roll kept as it is.
   */
  async rollBonusDamage(damageBonusMacro, item = this.item) {
    const extraDamages = (await this.callMacros(item, damageBonusMacro, 'DamageBonus', 'DamageBonus'))?.flat()
    if (!extraDamages) return []
    const rolls = []
    for (const [index, entry] of extraDamages.entries()) {
      if (!entry || (typeof entry !== 'object')) continue
      if (entry instanceof foundry.dice.Roll) {
        rolls.push(entry)
        continue
      }
      midi.beforeBonusRoll?.(index, this)
      const { damageRoll, damageType, flavor } = entry
      if (!damageRoll) continue
      // 4090-4094, and utils.ts:28-40 (labels aside): a macro naming no type has "none"; one naming
      // another than dnd5e's has its flavor's, where that's one, else the workflow's damage's.
      const type = damageTypeOf(damageType) ?? (flavor ? damageTypeOf(flavor) : undefined)
        ?? this.damageRolls?.[0]?.options?.type ?? 'none'
      const options = { type, flavor: flavor ?? type }
      rolls.push(await new CONFIG.Dice.DamageRoll(damageRoll, item?.getRollData() ?? this.actor.getRollData(), options).evaluate())
    }
    return rolls
  }

  /** Workflow.ts:4110-4125: a bonus macro's damage, here midi.bonusDamage's, in its order. */
  async rollAllBonusDamage() {
    const macros = this.getDamageBonusMacros()
    if (!macros) return
    const rolls = (await this.rollBonusDamage(macros)).filter(roll => roll instanceof foundry.dice.Roll)
    if (rolls.length) await this.setBonusDamageRolls(rolls)
  }

  /**
   * Workflow.ts:2494-2575 (module 0.44.0): an other activity that spends something, its damage put
   * off, has its consumption checked first, which rolls its dice cost and throws the roll away, then
   * spent; then its damage is rolled (2592-2610). The branch where Midi spends without its dialog
   * (`shouldAutoConsume`); with its dialog shown it makes no check (Workflow.ts:2505-2511), which no
   * harness here takes.
   */
  async checkOtherActivityConsumption() {
    const other = this.otherActivity
    if (!other?.hasConsumption?.()) return true
    const usage = other._prepareUsageConfig({ consume: { resources: true, spellSlot: false, action: false } })
    const check = await other._prepareUsageUpdates(usage, { returnErrors: true })
    if (Array.isArray(check) && check.length) return false
    if (await other.consume(usage, { data: {} }) === false) return false
    midi.otherConsumed.push(other.id)
    await this.rollDeferredOtherDamage()
    return true
  }

  /** Workflow.ts:2592-2610 */
  async rollDeferredOtherDamage() {
    const config = this.otherDamageConfig
    if (!config) return
    const otherResult = await this.activity.rollOtherDamage(config, this.otherDamageDialog ?? {})
    if (otherResult) await this.displayDamageRolls()
    this.otherDamageConfig = undefined
    this.otherDamageDialog = undefined
  }

  /**
   * Workflow.ts:4672-4760, as far as its rolls: the card's rolls rewritten, every one it holds,
   * through an update of the card. Its content and Midi's flags, which useOther changes, aren't
   * modelled.
   */
  async displayDamageRolls() {
    const card = this.chatCard
    if (!card || card.deleted || (typeof card.update !== 'function')) return
    await card.update({ rolls: this.chatRolls })
  }

  /** Workflow.ts:4568-4592: the same, for a utility's roll. */
  displayUtilityRolls() { return this.displayDamageRolls() }

  async performState(state, context = {}) {
    let current = state
    while (current) {
      // Since module 0.55.0, Workflow.ts:1938-1945: before each change of state, `midi-qol.pre<State>`
      // with the workflow; a false goes to RollFinished.
      if ((current !== this.currentAction) && (current !== this.WorkflowState_Suspend) && (typeof Hooks.call === 'function')) {
        const name = current.name.replace(/^WorkflowState_/, '')
        if (Hooks.call(`midi-qol.pre${name}`, this) === false) current = this.WorkflowState_RollFinished
      }
      this.currentAction = current
      const next = await current.call(this, context)
      context = {}
      if (next === this.WorkflowState_Suspend) { this.suspended = true; return }
      current = next
    }
  }

  /** Workflow.ts:1733-1743: the state goes on, and isn't waited for. */
  unSuspend(context = {}) {
    if (context.itemUseComplete) this.itemUseComplete = true
    if (this.suspended) {
      this.suspended = false
      this.performState(this.currentAction, context)
    }
  }

  WorkflowState_Suspend() { return null }
  WorkflowState_NoAction() { return null }

  /**
   * Workflow.ts:1990-2011: an area auto-targeted waits for its template; since module 0.55.0 by the
   * activity's own Auto Target, and an emanation without a template, targeted as it's used, goes on.
   */
  WorkflowState_Start() {
    if (rangedArea(this.activity)) return this.WorkflowState_AoETargetConfirmation
    if ((autoTargetOf(this.activity) !== 'none') && hasArea(this.activity)) return this.WorkflowState_AwaitTemplate
    return this.WorkflowState_AoETargetConfirmation
  }

  /** Workflow.ts:2024-2036: since module 0.55.0, on at once where the templates it expects are placed. */
  WorkflowState_AwaitTemplate(context) {
    if (this.templateUuids.length >= this.expectedTemplateCount) return this.WorkflowState_TemplatePlaced
    if (context.itemUseComplete || !this.needTemplate) return this.WorkflowState_AoETargetConfirmation
    return this.WorkflowState_Suspend
  }

  /**
   * Since module 0.55.0, Workflow.ts:2038-2056: none hit yet. Where `midi.retargetsTemplate` says so,
   * the Gamemaster's targets are everyone in the template placed again here, by Midi's own Auto
   * Target, as its refreshMeasuredTemplate hook does on the client that placed it (Hooks.ts:88-117,
   * the template's activity unset once placed) were it to fire now, or as a TemplatePlaced on-use
   * macro might: a supposed path, not one traced.
   */
  WorkflowState_TemplatePlaced() {
    this.hitTargets = new TokenDocumentSet()
    this.hitTargetsEC = new TokenDocumentSet()
    if (midi.retargetsTemplate && this.templateUuids.length && (midi.settings.autoTarget !== 'none')) {
      setTargets(templateTokens(this.activity).map(token => token.id))
      midi.templateRetargets++
    }
    return this.WorkflowState_AoETargetConfirmation
  }

  /**
   * Workflow.ts:2060-2077 and activityHelpers.ts:314-354: an area's targets are the Gamemaster's, as
   * midi-dnd6's unread helpers are taken to have them; since module 0.55.0 kept as the workflow holds
   * them where `midi.keepsTargets` stands for a build that doesn't copy them. Since module 0.56.0,
   * 2070-2077 (midi-dnd6 2480-2488): more targets than its count are refused here only where the count
   * is a formula as Midi reads one (`scaledCount`), whatever Requires Targets says; a plain count is
   * held, where it is, by the use's checks.
   */
  WorkflowState_AoETargetConfirmation() {
    if (hasArea(this.activity) && !midi.keepsTargets) this.setTargets(new Set(game.user.targets))
    const allowed = Number(this.activity.target?.affects?.count)
    if (scaledCount(this.activity) && allowed && (this.targets.size > allowed)) {
      screen.notifications.push('midi-qol.wrongNumberTargets')
      return this.abort()
    }
    return this.WorkflowState_PreambleComplete
  }

  /**
   * Workflow.ts:2111-2131: concentration begins once the checks have passed; 3149-3172 names it on
   * the card, then ends the one it replaces.
   */
  async WorkflowState_PreambleComplete() {
    if (this.deferredConcentration) {
      const deferred = this.deferredConcentration
      this.deferredConcentration = null
      const effect = await this.actor.beginConcentrating(this.activity)
      if (effect) {
        this.chatCard?.updateSource({ system: { concentration: effect.id } })
        if (deferred.end) await this.actor.endConcentration(deferred.end)
      }
    }
    return this.WorkflowState_WaitForAttackRoll
  }

  /** Workflow.ts:2139-2185: the attack is rolled, not awaited, and the workflow suspends. */
  WorkflowState_WaitForAttackRoll(context) {
    if (context.attackRoll) return this.WorkflowState_AttackRollComplete
    if (this.activity.type !== 'attack') {
      this.hitTargets = new TokenDocumentSet(this.targets)
      this.hitTargetsEC = new TokenDocumentSet()
      if (this.activity.roll?.formula) return this.WorkflowState_WaitForUtilityRoll
      return this.WorkflowState_WaitForDamageRoll
    }
    const isFastRoll = this.rollOptions.fastForwardAttack ?? this.workflowOptions.fastForwardAttack ?? false
    this.rollOptions.fastForwardAttack ||= isFastRoll
    if (this.workflowOptions.autoRollAttack) {
      this.activity.rollAttack({ workflow: this, midiOptions: { ...this.rollOptions, workflowOptions: this.workflowOptions } }, {}, {})
    }
    return this.WorkflowState_Suspend
  }

  /**
   * Workflow.ts:2186-2245: hits are checked, then the workflow waits for damage, unless all missed.
   * Since module 0.49.0, as its checkHits does (7299-7301, 7337, 7371), reactions are looked for as
   * each target is attacked, then as it's hit or missed, where they are looked for at all: where
   * they aren't, nothing is awaited, and the state takes the tick it took before.
   */
  async WorkflowState_AttackRollComplete() {
    if (midi.settings.autoCheckHit !== 'none') {
      for (const token of this.targets) {
        if (looksForReactions(token)) await doReactions(token, this, 'reactionattacked')
        const ac = token.actor.system.attributes.ac.value
        const hit = (ac !== null) && (this.isCritical || (!this.isFumble && (this.attackRoll.total >= ac)))
        if (hit) this.hitTargets.add(token)
        if (looksForReactions(token)) await doReactions(token, this, hit ? 'reaction' : 'reactionmissed')
      }
      this.whisperAttackCard = (midi.settings.autoCheckHit === 'whisper')
        || ['blind', 'gm'].includes(game.settings.get('core', 'messageMode'))
    }
    const allMissed = (this.hitTargets.size === 0) && (this.targets.size !== 0) && (midi.settings.autoCheckHit !== 'none')
    if (allMissed) this.outcome = 'allMissed'
    if (allMissed && this.workflowOptions.forceCompletion) return this.WorkflowState_RollFinished
    if (midi.endsUnrolled && (midi.settings.autoCheckHit === 'none')) return this.WorkflowState_RollFinished
    return this.WorkflowState_WaitForDamageRoll
  }

  /** Workflow.ts:2355-2366: a utility's roll is rolled where damage would be, or waited for. */
  async WorkflowState_WaitForUtilityRoll(context) {
    if (!this.activity.roll?.formula || context.utilityRolls) return this.WorkflowState_UtilityRollComplete
    if (this.workflowOptions.autoRollDamage !== 'none') {
      const rolls = await this.activity.rollFormula({ workflow: this }, {}, { create: false })
      if (!rolls) return this.abort()
      this.setUtilityRolls(rolls)
      return this.WorkflowState_UtilityRollComplete
    }
    return this.WorkflowState_Suspend
  }

  /** Workflow.ts:2367-2372: its roll is written on the card, and not waited for. */
  WorkflowState_UtilityRollComplete() {
    if (this.utilityRolls) this.displayUtilityRolls()
    return this.WorkflowState_WaitForDamageRoll
  }

  /** Workflow.ts:2263-2306 */
  WorkflowState_WaitForDamageRoll(context) {
    if (context.damageRoll) return this.WorkflowState_ConfirmRoll
    const hasDamage = (this.activity.damage?.parts?.length > 0) || !!this.activity.healing?.formula
    if (!hasDamage) return this.WorkflowState_WaitForSaves
    // Workflow.ts:1272 (shouldRollDamage): averaged for every actor, or for actors of one type, as
    // "npc" averages every NPC's, companions' among them (module 0.36.0).
    const average = (midi.settings.averageDamage === 'all') || (midi.settings.averageDamage === this.actor?.type)
    const auto = this.workflowOptions.autoRollDamage
    if (average || (auto === 'always') || ((auto !== 'none') && !this.activity.attack)) {
      this.rollOptions.isCritical = this.isCritical
      this.activity.rollDamage({ workflow: this, midiOptions: { ...this.rollOptions, workflowOptions: this.workflowOptions } }, {}, { create: false })
    }
    return this.WorkflowState_Suspend
  }

  /**
   * Workflow.ts:2308-2315: where the Gamemaster confirms damage, the workflow waits, its damage
   * rolled, until they do (confirmDamage), still able to take an area's targets from theirs.
   */
  async WorkflowState_ConfirmRoll(context) {
    if (context.attackRoll) return this.WorkflowState_AttackRollComplete
    if ((midi.settings.confirmAttackDamage !== 'none') && (this.activity.attack || this.activity.damage)) {
      await this.displayDamageRolls()
      return this.WorkflowState_Suspend
    }
    return this.WorkflowState_DamageRollStarted
  }

  /** Workflow.ts:2316-2319: the Gamemaster has confirmed it. */
  WorkflowState_RollConfirmed() { return this.WorkflowState_DamageRollStarted }

  /** The Gamemaster's confirm button on a workflow waiting for it, as Midi's card has it. */
  confirmDamage() {
    if (!this.suspended || (this.currentAction !== this.WorkflowState_ConfirmRoll)) return Promise.resolve()
    this.suspended = false
    return this.performState(this.WorkflowState_RollConfirmed)
  }

  /**
   * Workflow.ts:2320-2332: an area not auto-targeted takes the Gamemaster's targets once its damage
   * is rolled; then a bonus macro's damage is rolled.
   */
  async WorkflowState_DamageRollStarted() {
    if ((autoTargetOf(this.activity) === 'none') && hasArea(this.activity) && (this.activity.type !== 'attack')) {
      this.targets = new TokenDocumentSet(game.user.targets)
      this.hitTargets = new TokenDocumentSet(game.user.targets)
      this.hitTargetsEC = new TokenDocumentSet()
    }
    await this.rollAllBonusDamage()
    return this.WorkflowState_DamageRollComplete
  }

  /** Workflow.ts:2334-2353: the damage is written on the card. */
  async WorkflowState_DamageRollComplete() {
    await this.displayDamageRolls()
    return this.WorkflowState_WaitForSaves
  }

  /** Workflow.ts:2373-2420: the targets roll their saving throws, the Gamemaster's unless told not to. */
  WorkflowState_WaitForSaves() {
    // Since module 0.55.0: what a harness does while a use waits on its saves (`midi.beforeSaves`).
    if (midi.beforeSaves) {
      const before = midi.beforeSaves
      midi.beforeSaves = null
      return Promise.resolve(before(this)).then(() => this.WorkflowState_WaitForSaves())
    }
    const self = this.activity.target?.affects?.type === 'self'
    if (!this.workflowOptions.ignoreUserTargets && (this.activity.type !== 'attack') && !self) {
      this.targets = new TokenDocumentSet(game.user.targets)
      this.hitTargets = new TokenDocumentSet(this.targets)
    }
    this.failedSaves = new TokenDocumentSet(this.hitTargets)
    this.saves = new TokenDocumentSet()
    if (this.stopsAtSaves()) return null
    if (this.activity.save) {
      for (const token of this.hitTargets) {
        const success = midi.saves.get(token.id) === true
        midi.rolledSaves.push({ target: token.id, ability: [...this.activity.save.ability][0], dc: this.activity.save.dc.value, success })
        if (success) {
          this.saves.add(token)
          this.failedSaves.delete(token)
        }
      }
    }
    // Workflow.ts:1254: a check's targets roll it, as a save's roll that, the roll as
    // determineRollTypeAndAction has it (below). Invented: whether each succeeds, which midi.checks
    // says; how Midi decides the roll isn't modelled.
    if (this.activity.check) {
      const { rollType, keys } = midiCheckRoll(this.activity)
      for (const token of this.hitTargets) {
        const success = midi.checks.get(token.id) === true
        midi.rolledChecks.push({ target: token.id, rollType, keys, dc: this.activity.check.dc.value, success })
        if (success) {
          this.saves.add(token)
          this.failedSaves.delete(token)
        }
      }
    }
    return this.WorkflowState_AllRollsComplete
  }

  /** Midi's papers (module 0.65.0): with Auto check Saves off it stops at the saves, everyone in them failing. */
  stopsAtSaves() {
    if (!this.hasSave || (midi.settings.autoCheckSaves !== 'none')) return false
    this.outcome = 'manualSaves'
    return true
  }

  /**
   * The damage applied, halved on a saving throw made, as Midi's damage calculations do; since
   * module 0.44.0, after an other activity's deferred damage and its cost (Workflow.ts:2479-2481).
   */
  async WorkflowState_AllRollsComplete() {
    if (this.otherDamageConfig) await this.checkOtherActivityConsumption()
    if (this.damageRolls) {
      const total = this.damageRolls.reduce((sum, roll) => sum + roll.total, 0)
      const attack = this.activity.type === 'attack'
      const targets = (attack && (midi.settings.autoCheckHit === 'none')) ? this.targets : this.hitTargets
      for (const token of targets) {
        const hp = token.actor.system.attributes.hp
        if (this.activity.type === 'heal') {
          hp.value = Math.min(hp.max, hp.value + total)
          midi.healed.push({ target: token.id, amount: total })
          continue
        }
        const saved = this.saves.has(token)
        const amount = !saved ? total : ((this.activity.damage.onSave === 'half') ? Math.floor(total / 2) : 0)
        hp.value = Math.max(0, hp.value - amount)
        midi.applied.push({ target: token.id, amount })
      }
    }
    return this.WorkflowState_ApplyDynamicEffects
  }

  /** Effects go on those who failed their saving throws, or every target with none to make. */
  WorkflowState_ApplyDynamicEffects() {
    for (const effect of this.activity.applicableEffects ?? []) {
      for (const token of this.failedSaves) midi.effects.push({ target: token.id, effect: effect._id })
    }
    return this.WorkflowState_RollFinished
  }

  async WorkflowState_RollFinished() {
    await midi.postActiveEffects?.(this)
    return this.WorkflowState_Cleanup
  }
  WorkflowState_Cleanup() { return this.WorkflowState_Completed }
  WorkflowState_Completed() {
    this.outcome ??= 'ok'
    return null
  }

  /** Midi's papers name no state for it (module 0.65.0): it stops in the one it's in. */
  abort() {
    this.aborted = true
    this.outcome = 'aborted'
    return null
  }
}

/**
 * Since module 0.55.0, the titles each of Midi's activity classes carries (AttackActivity.ts:133-134,
 * CastActivity.ts:35-36, SaveActivity.ts:33-34 and their like): `metadata.title` Midi's,
 * "Midi <dnd5e's>", while its Activity Prefix is on, else dnd5e's; and `metadata.dnd5eTitle`
 * dnd5e's always. An activity with no name of its own is then named by it, as dnd5e names one
 * (base-activity.mjs:559, 6.0.5 :588); a Cast keeps its spell's name where it found its spell
 * (cast-data.mjs:51). Called as each is built, after dnd5e's constructor.
 * @param {Activity} activity
 */
function midiTitled(activity) {
  const title = activity.metadata?.title
  activity.metadata = {
    ...activity.metadata, dnd5eTitle: title, title: midi.settings.activityNamePrefix ? `Midi ${title}` : title,
  }
  if (!activity._source?.name && ((activity.type !== 'cast') || (activity.name === title))) activity.name = activity.metadata.title
}

/**
 * Since module 0.55.0, activityHelpers.ts:529-560 (selectTargetsFromTemplates) with the defaults the
 * placement calls it with: every token in the template, its user whatever "-self" says, of any
 * disposition, by Midi's own Auto Target; none, the Gamemaster's cleared, under "none".
 */
function selectTargetsFromTemplates() {
  setTargets((midi.settings.autoTarget === 'none') ? [] : tokensInArea().map(token => token.id))
}

/**
 * Since module 0.55.0, utils.ts:9937-9985 (setRangedTargets), whatever Auto Target says: those in
 * range by disposition, every one for "creature", its user's for "ally", the opposite for any other
 * kind; its user left out only by "-self"; so many as it takes, where that isn't blank.
 * @param {object} user        Its user's token.
 * @param {Activity} activity
 */
function rangedTargets(user, activity) {
  const affects = activity.target?.affects ?? {}
  const own = user.document?.disposition ?? 0
  const dispositions = (affects.type === 'creature') ? [-1, 0, 1] : (affects.type === 'ally') ? [own] : [-own]
  const most = ((affects.count ?? '') === '') ? Infinity : Number(affects.count)
  const ids = []
  for (const token of tokensInArea()) {
    if (ids.length >= most) break
    if (!dispositions.includes(token.document?.disposition ?? 0)) continue
    if (leavesSelf(activity) && (token === user)) continue
    ids.push(token.id)
  }
  setTargets(ids)
}

/** What each of Midi's activities does in place of dnd5e's. */
export const MidiActivity = Base => class extends Base {
  constructor(item, data) {
    super(item, data)
    midiTitled(this)
  }

  /** MidiActivityMixin.ts: its own, kept; since module 0.55.0 one kept where none was given. */
  get midiProperties() { return this._data.midiProperties ??= {} }
  get effectiveActivationType() { return this.activation.type }
  get hasDamage() { return this.damage?.parts?.length > 0 }
  get hasHealing() { return !!this.healing?.formula }
  get hasSave() { return !!this.save }

  /** MidiActivityMixin.ts:911-913 (module 0.44.0). */
  hasConsumption() { return (this.consumption?.targets?.length ?? 0) > 0 }

  /** MidiActivityMixin.ts:225-226: unset (null) follows Midi's default; a hand-made one is "none". */
  get otherActivityId() { return this._data.otherActivityId ?? null }

  /**
   * MidiActivityMixin.ts:2264-2294 (module 0.44.0): the activity named, or, unset, for an attack
   * activity alone and where Midi's default is "auto", the item's one other activity; none where
   * there are several.
   */
  get otherActivity() {
    if (this.otherActivityId === 'none') return undefined
    if (this.otherActivityId) return this.item.system.activities.get(this.otherActivityId) ?? undefined
    if ((this.type !== 'attack') || (midi.settings.defaultOtherActivity === 'none')) return undefined
    const options = [...this.item.system.activities.values()].filter(activity => activity.id !== this.id)
    return (options.length === 1) ? options[0] : undefined
  }

  /**
   * MidiActivityMixin.ts:170-177, 2258-2262 (module 0.44.0), where midi.ammunitionActivities is on:
   * an attack's loaded ammunition's activity, its first that isn't an attack, with damage or healing
   * of its own; the ammunition the activity last fired, as Midi keeps it on the activity.
   */
  get ammunitionActivity() {
    if (!midi.ammunitionActivities || (this.type !== 'attack')) return undefined
    const ammunition = this.actor?.items?.get(midi.ammunition.get(this.uuid))
    return [...(ammunition?.system?.activities?.values() ?? [])]
      .find(activity => (activity.type !== 'attack') && (activity.hasDamage || activity.hasHealing)) ?? undefined
  }

  /**
   * MidiActivityMixin.ts:1119-1137 (module 0.44.0): an other activity's damage put off where it
   * spends something and hits are checked, its settings kept on the workflow.
   */
  deferOtherDamage(config, dialog) {
    const other = this.otherActivity
    if (!other || !config.workflow || !other.hasConsumption()) return false
    if (!((this.type === 'attack') && (midi.settings.autoCheckHit !== 'none'))) return false
    config.workflow.otherDamageConfig = config
    config.workflow.otherDamageDialog = { ...dialog }
    return true
  }

  /**
   * MidiActivityMixin.ts:1146-1236 (module 0.44.0): the other activity's damage rolled through its
   * own rollDamage with a copy of the damage call's settings, its workflow and tag among them,
   * telling it not to update the workflow, which keeps its rolls as its other damage.
   */
  async rollOtherDamage(config, dialog) {
    // 1157-1158: the item's own other activity, else its ammunition's.
    const other = this.otherActivity ?? this.ammunitionActivity
    if (!other || !config.workflow || !(other.hasDamage || other.hasHealing)) return undefined
    const otherConfig = { ...config, midiOptions: { ...config.midiOptions, updateWorkflow: false, addOptionalBonuses: false } }
    const otherResult = await other.rollDamage(otherConfig, dialog, { create: false })
    if (otherResult && (config.midiOptions?.updateWorkflow !== false)) config.workflow.setOtherDamageRolls(otherResult)
    return otherResult
  }

  /** The mark of one of Midi's activities. */
  async setupTargets() { return true }

  /** MidiActivityMixin.ts:697-910 */
  async use(usage = {}, dialog = {}, message = {}) {
    // As given, before Midi adds to it: Midi reads its scaling for the level cast at (:860, :902-903).
    midi.usages.push({ activity: this, usage: { ...usage, spell: usage.spell && { ...usage.spell } } })
    usage.midiOptions = { ...usage.midiOptions }
    usage.midiOptions.workflowOptions = { ...usage.midiOptions.workflowOptions }
    usage.midiOptions.workflowOptions.preSelectedTargetUuids ??= [...(game.user.targets ?? [])].map(t => t.document.uuid)
    const workflowOptions = { ...usage.midiOptions, ...usage.midiOptions.workflowOptions }
    delete workflowOptions.workflowOptions
    const workflow = new Workflow(this.actor, this, { workflowOptions })
    usage.workflow = workflow
    Workflow.addWorkflow(workflow)

    // setupTargets, 1538-1600: the Gamemaster's targets become the workflow's; one used on oneself
    // targets its user's token; an area ignores the targets it's given, and takes those picked before.
    // 799-801: so does a tool's activity with no kind of target.
    const self = (this.target?.affects?.type === 'self') || ((this.item.type === 'tool') && !this.target?.affects?.type)
    const targetsToUse = usage.midiOptions.targetsToUse
    if (self) {
      const own = [...placeables.values()].find(token => token.actor?.id === this.actor.id)
      workflow.setTargets(own ? [own] : [])
    } else if (targetsToUse?.size && !hasArea(this)) {
      setTargets([...targetsToUse].map(t => t.id))
      workflow.setTargets(targetsToUse)
    } else {
      const uuids = usage.midiOptions.workflowOptions.preSelectedTargetUuids
      const snapshot = uuids?.length
        ? new Set(uuids.map(uuid => [...placeables.values()].find(p => p.document.uuid === uuid)).filter(Boolean))
        : new Set(game.user.targets)
      workflow.setTargets(snapshot)
    }
    setTargets([...workflow.targets].map(t => t.id))

    // preChatChecks, 1801-1860: a creature to target is needed, where Midi requires targets; since
    // module 0.56.0 "tokens" with tokens on the scene too (`requiresTargets`).
    const needed = requiresTargets(this.actor)
    const creatures = ['creature', 'enemy', 'ally', 'willing'].includes(this.target?.affects?.type)
    if (needed && creatures && !self && !hasArea(this) && !workflow.targets.size) {
      screen.notifications.push('midi-qol.noTargets')
      Workflow.removeWorkflow(workflow.id)
      return false
    }
    // Since module 0.56.0, postChatCardChecks, MidiActivityMixin.ts:1786-1810 (midi-dnd6 :1805-1830):
    // where Requires Targets applies, more targets than a count written as a plain number are refused
    // and the workflow removed. Midi refuses after its card is made, refunding what it spent and
    // deleting the card; the stand-in refuses here, before the card, and a use that returns false
    // reads as aborted either way. No product path reaches it: since module 0.57.0 the module reads
    // Requires Targets as Midi does and refuses first; a harness that makes the module read it
    // otherwise sees this refuse it (`"midi"`).
    const count = this.target?.affects?.count
    if (needed && count && !scaledCount(this) && (workflow.targets.size > Number(count))) {
      screen.notifications.push('midi-qol.wrongNumberTargets')
      Workflow.removeWorkflow(workflow.id)
      return false
    }

    // 867-881: concentration is put off until the workflow's checks pass.
    const defer = this.requiresConcentration
    if (defer) usage.concentration = { begin: false, end: usage.concentration?.end ?? null }

    // Since module 0.44.0, Midi-QOL v14 (GitLab 2ac2f66) MidiActivityMixin.ts:776-779, 949-966: unless
    // its dialog is to be shown, a use that spends what it uses without one (shouldAutoConsume) has
    // what it would spend worked out from the usage it's given, and thrown away, before dnd5e's use
    // spends it; one that couldn't spend it has its dialog shown.
    if ((dialog.configure !== true) && autoConsumes(this, workflow)) {
      midi.consumeChecks.push(this.id)
      const check = await this._prepareUsageUpdates(this._prepareUsageConfig(usage), { returnErrors: true })
      dialog.configure = Array.isArray(check) && (check.length > 0)
    }

    const preUse = activity => {
      if (workflow.activity.uuid !== activity.uuid) return true
      workflow.activity = activity
      // Since module 0.55.0, :797: filed under the instance it's given, before dnd5e scales it.
      filed.set(activity, workflow)
      return true
    }
    // 822-828: once dnd5e has scaled the activity for its slot, it's the workflow's.
    const consumption = (activity, usageConfig) => {
      if (workflow.activity.uuid !== activity.uuid) return
      workflow.activity = activity
      usageConfig.workflow = workflow
      // Since module 0.55.0, midi-dnd6 :805-807: the scaled copy filed too.
      filed.set(activity, workflow)
    }
    Hooks.on('dnd5e.preUseActivity', preUse)
    Hooks.on('dnd5e.activityConsumption', consumption)
    let results
    try {
      results = await super.use(usage, dialog, message)
    } finally {
      Hooks.off('dnd5e.preUseActivity', preUse)
      Hooks.off('dnd5e.activityConsumption', consumption)
    }
    if (!results) {
      Workflow.removeWorkflow(workflow.id)
      return false
    }
    if (defer) workflow.deferredConcentration = { end: usage.concentration?.end ?? undefined }
    Workflow.workflows.delete(this.uuid)
    workflow.id = results.message.uuid
    workflow.itemCardUuid = results.message.uuid
    workflow.chatCard = results.message
    Workflow.addWorkflow(workflow)
    // Since module 0.55.0, :868-876 (processPlacedTemplates): the templates the card placed, then
    // those in them targeted.
    const placed = workflow.activity.templates ?? []
    delete workflow.activity.templates
    if (placed.length) {
      for (const uuid of placed) if (!workflow.templateUuids.includes(uuid)) workflow.templateUuids.push(uuid)
      workflow.selectAllTemplateTargets(workflow.activity)
    }
    workflow.itemUseComplete = true
    await workflow.performState(workflow.WorkflowState_Start, {})
    return results
  }

  /**
   * dnd5e's own buttons on a use's card, but Damage, which Midi's card leaves out
   * (MidiActivityMixin.ts:2240), and Place Template unless a harness turns on
   * `midi.placeTemplateButton`: the module has to do with a card that keeps it and one that doesn't.
   * @param {object} message
   * @returns {object[]}
   */
  _usageChatButtons(message) {
    return super._usageChatButtons(message)
      .filter(({ action }) => (action !== 'rollDamage') && (midi.placeTemplateButton || (action !== 'placeTemplate')))
  }

  /**
   * Since module 0.55.0, the 5 build's `_usageChatContext` (MidiActivityMixin.ts:2157-2176) and
   * midi-dnd6's `_midiUsageContext` (:2226-2243), as the card is made, before dnd5e's: an area Midi
   * places around its user is placed and targeted, as `_placeEmanationTemplate` does (:1943-2007);
   * an emanation without a template is targeted by `setRangedTargets` (utils.ts:9937-9985), the
   * workflow's targets set only where its workflow is found, and the card names them.
   * @param {object} message
   */
  async _createUsageMessage(message) {
    const workflow = filed.get(this)
    const token = userToken(this)
    if (token && autoPlaced(this)) {
      const uuid = `Scene.scene.Region.midi-template-${++templatesPlaced}`
      midi.templates.push({ uuid, activity: this.id })
      this.templates = [uuid]
      if (workflow) workflow.templateUuids.push(uuid)
      if (!workflow || (autoTargetOf(this) !== 'none')) selectTargetsFromTemplates()
    }
    if (token && rangedArea(this)) {
      rangedTargets(token, this)
      workflow?.setTargets(new Set(game.user.targets))
      foundry.utils.setProperty(message, 'data.system.targets', dnd5e.dataModels.chatMessage.fields.TargetsField.getDescriptors())
    }
    ownKind(message)
    return super._createUsageMessage(message)
  }

  /** dnd5e's damage dialog stays shut: the workflow rolls damage. */
  _triggerSubsequentActions() {}

  /**
   * MidiActivityMixin.ts:1288-1294, 1323-1335: Midi's own getDamageConfig, whoever calls it, adds the
   * actor's damage roll modifiers to each roll (here only where it has some), by its own
   * createDamageRollModifiers, which module 0.41.0 calls after dnd5e's configuration to keep a mode.
   */
  getDamageConfig(config = {}) {
    const rollConfig = super.getDamageConfig(config)
    this.createDamageRollModifiers(rollConfig)
    return rollConfig
  }

  /** MidiActivityMixin.ts:1323-1335: the actor's damage roll modifiers added to each roll. */
  createDamageRollModifiers(rollConfig) {
    midi.modifiersMade++
    for (const roll of rollConfig.rolls ?? []) {
      const modifiers = damageRollModifiers(this, roll)
      if (!modifiers.length) continue
      roll.options ??= {}
      roll.options['midi-qol'] ??= {}
      roll.options['midi-qol'].modifiers = [...(roll.options['midi-qol'].modifiers ?? []), ...modifiers]
    }
  }

  /** MidiActivityMixin.ts:979-1110 */
  async rollDamage(config = {}, dialog = {}, message = {}) {
    const workflow = config.workflow
    if (!workflow) return super.rollDamage(config, dialog, message)
    config.midiOptions ??= workflow.workflowOptions
    config.isCritical ??= config.midiOptions.isCritical
    // 1004 (module 0.44.0): fast-forwarded as the workflow is, where the call doesn't say.
    config.midiOptions.fastForwardDamage ??= workflow.workflowOptions?.fastForwardDamage
    if (dialog.configure === undefined) dialog.configure = !config.midiOptions.fastForwardDamage
    // 1040-1063: a choice of damage types always opens the damage dialog.
    const forced = this.damage?.parts?.some(part => part.types.size > 1)
      || ((config.ammunition?.system?.damage?.base?.types?.size ?? 0) > 1)
      || ((this.healing?.types?.size ?? 0) > 1)
    const hook = Hooks.once('dnd5e.preRollDamage', (rollConfig, dialogConfig) => {
      if (forced) dialogConfig.configure = true
      return true
    })
    message.create ??= false
    let result
    try {
      result = await super.rollDamage(config, dialog, message)
    } finally {
      Hooks.off('dnd5e.preRollDamage', hook)
    }
    if (!result) {
      if (config.midiOptions?.updateWorkflow !== false) workflow.currentAction = workflow.WorkflowState_WaitForDamageRoll
      return
    }
    // 1076 (module 0.44.0): an other activity's roll doesn't update the workflow.
    if (config.midiOptions?.updateWorkflow === false) return result
    workflow.setDamageRolls(result)
    // 1084-1090 (module 0.44.0): the item's other activity's damage, at once or put off.
    if ((this.otherActivity ?? this.ammunitionActivity) && (workflow.otherActivity !== this) && !this.deferOtherDamage(config, dialog)) {
      await this.rollOtherDamage(config, dialog)
    }
    // 1087-1095 and 1242: the item's other damage is rolled with its damage, here midi.otherDamage.
    if (midi.otherDamage?.length) workflow.setOtherDamageRolls(await damageRolls(this, midi.otherDamage, ({ type }) => ({ type })))
    if (workflow.suspended) workflow.unSuspend({ damageRoll: result[0] })
    return result
  }
}

export class MidiAttackActivity extends MidiActivity(AttackActivity) {
  /** AttackActivity.ts:358-600 */
  async rollAttack(config = {}, dialog = {}, message = {}) {
    const workflow = config.workflow
    if (!workflow) return super.rollAttack(config, dialog, message)
    if (workflow.aborted) return []
    if (midi.abortNext) {
      midi.abortNext = false
      // Aborted, with no change of state, and its card deleted.
      workflow.aborted = true
      await workflow.chatCard?.delete()
      return null
    }
    if (midi.holdNext) {
      const hold = midi.holdNext
      midi.holdNext = 0
      await new Promise(resolve => { if (hold !== Infinity) setTimeout(resolve, hold) })
    }
    dialog.configure = !(workflow.rollOptions.fastForwardAttack ?? workflow.workflowOptions.autoFastAttack ?? false)
    const supplied = config.midiOptions?.workflowOptions?.attackMode
    if (supplied) config.attackMode = supplied
    if (this.item.system.properties.has('thr') && !supplied) dialog.configure = true
    message.create ??= false
    // Its ammunition as it was before dnd5e spends it, the last of which it may delete (attack.mjs:215-223). Invented: that
    // Midi's workflow keeps that one too, as the module, which hands it on with the damage, takes it to.
    const owned = new Map(this.actor.items.entries())
    const rolls = await super.rollAttack(config, dialog, message)
    if (!rolls?.length) return null
    workflow.attackMode = rolls[0].options.attackMode ?? config.attackMode
    workflow.ammunition = owned.get(rolls[0].options.ammunition) ?? null
    if (rolls[0].options.ammunition) midi.ammunition.set(this.uuid, rolls[0].options.ammunition)
    workflow.setAttackRoll(rolls[0])
    workflow.isCritical = rolls[0].isCritical === true
    workflow.isFumble = rolls[0].isFumble === true
    // The card is written later, through a throttled update, with every roll it holds by then
    // (Workflow.ts:4669), so never without damage written on it first: here set without Foundry's
    // update event, so the module isn't told of the attack until something else changes the card.
    setTimeout(() => { if (workflow.chatCard) workflow.chatCard.rolls = workflow.chatRolls }, 200)
    if (workflow.suspended) workflow.unSuspend({ attackRoll: rolls[0] })
    return rolls
  }

  /**
   * AttackActivity.ts:268-279: damage rolled with no ammunition given takes the ammunition the
   * activity last fired, as its sheet's Damage button rolls it; here outside a workflow alone, which
   * otherwise takes the workflow's.
   */
  async rollDamage(config = {}, dialog = {}, message = {}) {
    if (!config.workflow && !config.ammunition && midi.ammunition.has(this.uuid)) {
      config.ammunition = this.actor.items.get(midi.ammunition.get(this.uuid)) ?? undefined
    }
    return super.rollDamage(config, dialog, message)
  }

  /** MidiActivityMixin.ts:1255-1295: counts damage rolls, and takes the attack mode from the workflow. */
  getDamageConfig(config = {}) {
    if (config.workflow) config.workflow.damageRollCount += 1
    config.attackMode = config.workflow?.attackMode
    return super.getDamageConfig(config)
  }
}

/**
 * Workflow.ts:5509-5594 (determineRollTypeAndAction): the check a check activity's targets roll,
 * as the kind of roll and the skills, tools or ability it's rolled with: a tool item's own tool
 * where it names none; then a skill check of the skills where it names only skills, a tool check
 * of what it names where it names no skill, or else the first it names, a skill's or a tool's; and
 * where it names nothing, an ability check of the ability it names.
 * @param {CheckActivity} activity
 * @returns {{rollType: string, keys: string[]}}
 */
function midiCheckRoll(activity) {
  const associated = Array.from(activity.check.associated)
  if (!associated.length && (activity.item.type === 'tool')) {
    const baseItem = activity.item.system.type?.baseItem
    if (baseItem) associated.push(baseItem)
  }
  if (!associated.length) return { rollType: 'check', keys: [activity.check.ability].filter(Boolean) }
  const skills = associated.filter(key => !!CONFIG.DND5E.skills[key])
  if (skills.length === associated.length) return { rollType: 'skill', keys: skills }
  if (!skills.length) return { rollType: 'tool', keys: associated }
  const [first] = associated
  return { rollType: CONFIG.DND5E.skills[first] ? 'skill' : 'tool', keys: [first] }
}

export class MidiSaveActivity extends MidiActivity(SaveActivity) {}
export class MidiDamageActivity extends MidiActivity(DamageActivity) {}
export class MidiHealActivity extends MidiActivity(HealActivity) {}
export class MidiUtilityActivity extends MidiActivity(UtilityActivity) {}
export class MidiSummonActivity extends MidiActivity(SummonActivity) {}
/**
 * Since module 0.49.0, Midi's Cast activity as far as how it's activated (CastActivity.ts:44-61):
 * by its own activation where that overrides its spell's, else as the first usable activity of the
 * spell dnd5e keeps for it is, else as its item or itself is. Its use isn't Midi's, as the module
 * never uses one. Not among `installMidi`'s: a harness that needs it puts it in `activityTypes`
 * itself, as enchant.mjs does its Enchant activity.
 */
export class MidiCastActivity extends CastActivity {
  constructor(item, data) {
    super(item, data)
    midiTitled(this)
  }

  get effectiveActivationType() {
    if (this.activation?.override) return this.activation.type
    const activities = [...(this.cachedSpell?.system?.activities?.values?.() ?? [])]
    const spellActivity = activities.find(activity => activity.canUse) ?? activities[0]
    if (spellActivity?.activation?.type) return spellActivity.activation.type
    return this.item?.system?.activation?.type ?? this.activation?.type
  }
}
/**
 * Midi's activity over dnd5e's check activity: its workflow has its targets roll the check as
 * `midiCheckRoll` has it, above. Its own class isn't in Midi's source to hand; the mixin's is.
 */
export class MidiCheckActivity extends MidiActivity(CheckActivity) {}
/**
 * Invented: Midi's source for its forward activity isn't available. It forwards as dnd5e's does,
 * to Midi's activity it names, which makes the workflow.
 */
export class MidiForwardActivity extends ForwardActivity {
  constructor(item, data) {
    super(item, data)
    midiTitled(this)
  }

  async setupTargets() { return true }
}

/**
 * Since module 0.57.0, MidiActivityMixin.ts:613-641 (#placeTemplate; midi-dnd6 :607-627): the
 * Gamemaster's press of Place Template on a card, on the client that runs its workflow, the bridge's.
 * Where the card shows none, there's nothing to press: false. Else a template is placed
 * (`midi.templates`), its preview and a cancel not modelled, and handed to the card's workflow, found
 * by the card's uuid (midi-dnd6's `findWorkflow` taken to find the same), with the workflow's
 * activity where Midi hands the activity the button is on; with none found, as on a player's client,
 * the template is drawn and nothing more, as Midi warns and stops there.
 * @param {ChatMessage} card
 * @returns {Promise<boolean>}   Whether there was a Place Template to press.
 */
export async function pressPlaceTemplate(card) {
  if (!(card?.system?.buttons ?? []).some(button => button.action === 'placeTemplate')) return false
  const uuid = `Scene.scene.Region.midi-template-${++templatesPlaced}`
  const workflow = Workflow.getWorkflow(card.uuid)
  midi.templates.push({ uuid, activity: card.flags?.dnd5e?.activity?.id ?? workflow?.activity?.id ?? null })
  if (workflow) await workflow.processPlacedTemplates([uuid], workflow.activity)
  return true
}

/**
 * Since module 0.53.0, Midi's own count of an actor's reactions or Bonus Actions used, where a harness
 * gives the actor Midi's most a round (`flags.midi-qol.actions.reactionsMax`, `bonusActionsMax`):
 * its marker writes the count to `reactionsUsed` and `bonusActionsUsed` there (utils.ts:7193-7208),
 * which the module reads. Null for an actor without, which `usedReaction` and `usedBonus` stand for.
 * @param {Actor} actor
 * @param {"reactionsMax"|"bonusActionsMax"} most
 * @returns {object|null}
 */
function counted(actor, most) {
  const actions = actor?.flags?.['midi-qol']?.actions
  return Number.isFinite(actions?.[most]) ? actions : null
}

/**
 * Since module 0.65.0: a use's card of a kind of Midi's own, which keeps its workflow in `system.midi`,
 * as Midi's papers have 14.7's, and none of Midi's old flags, as from 14.8.0. Its targets keep what
 * Midi marks on them, who saved among it: by its notes of 14.6.0 they carry "midi's per-target save
 * and damage detail". That its kind is called so, and is made from dnd5e's use, is supposed: neither
 * paper says.
 * @param {object} message   The card's configuration, as `_createUsageMessage` is given it.
 */
function ownKind(message) {
  const own = CONFIG.ChatMessage.dataModels
  if (!own['midi-qol.usage']) {
    CONFIG.ChatMessage.dataModels = {
      ...own,
      'midi-qol.usage': class MidiUsageData extends own.usage {
        static defineSchema() {
          const { ArrayField, ObjectField } = foundry.data.fields
          return { ...super.defineSchema(), targets: new ArrayField(new ObjectField()), midi: new ObjectField() }
        }
      },
    }
  }
  foundry.utils.setProperty(message, 'data.type', 'midi-qol.usage')
  foundry.utils.setProperty(message, 'data.system.midi', { state: {}, attackRollCount: 0, damageRollCount: 0, records: {} })
}

/** Put Midi in the world: its activities in place of dnd5e's, and its API. */
export function installMidi() {
  Object.assign(activityTypes, {
    attack: MidiAttackActivity, save: MidiSaveActivity, damage: MidiDamageActivity, heal: MidiHealActivity,
    utility: MidiUtilityActivity, summon: MidiSummonActivity, check: MidiCheckActivity, forward: MidiForwardActivity,
  })
  game.modules.set('midi-qol', { active: true })
  globalThis.MidiQOL = {
    Workflow,
    configSettings: () => midi.settings,
    checkRule: rule => (rule === 'activeDefence') && midi.activeDefence,
    isTargetable: token => !token.document.hidden,
    // utils.ts:7307-7308, 7351-7355: used once the count reaches the actor's most, where a harness
    // gives it one (`counted`); else by `usedReaction` and `usedBonus`, as before module 0.53.0.
    hasUsedReaction: actor => {
      const actions = counted(actor, 'reactionsMax')
      return actions ? (actions.reactionsUsed ?? 0) >= actions.reactionsMax : midi.usedReaction.has(actor.id)
    },
    hasUsedBonusAction: actor => {
      const actions = counted(actor, 'bonusActionsMax')
      return actions ? (actions.bonusActionsUsed ?? 0) >= actions.bonusActionsMax : midi.usedBonus.has(actor.id)
    },
    // utils.ts:7029-7061, 7063-7098 (module 0.41.0): marked only under "all", "displayOnly" or the
    // actor's type, and only where Midi registered its marker effect; since module 0.53.0 counted one
    // more where the actor has its most (utils.ts:7223-7285).
    setReactionUsed: async actor => {
      if (midi.noMarker || !['all', 'displayOnly', actor.type].includes(midi.settings.enforceReactions)) return
      const actions = counted(actor, 'reactionsMax')
      if (actions) actions.reactionsUsed = (actions.reactionsUsed ?? 0) + 1
      else midi.usedReaction.add(actor.id)
      midi.reactionMarks.push(actor.id)
    },
    setBonusActionUsed: async actor => {
      if (midi.noMarker || !['all', 'displayOnly', actor.type].includes(midi.settings.enforceBonusActions)) return
      const actions = counted(actor, 'bonusActionsMax')
      if (actions) actions.bonusActionsUsed = (actions.bonusActionsUsed ?? 0) + 1
      else midi.usedBonus.add(actor.id)
      midi.bonusMarks.push(actor.id)
    },
    // utils.ts:7293-7300, 7359-7366 (module 0.53.0): forced, the marker taken off at once, its count
    // with it; else left to DAE's special duration, which isn't modelled.
    removeReactionUsed: async (actor, force = false) => {
      midi.reactionRemovals.push(actor.id)
      if (!force) return
      midi.usedReaction.delete(actor.id)
      const actions = counted(actor, 'reactionsMax')
      if (actions) actions.reactionsUsed = 0
    },
    removeBonusActionUsed: async (actor, force = false) => {
      midi.bonusRemovals.push(actor.id)
      if (!force) return
      midi.usedBonus.delete(actor.id)
      const actions = counted(actor, 'bonusActionsMax')
      if (actions) actions.bonusActionsUsed = 0
    },
  }
  globalThis.canvas = {
    // Since module 0.57.0 its id, 'scene': the scene its placeables' uuids name
    // (`Scene.scene.Token…`) and stub.mjs's combats are linked to, which its `combats` getter reads.
    scene: { id: 'scene', tokens: { size: placeables.size } },
    tokens: { setTargets },
  }
  // Since module 0.61.0, `midi.retargetsArea`: an area's making retargets the Gamemaster's canvas.
  const retargetArea = () => { if (midi.retargetsArea) setTargets([...placeables.keys()]) }
  Hooks.on('createRegion', retargetArea)
  Hooks.on('createMeasuredTemplate', retargetArea)
  // Hooks.ts:408-412 (utils.ts:2593-2605, 1212-1220), on every client after a combat's write: a
  // change of turn or round releases a Gamemaster's targets under "allGM" or "all", and under any
  // setting but "none" the targets at 0 hit points. A player's, released where they control the
  // previous combatant's token, isn't modelled: the module's targets are the Gamemaster's.
  Hooks.on('updateCombat', (combat, data) => {
    if ((data.round === undefined) && (data.turn === undefined)) return
    if (midi.autoRemoveTargets === 'none') return
    const all = game.user?.isGM && ['allGM', 'all'].includes(midi.autoRemoveTargets)
    game.user.targets = new Set(all ? [] : [...(game.user.targets ?? [])].filter(t => !(t.actor?.system?.attributes?.hp?.value <= 0)))
  })
}
