import { MODULE_ID } from "./constants.mjs";
import { dnd5eGeneration } from "./dnd5e-generation.mjs";
import { isBridge } from "./bridge-role.mjs";
import {
  cardActivity, currentTargets, midiAreaAroundUser, midiAutoTargetOf, midiQueued, setTargets, storedUseOf
} from "./command-uses.mjs";

/**
 * Place area, since 0.62.0, on the card of an area use made from the app, for the Gamemaster: a use
 * from the app is made at the player's picks, with no template (command-uses.mjs), so its card offers
 * the Gamemaster dnd5e's own template of its activity as cast, placed where the player meant it, and
 * says who it catches: each pick in it, outside it or elsewhere, or with no picks everyone it
 * catches; Select those inside targets them. The damage stays on the picks: who the area catches is
 * for the Gamemaster to put right by hand. Moving the area checks it again. Any area dnd5e or a
 * module draws a shape for is offered, read from the activity, never from a list of spells.
 *
 * A script of its own because it draws on any use's card after the use, and places and checks its
 * area then, apart from making the use: command-uses.mjs makes it and keeps what it was cast at.
 */

/**
 * How far into a token's space an area must reach to catch it, as a share of the grid's size: a
 * hundredth of a square, so that an area edge-on to a token, or barely touching it, doesn't.
 * @type {number}
 */
export const AREA_SLACK = 0.01;

/**
 * dnd5e's Place Template, as each release's `shouldHideChatButton` reads a button: 5.3.3 by its
 * `dataset.action`, 6.0.5 by its `action`.
 * @type {{action: string, dataset: {action: string}}}
 */
const PLACE = { action: "placeTemplate", dataset: { action: "placeTemplate" } };

/**
 * The states a Midi-QOL workflow has ended in, as command-uses.mjs's `workflowSettled` reads them.
 * @type {string[]}
 */
const ENDED = ["WorkflowState_Completed", "WorkflowState_RollFinished", "WorkflowState_Cleanup"];

/**
 * What of a measured template's data changes its shape or where it is.
 * @type {string[]}
 */
const TEMPLATE_SHAPE = ["x", "y", "direction", "distance", "angle", "width"];

/**
 * @typedef {object} AreaCheck
 * @property {number} at                 When it was checked, in milliseconds.
 * @property {string[]} areas            The placed areas' uuids.
 * @property {string|null} sceneId       The scene they're on.
 * @property {string[]} inside           The names of those it catches.
 * @property {string[]} outside          The names of the picks on its scene it doesn't.
 * @property {string[]} elsewhere        The names of the picks on another scene, gone, or with no token.
 * @property {string[]} insideTokens     The uuids of the tokens it catches.
 */

/**
 * An area use's card, as a Gamemaster's client draws it (`dnd5e.renderChatMessage`): Place area,
 * once, in its buttons' row or at the end of the card, where it may be placed (`placeableUseOf`)
 * and, under Midi-QOL with Auto Target on, once the use is done with its targets (`settledFor`).
 * Once placed, the line saying who it caught, with Select those inside and Place again beneath it.
 * Under Midi-QOL, where the card keeps Midi's Place Measured Template (`isPlaceTemplateOn`), as it
 * does where Auto Target was off as the use was made, a line beneath that tells the two apart: read
 * from the card, not from Auto Target now, which the Gamemaster may have changed since. Nothing on a
 * player's client.
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 * @returns {void}
 */
