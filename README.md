# Shackles Web

**v41.62**

## v41.62 — A handout picker that scales

- Linked handouts sort to the top of the quest picker.
- A search box appears once there are 8 or more, with a running count.
- A ticked handout is never hidden by a search, so filtering can never make a
  link look like it has gone.
- Checkboxes kept rather than chips, so the save path is untouched.

## v41.61 — Handouts are visible

- The Codex Handouts panel was blank because `codexTypePanel` had no branch for
  the type. It now lists each handout with a thumbnail and its quest count.
- Linked handouts never appeared on the quest. The quest card now ends with a
  Handouts section linking through to each one.
- Both were display-only: the data saved correctly all along.

## v41.60 — Layout pass, cross-parent

- `layout-check.py` now compares every box against every other, not just
  next-siblings. The v41.58 sweep could not see a button in one section
  colliding with the next section's heading, which is what was still visible.
- Fixed 18 genuine merged edges: trailing action rows, rule notes, the Maps
  grid, the Calendar list.
- Chart cards are parchment again — v41.58 made the hero card near-white and
  turned its caption into a stripe across the artwork.
- Repeated rows got dividing rules rather than gaps.

## v41.59 — Handouts are creatable

- Added Handout to the "Add to Codex" sheet. v41.57 wired the record type in
  everywhere except the one list that lets you create one, so handouts existed
  with no route to making them.

## v41.58 — Layout pass

- Empty-state boxes, chart cards, the map pin button and the settings toggle
  were translucent light surfaces, which turned into grey slabs on the dark
  hull. All opaque now.
- Fixed the 0px gaps where two different components' edges merged.
- New `tools/layout-check.py` sweeps 16 scenes for touching, overlapping and
  bleeding surfaces. Now passes 0/0/0, from 10/0/9.
- Nothing in the app actually overlapped — it was translucency and missing gaps.

## v41.57 — Codex handouts

- New Codex record type: handouts. Name, notes, one picture. A letter, journal,
  trinket or key.
- Quests link to handouts many-to-many from a checklist in the quest form, so
  one letter can serve several quests without duplicating the image.
- The handout card lists every quest that uses it, both directions, no double
  linking.
- Secret flag mirrors quests: hidden from players, visible to the DM.
- Anyone can create and edit; deletion is DM-only.

## v41.56 — Sticky group headings

- "Pinned Places" and "Other Places" hold under the top bar while their own
  rows scroll past, then leave with their section.
- The offset is measured from the real top bar height rather than hard-coded,
  so it stays right at any text size or orientation.
- `contrast-check.py` now also sweeps the Maps screen — 350 elements across
  18 scenes.

## v41.55 — Swipe to pin

- Swipe a place row left to pin or unpin. DM/dev only; players get no binding.
- Direction lock means an ambiguous gesture scrolls rather than swipes, and
  gestures starting near a screen edge are left to the Android back gesture.
- No open state, so a row can never be left stuck half-swiped.
- The pin button is unchanged — swipe is a shortcut, not a replacement.

## v41.54 — Reorder on the Fleet screen

- Squadrons and significant characters can be dragged into order using the same
  grip as chart levels.
- Grips only appear when there are two or more items.
- Squadron moves are undoable and announce the new position.

## v41.53 — Drag to reorder

- Chart levels can be dragged by their grip. Up/Down buttons stay as the
  accessible path; dragging is pure enhancement.
- Reusable `Reorder` primitive, hand-rolled on pointer events — no dependency.
- Fixed: explanatory prose in every modal broke one fragment per line, because
  `.modal .form-grid > div` makes each child a grid container.
- Doctrine corrections: Long Gun now increases maximum range to 1200 ft
  (4 squares); Running Repairs now heals one damaged squadron per round.

## v41.52 — Motion pass

- Screen and segment changes cross-fade using the native View Transitions API.
  Zero KB shipped; browsers without it simply update with no animation.
- Only the content area animates — the top bar and bottom nav hold still, and
  the root group's animation is off so modals and toasts don't blink.
- Reduced motion is honoured in both JS and CSS independently.

## v41.51 — No more OS dialogs

- All 17 native `confirm()` dialogs replaced.
- Reversible actions (delete a quest, NPC, marker, squadron; reset a battle)
  now just happen, with the existing undo toast as the escape hatch.
- Genuinely irreversible ones (deleting stored images, clearing the log,
  resetting the browser, restoring a backup) get a styled confirm sheet that
  says why Undo cannot help.

## v41.50 — Bastions on the Maps screen

- Maps now reads Places · Charts · Bastions. Charts means geography; Bastions
  holds fort charts, including orphaned ones.
- The chip only shows when a fort chart exists and the Bastions feature is on,
  and falls back to Charts if the last one goes.
- Fort charts were never missing from Maps — they were in the Charts grid,
  unfindable among eighteen others. This is a filter, not a fix.
- A multi-level fort still appears once, using its default level's image.

