/**
 * What Midi-QOL says of a use, read the same way for every card of its a world may hold: which chat
 * message is its card, whom its attack hit and who saved, and how far its workflow has come. By its
 * author's notes (docs/workflowfields-2026-11-17.md in its repository) its card keeps these in its
 * own data (`system.midi`) since 14.6.9, to be read through its workflow, which Midi-QOL rebuilds
 * from the card after a reload and for other users; before, as in old chat, in the card's flags, of
 * which 14.7 warns as they're read and which 14.8.0 drops. What players may see of any of it is
 * results.mjs's to say; what the app is told, chat-data.mjs's.
 *
 * A script of its own so that a Midi-QOL that keeps these elsewhere is mended in one place: chat,
 * prompts, sheets and the commands all ask it. It imports nothing.
 */

/**
 * dnd5e's own kinds of message for a roll: one of these is dnd5e's card, shown to players as dnd5e
 * shows it, whoever rolled it.
 * @type {Set<string>}
 */
const DND5E_ROLLS = new Set([
  "attack", "check", "damage", "generic", "healing", "hitDie", "hitPoints", "recharge", "save"
]);

/**
 * The workflow's states in which its targets' saves have been checked, by the names Midi-QOL gives
 * them.
 * @type {readonly string[]}
 */
const SAVES_CHECKED = Object.freeze([
  "SavesComplete", "AllRollsComplete", "ApplyDynamicEffects", "RollFinished", "Cleanup", "Completed"
]);

/**
 * Those in which its attack has been checked against its targets.
 * @type {readonly string[]}
 */
const HITS_CHECKED = Object.freeze([
  "WaitForDamageRoll", "ConfirmRoll", "RollConfirmed", "DamageRollStarted", "DamageRollComplete", "WaitForSaves",
  ...SAVES_CHECKED
]);

/* -------------------------------------------- */
/*  Its card                                    */
/* -------------------------------------------- */

/**
 * Is a message the card of one of Midi-QOL's workflows: keeping it in its own data, whatever its
 * type is called, or marked so in its flags, as in old chat? In that order, as a flag of a new card
 * isn't read without a warning.
 * @param {ChatMessage|null|undefined} message
 * @returns {boolean}
 */
export function midiCard(message) {
  return isObject(message?.system?.midi) || (typeof flagsOf(message).messageType === "string");
}

/**
 * May a message hold an attack or damage Midi-QOL keeps from players, so that its GM displays are
 * applied to it: its card, or, as one not known for its card must never tell a hidden roll, any other
 * message with such a roll on it, or a d20 nothing says the kind of, but dnd5e's own card of that
 * roll, and core's of initiative, whose type dnd5e leaves for a combatant with no actor? A plain
 * roll, as `/r 1d8` makes, is none of these.
 * @param {ChatMessage} message
 * @returns {boolean}
 */
export function midiMayHide(message) {
  if ( midiCard(message) ) return true;
  if ( DND5E_ROLLS.has(message.type) || isObject(message.flags?.dnd5e?.roll)
    || message.flags?.core?.initiativeRoll ) return false;
  const DamageRoll = CONFIG.Dice?.DamageRoll;
  return Array.from(message.rolls ?? []).some(roll => isAttackRoll(roll) || untoldD20(roll)
    || (Boolean(DamageRoll) && (roll instanceof DamageRoll)));
}

/**
 * Is a roll the attack among a message's rolls: by Midi-QOL's tag on the attack it writes on its
 * card, or dnd5e's own kind of roll, which it copies from its attack message to each roll?
 * @param {Roll} roll
 * @returns {boolean}
 */
export function isAttackRoll(roll) {
  const options = roll?.options ?? {};
  return (options["midi-qol"]?.rollType === "attack") || (options.rollType === "attack");
}

/**
 * Is a roll one of dnd5e's d20 rolls that nothing says the kind of, neither Midi-QOL's tag nor
 * dnd5e's own? Where a card is trimmed for players it's taken for the attack, whose roll it most
 * likely is.
 * @param {Roll} roll
 * @returns {boolean}
 */
export function untoldD20(roll) {
  const D20Roll = CONFIG.Dice?.D20Roll;
  const { rollType, "midi-qol": midi } = roll?.options ?? {};
  return Boolean(D20Roll) && (roll instanceof D20Roll) && !rollType && !midi?.rollType;
}

