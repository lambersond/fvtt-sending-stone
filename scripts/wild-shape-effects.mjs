/**
 * Which of a Wild Shape form's effects come back with the druid, since module 0.49.0, as plain data:
 * those gained in form, told from the effects the form was made with (hers, the creature's own and
 * dnd5e's own for the change) and from the form's own doing; and which of hers have run out on it.
 * dnd5e's return keeps no effect and offers no setting for it, in 6.1.2 as before it. Since module
 * 0.58.0 a concentration begun in form too, and what it keeps up, pointed at her own copy; and an
 * effect of hers changed on the form, as the form left it; and the status effects kept as conditions
 * are.
 *
 * A script of its own so that the rule is read apart from the writes, which wild-shape.mjs makes:
 * nothing here writes, and it reads nothing of the module's.
 */

/**
 * The fields of dnd5e 6's `system.origin` that name where an effect came from: never its `message`
 * or `profile`.
 * @type {string[]}
 */
const ORIGIN_FIELDS = ["actor", "item", "activity", "effect", "behavior"];

/**
 * Since module 0.58.0, the status effects that are no condition and still come back with her as
 * conditions do (dnd5e's `CONFIG.DND5E.statusEffects`): those of the creature, where it stands, how
 * it hides or rests. Never Burrowing, Flying or Hovering, which are the beast's own movement, nor
 * Concentrating or Dead, carried another way.
 * @type {string[]}
 */
const KEPT_STATUSES = Object.freeze(["coverHalf", "coverThreeQuarters", "coverTotal", "dodging", "ethereal", "hiding",
  "marked", "sleeping", "stable"]);

/**
 * An actor's own effects' ids, not its items'.
 * @param {Actor|null|undefined} actor
 * @returns {string[]}
 */
function ownIds(actor) {
  return Array.from(actor?.effects ?? [], effect => effect.id);
}

/**
 * The effects a form is made with that the actor transformed doesn't hold: the creature's own actor
 * effects, and dnd5e's proficiency override where its settings add one. For a first form the actor
 * is the druid herself; for a form made from a form, the earlier form.
 * @param {Actor} host    The actor transformed.
 * @param {object} data   The form's creation data.
 * @returns {string[]}
 */
export function formEffectsOf(host, data) {
  const held = new Set(ownIds(host));
  return Array.from(data?.effects ?? [], effect => effect?._id).filter(id => id && !held.has(id));
}

/**
 * The baseline a form made from a form carries on: the earlier form's, its `expired` among it, with
 * the later creature's own effects added to `formEffects`, where the earlier one has that list (one
 * recorded before 0.49.0 has none, and gets none); and without those of `effects` that the earlier
 * form still holds and the later change left behind, by its settings, which were never taken off.
 * @param {object} base   The earlier form's baseline.
 * @param {Actor} host    The earlier form.
 * @param {object} data   The later form's creation data.
 * @returns {object}
 */
export function chainedBaseline(base, host, data) {
  const held = new Set(ownIds(host));
  const made = new Set(Array.from(data?.effects ?? [], effect => effect?._id));
  const next = { ...base, effects: Array.from(base?.effects ?? []).filter(id => !held.has(id) || made.has(id)) };
  if ( Array.isArray(base?.formEffects) ) next.formEffects = Array.from(new Set([...base.formEffects, ...formEffectsOf(host, data)]));
  return next;
}

/**
 * Is an effect a status effect's own: one whose id is a status effect's static id, of
 * `CONFIG.statusEffects` (a list under dnd5e 5, an object under 6), as a condition's, Exhaustion's,
 * Encumbered's or Dead's is, or Midi-QOL's markers of a Bonus Action or a reaction used; or one of
 * the fixed ids dnd5e keeps for its own (its effect class's `ID`), as Bloodied's, which is in no
 * list. dnd5e sets these from an actor's own numbers, or the module carries them another way: a
 * condition, and since module 0.58.0 Dodging, Ethereal, Hiding, Marked, Sleeping, Stable and the
 * covers, by `keptStatusOf`. Any other, as Flying or another module's put on by hand, is left as it
 * is: never kept from a form, and never taken off her for having been taken off one.
 * @param {ActiveEffect|object|null|undefined} effect   An effect, or its data.
 * @returns {boolean}
 */
export function isStatusEffect(effect) {
  const id = effect?._id ?? effect?.id;
  if ( !id ) return false;
  if ( statusEffectsOf().some(status => status?._id === id) ) return true;
  return Object.values(CONFIG.ActiveEffect?.documentClass?.ID ?? {}).includes(id);
}

