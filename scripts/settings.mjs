import { CHAT_SCOPES, COMPANION_INITIATIVE, MODULE_ID, RESULTS_MODES, SETTINGS, SUMMON_PACKS, WILD_SHAPE_PACKS } from "./constants.mjs";
import { announce } from "./bridge.mjs";
import { getCampaigns } from "./campaigns.mjs";
import { MANUAL_DICE } from "./companions.mjs";
import { initiativeChosen } from "./creature-initiative.mjs";
import HelpWindow from "./apps/help-window.mjs";
import SettingsWindow from "./apps/settings-window.mjs";

const { ArrayField, BooleanField, SchemaField, SetField, StringField } = foundry.data.fields;

/**
 * Register this module's settings and setting menus.
 * @returns {void}
 */
export function registerSettings() {
  // Saving the settings form writes each changed setting separately. Debounced so that changing
  // several at once sends the listener one fresh state rather than one per setting.
  const reannounce = foundry.utils.debounce(announce, 250);

  // Every setting is edited in the settings window, which can test a campaign's connection before
  // saving. Only the destination's origin is kept.
  game.settings.register(MODULE_ID, SETTINGS.DESTINATION, {
    scope: "world",
    config: false,
    type: String,
    default: "",
    onChange: () => reannounce()
  });

  // Client scope: world settings are sent to every connected user, and players must not be able to
  // read a secret from their own browser. A new secret may make a refused campaign welcome, so
  // every campaign is told afresh.
  game.settings.register(MODULE_ID, SETTINGS.CAMPAIGN_SECRETS, {
    scope: "client",
    config: false,
    type: Object,
    default: {},
    onChange: () => reannounce()
  });

  // The secret from before each campaign had its own, still sent for a campaign without one.
  game.settings.register(MODULE_ID, SETTINGS.SECRET, {
    scope: "client",
    config: false,
    type: String,
    default: ""
  });

  game.settings.registerMenu(MODULE_ID, SETTINGS.CAMPAIGNS_MENU, {
    name: "SENDINGSTONE.Settings.Menu.Name",
    label: "SENDINGSTONE.Settings.Menu.Label",
    hint: "SENDINGSTONE.Settings.Menu.Hint",
    icon: "fa-solid fa-tower-broadcast",
    type: SettingsWindow,
    restricted: true
  });

  // Since 0.39.0 the links to the module's bug and feature forms, for players too, who have no
  // settings window of their own.
  game.settings.registerMenu(MODULE_ID, SETTINGS.HELP_MENU, {
    name: "SENDINGSTONE.Help.Menu.Name",
    label: "SENDINGSTONE.Help.Menu.Label",
    hint: "SENDINGSTONE.Help.Menu.Hint",
    icon: "fa-solid fa-bug",
    type: HelpWindow,
    restricted: false
  });

  // Which campaign an event belongs to decides what it says, so every campaign is told afresh.
  game.settings.register(MODULE_ID, SETTINGS.CAMPAIGNS, {
    scope: "world",
    config: false,
    type: new ArrayField(new SchemaField({
      id: new StringField({ blank: false }),
      title: new StringField({ blank: false }),
      characters: new ArrayField(new StringField({ blank: false })),
      // Its Group actors, its parties, whose sheets its players may see as Foundry lets them.
      groups: new ArrayField(new StringField({ blank: false })),
      rolls: new BooleanField({ initial: false }),
      attacks: new BooleanField({ initial: false }),
      prompts: new BooleanField({ initial: false }),
      manualDice: new BooleanField({ initial: false }),
      // May its players move items and coins from the app? Apart from its rolls.
      transfers: new BooleanField({ initial: false }),
      // Does it take its players' dishes from the Magical Recipe Book, since 0.38.0? Apart from its
      // rolls, under dnd5e 5.
      dishes: new BooleanField({ initial: false }),
      // May its players turn off, turn on and delete their own characters' effects from the app, since
      // 0.39.0? Apart from its rolls, under dnd5e.
      effects: new BooleanField({ initial: false }),
      // May its players use Wild Shape from the app, since 0.40.0? Apart from its rolls, under dnd5e.
      wildShape: new BooleanField({ initial: false }),
      // May its players set their hit points from the app, since 0.44.0? On until the Gamemaster turns
      // it off, apart from its rolls, under dnd5e; a campaign saved before has none, read as on.
      hitPoints: new BooleanField({ initial: true }),
      // May its players add coins to their characters and take them away from the app, since 0.49.0?
      // On until the Gamemaster turns it off, apart from its rolls and moves, under dnd5e; a campaign
      // saved before has none, read as on.
      coins: new BooleanField({ initial: true }),
      // Do a character's other coins pay where it's short of one, since 0.49.0: a larger coin broken,
      // then smaller ones? On until the Gamemaster turns it off; a campaign saved before has none,
      // read as on. Coins taken away follow it.
      coinChange: new BooleanField({ initial: true }),
      // May its players see how hurt other creatures in a fight are in the app, since 0.50.0? Off until
      // the Gamemaster turns it on, under dnd5e; a campaign saved before has none, read as off.
      health: new BooleanField({ initial: false }),
      // And their hit points, since 0.50.0? Off until the Gamemaster turns it on, and only with `health`.
      healthHitPoints: new BooleanField({ initial: false }),
      // The compendiums its druids learn Beasts from, since 0.40.0.
      wildShapePacks: new ArrayField(new StringField({ blank: false }), { initial: () => [...WILD_SHAPE_PACKS] }),
      // The compendiums its players choose the creature of a summoning by Challenge Rating from, since
      // 0.58.0; a campaign saved before has none, read as dnd5e's Monsters (SRD) and Actors.
      summonPacks: new ArrayField(new StringField({ blank: false }), { initial: () => [...SUMMON_PACKS] }),
      // How its characters' companions enter initiative, since 0.36.0: each its own roll, or right
      // after its character, where this module keeps them.
      companionInitiative: new StringField({
        blank: false, choices: Object.values(COMPANION_INITIATIVE), initial: COMPANION_INITIATIVE.OWN
      }),
      // The NPCs its Gamemaster marked as its characters' constant companions, since 0.54.0, each with
      // the character it's kept for.
      constantCompanions: new ArrayField(new SchemaField({
        actorId: new StringField({ blank: false }),
        characterId: new StringField({ blank: false })
      }))
    })),
    default: [],
    // Since 0.36.0 a campaign switched to keep its companions right after their characters places
    // them at once, on the active Gamemaster's client alone; any other save places none, so that
    // the Gamemaster's own change to a companion's initiative stands.
    onChange: () => {
      reannounce();
      void initiativeChosen();
    }
  });

  // Whether a campaign's players may enter their own dice results counts only while Manual Dice
  // is on, so switching it on or off in its own settings tells the campaigns that allow it afresh.
  // Enabling or disabling the module reloads the world, which tells every campaign anyway.
  const allowed = () => getCampaigns().some(campaign => campaign.rolls && campaign.manualDice);
  for ( const hook of ["createSetting", "updateSetting"] ) {
    Hooks.on(hook, setting => {
      if ( (setting?.key === `${MANUAL_DICE}.enabled`) && allowed() ) reannounce();
    });
  }

  // The dish cards deleted before anyone ate them, since 0.38.0, for their app to hear of after a
  // reload: ids, the Gamemaster's name and the time, never the dish, as every user can read a world
  // setting. Written by the bridge alone (dish-card.mjs).
  game.settings.register(MODULE_ID, SETTINGS.DISH_TOMBSTONES, {
    scope: "world",
    config: false,
    type: Array,
    default: []
  });

  // Kept only so connected characters chosen before campaigns can be moved into one.
  game.settings.register(MODULE_ID, SETTINGS.CHARACTERS, {
    scope: "world",
    config: false,
    type: new SetField(new StringField({ blank: false })),
    default: []
  });

  // What's sent, and how players' attacks are made, are edited in the settings window's General
  // section rather than Foundry's own list, beside the campaigns they apply to.
  game.settings.register(MODULE_ID, SETTINGS.CHAT_EVENTS, {
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
    onChange: () => reannounce()
  });

  game.settings.register(MODULE_ID, SETTINGS.CHAT_SCOPE, {
    scope: "world",
    config: false,
    type: String,
    choices: {
      [CHAT_SCOPES.ALL]: "SENDINGSTONE.Config.General.ScopeAll",
      [CHAT_SCOPES.CONNECTED]: "SENDINGSTONE.Config.General.ScopeConnected"
    },
    default: CHAT_SCOPES.ALL,
    onChange: () => reannounce()
  });

  game.settings.register(MODULE_ID, SETTINGS.COMBAT_EVENTS, {
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
    onChange: () => reannounce()
  });

  game.settings.register(MODULE_ID, SETTINGS.GM_CONTENT, {
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
    onChange: () => reannounce()
  });

  // Whether players are told hits, misses and saves whatever Foundry shows them. It changes only
  // what each message says from then on, which the settings report follows by itself: no hello.
  game.settings.register(MODULE_ID, SETTINGS.CHAT_RESULTS, {
    scope: "world",
    config: false,
    type: String,
    choices: {
      [RESULTS_MODES.FOUNDRY]: "SENDINGSTONE.Config.General.ResultsFoundry",
      [RESULTS_MODES.ALWAYS]: "SENDINGSTONE.Config.General.ResultsAlways"
    },
    default: RESULTS_MODES.FOUNDRY
  });

  // Shown in the settings window only where Midi-QOL is: without it, attacks and spells always take
  // dnd5e's own way. Whether they can be made here changes what each campaign is told.
  game.settings.register(MODULE_ID, SETTINGS.MIDI_INTEGRATION, {
    scope: "world",
    config: false,
    type: Boolean,
    default: true,
    onChange: () => reannounce()
  });

  // Midi-QOL targets only tokens the Gamemaster's canvas draws: those on the level and scene they
  // view. Whether a player's use at another is made anyway is checked as it's made.
  game.settings.register(MODULE_ID, SETTINGS.OFF_CANVAS_TARGETS, {
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });

  // How long Midi-QOL waits on a save asked in the app before going its own way. Never shown in
  // the settings window: a minute is what players get, and only tests make it shorter.
  game.settings.register(MODULE_ID, SETTINGS.MIDI_PROMPT_WAIT, {
    scope: "world",
    config: false,
    type: Number,
    default: 60_000
  });

  // Since 0.44.0, how long a roll waits on the dice it asks of a player typing theirs before
  // Foundry's computer dice roll it. Never shown in the settings window, as Midi's wait isn't.
  game.settings.register(MODULE_ID, SETTINGS.DICE_ASK_WAIT, {
    scope: "world",
    config: false,
    type: Number,
    default: 60_000
  });
}