## v41.49 — Haptics

- A short buzz on Fleet damage keys, chart level switches and marker drops.
  Different patterns for a nudge, a ship lost and a destruction.
- Only fires on a real change: healing a full squadron is silent.
- Toggle in More → settings, on by default, hidden on devices that cannot
  vibrate. Device-local (localStorage), never synced.

## v41.48 — Fleet visual pass

- Tighter cards and quieter empty states; the screen no longer reads as a stack
  of near-empty boxes.
- HP figure and ships-afloat note share one line.
- Damage controls grouped: four quick keys on one row, "Enter damage…" beneath.
- Doctrine rule text no longer renders in shouted block capitals — the option
  rows are `<label>` elements and were inheriting the caption styling.

## v41.47 — Fleet UI fixes

- "Choose doctrine" was unusable: radios inherited the full-width text-input
  styling (no `input[type="radio"]` exemption exists globally) and squeezed
  their labels to nothing. Fixed, and the harness now checks rendered layout
  rather than just behaviour.
- The Fleet nav button appears by default. It was in no template and no saved
  menu; templates are set in `28-ship-tab.js`, not `05-app-shell.js`, and
  existing saved menus are seeded once via `state.fleetNavSeeded`.
- "Enter damage" is an in-app modal with Apply damage / Repair instead buttons,
  no longer a native `prompt()`.
- Fleet card headings and their counts sit on one line again.

## v41.46 — Level ordering

- Chart levels can be reordered with Up/Down in the level manager. The base
  level is no longer pinned to the front, so a cellar can sit below its ground
  floor. It still holds the chart's own image wherever it sits.
- `contrast-check.py` now sweeps the chart viewer (`#mapEditor`, a third
  overlay it had never looked at), the level manager and the Fleet screen.
  It immediately caught two AA failures shipped in v41.45: the Squadrons and
  Our vessels headings at 1.30:1, and the hint text inside Fleet cards at
  1.86:1. Both fixed.

## v41.45 — Fleet

Fleet moves out of Holdings onto its own screen, with a full combat sheet.

- Fleet name, one of ten doctrines with its rule text, and significant
  characters linked to Codex NPCs or the crew roster.
- One flagship with tracked HP; when it falls the card says the fleet has lost
  its doctrine.
- Any number of squadrons. HP is a single pool — ships afloat and the damage
  dice are derived from it, so hitting a squadron sinks ships and steps its
  dice down with no per-hull bookkeeping.
- Damage buttons plus an "enter damage" prompt that takes the number you rolled.
- The vessels you own move across unchanged as the last section.

Holdings is Bastions alone now. A campaign with Bastions switched off loses the
Holdings screen entirely; Fleet has its own toggle.

## v41.44 — Chart levels

Charts can hold more than one image. A fort can have a ground floor and an
upstairs; an island can have a "before the fire" view. Each level has its own
markers, and you choose which level is the default.

- Gear icon on a chart → **Manage levels** to add, rename, set the default, or
  delete (DM/dev only).
- The **default level** is what the chart opens on and the picture used for it
  everywhere else — Charts cards, Codex thumbnails, Gazetteer fallback.
- A level chip row appears in the chart viewer **only** when a chart has two or
  more levels. Existing single-level charts are unchanged.
- A marker belongs to exactly one level. New markers are stamped with the level
  on screen; the marker form gains a **Level** dropdown to move one.
- Switching between levels of the same shape keeps your zoom and position.

Under the hood the first level of every chart is the chart's own existing
image, so upgrading re-uploads and re-downloads nothing. Marker records keep
their single flat array and gained `pin.levelId`, so chart links, Codex
connections, marker aliases and Bastion emplacement links were untouched.

## v41.39 — Council board

- Added a new **Council** tab with a parliament-style chamber: hostile/opposed NPCs sit on the left, supportive/allied NPCs on the right, and undecided NPCs sit in the centre.
- Council members are existing Codex NPCs, so their name, portrait, secrecy and deletion stay in sync automatically.
- Any player can add/remove Council members, change one of five allegiance levels (Hostile, Opposed, Undecided, Supportive, Allied), and optionally mark an NPC as a Pirate Lord.
- **Add to Council** can select an existing visible NPC or open the normal Add NPC form with Council membership pre-ticked.
- The normal Add/Edit NPC form now includes a Council member tick box, Council allegiance, and optional Pirate Lord designation.
- Secret NPCs only appear on the Council for profiles allowed to see them; DM/dev still see them normally.
- Existing customised bottom bars gain Council once without wiping their custom order; after that, Council can be reordered or hidden normally.

## v41.43 — Council horizontal scroll only

- The Council chamber can still scroll left and right on narrow screens.
- Vertical scrolling inside the chamber has been disabled, removing the unwanted up/down scroll area.

## v41.42 — Player characters can be Pirate Lords