/**
 * The status an effect comes back with her as, where it is a status effect's own (its id that
 * status's static id): a dnd5e condition but Exhaustion, which is counted, and since module 0.58.0
 * one of `KEPT_STATUSES`. Never Dead, which a form ends at instead, nor Concentrating; never the
 * statuses it implies, as Paralyzed's Incapacitated.
 * @param {ActiveEffect|null|undefined} effect
 * @returns {string|null}
 */
export function keptStatusOf(effect) {
  const status = statusEffectsOf().find(each => each?._id && (each._id === effect?.id));
  if ( !status || ["exhaustion", "dead", "concentrating"].includes(status.id) ) return null;
  if ( KEPT_STATUSES.includes(status.id) ) return status.id;
  return (status.id in (CONFIG.DND5E?.conditionTypes ?? {})) ? status.id : null;
}

/**
 * The statuses dnd5e puts on an actor beside a status effect created on it turned on, since module
 * 0.58.0: the riders of that status and of the statuses it implies, as Unconscious's Prone, and so
 * Sleeping's, read from the status effects as dnd5e 5's `createRiderConditions` and 6's
 * `collectRiders` read them (D5 documents/active-effect.mjs:461-484, D6
 * data/abstract/active-effect-data-model.mjs:149-170).
 * @param {string} status
 * @returns {string[]}
 */
export function ridersOf(status) {
  const of = id => statusEffectsOf().find(each => each?.id === id);
  const statuses = [status, ...(of(status)?.statuses ?? [])];
  return Array.from(new Set(statuses.flatMap(id => of(id)?.riders ?? [])));
}

/**
 * Foundry's status effects: a list under dnd5e 5, an object by id under 6.
 * @returns {object[]}
 */
function statusEffectsOf() {
  return Array.isArray(CONFIG.statusEffects) ? CONFIG.statusEffects : Object.values(CONFIG.statusEffects ?? {});
}

/**
 * Is an effect a concentration?
 * @param {ActiveEffect} effect
 * @returns {boolean}
 */
export function isConcentration(effect) {
  return effect?.statuses?.has?.(CONFIG.specialStatusEffects?.CONCENTRATING ?? "concentrating") === true;
}

/**
 * Has an effect's duration run out, read as the sheet reads it, once its duration is brought up to
 * date?
 * @param {ActiveEffect} effect
 * @returns {boolean}
 */
function hasExpired(effect) {
  effect?.updateDuration?.();
  return effect?.duration?.expired === true;
}

/**
 * Where an effect's data says it came from, and what it depends on: its `origin`, as dnd5e 5 writes
 * it; each field of dnd5e 6's `system.origin` that names a document; and `flags.dnd5e.dependentOn`.
 * @param {object} data   An effect's source data.
 * @returns {{origins: string[], dependentOn: string|null}}
 */
function originsOf(data) {
  const from = data?.system?.origin;
  const named = (from && (typeof from === "object")) ? ORIGIN_FIELDS.map(key => from[key]) : [];
  const dependentOn = data?.flags?.dnd5e?.dependentOn;
  return {
    origins: [data?.origin, ...named].filter(each => (typeof each === "string") && each),
    dependentOn: ((typeof dependentOn === "string") && dependentOn) ? dependentOn : null
  };
}

/**
 * Is an effect the form's own doing, by where its data says it came from: a relative uuid, as dnd5e
 * 6 writes an actor's own activity; a bare id in `dependentOn`, which names an effect on the same
 * actor; or an item, effect or activity on the form or an earlier form of its chain. Read by each
 * uuid's start, never by its holding `Actor.`: an unlinked caster's begins `Scene.`. One that is
 * the form's actor itself, as an effect made on its sheet has under dnd5e 5, is not.
 * @param {object} data      An effect's source data.
 * @param {string[]} chain   The form's id, and each earlier form's of its chain.
 * @returns {boolean}
 */
function fromTheForm(data, chain) {
  const { origins, dependentOn } = originsOf(data);
  if ( dependentOn && (dependentOn.length <= 16) ) return true;
  return [...origins, dependentOn].some(uuid => (typeof uuid === "string")
    && (uuid.startsWith(".") || chain.some(id => uuid.startsWith(`Actor.${id}.`))));
}

/**
 * An item or effect of the form's, or of an earlier form of its chain, named in a string:
 * `Actor.<id>.Item.<id>` or `Actor.<id>.ActiveEffect.<id>`, never after a dot, as a token's actor's
 * would be.
 * @type {RegExp}
 */
