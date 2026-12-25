import { MOST_COMPANIONS, MOST_COMPANIONS_EACH } from "./constants.mjs";
import { activeForm, campaignActors, characterPlayers, transformed } from "./characters.mjs";
import { wildShapeReader } from "./wild-shape.mjs";

/**
 * A campaign's characters' companions, since 0.36.0: the creatures each summoned in Foundry, whose
 * tokens are on the active scene, and the NPCs its players own there by name (round 0.36.0 §2.1), its
 * players since 0.45.0 those who own it by name, else those it's assigned to (`characterPlayers`).
 * Since 0.51.0, for an app that reads them there (`"companions": 3`), on every scene, each saying
 * whether it's away, on another scene than the active one. Since 0.54.0, to an app that answers
 * `companions` 4, the Gamemaster's constant companions too (`constantCopies`), each listed with a
 * token or without, last among its character's.
 * dnd5e has no companion, familiar or sidekick type; it marks a summoned creature with the item
 * that summoned it, `flags.dnd5e.summon.origin`, which this reads itself, as dnd5e's own registry
 * misses linked summons and fills lazily, per client.
 *
 * A creature is read as its live actor: a token's synthetic actor for an unlinked token, whose
 * flags, hit points and ownership are its delta's over its base's, and the world actor otherwise.
 * Nothing ever reads the base actor of a token's creature. Not "companions.mjs", which is the
 * author's other Foundry modules.
 *
 * It keeps, too, the format each campaign's app reads companions in, as its latest answer said it,
 * which creature-sync.mjs reads to send them: here, beside the rule of what's listed, so that the
 * rule can follow it.
 */

/**
 * The longest name a companion is listed by, and the longest portrait path, in characters.
 * @type {number}
 */
const LONGEST_NAME = 200;
const LONGEST_IMG = 2_000;

/**
 * The campaigns whose app's latest answer said it reads companions, `features.companions` 1 or more,
 * and the format it said, 2 or more since 0.41.0 for one that reads what the game asks of them.
 * @type {Map<string, number>}
 */
const readers = new Map();

/**
 * The format from which an app reads companions on every scene, each with `away`: since 0.51.0.
 * @type {number}
 */
const AWAY_FORMAT = 3;

/**
 * The format from which an app reads the Gamemaster's constant companions: since 0.54.0.
 * @type {number}
 */
const CONSTANT_FORMAT = 4;

/**
 * A companion as a campaign lists it, without its sheet, which follows to an app that reads them.
 * @typedef {object} CompanionEntry
 * @property {string} key             Its actor's id, or for a token's creature `<sceneId>-<tokenId>`.
 * @property {string[]} of            The campaign characters it's a companion of, by actor id.
 * @property {"owned"|"summoned"|"constant"} kind
 * @property {string} actorId         Its world actor's id; for a token's creature, its base actor's.
 * @property {string|null} tokenId    A token's creature only.
 * @property {string|null} sceneId    A token's creature only.
 * @property {string} uuid            Its live actor's uuid.
 * @property {string} name            The token's name for a token's creature, else the actor's.
 * @property {string|null} img        Its live actor's portrait, where it has one short enough.
 * @property {{itemId: string, item: string, activityId: string|null}|null} summon
 *                                    For a summoned one: the item that summoned it, and its activity.
 * @property {boolean} [away]         Since 0.51.0, to an app that reads companions on every scene
 *                                    only: none of its tokens is on the active scene, and one is on another.
 * @property {boolean} [placed]       Since 0.54.0, a constant companion's only, last: a token of it is
 *                                    on a scene.
 */

/* -------------------------------------------- */
/*  The listener's format                       */
/* -------------------------------------------- */

/**
 * Note the format a campaign's app reads companions in, from what it said in answer to its hello or
 * heartbeat: `features.companions`, an integer, 1 or more; none where it said anything else, or
 * nothing. The one writer of the formats.
 * @param {string} campaignId
 * @param {object|null} features
 * @returns {number}   The format it read them in before, 0 for none.
 */
export function noteCompanionFormat(campaignId, features) {
  const was = readers.get(campaignId) ?? 0;
  const format = features?.companions;
  if ( Number.isInteger(format) && (format >= 1) ) readers.set(campaignId, format);
  else readers.delete(campaignId);
  return was;
}

/**
 * The format a campaign's app reads companions in, as its latest answer said: 0 for none.
 * @param {string} campaignId
 * @returns {number}
 */
export function companionFormat(campaignId) {
  return readers.get(campaignId) ?? 0;
}

/**
 * Does a campaign's app read its companions on every scene, each with `away`, since 0.51.0: its
 * latest answer said `companions` 3 or more?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function awayReader(campaignId) {
  return companionFormat(campaignId) >= AWAY_FORMAT;
}

/**
 * Does a campaign's app read the Gamemaster's constant companions, since 0.54.0: its latest answer
 * said `companions` 4 or more?
 * @param {string} campaignId
 * @returns {boolean}
 */
export function constantReader(campaignId) {
  return companionFormat(campaignId) >= CONSTANT_FORMAT;
}

/* -------------------------------------------- */
/*  The list                                    */
/* -------------------------------------------- */

/**
 * The key a creature is listed by: its actor's id, or a token's `<sceneId>-<tokenId>` (round 0.36.0 §2.2).
 * A hyphen never occurs in Foundry's ids, so the key is a plain path segment that names one token.
 * @param {TokenDocument|Actor|null|undefined} tokenOrActor   A token, or an actor, a token's own among them.
 * @returns {string|null}
 */
export function creatureKey(tokenOrActor) {
  const token = (tokenOrActor?.documentName === "Token") ? tokenOrActor
    : (tokenOrActor?.isToken ? tokenOrActor.token : null);
  if ( token && !token.actorLink ) {
    const sceneId = token.parent?.id;
    return (sceneId && token.id) ? `${sceneId}-${token.id}` : null;
  }
  return (token ? token.actorId : tokenOrActor?.id) ?? null;
}

/**
 * The id a companion's prompts name it by, since 0.41.0: its token's for a token's creature, else its
 * world actor's, a plain id, where its key may hold a "-" that a prompt's id can't (round 0.41.0 §3.2).
 * Two wolves of one Wolf share their actor's id, never their tokens'.
 * @param {CompanionEntry} entry
 * @returns {string}
 */