function drawAreaCheck(message, html) {
  if ( !game.user?.isGM || (typeof html?.querySelector !== "function") ) return;
  if ( html.querySelector(".sending-stone-area-place") ) return;
  const card = game.messages?.get?.(message?.id) ?? message;
  const found = placeableUseOf(card);
  if ( !found ) return;
  const settings = globalThis.MidiQOL?.configSettings?.() ?? {};
  const midi = found.stored.path === "midi";
  if ( !settledFor(card, found, settings) ) return;
  const check = checkOf(card);
  const page = html.ownerDocument;
  const place = buttonOf(page, check ? "SENDINGSTONE.Area.Again" : "SENDINGSTONE.Area.Place", "sending-stone-area-place");
  place.addEventListener("click", event => {
    event.stopPropagation();
    placeArea(game.messages?.get?.(card.id) ?? card, place);
  });
  const content = html.querySelector(".message-content");
  const row = html.querySelector(".card-buttons");
  const end = content?.querySelector(".chat-card") ?? content ?? html;
  const drawn = [];
  if ( check ) {
    const line = page.createElement("p");
    line.className = "sending-stone-area-line";
    line.textContent = checkWords(check);
    const select = buttonOf(page, "SENDINGSTONE.Area.Select", "sending-stone-area-select");
    select.addEventListener("click", event => {
      event.stopPropagation();
      selectInside(game.messages?.get?.(card.id) ?? card, select);
    });
    const buttons = page.createElement("div");
    buttons.className = "sending-stone-area-buttons";
    buttons.append(select, place);
    drawn.push(line, buttons);
  }
  else if ( row ) row.append(place);
  else drawn.push(place);
  if ( midi && isPlaceTemplateOn(card) ) {
    const which = page.createElement("p");
    which.className = "sending-stone-area-line sending-stone-area-which";
    which.textContent = game.i18n.localize("SENDINGSTONE.Area.Which");
    drawn.push(which);
  }
  if ( row ) row.after(...drawn);
  else end.append(...drawn);
}

/**
 * Does the card keep dnd5e's Place Template, as Midi-QOL's card does where its Auto Target was off as
 * the use was made (command-uses.mjs's `templateRetargets`): in its content, where dnd5e 5 draws it,
 * or in `system.buttons`, where dnd5e 6 lists it, by its action as midi-dnd6 reads one (`action`,
 * else `dataset.action`).
 * @param {ChatMessage} card
 * @returns {boolean}
 */
function isPlaceTemplateOn(card) {
  const listed = Array.from(card?.system?.buttons ?? []);
  if ( listed.some(button => (button?.action ?? button?.dataset?.action) === PLACE.action) ) return true;
  return String(card?.content ?? "").includes(`data-action="${PLACE.action}"`);
}

/**
 * A button of the module's own on a card: no `data-action`, so that dnd5e's card handler leaves it.
 * @param {Document} page
 * @param {string} label   Its words' key.
 * @param {string} name    Its class.
 * @returns {HTMLButtonElement}
 */
function buttonOf(page, label, name) {
  const button = page.createElement("button");
  button.type = "button";
  button.className = name;
  const icon = page.createElement("i");
  icon.className = (name === "sending-stone-area-select") ? "fa-solid fa-crosshairs" : "fa-solid fa-bullseye";
  icon.setAttribute("inert", "");
  const words = page.createElement("span");
  words.textContent = game.i18n.localize(label);
  button.append(icon, " ", words);
  return button;
}

/**
 * What Place area works from on a card, where it may be placed: a use from the app, not one used as
 * it is (`asIs`, whose card keeps dnd5e's Place Template), whose activity as cast has an area dnd5e
 * draws a shape for (`areaTargetTypes`, as both releases' `fromActivity` read it), that dnd5e would
 * offer this client its own Place Template for (`shouldHideChatButton`), and, under Midi-QOL, not an
 * area Midi places itself around its user. Null anywhere else.
 * @param {ChatMessage} card
 * @returns {{stored: object, activity: Activity}|null}
 */
function placeableUseOf(card) {
  if ( !card?.flags?.[MODULE_ID]?.use ) return null;
  const stored = storedUseOf(card);
  if ( !stored || stored.asIs ) return null;
  const activity = cardActivity(card);
  const type = activity?.target?.template?.type;
  if ( !type || !CONFIG.DND5E?.areaTargetTypes?.[type]?.template ) return null;
  if ( activity.shouldHideChatButton?.(PLACE, card) === true ) return null;
  if ( (stored.path === "midi") && (midiAreaAroundUser(activity) === "template") ) return null;
  return { stored, activity };
}

/**
 * Is a use done with the Gamemaster's targets, so that its area may be placed: always without
 * Midi-QOL or under its Auto Target off; else once its damage is in, or it has none to wait for, and
 * on the bridge, which ran its workflow, once that has ended there too. Another Gamemaster's client
 * never had the workflow, and reads the card alone.
 * @param {ChatMessage} card
 * @param {{stored: object, activity: Activity}} found   What `placeableUseOf` gave.
 * @param {object} settings                              Midi's settings.
 * @returns {boolean}
 */