const FORM_REFERENCE = /(?<![\w.])Actor\.([A-Za-z0-9]+)\.(Item|ActiveEffect)\.([A-Za-z0-9]+)/g;

/**
 * What the druid holds by id, that a reference to the form may name instead: her items, her own
 * effects, and the concentrations begun in form that come back to her (since module 0.58.0).
 * @param {Actor} original
 * @param {string[]} [moved]   The ids of the concentrations moved to her.
 * @returns {Set<string>}
 */
export function heldOf(original, moved=[]) {
  return new Set([...Array.from(original?.items ?? [], item => item.id), ...ownIds(original), ...moved]);
}

/**
 * A value with each reference to the form, or to an earlier form of its chain, written as the
 * druid's own, since module 0.58.0: in every string of it, each `Actor.<id of the chain>.Item.<id>`
 * or `….ActiveEffect.<id>` whose last id she holds becomes `<her uuid>.Item.<id>` or
 * `<her uuid>.ActiveEffect.<id>`, what follows it kept, as an activity's. A string, an array or a
 * plain object, copied; anything else as it is. Since module 0.59.0 wild-shape-cards.mjs reads it
 * too, for a form's chat cards of her own items.
 * @param {unknown} value
 * @param {string[]} chain      The form's id, and each earlier form's of its chain.
 * @param {string} uuid         The druid's own.
 * @param {Set<string>} held    `heldOf`'s.
 * @returns {unknown}
 */
export function hersIn(value, chain, uuid, held) {
  if ( typeof value === "string" ) {
    return value.replace(FORM_REFERENCE, (whole, actor, type, id) => (chain.includes(actor) && held.has(id)) ? `${uuid}.${type}.${id}` : whole);
  }
  if ( Array.isArray(value) ) return value.map(each => hersIn(each, chain, uuid, held));
  if ( value && (typeof value === "object") && (Object.getPrototypeOf(value) === Object.prototype) ) {
    return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, hersIn(each, chain, uuid, held)]));
  }
  return value;
}

/**
 * Write a field of an effect's data through `hersIn`, where it has one.
 * @param {object} data   Changed in place.
 * @param {string} path
 * @param {string[]} chain
 * @param {string} uuid
 * @param {Set<string>} held
 * @returns {void}
 */
function hersAt(data, path, chain, uuid, held) {
  const value = foundry.utils.getProperty(data, path);
  if ( value !== undefined ) foundry.utils.setProperty(data, path, hersIn(value, chain, uuid, held));
}

/**
 * An effect's data with the form's actor, or an earlier form's, written as the druid's own where it
 * is the origin itself, in `origin` and in `system.origin.actor`.
 * @param {object} data      An effect's source data, changed in place.
 * @param {string[]} chain
 * @param {string} uuid      The druid's own.
 * @returns {object}
 */
function asHers(data, chain, uuid) {
  const forms = new Set(chain.map(id => `Actor.${id}`));
  if ( forms.has(data.origin) ) data.origin = uuid;
  if ( forms.has(data.system?.origin?.actor) ) data.system.origin.actor = uuid;
  return data;
}

/**
 * The concentrations begun in form that come back to the druid, since module 0.58.0, as the data to
 * put on her, each with its own id and its time left: each on the form's own actor that the form
 * wasn't made with (her own it carried, and `formEffects`), hasn't run out, and is on an item she
 * holds by its id (`flags.dnd5e.item.id`), as a spell of hers the form kept is; its `origin`,
 * `description`, and dnd5e's item and activity naming her own copy (`hersIn`), and its
 * `system.origin`, where dnd5e 6 moves the `origin` of one begun under dnd5e 5. One on an item she
 * doesn't hold is the creature's own, and ends with the form. None where the baseline has no
 * `formEffects`, as one recorded before 0.49.0. Each is read on its own: one that can't be read is
 * named in `unread` with what it threw, as `gainedOf` does.
 * @param {Actor} form
 * @param {object|null} baseline   The record's.
 * @param {string[]} chain         The form's id, and each earlier form's of its chain.
 * @param {Actor} original         The druid.
 * @returns {{moved: object[], unread: {name: string, err: unknown}[]}}
 */
