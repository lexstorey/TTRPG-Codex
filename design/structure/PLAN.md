# TTRPG Codex+ — structure plan

Drafted 2026-10-25, against web-v44.29. Planning only: nothing here is built.
It replaces the earlier navigation notes (which were written against v42.56
and are out of date in places, see §1).

The goal: one app any table can set up for its own campaign, where the
Shackles game is just one campaign in it, not the thing the app is built
around.

---

## 1 · Where the app is today (audited)

**Navigation.** `App.NAV_DEFS` (05) lists 20 buttons. The bottom bar shows an
ordered, per-person list of them (31, the menu customiser), with three
templates: Classic, Ship app first, Campaign app first. Two hubs exist already:
**Ship** (Helm · Stores · Loadout · Actions) and **Codex**. More is fixed in place.

**Modules.** `25-features.js` already holds a per-campaign on/off list
(`state.campaign.features`), set by the DM. Everything defaults to on.
Turning a module off only hides it; its data stays.

| Feature id | Covers today |
|---|---|
| `ship` | Helm, Stores, Loadout, Actions |
| `codex` | Codex (records stay on even when off, because holdings and markers use them) |
| `fleet` | Fleet |
| `bastions` | Bastions (the Holdings screen) |
| `calendar` | Calendar |
| `favour` | Captain's Favour |
| `crafting` | Crafting |
| `admin` | Admin |

Council and the DM Screen are not in that list, so they are always on.

**Campaigns.** `00b-campaign.js` and `26-campaigns.js` already support
several campaigns. Each has its own slug, password, storage folder, local keys
and realtime channel, plus a picker. "the-eternal" is the legacy campaign and
keeps its old keys.

**Already done since the old notes.** Spoils is retired. Treasure (ship gold,
plunder, every item) is a Codex category since v44.5. The old notes' "move
Coin & Plunder to Stores" step is already settled differently. Don't redo it
without deciding to (§6, decision 4).

**Shackles-specific code** (files that mention Shackles, Golarion, The Eternal,
Absalom or Pathfinder):
- **Branding.** `index.html` (title, app name, header "The Eternal / Shackles
  campaign control", the gate headings) and `manifest`.
- **Seed data.** `01-data.js` (the ship *The Eternal*, "Shackles Campaign",
  day 23 / limit 90) and `01b-map-seed.js` (the Isles of the Shackles chart).
- **Calendar.** `00-config.js`: the Golarion calendar (Absalom Reckoning,
  4712 AR) and festivals, in about 10 files.
- **Ship rules.** Skull & Shackles infamy, plunder and morale, in about 11–15
  files (the Ship module).
- **Wording.** "crew profile", "Pass 1 Day" as the global top bar, the
  "Shackles campaign control" subtitle.
- **Keys and backend.** `shackles*` localStorage keys, the `shackles-images`
  bucket and the `shackles_campaign_state` table. **These stay as they are**:
  renaming them strands every device's saved copy and every stored picture.
  They are invisible to players.

---

## 2 · What is required and what is optional

Three tiers. **Core** can't be switched off. A **module** is switched per
campaign by the DM. A **part** is switched inside a module.

### Core: every campaign has these

| Group | Contains | Why it is core |
|---|---|---|
| **Codex** | People, Quests, Places, Organisations, Ships, Treasure, Handouts, Gods, Characters, Fallen | It is the app. Everything else links into its records. |
| **Maps** | Charts, Places, markers, territories, the party marker | Required by Alex's decision. Markers are Codex places. |
| **Table** (was Admin) | Party profiles, next game, dice ledger, coin counts, documents | Every table has players and sessions. It is player-facing, so not "Admin". |
| **Campaign** | Switch campaign, campaign setup (DM), settings, backups, navigation | Has to exist to switch at all. |
| **Campaign day** | The day counter and Pass time | Crafting, holdings, events and "last edited Day N" all count days. A campaign without a named calendar still has days. |

The Codex categories that are **types**, not modules, can be hidden per
campaign without a module switch. For example: Ships for a land campaign, Gods
for a godless setting. That is a Codex setting ("Show these categories"), not
navigation.

### Modules: the DM switches these per campaign

| Module | Parts (each can be switched off) | Depends on | Today's feature ids |
|---|---|---|---|
| **Ship** | Helm, Stores, Loadout, Actions · **Fleet** · **Captain's Favour** · *Skull & Shackles rules* (infamy, plunder, morale) | Campaign day | `ship`, `fleet`, `favour` |
| **Holdings** | Bastions, facilities, orders | Maps (located on charts), Campaign day | `bastions` |
| **Calendar** | Named calendar and months, festivals, events, **Crafting** | Campaign day | `calendar`, `crafting` |
| **Council** | Council board and allegiance | Codex people | not yet listed. Add it to `FEATURE_DEFS` |
| **DM Screen** | DM-only tools | none | always on for the DM. Leave it as is |

**Holdings: its own module, or a part of Maps?** The old notes put it under
Maps. Recommendation: its own module. It works as a group of its own: bastions
are run from their facilities and orders, with a "Show on chart" link. A 5e
bastion game wants it; a sea game may not.

**Calendar presets.** "Golarion (Absalom Reckoning)" becomes one preset
beside "Simple (Day 1, Day 2…)" and "Custom months". The Shackles campaign
picks Golarion, and nothing else changes for it.

**Ship rules presets.** The infamy, plunder and morale rules are "Skull &
Shackles". A generic ship (crew, stores, cargo, no infamy) is the default
everyone else gets.

---

## 3 · Navigation: groups and channels

Discord's pattern maps cleanly:

| Discord | Here |
|---|---|
| Server | Campaign (the switcher at the top) |
| Category | Group |
| Channel | Screen |

**Groups and their channels:**

```
Campaign ▾        The Shackles · Switch campaign · Campaign setup (DM)
Codex ▾           All · People · Quests · Places · Organisations · Ships ·
                  Treasure · Handouts · Other            (core)
Maps ▾            Charts · Places                        (core)
Holdings ▾        Bastions · Orders                      (module)
Ship ▾            Helm · Stores · Loadout · Actions · Fleet · Favour (module)
Calendar ▾        Calendar · Events · Crafting           (module)
Council           (module, one channel, so no group)
Table ▾           Party · Next game · Dice ledger · Coins · Documents (core)
DM ▾              DM screen (DM only)
Settings          (core, under Campaign or More)
```

A group with one channel left on (for example Ship with only Helm) behaves as
a plain button. A group with every channel off disappears.

### Phone

- **Bottom bar: at most five slots.**
  - Codex and Maps are always there.
  - Up to two slots for the campaign's other groups. The DM sets the default;
    each person can change it, as with today's customiser.
  - **Menu** is last.
- **Tapping a group's slot** opens its last-used channel (remembered per
  person, per campaign).
