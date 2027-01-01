# Sending Stone

A Foundry VTT **v14** module that sends what happens at the table to the Sending Stone app, or any
listener that speaks its [protocol](PROTOCOL.md). Chat messages and combat tracker changes are
posted as JSON, campaign by campaign, so players can follow their game as it happens.

It is built for D&D Fifth Edition (dnd5e) 6.1 and later: roll messages carry the kind of roll,
advantage, and the item, activity and targets involved. By Foundry's own pages, it can't be turned
on in a world with an older dnd5e or another game system; loaded with an older dnd5e all the same,
it sends nothing, and tells the Gamemaster so. Sending Stone 0.64.0 is the last version for dnd5e 5,
and for other game systems. See [Installation](#installation) and
[Moving a world to dnd5e 6](#moving-a-world-to-dnd5e-6).

It also works the other way, for a campaign whose Gamemaster lets it: checks, saving throws,
initiative, death saving throws, hit dice, features' own dice, such as a d4 of luck, and any dice
from the app's dice tray, that a player rolls in the app are made in Foundry with the dice they rolled, as if they had rolled them
there, and so can their attacks, spells and features and their damage or healing, through
Midi-QOL's workflow where it's in use, and the saving throws, checks, damage and rolls their
descriptions call for. See [Players' rolls](#players-rolls),
[Players' attacks and spells](#players-attacks-and-spells) and
[Descriptions that roll](#descriptions-that-roll).

## How it works

Foundry modules run in each user's browser, not on the Foundry server. Document hooks fire on
every connected client, so if every browser posted what it saw, the listener would receive each
event once per user. Only the **active Gamemaster's** browser posts, which means:

- **Nothing is sent while no Gamemaster is connected.**
- The Gamemaster sees every message and combatant, so the module, not the listener, decides what
  players may see. See [What the listener sees](#what-the-listener-sees).
- If a second Gamemaster connects and takes over as the active Gamemaster, their browser takes
  over sending and starts by sending the listener the full current state.

Events are posted one per request, in order. Failed posts that might succeed later are retried
twice; after that the event is dropped, and the Gamemaster is told what went wrong and what to do,
once per cause: once for the app's address, once for each campaign, once for each campaign and kind
of event. The full wire format is in [PROTOCOL.md](PROTOCOL.md).

## Setup

1. **Gamemaster, in the Sending Stone app:** under *Campaigns*, set up each campaign with its
   title, your game's Forge address and a secret.
2. **Gamemaster, in Foundry:** *Settings → Configure Settings → illagria/sending-stone → Open Settings*.
   Under **General**, enter the **App address**, such as `https://sending-stone.vercel.app`.
   Events go to `/api/events` under it; you don't type that part. Then add each campaign with
   **New campaign**: on its **Connection** tab, the same title and secret as in the app (**Test**
   checks them before saving), and on its **Players** tab, **Add characters** to pick its player
   characters. Once saved, each campaign's dot down the side, and its Connection tab, say how its
   events, and its players' rolls, are going, as the browser sending them has it.
3. **Gamemaster:** under **General**, tick **Chat messages** and/or **Combat tracker**. Then share
   each campaign's invite link from the app; players open it and choose their character.

While a Gamemaster has the game open, each campaign that has been sent nothing else for 30
seconds is sent a heartbeat, so the app can show players whether the game is connected.

Each campaign's characters are sent with their sheets under D&D Fifth Edition: abilities, saves,
skills, tools, hit points, armor class and the like, as dnd5e shows them, along with their
features, conditions and effects, inventory, spells, traits and biography, and their actions, as
Tidy 5e's Actions tab lists them, with each one's bonus to hit, saving throw and damage, as are the
spells, features and inventory items that roll anything, and their favorites, as dnd5e's sheet
shows them, each old-style resource as the feature it stands for. Each character's sheet goes in
a post of its own, after the hello that lists the
campaign's characters, so that a large party's sheets never make one post too large for the app;
and to an app that expands them, in a smaller shape, each action referring to the item it repeats
and what every row has left out, which the app puts back as it was. When a character changes, such
as taking damage, levelling up or gaining a condition, its campaigns are sent it again, so players
can see their character and roll from it in the app. Descriptions, enriched as the player would see
them in Foundry, are sent once and
then only when one is new, since they are most of a sheet's size. Their saving throws, checks,
damage, healing, rolls and conditions are marked for the app to act on, and your own links in
them, such as Request Roll and Apply Status, are left out.

Every setting is in one window, *Settings → Configure Settings → illagria/sending-stone → Open Settings*,
with its sections down the side: General, Modules, each campaign and the Roster. Only the open
section is shown, so a world with many players and campaigns never lists every character once per
campaign. Edits are kept as you move between sections, and nothing is saved until **Save Changes**.

| Section | Setting | Effect |
| --- | --- | --- |
| General | App address | The Sending Stone app's address. Each event goes to the campaigns it involves. |
| General | Chat messages | Chat messages created, edited and deleted, and the log being cleared. With it on, the app, since its v0.64.0, also stops offering damage that was already rolled from its card in Foundry, unless that roll is hidden from its player. |
| General | Which messages | Every message a campaign's players can read, or only those its characters spoke. Since 0.45.0 the first leaves out a public message that's another campaign's alone ([Campaigns](#campaigns)). |
| General | Hit/miss and save results in the app | "Follow Foundry's visibility settings", the default: hits, misses and saves show in the app where Foundry shows players them. "Always show them to players": every target's hit or miss, and every save and check's success or failure, whatever Foundry shows; armor class and DCs still need GM-only details. See [Hit, miss and save results](#hit-miss-and-save-results). |
| General | Combat tracker | Encounters created, started, updated and ended; turns and rounds; combatants joining, leaving, rolling initiative and being defeated. |
| General | GM-only details | Also send what only a Gamemaster can see. Off by default. |
| General | Run players' attacks through Midi | Shown while Midi-QOL is active. On by default: players' attacks, spells and features from the app go through Midi's workflow. Off: they stay in the app while Midi handles items' uses. |
| General | Allow targets off your screen | Shown while Midi-QOL is active. Off by default: a player's use through Midi at a target on a level or scene you aren't viewing is refused. On: it's made, and you apply to such targets from its card what Midi can't. |
| Modules | | Which of the author's other modules are installed and on, such as [Manual Dice](https://github.com/lambersond/fvtt-manual-dice) and [Combat Focus](https://github.com/lambersond/fvtt-combat-focus), and what each unlocks here; whether Midi-QOL and libWrapper are active, and a note naming Midi-QOL's version where it lacks what asking its saves in the app needs; since 0.44.0 whether Tidy 5e Sheets is active, turned off or not installed, none of which is a fault; and whether the game system is D&D Fifth Edition. |
| A campaign's Players | | Its player characters, by player. **Add characters** lists the world's others, by player, to pick from, and a campaign with none can copy another's. While its players may enter their own dice results, each character shows whether its player may: its player's name where they have Make Manual Rolls, or that they need it, or that it has no player. |
| A campaign's Companions | | Its constant companions, by character: drop an NPC from the Actors sidebar onto a character, or **Add companions**, and **Remove**. Under D&D Fifth Edition. |
| A campaign's Player actions | Players roll in the app, Attacks, spells and features, Save and concentration prompts, Allow Players to enter dice results manually, Players move items and coins, Allow Players to add and take away coins from the app, Pay with other coins when a character is short of one, Dishes from the Magical Recipe Book, Allow Players to disable & remove their own active effects, Allow Players to change their hit points from the app, Allow Players to see other creatures' health in the app, Show their hit points too, Companions' initiative, Summoned and transformed creatures come from, Allow Players to use Wild Shape from the app, Beasts come from | Whether its players' rolls, and attacks and spells, in the app are made here, and whether they're asked there for the saves the game asks of them, Midi-QOL's too while the character is open there; and whether its players may type in what their own dice show instead, which needs Players roll in the app and Manual Dice on: each player then turns it on for themselves in the app's settings, where their Foundry user has Make Manual Rolls, which Manual Dice's roles set. Then, each apart from their rolls, whether its players may [move items and coins](#moving-items-and-coins) from the app; whether they may [add coins to their characters and take them away](#adding-and-taking-away-coins), and whether a character short of a coin pays with its other coins, both on until you turn them off; whether their [dishes](#dishes-from-the-magical-recipe-book) reach you; whether they may turn off and delete the effects their party put on their own characters, and turn off their items' temporary ones ([Players' own effects](#players-own-effects)); whether they may set their characters', forms' and companions' hit points and temporary hit points, on by default ([Hit points](#hit-points)); and whether they see how hurt the other creatures in a fight are, and their hit points too, both off by default ([Other creatures' health](#other-creatures-health)). Under **Companions, summons and Wild Shape**, whether its characters' companions roll their own initiative or act right after their character; since 0.58.0, which compendiums its players choose a summoning's creature from, and since 0.59.0 a transformation's, Monsters (SRD) and Actors until you choose ([Players' attacks and spells](#players-attacks-and-spells)); and whether a 2024 druid's player may choose their known forms and change into them from the app, and which compendiums the Beasts come from ([Wild Shape](#wild-shape)). |
| A campaign's Connection | Title, Secret | Its title and its secret (sent as `Authorization: Bearer …` with its events), **Test**, and how its events and its players' rolls are going. |
| Roster | | Every player character against every campaign, to tick who plays in which. |

**Each campaign's secret is stored only in the browser you enter it in.** World settings are sent
to every connected user, so a secret stored there could be read by players. Enter the secrets in
each browser a Gamemaster runs the game from. A campaign without its own secret is sent the single
secret from before campaigns had their own, if this browser has one.

### Campaigns

A world can run more than one campaign, such as two parties sharing a setting, and a character can
be in more than one. Every event names the campaign it is for, and each campaign gets only what
involves its characters, described for it alone:

- **Chat:** messages one of its characters said, or that the player of one of its characters can
  read. Every public message reaches every campaign with characters, but since 0.45.0, under **Which
  messages: All its players can read**, not one that's another campaign's alone: said by another
  campaign's character or companion, or by a combatant in another campaign's fight, where none of
  this campaign's said it and its speaker is in none of this campaign's fights. Your narration, an
  NPC in no fight, and every card of a fight both campaigns are in still reach both. Whose a card
  is is decided as it's made: its edits go where it went, even once its fight is over, and its
  deletion to every campaign that may hold it. A card a campaign was sent before 0.45.0 stays in its
  chat until you clear the chat.
- **Combat:** encounters while any of its characters are in them, or, to an app that reads
  companions, any of their companions, on any scene. A fight reaches the campaign when the first of
  them joins and ends for it when the last one leaves, so a sidekick fighting on another scene
  without its character brings its fight beside the party's.
- **Hit points and audiences** cover only its own characters and, since 0.50.0, how hurt other
  creatures are, where you allow it.

**A character's players.** Give each player Owner on their own character by name, or assign it to
them in User Configuration. Since 0.46.0 Sending Stone reads a character's players as it has for its
companions since 0.45.0: the players you gave Owner on it by name, or where you gave no one, the
player it's assigned to; never every player through All Players. So a character shared with All
Players as Owner, as you might share a party's sheets, gets only its own players' whispers and
private rolls, and is asked only the saves a card whispered to them asks; its roster names only them
as its owners; where the game shows a check's outcome or a card's DC only to the player who made it,
it's shown them only for its own players' checks and cards; it sees a party sheet as they may; and a
dish's card is whispered to them here. A character no player owns by name and no one is assigned has
no player: no whisper reaches it. And one no player owns at all, by name or through All Players, but
that's assigned to a player is that player's, where before 0.46.0 it had none: it gets their
whispers and private rolls, and its roster names them. Since 0.47.0 a roll from the app for a
character assigned to no one is made as its player read so, where it has just one: a character
shared with All Players as Owner and owned by one player by name rolls as that player, where before
it rolled as you. One shared with All Players and owned by no player by name, assigned to no one,
has no player and rolls as you, even in a world with a single player, whom it rolled as before
0.47.0. Its journals, and who may type in its dice, still follow who owns it here.

Worlds set up before campaigns keep working: the connected characters chosen then are moved into a
campaign titled after the world the first time a Gamemaster loads it.

**Party sheets.** On a campaign's **Party** tab in Manage Campaigns, add the world's Group actors,
such as dnd5e's primary party. A group's sheet, the names and portraits of its members, its
inventory and its description, goes to the app for the campaign's characters whose players have
Observer or Owner on the group in Foundry; the tab says who sees each group, and warns when no one
does. A group no player of the campaign can see goes without its sheet. Party sheets need D&D Fifth
Edition, and an app that reads them.

**Companions.** A character's companions show beside it in the app: the creatures it summons, such
as a familiar from Find Familiar, while their tokens are on the active scene, whoever cast the
spell; and the NPCs its player owns in Foundry (give the player Owner on the NPC by name, or on one
placed token); and since 0.54.0 the NPCs you keep beside it on the campaign's Companions tab. A
linked NPC shows always; an unlinked one while its token is on the active scene.
Since 0.51.0, to an app that reads them there, a summoned or unlinked one shows while its token is
on any scene, even one left on an old map, until you delete or hide it; and a companion on another
scene and not on the active one, a linked NPC too, is marked so. Before 0.51.0, or to an older app,
a summoned or unlinked one shows only while its token is on the active scene.
Its player is a player you gave Owner on the character by name; since 0.45.0 a character shared with
All Players as Owner isn't everyone's for this, so another campaign's sidekicks never show beside it,
and where no player owns it by name, its player is the one it's assigned to in User Configuration.
Players roll for them, attack and cast with them from the app, as for their character; placing a
creature summoned, dismissing and changing them stay in Foundry (since 0.54.0 a summon activity is
cast from the app, and you place its creature from its card). A creature its player doesn't own in
Foundry goes without its secrets, with its public biography. To take one from a player in the app,
take their Owner away, or hide or delete its token. Since 0.41.0 the saves the game asks of a
companion are asked in the app, on its own sheet, as a character's are, and the character's sheet
says so; a Gamemaster's request in chat asks the characters only
([Saves the game asks for](#saves-the-game-asks-for)).
On the campaign's **Player actions** tab, **Companions' initiative** chooses how they enter
combat: **Its own roll**, each rolled from its tab in the app or here; or **Right after its
character**: whenever a character's initiative is rolled, changed or cleared, here or in the app,
each of its companions in that combat is set just below it, so it acts straight after; one tied with
the character may still come between them. A companion's own roll from the app is then refused while
its character is in the combat; a change you make to its initiative here stands until its
character's next, whatever else you save in Manage Campaigns, and through a reload.

**Constant companions** (since 0.54.0, with an app that reads them). On a campaign's
**Companions** tab in Manage Campaigns, drop an NPC from the Actors sidebar onto a character, or
choose it with **Add companions**, to keep it beside that character in the app whether or not a
token of it is on a scene: a sidekick, a Steel Defender or a familiar summoned every session. While
a token of it is on any scene, hidden or not, the app uses that token (from 0.62.0, one not given
another player on the token first, then one not of several summoned at once, then the active
scene's, then Foundry's order of scenes; within a scene, one in view before a hidden one, then the
newest placed, where Foundry holds a scene's tokens in the order placed; before 0.62.0, the active
scene's first); with none, dnd5e's linked copy of it kept for a summon, where a character summoned
one, with the summon's bonuses and its last hit points and uses, else the actor itself. From 0.62.0
its other tokens fold into it, the app showing no tab of their own for its characters, but for a
summon of several, each its own tab, a profile's count written as a formula among them, though it
may place one. From 0.63.0 dnd5e's copy counts read from its other end too: where it is the one
marked, the NPC it was made from folds into it, and so does the copy dnd5e makes of that NPC once
the item that summoned it is granted again; and where a Duplicate of an NPC is marked, dnd5e's copy
of that NPC folds into it, unless the Duplicate was renamed, as a pet made from it is. None of this
is so while the one marked, or a copy of it, was made from dnd5e's copy itself, by Foundry's
Duplicate or for an item whose profile names that copy, or from an NPC deleted since: it may be a
creature of its own, so the NPC and dnd5e's other copies of it keep tabs of their own, as in 0.62.0.
Nor is it so of dnd5e's linked copy summoned by another than those it's marked for, or by one in a
form since ended. With dnd5e's copy or a Duplicate marked, what a one-use item summons of the NPC,
its use destroying the item, is a tab of its own. With dnd5e's copy marked, while it's linked, so is
what any item of another origin than that copy's own, there or gone, summons of the NPC; and with
either marked, where dnd5e never placed that copy, or its copy of the Duplicate, the placement
skipped, what any item summons of the NPC, until that copy is deleted. With either marked, the
Duplicate not renamed, two items, both still there, that each summon the NPC, where it's linked,
make two summons: the app can use only the first it may in the order above, and the other is a tab
of its own. And where an item has summoned the marked Duplicate itself, any summon of the NPC is a
tab of its own, the same item's too, by another profile: while the Duplicate's own is on a scene,
or, where it's linked, as long as that item and dnd5e's copy for it are there. With the NPC itself
marked, two summons share the one tab, as in 0.62.0. And a Duplicate that another player owns too
takes in no summon of the NPC: it stays on that player's character's row, and the summon is a tab of
its own. That is so of an NPC made in the world. Where it came from a compendium, dnd5e's copy folds
into any marked NPC that names the same entry, as in 0.62.0, a renamed Duplicate too if Foundry kept
the entry on it; and where dnd5e's marked copy came straight from a compendium, an NPC imported from
the same entry folds into it only under the copy's name, while it's the one such NPC in the world,
and not where an item summons it, each then a tab of its own. An NPC of these that another player
owns too is listed on that player's character's row, and is no second tab for the characters it's
marked for; but where no other row has it, as where that player is a spectator, or their character
has a copy of it marked too, it stays a tab of its own beside the constant one. Where a player owns
the constant one but plays none of the characters it's marked for, their character's row in the app
shows it too, but not while the app uses a summon or dnd5e's copy of it, and can show it twice: the
constant tab, and a tab for each token of it listed for their character, their character's summon of
it or an unlinked token of it they own. Its player rolls for it and uses its features with no token,
its attacks and spells going without a target; its initiative needs a token in a fight, and it's
asked its concentration saves as dnd5e's card asks the actor; the save cards that target tokens need
a token. **Remove** takes it off; deleting the actor, or taking its character out of the campaign,
does too. Nothing is kept until you **Save Changes**. Mark an NPC or dnd5e's copy of it for a
summon, not both: marked both, they're two companions, the copy's row and its **Remove** saying it's
dnd5e's copy for a summon; a token of the copy goes to the copy first, its linked token before any
unlinked one, whatever the scene, and the NPC takes a token of its own or an unlinked one of the
copy's. A mark the app doesn't show, as a linked token of it is another mark's copy, says so on its
row, with whose that token is. A summon whose profile names another creature than the one marked is
no token of it but a tab of its own, but for dnd5e's copy of the linked NPC a marked Duplicate, not
renamed, was made from: point a profile naming a creature at the NPC marked, or mark the NPC
imported from the pack entry it names; for a Challenge Rating summon, mark the NPC imported from the
pack entry it picks. A copy Foundry makes alone of an NPC marked, a sidebar Duplicate or a
compendium drag, is no copy of it either: one a player is given Owner of is that player's own tab,
and so is an NPC they own whose Duplicate is the one marked; drag the marked NPC from the Actors
sidebar instead.

### Players' rolls

Tick **Players roll in the app** on a campaign's **Player actions** tab, and its players'
skill, tool and ability checks, saving throws, initiative and death saving throws in the app are
made in Foundry too, with the dice they rolled there: the d20s, and any dice they added, such as a
d4 for Bless. So are the hit dice they spend, a feature's own roll, such as a d4 of luck, and since
0.44.0 a plain roll of any dice from the app's dice tray, such as 2d6 + 1d8 + 2, flavored "Dice roll"
and spoken by the character, or her form in Wild Shape. dnd5e makes each roll, without its dialog, as the character's player, so its card, critical hits, death
saving throws, the combat tracker, Dice So Nice and Midi-QOL all behave as if they had rolled in
Foundry. Each card is marked as rolled on Sending Stone. A campaign's Gamemaster can open any of
its characters' sheets in the app and roll as them; those rolls are marked GM on their cards, and
are made as the character's player all the same, so the modules that read a card's author treat
them as the player's own. Each tells the app which chat messages it made, up to 21 to an app from
v0.53.0 (20 before), so the app marks those alone as yours, never a copy a player posts from their
own browser. A module that posts chat messages from your browser for players, as Midi-QOL does,
could still let a player have one marked while the roll is being made.

- **Under D&D Fifth Edition only.** The Gamemaster's browser makes the rolls, so a Gamemaster must
  have the game open, as for everything else.
- **How it's rolled.** A tap in the app rolls as the character's sheet has it, so Foundry decides
  advantage. Choosing advantage, disadvantage or extra dice in the app is the player's say, as in
  dnd5e's roll dialog.
- **Foundry's dice where the player rolled none.** A bonus the game applies, such as Bless as an
  effect, is rolled by Foundry where the player rolls the app's dice or skips it when typing, and
  Elven Accuracy's third d20 where they send two. So is a die a formula rolls again, a Halfling's
  reroll of a 1 or a Great Weapon Fighter's `2d6r<=2` rerolling a 1 or a 2, where the player rolls
  the app's dice, or `1d6x` exploding on a 6: the player's dice are each die's first throw. What a
  formula keeps or counts of them, as `4d6kh3` keeps the highest three, Foundry works out from
  those. Foundry's total stands, and is what the player is shown.
- **Typed dice, since 0.42.0.** A player typing in their dice is asked for each die their effects
  add to the roll, Bless's or Bane's, by the spell's name, and may skip it for Foundry to roll. Only
  effects applied to the character in Foundry are found: a Bless the table narrates is added with
  Modify Roll. The die they type is the die kept: Foundry rerolls none of it, a Halfling's 1 or a
  Great Weapon Fighter's 1 or 2, as they rerolled at the table; a die the game throws itself still
  rerolls. An explosion is still Foundry's, but since 0.44.0 the player is asked for the die it
  throws too (below). Since 0.42.1, the 2024 Bardic Inspiration a bard gave the
  character is offered beside Done, left out until the player adds it once the Gamemaster says the
  roll fails; once the roll is made, the app removes Inspired where the campaign lets players
  remove their own effects, and otherwise says to ask the Gamemaster. Inspired is applied from the
  bard's card by the Gamemaster (a player can't apply it to another player's character). The 2014
  one is added with Modify Roll. Midi-QOL's optional bonuses are still offered on the Gamemaster's
  screen.
- **The dice the game rolls later, since 0.44.0.** A player typing in their dice is asked for the
  dice their item rolls after the roll they sent too: the 2d6 cold that Midi-QOL rolls
  with dnd5e's own Ice Knife's 1d10, another activity's damage Midi rolls once saves are checked,
  the dice a use spends (a cost of `1d4` charges), a Midi bonus damage macro's formula, such as
  Sneak Attack's, and a die of theirs Foundry throws again, an explosion or a reroll they didn't
  keep at the table, one die at a time, where the die before it was theirs; since 0.45.0 a
  utility's die thrown again is called by its roll's own name where it has one, as its card's button
  calls it, such as "Wild Sparks: Burst", in the app and your window alike. It follows whatever the
  item's workflow rolls, homebrew included, from what dnd5e and Midi put on each roll, and a use's
  cost from the use's own spending, with no code for any item. The app asks on the device the
  player rolled from; while it waits, a small window on your screen says whose dice and how long is
  left, with **Roll it now**; if you're typing in the chat as it opens, you go on typing there.
  After a minute, or once the character is closed in the app, Foundry's computer dice roll it,
  never your own Manual Dice. Rolls of other players, of targets, NPCs and
  your own are never asked, a damage you roll for a player's attack among them, from the app or on
  Midi's card, your own use of the player's item from its sheet or Midi's card, nor a d20 the game
  rolls later: the saves a spell asks come as prompts. A roll of yours may be asked wrongly only
  where a macro or module of yours makes it with the very item the player is rolling, with no
  click, while their roll is being made, or builds it just as Midi builds a bonus damage, in the
  instant before Midi rolls one; [PROTOCOL.md](PROTOCOL.md#dice-the-game-rolls-later) names both.
  The module's own check of what a use from the app would spend, which it throws away, rolls a dice
  cost with Foundry's computer dice, never your Manual Dice; so do Midi-QOL's own check of it as
  Midi's use begins, its check of the cost of a player's typed run's other activity, and the
  module's dice self-test as it starts. Since 0.49.0 so do the checks Midi-QOL makes as it looks for
  reactions: as a creature is attacked, hit, missed, damaged or healed, or makes a save, Midi works
  out what each of its reactions would spend and keeps only whether it could be paid. A dice cost
  rolled for that in your Foundry is Foundry's computer dice, never your Manual Dice, whether the
  attack came from the app or you made it in Foundry. That holds where Midi-QOL looks for reactions
  as its last version for dnd5e 5 did; where it doesn't, those checks are rolled as Midi rolls them.
  The cost the use spends is rolled as ever: your own dice settings, or a typing player's dice. A
  reaction that's taken still rolls its cost with the dice settings of whoever takes it. Since
  0.53.0 Midi's check of a use you make in Foundry yourself is Foundry's computer dice too, where
  Midi spends what it uses without its dialog (its setting for what your uses consume, or the item's
  own, says so), a reaction you take among them; and so is its check of the activity it pairs with
  an attack, as Frost Brand's Rime, in your own attacks, from Midi's card button for it, which
  always checks first, and in an attack from the app whose player doesn't type their dice. The cost
  itself is asked once, of your dice settings. Where Midi shows its dialog first, as by default, it
  makes no check. A player's use in their own Foundry is rolled as Midi rolls it.
- **What the player is told.** The app shows each roll's total in the game, unless the roll was
  made blind, as Midi-QOL can make a player's check: then only that it was made.
- **Hit dice** heal the character as dnd5e's rest dialog does: the die and their Constitution
  modifier, at least 1, or 0 under the 2014 rules. dnd5e's roll keeps the die where a player's die
  can't reach it, so it's written the other way round, coming to the same total. A hit die the
  character hasn't left is refused in the app, rather than said on your screen. Several spent at
  once, of one size or more, are one roll from the app, which dnd5e makes a die at a time, a card
  each, as on a short rest; they stop once the character is at full hit points, and aren't spent
  at all if they're there already.
- **A self-test** checks, as the game loads, that the player's dice reach the roll made for them
  and no other. If it fails, as it might with a module that rolls dice its own way, players' rolls
  stay in the app, and each campaign's Player actions tab says why.
- **libWrapper** is recommended: with it, the dice are wrapped alongside other modules' wrappers.
- **Players' own dice.** Players who roll physical dice can type what they show in the app instead,
  with [Manual Dice](https://github.com/lambersond/fvtt-manual-dice) on. Tick **Allow Players to
  enter dice results manually** on a campaign's Player actions tab, and each of its characters'
  players whose Foundry user has core's **Make Manual Rolls** permission, which Manual Dice's roles
  set, is offered a switch in the app's settings; once they turn it on, the app asks them for what
  their dice show for every roll, attack and damage. A character's player is the user whose
  assigned Character it is, or else its owners; the campaign's Players tab shows, for each
  character, who may (a keyboard), that they need Make Manual Rolls (a lock), or that it has no
  player (a crossed-out player), saying which on hover or focus. A change of role, permission,
  assigned Character or ownership reaches the app at once. The game makes the roll with those
  values as with dice rolled in the app, and its card is marked with a keyboard, "Entered by hand on
  Sending Stone", in place of the phone; the Gamemaster's own rolls in the app stay marked GM. A
  character with Elven Accuracy enters a third d20 for an attack with advantage made with an
  ability it's for, or, since app 0.42.1, skips it for Foundry to roll. A player's own Manual Dice
  toggle in Foundry lives in their browser alone, and plays no part in the app.
- **Ending a turn.** Players can end their turn from the app, and their companions' turns: the turn
  panel's **End turn**, or the Combat tab held for a second. It's Foundry's own Next Turn, made by
  your Foundry, so dnd5e's and Midi-QOL's start- and end-of-turn work happens as if you had clicked
  it. A turn that has moved on by then, as one ended already, isn't ended again. **Undo**, in the
  app's toast for a few seconds after, takes it back: your Foundry puts the turn back on you, with
  its turn events off, so nothing of the turn's change happens again; what did happen then (uses
  recovered, a recharge rolled, an effect that ended with the turn, Midi-QOL's saves and damage over
  time, initiative Midi-QOL rerolled at a new round) stays as it is, and so does whatever the next to
  act did meanwhile.
- **Initiative in another encounter, since 0.51.0.** An initiative from the app also goes into the
  character's or companion's own encounter on another scene, once that encounter has begun and is
  its scene's chosen one, whichever scene you're viewing. Before Begin Combat, only the encounter
  you have up takes it, as before.

The app's address must be able to answer the module's fetches of players' rolls, which only the
Sending Stone app, or a listener that says it can, is asked for; see
[PROTOCOL.md](PROTOCOL.md#rolls-from-the-app).

### Players' attacks and spells

Tick **Attacks, spells and features** too, and the campaign's players can attack,
cast their spells and use their features from the app: Fireball, Sacred Flame, Magic Missile, Cure
Wounds, Second Wind, Bless, Shield or Action Surge, from their actions, spells, features, inventory
or favorites, wherever the app lists them. They pick their targets from the combat, and
the spell slot, ammunition or attack mode, and tap it; then the app rolls its damage or healing,
with their dice, once the game has made the use, asking first for the kind of damage where it
offers a choice, as Chromatic Orb does. The item is used as in Foundry, spending its ammunition,
uses or spell slot; an attack is made with the d20s they rolled, at their target; and the damage or
healing is rolled on the same use, critical hit's dice included. Since 0.64.0 damage or healing that
anyone already rolled from that use's card in Foundry isn't rolled again from the app. A critical
hit's damage from the app follows dnd5e's Powerful Critical (its *Maximize Dice*), under Midi-QOL
too: Midi-QOL's "Choose critical damage" options apply to your own rolls in Foundry only. Since
module 0.33.0 only its dice are doubled, never a number, so a shortsword's `1d6 + 4` is `2d6 + 4`,
whatever dnd5e's Critical Damage Modifiers (its *Multiply Modifiers*) says: 0.32.0 doubled its
numbers too under that setting, `2d6 + 8`. The app shows whether an attack hit only where the game
shows players.

- **Without Midi-QOL**, dnd5e's own cards are posted, as the character's player: the use's card,
  naming the targets, the attack and the damage, linked to it. You roll the targets' saving throws
  and apply the damage, healing and effects from the cards, as usual. Self-only features, such as
  Second Wind, name their user. The card, its attack and its damage name the player's targets, not
  your targets of the moment, and the attack names its card, so that Damage pressed there rolls a
  critical hit's dice. Since 0.65.0 the attack is made with the ability the player's sheet shows,
  whatever ability the item was last used with in Foundry.
- **At themselves.** A use whose range is Self that still names a creature, such as a potion or
  Wild Shape, lets the player pick themselves, Self, among its targets, first for healing and the
  like. It's then made at their token in the combat, or else at their token on the scene you're
  viewing, or else, since 0.53.0, at their token in an encounter you don't have up that has begun
  and is its scene's chosen one, or else at the character, named on the card. Midi-QOL, which can
  target only a token your canvas draws, uses it then at the other targets or at no one, as before
  0.22.0, for you to apply to the character from the card; only where its Requires Targets needs a
  target is it refused in the app.
- **With Midi-QOL**, the use goes through Midi's workflow, as if the player had used it in
  Foundry: Midi checks the hit, rolls the targets' saving throws and applies the damage, healing
  and effects as you have it set up. The card is yours, spoken as the character, since Midi asks
  a card's author to confirm and apply. While it's made, your targets are the player's targets,
  then they're put back. With **Run players' attacks through Midi** off, attacks
  and spells stay in the app.
- **Targets you aren't viewing.** Midi can only target tokens your screen shows, on the level and
  scene you're viewing, so a use at any other is refused, and its player is told you aren't
  viewing their target. With **Allow targets off your screen** on, it's made anyway: the card
  names every target, Midi does what it does for those your screen shows, and you apply the rest
  from the card. Since 0.57.0 the same for an area's damage under Midi's Auto Target off, where Midi
  takes the area's targets from yours as it's rolled: refused while a target it was used at is on a
  level or scene you aren't viewing, and its player can send it again once you're back.
- **Areas are picked, not placed.** The module places no template as an area is used (you may place
  it from the card: Place area, below), and its targets are the combatants the player ticked.
  Since 0.55.0, under Midi-QOL, a spell whose area spreads from the caster is used only at those
  ticked too, though Midi still draws its circle around the caster where it places one. An area
  attack is one roll, and the app shows whether it hit each target, where the game shows players.
  Since 0.57.0, under Midi-QOL with Auto Target on as it's cast, the card of an area Midi doesn't
  place or target itself has no Place Template button: a template placed from it would have Midi
  target whoever is in it and count none of them hit.
- **Place area.** Since 0.61.0 such a use's or area attack's card has **Place area** for you, in
  place of dnd5e's Place Template: it places the area as dnd5e does, then says on the card who it
  catches, any part of a token's space counting, each pick in it, outside it or elsewhere, or, for a
  use at no one, everyone on the scene in it. **Select those inside** targets them; **Place again**
  places it anew, and moving it checks again. The damage stays on the player's picks: put right by
  hand who it lands on. Under Midi-QOL with Auto Target on it waits until the damage is rolled,
  unless the app rolls none of it; where the card still has Midi's own Place Measured Template, as
  where Auto Target was off as it was cast, it's beside it, and a line says which does what. Under
  Midi-QOL with Auto Target on, your targets are put back after it's placed. It isn't offered on a
  use made as it is (Finished in Foundry, below), whose card keeps dnd5e's or Midi's Place Measured
  Template, nor where dnd5e wouldn't offer you its own Place Template, nor under Midi-QOL for an
  area Midi places itself around the caster.
- **Spell slots.** A spell is cast with the slot the player chose, from those dnd5e's usage dialog
  offers, or else with its own level's, or the first one left at a higher level, as the dialog
  picks it. Upcast spells scale their damage as in Foundry, and their number of targets where
  that number is written as a formula, as dnd5e's own Bless is; a spell whose count is a plain
  number takes that many at every level. Since 0.56.0, an app that says so may send more targets
  than a use's count, as Foundry takes any number; under Midi-QOL a spell's count written as a
  formula (a feature's or an item's only where its activity overrides its item's target, as Midi
  reads it), or any count while Midi's Requires Targets applies, takes no more, as Midi refuses
  them, and the sheet tells that app which counts Midi holds beforehand. A spell cast from an item
  is cast at a level, not with a slot, as below. Since 0.59.0, to an app that reads it, a feature's
  or an item's use that spends a spell slot, such as Wild Companion's, names the slot, and where its
  activity scales by the slot's level, the player may choose a higher one, spent as dnd5e's usage
  dialog spends it; any other level is refused, with nothing spent. Since 0.61.0, to an app that
  reads it, one that gives a slot back, such as Font of Magic's Regain Spell Slot, names the levels
  it may give one back at, of those the character has slots of, and what each costs where that
  differs; the slot is given back at the level the player chose, and what else the use spends is
  worked out at that level, as dnd5e scales it, and refused where it's more than is left, with
  nothing spent. What else a feature's or an item's use spends with a higher slot is checked at that
  level alike.
- **Items with several activities.** Each of an item's activities can be used, as Foundry's
  activity dialog offers them: Hex's curse and its Bonus Hex Damage, Channel Divinity's choices, an
  unarmed strike's grapple. The app shows an item as its first activity, which for a spell is how
  it's cast, with the rest beneath it. An activity used after a spell is cast without spending a
  slot, such as Spirit Guardians' save each turn, is used at the level the player picks, slots left
  or not, as dnd5e uses it. Since 0.61.0, while the character concentrates on a leveled spell, not
  one an item casts, each of its activities after the first, such as Conjure Animals' save while its
  creatures fight, is used at the level the spell was cast at instead, whatever the player picks,
  spending no slot and beginning no concentration, under Midi-QOL too; an app that reads it shows
  that level. Since 0.64.0 one that would then cast the spell anew, pressed just as that
  concentration ends, isn't made, where the app says that it counts on the spell being held. While
  it's held, such an activity's damage on its own is rolled at that level too, for every app,
  offering no other. Since 0.62.0 the damage its row shows is that level's too, for every app, and
  since 0.63.0 so is a roll of its own, such as a utility's `1d8 + @item.level`, as shown and as
  rolled. Since 0.63.0 an app that reads it is also told the level the spell itself is held at, so
  that it can roll the spell's own damage again at that level. Under Midi-QOL that level is on the
  casting's chat card alone: the sheet goes again as Midi marks that card and as you delete it, and
  once it's deleted the spell's later activities are used at its own level, and the app asks the
  level for its own damage. Since 0.64.0 any other roll of an activity's own that reads its spell's
  level, such as the 2014 Sleep's, is at the level it was last used at, `5d8 + 2d8` with a 2nd-level
  slot, until the character uses anything else or rests, or the use's chat card is deleted; and a
  number of dice written as a sum, such as the 2024 Mirror Image's one for each image left, is
  worked out, so that the app can roll it. So is such a number in an attack's or a use's damage, as
  in the 2024 True Strike's, which then takes its player's dice.
- **Midi-QOL's names, since 0.55.0.** Midi-QOL's own names for an activity's kind, such as
  "Midi Attack", aren't sent where an activity has no name of its own: players see dnd5e's, and a
  free casting that dnd5e named from Midi's word reads as dnd5e names it without Midi, as a
  2024 Bless a feat casts for free reads "Use (free casting)". Any other name stored on the item
  shows as written, but in chat an item with one activity is named alone: dnd5e's 2014 Bless, whose
  one activity is stored "Cast", reads "Spell · Bless".
- **Spells cast from items.** A staff's, a wand's or a scroll's spells, cast with its Cast
  activities, are cast from the item, spending its charges, or using up the scroll, rather than a
  spell slot, as Foundry casts them. The app lists the item under each kind of action it has: a
  staff that strikes as an action and casts Silvery Barbs as a reaction is under Actions and under
  Reactions. Where the Cast activity lets the spell be cast higher for more charges, as a wand of
  magic missiles or fireballs does, the player picks the level from those dnd5e's usage dialog
  offers, each with the charges it costs; levels the item never has the charges for, such as a
  2014 wand's 8th and 9th, aren't offered, and one it hasn't the charges for now is refused before
  anything is spent. The spell's damage, targets and cost scale as Foundry scales them, and
  modules listening to dnd5e's hooks for a spell cast from an item are told the level.
- **A spell's later activities, cast from an item.** Once a spell is cast from an item, its other
  activities, such as Hex's Bonus Hex Damage or Spirit Guardians' save each turn, are listed beneath
  the item's Cast row in the app, as on the Spells tab, and used through dnd5e's copy of the spell,
  at any level the item's Cast activity offers. As in Foundry, one that spends no slot spends no
  charges either; any other spends the item's charges again.
- **Check activities.** A feature's or item's check activity, such as the Thief's Fast Hands or
  the Manacles' Bind, is used from the app as in Foundry: its card is posted with dnd5e's button for
  each check it calls for, spending what it spends, for the table to roll. The player can instead
  roll their own check, with their dice, against its DC, as the card's button rolls it, spending
  nothing, a tool's own bonus added for a check of the tool. A spell's check, such as Maze's, is
  its target's to make: the player casts the spell, and its card asks for it. A spell's checks
  with no activation of their own, such as the 2014 Entangle's Escape Plants, are listed after how
  it's cast, even where dnd5e lists them first; the 2014 Silent Image's and Disguise Self's checks
  to see through them, and Entangle's, spend no slot, not being the spell cast, though they're used
  at the level the player picks, as in Foundry. Since 0.65.0 a bonus the activity itself gives its
  checks is added too; one that throws dice, or a check whose button isn't *Visible to All*, is
  rolled from the card alone. One whose DC scales with the level it's used at is left to Foundry
  (since 0.61.0 a spell's is used as it is, from an app that reads that: Finished in Foundry,
  below); with Midi-QOL, the targets' checks are Midi's, rolled as Midi rolls them, and one Midi
  would have its user make at themselves, as a tool's, is refused in the app, Midi rolling it with
  Foundry's dice. Since 0.52.0 one on any ability your game has, such as Sanity, is offered to an
  app that reads them; to an older app, one with a check on any but dnd5e's six is left to Foundry
  whole.
- **Free castings.** A spell granted with uses of its own, such as Fey Touched's Misty Step, has
  dnd5e's free casting, a forward, which the app lists beneath it: cast from the app, it spends the
  use, never a slot, at the spell's own level, or a warlock's at their pact slots' level, as dnd5e
  casts it, and its card is the spell's. Since 0.62.0 the damage the app shows for it is at that
  level too, and since 0.63.0 a roll of its own. Repeats of the same free casting, as dnd5e gives a
  spell granted more than once, are listed once; forwards that each spend uses of their own are each
  listed. A forward to a transformation, an enchantment or a Cast activity, or one whose level may
  be chosen, is left to Foundry (or Wild Shape from the app, where the campaign allows it), and so
  is a free casting of a check that isn't the spell cast, as the 2014 Silent Image's. Since 0.61.0 a
  free casting of a spell's activity used as it is, below, is used so too, from an app that reads
  it, except one whose level may be chosen, or one of a check that isn't the spell cast, as above.
- **Enchantments.** An enchant activity, such as Magic Weapon, Shillelagh, True Strike, Sacred
  Weapon or Pact of the Blade, is used from the app on one of the character's own items: the player
  picks the profile, from those dnd5e offers at the level it's cast at, such as Magic Weapon's +2 at
  4th level, and the item, from those dnd5e's rules let take it, as a nonmagical weapon for Magic
  Weapon or a club or quarterstaff for Shillelagh. Its card is posted, with dnd5e's tray, spending
  what it spends, and the game applies it to that item as the tray would, tied to the
  concentration the spell began, its riders, such as Pact of the Blade's attack, included; the
  player's sheet then shows the item enchanted. Cast again on the same item, it replaces its
  enchantment rather than stacking another, and what was tied to the concentration it ends goes
  too, as a scroll of Magic Weapon read while concentrating on the spell. Left without an item, the
  card is posted for you to apply to an ally's weapon. One on its own item, such as a Flame Tongue's
  Engulf in Flames, is a switch in the app; used again while it's on, it's refused rather than put
  out at the cost of what it spends. Players can end the enchantments on their character's items
  from the app, as the item's owner can in Foundry with the ⟲ on dnd5e's card, an ally's Magic
  Weapon included, the ally's concentration going on; a magic item's template's, and a permanent one
  whose item is gone, stay. An item not identified yet is named as its player knows it. Where the
  game won't apply it once it's used, as when the item can no longer take it, it's left on the card
  for you; one whose concentration has ended by then isn't applied at all, as dnd5e's card no longer
  offers it. Choices made once, such as Eldritch Spear or Spell Mastery, and a magic item's
  templates, such as a Shield's +1, are left to Foundry; placing a summoned creature and
  transforming are yours to do, or Wild Shape from the app where the campaign allows it. A
  transformation into one set creature is used from the app for you to finish since 0.58.0, and one
  with a choice is cast from it since 0.59.0, Midi-QOL's own transforming its targets as it's cast
  (below).
- **Summoning.** Since 0.54.0 a summon activity, such as Find Familiar, Summon Beast, Conjure
  Animals or a Steel Defender, is cast from the app as dnd5e casts it, its slot or use spent and its
  concentration begun, and nothing placed. Where dnd5e's dialog would ask which creature, type or
  size, its card says what the player chose, "Chosen on Sending Stone: Owl (Fey)", and when its
  Summon button is clicked, on any browser, dnd5e's dialog opens with that chosen, for you to change
  or keep; then you place it as always. Allow Summoning and your players' roles don't matter, as
  when a player casts it in Foundry; a player whom Allow Summoning lets summon also sees the button,
  and may place it. One by Challenge Rating has its creature picked in dnd5e's compendium browser.
  A staff's, a free casting's, a companion's and a druid's form's are cast alike. With no scene up,
  Summon does nothing, as in Foundry; each click places the creature again. Since 0.58.0, to an app
  that reads it, the player of a summoning by Challenge Rating, such as the 2014 Conjure Animals,
  Conjure Fey or Wild Companion, may choose its creature in the app, from the campaign's **Summoned
  and transformed creatures come from**, on its Player actions tab (dnd5e's Monsters (SRD) and
  Actors until you choose): they see every creature there that fits, its name and statistics,
  whatever the compendium's sharing. Its card says it, "Chosen on Sending Stone: Wolf for 2 ×
  Challenge Rating of 1 or lower", and its Summon button has dnd5e place that creature, as many as
  the profile summons, without its compendium browser: Shift-click Summon to pick another, as the
  card reminds you. Another band picked in dnd5e's dialog, or a creature no longer in its
  compendium, opens the browser as before. A companion's summoning, one cast from an item and one
  used through another feature ask how many only: you pick the creature. Since 0.61.0 you may choose
  the creature alike from an app that offers it to you, from the same compendiums, its card saying
  so as for a player's; those that ask how many only still do.
- **Finished in Foundry.** Since 0.58.0, to an app that reads them, a summoning whose creature can't
  be found in Foundry, which dnd5e's Summon button couldn't find either, such as the 2024 Conjure
  Animals where its Spectral Animals aren't in your compendiums, and a transformation into one set
  creature, not by Challenge Rating nor Wild Shape's, are used from the app as they are: at no one,
  nothing chosen, their slot or use spent and their card posted, with no template, a spell's
  transformation naming the one creature it offers at the level it's cast at. You place the
  creature by hand, or press Transform on the card. A transformation by Challenge Rating or into one
  of several creatures, as dnd5e would ask which, isn't used as it is, nor is any where Midi-QOL
  makes the uses, as Midi transforms its targets as it's used. Since 0.59.0 an app that reads
  transformations with a choice casts those, and one offering several creatures only at a higher
  level too (below). From an older app those stay yours to use in Foundry, and one offering several
  only at a higher level is used as it is. A feature or an item that turns its user into one of
  dnd5e 6's own forms, which are effects on the user, is always yours to use in Foundry. A spell's
  transformation used as it is at a level where it offers anything but one creature is refused, with
  nothing spent; a summoning dnd5e offers no creature at its own level stays yours too. Since
  0.61.0, to an app that reads it, any spell's activity the app doesn't use itself, of any kind,
  dnd5e's or another module's, such as a teleport or an enchantment the app doesn't offer, and a
  free casting of one or an item's Cast activity of a spell that leads with one, such as a wand's,
  is used from the app as it is too, nothing chosen: dnd5e takes the first profile or enchantment it
  offers, and a transformation into one of several creatures turns into the first. Its card keeps
  Place Measured Template, for you to finish it with. A forward to a Cast activity, or one whose
  level may be chosen, and a free casting of a check that isn't the spell cast are still left to
  Foundry, above. Attacks and Midi-QOL's own transformations by Challenge Rating stay as they were.
  And since 0.61.0 one used as it is, from any app that sends them, is used at the targets the
  player picked, or themselves, named on its card, as any use is. Since 0.62.0, where Midi-QOL makes
  the uses, its own transformation, used as it is, is refused at no one only where Midi transforms
  only its targets, not one into one of its user's own forms, which dnd5e puts on its user; one on
  its user alone is cast at their character's token; and to an app that reads it, such a one says
  so, for the app to ask for a target before it's sent.
- **Transformations.** Since 0.59.0, to an app that reads them, a transformation with a choice is
  cast from the app: one by Challenge Rating, such as Polymorph, or one into one of several
  creatures at a level it's cast at, and where Midi-QOL makes the uses, its own, into one creature
  or several. The player picks its targets, or themselves, and the way it transforms, from those
  dnd5e's usage dialog offers at the level it's cast at, and for one by Challenge Rating the
  creature, from the campaign's **Summoned and transformed creatures come from**, as for a
  summoning: they see every creature there that fits, its name and statistics, whatever the
  compendium's sharing. It's cast as dnd5e casts it, its slot or use spent and its concentration
  begun, its card naming its targets; Allow Transformation and your players' permissions don't
  matter. dnd5e's own transforms no one as it's cast: select the tokens and press Transform on the
  card, as when a player casts it in Foundry. Where it offered more than one way, its card names the
  way chosen, "Chosen on Sending Stone: Riding Horse"; where the player chose a creature, it says
  so, "Chosen on Sending Stone: Wolf for Challenge Rating of 4 or lower", and its Transform turns
  the tokens you select into that creature without dnd5e's compendium browser: Shift-click Transform
  to pick another, as the card reminds you. With no creature chosen, one by Challenge Rating opens
  the browser as before. Midi-QOL's own transforms its targets as it's cast, as when a player casts
  it in Foundry: one by Challenge Rating is refused unless the player chose its creature, and one
  whose target is Self is cast at their character's token, refused where your screen doesn't show
  it, or it has none. One cast from an item, and a companion's, are cast with the way chosen, never
  the creature, and Midi's own by Challenge Rating not at all; a free casting of one stays yours.
  Its form is then as any other transformation's: the app shows it, and you return it in Foundry.
  Since 0.61.0, to an app that reads them, the sheet says which transformations are into set
  creatures, and names the creature one finished in Foundry becomes; and you may choose the
  creature of one by Challenge Rating from an app that offers it to you, as for a summoning.
- **Changed damage.** A right-click or long-press on damage in the app lets a player roll it at its
  highest, or add more of its first die, or make that die another size, as a versatile weapon or
  Toll the Dead has, as dnd5e's damage dialog would. The game rolls it so, with their dice, a
  critical hit's extra dice and critical damage included, such as a melee weapon's die more for
  Savage Attacks and a weapon's critical damage: the die added to is always the damage's own,
  never its critical damage's nor one it takes away, such as Reduce's or Ray of Enfeeblement's
  −1d4; damage that takes a die away isn't offered at its highest, which would take the most away,
  even damage the game rolls itself, such as a d3's; nor is damage with a die that explodes, or
  rerolls on its highest face, as `1d6x`, which Foundry would roll again.
  A description's damage too; see [Descriptions that roll](#descriptions-that-roll).
- **Damage on its own:** with the app's *Damage on its own* setting, a player's damage or healing
  roll with no attack or use made here posts dnd5e's card with no targets; select the tokens and
  apply it from the card's tray. With Midi-QOL it's the same card, outside Midi's workflow: nothing
  is applied until you apply it. Since 0.41.0 the player chooses as they roll a spell's level, a
  weapon's attack mode and its ammunition, and whether Foundry spends what the use would: the spell
  slot or the item's uses, the ammunition fired, a thrown weapon. Spent, it counts as the cast:
  concentration begins, and under Midi-QOL's Enforce settings a used Bonus Action or reaction
  refuses it, in a fight (the encounter you have up, or since 0.53.0 one you don't that has begun
  and is its scene's chosen one), and it marks one used. The app tells its player what was spent, or
  "nothing spent"; dnd5e's damage card here shows neither that nor the level, the mode or the
  ammunition. Since 0.61.0 a held spell's later part, such as the 2024 Conjure Animals' save's
  damage while its creatures fight, is rolled at the level the spell was cast at, whatever slot the
  player names, spending no slot and beginning no concentration, as its use is. Since 0.63.0 the
  damage or healing may be a number alone, with no dice to roll, such as the temporary hit points
  the 2024 Heroism gives each turn.
- **Nothing asks you, where it can be helped.** An enchantment's profile and item are chosen in the
  app, so dnd5e's usage dialog never opens. Area attacks Midi targets itself around their user,
  placing a summoned creature, transforming (but Wild Shape from the app where the campaign allows
  it) and other activities dnd5e asks about, Midi's Active Defence, a used
  reaction or bonus action Midi enforces (in the encounter the creature fights in: the one you have
  up, or since 0.53.0 one you don't that has begun and is its scene's chosen one, where the module
  marks it itself and takes the mark off at the creature's next turn there), and an activity set to
  always show Midi's dialogs or to ask which effects to apply are refused in the app with a reason.
  Wild Shape follows Midi-QOL's Enforce bonus actions since 0.41.0: refused once the Bonus Action is
  used in a fight (likewise), and marked on the form, or on the character after a return. Midi may
  still ask you what it would in Foundry, such as a target's reaction, an optional bonus or
  confirming ammunition or damage; the player is told it took too long, then that it was made once
  you answer.
- **Dice So Nice** doesn't animate a Midi attack while your tab is hidden, which would hold Midi's
  workflow until you came back.

### Concentration, charges and Heroic Inspiration

- **Ending concentration.** With **Players roll in the app** ticked, attacks or not, a player can
  end one of their character's concentrations from the app, as dnd5e's Break Concentration does:
  through dnd5e, so a module may still keep it, and what depends on it, such as Bless on their
  allies, ends too, deleted by your browser. Nothing is posted in chat, as dnd5e posts nothing, so
  the Gamemaster's page in the app doesn't offer it.
- **Spending charges.** With **Attacks, spells and features** ticked too, a player can spend a
  feature's, item's or activity's uses, or an old-style resource, directly, such as two Sorcery
  Points, a Luck point or a staff's charge, as they would on dnd5e's sheet, whether or not their
  attacks can be made now. Never a spell's own uses, which casting it spends, an item not identified
  yet, or a potion's, scroll's or other item's that's used up as it runs out, which only using it
  should spend. Since 0.58.0 a use spent can be restored from the app, from the count the player
  saw, with a line in chat; nothing else is given back.
- **Recharges.** A spent Recharge 5–6 can be rolled from the app.
- **Heroic Inspiration.** With the same switch, a player can use or gain Heroic Inspiration, as
  dnd5e's sheet header toggles it.
- **Spell slots.** Since 0.42.1, with the same switch, a player can spend one of their character's
  spell slots, or restore one, from the dots on the app's Spells tab, in Spell slots at the top of
  its Actions tab, or on a spell-slots favorite, one at a time, asked first, as dnd5e's sheet's pips
  do; Pact Magic too. One the count of which changed in Foundry meanwhile is refused, and none while
  the character is in Wild Shape.
- **A line in chat.** dnd5e posts nothing for what's changed on its sheet, so each spend, and each
  use or gain of Heroic Inspiration, posts a line as the character, such as "Spends 2 · Sorcery
  Points", "Gains Heroic Inspiration" or "Spends a spell slot · 1st Level", never how many are left.
  One you make from the app's Gamemaster page is marked "GM" on its card, as your rolls there are.

### Preparing spells

With **Attacks, spells and features** ticked, a player can prepare one of their character's spells
from the app, or unprepare one, from its menu: on the app's Spells tab, among their favorites, or, to
unprepare it, on the Actions tab, as dnd5e's sheet's Prepare and Unprepare do: a spell already on the
character's sheet whose casting prepares, above cantrip level, not always prepared and not cast from
an item. It works while you, the Gamemaster, have the game open, as every roll from the app does.
Nothing limits how many, as dnd5e limits none. Nothing is posted in chat, as dnd5e posts nothing, so
the Gamemaster's page in the app doesn't offer it; nor while the character is in Wild Shape. A new
spell is still added in Foundry. The app is also sent each spellcasting class's count, as dnd5e's
sheet shows "Prepared 5 / 6" beside its spell save DC, so a player sees what they're swapping
against; it moves as spells are prepared, from the app or in Foundry.

### Moving items and coins

Tick **Players move items and coins** on a campaign's **Player actions** tab, and its players can
move things from the app as they would by dragging between sheets in Foundry, whether or not their
rolls are made here. It needs D&D Fifth Edition, and an app that takes moves; the tab says so where
either is missing.

- **Taking from and giving to a party.** A player takes items and coins from one of the campaign's
  parties into their own character, or gives from their character to it, where their Foundry user
  is **Owner** of the Group actor, as Foundry needs to change a group's inventory. With Observer they
  see the party's sheet but move nothing.
- **Sending to another character.** A player gives from their own character to any other of the
  campaign's characters, which needs nothing of its owner, as a trade at the table needs none.
- **Sending from a party.** Since 0.32.0, a player whose Foundry user is Owner of a party can send
  its items and coins to any of the campaign's characters, or to another of its parties they own;
  "Sends 20 gp from The Iron Company to Vex".
- **Distributing a party's coin.** Since 0.32.0, a party's Owner can share one kind of its coin
  among its members that are the campaign's characters, each the same whole share; what can't be
  shared evenly stays with the party: "Distributes 100 gp among Bram, Lia, Thorin, and Vex (25 gp
  each); 3 gp stays with The Iron Company". Its members changing in the meantime stops it.
- **Handing out coins.** Since 0.49.0, a player can give a set amount of their own character's
  coins to each of the campaign's characters they tick, and since 0.51.0 to the parties they own
  too, one or several at once: **Give**, on the Inventory tab's Currency row. The total is taken
  from the giver as coins [taken away](#adding-and-taking-away-coins) are, other coins paying where
  they're short of one, unless **Pay with other coins when a character is short of one** is off. For
  a character, no line is posted for everyone: each character given coins is whispered what they
  received, "Vex received 200 pp and 50 gp from Thorin", you and any other Gamemaster of the world
  are whispered one message with all of it, "Thorin handed out 200 pp and 50 gp each to Vex, Bram,
  and Lia: 600 pp and 150 gp in all", and the giver's player sees each of them. A party given coins
  has its line for everyone, "Gives 2 gp to The Iron Company", as a give to it always has; your
  message names it too, and is sent only where a character was given coins. A character no player
  owns is whispered nothing, though your message names it. A giver with no one player of its own,
  one no player owns, or one several own with none of them having it as their character, is written
  for by you, as its rolls are: its own players then see none of these messages, only you and each
  one given.
- **You** can move anything between the campaign's characters and parties from the app's Gamemaster
  pages, party to party too, distribute any party's coin, and hand out a character's coins at its
  page. The switch counts for your moves too.
- **What moves.** Part of a stack, or all of it; a container whole, with everything in it, as dnd5e's
  drop moves it. Each item arrives unequipped and unattuned, what a container held too, with its
  uses, effects and identification. A potion joins a stack of the same potion, but never an
  unidentified one, one with uses spent or one enchanted. Coins are moved exactly: never more than
  there are, and dnd5e 6's fractions stay as they're written; coins handed out, as above, to
  characters and since 0.51.0 parties, are taken from the giver as coins taken away are. An item in
  a container that hides what it holds, or deeper than five containers, isn't offered.
- **A line in chat** for each move, as the character who moved it, for everyone, such as "Takes 50
  gp from The Iron Company" or "Gives 2 Potion of Healing to Vex"; yours marked "GM". Coins given to
  characters, as above, are whispered instead; a party's is for everyone.
- **One at a time.** Moves are made one after another, so two players taking the last potion at once
  never both get it. A move is written in steps, the copy before the original is deleted; one that
  fails, or that another module stops, puts back what it can and moves nothing more. A browser
  closed between them can leave an item on both sides, or coins on neither, which the sheets show,
  for you to put right.

### Removing an item

A player can remove an item from their own character in the app: right-click it, long-press it, or
press the context-menu key on it, then **Remove…**, and confirm. Part of a stack lowers how many
there are; all of it deletes the item, and a container with everything in it. Should how many there
are change before it's made, as when a potion is drunk meanwhile, it isn't removed, and the app says
so. There's no switch: it works under D&D Fifth Edition wherever the app takes it, whether or not
players' rolls and moves are made here. Each removal posts a line in chat as the character, such as
"Removes 2 Potion of Healing"; yours, from a character's page in the app's Gamemaster view, is
marked "GM". Removals are made one at a time with moves, so an item on its way is never also
removed. An item in a container that hides what it holds isn't offered.

### Adding and taking away coins

Since 0.49.0 a player can add coins to their own character in the app, or take them away, as when
you say "you're paid 5 gp" or "that costs 5 gp": **Add or remove**, on the Inventory tab's
Currency row, then how many of each coin. **Allow Players to add and take away coins from the app**,
on the campaign's Player actions tab, is **on by default**, for campaigns saved before 0.49.0 too,
apart from players' rolls and moves, under D&D Fifth Edition; untick it to keep coins yours.
You can do the same from a character's page in the app's Gamemaster view. The switch counts for your
changes from the app too; in Foundry the sheet is yours as ever. A party's coins and a companion's
aren't changed this way.

- **A line in chat** for each change, as the character, for everyone: "Thorin received 5 gp",
  "Thorin paid 5 gp"; yours marked "GM".
- **Short of a coin.** Taking away more of a coin than the character holds breaks a larger coin, the
  nearest first, and gives the change back in the fewest coins, never in electrum unless electrum
  is what's taken: 5 gp from 3 gp and 2 pp leaves 1 pp and 8 gp. With no larger coin left, smaller
  coins pay, the largest first: 5 gp from 2 gp and 40 sp leaves 10 sp. Only an amount worth more
  than all the character's coins is refused. The line says the coins asked for; the app says which
  others went. The rates are dnd5e's own; a coin your world gave no rate is never broken, never pays
  for another and never comes back as change, and one your world made worth the same as another pays
  for it one for one. Every sum is made in whole coins, so where your world's own rates don't divide
  one another, as coins of 4 and of 6 to the gp, an amount the coins are worth can be refused too;
  dnd5e's own rates always divide.
- **Pay with other coins when a character is short of one**, beside it, is on by default too: untick
  it, and taking away more of a coin than the character holds is refused.
- **What's written.** Only the coins that change, in one update, so dnd5e 6's fraction of a coin
  stays, as it's written: 10.7 gp less 10 leaves 0.7. Changes are made one at a time with moves, so
  coins on their way to another character are never also taken away. Nothing while the character is
  transformed, as by Wild Shape.

### Favorites

A player can add to their character's favorites from the app, and remove from them: right-click,
long-press or press the context-menu key on an item, one of its activities or an effect, then
**Add to favorites** or **Remove from favorites**; and on any of those among the favorites,
**Remove from favorites**. They're dnd5e's own favorites, so the character's sheet in Foundry
shows them too, and a new one goes last, as dnd5e adds it. There's no switch: it works under
D&D Fifth Edition wherever the app takes it, whether or not players' rolls are made here.
Nothing is posted in chat, as dnd5e posts nothing, so only a character's player does it from the
app. Skills, tools and spell slots are made favorites in Foundry. Since 0.47.0 a player can put
their favorites in order from the app too, and Sending Stone writes dnd5e's own order of them, so
the character's sheet in Foundry shows the same order; the old-style resources dnd5e lists first
stay first. An order made from a sheet older than Foundry's, as where a favorite was added or moved
in Foundry a moment before, is refused, and the app shows Foundry's order; none is made while the
character is in Wild Shape.

### Journal notes

Players keep journal notes in the app: a Journal card on their character's Biography tab, and on
their party sheet's Description tab, opens the journal. Each character's notes are a journal in
Foundry that only its owners and you can see; a party's are a journal its members can read, each of
them owning the notes they wrote. A character or party in two campaigns has a journal for each. A
chapter is a page whose title is a level 1 heading, and each note a page whose title is a level 2
heading, written in Markdown, in a "Sending Stone notes" folder. Notes written while Foundry is
closed reach it the next time you're connected. A note changed in Foundry while a player's edit of
it waited keeps Foundry's version, and the player chooses whether to use theirs. Change the notes in
Foundry as you like: notes and chapters you add there show in the app, and a deleted one goes from
it. Deleting chapters is done in Foundry. To add a note rather than a chapter, set the new page's
Level to 2. Anyone in the party puts the notes of a chapter, or the notes in no chapter, in order
from the app; Foundry keeps that order, and a note added or moved goes last in its chapter. The
journal's page list is locked against dragging: unlock it to reorder there, and the app follows.
When you delete or reorder notes in Foundry, the app's journal says you changed it, and when; it
can't while no Gamemaster is connected. Keep the journal's pages in the Markdown editor: a page
edited in Foundry's other editor is shown read only in the app. A page you hide from some of the
journal's players isn't shown in the app at all. A secret you write stays in Foundry wherever a
player couldn't read it there: in a party's journal, and on a page of a character's journal that its
players don't all own. There's no switch.

**Tidy 5e Sheets' journal**, since 0.44.0. Under D&D Fifth Edition, the entries a character's
players keep on the Journal tab of [Tidy 5e Sheets](https://foundryvtt.com/packages/tidy5e-sheet)
show in the app too, read only, in a section of their own at the end of the character's journal,
each marked as Tidy's, in Tidy's order: the current sheet's entries, then the five boxes of Tidy's
Classic sheet (Persons of Interest, Locations of Interest, Quests, Miscellaneous and Journal
Entries), which Tidy 13 still offers and Tidy 14 keeps on the character but no longer shows. Change
them in Foundry, on the character's Journal tab, as ever: the app shows the change within a few
seconds, and nothing it does ever writes Tidy's entries, or anything else of Tidy's. They're read
off the character itself, so they still show while Tidy is turned off, or once it's uninstalled,
the app saying they can't be changed until it's back; and from the character, never its Wild Shape
form, whose Journal tab dnd5e doesn't carry back when the form ends. Their secrets go to the app
only where a player owns the character, as on your own journal's pages. Tidy keeps no dates for its
entries: the app shows when it first saw each, and when it last changed. A character's Tidy journal
of more than 400 entries, or larger than the app takes, isn't sent, and you're told so once.

### Dishes from the Magical Recipe Book

Players who cook in the Magical Recipe Book can send the dishes they eat there to your game. Turn
**Dishes from the Magical Recipe Book** on for a campaign, on its Player actions tab: it's off by
default. A player makes a link code on their character's page in the app and pastes it into the
cookbook; each dish they eat there then reaches you as a chat card the campaign's players see too,
whose buttons only Gamemasters have, whether or not players' rolls are made here, and waits for a
Gamemaster to be connected. The card says what the dish does, who cooked it and through whose link
it came. **Apply…** (or **Who ate it…** for a standard dish, which has no effect) asks you who ate
it, the sender ticked; **Set aside** says nobody did. Since 0.46.0 the dialog names beside each
character its players: those who own it by name, else the player it's assigned to, never every
player who reaches it through All Players. Each character you tick gets one effect holding what the
dish does, for 24 hours of game time: one dish at a time, a new dish replacing the last, the same
dish never twice. Its dice were rolled once, in the cookbook, so everyone who eats it gets the same,
and the card says what was rolled. What the module can't apply by itself, the card lists, for you to
apply by hand. A dish that raises maximum hit points heals by as much, and a long rest wakes the
character at the raised maximum; a dish's exhaustion is added once and stays until rests remove it.
The player's page in the app shows what became of each dish. Tested with dnd5e 6.1.2.

### Players' own effects

Turn **Allow Players to disable & remove their own active effects** on for a campaign, on its Player
actions tab, and its players can turn off and delete, from their character's Effects tab in the app,
the effects their party put on their own character: those from a spell or feature of a character a
player owns, their own or an ally's, such as an ally's Bless or Invisibility, and a dish's; their
own Rage too, which on dnd5e 6.1 is on them only once it's applied, as from its card. They can also
turn off an item's own temporary effect, one that works from the item with nothing applied, but
never delete it, which would change the item for good. They turn back on only what they turned off
from the app: an effect you turned off stays off. Never an effect from a monster or an NPC, one made
on the character's sheet, such as a boon or curse you gave them there, a condition, or a
concentration, which they end with End as before, nor what their own concentration keeps up on them.
It's off by default, apart from players' rolls, under D&D Fifth Edition. Nothing is posted in chat;
the change shows on the character's sheet, in Foundry and in the app.

### Wild Shape

Turn **Allow Players to use Wild Shape from the app** on for a campaign, on its Player actions tab,
and a 2024 druid's player can, from the app, choose the Beasts their druid knows and change into one
and back, a use of Wild Shape each time, by the 2024 rules: 4, 6 or 8 known forms by level, the
Challenge Rating the druid's level (or the Circle of the Moon) allows, no Fly Speed before level 8,
one known form replaced after each Long Rest. **Beasts come from** lists the world's Actor
compendiums; the players see the names and statistics of the Beasts in those you tick, dnd5e's 2024
Actors by default. Known forms are kept on the druid's own Wild Shape feature, as dnd5e's linked
forms ("By Direct Link"), so dnd5e's sheet and Tidy 5e offer the same ones in Foundry in place of
their Challenge Rating browser. Since 0.54.0 a form put there in Foundry from anywhere else, another
Actor compendium or one of the world's actors, is used from the app too, with its statistics, where
each of the druid's players could use it in Foundry: the druid theirs, the form shared with them as
Observer, dnd5e's **Allow Transformation** on, and their **Create New Actors** permission. Any other
is shown by name with why, and used only in Foundry. One outside the rules, from anywhere, is used
only in Foundry.

A change is dnd5e's own, with its Wild Shape preset, on your Foundry, with no dialog on your screen:
the druid's linked tokens become the form on every scene, not only the one you're viewing, and a
line goes to chat, such as "Elowen uses Wild Shape and becomes a Wolf." Since 0.60.0 it says "a" or
"an" as the form's name is said, "a Unicorn" or "an Honor Guard", where before it went by the first
letter. Wild Shape ends as the rules end it: when its hours of world time run out, or the form drops
to 0 hit points or is Incapacitated, while your Foundry is connected; and on a return, from the app
or in Foundry, what the druid spent or gained in form, uses, hit dice, spell slots, conditions,
effects others put on the form and the like, is kept, and an effect taken off the form is taken off
the druid, on top of anything done to the druid meanwhile, such as a party's Long Rest. Only a form
dnd5e made of the druid is followed, ended or returned: a player's own actor flagged by hand to look
like one never is. It's off by default, apart from players' rolls, under D&D Fifth Edition.
A 2014 druid's Wild Shape stays in Foundry, and so does any other transformation's form, such as
Polymorph's, cast from the app since 0.59.0 or not: the app shows the form, and you return it in
Foundry.

The form's sheet tells the app which of its abilities are the creature's, as dnd5e took their
scores from it: in Wild Shape the physical ones and, since 0.52.0, any your world adds with no
type, whose score dnd5e never keeps; and since 0.52.0 none under a transformation that keeps the
character's whole self, as Appearance does, where before it named every one.

### Hit points

Since 0.44.0 a campaign's players can set their character's hit points and temporary hit points from
the app, as they could on its sheet here, for what happens outside any action ("you fall through the
floor and take 4 damage"): their own character's, its Wild Shape form's while it's shaped, and their
companions'. **Allow Players to change their hit points from the app**, on the campaign's Player
actions tab, is **on by default**, for campaigns saved before 0.44.0 too, apart from players' rolls,
under D&D Fifth Edition; untick it to keep hit points yours. It's just the numbers, one
update on your Foundry: no damage types, resistances, rolls or Midi-QOL workflow, and nothing posted
in chat; the change shows on the sheet and in dnd5e's floating numbers over the token. A change is
made only from the numbers the player saw: if they changed in Foundry meanwhile, it's refused and
the app shows them as they are. dnd5e still does what it does for any change of hit points: it asks
for a concentration check when they go down, asked in the app where the campaign asks its players
for their saves, resets death saves on the way up from 0, and applies its downed conditions in
combat where its Auto-Apply Downed setting asks; and, where **Allow Players to use Wild Shape from
the app** is on, a 2024 druid's form set to 0 ends, as at 0 any other way. The Gamemaster's page in
the app doesn't offer it: you change hit points here.

### Other creatures' health

Since 0.50.0 a campaign's players can see in the app how hurt the other creatures in a fight are.
**Allow Players to see other creatures' health in the app**, on the campaign's Player actions tab,
is **off by default**, for campaigns saved before 0.50.0 too, apart from players' rolls, under D&D
Fifth Edition. With it on, each creature in a fight that isn't the party's shows one word on
its row of the app's Combat tab, and in the turn panel on its turn: **Unhurt** at its maximum,
**Hurt** below it, **Bloodied** at dnd5e's Bloodied threshold (half its hit points, unless an effect
on the creature changes that; never a vehicle) and **Down** at 0. Temporary hit points don't count,
as in dnd5e. Where dnd5e's *Bloodied Status* is *Never Display*, Bloodied isn't used: Hurt instead.
*Only Display for Friendly Tokens* doesn't hide it: the switch is your own permission for the app.
Tick **Show their hit points too**, nested under it and off by default too, and those creatures show
their hit points instead, out of their maximum and with any temporary hit points, as the party's do;
it gives away how much each can still take.

The party is the campaign's characters, their companions and any creature a player owns: their rows
show their hit points as before, never a word. Never shown: a hidden combatant, a creature whose
token is hidden from players or Secret, or one of any other disposition; a combatant with no token
is shown. A creature that changes sides follows its token and its owner: turned Secret or hidden, it
loses its word; given to a player, it's the party's. **GM-only details** still sends every
combatant's hit points, but the app shows another creature's only beside its word, where both
switches allow it, and so never a Secret or hidden one's.

The words follow the game: a quarter of a second after the creatures in a fight, their tokens and
their effects stop changing, what each campaign's app would be told of them now is compared with
what it was told, and a combatant that differs is sent again, the party's own too, so their hit
points on the Combat tab no longer wait for the next turn. An app before 0.50.0 is sent none of
this, and a campaign whose app doesn't show other creatures' health yet says so under the switch.

### Hit, miss and save results

The app shows whether an attack hit each target, and whether a creature saved or passed a check,
only where Foundry shows players, as Midi-QOL changes it; or since 0.31.0 always, with **Hit/miss
and save results in the app** "Always show them to players" in General. Under each campaign's title, Manage
Campaigns says what players see in chat now, from the settings below, and the campaign's Gamemaster
sees the same in the app.

- **dnd5e's attacks:** while dnd5e's **Attack Result Visibility** is "Show only results" or "Show
  results & target ACs" (under **Configure Visibility** in dnd5e's system settings). A target
  under total cover is missed, as dnd5e's card draws it. With Midi-QOL active, dnd5e's card draws no
  hits and misses of its own: only an attack at one target is told, by whether its total is colored
  as a hit, while Midi's **Color code Hit/Miss/Save Display** is on and **Only highlight
  critical/fumble hits** off.
- **Saves and checks,** whatever asked for them: dnd5e's save card, a roll request, a
  concentration card, Midi-QOL's card, a description's link, or nothing. dnd5e's **Challenge
  Visibility** decides by whose card it is, or whose roll where there's no card: "Show all" shows
  everyone; "Show only from other players" shows everyone a player's and no one the Gamemaster's;
  "Hide all" shows only the player whose card or roll it is, and the app tells only their
  characters. dnd5e's default Challenge Visibility ("Show only from other players") already shows
  everyone whether each creature saved against a save card a player posted, and so does the app.
  With Midi-QOL active, only while Color code Hit/Miss/Save Display is on and Only highlight
  critical/fumble hits off: otherwise Midi takes dnd5e's success and failure off every roll.
- **Midi-QOL's cards,** told to everyone who can read the card, whoever it's whispered to:
  - hits and misses once Midi has checked them, with **Auto check if attack hits target** "Check -
    all see result" and Attack Result Visibility showing results;
  - for an attack at one target, with Auto check if attack hits target "None" or "Check - all see
    result", also by the color of its total against the target's armor class, with Attack Result
    Visibility showing results, Color code Hit/Miss/Save Display on and Only highlight
    critical/fumble hits off; and on the Gamemaster's, by Midi's own hit and miss words, under
    **GM Attack Roll Display** "Hit/Miss Only" or "Hit/Miss/Critical/Fumble", whatever Attack
    Result Visibility is;
  - who saved, under **Auto check Saves** "Save - All see result only", "Save - All see result +
    save total" or "Save - All see Result + Rolls": a player's character where Challenge
    Visibility is "Show all" or "Show only from other players", any other creature only under
    "Show all", whoever's card it is. Against an attack's save nobody it missed is told as having
    failed, and with Auto check if attack hits target "None", where Midi doesn't say whom it hit,
    nobody at all: only who saved.

Out of the box, dnd5e's Attack Result Visibility ("Hide all") hides every hit and miss, and Midi's
Auto check Saves ("Off") every save on its cards, so turn those on to see them in the app, or set
**Hit/miss and save results in the app** to "Always show them to players". Then players see every
target's hit or miss, and every save and check's success or failure, in chat and on their own rolls
from the app, whatever those settings show them in Foundry; but never a target's armor class or a
DC, which still need GM-only details, nor a roll Midi shows players as "??". Whispers and blind
rolls still go only to those who may read them, and the Gamemaster's rolls on Midi-QOL's cards are
trimmed as Midi has them. Where Midi's Auto check if attack hits target is "None", which checks no
hits, each target is judged against the armor class Midi writes on its card, so a Shield cast after
the roll isn't counted; Midi records no saves on its card under Auto check Saves "Off", so those
show only where they're rolled, as dnd5e's. With Gamemaster-only information off, the Gamemaster's
attack and damage rolls on Midi-QOL's cards arrive trimmed as Midi-QOL's GM Attack Roll Display and
GM Damage Roll Display show them to players, and since 0.65.0 so does such a roll on any other
message, as a macro's, but not on dnd5e's own card of it; a save Midi rolls for a creature no player
owns comes with no more of its number than Auto check Saves shows players. With **GM-only details**
on, every result is sent, whatever Foundry shows players, as armor class is, and every roll whole;
where Midi checks no hits, by each target's armor class too.

### Saves the game asks for

Tick **Save and concentration prompts** too, and the campaign's players are asked in the
app for the saving throws the game asks of their characters, wherever Foundry waits for a player to
click one on a chat card. The app shows the request on every tab of the character, and the player
rolls it there; the game makes it with their dice, as if they had clicked the card's button, so
the card shows whether they saved.

- **What asks.** dnd5e's concentration check after a concentrating character takes damage; a spell
  or feature that calls for a saving throw, at each character it targets; and a saving throw or
  concentration check you request in chat from an enricher, such as `[[/save dex 15]]`'s request
  link, at every character whose player can read it. A request a player asks the table for from
  the app asks no one; see [Descriptions that roll](#descriptions-that-roll).
- **Only what the player could click.** A card whispered to you alone asks no one. The DC, and
  whether they saved, are shown in the app only where dnd5e's Challenge Visibility would show the
  player on the card.
- **A failed concentration check ends concentration**, all of it, as dnd5e's card does. Players can
  also end a concentration from the app themselves; see [Concentration, charges and Heroic
  Inspiration](#concentration-charges-and-heroic-inspiration). Once a character no longer
  concentrates on what dnd5e's concentration card asked about, however it ended, the card asks
  them nothing more, even once they concentrate on something new. Midi-QOL's own concentration
  cards are left to Midi.
- **With Midi-QOL** checking saves, the saves it asks of a character are asked in the app while
  the character is open there: a monster's or your spell's save, check or skill check, a player's
  own spell from the app that catches them, a concentration check in Midi's "chat" or "item" mode,
  and an OverTime effect's turn save or check, such as Athletics to escape. Midi decides how it's
  rolled: the app shows Midi's advantage and DC, as Midi would show them, a concentration check's
  with Midi's own flags for concentration, and the player rolls it with their dice, Midi's bonuses
  with it; a save Midi fails or passes by itself isn't asked. What Midi makes of it, the damage,
  ending concentration or removing the effect, is Midi's as ever.
  - **Not open in the app?** Midi goes its own way at once, as you have it set up. Open, it waits a
    minute for the answer, then goes its own way; it waits as long as Midi's Player Save Timeout
    where that's shorter and Midi asks the player in Foundry too.
  - **Asked in Foundry too.** With Midi's Player Roll Saves at "chat", or a dialog setting, a player
    in Foundry is asked there as well: whichever they answer first counts. Answered in the app,
    Midi's chat request is deleted, or its roll dialog closed on their screen, so that Midi's Player
    Save Timeout doesn't roll the save again there. An answer from the app that fails leaves the
    save to Midi, its Player Save Timeout still counting from when Midi asked.
  - **A spell from the app** with no attack or damage, such as Hold Person, is made once a save it
    asks waits on the app, so other players' Midi spells from the app aren't held up a minute.
  - **Only on your browser.** Saves of a workflow on a player's browser, such as their spell cast in
    Foundry at another character, or on another Gamemaster's, aren't asked; nor a concentration card
    Midi posts on a player's browser; nor what Midi has Monk's TokenBar, Flash Rolls or Epic Rolls
    ask, or an OverTime effect's action save. A concentration card held for the app when you reload
    is rolled as Midi would once you're back.
  - With its Concentration Check at "chat only", dnd5e's card is posted, and the player is asked as
    for any card; Midi ends concentration after a failed check, as you have it set up. A save card
    of Midi's own workflow never asks as a card too.
- **Ten minutes.** A request waits ten minutes, or until its card is deleted or the save is rolled
  from it in Foundry.
- **A character in Wild Shape**, or transformed otherwise, is asked for the saves the game asks of
  the form, since 0.40.0: a card at the form's token, the form's concentration check, or Midi-QOL's
  save of it shows on the character's own page in the app, the player rolls it there, and the game
  rolls it on the form, whose save it is, closing the character's request. Where the form has ended
  before they answer a card at it, the game rolls the save on the character, since 0.65.0; before,
  it was refused.
- **Companions**, since 0.41.0, with an app that reads them: the saves the game asks of a companion
  are asked in the app, on its own sheet, as a character's are, and the character's sheet says so; a
  Gamemaster's request in chat asks the characters only. A card at a companion asks it where every
  one of its characters' players can read the card; its concentration card asks it whoever it's
  whispered to, so a familiar you summoned with a character's spell is asked of that player; with
  Midi-QOL, Midi waits while one of its characters is open in the app. The save is rolled on the
  creature, as its character's player, so two wolves placed from one Wolf are each asked and each
  answered alone. Hide or delete a companion's token and what it was asked closes at once, Midi's
  going its own way.

### Descriptions that roll

With **Players roll in the app** ticked, players can act in the app on what their
character's descriptions call for: a spell's "DC 15 Dexterity saving throw", a cloak's "DC 15
Strength (Athletics) check" or "8d6 fire damage", dnd5e's save, check, skill, tool, damage and
healing links, or a `[[/r 1d4]]` in their biography. The conditions a description names, such as
Prone, are marked in every campaign, for the app to show their rules.

- **Asking the table.** A player can ask the table for a description's saving throw or check:
  dnd5e's own roll request card is posted in Foundry, from their character, naming where it's from,
  such as "Roll Request: Staff of Fire", for you to roll for the creatures it calls on, with a
  button for each ability, skill or tool it offers, as your own request from the link would have.
  No one is asked in the app, and anyone in Foundry may click it, as on a request you post. A
  character can ask once in 10 seconds, and for the same link once in 30. Never for one in a secret
  section of the description, which the card would show everyone. One whose DC its author hid
  (`hideDC`) is asked for with no DC, so that the card gives none away: you judge the rolls.
- **Their own save.** A player can roll the save themselves, with their dice, against its DC, as if
  they had clicked it in the description, so the card shows whether they saved; against one its
  author hid too, which the app is never told. A concentration check is rolled as one, with War
  Caster and the like, with the character's own concentration ability where the link names none,
  and against 10 where it has no DC; a failed one leaves ending concentration to you, as dnd5e's
  link does, or to Midi-QOL as you have it set up.
- **Their own check.** Likewise a check: the player picks one of the checks it offers, such as
  "Strength (Athletics) or Dexterity (Acrobatics)", and it's rolled as dnd5e rolls it from the
  link, with the ability the link names, against its DC, so the card shows whether they passed. A
  tool needs no proficiency, as in Foundry, and a skill checked using a tool, under the 2024 rules,
  gets the higher of the two proficiencies, and dnd5e's advantage where the character is proficient
  with both: Foundry rolls the second d20, and the game's total counts. A check activity's own
  check, such as Fast Hands' Sleight of Hand, is rolled the same way, against the activity's DC; see
  [Players' attacks and spells](#players-attacks-and-spells).
- **Damage and healing**, with **Attacks, spells and features** ticked too, are
  rolled with their dice, on a card naming where they're from, such as "Starry Wisp (Staff of
  Fire)" for a spell an item casts, and no targets: you apply them from the card, as from dnd5e's
  own link. With Midi-QOL, it's the roll alone, outside any workflow, and it's offered even with
  **Run players' attacks through Midi** off. A link whose dice your world can't
  plan for the player, such as a d3's, is left as text.
- **A critical hit's, and changed.** A right-click or long-press on a description's damage lets the
  player roll it as a critical hit's, as when they hit with it on a natural 20, or change it as they
  would an attack's damage: at its highest, with more of its first die, or that die another size,
  the die added to never one it takes away, as the −1d4 of `3 - 1d4 + 2d6`, and damage that takes a
  die away never at its highest. Healing can be changed, but is never a critical hit's. The game
  rolls a critical hit's as dnd5e's settings make one, its Powerful Critical, and before 0.33.0 its
  Critical Damage Modifiers: since 0.32.0, a critical hit's damage from the app is always dnd5e's,
  and Midi-QOL's "Choose critical damage" options apply to your own rolls in Foundry only; since
  0.33.0 only its dice are doubled, never a number, whatever Critical Damage Modifiers says. Damage
  dnd5e's own link rolls through one of the item's activities, as a `[[/damage]]` naming no formula,
  is a critical hit's only as that activity allows: never for a saving throw's damage, as dnd5e's
  damage dialog offers none, and with what it adds, such as a weapon's critical damage. One whose
  critical hit throws extra dice, as a melee weapon does for a character with Savage Attacks or
  Brutal Critical, or whose critical damage has dice of its own, is offered with those dice, thrown
  with the weapon's first die, as dnd5e throws them, but not under Powerful Critical. Damage that
  dnd5e rolls as one roll of two kinds, as a weapon's with Divine Favor's radiant die, isn't offered
  as a critical hit's either. The weapon's own row in the app rolls both. Before 0.32.0 a critical
  hit's followed Midi's rules for your rolls too, which might add those dice at their most, leave
  them out, or roll them apart, when the app offered no critical hit for a description. Changes
  aren't offered where the self-test found damage isn't changed as expected.
- **Rolls**, such as `[[/r 1d4]]`, are rolled with their dice on a card naming where they're from.
  One with a die the app doesn't roll, such as a d3, is refused.
- **Dice Foundry rolls again, keeps or counts**, such as `[[/damage 2d6r<=2 + 7]]` or
  `[[/r 4d6kh3]]`, are links too: the player's dice are each die's first throw, and a reroll or an
  explosion is Foundry's, as for any roll.
- **Only what the description says.** The app names a link in a description the module sent it,
  and the module reads its formula and DC from its own copy, as the character's sheet has it now:
  a description that has changed since is refused until the app has the new one. Nothing a player
  writes into a description, such as their biography, can pass for a link, and every formula is
  the character's, resolved and checked, as in Foundry.
- **What's marked.** dnd5e's save, concentration, check, skill, tool, damage and healing links,
  Foundry's inline rolls, links to a condition's rules, and, in a game in English, saving throws,
  ability and skill checks, and damage in plain words. Conditions are found by name in any
  language. Attack, passive check and other links are shown as text, as are rolls made for your
  eyes or the roller's alone (`/gmr`, `/br`, `/sr`). Since 0.52.0 a check on any ability your game
  has, dnd5e's Honor and Sanity where its settings turn them on and one of your world's own, is a
  link to an app that reads them; to an older app, a check on any but dnd5e's six is text. A choice
  of checks is a link whole or not at all: "Wisdom or Honor" is text to an older app, never a Wisdom
  check alone. The module has sent saving throws on any ability as links since 0.17.0; the app shows
  those past the six from v0.52.0.

Modules 0.17.0 to 0.22.0, 0.52.0, 0.53.0, 0.60.0 and 0.64.0 each send every
description again once, in its new form; since 0.52.0 so does a world that turns an ability or skill
on, such as Honor, since 0.53.0 one that gains or loses a tool, a kind of vehicle, or a damage or
healing type, and since 0.60.0 one that renames an ability, a skill, a damage type or a condition,
or gains a condition, each after its reload. Since 0.20.0 a description with damage links is also
sent again when the damage it shows changes, as with Rage.

### The listener must allow cross-origin requests

The post comes from the Gamemaster's browser, not the Foundry server, so the browser enforces
CORS. The listener must answer the preflight `OPTIONS` request with:

```
Access-Control-Allow-Origin: <the Foundry origin, or *>
Access-Control-Allow-Methods: POST, OPTIONS
Access-Control-Allow-Headers: Content-Type, Authorization
```

Two further browser rules apply:

- **Mixed content.** If Foundry is served over `https` (The Forge, or a reverse proxy), the
  listener must be `https` too. Plain `http` is only allowed to `localhost`.
- **Private network access.** Chromium-based browsers ask before an internet-hosted page reaches
  `localhost` or a LAN address. The listener should answer a preflight carrying
  `Access-Control-Request-Private-Network: true` with `Access-Control-Allow-Private-Network: true`.

### Trying it without a listener

[`tools/echo-listener.mjs`](tools/echo-listener.mjs) is a dependency-free stand-in that prints
every event and handles all of the above. With Node 18 or later:

```sh
node tools/echo-listener.mjs                  # destination: http://localhost:8787
SECRET=hunter2 node tools/echo-listener.mjs   # also require a shared secret
```

## What the listener sees

With **GM-only details** off, the listener receives what players could see:

| Information | Sent? |
| --- | --- |
| Public chat messages | Yes; since 0.45.0, where a world runs more than one campaign, not one that's another campaign's alone ([Campaigns](#campaigns)). |
| Whispers, and private or self rolls | Yes, to the campaigns of the characters whose players can read them, marked with which they are; since 0.46.0 a character's players are those who own it by name, else the one it's assigned to ([Campaigns](#campaigns)), so a character shared with All Players gets no other player's. |
| Whispers only Gamemasters can read, private Gamemaster rolls, blind rolls | No. |
| A blind roll the Gamemaster later reveals | Yes, from then on, as an update. |
| A message made private after it was sent | The listener is told to delete it. |
| Hidden combatants | No. Their turns are reported with no combatant. Revealing one reports it joining; hiding one reports it leaving. |
| Hit points | The campaign's own characters only and, to an app that reads companions, their companions'. Since 0.50.0, to an app that reads it, where you allow it, how hurt other creatures in a fight are, and with **Show their hit points too** their hit points; never a hidden combatant's, nor a hidden or Secret token's ([Other creatures' health](#other-creatures-health)). |
| Character sheets | The campaign's own characters only: what their players can already see in Foundry, and their companions' sheets, to an app that reads them: without secrets where their players don't own the creature in Foundry. A character in Wild Shape, or otherwise transformed, to an app that takes Wild Shape, is sent its form's sheet, under the character's own name. |
| Party sheets | Only to characters whose players have Observer or Owner on the group in Foundry: names and portraits of its members, its inventory and its description, without secrets. |
| Journal notes | A character's journal for a campaign to that campaign, a party's to it while one of its characters can see the party; a page only Gamemasters, or only some of the journal's players, can see is never sent, and nor is a secret its readers couldn't read in Foundry: a party page's, or one on a character's page its players don't all own; and who last deleted or reordered a page the app is sent, by name, and when. |
| Foundry settings | Versions, this campaign's switches, the visibility settings that decide chat results, and what players see, for the campaign's Gamemaster only; never a secret, address or token. |
| Attack targets | Name only; armor class is withheld. Whether an attack hit each, only where Foundry shows players: dnd5e's *Attack Result Visibility*, and with Midi-QOL its *Auto check if attack hits target*, its highlights and its *GM Attack Roll Display*; or for every target with *Hit/miss and save results in the app* "Always show them to players" ([Hit, miss and save results](#hit-miss-and-save-results)). |
| Success or failure against a DC | Left out of roll summaries, so a hidden DC is not revealed. A save or check says whether it succeeded only as dnd5e's *Challenge Visibility* shows players for its card or roll, to its author's characters alone where it shows only them, and with Midi-QOL only while Midi keeps dnd5e's highlight; Midi-QOL's card says who saved only where Midi shows players it, a player's character's under "Show all" or "Show only from other players", any other only under "Show all". With *Hit/miss and save results in the app* "Always show them to players", every save and check's success or failure, to everyone, still without the DC. |
| The Gamemaster's rolls on Midi-QOL's cards | Trimmed as Midi-QOL's *GM Attack Roll Display* and *GM Damage Roll Display* show them to players: without the formula, dice or total each hides; since 0.65.0 on any other message that may hold one too, as a macro's, but not on dnd5e's own card of the roll. |
| Saves and checks Midi-QOL hides | Since 0.65.0, a roll it shows players as "??" goes without formula, dice and total, and a save it rolls for a creature no player owns with only what its *Auto check Saves* shows players. |
| DCs on chat cards | A card's text, and a roll request's DC, as dnd5e's *Challenge Visibility* shows players: of the two labels its buttons have, with the DC and without, only the one players see. A card's content goes with no button's DC, without labels with DCs players don't see, and with Midi-QOL's sections of hits and saves, drawn for you with armor classes and DCs, emptied. |
| A message's own data in Foundry (`system`) | No, since 0.65.0: dnd5e 6 keeps armor classes and DCs there, and Midi-QOL what it notes of each creature. |
| The description of an item with nothing to use, shown in chat | Yes, since 0.65.0, but where dnd5e's *Conceal NPC Descriptions* hides it from players. |
| A day passing | That it did, since 0.65.0 without the dice of what each creature regained. |
| Token dispositions | Friendly, neutral or hostile, as players see a token's border; never Secret, nor a hidden token's. |

Every chat message carries an `audience` listing which players, and which of the campaign's
characters, can read it. That lets the listener route each message to the right player even with
Gamemaster-only information switched on.

## Behavior notes

- **Damage's dice an effect adds**, such as Divine Favor's, are asked for among the damage's own
  dice, unnamed, with no Skip.
- **A die bonus no effect explains**, typed into the character in Foundry, or a bonus the table
  narrates without applying it, is rolled by Foundry, or added with Modify Roll.
- **An effect's die on only some kinds of attack** (melee or ranged, weapon or spell), or on the
  attacks of one ability, is rolled by Foundry; Bless's and Bane's are on every attack.
- **An effect's die that isn't one plain die term**, such as `1d4 + 1` or one written with roll
  data, or a d20, is rolled by Foundry, and so is one that a bonus rule, new in dnd5e 6, adds.
- **A bonus that such a rule gives to one kind of damage** goes by the kind that damage was last
  rolled as, not by the one the player picks in the app.
- **Bardic Inspiration isn't offered** on what Midi-QOL asks, with typing off, on a roll not sent to
  the table, or on initiative (which can't fail): Modify Roll's extra dice, or the Gamemaster in
  Foundry. The 2014 Bardic Inspiration, which leaves no effect, and Midi-QOL's own Bardic
  Inspiration (an optional bonus) stay as before.
- **Once Done is pressed, Bardic Inspiration can't be added to that roll from the app:** the
  Gamemaster adds it in Foundry.
- **With Bless, Bane or Elven Accuracy's d20 skipped,** the dialog's total leaves out a die only the
  game rolls, so whether the roll fails can't be told before Done: the player types that die in to
  use Bardic Inspiration on it.
- **Inspired is applied by the Gamemaster** from the bard's card (a player can't apply it to another
  player's character); until it's on the character, nothing is offered.
- **A spent die's Inspired, where the app may not remove it** (the campaign's switch off, a
  companion, a shaped druid, a bard who isn't a player's character): it isn't offered again on that
  page until it's removed, but is after the page is reloaded; and a bard's Inspire given again
  before it's removed isn't offered, dnd5e refreshing the same effect: the Gamemaster removes it
  first.
- **A roll that took too long** (`timeout`, as when a module asks the Gamemaster something first)
  may still be made once the Gamemaster answers, so the Bardic Inspiration die added to it stays
  spent: once the roll is made, Inspired is removed as after any other roll; if it never is, the die
  isn't offered again on that page, but is after the page is reloaded.
- **Bardic Inspiration's die is the bard's now,** as the inspired character's sheet last read it,
  not as it was when given; it follows the bard's within a turn in combat.
- **Two bards' Inspired:** each is offered; the 2024 rule allows one die at a time. Two bards who
  aren't the party's are offered under the same name.
- **In Wild Shape**, Inspired is offered from the form. A die used there leaves Inspired on the
  form, as the app may not remove a shaped druid's effect: once the Gamemaster removes it from the
  form, the druid's own is removed too when Wild Shape ends; left on the form, it stays on the
  druid.
- **A world on the legacy (2014) rules:** a Bardic Inspiration item that doesn't say its rules
  counts as 2014's and isn't offered; dnd5e's 2024 compendium feature is.
- **Advantage the game adds as the roll is made**, such as Midi-QOL's from a target, takes Foundry's
  d20s, Elven Accuracy's among them, and a Halfling's reroll of those stays Foundry's. So does the
  advantage dnd5e 6 lets an effect give on every attack, or on every saving throw: the roll has it,
  though the app's sheet doesn't say so.
- **A die skipped for the game** isn't in the app's own total, which says so; the tray's table total
  has it.
- **An exploding die** typed in has its extra die asked of the player since 0.44.0; where the app
  doesn't take the dice the game rolls later, Foundry throws it.
- **Midi-QOL's optional bonuses**, its Bardic Inspiration among them, are offered on the
  Gamemaster's screen after the roll, with Foundry's dice.
- **Bane where the game nests a lone negative die** (checked by the self-test) is rolled by Foundry.
- **A skill or tool check made with another ability** than its own, as Midi-QOL may ask, asks the
  dice of its own ability's check bonus; the game uses the ability it rolls with, and drops a typed
  die it doesn't add.
- **An attack with a flat to-hit** (as a spell scroll's) asks Bless's die, which dnd5e doesn't add to
  it; the game drops the typed value, and the tray shows the game's total.
- **A dish's save bonus counts once on death saves** since 0.42.0: dnd5e adds the saving throws'
  bonus to a death save too, and a dish no longer writes the death save's own. A dish eaten before
  keeps both until it ends.
- **Spell slots are spent and restored one at a time** from the app; several are several taps, each
  asked.
- **Spell slots can't be changed from the app** while Send to the table is off on that device, with a
  module before 0.42.1, where you don't let players attack and cast from the app, or while the
  character is in Wild Shape (the slots wait, as the app's Spells tab says).
- **Temporary slots** above a pool's maximum can be spent from the app, never restored above it.
- **A restore posts a line everyone sees;** undo a mistaken one in Foundry.
- **Nothing limits how many spells are prepared** from the app, as dnd5e's own menu limits none: a
  class's "Prepared 7 / 6" shows it past its maximum, and nothing refuses it.
- **Cantrips, always prepared spells, spells cast at will, innately or as rituals, and spells an
  item casts** are never prepared or unprepared from the app.
- **Spells are prepared from the app only while you have the game open in Foundry:** the module
  runs in your browser; between sessions, spells are changed in Foundry as before.
- **Only spells already on the character's sheet** are prepared from the app: dnd5e keeps no class
  spell list on the character, so a cleric's, druid's or paladin's whole list, or a spell a wizard
  has just copied into their book, is added in Foundry first, and "Always prepared" stays a setting
  there. A wizard's spellbook works, as every spell in it is on the sheet.
- **A spell prepared from the app posts nothing in chat:** you see the change only on the
  character's sheet in Foundry.
- **Wild Shape from the app is the 2024 Wild Shape only:** a 2014 druid's Wild Shape is used in
  Foundry, and the app follows the form, shown as Wild Shape, but never times, ends or returns it:
  the 2014 rules end it differently (0 hit points or Unconscious), and you return it in Foundry.
- **What a druid begins in Wild Shape comes back with her:** a spell the druid casts as a beast and
  concentrates on goes on after the return, with its time left and what it keeps up, on her or on
  others. Effects others put on the form are kept on the druid, and those taken off the form, or run
  out on it, are taken off the druid; one of the druid's own changed on the form, turned off,
  edited, or applied again for longer, comes back as the form left it, and one that had already run
  out before Wild Shape is left as it was. An effect one of the form's own features gave it, and
  anything on the form's items, end with the form.
  - **An effect you make on the form's own sheet is kept on the druid** when Wild Shape ends: delete
    it there first if it was only for the form.
  - **Dodging, Ethereal, Hiding, Marked, Sleeping, Stable and cover,** put on from the token's
    menu, come back as conditions do: one put on the form is put on the druid, and one of hers
    taken off the form is taken off her. Sleeping put on the form ends Wild Shape, as it makes the
    form Incapacitated, and the druid comes back asleep and Prone, as dnd5e puts Prone beside
    Sleeping. Burrowing, Flying and Hovering stay the beast's: one put on the form ends with it, and
    one the druid already had stays on her though it was taken off the form.
  - **At 0 hit points or Incapacitated** Wild Shape ends, and so does every concentration of the
    druid's, with what it keeps up.
  - **A spell cast as a beast** goes on after the return, and since 0.59.0 so do its chat cards from
    before: as the form goes, on your Foundry, each card of one of the druid's own items the form
    used is pointed at her own copy, so that its Save and Damage buttons and its tray find her
    spell, and a player's damage from the app for a use made as the beast is rolled after the return
    too. Not under Midi-QOL, whose workflow went with the form, nor while she's another beast: roll
    that damage by hand, and under Midi-QOL try the card's own buttons before you rely on them. A
    card whose form ended before 0.59.0 still names it: roll its later saves and damage by hand.
- **Worn gear isn't modelled:** dnd5e gives a form none of the druid's gear, so a ring that should
  work on the form doesn't; you decide.
- **Bonus Actions are counted only under Midi-QOL's Enforce bonus actions, in a fight (the encounter
  you have up, or since 0.53.0 one you don't that has begun and is its scene's chosen one):**
  elsewhere Change and Return say they take one. A return or an ending made in Foundry isn't
  counted, as Midi counts none.
- **Beast Spells (level 18) and Archdruid (level 20)** are the table's: dnd5e drops every spell but
  the Moon's from the form, and a use regained on Initiative is yours to give.
- **A dish served while shaped** goes on the druid's own actor: its effect waits for the return; its
  healing, and any other change to the druid's own hit points meanwhile, is kept on the return,
  added to what the form took.
- **An unlinked token** of the druid isn't switched, and a transformation of an unlinked token makes
  no world actor, so the app doesn't follow it. A form made before module 0.40.0 was installed has
  no record: shown as transformed, with no time and no Return from the app.
- **Wild Shape's time left is world time:** a table that never advances time keeps the form until
  Return, 0 hit points or Incapacitated.
- **Uses spent by a module's consumption hooks** (Midi-QOL's, a module watching uses) aren't run for a
  change from the app, which writes the use itself.
- **Under Midi-QOL, its "auto undo transformations"** may return the druid when a concentration ends:
  that's a return made in Foundry, and Midi then ends every concentration on the druid, one begun as
  a beast among them.
- **A companion summoned while shaped** counts as the druid's only while the form exists; after the
  return its summon names a deleted actor.
- **Enchantments on the druid's weapons** can't be ended from the app while shaped: the form's sheet
  lists none of them.
- **A known form put on a druid's Wild Shape in Foundry from outside the campaign's compendiums** is
  used from the app only where each of the druid's players could use it in Foundry: the druid
  theirs, the form shared with them, Allow Transformation on, and the Create New Actors permission. A
  form from another compendium is read once a session, as the campaign's are; a world actor's as it
  stands. One outside the rules, from anywhere, is used only in Foundry.
- **Dead on a form** (the wolf's combatant marked defeated) ends Wild Shape as at 0 hit points and
  isn't carried to the druid, who is at 0 hit points: mark the druid as you see fit.
- **A druid's known forms are dnd5e's linked forms:** once a player has learned one from the app, the
  druid's Wild Shape in Foundry offers those forms, not dnd5e's Challenge Rating browser.
- **With an app from before module 0.40.0**, a character transformed in Foundry, as by Wild Shape or
  Polymorph, is shown there in the character's own form, but the character's favorites, effects,
  moves and removals are refused while transformed, and that app can't say why: wait for the return,
  or update the app.

- **Damage on its own from a spell an item casts,** such as a wand's Magic Missile, isn't offered:
  Cast it for its damage.
- **Damage on its own never spends the action itself,** and with Spend off it counts nothing, a
  Bonus Action or reaction included.
- **A spend between the check and the spend** (another device spending the same slot in that moment)
  can leave the damage rolled with nothing spent; the player's tray says so.
- **A companion shared by several characters** is asked a save card's save only where every one of
  their players can read the card.
- **A Gamemaster's request for a save posted in chat** asks the campaign's characters, not their
  companions.
- **A companion asked while none of its characters' pages is open** has Midi-QOL's saves rolled
  Midi's way; a card's waits its ten minutes.
- **Turn changes only.** `combatTurnChange` also fires when combatants are added, removed or
  reordered; those are ignored unless whose turn it is, or the round, actually changed.
- **Clearing the chat log is one event**, `chat.cleared`, not one deletion per message.
- **Order is preserved.** Events are posted one at a time. While the listener is unreachable,
  up to 500 events are held; past that the oldest are dropped.
- **Duplicates are possible.** If the listener received a post but its answer was lost, the post
  is retried with the same envelope `id`. Listeners should ignore an `id` they have already seen.
- **Every post's size is checked.** The app takes posts of up to 1 MB until it says it takes more,
  as the Sending Stone app says 4 MB. A larger event is dropped, never sent, and you're told once for
  each campaign and kind of event. A sheet too large is withheld rather than cut short: you're
  warned once for each character and campaign, the campaign's Connection tab shows it until it's sent, and the
  app tells its player why. A hello, sheet or description lost to the app being unreachable for a
  while is sent again 30 seconds later.
- **A refusal shows until a post of the same kind gets through.** A campaign's Connection tab shows
  the last post the app refused until a post of the same kind reaches it, for a sheet that
  character's next, or until the app refuses another. The refused post itself isn't sent again.
- **Players' attacks and spells with Midi-QOL set your targets** while each is made, one at a
  time, then put them back.
- **An attack that Midi-QOL hands on to a use for each of its targets** isn't followed: the app says
  at once that the attack wasn't made, though Midi goes on with it in Foundry.
- **Midi-QOL's request for a target's save is wrapped** on Gamemasters' browsers, its workflow's
  `queueTargetSaveRoll`, through libWrapper when it's active, so that a save for a character open
  in the app can be asked there; any other is Midi's own at once. A Midi-QOL without it is left
  as before, and the Modules section names its version.
- **Only dice are wrapped, and only for players' rolls.** On a Gamemaster's browser under D&D Fifth
  Edition, Foundry's `Roll#evaluate` and `DiceTerm#_roll` are wrapped, through libWrapper when it's
  active, so that a roll made for a player from the app takes their dice. Every other roll is left alone. No core
  or system class is otherwise overridden.
- **A card's Summon button is listened to,** since 0.54.0, on every browser: the dialog it opens has
  the player's choice set on its own configuration before it is drawn, as dnd5e sets it on any
  change. Nothing of dnd5e's is replaced. It relies on dnd5e's `SummonUsageDialog` drawing its
  fields from its own `config` after Foundry's `preRenderSummonUsageDialog` hook, where the choice
  is set; were they drawn first, it would open with dnd5e's defaults, the card's line still saying
  the choice. With Midi-QOL the line may sit elsewhere on Midi's card, such as at its end.
- **A card's Summon button places the player's creature,** since 0.58.0, where the card names one:
  as dnd5e begins to place that summoning, the activity is given its own `queryActor`, which dnd5e
  asks in place of its compendium browser, and which answers that creature once, then is taken off,
  or as the next summoning begins. Nothing of dnd5e's is replaced. It relies on dnd5e's
  `placeSummons` asking `this.queryActor` for a summoning by Challenge Rating after its
  `dnd5e.preSummon` hook; were it to ask otherwise, the browser would open, as before.
- **A transformation's creature is answered as it's cast,** since 0.59.0, for one cast from the app:
  as dnd5e posts its card, the activity is given its own `queryActor`, which dnd5e asks in place of
  its compendium browser as it finishes the use, and which answers the player's creature, or none,
  so that nothing opens on your screen; dnd5e then flags the card with that creature, as when you
  pick one, and its Transform becomes it. Midi-QOL asks it the same as it transforms the targets.
  It's taken off once the use is made. Nothing of dnd5e's is replaced. It relies on dnd5e's
  `_finalizeUsage` asking `this.queryActor` after its `dnd5e.preCreateUsageMessage` hook; were it to
  ask otherwise, the browser would open on your screen as it's cast. A Shift-click on that card's
  Transform is taken from dnd5e, which hears the click after the button, and opens the browser for
  another.
- **Summons are placed on the scene whoever places them is viewing,** for one cast from the app the
  Gamemaster who clicks the card's Summon button: one placed on a prep scene shows once its token is
  on the active scene; it shows at once, marked on another scene, to an app from v0.51.0.
- **View the active scene while companions act:** Foundry, and Midi-QOL, find a creature's token on
  your canvas.
- **With dnd5e's *Recharge Abilities* on,** Foundry rolls a companion's recharge at the start of its
  turn.
- **With Midi-QOL's *Auto Remove Summoned Creature*,** a summon's tab goes when its summoner's
  concentration ends, for one placed in the cast's own workflow; one placed later from the card's
  Summon button, as every one cast from the app, stays.
- **Midi-QOL shows less on cards of a creature no player owns,** as it does for any NPC.
- **Midi-QOL reads only the encounter you have up** for its own checks of a reaction or Bonus
  Action, its opportunity attacks and its marks. A use from the app is checked for those in the
  creature's own encounter, since 0.53.0 one you don't have up that has begun too; a use you make
  yourself in Foundry for a creature in another encounter isn't: view its encounter first. (Its
  *Requires targets* "in combat" reads every encounter on your scene and every one linked to no
  scene, and since 0.57.0 a use from the app is read the same way.)
- **Under *Right after its character* a companion rolls no initiative of its own,** so dnd5e's
  recoveries on rolling initiative don't happen for it.
- **Only the active Gamemaster's Foundry moves companions in initiative;** with no Gamemaster
  connected, a character's initiative set meanwhile is followed once one connects, or reloads, by
  each of its companions but one whose initiative you changed since the module last set it.
- **A companion acting right after its character rolls its spent recharge at the start of its
  turn,** as dnd5e does, unless its *Recharge Abilities* is off.
- **With Midi-QOL, a turn ended from the app first waits up to 10 seconds** for any use or damage
  from the app, any player's, that is still using your targets, then ends.
- **With no Gamemaster connected nothing is made from the app,** End Turn included.
- **Undo works only from the app that ended the turn, while its toast offers it,** and only while
  the tracker is where it left it, for a minute at most; after Foundry reloads, use Previous Turn.
- **A dish's effect ends only as world time moves:** a table that never advances time keeps it
  until the next dish replaces it, or you, or its player where the campaign lets them, delete it. It
  ends on the active Gamemaster's Foundry, when time moves or when they connect.
- **A standard dish replaces nothing:** a character's earlier dish stays.
- **The app hears of every choice made on a dish's card,** after a reload or in the next session
  too, a deleted card's included, for 30 days. A card deleted after its choice, while the app was
  away and before it heard of that choice, is told of until Foundry is reloaded; the same dish sent
  again never posts a second card.
- **Under Midi-QOL, damage that lowers maximum hit points while a dish raises them** writes the
  raised figure back into the character, so the dish's raise outlives the dish until a long rest.
- **Two Gamemasters serving one character at the same moment** may each heal it or add its
  exhaustion, though it keeps one dish effect.
- **After a downgrade to 0.37.0,** dish effects no longer end by themselves, delete them by hand,
  and the campaigns it saves lose the dishes switch.
- **Who put an effect there is read from its origin,** as dnd5e records it: an effect a module or
  macro applies naming no origin, or a compendium, counts as yours; so does one a player made on
  their own sheet in Foundry, which they still manage there.
- **In Foundry a player who owns their character can already turn off or delete any effect on it**
  from dnd5e's sheet; **Allow Players to disable & remove their own active effects** governs the
  app alone.
- **Turning an effect back on is offered only after the app turned it off:** Rage starts by using
  its feature, and is on the character once it's applied, as from its card.
- **Under Midi-QOL, deleting an effect another character's concentration keeps up** can end that
  concentration once no one else holds it, as Midi does on the active Gamemaster's Foundry.
- **A dish's effect deleted from the app can't be served again from its card:** the card lists the
  character as having eaten it.
- **What an effect did when it was made stays done when it's deleted:** a dish's healing and
  exhaustion, a rider's conditions.
- **A turned-off effect still counts where dnd5e or a module reads its flags rather than its
  changes:** a dish's keeps its place for the sweep that ends it.
- **A dish's card is whispered to the campaign's players as it's posted:** a player who joins the
  campaign later doesn't see earlier cards, and cards posted by module 0.38.x stay whispered to the
  Gamemasters alone.
- **Some of a dish card's words were written for you** ("Not applied automatically: …", "Token
  vision is up to the Gamemaster.") and players read them too, with the healing, exhaustion and
  immunity lines for everyone who ate it.
- **Module 0.38.x's dish dialog served only the characters ticked as it opened,** whatever you
  ticked, and a card whose cook had left the campaign could never be served: if you used it, check
  who ate each dish served then.
- **While nobody is in the app, your Foundry asks it less.** A quarter of an hour after the last
  page of a campaign in the app closes or goes to the background, yours or a player's (with an app
  before v0.64.0, a minute or two), Sending Stone asks it every 20 seconds whether there is anything
  to fetch, where it fetched every 10, with a full fetch every five minutes. Someone opening the app
  is noticed within about 20 seconds, and their first roll, note or move reaches the game then;
  after that, at once. A dish from the Magical Recipe Book reaches you within about 20 seconds. For
  two minutes after Foundry connects it fetches as usual, and notes written in the app while Foundry
  was closed reach it as it connects. With an app before v0.50.0, nothing changes.

## Reporting a problem or an idea

Open an issue for [the module](https://github.com/lambersond/fvtt-sending-stone/issues/new/choose),
for anything in Foundry, or for [the app](https://github.com/lambersond/sending-stone-player/issues/new/choose),
for anything in the app; each form asks for what's needed to look into it. Never paste a
campaign's secret or an invite link. In Foundry, Sending Stone's settings window and Configure
Settings › Sending Stone › Report a bug or request a feature open the module's forms; in the app,
the cog and the footer open the app's.

## Installation

In Foundry (or on The Forge), install by manifest URL:

```
https://github.com/lambersond/fvtt-sending-stone/releases/latest/download/module.json
```

It needs Foundry VTT 14 and dnd5e 6.1 or later. Foundry lists it as **illagria/sending-stone**, from
0.37.0. Its id, and the folder name below, is still `sending-stone`. What's new in each version is
in the app's
[CHANGELOG.md](https://github.com/lambersond/sending-stone-player/blob/main/CHANGELOG.md).

For a world that stays on dnd5e 5, or one of another game system, whose chat and combat events it
sent, install 0.64.0, the last version that works with either, by a manifest URL of its own:

```
https://github.com/lambersond/fvtt-sending-stone/releases/download/v0.64.0/module.json
```

Then lock it to that version, where your host lets you, or leave its **Update** alone: every version
looks for updates where the latest is, and from 0.65.0 on that one sends nothing under dnd5e 5, and
nothing under another game system, where Foundry no longer turns it on and the module can't say why.

### Moving a world to dnd5e 6

From 0.65.0 Sending Stone works on dnd5e 6, from 6.1 on, and, where a world uses Midi-QOL, with its
14.7; 14.8 isn't supported yet. The move goes in one direction: once dnd5e 6 has opened a world,
dnd5e 5 must not open it again.

1. **Stop the world, and back it up.** It's the only way back. Write down the version of Foundry, of
   dnd5e and of each module, and each character's armor class, speed and hit points. Back up any
   module of your own that holds compendiums too, as dnd5e 6 rewrites those as well, and every other
   dnd5e world on the same Foundry, as each moves the next time a Gamemaster opens it.
2. **Update Foundry,** to 14.371, on an earlier day if you like. Then back up again before the next
   step: going back goes to that backup.
3. **Turn Sending Stone off,** and whatever else is made for dnd5e, but for a module of your own
   that only holds compendiums, before dnd5e 6 opens the world: dnd5e then rewrites the old chat,
   which Sending Stone, left on, would send to the app again.
4. **Install dnd5e 6.1,** then DAE 14.6 and Midi-QOL 14.7 where the world uses them, and whatever
   else you turned off that has a version for dnd5e 6.1: one at a time, with the world stopped, each
   turned on and looked at in the world before the next.
5. **Install Sending Stone last,** and turn it on. Its campaigns, companions and notes are as they
   were, and your players have nothing to do. Then lock each of them to its version, where your host
   lets you.

The same steps for a world on The Forge, each with what to see before the next, are in the app's
repository:
[The move](https://github.com/lambersond/sending-stone-player/blob/main/docs/plans/batch-26/the-move.md).

A character's numbers may be lower afterwards. On dnd5e 6.1 an effect that one of its item's
activities applies no longer works by itself: a warlock with Armor of Shadows goes from armor class
15 to 12, until it's used and its effect applied from the card. That's dnd5e's own change, not
Sending Stone's.

**Keep Sending Stone off in a copy of the world,** such as one you try the move on. Opened with it
on, at the same address and in the same browser, the copy *is* your campaign to the app: its
characters, chat and notes take the place of the real ones, and what your players do meanwhile goes
to the copy.

**To go back,** stop the world, with no browser tab left open on it, and don't open it. Back it up
as it is first, under another name: the old backup writes over what was played since the move. Put
dnd5e and every module you updated back to the version you wrote down, and Sending Stone to 0.64.0,
by its own manifest URL above; then put back the last backup from before dnd5e 6, not a later one, of
the world and of all you backed up with it, and only then open a world. The app works with 0.64.0 as
well, so nothing in it needs changing.

### Local development

Clone or symlink the repository into your Foundry data directory as `sending-stone`; the folder
name must match the manifest `id`:

```sh
ln -s "$PWD" "$HOME/Library/Application Support/FoundryVTT/Data/modules/sending-stone"
```

The module's harness, and how to run it (`npm ci`, `npm run test:setup`, `npm test`), is in [test/README.md](test/README.md).
What to keep to when changing its scripts, the layers they stand in and what may import what among
them, is in [CLAUDE.md](CLAUDE.md).

### Cutting a release

Pushing a `v*` tag builds the archive and publishes the release via
[`.github/workflows/release.yml`](.github/workflows/release.yml):

```sh
git tag v0.1.0 && git push origin v0.1.0
```

The tag is the source of truth for the version: the workflow stamps `version`, `manifest` and
`download` into the released `module.json`. They are therefore stale in the committed copy
between releases; check the published manifest, not this file, to see what actually shipped.
`tools/`, `test/`, the harness's package files and `CLAUDE.md` are left out of the release archive,
as are `.nvmrc`, `.gitignore`, `.git/`, `.github/`, `node_modules/` and `.cache/`. Since 0.60.0 the
workflow checks the archive, and fails the release where it holds any of them, or has no
`module.json` at its root.

## Layout

| Path | Purpose |
| --- | --- |
| `scripts/module.mjs` | Entry point and hook registration; as it loads, handing five scripts the functions each calls of a script built on it, so that none imports its way back to itself ([CLAUDE.md](CLAUDE.md)) |
| `scripts/constants.mjs` | Shared identifiers, setting keys and event types |
| `scripts/config.mjs` | Setting accessors and the destination |
| `scripts/settings.mjs` | Settings and setting menu registration |
| `scripts/companions.mjs` | The author's other modules, such as Manual Dice, and whether each is on in the world |
| `scripts/bridge.mjs` | The `bridge.hello` state snapshot of each campaign; noticing this browser become the one that sends, and sending the snapshot then, and again when the app asks |
| `scripts/bridge-role.mjs` | Which browser sends: whether this one is the active Gamemaster's, and whether it has somewhere to post; apart from `bridge.mjs`, as the scripts the hello is built from ask it too |
| `scripts/heartbeat.mjs` | Heartbeats to campaigns sent nothing lately, so the app knows the game is connected |
| `scripts/transport.mjs` | Envelope, ordered delivery queue and retries, each post's outcome counted into `delivery-status.mjs`'s tally; what the app says it takes of sheets, and no post larger; why the app refused a post or fetch |
| `scripts/delivery-status.mjs` | The tally of recent deliveries, which `transport.mjs` counts into; what the Gamemaster is told when posts or fetches fail, once per cause, and when they work again; each campaign's status in the settings window, quiet fetching among it; a size in megabytes, as the Gamemaster and the app are told it |
| `scripts/campaigns.mjs` | Campaigns, and moving pre-campaign connected characters into one |
| `scripts/characters.mjs` | A campaign's characters and who owns them; a character's players, those who own it by name, else those it's assigned to: from 0.45.0 for its companions, from 0.46.0 for what its campaign is sent of other players and a dish's card, and from 0.47.0 for who a roll from the app is made as |
| `scripts/typed-dice.mjs` | Whether a character's player may type in what their own dice show in the app: its primary players, and core's Make Manual Rolls permission |
| `scripts/sheet.mjs` | A character's sheet under dnd5e: abilities, saves, skills, tools and the like |
| `scripts/sheet-features.mjs` | A character's classes and features, grouped as dnd5e's Features tab groups them, from 0.65.0 without those it hides |
| `scripts/sheet-effects.mjs` | A character's conditions and effects, as dnd5e shows them to its player, and what it concentrates on, as a prompt's label too, with the ability its own concentration check is rolled with; from 0.39.0, what its player may do to each effect from the app |
| `scripts/sheet-effect-dice.mjs` | From 0.42.0, the dice a character's effects add to its d20 rolls, as dnd5e will add them, named by the spell or item they come from, for a player typing in their dice; from 0.42.1, the Bardic Inspiration an effect offers |
| `scripts/sheet-inventory.mjs` | A character's inventory: items by type, from 0.65.0 without those dnd5e's own sheet hides, containers, currency, from 0.49.0 each coin with its rate, encumbrance and attunement |
| `scripts/sheet-spells.mjs` | A character's spellcasting and spellbook, sectioned as dnd5e sections it, from 0.65.0 without the spells it hides, and the pool a slot is spent or restored from; from 0.42.1, each class's count of prepared spells, and whether a spell is prepared, as the app may change it |
| `scripts/sheet-details.mjs` | A character's biography, personality and details, traits, tools and death saves |
| `scripts/sheet-actions.mjs` | A character's actions, listed as Tidy 5e's Actions tab lists them, an item in a section for each kind of action it has |
| `scripts/sheet-favorites.mjs` | A character's favorites, as dnd5e's sheet shows them under Favorites; and the feature each old-style resource stands for; whether one would be listed, for the app's to be added |
| `scripts/sheet-enchant.mjs` | Which enchant activities the app may use, with their profiles and the items each may enchant, as dnd5e's rules have it; and the enchantments an item carries, and which of them its player may end |
| `scripts/sheet-summon.mjs` | From 0.54.0, which summon activities may be cast from the app, and the creatures, creature types and sizes each offers, labelled at each level as dnd5e's usage dialog labels them; whether dnd5e's card would ask which; and which campaigns' apps read them, from 0.58.0 in which format: a summoning by Challenge Rating marked choosable for an app that reads 2, and the most Challenge Rating a profile summons at a level; the profiles dnd5e offers an activity at its level, and an activity as it's cast at a spell level, which from 0.59.0 `sheet-transform.mjs` reads for a transformation too |
| `scripts/sheet-transform.mjs` | From 0.59.0, which transformations with a choice may be cast from the app, one by Challenge Rating or into one of several creatures, and under Midi-QOL its own; the ways each offers, labelled at each level as dnd5e's usage dialog labels them; the most Challenge Rating a way transforms into at a level, and whether a compendium's creature fits it, as dnd5e's compendium browser filters them; and which campaigns' apps read them, and from 0.61.0 in which format: for an app that reads 2, whether a transformation is into set creatures, and the one creature one used as it is becomes |
| `scripts/sheet-rolls.mjs` | What an action, spell, feature or inventory item rolls, and each activity it's used through; the levels an item may cast its spell at, and their cost; the checks a check activity calls for, and what a forward is used through and spends; what each use spends; from 0.59.0, for an app that reads them, the spell slot an activity of a feature or an item spends and the levels it may spend it at, and a transformation with a choice, as `sheet-transform.mjs` describes it; from 0.61.0, for an app that reads them, a transformation's `set` and `form`, the levels an activity of anything but a spell gives a spell slot back at, and their costs (`slotBack`), any spell's activity of any kind it doesn't use itself, marked to be used as it is, and the level a held spell's later parts are used at, spending none (`heldAt`); from 0.62.0, for every app, a held spell's later part's damage at the level held, as dnd5e labels a copy of its item scaled to it, and a forward's at the level it casts its spell at; and for an app that reads `inFoundry` 3, a use made as it is that the game makes only at someone marked so (`someone`); from 0.63.0, for an app that reads `heldAt` 2, the level a held spell was cast at, where it's known, and which of its later parts spend a slot while it isn't held; and, for every app, a held spell's later part's own roll at the level held too, and a forward's at the level it casts its spell at; from 0.64.0, for every app, any other utility's own roll at the level it was last used at, as its use's chat card says |
| `scripts/sheet-texts.mjs` | Sheets' descriptions: enriched, their links marked, hashed, and sent only when a campaign lacks them; a group's without secrets and without links to act on, under hashes of their own |
| `scripts/sheet-links.mjs` | The links in a description the app can act on, marked as its own spans, and one read back from a description by its number; from 0.60.0 the words plain text is read by, the names of the game's abilities, skills, damage types and conditions, which a description's hash holds |
| `scripts/check-abilities.mjs` | Which abilities a check sent to a campaign's app may be made with, from 0.52.0: dnd5e's six to an app before 0.52.0, and any the game has, by a key the app takes, to one that reads them. It imports nothing: every script that sends a check, from the sheets up, asks it |
| `scripts/target-counts.mjs` | How many targets a use is made at past its count, from 0.56.0: which campaigns' apps send more and read which counts the game holds, and where Midi-QOL holds a use to its count, a formula as Midi reads one or any count while its Requires Targets is "always"; from 0.57.0, whether Midi-QOL reads a creature as in a fight for its Requires Targets, as its own `isInCombat` does; and, from 0.62.0, which transformations Midi-QOL makes only at their targets (`midiTransformsTargets`): its own, but not one of mode "form", which dnd5e puts on its user. It imports midi-economy.mjs and, for dnd5e's generation, dnd5e-generation.mjs: the sheets mark those uses, and the uses refuse past them, and refuse at no one a transformation Midi makes only at its targets |
| `scripts/in-foundry.mjs` | Which campaigns' apps read uses finished in Foundry, from 0.58.0: a summoning whose creature isn't found, or a transformation into one set creature, used from the app as it is, its card left for the Gamemaster to finish; and from 0.61.0 in which format: for an app that reads 2, any spell's activity of any kind it doesn't use itself, read by its structure; and from 0.62.0, for an app that reads 3, which of the uses made as they are the game makes only at someone (`someone`). It imports nothing: the sheets mark those uses for those apps, and the uses take them from them |
| `scripts/feature-slots.mjs` | Which campaigns' apps read the spell slot a feature's or an item's activity spends, from 0.59.0, such as Wild Companion's, and may choose a higher one where its activity scales by the slot's level; and from 0.61.0 in which format: for an app that reads 2, the levels one that gives a slot back, such as Font of Magic's, may give it back at, and their costs. It imports nothing: the sheets name the slot for those apps, and the uses take the level chosen from them |
| `scripts/held-at.mjs` | Which campaigns' apps read the level a held spell's later parts are used at, from 0.61.0: while a character concentrates on a leveled spell, not one an item casts, each of its activities after the first, used at the level the spell was cast at and spending no slot, is named so on the sheet (`heldAt`); and from 0.63.0 in which format: for an app that reads 2, what the character concentrates on says that level too, where it's known (`level`), and which of those activities spend a slot while the spell isn't held (`spendsSlot`). It imports nothing: the sheets name these for those apps |
| `scripts/sheet-values.mjs` | Helpers for describing a sheet as plain JSON; which counter a count is, and whether its player may spend it; whether a spell is the copy an item casts, and whether an item is a leveled spell; the kinds of item the inventory lists, and its sections |
| `scripts/groups.mjs` | A campaign's groups (party sheets): the world's Group actors to pick from, the primary party first, and which of the campaign's characters see each, by their players' ownership |
| `scripts/sheet-group.mjs` | A group's sheet: its members' names and portraits, its description, and its inventory without what items roll or are used through |
| `scripts/sheet-slim.mjs` | A sheet in the smaller shape the app expands: actions by reference, defaults left out, and since 0.41.0 damage on its own's choices with only what isn't their row's own |
| `scripts/character-sync.mjs` | The hello's roster of a campaign's characters; sending each character's sheet after its campaign's hello, in a post of its own, and again when it changes, then each of the campaign's groups, again when it, its members' names or portraits, or its characters' ownership change, or one of its characters is deleted, and its removal when deleted, after the hello if one was on its way; withholding a sheet too large to post or a group's no player sees; sending again what was lost; from 0.41.0, which apps read damage on its own's choices; from 0.63.0, a sheet sent again too as the chat card of a spell its character concentrates on comes to name that concentration, or is deleted; from 0.64.0, as the chat card of any use or rest of theirs is made or deleted |
| `scripts/creatures.mjs` | A campaign's characters' companions, from 0.36.0: the creatures each summoned, while their tokens are on the active scene (from 0.51.0, for an app that reads them there, on every scene, each saying whether it's away), and the NPCs its players own by name, its players from 0.45.0 those who own it by name, else those it's assigned to, each read as its live actor, a token's synthetic actor for an unlinked token; from 0.54.0, for an app that reads them, the Gamemaster's constant companions, each with its copy now: a token of it, else dnd5e's linked copy of it kept for a summon, else the NPC marked, from 0.62.0 each listed once, its other tokens folded into it, and from 0.63.0 those of its NPC by dnd5e's copy read from its other end; their keys, the characters each is a companion of, and the creature a command names; and the format each campaign's app reads them in, as its latest answer said |
| `scripts/creature-sync.mjs` | Sending each campaign's companions to an app that reads them: the list in its hello and in `companions.listed` when it changes, each companion's sheet in `companion.updated` after the hello and when it changes, without secrets where its players don't own it in Foundry; from 0.41.0, whether the app reads what the game asks of companions (by the format `creatures.mjs` keeps), and who left the list, for the prompts; from 0.54.0, for an app that reads them, the constant companions too, a sheet sent again, and its prompts told, as its copy changes |
| `scripts/chat.mjs` | Chat hooks, and which campaigns a message belongs to: from 0.45.0, not a public one that's another campaign's alone as it's made, nor its edits |
| `scripts/chat-data.mjs` | Chat message serialization and audience, its GM roll, and each roll's damage marks: whether it's damage, its type's label, its part of Midi-QOL's card and a bonus's name, and whether it's the attack; whether an attack hit each target, who saved and whether a save or check succeeded, by the rules of `results.mjs`; dnd5e's messages by their types, with the words of a roll request, a check to keep concentrating and an item with nothing to use, and, from 0.65.0, their own data only with Gamemaster-only information on; its content without what cards keep from players; the Gamemaster's rolls on Midi-QOL's cards trimmed as Midi shows them to players; from 0.64.0, whether a use's damage was rolled from its card in Foundry |
| `scripts/midi-card.mjs` | Midi-QOL's card and its workflow, from 0.65.0: which messages are its card, whatever their type, whom its attack hit and who saved, which rolls it may keep from players, and which state its workflow is in; the chat, the results' rules, the asks, the sheets and the uses all read these here |
| `scripts/results.mjs` | The rules of what players see of chat results, as dnd5e and Midi-QOL show them, or always where the Gamemaster has players told so, read once per message, and the verdict on them that Manage Campaigns and the app show; whether an attack hit its target, and whether a character's player may see a card's DC |
| `scripts/foundry-settings.mjs` | A campaign's Foundry settings for its Gamemaster in the app: versions, its switches, the visibility settings that decide chat results and the verdict; sent again when one changes or a listed group is renamed or deleted, and after a hello if they changed while it was on its way |
| `scripts/combat.mjs` | Combat hooks |
| `scripts/combat-data.mjs` | Combat and combatant serialization, each combatant's token's disposition as players see it, and from 0.50.0 how hurt one not of the party is, and what each campaign was last told of each |
| `scripts/campaign-combats.mjs` | Which campaigns each combat has reached, and sending to them |
| `scripts/health-sync.mjs` | From 0.50.0, to an app that reads health, each fight's combatants sent again outside the combat events, once the changes in that fight settle (250 ms), where their hit points, health or defeat differ from what the app was last told; and its combats afresh where it first says it does |
| `scripts/creature-health.mjs` | From 0.50.0, how hurt a creature is, by dnd5e's own Bloodied rule, for the app's Combat tab; whether a campaign's app reads it, and what its hello says of the campaign's two switches |
| `scripts/creature-initiative.mjs` | Companions' initiative "Right after its character": each of a character's companions in its combat set just below the character's initiative whenever it's set, rerolled or cleared, by the active Gamemaster's Foundry alone, its own writes marked so that they're never followed |
| `scripts/commands.mjs` | Fetching players' rolls, attacks, spells, descriptions' links, moves of items and coins, removals and journal notes from the app, one campaign at a time, with which characters it has open, and reporting what became of each, a Gamemaster's roll with the chat messages it made; what a campaign's hello says it makes, of its players' rolls and of their companions'; and, while nobody is in the app, quiet looks in place of full fetches |
| `scripts/prompts.mjs` | The saves the game asks of a campaign's characters on chat cards, and from 0.41.0 of their companions, to an app that reads them, told to the app as prompts, and closed as they're answered, or a concentration card's once its character no longer concentrates on what it asked about, or a companion's as it leaves the list |
| `scripts/midi-prompts.mjs` | Midi-QOL's own saves, concentration checks and OverTime turn saves, asked in the app while the character is open there, and from 0.41.0 a companion's while one of its characters is, answered with the player's dice, or left to Midi |
| `scripts/command-rolls.mjs` | Making a player's roll through dnd5e, as the player, and marking its card, as the Gamemaster's where they made it; a prompt's save on its card, or Midi-QOL's as Midi rolls it; a description's save or check, or a check activity's check, against its DC; several hit dice spent at once, a die at a time; what a command fetched from the app must look like, with each kind's own check but three: a note's, hit points', and that of a dice ask's answer, which is `later-dice.mjs`'s; why attacks can't be made here, and why a use isn't to be made; and the text of an error thrown, as a failed result's `error` carries it, for every script that fails a command on one |
| `scripts/command-checks.mjs` | What the kinds' checks of a command ask in common: from 0.60.0 each kind's own fields, of every kind that isn't a roll, the plain roll and a dice ask's answer, and whether a command names any field a roll or another kind names; whether it throws no dice, whether a value is a plain object or an id; and hit points' check whole, with the paths its two fields are kept at; a script below `command-rolls.mjs`, which asks it that check as it asks `journals.mjs` a note's |
| `scripts/command-links.mjs` | Finding the link a player's command names in its character's descriptions, as the module sent them: above the sheet and its texts, which it imports, and in no script that calls it, so that the harness can wrap it (`test/fvtt/texts-hooks.mjs`) with no caller going round the wrapper |
| `scripts/command-texts.mjs` | Asking the table for a description's save or check, and rolling a description's damage, healing or roll with a player's dice |
| `scripts/command-uses.mjs` | Making a player's attack, spell or feature and its damage or healing, through dnd5e's cards or Midi-QOL's workflow; a spell an item casts at the level chosen; check activities, and forwards used through the activity they name; an enchant activity used, by dnd5e's card or Midi-QOL's workflow, with what `command-enchant.mjs` chose and applies; from 0.54.0 a summon activity cast with nothing placed; from 0.58.0 a summoning whose creature isn't found, or a transformation into one set creature, used as it is, its card left for the Gamemaster to finish; from 0.59.0 an activity of a feature or an item spending a spell slot at the level of the slot chosen (from 0.61.0 giving one back at it too, and what else it spends checked at that level), and a transformation with a choice cast at the targets picked, with the way and creature chosen, as `command-transform.mjs` checks and answers them, under Midi-QOL one whose target is Self at its user's token; from 0.61.0 any spell's activity of any kind used as it is, for an app that reads it, through a free casting too, dnd5e taking the first profile or enchantment it offers, and one used as it is, from any app, at the player's targets; a held spell's later part at the level the spell was cast at, spending no slot and beginning no concentration, under Midi-QOL too, and from 0.64.0 not made where the app counts on the spell being held and it no longer is, but for one that never spends a slot; the picks named in the card's own `system.targets` and in its attack's and its later damage's; the card of an area use or attack from the app, not used as it is, left without dnd5e's Place Template, Place area's place (`area-check.mjs`), the picks kept on it; from 0.62.0, under Midi-QOL, its own transformation used as it is on its user alone, of any mode, at its user's token, which isn't counted against its count, and one used as it is refused at no one only where Midi makes it only at its targets (`midiTransformsTargets`); and for `area-check.mjs`, the activity a card was made with and the use kept on it, whether Midi-QOL is making a use and what its Auto Target and its own area around a use's user are, and the Gamemaster's targets, read and set |
| `scripts/area-check.mjs` | From 0.61.0, Place area on the card of an area use or attack from the app, for the Gamemaster, where dnd5e's rules would show Place Template, read from the activity and never from a list of spells: the area placed as dnd5e places it, unlinked under Midi-QOL and, where Midi's Auto Target is on, offered once the use's damage is rolled, or at once where the app rolls none of it, and the Gamemaster's targets put back after it; who it catches, by any part of each token's space, written on the card as a line with Select those inside and Place again, and checked again when the area moves; and, under Midi-QOL where the card keeps Midi's Place Measured Template, as where Auto Target was off as it was cast, the line telling the two apart |
| `scripts/command-alone.mjs` | An action's damage or healing on its own, dnd5e's card with no targets for the Gamemaster to apply, and a spent recharge rolled, each with the player's dice, outside Midi-QOL's workflow; from 0.41.0, at the level, in the attack mode and with the ammunition chosen, spending what its use would where asked; from 0.61.0, a held spell's later part at the level the spell was cast at, spending no slot; from 0.63.0, damage or healing that is a number alone, with no dice |
| `scripts/midi-economy.mjs` | Midi-QOL's Bonus Actions and reactions, from 0.41.0: whether Midi makes uses and enforces them for an actor, whether one is used, and marking one used, for uses, damage on its own and Wild Shape; from 0.53.0, which encounter a creature fights in, which a use at its user reads too, and taking off at its next turn there a mark written in an encounter you don't have up; and from 0.56.0 which activities are Midi's, read by the uses and the sheets' marks alike |
| `scripts/dnd5e-generation.mjs` | Which generation of dnd5e the world runs, by the first number of the system's version: from 0.60.0 for every script that asks, among them damage on its own, a plain roll, how hurt a creature is and which of a chat card's uuids dnd5e stores, for a Wild Shape form's cards; and from 0.65.0 whether it's 6, the one the module's own rolls were tried on, for what writes dnd5e's own data or goes by its names: effects' dice, a description's rolls, an item's checks, dishes and the dice asked later, none of them made under a dnd5e 7 |
| `scripts/dnd5e-release.mjs` | From 0.65.0: whether the world's dnd5e is older than 6.1, the first the module works under, as module.json names it too; there the module registers nothing, and tells each Gamemaster once, as the world loads |
| `scripts/command-enchant.mjs` | Enchant activities (Magic Weapon, Shillelagh, Flame Tongue…) on the character's own items: the profile and item a use is made with, as the player chose them, the enchantment applied as the card's tray would, and enchantments ended; sending a character's sheet ahead of what a command changed |
| `scripts/command-summon.mjs` | Summoning from the app, from 0.54.0: the creature, type and size a use names, checked at the level it's cast at; written on its card where dnd5e would ask; and chosen beforehand in dnd5e's dialog when that card's Summon button is clicked; from 0.58.0 the creatures a summoning by Challenge Rating may summon, listed for its player or, from 0.61.0, the Gamemaster, from the campaign's Summoned and transformed creatures come from, the one a use names checked and noted on its card, and placed from its Summon button without dnd5e's compendium browser; from 0.59.0, by the same kind, a transformation's by Challenge Rating, through `command-transform.mjs` |
| `scripts/command-transform.mjs` | Transformations with a choice from the app, from 0.59.0: the way and creature a use names, checked at the level it's cast at; noted on its card, and answered to dnd5e or Midi-QOL as it's cast in place of dnd5e's compendium browser; whether a card notes its creature as it should, by a compendium Actor's uuid and a name of 1 to 200 characters, which `command-summon.mjs` asks of a summoning's card too; the creatures one by Challenge Rating may become, listed for `command-summon.mjs`; and a Shift-click on its card's Transform, which opens the browser for another |
| `scripts/command-concentration.mjs` | Ending a character's concentration from the app, through dnd5e |
| `scripts/command-turn.mjs` | Ending the current turn from the app, the character's or one of its companions', where it's still the turn the app was shown, by Foundry's own Next Turn; and taking back the turn one just ended, with Foundry's turn events off |
| `scripts/command-charges.mjs` | Spending a character's charges and using or gaining Heroic Inspiration from the app, each with its line in chat; from 0.42.1, a spell slot spent or restored; from 0.49.0, a line whispered to the users named, never posted for no one; from 0.58.0, charges spent restored, from the count the app showed |
| `scripts/journals.mjs` | Journal notes in Foundry: each character's and party's journal for a campaign, found by its flag and made the first time it's written to, with its folder; who may see it and own each note, kept in step with the actors' ownership; reading a journal for the app, only what's shared as the journal is and never a secret its readers couldn't read in Foundry, and sending it in `journal.updated` after a hello, a change heard of in Foundry, or a note command, with who last deleted or reordered a page the app is sent; and what a note command from the app must look like, which `command-rolls.mjs` asks before `command-notes.mjs` makes it |
| `scripts/tidy-journal.mjs` | From 0.44.0, Tidy 5e Sheets' journal on a campaign's characters, read only: its current sheet's entries and its Classic sheet's boxes, read straight off the character's flags whether Tidy is active or not, in Tidy's order, without secrets where no player owns the character; what the hello says of it; sending each character's in `journal.tidy` after a hello's books and 500 ms after its Tidy flags or ownership change, never twice the same, withheld when too large |
| `scripts/command-notes.mjs` | A note or chapter added, changed or deleted, or a group's notes put in order, from the app: checked whole, the page's revision against what the change was made from, and the rights, before anything is written; made once in effect, one at a time, in Foundry's order, new and moved notes last, its Markdown converted and cleaned; the journal sent before the result |
| `scripts/command-transfers.mjs` | Moving items and coins from the app between a character and a party, or to another character, as the campaign's switch and Foundry's ownership let its players; checked whole before anything is written, one move at a time, each with its line in chat, and from 0.32.0 a party's things sent elsewhere by its Owner, party to party, and a party's coin distributed among its characters, and from 0.33.0 an item removed from a character, with no switch, and from 0.49.0 a character's coins handed out to the characters picked, each whispered what they received and the Gamemasters all of it, and from 0.51.0 to the parties picked too, each party's line for everyone; and the one line that moves, removals and coins added or taken away stand in |
| `scripts/coin-change.mjs` | The rule of paying in coins, from 0.49.0, which the coins' commands read: dnd5e's coins that have a rate, and the whole coins an actor holds; a coin paid from its own, then a larger coin broken and its change given back, then smaller coins; which of the coins held went beyond those asked for; and the update that changes an actor's coins from what it stores, which since 0.53.0 a move of coins and a party's distribution write by too. It imports nothing and writes nothing |
| `scripts/command-coins.mjs` | A character's coins added and taken away from the app, from 0.49.0, by the campaign's switch, on by default, under dnd5e: fetching them from an app that takes them; its player's, or the Gamemaster's at its page; other coins paying where it's short of one, by the campaign's setting; one update of the coins that change, made in the line of moves, with its line in chat |
| `scripts/command-favorites.mjs` | Adding to and removing from a character's favorites from the app, by dnd5e's own methods, under dnd5e with no switch, and from 0.47.0 putting them in order, writing dnd5e's own sorts; nothing posted |
| `scripts/command-prepare.mjs` | Preparing and unpreparing a character's spells from the app, as dnd5e's menu does; nothing posted |
| `scripts/command-effects.mjs` | A player's own effects turned off, on and deleted from the app, from 0.39.0, by the campaign's switch under dnd5e: fetching them from an app that takes them; each checked against what `sheet-effects.mjs` says its player may do, written with the mark of the app's own Turn off, and read again; the hook that clears the mark on any other change; nothing posted |
| `scripts/command-hit-points.mjs` | Hit points and temporary hit points set from the app, from 0.44.0, by the campaign's switch, on by default, under dnd5e: fetching them from an app that takes them; the character's, its form's or a companion's, each field only from the number the app showed, within the maximum the sheet shows, one plain update read again; nothing posted |
| `scripts/command-plain.mjs` | A plain roll of the app's dice tray, from 0.44.0, wherever players' rolls are made: its formula from the dice and the number added, made by dnd5e's basic roll with the player's dice, its card dnd5e's generic message |
| `scripts/pack-creatures.mjs` | The creatures an Actor compendium's index lists, never loading one, from 0.58.0 a script of its own: the fields they're judged and shown by, their size, armor class and speeds as the sheet labels them, and the folders whose creatures are a spell's, an item's or a summon's; read alike by Wild Shape's Beasts, a summoning's creatures and, from 0.59.0, a transformation's; and from 0.59.0 the compendiums a campaign's players choose a creature from, and those of their creatures that fit, listed strongest first |
| `scripts/wild-shape-effects.mjs` | Which of a Wild Shape form's effects come back with the druid, from 0.49.0: those gained in form, told from the creature's own and the form's own doing, and those of the druid's taken off it; from 0.58.0 a concentration begun in form and what it keeps up, an effect of the druid's changed on the form, and the status effects that come back as conditions do |
| `scripts/wild-shape-cards.mjs` | From 0.59.0, a Wild Shape form's chat cards of the druid's own items pointed at her own copy as the form is deleted, on the bridge, so that their buttons find her spell after the return, and the app's damage does, but for a Midi-QOL use, whose workflow was the form's. A script of its own as the one part of Wild Shape that writes chat messages, which `wild-shape.mjs` calls |
| `scripts/wild-shape.mjs` | Wild Shape, from 0.40.0, by the 2024 rules: the campaign's switch, under dnd5e, and which apps take it; a druid's Wild Shape and what the rules allow the druid now; the campaign's compendiums, the Beasts the druid may learn and the known forms' summaries; from 0.54.0, whether a known form from anywhere else is used from the app, by the gates Foundry sets each of the druid's players; the record written on every form as dnd5e makes it; the character's tokens switched and put back on every scene; what comes back on every return, as sums, and the character's hit points; ending a form, and why one is due; a form deleted by hand, and a player's leftover form; from 0.59.0, a Wild Shape form's chat cards pointed at the druid as it's deleted (`wild-shape-cards.mjs`) |
| `scripts/wild-shape-hooks.mjs` | Wild Shape's hooks, from 0.40.0, and the watch that ends each form when it's due, on the bridge: as world time moves, as a form or its effects change, when a character's queue of commands settles, and when a browser becomes the one that sends; from 0.54.0, also on the bridge, a known form's source and the settings that decide whether one from anywhere is used from the app; from 0.58.0, on the bridge, a concentration of the druid's ended on her or her form ended on the other, and on the client that made it, a change to one of her effects on the form noted |
| `scripts/sheet-wild-shape.mjs` | A 2024 druid's `wildShape` block and a transformed character's `form` on the sheet, from 0.40.0 |
| `scripts/command-wildshape.mjs` | Wild Shape from the app, from 0.40.0, by the campaign's switch under dnd5e: what its hello says of it; `transform`, `revert`, `learn` and `forms`, every check before any write; the use spent on the character's own feature and refunded where the change doesn't happen; dnd5e's own change with the module's numbers; the chat lines, from 0.60.0 with "a" or "an" before a form's name as it's said, by the app's own rule |
| `scripts/command-dishes.mjs` | Dishes from the Magical Recipe Book, from 0.38.0: whether a campaign takes them, by its own switch under dnd5e, and what its hello says of them; each dish command posted once as its card, answered again from its card or its tombstone |
| `scripts/dish-card.mjs` | A dish's card, whispered to the Gamemasters and the campaign's players: its words, its buttons for Gamemasters, what became of it for anyone, the dialog of who ate it, serving it and setting it aside; which apps take dishes, and telling them what was decided, again after a drop and after every hello; deleted cards' tombstones; one dish effect per character |
| `scripts/dish-effects.mjs` | A dish's Active Effect: its changes on dnd5e 6's paths, its one-offs, its duration and flags; whether the system is one dishes are taken under, dnd5e 6; cookbook strings made inert for enrichers; dish effects ended once their time has passed; the long rest's top-up |
| `scripts/exhaustion.mjs` | From 0.65.0: setting a character's exhaustion, a dish's levels (`dish-card.mjs`) and those a druid brings back from a form (`wild-shape.mjs`) alike. dnd5e 6 keeps it twice, as the condition's level, which counts, and as a number stored on the character: the number is written, and the condition follows it; where the number is that level already, as after a click on the condition, the condition is changed instead. It imports nothing |
| `scripts/dice-plan.mjs` | Giving a player's roll the dice they rolled, Elven Accuracy's third d20 too, planning damage's dice as the world rolls them, an app roll's critical hits as dnd5e makes them, and the self-test that it works; from 0.42.0, the dice a typed roll's effects add, by faces and sign, and its rerolls kept at the table, each with its own self-test; from 0.44.0, a later roll's dice given per term, a die thrown again waiting for its value where the throw before it was its player's, and dnd5e's dice costs told by the use's spending, the module's own check of one, and Midi-QOL's of a use from the app, Foundry's computer dice; from 0.49.0, so is Midi-QOL's check of a reaction it looks for; from 0.53.0, so is its check of a use where it spends without its dialog, and of the activity it pairs with an attack; from 0.64.0, a number of dice or a size written as a sum worked out before the dice are planned or counted |
| `scripts/later-dice.mjs` | From 0.44.0, the dice the game rolls later asked of a player typing theirs: a typed roll's run, bound to its Midi-QOL workflow; which rolls are its, by their subject, workflow, a use's own spending (its consumption hooks, and Midi's check of a workflow's other activity's consumption) and Midi's bonus damage; whether Midi-QOL rolls an actor's damage itself, at its average, so that none of it is asked, for `command-uses.mjs` too; one ask per step, or per die thrown again, a minute's wait, the Gamemaster's window with Roll it now, the answers and their refusals, what the watchdog doesn't count, the hello's list, and its self-test; from 0.64.0, their numbers of dice worked out first, so that every die is asked |
| `scripts/apps/settings-window.mjs` | The settings window: General, Modules, each campaign's players, party, from 0.54.0 companions, player actions and connection test, what its players see in chat, and the Roster; and from 0.39.0 the links to the module's issue forms at the end of its side |
| `scripts/apps/help-window.mjs` | From 0.39.0, Configure Settings' Report a bug or request a feature, which any user may open: the links to the module's issue forms |
| `scripts/issue-links.mjs` | From 0.39.0, the module's bug and feature forms on GitHub, the bug form's with the module's, Foundry's and the system's versions filled in |
| `templates/settings/` | The settings window's templates, one for each kind of section |
| `templates/chat/` | Chat card templates: a dish's card |
| `templates/help.hbs` | From 0.39.0, the window with the links to the module's issue forms |
| `icons/` | The module's own icons: a dish's badge, and a boon's and a bane's effect |
| `tools/echo-listener.mjs` | Stand-in listener for development |
| `test/` | The harness: the module's scripts run in Node against stand-ins for Foundry and Midi-QOL and against dnd5e's own code ([test/README.md](test/README.md)); the app's e2e uses its stand-ins too; and the guard on the scripts' imports, which `npm test` runs first |
| `PROTOCOL.md` | Event envelope and payload reference |
| `CLAUDE.md` | For whoever changes the module, a person or Claude: the layers its scripts stand in and what may import what, where state and a new command's check and run go, how the harness is kept, and the module's other standing rules |