export function begunInForm(form, baseline, chain, original) {
  const begun = [];
  const unread = [];
  if ( !Array.isArray(baseline?.formEffects) ) return { moved: begun, unread };
  const made = new Set([...(baseline.effects ?? []), ...baseline.formEffects]);
  for ( const effect of form?.effects ?? [] ) {
    try {
      if ( made.has(effect.id) || !isConcentration(effect) || hasExpired(effect) ) continue;
      const item = effect.flags?.dnd5e?.item?.id;
      if ( !item || !original?.items?.has?.(item) ) continue;
      begun.push(asHers(effect.toObject(), chain, original.uuid));
    } catch (err) {
      unread.push({ name: effect?.name, err });
    }
  }
  const held = heldOf(original, begun.map(data => data._id));
  const paths = ["origin", "system.origin", "description", "flags.dnd5e.item.uuid", "flags.dnd5e.activity.uuid"];
  for ( const data of begun ) for ( const path of paths ) hersAt(data, path, chain, original.uuid, held);
  return { moved: begun, unread };
}

/**
 * The effects gained in form, as the data to put on the druid, each with its own id: those on the
 * form's own actor, never its items', that the form wasn't made with (her own it carried, and
 * `formEffects`), that are no status effect's own, no concentration and haven't run out, and that
 * aren't the form's own doing. None where the baseline has no `formEffects`, as one recorded before
 * 0.49.0: without it the creature's own can't be told from what was gained. Each is read on its
 * own: one that can't be read, its duration or its data throwing as it is asked, as another module's
 * might, is left out, and named in `unread` with what it threw, so that it never costs the rest.
 * Since module 0.58.0 one tied to a concentration that comes back to her (`flags.dnd5e.dependentOn`
 * its bare id, or the form's copy of it on the chain) is gained though it is the form's own doing,
 * its `origin`, `dependentOn` and `system.origin` naming her own copies (`hersIn`).
 * @param {Actor} form
 * @param {object|null} baseline   The record's.
 * @param {string[]} chain         The form's id, and each earlier form's of its chain.
 * @param {Actor} original         The druid.
 * @param {object[]} [moved]       `begunInForm`'s.
 * @returns {{gained: object[], unread: {name: string, err: unknown}[]}}
 */
export function gainedOf(form, baseline, chain, original, moved=[]) {
  const gained = [];
  const unread = [];
  if ( !Array.isArray(baseline?.formEffects) ) return { gained, unread };
  const made = new Set([...(baseline.effects ?? []), ...baseline.formEffects]);
  const ids = moved.map(data => data._id);
  const ties = new Set([...ids, ...chain.flatMap(form => ids.map(id => `Actor.${form}.ActiveEffect.${id}`))]);
  const held = heldOf(original, ids);
  for ( const effect of form?.effects ?? [] ) {
    try {
      if ( made.has(effect.id) || isStatusEffect(effect) || isConcentration(effect) || hasExpired(effect) ) continue;
      const data = effect.toObject();
      const tied = ties.has(data.flags?.dnd5e?.dependentOn);
      if ( !tied && fromTheForm(data, chain) ) continue;
      asHers(data, chain, original.uuid);
      if ( tied ) for ( const path of ["origin", "flags.dnd5e.dependentOn", "system.origin"] ) hersAt(data, path, chain, original.uuid, held);
      gained.push(data);
    } catch (err) {
      unread.push({ name: effect?.name, err });
    }
  }
  return { gained, unread };
}

/**
 * A value in a form that reads the same whatever order its keys were written in, for `sameData`.
 * @param {unknown} value
 * @returns {unknown}
 */