- **Tapping the active slot again**, or holding it, opens a short sheet of that
  group's channels. This is how a group "expands" on a phone. Every group's
  channels are in Menu too, so nothing depends on discovering the hold.
- **Menu** is the full Discord-style list:
  - the campaign switcher on top;
  - every group, collapsible, open/closed remembered;
  - Table, Settings and the DM tools.

This replaces today's 20-button customiser with a choice of two slots. The
customiser can stay as "Navigation" in Settings, with groups instead of
loose buttons.

### Desktop (from about 900px)

- A left sidebar replaces the bottom bar.
- The campaign switcher sits at the top; groups collapse and expand, with
  channels inside them.
- It is the same structure as Menu, always open.

### Rules

- Common actions stay one tap away. Pass time is in the header (§4), not
  inside Calendar.
- Old deep links and saved sessions (`App.go('stores')`, share links) still
  land: each old screen key maps to group + channel.
- Switching a module off hides its group. Its data is never deleted.

---

## 4 · The sticky header

Today one header (ship name, subtitle, sync, Pass 1 Day, Custom, day, summary)
sits above every screen. That is the main Shackles assumption in the shell:
the ship is the app.

**Proposal: two layers.**

1. **The campaign bar** is always there, one line:
   - campaign name (the switcher);
   - the campaign day (tap: Pass time · Custom);
   - sync status.
   The day and Pass time stay one tap away from everywhere, because every
   module counts days.