- Player-character profile editing now includes a **Pirate Lord** checkbox.
- The designation is stored on the crew profile and appears as a Pirate Lord chip on the character profile.
- A compact skull marker appears beside Pirate Lord characters in the Admin party strip.
- Pirate Lord status is included in the roster update audit entry.
- DM profiles cannot retain the Pirate Lord designation because it belongs to player characters.

## v41.41 — Council modal contrast fix

- Improved contrast inside the Council member modal, especially on mobile.
- Allegiance buttons, helper text, Pirate Lord chip, and council-member detail text are now darker and easier to read on the light modal background.
- The checked Pirate Lord card now has clearer text and a stronger field tint.

## v41.40 — Council contrast pass

- Improved the Council tab's text and panel contrast, especially on mobile.
- Subtitle, summary chips, empty-state message, legend, and chamber labels are now easier to read against the dark campaign theme.
- The empty Council card now has a clearer panel treatment instead of fading into the page background.

## v41.38 — Session Coin Count open editing + audit

- Any signed-in player, the DM, or Dev can update any Session Coin Count row.
- The editor still records and shows who made the latest save, including whether it was the row owner, the DM, another player, or Dev.
- The visible list remains compact: it shows only the update date; editor identity appears only after opening the row.

## v41.37 — Session Coin Count permissions + last editor

- Coin counts are now editable only by that player, the DM, or developer mode. The restriction is enforced both when opening the editor and again when saving.
- The coin editor now shows a compact `Last save: dd/mm/yy · who` line.
- New saves record whether the last editor was the player themself, the DM, or Dev. Older saves backfill the name/date from the activity log where possible.

## v41.36 — Session Coin Count update dates

- Each Session Coin Count row now shows `Updated:dd/mm/yy` at the far right.
- Saving a player's coin count records the current timestamp automatically.
- Older coin rows are backfilled from the latest matching activity-log entry when available; otherwise they show `Not updated` until saved once.

# The Eternal — Shackles Campaign

## Version

**v41.14**

Mobile-first single-page HTML/CSS/JavaScript campaign app deployed through Cloudflare Pages. Shared campaign state and campaign images continue to use the existing Supabase configuration.

## v41.14 — Bastion Events removed; the app only says when one is due

The app no longer rolls, resolves or records Bastion Events. Maintain means an event is owed, and the DM rolls it at the table.

- **Removed:** the auto-roll on Maintain, the consequence engine (Attack dice against walls and lieutenants, Refugees, Treasure, Guest and the rest), Accept & apply, Reroll, Write up, the batch review sheet, the player-safe/DM-only split, and the pending-events pill.
- **Added:** a "Bastion Event due" notice naming the Bastions that ran Maintain and the day they did it. It appears in the schedule banner, in Turn History, and on the turn sheet. Everyone sees it; the DM acts on it.
- The notice is derived from the most recent Bastion Turn, so it clears itself when the next turn is recorded. There is nothing to tick off and no flag left stale if the DM rolls at the table and says nothing.
- **The d100 table is kept as a lookup**, reachable from the schedule banner, the notice and the turn sheet. It is read-only: the app records neither the roll nor the result. Outcomes stay in the DMG.
- Saves shed their recorded events on load. `eventRoll`, `eventName`, `eventStatus`, `eventResult` and `eventDetail` are dropped in normalisation rather than carried forward, so nothing downstream can read a stale one.

## v41.13 — Bastion armaments: a reachable button and somewhere to see the result

- The **Mount at Bastion** button on Ship Loadout sat inside the owned-weapon card's right-hand column, which is only as wide as the ×N chip, so at three-across grid width it overflowed the card and clipped off the screen. Edit and Mount now share a full-width action row under the card that wraps.
- New **Mounted at Bastions** board on Ship Loadout, under Unequipped Weapons: each Bastion, the weapons emplaced there, whether they are manned, tapping through to the Bastion. Visible to players.
- The **Armaments** board on a Bastion sheet opens by default once something is mounted there.
- The Bastion picker now carries the weapon you tapped into the mount dialog instead of opening on whatever sat first in stores.

## v41.11 — Removing a player retires their character, and one place to find it all

- **New More-hub row, "Campaign app settings" (DM only).** Crew profiles, features, Captain's Favour owner, creating a campaign and switching campaign, all in one sheet. These already existed but were several groups down inside Settings, which made them effectively invisible.
- **Removing a player retires their character.** The character moves into the Fallen PCs list with outcome *Retired*, carrying their name, aliases and portrait, plus an optional reason the DM types on the confirmation. The portrait is referenced rather than re-uploaded, and the profile record is never deleted, so nothing can orphan.
- **Restoring the player un-retires the character**, so someone coming back does not stay listed among the fallen. Linked by `fromRosterId`, so it undoes exactly.
- **Removal now confirms first**, spelling out what is released, what is kept, and which character is about to retire. A profile with no character name says so and skips the reason field.
- Add, rename and remove remain DM/dev only, and the DM seat still cannot be removed.