function settledFor(card, { stored, activity }, settings) {
  if ( (stored.path !== "midi") || (midiAutoTargetOf(activity, settings) === "none") ) return true;
  const done = Boolean(card.flags?.[MODULE_ID]?.damage) || (stored.preview === null);
  if ( !done || !isBridge() ) return done;
  const workflow = globalThis.MidiQOL?.Workflow?.getWorkflow?.(card.uuid);
  return !workflow || ENDED.some(state => workflow.currentAction === workflow[state]);
}

/**
 * The check a card holds, where it holds one whole.
 * @param {ChatMessage|null|undefined} card
 * @returns {AreaCheck|null}
 */
function checkOf(card) {
  const check = card?.flags?.[MODULE_ID]?.areaCheck;
  const lists = ["areas", "inside", "outside", "elsewhere", "insideTokens"];
  if ( !check || !Number.isFinite(check.at) || !lists.every(key => Array.isArray(check[key])) ) return null;
  return check;
}

/**
 * A check's line: when it was placed, in this client's clock and language, then who's in it, outside
 * it and elsewhere, each left out with no one.
 * @param {AreaCheck} check
 * @returns {string}
 */
function checkWords(check) {
  const time = new Date(check.at).toLocaleTimeString(game.i18n.lang, { hour: "numeric", minute: "2-digit" });
  const parts = [game.i18n.format("SENDINGSTONE.Area.Placed", { time })];
  for ( const [key, names] of [["In", check.inside], ["Outside", check.outside], ["Elsewhere", check.elsewhere]] ) {
    if ( names.length ) parts.push(game.i18n.format(`SENDINGSTONE.Area.${key}`, { names: names.join(", ") }));
  }
  return parts.join(" ");
}

/**
 * Place area's and Place again's click: dnd5e's own template of the card's activity as cast, placed
 * by the Gamemaster (`placedAreas`), then who it catches written on the card; on Place again the
 * card's earlier areas deleted once the new one is made. A placing cancelled changes nothing. Under
 * Midi-QOL with Auto Target on, through the queue that uses from the app wait in, the Gamemaster's
 * targets put back after, whatever Midi targeted from the new area.
 * @param {ChatMessage} card
 * @param {HTMLButtonElement} button
 * @returns {Promise<void>}
 */
async function placeArea(card, button) {
  const found = placeableUseOf(card);
  if ( !found ) return;
  const { stored, activity } = found;
  const midi = stored.path === "midi";
  const settings = globalThis.MidiQOL?.configSettings?.() ?? {};
  // Auto Target as it is now, not as the use was made: whether Midi might target from the area as
  // it's made follows its setting then, so whether a use in flight could be retargeted does too.
  const queued = midi && (midiAutoTargetOf(activity, settings) !== "none");
  const earlier = checkOf(card)?.areas ?? [];
  const place = async () => {
    const saved = queued ? currentTargets() : null;
    try {
      const areas = await placedAreas(card, activity, midi);
      if ( !areas.length ) return;
      await card.setFlag(MODULE_ID, "areaCheck", checkArea(card, areas));
      const made = new Set(areas.map(area => area.uuid));
      for ( const uuid of earlier ) {
        if ( !made.has(uuid) ) await globalThis.fromUuidSync?.(uuid, { strict: false })?.delete?.();
      }
    } finally {
      if ( saved ) setTargets(saved);
    }
  };
  button.disabled = true;
  try {
    await (queued ? midiQueued(place) : place());
  } catch (err) {
    console.error(`${MODULE_ID} | An area couldn't be placed from its card:`, err);
  } finally {
    button.disabled = false;
  }
}

/**
 * dnd5e's own templates of an activity, as many as its area's count, placed by the Gamemaster on the
 * scene they view, the card's id in their flags so that a move finds the card: under dnd5e 5 each of
 * `AbilityTemplate`'s previews in turn, as dnd5e's own Place Template draws them (`#placeTemplate`),
 * a cancel, which rejects a preview with nothing, keeping those placed before it; under dnd5e 6
 * `TemplatePlacement`'s Regions. Under Midi-QOL with no link to the activity, its item or its user,
 * stripped from the data dnd5e hands its hook for this placing alone and from each preview, so that
 * Midi ties them to no workflow and dnd5e 6 gives them no behaviours.
 * @param {ChatMessage} card
 * @param {Activity} activity   As cast.
 * @param {boolean} unlinked
 * @returns {Promise<object[]>}   The documents made, none where the first was cancelled.
 */