export function companionPart(entry) {
  return entry.tokenId ?? entry.actorId;
}

/**
 * The copies of a campaign's constant companions now, since 0.54.0, by the NPC marked: what each is
 * listed as and acts on. Read from the campaign given, as saved or as being edited in Manage
 * Campaigns. A mark counts while its NPC is a world actor of type `npc`, not transformed and not a
 * campaign character, for those of its characters still in the campaign, in the campaign's order.
 *
 * Its copy is one of its tokens, hidden or not, of the marked actor or of dnd5e's copy of it (a world
 * actor flagged `isAutoImported`, or the older `summonedCopy`, whose `_stats.duplicateSource` is the
 * marked actor's uuid or whose `_stats.compendiumSource` is the marked actor's own): the active
 * scene's first, then each scene's in Foundry's order, each scene's tokens in order (since 0.62.0,
 * in the order below). A token whose creature is a summon counts only where one of its characters,
 * or her form, summoned it. A token of no such actor is passed over by its actor's id alone, its
 * creature never made up. With no token, its copy is dnd5e's linked copy of it kept for a summon by
 * one of its characters, where there is one (dnd5e's `fetchExisting` makes one of a linked world
 * actor, and `getTokenData` writes the summon's flags and bonuses onto it, which it keeps between
 * summons, with its hit points and uses); else the marked actor.
 *
 * Each copy is one mark's only, as the Gamemaster may mark both an NPC and dnd5e's copy of it: a
 * token goes to the mark of its own actor first, then to the first in the campaign's order it counts
 * for, and the others go on to their next token, a linked one never to a second linked token of the
 * same actor, which is the same creature. Before any, a marked actor whose tokens may be another
 * mark's too, as dnd5e's copy of a marked NPC's may, takes its own linked token, wherever it is: that
 * is its world actor, then never the other mark's while its own takes an unlinked token of it. With
 * no token, a linked copy marked itself is left to its own mark, and one whose linked token is
 * another mark's copy to that one; a mark left with its own actor alone, while a linked token of that
 * is another mark's copy, is left out while it is.
 *
 * Since 0.62.0 an unlinked token whose own delta gives Owner to a user, not a Gamemaster, who plays
 * none of a mark's characters, as one the Gamemaster gave another player on the token, is tried for
 * that mark only after every token of it not so given. Among those and among the rest, its tokens
 * go in one order: one not summoned among several at once (`manyAtOnce`) before one that is; then
 * the active scene's, then each scene's in Foundry's order; within a scene, one in view before a
 * hidden one, then the scene's tokens from its last, the newest placed first where Foundry holds
 * them in the order placed. The order reads a token's `hidden`, its delta's summon flag and its
 * world actor's, never its creature. And each copy says its `lineage`: the world actors its tokens
 * may be of, by id, the marked actor and dnd5e's copies of it, whose other tokens `companionsOf`
 * folds into it.
 *
 * Since 0.63.0 each says its `kin` too: the world actors in no mark's lineage that are the same NPC
 * by dnd5e's copy read from its other end (`isKin`), as where the copy is marked and not the NPC it
 * was made from. A token of its kin is tried for its copy in the same order, but counts only where
 * the creature is its characters' alone (`isTheirsAlone`), read of its live actor, which is made up
 * only where its token or its world actor could make it a companion (`mayBeCompanion`). With no
 * token its copy is never one of its kin. And `players`, its characters', by user id.
 *
 * A mark has no kin where the marked actor has a tab for itself, which one of its kin as its copy
 * would take, the constant one being listed by its id: one that's no summon's, as a Duplicate, and
 * another player's too, on their character's row; one summoned among several at once; or a summon
 * by none of its characters, nor her form, as another character's, or a druid's once the form it
 * was made in ends, whose own linked token never counts. Nor has it where one of its lineage may be
 * made from one of dnd5e's copies (`mayBeCopyOfCopy`), the marked one or another: that may be a
 * pet, or another item's summon, whose tab one of its kin would take.
 *
 * Two items are two summons, so each says which summon it for its characters (`summonKey`): its
 * `lineageItems`, those still there that summon its lineage, on a scene or kept for a summon, those
 * gone, as a one-use item is, whose summon of its lineage still stands on a scene, and one nobody
 * can name, null, while one of dnd5e's copies in its lineage names none, as one whose placement was
 * skipped; and its `kinItems`, those that summoned what stands of its kin and may be its copy, all
 * still there. One gone that the marked one's own origin names is none of the first: granted again,
 * what it summons is its copy. Where there's any of the first, a summon of its kin is another
 * creature, never its copy, by the same item too, as one profile may name the marked one and
 * another the NPC; but not where that's its `ownItem`, the one dnd5e's marked copy was made for,
 * still there, as its copy on a form summons the marked one again. Where there are two or more of
 * the second, nothing says which one's summon it is: the first in the order above is its copy, and
 * `companionsOf` lists the others as their own.
 * @param {Campaign} campaign
 * @returns {Map<string, {marked: Actor, characters: Actor[], players: Set<string>,
 *   token: TokenDocument|null, actor: Actor, lineage: Set<string>, kin: Set<string>,
 *   ownItem: string|null, lineageItems: Set<string|null>, kinItems: Set<string>}>}
 */