## v41.12 — Crew management, retiring characters, and a gate redesign

**Removing a player retires their character.** DM/dev only, from a confirmation that spells out what happens.

- A removed player's character moves to the **Fallen PCs** list with outcome *Retired*, carrying their portrait, aliases and a reason the DM can type. Restoring the player takes it back off the list. A profile with no character name set retires nothing.
- Nothing else changes about removal: it is still deactivation, not deletion — coins, carried items, portraits and Codex links are all kept.
- **New More-hub row, "Campaign app settings" (DM only)**, gathering crew profiles, features, the Favour owner, and creating or switching campaigns. These all existed in Settings but were several groups down and effectively undiscoverable.

**The three gates were redesigned.** Campaign → password → crew profile were the last v13-era screens: hardcoded pre-v37 hexes and a Georgia serif on the choice buttons, the only serif left in the app, which is why they read as a different product to everything behind them.

- New `assets/css/09-gates.css`, derived entirely from `00-tokens.css` — no new palette, no new typeface, no `!important`, and unlayered so it wins over the legacy rules the same way the tokens do.
- Each panel leads with an eyebrow naming the campaign, so the title can be short and the type scale does the work a second typeface used to.
- **Campaigns are now full-width rows** rather than a two-up grid — their names are phrases that wrapped badly in half-width cells — while crew profiles stay a grid, since first names are short and a grid is faster to scan.
- The decorative crests, mid-panel dividers and tinted notice boxes are gone; the one ornament is the brass hazard stripe along the panel's top edge, the same repeating gradient already framing chart and portrait images elsewhere in the app.
- Copy cut back so each gate says one thing.

## v41.10 — Fix: the campaign picker could dismiss the password gate

**Security fix. Upgrade from v41.6–v41.9.**

On the password gate, tapping *Choose a different campaign* and then picking the campaign you were already in dismissed both the picker and the password gate, handing over the app without a password.

`App.openCampaignPicker()` hides the password gate while it is up, and `App.chooseCampaign()` treated "same campaign" as nothing-to-do and simply closed the picker — leaving neither gate showing.

Closing the picker now goes through a single path, `App.closeCampaignPicker()`, which re-asserts whichever gate should be standing: the picker if no campaign is chosen, the password gate if it has not been passed, then the profile gate. A valid session is unaffected and is never re-prompted.

Introduced in v41.6 with the campaign picker; present in v41.6 through v41.9.

## v41.9 — Chart marker long-press is 500ms

Press-and-hold on a chart marker now opens its sheet after **500ms** instead of 1500ms.

The old delay was not a deliberate setting. `10b-map-editor.js` defines `MapEditor.HOLD_MS` as the single tuning value, but `23-bastions.js` was reassigning it to 1500 — and because that assignment is global rather than scoped to bastion charts, it slowed the long-press on *every* chart in the app, including Isles of the Shackles. The override is gone and the value lives in one place again.

The hold-ring animation is driven by the same number via the `--marker-hold-ms` custom property, so the visual fill still finishes exactly when the sheet opens.

## v41.8 — Share links for codex entries

Every codex sheet now has a **Share** button beside Edit and Delete. On a phone it opens the native share sheet (WhatsApp, Discord, Messages); on desktop it copies the link. Covers NPCs, quests, ships, places and holdings.

- **Links look like** `https://.../#/e/<campaign>/<type>/<id>`. The campaign slug is in the link because record ids are only unique within a campaign.
- **Following a link survives the gates.** The hash is captured at boot and replayed after campaign → password → profile, so the recipient lands on the entry. A first-time recipient has their campaign taken from the link and skips the picker; someone already in a different campaign is asked before switching rather than being pulled out of their session.
- **The device Back button is untouched.** The hash is cleared with `replaceState`, never `pushState`, so the single history guard in `22-device-back.js` stays intact.
- **A link is not a bypass.** It still needs the campaign password and a crew profile, and a DM-only entry stays hidden — lists already filter secret records out, and the link path now applies the same check at the one entry point that skips the list.
- **New `assets/js/27-share-links.js`.** Rather than editing every card builder, the openers record which record they are about to show and a wrapper on `App.openSheet` injects the button. That keeps it part of the sheet's own markup, so it survives Modal back-navigation exactly like Edit and Delete.

## v41.7 — Decoupling: the party purse

Cleanup pass over the seams the feature toggles exposed. An audit that renders every screen with each feature disabled in turn found exactly two real breaks, both from Ship being off, and nothing that threw.

