import { checkBridge, resendHello } from "./bridge.mjs";
import {
  aloneReader, characterChanged, eventDropped, forgetActorKey, forgetSheetTold, groupsWanted, helloDelivered,
  registerCharacterHooks, registerHelloResend, sendActor, sheetTermsChanged, wildShapeTermsChanged
} from "./character-sync.mjs";
import { markAppRoll } from "./command-rolls.mjs";
import { noteListenerFeatures, registerCommandHooks } from "./commands.mjs";
import {
  EVENT_DROPPED_HOOK, HELLO_DELIVERED_HOOK, HELLO_WANTED_HOOK, LISTENER_FEATURES_HOOK, SHEET_TERMS_HOOK
} from "./constants.mjs";
import { migrateConnectedCharacters } from "./campaigns.mjs";
import { registerChatHooks } from "./chat.mjs";
import { registerCombatHooks } from "./combat.mjs";
import { registerCombatantCompanion } from "./combat-data.mjs";
import { registerHealthHooks } from "./health-sync.mjs";
import { registerFollowHooks } from "./creature-initiative.mjs";
import { combatantCompanion, registerCreatureHooks, registerSheetSync } from "./creature-sync.mjs";
import { registerDishHooks, renderDishCard } from "./dish-card.mjs";
import { registerEffectHooks } from "./command-effects.mjs";
import { registerSummonHooks } from "./command-summon.mjs";
import { registerTransformHooks } from "./command-transform.mjs";
import { registerAreaCheckHooks } from "./area-check.mjs";
import { registerSheetSenders } from "./wild-shape.mjs";
import { registerWildShapeHooks } from "./wild-shape-hooks.mjs";
import { topUpAfterRest } from "./dish-effects.mjs";
import { installDicePlans, selfTest } from "./dice-plan.mjs";
import { dnd5eTooOld, tellDnd5eTooOld } from "./dnd5e-release.mjs";
import { registerSettingsWatch } from "./foundry-settings.mjs";
import { registerGroupsWanted } from "./groups.mjs";
import { startHeartbeat } from "./heartbeat.mjs";
import { registerJournalHooks } from "./journals.mjs";
import { installLaterDice } from "./later-dice.mjs";
import { registerMidiMarkHooks } from "./midi-economy.mjs";
import { installMidiPrompts, registerMidiPromptHooks } from "./midi-prompts.mjs";
import { registerPromptHooks } from "./prompts.mjs";
import { registerSettings } from "./settings.mjs";
import { registerTidyHooks } from "./tidy-journal.mjs";

// Five files are handed, as this one loads, what each calls of a file built on it, so that no
// script imports its way back to itself: before any hook is registered, so before anything of the
// module's can run. Each of the five says what it is handed, and what that does until then.
registerHelloResend(resendHello);
registerSheetSenders({ characterChanged, wildShapeTermsChanged });
registerGroupsWanted(groupsWanted);
registerSheetSync({ sendActor, forgetActorKey, forgetSheetTold, aloneReader });
registerCombatantCompanion(combatantCompanion);

// Under a dnd5e older than the first it works under, nothing is registered or sent.
Hooks.once("init", () => {
  if ( dnd5eTooOld() ) return;
  Hooks.on("userConnected", checkBridge);
  Hooks.on(HELLO_WANTED_HOOK, resendHello);
  Hooks.on(LISTENER_FEATURES_HOOK, noteListenerFeatures);
  Hooks.on(HELLO_DELIVERED_HOOK, helloDelivered);
  Hooks.on(SHEET_TERMS_HOOK, sheetTermsChanged);
  Hooks.on(EVENT_DROPPED_HOOK, eventDropped);
  Hooks.on("dnd5e.renderChatMessage", markAppRoll);
  // Since 0.38.0 a dish's card is drawn with its buttons for a Gamemaster, and a long rest wakes a
  // character at a maximum a dish raised, on the client that rested.
  Hooks.on("dnd5e.renderChatMessage", renderDishCard);
  Hooks.on("dnd5e.restCompleted", topUpAfterRest);
  registerSettings();
  registerChatHooks();
  registerCombatHooks();
  registerHealthHooks();
  registerFollowHooks();
  registerCharacterHooks();
  registerCreatureHooks();
  registerJournalHooks();
  registerTidyHooks();
  registerPromptHooks();
  registerMidiPromptHooks();
  registerCommandHooks();
  registerMidiMarkHooks();
  registerSettingsWatch();
  registerDishHooks();
  registerEffectHooks();
  registerSummonHooks();
  registerTransformHooks();
  registerAreaCheckHooks();
  registerWildShapeHooks();
});

// Every client registers the hooks, but only the active Gamemaster's posts anything. That role can
// move mid-session, when Gamemasters connect or disconnect, so it is checked on each change and
// whichever client gains it sends the listener the current state. Any Gamemaster's client may make
// players' rolls from the app, so each is ready to, once it has checked it can, before the
// campaigns are told whether their players' rolls are made here; and each is ready to ask the app
// for the saves Midi-QOL asks, should it become the bridge.
Hooks.once("ready", async () => {
  if ( dnd5eTooOld() ) return tellDnd5eTooOld();
  await migrateConnectedCharacters();
  if ( game.user.isGM ) {
    // Players' rolls are made under D&D Fifth Edition only; under another system, dice are left be.
    if ( game.system.id === "dnd5e" ) {
      installDicePlans();
      installMidiPrompts();
      // Since 0.44.0, after the dice plans, whose hooks it follows: under dnd5e 5 alone.
      installLaterDice();
    }
    await selfTest();
  }
  checkBridge();
  startHeartbeat();
});