export function constantCopies(campaign) {
  const copies = new Map();
  const marks = Array.isArray(campaign.constantCompanions) ? campaign.constantCompanions : [];
  if ( !marks.length ) return copies;
  const characters = campaignActors(campaign);
  const forms = new Map(characters.map(character => [character.id, activeForm(character)?.id ?? null]));

  // The marks that count, by the NPC marked, each with its characters in the campaign's order.
  const chosen = new Map();
  for ( const { actorId, characterId } of marks ) {
    const marked = game.actors.get(actorId);
    if ( !marked || (marked.type !== "npc") || transformed(marked) || campaign.characters.has(marked.id) ) continue;
    if ( !chosen.has(marked.id) ) chosen.set(marked.id, new Set());
    chosen.get(marked.id).add(characterId);
  }
  for ( const [markedId, ids] of chosen ) {
    const theirs = characters.filter(character => ids.has(character.id));
    if ( !theirs.length ) continue;
    const players = new Set(theirs.flatMap(character => characterPlayers(character).map(user => user.id)));
    copies.set(markedId, {
      marked: game.actors.get(markedId), characters: theirs, players, token: null, actor: null,
      lineage: new Set(), kin: new Set(), ownItem: null, lineageItems: new Set(), kinItems: new Set()
    });
  }
  if ( !copies.size ) return copies;

  // The world actors a mark's tokens may be of, in one pass: each marked actor and dnd5e's copies of
  // it; and its linked copies kept for a summon, should no token be placed.
  const bases = new Map();
  const linkedCopies = new Map();
  const base = (id, markedId) => {
    if ( !bases.has(id) ) bases.set(id, []);
    bases.get(id).push(markedId);
  };
  for ( const actor of game.actors.filter(each => copies.has(each.id) || isCopy(each)) ) {
    if ( copies.has(actor.id) ) base(actor.id, actor.id);
    if ( !isCopy(actor) ) continue;
    const stats = actor._stats ?? {};
    for ( const [markedId, { marked }] of copies ) {
      if ( actor.id === markedId ) continue;
      const source = marked._stats?.compendiumSource;
      const duplicate = Boolean(stats.duplicateSource) && (stats.duplicateSource === marked.uuid);
      if ( !duplicate && !(source && (stats.compendiumSource === source)) ) continue;
      base(actor.id, markedId);
      if ( duplicate && (actor.prototypeToken?.actorLink === true) ) {
        if ( !linkedCopies.has(markedId) ) linkedCopies.set(markedId, []);
        linkedCopies.get(markedId).push(actor);
      }
    }
  }
  // Since 0.62.0 each mark's lineage, every world actor whose tokens may be its.
  for ( const [id, markedIds] of bases ) for ( const markedId of markedIds ) copies.get(markedId).lineage.add(id);
  // Since 0.63.0 each mark's kin, every other world actor that is the same NPC by dnd5e's copy;
  // none where the marked one has a tab for itself that one of its kin as its copy would take:
  // another player's too, on their character's row; one of several summoned at once; or a summon of
  // none of its characters. Nor where one of its lineage may be made from one of dnd5e's copies,
  // and so be a creature of its own.
  const relatives = new Map();
  const origin = source => foundry.utils.getProperty(source, "flags.dnd5e.summon.origin");
  // By its summon's origin, may a creature be these characters': no summon, or one of theirs?
  const mayBeTheirs = (summon, theirs) => (typeof summon !== "string") || Boolean(summonerOf(summon, theirs, forms));
  const withKin = Array.from(copies).filter(([, { marked, characters: theirs, players, lineage }]) =>
    mayBeTheirs(origin(marked), theirs)
    && !Array.from(lineage).some(id => mayBeCopyOfCopy(game.actors.get(id)))
    && (ownable(marked) ? !givenOthers(marked.ownership, players)
      : !manyAtOnce(foundry.utils.getProperty(marked, "flags.dnd5e.summon"))));
  const others = game.actors.filter(each => (each.type === "npc") && !bases.has(each.id) && !campaign.characters.has(each.id));
  for ( const actor of others ) {
    const markedIds = withKin.filter(([, { marked }]) => isKin(marked, actor)).map(([markedId]) => markedId);
    if ( markedIds.length ) relatives.set(actor.id, markedIds);
    for ( const markedId of markedIds ) copies.get(markedId).kin.add(actor.id);
  }

  // Its token, the first that passes in the order below, since 0.62.0, another player's passed by
  // until a second pass (before, the active scene's first): each token one mark's, its own actor's
  // mark first (`bases` lists it first), then the first in the campaign's order it counts for.
  const active = game.scenes?.active ?? null;
  const scenes = [active, ...Array.from(game.scenes ?? []).filter(scene => scene !== active)].filter(Boolean);
  // Since 0.62.0 the tokens of the marks' actors, from every scene, in one order: one not summoned
  // among several at once before one that is; then the active scene's, then each scene's in
  // Foundry's order; within a scene, one in view before a hidden one, then the scene's tokens from
  // its last, the newest placed first where Foundry holds them in the order placed. Read from each
  // token's `hidden`, its delta's summon flag and its world actor's, as `claim` reads them, its
  // creature never made up; the sort keeps that order within each rank.
  const summonFlag = token => {
    const own = token.actorLink ? null : foundry.utils.getProperty(token.delta, "flags.dnd5e.summon");
    return ((own?.origin ?? null) !== null) ? own : foundry.utils.getProperty(game.actors.get(token.actorId), "flags.dnd5e.summon");
  };
  const owner = CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  const playerIds = Array.from(new Set(Array.from(copies.values()).flatMap(({ players }) => Array.from(players))));
  const mayBe = token => bases.has(token.actorId)
    || (relatives.has(token.actorId) && mayBeCompanion(token, game.actors.get(token.actorId), playerIds, owner));
  const candidates = scenes.flatMap((scene, at) => Array.from(scene.tokens ?? []).reverse()
    .filter(mayBe)
    .map(token => ({ token, at, several: Number(manyAtOnce(summonFlag(token))), hidden: Number(token.hidden === true) })));
  candidates.sort((a, b) => (a.several - b.several) || (a.at - b.at) || (a.hidden - b.hidden));
  // Since 0.62.0, an unlinked token whose own delta gives Owner to a user, not a Gamemaster, who
  // plays none of a mark's characters, as one the Gamemaster gave another player on the token, is
  // tried for that mark only after every token of it not so given, in the second pass below. Its
  // world actor's owners never count, being the same for every unlinked token of it.
  const isOthers = (token, markedId) => !token.actorLink && givenOthers(token.delta?.ownership, copies.get(markedId).players);
  // A token whose creature is a summon counts only where one of the mark's characters summoned it;
  // since 0.63.0 one of its kin's, only where the creature is its characters' alone.
  const counts = (token, copy) => {
    const summon = (token.actorLink ? null : origin(token.delta)) ?? origin(game.actors.get(token.actorId));
    if ( relatives.has(token.actorId) ) return isTheirsAlone(token.actor, summonerOf(summon, characters, forms), copy);
    return mayBeTheirs(summon, copy.characters);
  };
  // Since 0.63.0 the items that summon it for its characters: the marked one's own, there or gone;
  // its lineage's, by its world actors' flags where the item is still there, and by its tokens'
  // though it's gone, unless the marked one's own origin names it, and null for any of dnd5e's
  // copies there that names none, which may be any item's; then its kin's, by those of its tokens
  // that count.
  for ( const copy of copies.values() ) {
    const tokensOf = ids => candidates.map(({ token }) => token).filter(token => ids.has(token.actorId));
    const itemOf = flag => summonKey(flag, summonerOf(flag?.origin, copy.characters, forms));
    const itemsOf = flags => new Set(flags.map(itemOf).filter(Boolean));
    const ownFlag = id => foundry.utils.getProperty(game.actors.get(id), "flags.dnd5e.summon");
    copy.ownItem = itemOf(ownFlag(copy.marked.id));
    copy.lineageItems = itemsOf([
      ...Array.from(copy.lineage, ownFlag).filter(summoningItem),
      ...tokensOf(copy.lineage).map(summonFlag).filter(flag => flag?.origin !== origin(copy.marked))
    ]);
    if ( Array.from(copy.lineage).some(id => isCopy(game.actors.get(id)) && !ownFlag(id)) ) copy.lineageItems.add(null);
    copy.kinItems = itemsOf(tokensOf(copy.kin).filter(token => counts(token, copy)).map(summonFlag));
  }
  const taken = new Set();
  const used = new Set();
  const claim = (token, markedIds, othersToo) => {
    // A linked token is its world actor: once one is a mark's copy, its others are that one too.
    if ( used.has(token) || (token.actorLink && taken.has(token.actorId)) ) return;
    const waiting = markedIds.filter(markedId => !copies.get(markedId).token && (othersToo || !isOthers(token, markedId)));
    if ( !waiting.length ) return;
    const markedId = waiting.find(id => counts(token, copies.get(id)));
    if ( !markedId ) return;
    const actor = token.actor;
    if ( !actor || (actor.type !== "npc") || transformed(actor) ) return;
    Object.assign(copies.get(markedId), { token, actor });
    used.add(token);
    if ( token.actorLink ) taken.add(token.actorId);
  };
  // First, a marked actor whose tokens may be another mark's too, as dnd5e's copy of a marked NPC's
  // may, takes its own linked token, wherever it is: that is its world actor, then never the other
  // mark's while its own takes an unlinked token of it. Any other mark, the active scene's first:
  // since 0.62.0 in two passes, the first passing another player's token by, the second taking it,
  // each, as the first, in the order above.
  const shared = id => copies.has(id) && (bases.get(id).length > 1);
  for ( const { token } of candidates ) if ( token.actorLink && shared(token.actorId) ) claim(token, [token.actorId], true);
  for ( const othersToo of [false, true] ) {
    for ( const { token } of candidates ) claim(token, bases.get(token.actorId) ?? relatives.get(token.actorId), othersToo);
  }

  // With no token, dnd5e's linked copy kept for a summon by one of its characters, else the NPC
  // marked, neither another mark's.
  for ( const [markedId, copy] of copies ) {
    if ( copy.token ) continue;
    const kept = (linkedCopies.get(markedId) ?? []).filter(actor => !copies.has(actor.id) && !taken.has(actor.id));
    const by = character => kept.find(actor => summonerOf(origin(actor), [character], forms) === character);
    copy.actor = copy.characters.map(by).find(Boolean) ?? copy.marked;
    if ( taken.has(copy.actor.id) ) copies.delete(markedId);
  }
  return copies;
}

