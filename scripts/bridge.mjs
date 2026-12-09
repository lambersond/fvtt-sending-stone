import { EVENTS, MODULE_ID } from "./constants.mjs";
import { chatEnabled, chatScope, combatEnabled, includeGmContent } from "./config.mjs";
import { canSend, isBridge } from "./bridge-role.mjs";
import { forgetCombats, noteCombatSent } from "./campaign-combats.mjs";
import { forgetTold, roster } from "./character-sync.mjs";
import { getCampaigns } from "./campaigns.mjs";
import { coinFeatures } from "./command-coins.mjs";
import { favoriteFeatures } from "./command-favorites.mjs";
import { dishFeatures } from "./command-dishes.mjs";
import { effectFeatures } from "./command-effects.mjs";
import { hitPointFeatures } from "./command-hit-points.mjs";
import { wildShapeFeatures } from "./command-wildshape.mjs";
import { removalFeatures, transferFeatures } from "./command-transfers.mjs";
import { companionFeatures, rollFeatures, stopPollers, syncPollers } from "./commands.mjs";
import { involvesCampaign, snapshotCombat } from "./combat-data.mjs";
import { healthFeatures } from "./creature-health.mjs";
import { followAll } from "./creature-initiative.mjs";
import { awayReader, companionList, constantReader } from "./creatures.mjs";
import { noteListed } from "./creature-sync.mjs";
import { expireDishEffects } from "./dish-effects.mjs";
import { foundrySettings, noteSettingsSent } from "./foundry-settings.mjs";
import { campaignGroups, groupEntry } from "./groups.mjs";
import { noteFeatures } from "./journals.mjs";
import { openDiceAsks } from "./later-dice.mjs";
import { releaseHeldCards } from "./midi-prompts.mjs";
import { openPrompts } from "./prompts.mjs";
import { forgetSent } from "./sheet-texts.mjs";
import { tidyHello } from "./tidy-journal.mjs";
import { send } from "./transport.mjs";
import { deleteLeftovers } from "./wild-shape.mjs";
import { endDueForms } from "./wild-shape-hooks.mjs";

/**
 * The bridge: the single client that talks to the listener.
 *
 * Document hooks fire on every connected client, so if every client posted what it saw the
 * listener would receive each event once per user. Only the active Gamemaster posts. They can see
 * every message and combatant, which is what lets this module decide what players may see rather
 * than being limited to it. With no Gamemaster connected, nothing is sent.
 */

/**
 * Was this client the bridge when last checked? Used to notice the role arriving here.
 * @type {boolean}
 */
let wasBridge = false;

/* -------------------------------------------- */

/**
 * How long to wait before resending a campaign's state when the listener asks for it again, in
 * milliseconds. Every answer while the first resend is on its way would otherwise ask again.
 * @type {number}
 */
const RESEND_AFTER = 30_000;

/**
 * When each campaign's state was last resent at the listener's request, by campaign id.
 * @type {Map<string, number>}
 */
const resent = new Map();

/* -------------------------------------------- */

/**
 * Send each campaign its full current state, so the listener can discard whatever it held for the
 * campaign and start afresh: its characters, the combats they are in, and the saves the game is
 * asking its players for. Since 0.22.0 the characters' sheets aren't in it, which for a large party
 * made one post larger than an app takes: once it's answered, each follows in a post of its own,
 * after its descriptions (see character-sync.mjs), and it says so with `sheetsApart`. Each says
 * whether its players' rolls in the app are made here; and fetching them starts afresh, so a
 * campaign whose fetch was refused is tried again. Since 0.30.0 it lists the campaign's groups,
 * each without its sheet, which follows it as its characters' do to an app that reads groups; and
 * says what the world's settings that decide what players see are, `settings`, for its Gamemaster.
 * Since 0.31.0 it says whether its players may move items and coins from the app, beside their
 * rolls, `features.transfers`, whatever the rolls. Since 0.33.0, whether an item may be removed from
 * a character from the app, `features.removals`, under dnd5e, with no switch. Since 0.34.0, whether
 * journal notes are kept here, `features.notes`, and which of the campaign's characters and parties
 * have a journal of them. Since 0.36.0 it lists the campaign's characters' companions, `companions`,
 * each without its sheet, which follows to an app that reads them, and says which of a companion's
 * rolls are made here, and how companions enter initiative, `features.companions`. Its combats are
 * described by the companions it lists. Since 0.37.0, whether a character's favorites may be added
 * and removed from the app, `features.favorites`, under dnd5e, with no switch. Since 0.38.0, whether
 * the campaign takes dishes from the Magical Recipe Book, `features.dishes`, by its own switch under
 * dnd5e 5. Since 0.39.0, whether its players may turn off, turn on and delete their own characters'
 * effects from the app, `features.effects`, by its own switch under D&D Fifth Edition. Since 0.40.0,
 * whether its players may use Wild Shape from the app, `features.wildShape`, by its own switch under
 * D&D Fifth Edition. Since 0.44.0, whether its players may set their hit points from the app,
 * `features.hitPoints`, by its own switch, on until turned off, under D&D Fifth Edition. Since
 * 0.49.0, whether its players may add coins to their characters and take them away from the app,
 * and whether their other coins pay where they're short of one, `features.coins`, by its own switch,
 * on until turned off, under D&D Fifth Edition. Since 0.50.0, whether its players see in the app
 * how hurt other creatures in a fight are, and their hit points too, `features.health`, by its own
 * two switches, off until turned on, under D&D Fifth Edition. Since 0.51.0, beside its
 * companions, `companionsEverywhere`, those on every scene, each saying whether it's away, the list an
 * app that reads companions there keeps, as this is built before the app has said whether it does;
 * `companions` stays the active scene's, for any other app. Since 0.54.0, after them,
 * `companionsConstant`, the list an app that answers 4 keeps, the Gamemaster's constant companions
 * among them; the other two stay as before. Since
 * 0.44.0 too, under D&D Fifth Edition, what of Tidy 5e Sheets' journal its characters hold, and
 * whether Tidy is active, `features.notes.tidy` (tidy-journal.mjs); and it lists the dice asks
 * waiting on its players, `diceAsks`, so that a hello sent again, as when the settings change,
 * closes none.
 * @param {object} [options]
 * @param {string} [options.campaignId]   Send only this campaign its state.
 * @returns {void}
 */