/**
 * What Midi-QOL found of the attack on its card, each token by its uuid.
 * @typedef {object} MidiHits
 * @property {boolean} whispered      Does Midi-QOL whisper it to the Gamemaster?
 * @property {string[]} aimed         Those it checked: one of them it didn't hit was missed.
 * @property {string[]} hit           Those it hit, through EC too.
 * @property {boolean|undefined} isHit
 * @property {boolean} isCritical
 * @property {boolean} isFumble
 */

/**
 * Whom the attack on Midi-QOL's card hit, once Midi has checked it: by its workflow, where the card
 * keeps one that's past its check; else by the card's flags. A workflow not past it may still be
 * writing what it found, was called off, or was rebuilt from its card and doesn't say how far it had
 * come: where the flags don't tell either, those it lists as hit, and nobody as missed, as whispered
 * while a flag says that they're the Gamemaster's alone. Null where nothing says.
 * @param {ChatMessage} message
 * @returns {MidiHits|null}
 */
export function midiHitsOn(message) {
  const workflow = keptWorkflow(message);
  if ( !workflow ) return flaggedHits(message);
  const hit = hitBy(workflow);
  const found = { ...decided(workflow), whispered: workflow.whisperAttackCard === true, aimed: uuidsOf(workflow.targets), hit };
  if ( inState(workflow, HITS_CHECKED) && !calledOff(workflow) ) return found;
  const whispered = found.whispered || (flagsOf(message).GMOnlyAttackRoll === true);
  return flaggedHits(message) ?? { ...found, whispered, aimed: [], isHit: hit.length ? true : undefined };
}

/**
 * The same by a card's flags alone, once `GMOnlyAttackRoll` says that Midi has checked.
 * @param {ChatMessage} message
 * @returns {MidiHits|null}
 */
function flaggedHits(message) {
  const flags = flagsOf(message);
  if ( (flags.GMOnlyAttackRoll !== false) || !Array.isArray(flags.hitTargetUuids) ) return null;
  return {
    ...decided(flags), whispered: false, aimed: strings(Array.from(flags.targets ?? [], target => target?.uuid)),
    hit: [...strings(flags.hitTargetUuids), ...strings(flags.hitECTargetUuids)]
  };
}

/**
 * Whom a workflow's attack hit, through EC too, each by its token's uuid: nobody on a fumble, of
 * which Midi-QOL empties its sets only once the damage is in. To be asked of an attack alone:
 * without one every target is among them.
 * @param {Workflow} workflow
 * @returns {string[]}
 */
export function hitBy(workflow) {
  return workflow.isFumble ? [] : [...uuidsOf(workflow.hitTargets), ...uuidsOf(workflow.hitTargetsEC)];
}

/**
 * What Midi-QOL decided of an attack as a whole, as its flags and its workflow name it alike.
 * @param {object} from
 * @returns {{isHit: boolean|undefined, isCritical: boolean, isFumble: boolean}}
 */
function decided({ isHit, isCritical, isFumble }) {
  return { isHit: (typeof isHit === "boolean") ? isHit : undefined, isCritical: isCritical === true, isFumble: isFumble === true };
}

/**
 * Who saved against Midi-QOL's card and who failed, each by their token's uuid, once Midi has checked
 * their saves. Until then, and for good where nobody rolls one, as where none is asked, they're to be
 * checked by hand, everyone was missed or the use was called off, it lists every target as failed. So
 * by its workflow, where the card keeps one that came to its saves and is past them; else by the
 * card's targets' own marks; else those the workflow lists as saved, and nobody as failed; and by a
 * workflow never as failed one it didn't hit, whom nothing asked. Null where nothing says.
 * @param {ChatMessage} message
 * @returns {{saved: string[], failed: string[]}|null}
 */
export function midiSavesOn(message) {
  const workflow = keptWorkflow(message);
  if ( !workflow ) return markedSaves(message);
  if ( workflow.hasSave === false ) return null;
  const checked = workflow.hasSave && !workflow.suspended && ((workflow.outcome ?? "ok") === "ok")
    && inState(workflow, SAVES_CHECKED);
  const { saved, failed } = (checked ? null : markedSaves(message))
    ?? { saved: uuidsOf(workflow.saves), failed: checked ? uuidsOf(workflow.failedSaves) : [] };
  const hit = hitBy(workflow);
  return { saved, failed: failed.filter(token => hit.includes(token)) };
}