/**
 * A campaign's characters' companions now, by round 0.36.0 §2.1: each listed entry and its live
 * actor, in the list's order, at most MOST_COMPANIONS.
 *
 * Each character's are its owned ones first, then its summoned ones, each by name, then key, at
 * most MOST_COMPANIONS_EACH; the campaign's are its characters' in the order the Gamemaster listed
 * them, one of several characters' listed once, at the first, naming each it's a companion of. A
 * token is looked at once, summoned before owned, and is skipped by what its source says before its
 * actor is read, which makes up a delta Foundry keeps unread until then.
 *
 * Since 0.51.0, `everywhere`, as for an app that reads them there: the tokens of every scene, each
 * entry ending with `away`, and both cuts keeping those not away first, in the list's order. An
 * unlinked token there is skipped before its actor is made up where neither its delta nor its base
 * actor could make it one, a summon or owned by one of the campaign's players by id
 * (`mayBeCompanion`), so that the NPCs of old maps cost nothing more than a look. Otherwise today's
 * list, of the active scene's tokens, byte for byte.
 *
 * Since 0.54.0, `constant`, as for an app that answers 4: the Gamemaster's constant companions,
 * keyed by the NPC marked and named and pictured by it, found before the scenes' tokens, each its
 * characters' and those whose players own its copy; its copy's token isn't looked at again, nor,
 * where it's linked, any other token of its actor, which is the same creature. Each character's
 * come last, after its summoned ones, and both cuts keep them first. Each entry of one ends with
 * `placed`. Since 0.62.0 it is one creature, listed once: no other token of its lineage, nor a
 * linked world actor of it, is listed for the characters it's marked for, wherever it is; one that
 * is also another character's, a summon of hers or a token her player owns, is listed for her
 * alone; and one summoned among several at once (`manyAtOnce`) is listed as its summoner's own, as
 * before. Since 0.63.0 the same is so of its kin, but one that can't be its copy (`isTheirsAlone`)
 * may be another creature, as a one-use item's summon beside the constant one, or an NPC given to a
 * spectator too, and so may each summon of its kin where two items or more, all still there, have
 * summoned it: where no other character has it, it's listed as before, rather than folded off every
 * row. Without `constant` nothing is folded.
 * @param {Campaign} campaign
 * @param {object} [options]
 * @param {boolean} [options.everywhere]   Every scene, each with `away`: as the campaign's app reads them.
 * @param {boolean} [options.constant]     The constant companions too: as the campaign's app reads them.
 * @returns {{entry: CompanionEntry, actor: Actor}[]}
 */