function canonical(value) {
  if ( Array.isArray(value) ) return value.map(canonical);
  if ( value && (typeof value === "object") ) {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}

/**
 * Do two fields of an effect's data hold the same, key order aside?
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
function sameData(a, b) {
  return JSON.stringify(canonical(a ?? null)) === JSON.stringify(canonical(b ?? null));
}

/**
 * Her own effects the form carried that were changed on it, since module 0.58.0, as the writes that
 * bring them back as the form left them: for each effect the record's `changed` names that both the
 * form and she still hold, each top-level field it notes true (never `_id` or `_stats`), as the form's
 * copy has it, any reference to the form or an earlier form of its chain written as her own
 * (`asHers`, `hersIn`), and only those that differ from hers. None for a record without `changed`.
 * Each is read on its own: one that can't be read is named in `unread` with what it threw, as
 * `gainedOf` does.
 * @param {Actor} form
 * @param {object|null} record     The form's record.
 * @param {string[]} chain         The form's id, and each earlier form's of its chain.
 * @param {Actor} original         The druid.
 * @returns {{changed: {_id: string, name: string, changes: object}[], unread: {name: string, err: unknown}[]}}
 */
export function changedInForm(form, record, chain, original) {
  const changed = [];
  const unread = [];
  const noted = record?.changed;
  if ( !noted || (typeof noted !== "object") ) return { changed, unread };
  const held = heldOf(original);
  for ( const [id, fields] of Object.entries(noted) ) {
    const its = form?.effects?.get?.(id);
    const hers = original?.effects?.get?.(id);
    if ( !its || !hers || !fields || (typeof fields !== "object") ) continue;
    try {
      const data = asHers(its.toObject(), chain, original.uuid);
      const mine = hers.toObject();
      const changes = {};
      for ( const key of Object.keys(fields).filter(each => fields[each] === true) ) {
        if ( ["_id", "_stats"].includes(key) || !(key in data) ) continue;
        const value = hersIn(data[key], chain, original.uuid, held);
        if ( !sameData(value, mine[key]) ) changes[key] = value;
      }
      if ( Object.keys(changes).length ) changed.push({ _id: id, name: hers.name, changes });
    } catch (err) {
      unread.push({ name: its?.name, err });
    }
  }
  return { changed, unread };
}

/**
 * What to write of a document a concentration begun in form keeps up, since module 0.58.0, to tie
 * it to the druid's own copy, as flat paths, and what puts it back: `flags.dnd5e.dependentOn` her
 * copy; `origin` and dnd5e 6's `system.origin.effect` her copy where they are the form's, and dnd5e
 * 6's `system.origin.item` and `.activity`, and any other `origin` or `system.origin.effect` naming
 * something of the form's she holds (the spell, its activity), through `hersIn`, as `gainedOf` writes
 * the effects carried; each only where that changes it. `undo` holds each path's value before.
 * @param {object} data           The document's source data.
 * @param {string} key            The uuid of the form's copy it depends on.
 * @param {string} to             The uuid of hers.
 * @param {string[]} chain        The form's id, and each earlier form's of its chain.
 * @param {string} uuid           The druid's own.
 * @param {Set<string>} held      `heldOf`'s.
 * @returns {{changes: object, undo: object}}
 */
export function dependentChanges(data, key, to, chain, uuid, held) {
  const changes = {};
  const undo = {};
  const write = (path, value) => {
    const was = foundry.utils.getProperty(data, path);
    if ( value === was ) return;
    changes[path] = value;
    undo[path] = was ?? null;
  };
  write("flags.dnd5e.dependentOn", to);
  for ( const path of ["origin", "system.origin.effect", "system.origin.item", "system.origin.activity"] ) {
    const was = foundry.utils.getProperty(data ?? {}, path);
    if ( typeof was === "string" ) write(path, (was === key) ? to : hersIn(was, chain, uuid, held));
  }
  return { changes, undo };
}

/**
 * The ids of an actor's own effects whose duration has run out: a form's, as Wild Shape ends, and
 * the druid's, as a form is made of her, so that one already run out by then is never read as run
 * out in form. One whose duration can't be read is taken as not run out, so nothing is taken off
 * the druid for it.
 * @param {Actor} actor
 * @returns {string[]}
 */
export function expiredOf(actor) {
  return Array.from(actor?.effects ?? []).filter(effect => {
    try {
      return hasExpired(effect);
    } catch {
      return false;
    }
  }).map(effect => effect.id);
}

/**
 * The concentration an effect's data is tied to, if it names one: `flags.dnd5e.dependentOn` where it
 * is an actor's own effect, `…Actor.<id>.ActiveEffect.<id>`, as a caster's concentration is. Never
 * an item's effect, which dnd5e 5 also names there for an effect applied with no concentration: a
 * potion used up must not cost its effect.
 * @param {object} data   An effect's source data.
 * @returns {string|null}
 */
export function tieOf(data) {
  const dependentOn = data?.flags?.dnd5e?.dependentOn;
  return ((typeof dependentOn === "string") && /(^|\.)Actor\.[^.]+\.ActiveEffect\.[^.]+$/.test(dependentOn)) ? dependentOn : null;
}

/**
 * What to write of an effect's time so that it is as it was sent: of its `start` and its `duration`,
 * each value sent that the one stored differs from; nothing where none does.
 * @param {object|null|undefined} stored   The effect's source data as it is kept.
 * @param {object} sent                    The data it was created from.
 * @returns {{start?: object, duration?: object}}
 */
export function timingChanges(stored, sent) {
  const same = (a, b) => ((a ?? null) === (b ?? null)) || (JSON.stringify(a ?? null) === JSON.stringify(b ?? null));
  const changes = {};
  for ( const field of ["start", "duration"] ) {
    const want = sent?.[field];
    if ( !want || (typeof want !== "object") ) continue;
    const differing = Object.entries(want).filter(([key, value]) => !same(value, stored?.[field]?.[key]));
    if ( differing.length ) changes[field] = Object.fromEntries(differing);
  }
  return changes;
}