async function placedAreas(card, activity, unlinked) {
  const flags = { [MODULE_ID]: { area: card.id } };
  const placing = globalThis.dnd5e?.canvas;
  if ( dnd5eGeneration() >= 6 ) {
    const unlink = (used, data) => {
      if ( used === activity ) for ( const each of data ?? [] ) withoutLinks(each);
    };
    if ( unlinked ) Hooks.on("dnd5e.createMeasuredTemplate", unlink);
    try {
      return (await placing.TemplatePlacement.fromActivity(activity, { createData: { flags } })) ?? [];
    } finally {
      Hooks.off("dnd5e.createMeasuredTemplate", unlink);
    }
  }
  const unlink = (used, data) => {
    if ( used === activity ) withoutLinks(data);
  };
  if ( unlinked ) Hooks.on("dnd5e.preCreateActivityTemplate", unlink);
  let previews;
  try {
    previews = placing.AbilityTemplate.fromActivity(activity, { flags }) ?? [];
  } finally {
    Hooks.off("dnd5e.preCreateActivityTemplate", unlink);
  }
  const made = [];
  for ( const preview of previews ) {
    if ( unlinked ) {
      preview.activity = undefined;
      preview.item = undefined;
    }
    try {
      made.push(...((await preview.drawPreview()) ?? []));
    } catch (err) {
      if ( err === undefined ) break;
      throw err;
    }
  }
  return made;
}

/**
 * A template's data without its links to an activity, its item and its user, changed in place.
 * @param {object} data
 */
function withoutLinks(data) {
  const own = data?.flags?.dnd5e;
  if ( !own ) return;
  delete own.item;
  delete own.origin;
  delete own.activity;
}

/**
 * Who an area catches, now: each pick by its token, on the area's scene in it or outside it, else
 * elsewhere, by the name the use stored; with no picks, or on a card from before 0.62.0 that kept
 * none, every token with an actor on its scene it catches, in the scene's order.
 * @param {ChatMessage} card
 * @param {object[]} areas   The area's documents, Regions or measured templates, on one scene.
 * @returns {AreaCheck}
 */
function checkArea(card, areas) {
  const stored = storedUseOf(card) ?? {};
  const scene = areas[0]?.parent ?? null;
  const rings = areas.map(ringsOf);
  const slack = AREA_SLACK * (scene?.grid?.size ?? 0);
  const caught = token => insideAnyArea(rings, footprintOf(token), slack);
  const check = {
    at: Date.now(), areas: areas.map(area => area.uuid), sceneId: scene?.id ?? null,
    inside: [], outside: [], elsewhere: [], insideTokens: []
  };
  const take = (token, name) => {
    check.inside.push(name);
    check.insideTokens.push(token.uuid);
  };
  const picks = Array.isArray(stored.pickTokens) ? stored.pickTokens : [];
  if ( !picks.length ) {
    for ( const token of scene?.tokens ?? [] ) if ( token.actor && caught(token) ) take(token, token.name);
    return check;
  }
  picks.forEach((uuid, index) => {
    const name = stored.targets?.[index]?.name ?? "";
    const token = uuid ? globalThis.fromUuidSync?.(uuid, { strict: false }) : null;
    if ( !token || !scene || (token.parent?.id !== scene.id) ) check.elsewhere.push(name);
    else if ( caught(token) ) take(token, name);
    else check.outside.push(name);
  });
  return check;
}

/**
 * An area's rings, as Foundry holds its shape: a Region's polygons (v14's `RegionDocument#polygons`),
 * holes among them; a measured template's shape as its placeable draws it, about its origin, from its
 * data as it now is where Foundry works that out (`_computeShape`).
 * Of these, v14 guarantees the Region's alone. Its API (foundryvtt.com/api/v14) lists
 * `RegionDocument#polygons` and `RegionDocument._migrateMeasuredTemplateData`, "Migrate
 * MeasuredTemplate data to Region data", and no MeasuredTemplate document or placeable; dnd5e 5.3.3,
 * which still asks for one, hides v14's deprecation warnings for `MeasuredTemplate`,
 * `MeasuredTemplateDocument` and `Scene#templates` (its dnd5e.mjs:66-69). That `_computeShape` reads
 * a template's new data as its update hook runs, or that it is refreshed for a check after, v14
 * documents neither, and its core isn't here to read: the template's branch is a hedge for where v14
 * still keeps one, shown only as the harness's stand-in has it (A12).
 * @param {object} area
 * @returns {Point[][]}
 */