export function companionsOf(campaign, { everywhere=awayReader(campaign.id), constant=everywhere && constantReader(campaign.id) }={}) {
  const characters = campaignActors(campaign);
  if ( !characters.length ) return [];
  const owner = CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  const players = characters.map(character => ({ character, users: characterPlayers(character) }));
  const playerIds = Array.from(new Set(players.flatMap(({ users }) => users.map(user => user.id))));
  // The characters whose players own a live actor in Foundry by name, never through its default.
  const ownersOf = actor => players
    .filter(({ users }) => users.some(user => actor.ownership?.[user.id] === owner))
    .map(({ character }) => character);
  // The campaign character whose item summoned a live actor, if one did. Since 0.40.0 one summoned
  // by her form's copy of the item, while she's shaped, is hers too, while the form exists.
  const forms = new Map(characters.map(character => [character.id, activeForm(character)?.id ?? null]));
  const found = new Map();
  const note = (key, kind, actor, token, of, { marked=null, placedOn=null }={}) => {
    if ( !key || found.has(key) || !of.length ) return;
    found.set(key, { key, kind, actor, token, of, marked, placedOn });
  };

  // Since 0.54.0 the constant companions, first, so that nothing else takes their copies: each
  // claimed by its creature's key, a linked token's by its actor's id, as all its tokens are it.
  // Since 0.62.0, by each world actor of a constant companion's lineage, and since 0.63.0 of its
  // kin, the characters it's marked for, never its `of`, which adds those whose players own it: any
  // other token of that actor is it for them, and isn't listed again for them.
  const claimed = new Set();
  const folded = new Map();
  const kin = new Map();
  if ( constant ) {
    for ( const [markedId, copy] of constantCopies(campaign) ) {
      const owners = ownable(copy.actor) ? ownersOf(copy.actor) : [];
      const of = characters.filter(character => copy.characters.includes(character) || owners.includes(character));
      const token = (copy.token && !copy.token.actorLink) ? copy.token : null;
      note(markedId, "constant", copy.actor, token, of, { marked: copy.marked, placedOn: copy.token?.parent ?? null });
      if ( copy.token ) claimed.add(creatureKey(copy.token));
      for ( const id of copy.kin ) kin.set(id, [...(kin.get(id) ?? []), copy]);
      for ( const id of [...copy.lineage, ...copy.kin] ) {
        if ( !folded.has(id) ) folded.set(id, new Set());
        for ( const character of copy.characters ) folded.get(id).add(character);
      }
    }
  }
  // The characters given, but those a constant companion the live actor is, is marked for; and since
  // 0.63.0, where that leaves none, all of them for one of its kin that can't be its copy, or that's
  // one of two items' summons or more.
  const rest = (actor, of, summoner=null) => {
    const others = of.filter(character => !folded.get(actor.id)?.has(character));
    const copies = kin.get(actor.id);
    const isIt = copy => isTheirsAlone(actor, summoner, copy) && !(summoner && (copy.kinItems.size > 1));
    return (others.length || !copies || copies.some(isIt)) ? others : of;
  };

  // The active scene's tokens, or since 0.51.0 every scene's: summoned ones of every kind, and owned
  // unlinked ones; and, on every scene, where each linked actor's tokens are, hidden or not.
  const active = game.scenes?.active ?? null;
  const scenes = everywhere ? Array.from(game.scenes ?? []) : [active].filter(Boolean);
  const places = new Map();
  for ( const scene of scenes ) {
    const here = Boolean(active) && (scene.id === active.id);
    for ( const token of scene.tokens ?? [] ) {
      if ( everywhere && token.actorLink ) {
        const place = places.get(token.actorId) ?? { here: false, elsewhere: false };
        if ( here ) place.here = true;
        else place.elsewhere = true;
        places.set(token.actorId, place);
      }
      if ( claimed.has(creatureKey(token)) ) continue;
      if ( token.hidden ) continue;
      const base = game.actors.get(token.actorId);
      if ( base?.type !== "npc" ) continue;
      if ( everywhere && !token.actorLink && !mayBeCompanion(token, base, playerIds, owner) ) continue;
      const actor = token.actor;
      // A transformed actor is never one: dnd5e copies its original's type, ownership and flags onto it.
      if ( !actor || (actor.type !== "npc") || transformed(actor) || campaign.characters.has(actor.id) ) continue;
      const key = creatureKey(token);
      const summoner = summonerOf(foundry.utils.getProperty(actor, "flags.dnd5e.summon.origin"), characters, forms);
      if ( summoner ) {
        // Since 0.62.0 one summoned among several at once stays its summoner's own, never folded.
        const several = folded.has(token.actorId) && manyAtOnce(foundry.utils.getProperty(actor, "flags.dnd5e.summon"));
        note(key, "summoned", actor, token.actorLink ? null : token, several ? [summoner] : rest(actor, [summoner], summoner));
        continue;
      }
      if ( token.actorLink || !ownable(actor) ) continue;
      note(key, "owned", actor, token, rest(actor, ownersOf(actor)));
    }
  }

  // The world's linked NPCs its players own, wherever their tokens are.
  const linked = game.actors.filter(actor => (actor.type === "npc") && (actor.prototypeToken?.actorLink === true));
  for ( const actor of linked ) {
    if ( claimed.has(actor.id) || campaign.characters.has(actor.id) || transformed(actor) || !ownable(actor) ) continue;
    note(actor.id, "owned", actor, null, rest(actor, ownersOf(actor)));
  }

  // Since 0.51.0, where each is: a token's creature by its token's scene, a world actor's by its
  // tokens', away where none is on the active scene and one is on another. None is with no scene active.
  // Since 0.54.0 a constant companion's by its copy's token alone, if it has one, and whether it does.
  for ( const each of found.values() ) {
    if ( each.kind === "constant" ) {
      each.away = everywhere && Boolean(active) && Boolean(each.placedOn) && (each.placedOn.id !== active.id);
      each.placed = Boolean(each.placedOn);
      continue;
    }
    const place = each.token ? null : places.get(each.actor.id);
    each.away = everywhere && Boolean(active)
      && (each.token ? (each.token.parent?.id !== active.id) : Boolean(place?.elsewhere && !place.here));
  }

  // Each character's, capped, then the campaign's, in its characters' order.
  const byName = (a, b) => (a.name.localeCompare(b.name, game.i18n.lang) || a.key.localeCompare(b.key));
  const listed = new Map();
  for ( const character of characters ) {
    const own = Array.from(found.values()).filter(each => each.of.includes(character))
      .map(each => ({ ...each, name: nameOf(each.marked ?? each.actor, each.marked ? null : each.token) }));
    const kept = keptFirst([
      ...own.filter(each => each.kind === "owned").sort(byName),
      ...own.filter(each => each.kind === "summoned").sort(byName),
      ...own.filter(each => each.kind === "constant").sort(byName)
    ], MOST_COMPANIONS_EACH);
    for ( const each of kept ) {
      const entry = listed.get(each.key);
      if ( entry ) entry.of.push(character.id);
      else listed.set(each.key, { ...each, of: [character.id], summoner: (each.kind === "summoned") ? character : null });
    }
  }
  return keptFirst(Array.from(listed.values()), MOST_COMPANIONS).map(each => ({
    entry: entryOf(each, everywhere),
    actor: each.actor
  }));
}