- **Selling loot always has somewhere to go.** `App.treasury()` resolves the destination: the `shipGold` store with Ship on (unchanged in every respect, including the "Add to Ship Gold" button), and a new `state.campaign.gold` party purse with Ship off. Previously the gold went into a ship record with no visible screen.
- **The Treasure screen swaps boards.** Plunder Sale Value is a ship store, so with Ship off it is replaced by a Party Gold board — the purse stays visible rather than being an invisible number.
- **Turning Ship back on folds the purse into ship gold.** `App.foldPartyGoldIntoShip()` is idempotent and runs both on toggle and on load, so a save synced from another device with a stale purse settles correctly and gold is never double-counted.
- **The Officer Roster is a ship crew list**, so its More-hub row follows the Ship feature. Assignments are kept, not cleared.
- **Bastion and Fleet charts survive Codex being off.** They open through `MapEditor`, which is an overlay rather than a screen, so no degrading was needed — the original plan had over-estimated this one.

## v41.6 — Campaign picker and per-campaign passwords

Boot order is now **campaign → that campaign's password → crew profile**.

- **The picker has no password.** It is a list of table names, and asking for a password before you know which campaign you want makes no sense when each has its own. Choosing a campaign is what raises the prompt.
- **While only one campaign exists, nothing changes.** The picker auto-selects it silently, so existing players of The Eternal see exactly what they saw before.
- **Per-campaign passwords.** `Campaign.accessHash()` resolves from the registry and falls back to the `ACCESS_HASH` in `00-config.js` for the original campaign, so nobody's password changes. The access cookie is campaign-scoped: passing one campaign's gate never admits you to another.
- **The registry lives in the existing table** under row id `__registry` — no schema change, no new policy, and it can never collide with a campaign because `normalizeSlug()` requires a leading `[a-z0-9]`. It is cached in localStorage so the picker and the gate both work offline, and The Eternal is a built-in fallback entry so a bad cache cannot lock the table out.
- **Two ways back to the picker:** a "Choose a different campaign" button on the password gate, and Settings → General → Campaign → Switch.
- **Creating a campaign** is DM-only, from Settings → Campaign app settings. Name, short name and a password; only the SHA-256 is stored. A new campaign starts empty with every feature on and its own Supabase row, photo folders, local save and photo cache.
- **Switching reloads the page.** A campaign owns the state object, the realtime subscription, the photo cache and any open sheet, so a reload is safer than swapping in place and costs one already-cached round trip through the service worker.

## v41.5 — Per-campaign feature toggles

The DM can turn whole areas of the app off for a campaign. **Settings → Campaign app settings → Features.** Everything defaults on, so an existing campaign is unchanged.

- **Eight features:** Ship, Codex, Fleet Holdings, Bastion Holdings, Treasure, Calendar, Captain's Favour, Admin. The More hub, Settings, crew profiles, the Past Log, the DM Screen and every easter egg are always on and are not listed.
- **Off means hidden, never deleted.** A hidden feature keeps every record; switching it back on restores it exactly as it was.
- **New `assets/js/25-features.js`** owns the catalogue and enforces it by wrapping the existing functions, the same way `23-bastions.js` layers over the nav: `getNavPrefs` / `navAllKeys` / `shipHubMembers` for the buttons, `App.go` for deep links and restored session screens, `Render.all` for the active screen, and `Store.upgradeState` for the flags. A `locked: true` nav item still obeys its flag.
- **Fleet and Bastions filter by pane, not by screen**, because they share `state.fleet` and the one Holdings screen. Turning one off forces the pane to the other and hides its tab; turning both off removes Holdings entirely.
- **Codex off is a surface toggle.** It hides the Codex screens and nav; the place/chart/NPC/quest records and the cross-link engine keep running, because Bastions, Fleet and the map markers are built on them.
- **The chrome adapts.** With Ship off, the header shows the campaign name instead of the ship, the supply/anchored pill leaves the top bar (the day pill and Pass 1 Day stay — time is campaign-wide), and Mutiny Mode cannot fire since it is driven by ship morale.
- **A `requires` mechanism** is in place for genuinely dependent features: a dependent is treated as off while its requirement is off, its toggle is disabled with the blocker named, and switching a requirement off switches its dependents off too. No feature declares one yet.

## v41.4 — The roster is the crew list

The DM can now add, rename and remove crew profiles. `CREW_PROFILES` is gone; `state.roster` is the source of truth.

- **New DM-only Settings group, "Campaign app settings".** Crew profiles (add / rename / remove) and the Captain's Favour owner. Phase 3 will add the per-campaign feature toggles here.
- **`SEED_CREW` populates an empty roster only.** The old code re-applied the hardcoded list on every load, which would have silently resurrected anyone the DM removed.
- **Removal is deactivation, never deletion.** A removed profile disappears from sign-in, the party strip and the coin ledger, and their officer post, ship captaincy and Commodore seat are released — but their coins, carried items, menu layout, portraits and Codex links are all kept, and restoring them brings everything back. The DM profile cannot be removed, and at least one profile must remain.
- **Renaming moves every name-keyed store.** Roster ids never change, so portraits, Captain's Favour, plot hooks, ship captains, Commodore links and family/romance links are untouched by construction. Coins, carried items, officer posts, NPC romances, menu preferences, past log entries, day-pass records and the signed-in name all follow the rename, and the old name is kept as an alias so older Codex mentions still resolve. `App.crewNameKeyedStores` documents the full list.
- **Captain's Favour ownership is a roster id** (`state.campaign.favourOwnerId`), not the name "Guy". It survives a rename, clears itself if that profile is removed, and the DM can reassign it. With no owner set, the board is DM-only and still renders.
- Remaining campaign-specific names (`SEED_CREW`, `SEED_DM`, `SEED_FAVOUR_OWNER`) all live in `01-data.js`. No other file names a player.