/**
 * The same by a card alone, once some target is marked `saved`: by the lists in the flags of a card
 * that has nothing else, or by the marks.
 * @param {ChatMessage} message
 * @returns {{saved: string[], failed: string[]}|null}
 */
function markedSaves(message) {
  const marked = Array.from(message.system?.targets ?? message.flags?.dnd5e?.targets ?? [])
    .filter(target => typeof target?.saved === "boolean");
  if ( !marked.length ) return null;
  const { saveUuids, failedSaveUuids } = isObject(message.system?.midi) ? {} : flagsOf(message);
  if ( Array.isArray(saveUuids) ) return { saved: strings(saveUuids), failed: strings(failedSaveUuids) };
  const by = saved => strings(marked.filter(target => target.saved === saved).map(target => target.token));
  return { saved: by(true), failed: by(false) };
}

/* -------------------------------------------- */
/*  Its workflow                                */
/* -------------------------------------------- */

/**
 * The workflow whose card a message is, where this client has it, or Midi-QOL rebuilds it from the
 * card: with what the card keeps alone, and `suspended`, as nothing of it runs here.
 * @param {ChatMessage|null|undefined} card
 * @returns {Workflow|null}
 */
export function midiWorkflow(card) {
  try {
    return globalThis.MidiQOL?.Workflow?.getWorkflow?.(card?.uuid) ?? null;
  } catch {
    return null;
  }
}

/**
 * The workflow a card keeps in its own data, to be read before anything else of the card.
 * @param {ChatMessage} message
 * @returns {Workflow|null}
 */
function keptWorkflow(message) {
  return isObject(message.system?.midi) ? midiWorkflow(message) : null;
}

/**
 * Is a workflow in one of these states? By the name Midi-QOL gives the state it's in, a function, else
 * by the function's own; or by the function itself, where another module has wrapped it and so hidden
 * its name.
 * @param {Workflow} workflow
 * @param {readonly string[]} states   Their names, without `WorkflowState_`.
 * @returns {boolean}
 */
export function inState(workflow, states) {
  const now = workflow?.currentAction;
  if ( typeof now !== "function" ) return false;
  const name = String(workflow.nameForState?.(now) ?? now.name).replace(/^.*WorkflowState_/, "");
  return states.some(state => (state === name) || (workflow[`WorkflowState_${state}`] === now));
}

/**
 * Was a workflow called off, as it can be with no change of state: aborted, or, by how it came out,
 * refused or cancelled?
 * @param {Workflow|null|undefined} workflow
 * @returns {boolean}
 */
export function calledOff(workflow) {
  return (workflow?.aborted === true) || ["invalid", "cancelled", "aborted"].includes(workflow?.outcome);
}

/**
 * Is a workflow over: finishing, done, or, by how it came out, stopped at saves Midi-QOL leaves to be
 * checked by hand, or its attack handed on to a use for each target?
 * @param {Workflow} workflow
 * @returns {boolean}
 */
export function workflowOver(workflow) {
  return ["manualSaves", "split"].includes(workflow.outcome) || inState(workflow, ["RollFinished", "Cleanup", "Completed"]);
}

/* -------------------------------------------- */

/**
 * Midi-QOL's flags on a message; none where it has none.
 * @param {ChatMessage|null|undefined} message
 * @returns {object}
 */
function flagsOf(message) {
  const flags = message?.flags?.["midi-qol"];
  return isObject(flags) ? flags : {};
}

/**
 * The uuids of a workflow's set of tokens, as the set gives them, the same in every version and of
 * those the canvas doesn't draw too; of any other set, each token's document's.
 * @param {Iterable<Token|TokenDocument>|null|undefined} set
 * @returns {string[]}
 */
function uuidsOf(set) {
  return strings(Array.from(set?.uuids ?? Array.from(set ?? [], token => token?.document?.uuid ?? token?.uuid)));
}

/**
 * The strings in a list; none of anything else.
 * @param {unknown} list
 * @returns {string[]}
 */
function strings(list) {
  return Array.isArray(list) ? list.filter(each => typeof each === "string") : [];
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isObject(value) {
  return Boolean(value) && (typeof value === "object");
}