/**
 * A campaign's list of companions, as the hello and `companions.listed` send it.
 * @param {Campaign} campaign
 * @param {object} [options]   As `companionsOf`'s.
 * @returns {CompanionEntry[]}
 */
export function companionList(campaign, options) {
  return companionsOf(campaign, options).map(({ entry }) => entry);
}

/**
 * The companion of a campaign character by its key, now, within the capped list; null where it
 * isn't one now: read by §2.1's rule as it is this moment, never by what was last sent, so that a
 * token hidden or deleted a moment ago is no one's companion at once.
 * @param {Campaign} campaign
 * @param {string} key
 * @param {string} characterId
 * @returns {{entry: CompanionEntry, actor: Actor}|null}
 */
function findCompanion(campaign, key, characterId) {
  if ( typeof key !== "string" ) return null;
  return companionsOf(campaign).find(({ entry }) => (entry.key === key) && entry.of.includes(characterId)) ?? null;
}

/**
 * The companion a live actor is, by its uuid, among the entries given; null for none.
 * @param {CompanionEntry[]} entries
 * @param {Actor|null|undefined} actor
 * @returns {CompanionEntry|null}
 */
export function companionOfActor(entries, actor) {
  const uuid = actor?.uuid;
  if ( !uuid || !Array.isArray(entries) ) return null;
  return entries.find(entry => entry.uuid === uuid) ?? null;
}

/**
 * The key a combatant is listed by, if it's among the entries given: its token's for an unlinked
 * token, else its actor's.
 * @param {CompanionEntry[]} entries
 * @param {Combatant} combatant
 * @returns {string|null}
 */
export function companionKeyOf(entries, combatant) {
  if ( !Array.isArray(entries) || !combatant ) return null;
  const linked = combatant.token?.actorLink ?? true;
  const entry = entries.find(each => (each.tokenId
    ? ((each.tokenId === combatant.tokenId) && (each.sceneId === combatant.sceneId))
    : (linked && (each.actorId === combatant.actorId))));
  return entry?.key ?? null;
}

/**
 * Does a player of one of these characters own this live actor in Foundry, by id, never through
 * `default`? A companion none of their players owns goes without the Gamemaster's secrets. Since
 * 0.45.0 their players are as their companions are found (`characterPlayers`), so a character shared
 * with every player through its default doesn't show another's NPC its secrets.
 * @param {Actor} actor
 * @param {Iterable<string|Actor>} characters   The characters, or their actor ids.
 * @returns {boolean}
 */
export function ownedByPlayers(actor, characters) {
  const owner = CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  return Array.from(characters ?? []).some(each => {
    const character = (typeof each === "string") ? game.actors.get(each) : each;
    return Boolean(character) && characterPlayers(character).some(user => actor?.ownership?.[user.id] === owner);
  });
}

/**
 * The actor a fetched command is made for, and the character whose player makes it: a campaign
 * character's own, or since 0.36.0 one of its companions, named by `of` (round 0.36.0 §4.7). The
 * companion's key is the command's `actorId`, never a campaign character's, so a module before
 * 0.36.0, which ignores `of`, refuses it as unknown rather than making it as the character.
 *
 * Since 0.40.0, for a campaign whose app takes Wild Shape, a character shaped acts as her form, its
 * `form`, whose sheet that app was sent under her id, so its rolls and item ids are the form's; the
 * result is still hers, and queued by her id. Any other app was sent her own sheet, and gets her own.
 * @param {object} command
 * @param {Campaign} campaign
 * @returns {{actor: Actor, character: Actor, companion: CompanionEntry|null, form: Actor|null}|null}
 */
export function commandActor(command, campaign) {
  if ( (command.of === undefined) || (command.of === null) ) {
    const character = game.actors.get(command.actorId);
    if ( !character || !campaign.characters.has(character.id) ) return null;
    const form = wildShapeReader(campaign.id) ? activeForm(character) : null;
    return { actor: form ?? character, character, companion: null, form };
  }
  if ( !campaign.characters.has(command.of) ) return null;
  const character = game.actors.get(command.of);
  if ( !character ) return null;
  const found = findCompanion(campaign, command.actorId, command.of);
  return found ? { actor: found.actor, character, companion: found.entry, form: null } : null;
}

/* -------------------------------------------- */

/**
 * May an unlinked token's creature be a companion, by what its token holds, before its actor is made
 * up, since 0.51.0: a summon by its delta's or its base actor's `flags.dnd5e.summon.origin`, or owned
 * by one of the players given, by id, in its delta's or its base actor's `ownership`. Wider than the
 * rules themselves, which its live actor is then read by, so that it never leaves a companion out.
 * @param {TokenDocument} token
 * @param {Actor} base               Its world actor.
 * @param {string[]} playerIds       The campaign's characters' players, by user id.
 * @param {number} owner             Foundry's Owner level.
 * @returns {boolean}
 */
function mayBeCompanion(token, base, playerIds, owner) {
  const sources = [token.delta, base].filter(Boolean);
  if ( sources.some(source => typeof foundry.utils.getProperty(source, "flags.dnd5e.summon.origin") === "string") ) return true;
  return sources.some(source => playerIds.some(id => source.ownership?.[id] === owner));
}

/**
 * The campaign character, of those given, whose item a summon's origin names, or since 0.40.0 her
 * form's copy of it while she's shaped; null for none, or for no origin.
 * @param {unknown} origin                     A creature's `flags.dnd5e.summon.origin`.
 * @param {Actor[]} characters
 * @param {Map<string, string|null>} forms    Each character's form's id, by her id.
 * @returns {Actor|null}
 */