## v41.3 — Campaign identity (multi-campaign groundwork)

No user-visible change. Every campaign-scoped key now derives from a single module, `assets/js/00b-campaign.js`, instead of the string `the-eternal` appearing as a literal in a dozen unrelated places.

- **`Campaign.slug` is the one source of truth.** Storage paths, the `shackles_campaign_state` row id, the realtime channel name, the backup payload, localStorage keys and the IndexedDB photo cache all derive from it.
- **The Eternal keeps every key it already has.** Storage paths already began with `the-eternal/`, so those are unchanged by construction. `Campaign.localKey()` and `Campaign.imageCacheKey()` deliberately return the *unsuffixed* key while the active campaign is the legacy one — no device migrates its save, its undo history, or re-downloads a cached photo. Only a genuinely new campaign gets suffixed keys, and it starts empty.
- **Photo cache keys are now campaign-scoped.** Record ids are only unique *within* a campaign (roster ids are lowercased first names; seeded records use fixed ids like `barnabas`), so without this a second campaign sharing a browser would have shown The Eternal's portraits.
- **The dev-mode photo tools no longer cross campaigns.** `Cloud.cullFolders()` scans only the active campaign's folders, and the bucket-root legacy folders (`npcs/`, `maps/`, `pcs/`, `roster/`) are included only for The Eternal — a campaign created later has nothing to consolidate and can never propose deleting another campaign's files.
- The active campaign is read from `localStorage.shacklesCampaignV1`, falling back to `the-eternal` whenever it is missing or malformed. Nothing writes that key yet; the campaign picker will.

## v41.2 — Type-to-confirm deletion, and Bastion armaments

- **Deleting a Bastion or a ship now asks you to type its name.** The match ignores capitals and surrounding whitespace, so it is a confirmation rather than a spelling test; the Delete button stays disabled until it matches, and Enter submits. Applied to Bastions, Fleet ships and Codex ships.
- The dialog names exactly what goes with the record — for a Bastion, its turn history, active orders, construction projects and facilities.
- The name is shown in the label, never as the field's placeholder: a greyed copy of the name inside the input reads as already filled in.
- **Unequipped ship weapons can now be mounted at a Bastion.** A new Armaments board on the Bastion sheet mounts anything sitting in the Ship Loadout stores, records its position, whether it is manned and any notes, and totals the crew needed to work everything against the Bastion's stationed crew — flagging a shortfall.
- Mounting takes the weapon **out** of the ship's stores and unmounting puts it **back**, so a weapon is never counted in two places at once.
- Ship Loadout gains a **Mount at Bastion** button on each spare weapon, since that is where you go looking for them.

## v41.1 — Holdings header, Bastion form, and a modern form system

- **Fixed an unreadable header.** The Holdings screen headings sat at **1.32:1** against the dark deck — `02-shell.css` only ever gave a light colour to `h2`, and this screen uses `h3`, so "Bastions" inherited near-black `--ink`. Section headings, hints and screen intros now sit at 4.5:1 or better.
- Replaced the Holdings title block with a proper header: a gold eyebrow, a display-weight title, a one-line description and the counts as inline pills instead of three large tiles.
- **A Bastion can now be deleted from the dialog you actually open.** Delete previously existed only on the detail sheet, never on Edit Bastion.
- Rebuilt Edit Bastion into grouped sections — Identity, Garrison, On the map, Detail — with a status picker instead of a free-text field, and a new toggle for whether defensive walls fully enclose the site (the condition for removing two dice from attack losses, which the Attack calculator now reads).
- **The geographic marker follows the location.** Markers at the chosen Place, or on its chart, are grouped first under "At <place>"; everything else moves to a second group. An exact name match is named in the automatic option, and the help text says what will happen. Choosing a Place record overrides the typed location.
- **Modernised every data-entry screen at once.** The new `assets/css/08-forms.css` is unlayered, so restyling the generic patterns each modal already uses lifts all of them without touching markup: uppercase field captions, larger fields with inset shadow and a clear focus ring, drawn select chevrons, checkbox rows as tappable strips that tint when checked, and an action bar that separates a destructive button from the confirming one.

## v41.0 — Bastion redesign

Replaces the Bastion experience end to end. `23-bastions.js` keeps data normalisation, chart and marker handling, Codex connections, navigation and the weekly schedule; the new `24-bastion-ux.js` layer owns the catalogue of order options, the facility picker, the facility sheet, the group turn wizard, construction projects and the event resolver. New styles live in `assets/css/07-bastion-ux.css`.

