# Codex+ — implementation steps

Written 2026-10-25 against web-v44.29. Builds what `PLAN.md` decides; the
numbered decisions (D1…D33) refer to its tables. Each step below is one
release with its own `tools/v45NN-check.py` (v45.0 = `v4500`), the usual
suite comparison against the previous commit, docs, merge and zip.

**Order matters.** Steps 1–5 change nothing a player would call broken: the
Shackles campaign looks and works the same apart from names and the header.
Claude Design is needed at the points in "Design passes" below. Codex and
Maps keep the look they have; everything else is redesigned.

**Rules for every step**
- Hide, never delete: a module or category switched off keeps all its data.
- Old screen keys, deep links and share links keep landing (`App.go('stores')`
  etc.) — mapped, never removed.
- No storage key, bucket or table is renamed (`shackles*` stays; PLAN §1).
- The Shackles campaign's `state.campaign.features` is written explicitly
  once (step 1), so later defaults can change without moving it.

---

## Step 1 — v45.0 · groups in the data (no visible change)

Files: `05-app-shell.js`, `25-features.js`, new `104-app-groups.js`.

1. New `104-app-groups.js` → `App.GROUPS`, the table from PLAN §4: each group
   `{ id, label, icon, core, module, channels: [{ id, label, screen, pane?,
   part?, dmOnly? }] }`. Groups: `codex, maps, ship, holdings, calendar,
   table, dm, settings`.
2. `App.channelFor(screenKey)` — every current `NAV_DEFS` key and screen id
   (`overview, stores, loadout, actions, fleet, favour, holdings, calendar,
   crafting, admin, council, quests, npcs, ships, treasure, maps, codex,
   dmscreen, more`) maps to `{ group, channel }`. `council` → Codex ›
   Organisations; `treasure`/`shiploot`/`playeritems` → Codex › Treasure.
3. Switch levels on top of `25-features.js` (built in 104; 25 unchanged):
   - `App.moduleOn` / `partOn` / `categoryOn` / `groupOn` / `groupChannels`.
     Modules: `ship` (parts `fleet`, `favour`), `holdings` (reads 25's
     `bastions` flag; the saved id is not renamed), `calendar` (part
     `crafting`).
   - `state.campaign.codexCategories` (id → boolean, absent = on) for D19;
     `ship` needs the Ship module, `event` needs Calendar; People, Quests,
     Places can't be hidden.
   - **Deferred to step 4:** Codex and Admin stop being switchable. Their
     toggles still work in v45.0 because removing them changes the Settings
     screen; `groupOn('table')` already treats Table as core.
4. Migration in `Store.upgradeState`: 25 already writes every feature flag
   out; 104 adds `featuresVersion: 2` and cleans `codexCategories`. (Boot
   loads state before 104 exists, so the first load is normalised on the
   next merge/commit; `categoryOn` treats junk as on meanwhile.)
5. Check `v4500`: every old key maps; Shackles state upgrades with all its
   modules on; a fixture with `features.bastions=false` comes out
   `holdings=false`; no DOM change on Codex, Maps, Helm.

## Step 2 — v45.1 · identity and wording

Files: `index.html`, `site.webmanifest`, `00b-campaign.js`, `26-campaigns.js`,
`07-render.js`, the files listed under "crew" below, icons.

1. App name **Codex+** (D1): `<title>`, `application-name`,
   `apple-mobile-web-app-title`, the manifest's `name`/`short_name`,
   gate headings. New icon set (192/512/maskable) — needs a design.
2. Header title = `state.campaign.name` (D18); remove the "Shackles campaign
   control" subtitle and the ship name from the header (the ship name moves
   to Ship's strip in step 3).
3. "Crew" → "party" in player-facing text (D20): profile gate, password gate,
   settings copy. Files with the word: 00b, 01, 05, 07, 08, 09, 10, 13, 22a,
   25, 26, 27. Code identifiers stay.
4. Gate eyebrow "Skull & Shackles" → the campaign's name.
5. Check `v4501`: no "Shackles"/"Eternal"/"crew" in rendered text of a fresh
   blank campaign (gates, header, Settings); Shackles campaign shows "The
   Shackles" as its name.