function summonerOf(origin, characters, forms) {
  if ( typeof origin !== "string" ) return null;
  const by = id => Boolean(id) && origin.startsWith(`Actor.${id}.Item.`);
  return characters.find(character => by(character.id) || by(forms.get(character.id))) ?? null;
}

/**
 * The world actor's item a summon was made by, as its flag's `origin` names it
 * (`Actor.<id>.Item.<id>`); null where it names none, or one since deleted.
 * @param {unknown} flag   A creature's `flags.dnd5e.summon`.
 * @returns {Item|null}
 */
function summoningItem(flag) {
  const origin = (typeof flag?.origin === "string") ? flag.origin : "";
  const [, actorId, itemId] = /^Actor\.([^.]+)\.Item\.([^.]+)$/.exec(origin) ?? [];
  return (itemId && game.actors?.get(actorId)?.items?.get(itemId)) || null;
}

/**
 * Which item's summon a creature is, since 0.63.0, the item still there or gone: its summoner's id
 * and the item's, one for a form's copy of the item, which has its id, and two for two characters'
 * items of one id; null where no character given summoned it.
 * @param {unknown} flag             A creature's `flags.dnd5e.summon`.
 * @param {Actor|null} summoner      The campaign character whose item summoned it, if one did.
 * @returns {string|null}
 */
function summonKey(flag, summoner) {
  return summoner ? `${summoner.id}.${flag.origin.split(".")[3]}` : null;
}

/**
 * Is a world actor dnd5e's own copy of an NPC, made for a summon: flagged `isAutoImported`, or the
 * older `summonedCopy`?
 * @param {Actor} actor
 * @returns {boolean}
 */
function isCopy(actor) {
  return (actor.flags?.dnd5e?.isAutoImported === true) || (actor.flags?.dnd5e?.summonedCopy === true);
}

/**
 * May a world actor be made from one of dnd5e's own copies, since 0.63.0: by Foundry's Duplicate,
 * which keeps that copy's flags, so that nothing says it isn't dnd5e's own, or by dnd5e, for an
 * item whose profile names that copy? So where the actor its `_stats.duplicateSource` names is one,
 * or isn't in the world, as one since deleted, and so can't say whether it was.
 * @param {Actor} actor
 * @returns {boolean}
 */
function mayBeCopyOfCopy(actor) {
  const uuid = actor._stats?.duplicateSource;
  if ( !uuid ) return false;
  const source = game.actors.get(uuid.split(".")[1]);
  return !source || isCopy(source);
}

/**
 * Is a world actor the same NPC as the one marked, by dnd5e's own copy of it, since 0.63.0, where
 * `constantCopies` finds no copy of the marked one? For a summon dnd5e's `Actor5e.fetchExisting`
 * copies a compendium's NPC, whose uuid core keeps as the copy's `_stats.compendiumSource`, or a
 * linked world one, writing its uuid as the copy's `duplicateSource` and its `compendiumSource`: a
 * linked copy for each item that summons it, which its `flags.dnd5e.summon.origin` names. So:
 * - the marked one is dnd5e's copy, and the other the NPC it was made from: the one its
 *   `duplicateSource` names, or, where it names none, the one NPC in the world, but for dnd5e's
 *   copies, that is of its compendium entry and has its name. Of two such nothing says which it is,
 *   and one given a name of its own may be another creature;
 * - or the other is dnd5e's copy, of the NPC the marked one is itself a copy of, where both were
 *   made by one item, a form's copy of it having its id; or where the other's item, which only a
 *   summon's flag names, is there and the marked one's isn't, being gone, as once it's granted
 *   again, or none, as a Duplicate's. Two items both still there are two summons; and one whose
 *   item is gone may be a creature beside the marked one, as dnd5e deletes an item its use destroys
 *   before it places what that summons, or a pack. Whether an item there is the one granted again,
 *   `isTheirsAlone` says of each summon.
 *
 * Foundry's Duplicate is told apart by its name alone, so it needs the other's name still, or the
 * one core gives a Duplicate: named otherwise, it may be a pet made from the NPC, beside whom that
 * NPC is still summoned. dnd5e's own copy is that NPC whatever its player calls it.
 * @param {Actor} marked   Never one made from one of dnd5e's copies (`mayBeCopyOfCopy`).
 * @param {Actor} actor    One of no mark's lineage.
 * @returns {boolean}
 */
function isKin(marked, actor) {
  const { duplicateSource, compendiumSource } = marked._stats ?? {};
  if ( !duplicateSource ) {
    // An import that is itself the one marked is one of those alike, so no other is the only one.
    const alike = each => !isCopy(each) && (each._stats?.compendiumSource === compendiumSource) && (each.name === marked.name);
    return Boolean(compendiumSource) && alike(actor) && (game.actors.filter(alike).length === 1);
  }
  const copy = isCopy(marked);
  if ( copy && (actor.uuid === duplicateSource) ) return true;
  if ( actor._stats?.duplicateSource !== duplicateSource ) return false;
  if ( !copy && ![actor.name, game.i18n.format("DOCUMENT.CopyOf", { name: actor.name })].includes(marked.name) ) return false;
  const [one, other] = [marked, actor].map(each => summoningItem(foundry.utils.getProperty(each, "flags.dnd5e.summon")));
  return one ? (one.id === other?.id) : Boolean(other);
}

/**
 * Is a creature of a constant companion's kin its characters' alone, since 0.63.0, so that it may
 * be that companion's copy: dnd5e's own copy (`isCopy`), summoned by one of them, by an item still
 * there, not among several at once (`manyAtOnce`), and by the character and the profile the marked
 * one was, where that's a summon too, while no item, there, gone or unnamed, is one of those that
 * summon its lineage (`lineageItems`), but this one, where it's the marked one's own (`ownItem`);
 * or no summon (`ownable`), and given Owner by id to a player of one of them and to no other
 * player? Any other is never its copy, so that its characters' one tab never acts on a creature
 * someone else plays, nor on what may be another summon: a one-use item's, its item gone (`isKin`);
 * another item's, as the item granted again is the same character's and its profile keeps its id;
 * any item's, while one of dnd5e's copies in its lineage names none, as dnd5e names it on a linked
 * copy alone, and only as it's placed, and a placement may be skipped; or the world's own NPC,
 * which dnd5e places uncopied where it's unlinked. Two items of one character's have their
 * profiles' ids alike where both were made from one, or one from the other, so what one summons
 * reads as the other's, granted again.
 * @param {Actor|null} actor             Its live actor.
 * @param {Actor|null} summoner          The campaign character whose item summoned it, if one did.
 * @param {{marked: Actor, characters: Actor[], players: Set<string>, ownItem: string|null,
 *   lineageItems: Set<string|null>}} copy  As `constantCopies` returns it.
 * @returns {boolean}
 */