### Order options

- Every one of the 37 facilities now carries **structured order options** rather than one summary sentence and one shared duration. The Arcane Study offers an Arcane Focus (7 days, free), a blank book (7 days, 10 GP) and a magic item (level 9+); the Infirmary's 14-day potion upgrade and 7-day antitoxin no longer have to share a single number.
- Options carry their own duration, cost, expected outcome, minimum level and, where the rules define one, a **roll table** — Gaming Hall winnings, Trophy Room trinkets, Teleportation Circle invitations, Observatory discoveries, Spirit Vault strain.
- Facilities with a chosen subtype (Garden type, Training Area trainer, Pub beverage, Archive reference book, Guildhall guild, Workshop tools) carry those choices as data instead of a free-text field.
- Passive, always-on benefits — charms, Workshop inspiration, Sacristy spell refreshment, Infirmary triage — are listed separately from orders.

### Facility picker

- Replaces the 47-row checkbox list with **tiles**, two-up on wide screens. The order verb is a solid colour block; the facility's effect is one plain-language line; prerequisites appear only as an amber strip.
- A sticky **slot tracker** shows filled and empty pips instead of a sentence, turning red when over budget.
- **Filter chips by order type**, a text search, and an "Available now" toggle that hides locked tiers — at level 5 that takes the list from 47 rows to 11.
- Repeatable facilities (Barrack, Garden, Stable, Training Area) get a proper −/n/+ stepper in place of the bare number input.

### Group turn wizard