function ringsOf(area) {
  if ( area?.documentName === "Region" ) return Array.from(area.polygons ?? [], polygon => pointsOf(polygon.points));
  const object = area?.object;
  const shape = (typeof object?._computeShape === "function") ? object._computeShape() : object?.shape;
  const ring = shapePoints(shape);
  return ring.length ? [ring.map(({ x, y }) => ({ x: x + area.x, y: y + area.y }))] : [];
}

/**
 * A token's space, as Foundry gives it: on a hex grid a hexagon for each space it occupies, from the
 * grid's own vertices; gridless the token's own shape, about its position, where its placeable is
 * drawn; else the squares it covers, its box.
 * @param {TokenDocument} token
 * @returns {Point[][]}   Convex polygons.
 */
export function footprintOf(token) {
  const grid = token.parent?.grid;
  if ( grid?.isHexagonal ) return token.getOccupiedGridSpaceOffsets().map(({ i, j }) => grid.getVertices({ i, j }));
  const shape = grid?.isGridless ? shapePoints(token.object?.shape) : [];
  if ( shape.length ) return [shape.map(({ x, y }) => ({ x: x + token.x, y: y + token.y }))];
  const size = grid?.size ?? 0;
  const [left, top, right, bottom] = [token.x, token.y, token.x + (token.width * size), token.y + (token.height * size)];
  return [[{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }]];
}

/**
 * Does any of an area's documents catch any part of a token's space, each checked on its own? So
 * where two of dnd5e 5's templates overlap, a token in both is caught, not taken for one in a hole.
 * @param {Point[][][]} areas     Each document's rings.
 * @param {Point[][]} footprint   The token's, convex polygons.
 * @param {number} slack          In pixels.
 * @returns {boolean}
 */
export function insideAnyArea(areas, footprint, slack) {
  return areas.some(rings => insideArea(rings, footprint, slack));
}

/**
 * Does an area catch any part of a token's space: once each of its polygons is shrunk by the slack
 * toward its centre, a vertex of one in the area (even-odd over every ring, so that a hole's inside
 * is outside), a ring's vertex in one, or an edge of one crossing a ring's? So a corner clipped
 * counts, a token edge-on to the area within the slack doesn't, and one wholly in a hole is outside.
 * @param {Point[][]} rings       The area's.
 * @param {Point[][]} footprint   The token's, convex polygons.
 * @param {number} slack          In pixels.
 * @returns {boolean}
 */
export function insideArea(rings, footprint, slack) {
  const edges = rings.flatMap(edgesOf);
  return footprint.some(polygon => {
    const shrunk = shrunkBy(polygon, slack);
    return shrunk.some(point => inRings(point, rings))
      || rings.some(ring => ring.some(point => inRings(point, [shrunk])))
      || edgesOf(shrunk).some(edge => edges.some(other => crosses(edge, other)));
  });
}

/**
 * A polygon with each vertex moved toward its centre, the mean of its vertices, by a distance, or
 * to it where nearer.
 * @param {Point[]} polygon
 * @param {number} slack
 * @returns {Point[]}
 */
function shrunkBy(polygon, slack) {
  const cx = polygon.reduce((sum, point) => sum + point.x, 0) / polygon.length;
  const cy = polygon.reduce((sum, point) => sum + point.y, 0) / polygon.length;
  return polygon.map(({ x, y }) => {
    const far = Math.hypot(x - cx, y - cy);
    const kept = (far > slack) ? ((far - slack) / far) : 0;
    return { x: cx + ((x - cx) * kept), y: cy + ((y - cy) * kept) };
  });
}

/**
 * Is a point inside rings, even-odd: inside an odd number of them.
 * @param {Point} point
 * @param {Point[][]} rings
 * @returns {boolean}
 */