function isTheirsAlone(actor, summoner, { marked, characters, players, ownItem, lineageItems }) {
  if ( !actor ) return false;
  if ( summoner ) {
    const [own, flag] = [marked, actor].map(each => foundry.utils.getProperty(each, "flags.dnd5e.summon"));
    return isCopy(actor) && characters.includes(summoner) && Boolean(summoningItem(flag)) && !manyAtOnce(flag)
      && (!own || ((flag.profile === own.profile) && (ownItem?.split(".")[0] === summoner.id)))
      && Array.from(lineageItems).every(item => (item === ownItem) && (item === summonKey(flag, summoner)));
  }
  const owner = CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  return ownable(actor) && !givenOthers(actor.ownership, players)
    && Array.from(players).some(id => actor.ownership?.[id] === owner);
}

/**
 * Does an ownership give Owner by id to another player, a user, not a Gamemaster, who plays none of
 * a constant companion's characters?
 * @param {Record<string, number>|undefined} ownership   An actor's, or a token's delta's.
 * @param {Set<string>} players                          Its characters' players, by user id.
 * @returns {boolean}
 */
function givenOthers(ownership, players) {
  const owner = CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  return Object.entries(ownership ?? {})
    .some(([id, level]) => (level === owner) && (game.users.get(id)?.isGM === false) && !players.has(id));
}

/**
 * Was a creature summoned among several at once, since 0.62.0: does the profile its summon names
 * place more than one? dnd5e writes `flags.dnd5e.summon` as `{ level, mod, origin, activity,
 * profile }`, `origin` its summoning item's uuid, and places `profile.count || "1"` of it; so the
 * item from `origin` (`Actor.<id>.Item.<id>`), its activity by `activity`, the profile by
 * `profile`, and a count other than "" or "1" is several, a formula among them, though it may roll
 * one. Anything not found is one.
 * @param {unknown} flag   A creature's `flags.dnd5e.summon`.
 * @returns {boolean}
 */
function manyAtOnce(flag) {
  const activity = summoningItem(flag)?.system?.activities?.get?.(flag.activity);
  const profile = Array.from(activity?.profiles ?? []).find(each => each?._id === flag.profile);
  const count = String(profile?.count ?? "").trim();
  return (count !== "") && (count !== "1");
}

/**
 * The first of a list, at most `most`, those not away kept first, in the list's own order: since
 * 0.51.0, so that a companion on the active scene is never left out for one on another. Since 0.54.0
 * the constant companions before them, so that the Gamemaster's marks are never left out for those
 * found on their own. Where none is constant or away, the first `most`.
 * @template {{kind: string, away?: boolean}} T
 * @param {T[]} list
 * @param {number} most
 * @returns {T[]}
 */
function keptFirst(list, most) {
  if ( list.length <= most ) return list;
  const constant = each => each.kind === "constant";
  const ranked = [
    ...list.filter(constant),
    ...list.filter(each => !constant(each) && !each.away),
    ...list.filter(each => !constant(each) && each.away)
  ];
  const kept = new Set(ranked.slice(0, most));
  return list.filter(each => kept.has(each));
}

/**
 * May a live actor be an owned companion: neither a summon nor a summon's template?
 * @param {Actor} actor
 * @returns {boolean}
 */
function ownable(actor) {
  if ( foundry.utils.getProperty(actor, "flags.dnd5e.summon") ) return false;
  return foundry.utils.getProperty(actor, "flags.dnd5e.isAutoImported") !== true;
}

/**
 * The name a creature is listed by: its token's, for a token's creature, else its actor's.
 * @param {Actor} actor
 * @param {TokenDocument|null} token
 * @returns {string}
 */
function nameOf(actor, token) {
  return String((token ? token.name : null) ?? actor.name ?? "").slice(0, LONGEST_NAME);
}

/**
 * A creature found, as its entry lists it: since 0.51.0, for an app that reads companions on every
 * scene, ending with `away`; and since 0.54.0 a constant companion pictured by the NPC marked, ending
 * with `placed`.
 * @param {{key: string, kind: string, actor: Actor, token: TokenDocument|null, of: string[],
 *   name: string, summoner: Actor|null, away: boolean, marked: Actor|null, placed?: boolean}} found
 * @param {boolean} everywhere
 * @returns {CompanionEntry}
 */
function entryOf({ key, kind, actor, token, of, name, summoner, away, marked, placed }, everywhere) {
  const { img: portrait } = marked ?? actor;
  const img = (typeof portrait === "string") && portrait && (portrait.length <= LONGEST_IMG) ? portrait : null;
  return {
    key,
    of,
    kind,
    actorId: token ? token.actorId : actor.id,
    tokenId: token ? token.id : null,
    sceneId: token ? (token.parent?.id ?? null) : null,
    uuid: actor.uuid,
    name,
    img,
    summon: summoner ? summonOf(actor, summoner) : null,
    ...(everywhere ? { away } : {}),
    ...((kind === "constant") ? { placed } : {})
  };
}

/**
 * The item that summoned a creature, of its summoner's, and the activity it was summoned with.
 * @param {Actor} actor
 * @param {Actor} summoner
 * @returns {{itemId: string, item: string, activityId: string|null}}
 */
function summonOf(actor, summoner) {
  const flag = foundry.utils.getProperty(actor, "flags.dnd5e.summon") ?? {};
  // Since 0.40.0 the origin may name her form, whose copy of the item has the item's own id.
  const itemId = String(flag.origin).split(".")[3] ?? "";
  return {
    itemId,
    item: summoner.items?.get?.(itemId)?.name ?? "",
    activityId: (typeof flag.activity === "string") ? flag.activity : null
  };
}