2. **The group's own strip** sits under the campaign bar and changes with the
   group. It condenses on scroll, as the Codex's does today (`89`).

   | Group | Its strip |
   |---|---|
   | Codex | search · filter · add, then the type rail (today's) |
   | Maps | search · add, then Charts / Places / Bastions (today's) |
   | Ship | ship name, Helm summary (supplies, morale, day limit) |
   | Calendar | month and today's date, festivals today |
   | Holdings | the holding's name, next turn |
   | Table | next game countdown |

The ship summary moves out of the global header into Ship's strip.
Campaigns without a ship never see it.

---

## 5 · Leaving the Shackles behind

- **App name.** "TTRPG Codex+" or one of:
  - **Codex+**, short enough for a phone home screen;
  - **Campaign Codex**;
  - **Tablebook**.
  Recommendation: **Codex+** on the home screen icon, "TTRPG Codex+" in the
  title and gate.
- **Campaign identity.** Name, subtitle, crest/picture and accent colour
  belong to the campaign (`state.campaign`). The header shows the campaign
  ("The Shackles", "Dave's Ptolus game"), not "The Eternal". The ship's name
  is Ship-module data.
- **Wording.** "Crew profile" becomes "your profile" (Ship campaigns can still
  say crew). The gate's "Skull & Shackles" eyebrow becomes the campaign's
  subtitle.
- **Seeds.** A new campaign starts empty:
  - no Isles chart;
  - no ship;
  - one "Add your first chart" step in setup.
  The Shackles seed becomes the Shackles template's content.
- **Templates** when creating a campaign. A template is a module set, calendar
  preset, ship rules preset, Codex categories, default bottom-bar slots and
  optional seed:

  | Template | What it sets up |
  |---|---|
  | **Blank** | core only |
  | **Pathfinder: Skull & Shackles** | today's app, exactly |
  | **Sea campaign** | Ship with generic rules, Calendar simple |
  | **5e with bastions** | Holdings, Calendar, Crafting |

  The DM can change any switch after creation.
- **What stays Shackles-named on purpose.** Storage keys, the bucket and the
  table (§1). The legacy campaign keeps its keys.

---

## 6 · Decisions for Alex

1. **The name.** TTRPG Codex+ / Codex+ / something else.
2. **Table vs Admin** for the core group. Recommendation: Table.
3. **Holdings:** its own module, or a part of Maps. Recommendation: its own.
4. **Treasure:** stays in Codex (as now), or splits again so ship gold and
   plunder live in Ship › Stores. Recommendation: stays in Codex, with Stores
   showing a gold-and-plunder card that opens it. One record, two doors.
5. **Phone bar:** two free slots plus Codex, Maps and Menu. Or three free slots
   without a fixed Maps.
6. **Who sets the bottom bar.** The DM sets a default per campaign, and each
   person can override it. Or each person only.
7. **Council:** keep, or fold into Codex › Organisations.

---

## 7 · Build order (after the design pass)

Each step is its own release with its own check, and nothing visible breaks
in between.

1. **Groups in the data.** Add `group` and `channels` to `NAV_DEFS`, and Council
   to `FEATURE_DEFS`. Map old keys to group + channel. No visual change.
2. **Campaign identity.** Name, subtitle and colour come from `state.campaign`,
   and the branding goes to "TTRPG Codex+". The Shackles campaign looks the same
   except for the app name.
3. **The header split.** Campaign bar plus the group strip; the ship summary
   moves into Ship.
4. **The new bottom bar and Menu** (phone), then the sidebar (desktop).
5. **Presets.** Calendar presets (Golarion becomes one) and the ship rules preset
   (Skull & Shackles becomes one).
6. **Campaign setup and templates.** Create a campaign from a template, with an
   empty start; the Shackles template reproduces today.
7. **The check across campaigns.** Blank and Shackles campaigns side by side, each
   module off in turn, old links, offline, and no data lost on switching off.

---

## 8 · Brief for Claude Design

Design the shell of a mobile-first campaign companion for tabletop RPG
groups, "TTRPG Codex+". Seven-person tables, used at the table on phones and
on a desktop by the GM. Keep today's look: dark brown header, parchment cards,
brass accents. The boards in `design/codex-tabs` and `design/map` are the
current style.

Boards wanted (390×844 phone unless noted):

1. **Campaign bar plus Codex strip**, at rest and condensed on scroll.
2. **The same bar with the Ship strip, and with the Calendar strip.** This shows
   how the strip changes with the group.
3. **The bottom bar.** Codex · Maps · two campaign slots · Menu, with one group
   active.
4. **A group's channel sheet** (from tapping the active slot), for Ship.
5. **Menu**: campaign switcher on top, groups collapsible (Discord-style),
   Table, Settings and DM tools.
6. **The campaign switcher** open, with two or three campaigns.
7. **A campaign with only core switched on**: what the bar and Menu look like
   with almost nothing optional.
8. **Desktop (1280×800).** The sidebar with groups, the header and a Codex list.
9. **Campaign setup, step 2: choosing modules**, with Core shown locked and
   modules with their parts.

Content rules:
- Plain English, sentence case, no exclamation marks.
- Labels from §3.
- The campaign name in the bar is "The Shackles" on boards 1–5, and "Ptolus"
  on board 7.