export function announce({ campaignId }={}) {
  if ( !canSend() ) return;
  const module = game.modules.get(MODULE_ID);
  const shared = {
    module: { id: MODULE_ID, version: module?.version ?? null },
    foundry: { version: game.version, generation: game.release?.generation ?? null },
    system: { id: game.system.id, title: game.system.title, version: game.system.version },
    bridge: { userId: game.user.id, name: game.user.name },
    config: {
      chat: chatEnabled(),
      chatScope: chatScope(),
      combat: combatEnabled(),
      gmContent: includeGmContent()
    }
  };

  forgetCombats(campaignId);
  for ( const campaign of getCampaigns() ) {
    if ( (campaignId !== undefined) && (campaign.id !== campaignId) ) continue;
    // The listener starts afresh, so every sheet and description goes again after it, and since
    // 0.36.0 its companions as this lists them, which its combats are then told by.
    forgetTold(campaign.id);
    forgetSent(campaign.id);
    const companions = companionList(campaign, { everywhere: false, constant: false });
    const companionsEverywhere = companionList(campaign, { everywhere: true, constant: false });
    const companionsConstant = companionList(campaign, { everywhere: true, constant: true });
    noteListed(campaign.id, constantReader(campaign.id) ? companionsConstant
      : awayReader(campaign.id) ? companionsEverywhere : companions);
    const combats = combatEnabled() ? game.combats.filter(combat => involvesCampaign(combat, campaign)) : [];
    for ( const combat of combats ) noteCombatSent(combat.id, campaign.id);
    const settings = foundrySettings(campaign);
    noteSettingsSent(campaign.id, settings);
    send(EVENTS.HELLO, {
      ...shared,
      features: {
        rolls: rollFeatures(campaign), transfers: transferFeatures(campaign), removals: removalFeatures(),
        notes: { ...noteFeatures(campaign), ...tidyHello(campaign) }, companions: companionFeatures(campaign),
        favorites: favoriteFeatures(),
        dishes: dishFeatures(campaign), effects: effectFeatures(campaign), wildShape: wildShapeFeatures(campaign),
        hitPoints: hitPointFeatures(campaign), coins: coinFeatures(campaign), health: healthFeatures(campaign)
      },
      sheetsApart: true,
      characters: roster(campaign),
      groups: campaignGroups(campaign).map(group => groupEntry(group, campaign)),
      companions,
      companionsEverywhere,
      companionsConstant,
      settings,
      combats: combats.map(combat => snapshotCombat(combat, campaign)),
      prompts: openPrompts(campaign),
      diceAsks: openDiceAsks(campaign)
    }, campaign);
  }
  syncPollers({ retry: true });
}

/* -------------------------------------------- */

/**
 * Announce when this client takes over as the bridge: on load, or when the Gamemaster who held
 * the role disconnects; and since 0.27.0, roll as Midi-QOL would the concentration checks held for
 * the app that no client asks any more, as after a reload. Since 0.36.0 it places the companions
 * of each campaign set to "Right after its character" after their characters, in case a
 * character's initiative was set while no Gamemaster was connected: those it placed last, or with
 * none, so that the Gamemaster's own change to a companion stands (creature-initiative.mjs). Since
 * 0.38.0 it ends the dish effects whose time passed while no client looked (dish-effects.mjs). Since
 * 0.40.0 it ends each Wild Shape due to end, as one whose hours ran out while no Gamemaster was
 * connected, and deletes the forms a player's own return left meanwhile, as the bridge does when it
 * hears one (wild-shape-hooks.mjs, wild-shape.mjs). A client that is no longer the bridge stops
 * fetching players' rolls.
 * @returns {void}
 */
export function checkBridge() {
  const bridge = isBridge();
  if ( bridge && !wasBridge ) {
    announce();
    releaseHeldCards();
    void followAll();
    void expireDishEffects();
    endDueForms();
    deleteLeftovers();
  }
  if ( !bridge && wasBridge ) stopPollers();
  wasBridge = bridge;
}

/* -------------------------------------------- */

/**
 * Resend a campaign its full state because the listener asked for it, for instance because the
 * campaign was set up there after its bridge.hello was refused.
 * @param {string} campaignId
 * @returns {void}
 */
export function resendHello(campaignId) {
  const last = resent.get(campaignId) ?? -Infinity;
  if ( Date.now() - last < RESEND_AFTER ) return;
  resent.set(campaignId, Date.now());
  announce({ campaignId });
}