- Three steps: **who is taking the turn** (with each player's last turn shown, so rotation is visible), **orders**, then **review** with total cost and completion day.
- Choosing an order now means picking a concrete option, which fills in duration, cost and expected outcome automatically. The free-text box is optional detail rather than the only input.
- Issuing an order applies its side effects: stocking the Armory sets its stocked state, a Barrack Recruit adds four defenders, a War Room Recruit adds a lieutenant.

### Construction projects

- New **Construction** board per Bastion covering the timed work the rules actually define: basic facilities (500/1,000/3,000 GP at 20/45/125 days), enlargements (500 GP/25 days and 2,000 GP/80 days), defensive walls (250 GP and 10 days per 5-ft square, or 1 day with a Masons' Guild) and Garden retypes (21 days).
- Each project writes a linked entry to the campaign calendar and **completes itself** when time advances past its due day, adding the facility or wall squares. DM and Dev get **Complete now** on any project.
- Special facilities deliberately have no build timer: the rules grant them through level advancement, so adding one would be inventing a rule.

### Event resolver

- One sheet lists every unreviewed event, already rolled, with its flavour sub-roll made and its mechanics worked out. **Accept all** clears a backlog in one tap.
- **Players can close out the harmless events themselves** — All Is Well, Friendly Visitors, Magical Discovery, Refugees and Treasure. Anything that costs defenders, demands a spend, takes a facility offline or introduces an NPC (Attack, Criminal Hireling, Extraordinary Opportunity, Guest, Lost Hirelings, Request for Aid) shows the player why it is waiting and stays with the DM, as do Reroll and Write up.
- The **Attack calculator** rolls 6d6 — d8s while the Armory is stocked — less two dice for a fully enclosing wall and one per housed War Room lieutenant, notes available Infirmary rerolls, and applies losses to the defender roster on accept.
- Friendly Visitors, Refugees, Criminal Hireling, Guest, Treasure and All Is Well all resolve their own dice.

### Catalogue prune and the event unlock (landed first)

- Reduced the special-facility catalogue from 47 to **37**, removing the ten Eberron (`EFA`) facilities. The catalogue is now `DMG'24` and `RHW` only.
- A saved facility whose catalogue entry no longer exists is **retired**, not silently rewritten. The previous `|| SPECIAL_FACILITIES[0]` fallback meant a de-catalogued facility reloaded as an Arcane Study; retired records now keep their name and notes, are shown to the DM, occupy no facility slot and accept no orders.
- **Bastion Events no longer block Bastion Turns.** Events are rolled the moment the Maintain order is issued, as the rules describe, and arrive already rolled and named. An unread event is a tappable notice in the schedule banner, never a disabled button.
- A long absence now records **one** collapsed "the party was away for N turns" entry instead of fabricating one turn per missed week for every Bastion. Advancing sixty days with three Bastions previously manufactured two dozen pending events, every one of which had to be cleared by hand before anybody could take another turn.
- Turn history and the turn detail sheet show the rolled d100 and event name instead of "pending DM resolution"; the DM action is now a write-up rather than a gate.

## v40.37 — Public Bastions

- Removed the Secret Bastion option. All Bastions are shared party Holdings and are visible to every player.
- Removed Bastions from the secret-record index and removed the secrecy controls from Add/Edit Bastion.
- Existing Secret Bastions migrate into ordinary public Bastions without changing their IDs, facilities, crew, orders, chart links or turn history.
- Linked Bastion charts are also made public so every player who can open the Bastion can use its floor plan and facility markers.
- World charts, Place charts, markers, NPCs, Events and all other supported secret records retain their existing secrecy rules.

## v40.36 — Weekly Bastion turns and expanded facilities

- Tied the group Bastion Turn cycle to campaign time at **one turn every 7 campaign days**.
- Added a shared schedule banner showing the next due day, days remaining, availability and unresolved Maintain events.
- Players can take the group turn only when it is due. DM/Dev can use an explicit early-turn override, which restarts the seven-day cycle from the override day.
- When campaign time advances beyond an untaken due day, the app records that missed group turn as **Automatic Maintain** for every Bastion and creates pending Bastion Events for DM/Dev resolution.
- Pending Bastion Events must be resolved before the next group turn can be taken.
- Campaign-time jumps process every missed seven-day turn, not only the most recent one.
- Moving the campaign day backwards realigns the next Bastion Turn to the corrected day without deleting existing history.
- Expanded the special-facility catalogue from the original DMG list to **47 facilities** across `DMG'24`, `RHW` and `EFA`.
- Added the previously missing Ancient Altar, Artificer’s Forge, Cabinet of Curiosities, Construct Forge, Dragonmark Outpost, Infirmary, Inquisitive Agency, Kundarak Vault, Lightning Generator, Liminal Space, Lyrandar Helm, Manifest Zone, Museum, Navigator’s Helm, Orien Helm, Rookery, Séance Parlor and Spirit Vault.
- Added facility source labels, source-page references where supplied, catalogue search and Haunted-facility tracking. Spirit Vault and Liminal Space are always Haunted.
- Preserved variable order timing through each facility’s editable duration field, including 0-day, 7-day, 14-day, 21-day, 28-day and longer custom projects.

## v40.35 — Holdings and Bastions

- Promoted **Holdings** from the Ship hub to a permanent top-level navigation area.
- Replaced the legacy **Islands** holding type with **Bastions** while preserving existing non-ship Holding IDs, names, locations, crew, notes and map references.
- Added **Fleet** and **Bastions** panes under Holdings.
- Added a campaign-wide Bastion Level controlled by DM/Dev: **5, 9, 13 or 17**.
- Added group Bastion Turns, order progress, due campaign days, DM resolution and Maintain-triggered Bastion Events.
- Added a third chart type: **Bastion chart**, with Basic Facility, Special Facility, Defence, Entrance/Passage and Bastion Feature markers.
- Added geographic links between Bastions and World/Place markers through exact-name matching or stable manual assignment.
- Changed marker long-press activation to **1.5 seconds**.
- Added Bastions to the modern Connections system.

## Data migration

No Supabase SQL migration is required. Bastion data remains in the existing shared campaign JSON.

On load:

- existing Fleet records with `kind: "Ship"` remain Fleet Ships;
- existing non-ship/Island Holdings remain Bastions;
- existing Bastion facilities gain their catalogue source and Haunted metadata without changing IDs;
- existing campaigns receive a Bastion Turn due on their current campaign day, avoiding fabricated historical missed turns;
- after that first due turn, the seven-day schedule continues automatically;
- existing Bastion charts and facility-marker metadata remain preserved through older chart normalisation layers;
- legacy Secret Bastions and their linked Bastion charts are made public.

## Deployment

Upload the contents of this folder to the existing Cloudflare Pages project. Do not upload the enclosing folder itself if using direct upload.

Cache-busting and offline shell versions are synchronised across:

- `index.html`
- `assets/js/00-config.js`
- `sw.js`

## Validation completed

### v41.0 automated checks

83 assertions across two harnesses that load the real `23-bastions.js` and `24-bastion-ux.js` in a sandbox: catalogue count and tier spread, EFA retirement without slot loss or silent rewriting, missed-turn collapse, turn availability with unread events, order-option durations and costs, wizard attribution and side effects, project costs and calendar linkage, self-completion on time advance, the Attack calculator with and without Armory, walls and lieutenants, player-versus-DM event permissions, location-driven marker grouping, computed contrast ratios for every colour shipped against the deck, case- and whitespace-insensitive delete confirmation including the wrong-name path, and weapon conservation between ship stores and Bastion emplacements. Production markup is also rendered against production CSS and screenshot-checked for layout regressions.


- JavaScript syntax checks across all application scripts
- facility catalogue count, uniqueness, level and source checks
- weekly turn due-day and lockout checks
- missed-turn Automatic Maintain generation across single and multi-week campaign jumps
- DM/Dev early-turn override behaviour
- campaign-day rollback schedule realignment
- Haunted-facility migration and always-Haunted enforcement
- group turn attribution, order timing and Maintain exclusivity
- Bastion-publicity, navigation, chart-link and service-worker regression checks
- ZIP integrity checks