## Step 3 — v45.2 · the header split

Files: `index.html` (`.topbar`), `07-render.js` (`topSummary`), `46-sticky-headers.js`,
`89-codex-condense.js`, `27-sticky-headers.css`, new CSS file.

1. **Campaign bar** (D12): name (→ Settings › Switch campaign), `Day N`
   (→ Pass 1 day · Custom, today's `Forms.confirmAdvance` / `customTime`),
   anchored switch when `moduleOn('ship')` (today's `scavengeMode` toggle),
   sync pill (still the dev tap, D28).
2. **Group strip** below it, drawn per group: Codex and Maps keep their
   existing sticky blocks (they move under the bar, unchanged); Ship gets
   ship name + today's helm summary (moved out of `topSummary`); Calendar
   month/date/festivals; Holdings name/next turn; Table next game.
3. Condense on scroll for every strip (D13): generalise 89's hysteresis
   (`ON_AT 120 / OFF_AT 40`) to the strip container, not just `#screen-codex`.
4. Pass time without Ship (D27): `Actions.advanceTime` skips supply spend and
   the supplies line in its confirm when `!moduleOn('ship')`; crafting and
   holdings still advance.
5. Check `v4502`: bar contents with Ship on/off; strip per group; condensed
   height; advancing 3 days with Ship off changes day + crafting, not supplies.

## Step 4 — v45.3 · fixed bottom bar, channel sheet, Menu (needs boards 3–5)

Files: `05-app-shell.js` (`renderNav`), `31-menu-customiser.js` (removed),
`50-nav-rail.js` (removed or reduced), `56-codex-navigation.js`, `22-device-back.js`,
new `105-app-nav.js` + CSS.

1. Bar = Codex · Maps · slot · slot · Menu, slots by D25 (first two on of
   Ship, Calendar, Holdings; leftover → Table).
2. Tap a group → its last channel (remembered per campaign in
   `localStorage`, `Campaign.localKey('shackles-last-channel')`); tap the
   active slot again → channel sheet (D11).
3. Menu screen (`screen-more` reused): Discord-style list — campaign name,
   then every group collapsible (open state remembered), DM group only for
   DM/dev (D23), Settings last.
4. Codex and Admin switches removed from Settings (core, deferred from
   step 1).
5. Remove the customiser and its saved prefs (D29): delete 31's UI, ignore
   and clear `navPrefs` keys on load; `NAV_TEMPLATES` removed.
6. Device Back: from a channel → previous channel; from a group's root →
   Codex.
7. Retarget checks that drive the old nav (search `tools/` for `NAV_DEFS`,
   `navPrefs`, `.bottom-nav button` — expect 10–20 files).
8. Check `v4503`: bar for Shackles = Codex·Maps·Ship·Calendar·Menu; core-only
   = Codex·Maps·Table·(empty→hidden)·Menu; second tap opens sheet; Menu
   groups collapse; DM group hidden for a player, shown in dev mode.

## Step 5 — v45.4 · desktop sidebar (needs board 8)

1. From 900px the bar becomes a left sidebar with the same Menu structure,
   always open; content shifts right. The map viewer's 380px side panel and
   the record modals must still fit at 1280.
2. Check `v4504` at 1280×800: sidebar present, no bottom bar, no overlap
   (`layout-check.py`), Codex list width.

## Step 6 — v45.5 · module rules (done as v45.3; Council kept its data on the NPC — see CLAUDE.md)

1. Treasure (D6): with Ship off, "Ship gold" reads "Party gold" and plunder
   cards, filters and fields are hidden (data kept). Ship › Stores gets a
   gold-and-plunder card opening Codex › Treasure.
2. Codex category switches (D19) in Settings › Campaign setup; hidden
   categories leave the type rail, All counts, search and connections lists
   (records still resolve if linked — shown, not listed).
3. Council folded into Organisations (D7): an organisation can show "Council
   board" (today's 37 board, reading `memberNpcIds`); `screen-council` kept
   only as a redirect.
4. Crafting as a Calendar part (D8): nav under Calendar; `advanceTime` still
   ticks it while Calendar is on; off hides it.
5. Events hidden with Calendar off (D33).
6. Fleet / Favour as Ship parts (D21).
7. Check `v4505`: each switch off → its UI gone, its data untouched (deep
   compare), switch back on → identical.

## Step 7 — v45.6 · calendar presets (done early, as v45.2 — see CLAUDE.md)

Files: `00-config.js` (the Golarion block), calendar render, new
`106-calendars.js`.

1. `state.campaign.calendar = 'golarion' | 'harptos' | 'simple'` (D16);
   Shackles is written as `golarion`.
2. Move Golarion's months, weekdays, start year and festivals into a preset
   object; add Harptos (12×30 days + the five festival days, Shieldmeet every
   4 years, Dale Reckoning) with its common holidays; Simple = "Day N" only,
   no months.
3. Everything that formats a date goes through `Calendar.format(day)`.
4. Check `v4506`: same day number formats correctly in each preset; Shackles
   dates unchanged (compare rendered strings before/after).

## Step 8 — v45.7 · campaign creation, password, setup steps

Files: `26-campaigns.js`, `00b-campaign.js`, Settings.

1. New campaign (anyone, D15): name → password (D30) → module switches with
   Core locked (board 9) → calendar preset → created; creator becomes its DM
   (roster entry flagged DM).
2. Starts empty (no Isles chart, no ship: `01-data.js` / `01b-map-seed.js`
   seeds become Shackles-only); first-run setup steps: add a chart · add the
   party · add your ship (Ship on).
3. Password change in Settings (DM).
4. Check `v4507`: create a blank campaign end to end in local-only mode;
   switching back to Shackles shows Shackles data; new campaign has no
   Shackles strings or records.

## Step 9 — v45.8 · delete, backups, export / import (done as v45.5 — see CLAUDE.md)

1. Delete (DM or dev, D31) with the three-step confirm (D31a): type name →
   type `abcdefghijklmnopqrstuvwxyz` → "Are you sure you want to delete all
   campaign files for [name]?".
2. Before deleting: write the whole state to a cloud row
   `__trash:<slug>:<iso date>` (same table, underscore ids can't collide) and
   move pictures under `<slug>/` to `__trash/<slug>/<date>/` in storage.
   Nothing written to the device.
3. Settings › Switch campaign › dev options: list trashed campaigns with
   days left, Restore.
4. **30-day removal needs the server** (recipe: `REUSE.md` › Deleting after 30 days): either a Supabase scheduled job
   (`pg_cron`) deleting old `__trash:` rows and folders, or the app purging
   expired ones whenever a DM/dev opens that list. The second needs no
   backend change but only runs when someone looks. Decide at this step.
5. Export a campaign (DM/dev) to a file; Import creates a *new* campaign
   from it (never overwrites). Today's backup export (`10-actions-images.js`,
   images inlined) is the starting point.
6. Check `v4508` (against the test project when configured, else local
   stubs): delete refused on wrong name / wrong alphabet / Cancel; trash row
   written; restore brings back identical state; import makes a second slug.
7. Security note: access is a shared campaign password, not per-person
   accounts, so "DM only" is enforced in the app, not by the database. Worth
   knowing before relying on it.

## Step 10 — v45.9 · Characters and Fallen merged (done as v45.4: the data was already one category; see CLAUDE.md)

1. One Codex category "Characters" with an Alive / Dead / Retired filter
   (D22); Fallen PCs become Characters with status Dead (data moved in
   `upgradeState`, ids kept so links survive); `pcs` and roster entries
   reconciled.
2. Check `v4509`: counts before = after; a fallen PC's links still open.

## Step 11 — v46.0 · across campaigns

The full check: Shackles and a blank campaign side by side; each module and
part off in turn; old links and share links; offline (service worker) in
both; switching campaigns leaves nothing stale; data identical after every
off/on. Then the CLAUDE.md rewrite for the new structure.

---

## Design passes (Claude Design)

Codex and Maps keep their current look (`design/codex-*`, `design/map`), and
their screens are only fitted into the new shell. **Everything else is
redesigned from scratch.** That means the shell (header, bottom bar, Menu,
sidebar), and every screen of Ship, Holdings, Calendar, Crafting, Table,
Settings, the DM Screen, the gates and campaign setup.

Each pass delivers boards to `design/<folder>/`, like the existing ones:
standalone HTML, phone 390×844 plus one desktop board, annotated. A pass must
be in the repo before the release that builds it.

| Pass | Boards | Needed before | Folder |
|---|---|---|---|
| **A · Shell** | Campaign bar plus each group's strip, at rest and condensed (Codex, Maps, Ship, Calendar, Holdings, Table). Bottom bar with active states. A group's channel sheet. Menu. Desktop sidebar. App icon and name lockup. The Day/Pass time sheet. The anchored switch. | **Step 3** (header). Board for the bar and Menu before step 4, desktop before step 5. | `design/shell/` |
| **B · Gates & Settings** | Choose a campaign. Password. Profile pick. Settings home. Switch campaign (plus dev: deleted campaigns, with days left). Campaign setup (modules, parts, categories, calendar preset). Password change. The three delete steps. Export/import. | Step 2 (gates, with the new name). The rest before step 8. | `design/settings/` |
| **C · New campaign** | Create flow (name → password → modules → calendar) and the first-run setup steps (first chart, the party, the ship). An empty campaign's Codex, Maps and bar. | Step 8 | `design/settings/` |
| **D · Ship** | Helm, Stores (with the gold-and-plunder card), Loadout, Actions, Fleet, Captain's Favour. | Step 12 | `design/ship/` |
| **E · Calendar & Crafting** | Month view in each preset (Golarion, Harptos, simple days), festivals and events, a crafting project, the crafting list. | Step 7 (presets), then step 13 | `design/calendar/` |
| **F · Holdings** | Bastion list, a bastion with facilities, orders and a turn. | Step 14 | `design/holdings/` |
| **G · Table** | Party profiles, next game, dice ledger (with a person's sessions), coin counts, documents. | Step 15 | `design/table/` |
| **H · DM Screen** | The DM's tools as a group. | Step 15 | `design/dm/` |
| **I · Icons** | One icon set for the bottom bar, Menu groups, channel sheets and the desktop rail (Alex, 2026-10-25: "all of these icons need another pass"). The Codex type icons (85) stay as they are and set the style. | Step 4 (the bar ships with pass A's icons and swaps them when I lands) | `design/icons/` |
| **J · Shared dialogs** | Everything that isn't one group's screen: toasts and Undo, the change log, alerts, sync and conflict notices, the state-recovery offer, image rescue, confirm dialogs, the suggestion box, and the Skuttles piano (an easter egg on `screen-keyboard`). Also the Codex and Maps dialogs that predate their boards: add menu, Codex health, backlinks and mentions, family and romance links, plot hooks, location gallery and views, the chart form, levels, the marker form and marker order. | Step 16 | `design/shared/` |

Order to commission them: **A, B, then C**, since the structure steps need
them. D–J can be done one at a time while steps 1–11 are built.

**Drafts so far (2026-10-25), as Claude Design canvases, private to Alex:**
A (shell, 11 boards), D (Ship, 9), E (Calendar and Crafting, 7), F (Holdings,
6), G and H together (Table and DM Screen, 8), J (pop-ups, 9), and B and C together (sign-in, Settings and the new-campaign
flow, 17), and I (icons, 7: about 90 icons from Lucide and Tabler, each checked
pixel for pixel against its original). Each copies into its `design/<folder>/`
once Alex approves it. Every pass now has a draft.

### Every screen has a board

Alex (2026-10-25): "We don't want the old visual format anywhere present."
Codex and Maps already have their boards. Everything else is listed here with
its pass. A screen or dialog that is missing from this table is a gap, so add
it before step 16 closes.

| Today (screen id or opener) | Becomes | Pass |
|---|---|---|
| header, `#bottomNav`, `screen-more`, the nav customiser | campaign bar, bottom bar, Menu, desktop rail (the customiser is removed) | A |
| `Forms.confirmAdvance`, `customTime`, `setCampaignTime`, `dayPassLog` | the Day sheet | A |
| the picker (`openCampaignPicker`), `openPlayerGate`, `openDmLock`, `dmPassword` | gates | B |
| `playerSettings`, `cloudSettings`, `campaignAdmin`, `campaignFeatures`, `codexCategories`, `campaignCalendar`, `renameCampaign`, `switchCampaign`, `deletedCampaigns`, `deleteCampaign`, `importBackup`, `importCampaign` | Settings and Campaign setup | B |
| `createCampaign` and first run | the create flow | C |
| `screen-overview` (Helm), `screen-stores`, `screen-loadout`, `screen-actions`, `screen-fleet`, `screen-favour`, and their forms (`resource`, `adjustResource`, `shipStats`, `shipSystem`, `weaponSlot`, `selectWeapon`, `weaponCatalogue`, `fitting`, `officer`, `crew`, `crewManager`, `fleet*`, `favourOwner`, `infamy`, `falseFlag`, `openDuty`, `openMovement`, `openOfficers`, `openShipCrew`) | Ship | D |
| `screen-calendar`, `openCalendar`, `openHoliday`, `openAllHolidays`, `openFestivalManager`, `customFestival`, `timeEvent`, `gameDates`, `screen-crafting`, `craftProject`, `claimCraft` | Calendar and Crafting | E |
| `screen-holdings`, `bastion*`, `openHolding`, `openBastionTurn`, `openBastionFacility`, `openFacilityReference`, `openHoldingWorldMap` | Holdings | F |
| `screen-admin` (dice ledger, sessions), `session`, `openPartyRoster`, `rosterMember`, `rosterImage`, `playerCoins`, `document`, `openArcSlots`, `openBoardSheet` | Table | G |
| `screen-dmscreen`, `openSecretRecord`, `openSecretPlaceReview`, `openMyPrivateThreads` | DM | H |
| `screen-council` | goes (the council row in Organisations, v45.3) | — |
| `screen-treasure`, `screen-npcs`, `screen-quests`, `screen-ships` | go (Codex covers them; only old filter handlers still call them) | — |
| `screen-keyboard` (the Skuttles piano), `openAlerts`, `openLog`, `undoLast`, `openSuggestionBox`, `Forms.imageRescue`, the toast, the recovery offer | shared dialogs | J |

Step 16 ends with a sweep: open every row above in the app at 390px and at a
desktop width, and compare each with its board. Then search `styles.css` for
selectors that still draw a visible screen. Anything still in the old style
fails the step.

Brief for each pass:
- `PLAN.md` §2 and §6 (the decisions) and §8 (content rules).
- The current screen, as a screenshot and its features, so nothing is lost.
- The look of Codex and Maps as the family resemblance to keep: dark brown
  header, parchment cards, brass accents.

## Visual redo releases (after the structure)

These come after step 11 and follow the boards. Like the structure steps,
each is one release with its own check.

| Step | Release | Rebuilds | Board |
|---|---|---|---|
| 12 | v46.1 | Ship: Helm, Stores, Loadout, Actions, Fleet, Favour | D |
| 13 | v46.2 | Calendar and Crafting | E |
| 14 | v46.3 | Holdings | F |
| 15 | v46.4 | Table and DM Screen | G, H |
| 16 | v46.5 | Settings polish, the shared dialogs, and everything left in the old style (the sweep in "Every screen has a board") | B, J |

Rules for these steps (the same ones the Codex redesign used):
- Rebuild the markup to the boards, keeping every field id, action and data
  path.
- Retarget the old checks that assert the old markup; don't delete them.
- Run `contrast-check` and `layout-check` on every redone screen.

---

## Rough size

| Step | Size | Risk |
|---|---|---|
| 1 groups data | small | low |
| 2 identity | small | low (icons need design) |
| 3 header | medium | medium — sticky/condense code is fragile |
| 4 bar + Menu | large | high — touches every nav path and ~15 checks |
| 5 sidebar | medium | medium |
| 6 module rules | large | medium — many small hides |
| 7 calendars | medium | medium — every date string |
| 8 creation | medium | medium |
| 9 delete/backup | medium | high — destructive; server cleanup |
| 10 characters merge | medium | high — data migration |
| 11 cross-campaign | medium | — |
| 12–16 visual redo | large each | medium — markup rebuilt, data paths kept |