function inRings({ x, y }, rings) {
  let inside = false;
  for ( const ring of rings ) {
    for ( let i = 0, j = ring.length - 1; i < ring.length; j = i++ ) {
      const [a, b] = [ring[i], ring[j]];
      if ( ((a.y > y) !== (b.y > y)) && (x < (((b.x - a.x) * (y - a.y)) / (b.y - a.y)) + a.x) ) inside = !inside;
    }
  }
  return inside;
}

/**
 * A ring's edges, closing it.
 * @param {Point[]} ring
 * @returns {Array<[Point, Point]>}
 */
function edgesOf(ring) {
  return ring.map((point, index) => [point, ring[(index + 1) % ring.length]]);
}

/**
 * Do two segments cross, each through the other, touching or lying along it not counting?
 * @param {[Point, Point]} edge
 * @param {[Point, Point]} other
 * @returns {boolean}
 */
function crosses([a, b], [c, d]) {
  const side = (p, q, r) => Math.sign(((q.x - p.x) * (r.y - p.y)) - ((q.y - p.y) * (r.x - p.x)));
  return ((side(a, b, c) * side(a, b, d)) < 0) && ((side(c, d, a) * side(c, d, b)) < 0);
}

/**
 * A shape's outline as points: a polygon's own, else Foundry's polygon of it (`toPolygon`).
 * @param {object|null|undefined} shape
 * @returns {Point[]}
 */
function shapePoints(shape) {
  const polygon = Array.isArray(shape?.points) ? shape : shape?.toPolygon?.();
  return pointsOf(polygon?.points ?? []);
}

/**
 * Points from a flat list of coordinates, `[x0, y0, x1, y1, …]`.
 * @param {number[]} flat
 * @returns {Point[]}
 */
function pointsOf(flat) {
  const points = [];
  for ( let i = 0; (i + 1) < flat.length; i += 2 ) points.push({ x: flat[i], y: flat[i + 1] });
  return points;
}

/**
 * Select those inside's click: the Gamemaster's targets made those the area caught, on its scene,
 * viewed first where they view another; under Midi-QOL through the queue uses from the app wait in.
 * @param {ChatMessage} card
 * @param {HTMLButtonElement} button
 * @returns {Promise<void>}
 */
async function selectInside(card, button) {
  const check = checkOf(card);
  if ( !check ) return;
  const select = async () => {
    const scene = check.sceneId ? game.scenes?.get(check.sceneId) : null;
    if ( scene && (canvas?.scene?.id !== scene.id) ) await scene.view();
    setTargets(check.insideTokens.map(uuid => globalThis.fromUuidSync?.(uuid, { strict: false })?.id).filter(Boolean));
  };
  button.disabled = true;
  try {
    await ((storedUseOf(card)?.path === "midi") ? midiQueued(select) : select());
  } catch (err) {
    console.error(`${MODULE_ID} | Those inside an area couldn't be targeted:`, err);
  } finally {
    button.disabled = false;
  }
}

/**
 * A placed area moved (`updateRegion`, `updateMeasuredTemplate`), on the bridge alone: where it is
 * one of the areas its card's check names, and its shape or place changed, the check written again,
 * at the time of the move. A token moving isn't checked again; Place again is.
 * @param {object} area
 * @param {object} changed   The differential data written.
 * @returns {Promise<void>}
 */
async function recheckArea(area, changed) {
  if ( !isBridge() ) return;
  const shaped = (area?.documentName === "Region") ? ("shapes" in (changed ?? {}))
    : TEMPLATE_SHAPE.some(key => key in (changed ?? {}));
  if ( !shaped ) return;
  const card = game.messages?.get?.(area.flags?.[MODULE_ID]?.area);
  const check = checkOf(card);
  if ( !check?.areas.includes(area.uuid) ) return;
  try {
    const areas = check.areas.map(uuid => globalThis.fromUuidSync?.(uuid, { strict: false })).filter(Boolean);
    await card.setFlag(MODULE_ID, "areaCheck", checkArea(card, areas));
  } catch (err) {
    console.error(`${MODULE_ID} | A moved area couldn't be checked again:`, err);
  }
}

/**
 * Listen for area uses' cards, on every client, and for their areas' moves.
 * @returns {void}
 */
export function registerAreaCheckHooks() {
  Hooks.on("dnd5e.renderChatMessage", drawAreaCheck);
  Hooks.on("updateRegion", recheckArea);
  Hooks.on("updateMeasuredTemplate", recheckArea);
}
