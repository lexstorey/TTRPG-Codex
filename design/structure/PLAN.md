# Codex+ — structure plan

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

## 2 · Decisions (Alex, 2026-10-25)

| # | Question | Decision |
|---|---|---|
| 1 | Name | **Codex+** (everywhere, home screen included; was "TTRPG Codex+") |
| 2 | Where switching campaigns lives | In **Settings**. Tapping the campaign name in the header opens it there. There is no separate Campaign group. |
| 3 | Admin | Renamed **Table**, and core |
| 4 | Campaign day | Core and always in the header (Day N, then Pass 1 day or Custom) |
| 5 | Holdings | Its own optional module |
| 6 | Treasure | Stays in Codex, with a gold-and-plunder card in Ship › Stores that opens it. With Ship off, **ship gold is called party gold** and **plunder is hidden**. |
| 7 | Council | Folded into Codex › Organisations: a council is an organisation with a board view. It is no longer a separate button. |
| 8 | Crafting | Inside Calendar |
| 9 | Phone bottom bar | **Codex · Maps · two module slots · Menu** |
| 10 | Who sets the layout | **Nobody.** The layout is fixed by the app, and the personal nav customiser is removed. The DM only switches optional modules on or off, when creating the campaign or later in Settings. |
| 11 | Expanding a group on a phone | The first tap opens the group's last channel. Tapping the active slot again opens a sheet of its channels. |
| 12 | Campaign bar | Campaign name (switch) · Day and Pass time · sync status · **the anchored switch, when Ship is on** |
| 13 | Condensing | Every group's strip condenses on scroll |
| 14 | Desktop | Left sidebar with collapsible groups |
| 15 | New campaign | **No templates.** Start blank, flip the module switches, then follow setup steps (first chart, the party, the ship if Ship is on). **Anyone** can create one and becomes its DM. |
| 16 | Calendar presets | Golarion (Absalom Reckoning), Forgotten Realms (Harptos, with its common events) and Simple days (for third-party settings). The DM picks one. |
| 17 | Ship rules | Skull & Shackles rules **are** the Ship module. There is no generic ruleset. |
| 18 | Campaign look | Name only: no subtitle, crest or accent colour |
| 19 | Codex categories | The DM switches each category on or off. Ships (and so plunder) follows the Ship module: with Ship off it can't be turned on. |
| 20 | Wording | "Party" everywhere: party profile, party password. No "crew". |
| 21 | Ship parts | **Fleet** and **Captain's Favour** switch off separately. Helm, Stores, Loadout and Actions always come with Ship. |
| 22 | Characters | Fallen PCs and Characters merge into one category, filtered Alive / Dead / Retired |
| 23 | DM Screen | Its own group, shown only to the DM, and to anyone in dev mode, who sees what the DM sees |
| 24 | The Shackles campaign | Becomes a normal campaign: same data, modules set to what it uses now, no special case in the UI |

## 3 · Core and optional

**Core: always on, can't be switched off**

| Group | Contains |
|---|---|
| Codex | All · People · Quests · Places · Organisations (with council boards) · Ships* · Treasure · Handouts · Characters (alive, dead, retired) · Gods · Events. *Ships only with the Ship module. Each category can be switched off except People, Quests and Places. |
| Maps | Charts · Places · markers, territories and the party marker |
| Table | Party profiles · next game · dice ledger · coin counts · documents |
| Settings | Switch campaign · campaign setup and modules (DM) · your preferences · backups and sync |
| Campaign day | Header only: Day N · Pass 1 day · Custom |

**Optional: the DM switches these per campaign**

| Module | Always included | Parts that switch off separately | Adds elsewhere |
|---|---|---|---|
| Ship (Skull & Shackles rules) | Helm · Stores · Loadout · Actions | Fleet · Captain's Favour | Codex › Ships, plunder, "ship gold" naming, the anchored switch in the header |
| Holdings | Bastions · facilities · orders | none | "Show on chart" links |
| Calendar | Calendar (Golarion, Harptos or simple days) · events | Crafting | festivals in the Calendar strip |

**DM only:** the DM Screen group (also shown in dev mode).

## 4 · Navigation

```
Phone bottom bar:  Codex · Maps · [module] · [module] · Menu
Desktop sidebar:   campaign name ▾, then every group, collapsible
Menu (phone):      the same list as the sidebar
```

Groups and their channels:

```
Codex ▾     All · People · Quests · Places · Organisations · Ships · Treasure ·
            Handouts · Characters · Other
Maps ▾      Charts · Places
Ship ▾      Helm · Stores · Loadout · Actions · Fleet · Favour
Holdings ▾  Bastions · Orders
Calendar ▾  Calendar · Events · Crafting
Table ▾     Party · Next game · Dice ledger · Coins · Documents
DM ▾        DM screen                 (DM and dev mode only)
Settings    Switch campaign (+ dev: deleted campaigns) · Campaign setup ·
            Preferences · Backups · Export / import
```

A group with one channel acts as a plain button. A group whose module is off
is not shown. Old deep links and share links map to a group and channel.

### Inspiration: Tailchat (Apache-2.0, read 2026-10-25)

[Tailchat](https://github.com/msgbyte/tailchat) is a Discord-style app whose
layout is the one planned here. Read from its source (`client/web/src/routes/
Main/`: `Navbar`, `Content/Group/Sidebar`, `GroupHeader`, `SidebarItem`,
`components/GroupSection`). These are ideas to design from, not code: it's
React, Codex+ isn't.

1. **Three columns on desktop:** a thin icon rail, the active group's sidebar,
   then the content.
   - The rail is personal items, a divider, the groups as square icons, and
     Settings (plus "install the app") pinned at the bottom.
   - For Codex+, the rail holds the groups (Codex, Maps, Ship…), the sidebar
     holds that group's channels, and Settings sits at the rail's foot.
2. **The active group is marked by a pill on the rail's edge,** and a small
   dot means something new (Tailchat: unread).
   - For Codex+, a dot could mean an overdue event (Calendar), a turn due
     (Holdings), or a new handout (Codex). It's an option for the design
     pass, not decided.
3. **The sidebar's header is the group's name with a ▾.**
   - Tailchat's opens Details · Invite · Leave.
   - For Codex+, the campaign name ▾ opens Switch campaign · Campaign setup
     (DM) · Settings. That's the "tap the name" of decision D2, made visible.
4. **Collapsible sections:** a small header with a chevron that turns when
   open, and the items indented behind a faint left rule. They animate by
   max-height and are open by default.
   - For Codex+, the same, with open/closed state remembered per person and
     campaign (as Codex editor sections are).
5. **A long-press (right-click on desktop) on a channel opens a short menu:**
   Copy link, Open in new window, Pin.
   - For Codex+: Copy link (27's share links) and Open in new tab on desktop.
     No Pin: the layout is fixed (D10).
6. **Modules register where they appear** (Tailchat's plugin panels name a
   position: `navbar-personal`, `navbar-more`, a group panel). That's what
   `App.GROUPS` in 104 already is: a module adds its group and channels, and
   the shell draws whatever is switched on.
7. **On a phone, Tailchat keeps the rail and slides the sidebar in from a menu
   button.** Codex+ decided otherwise (D9, D11): a bottom bar, with the
   group's channels in a sheet. The rail becomes the bottom bar; the sidebar
   becomes the sheet and Menu.

## 5 · Header

1. **The campaign bar** is always shown, on one line:
   - campaign name (tap: Settings › Switch campaign);
   - Day N (tap: Pass 1 day · Custom);
   - the anchored switch (Ship on only);
   - sync status.
2. **The group strip** changes with the group and condenses on scroll:

   | Group | Its strip |
   |---|---|
   | Codex | search · filter · add, then the type rail |
   | Maps | search · add, then Charts / Places |
   | Ship | ship name and Helm summary (supplies, morale, day limit) |
   | Calendar | month and date, today's festivals |
   | Holdings | holding name, next turn |
   | Table | next game countdown |

## 6 · Settled after the first round (2026-10-25)

| # | Question | Decision |
|---|---|---|
| 25 | Who fills the two free bar slots | Fixed rule: the first two switched-on modules in the order **Ship, Calendar, Holdings**. A slot left over goes to **Table**. Everything else is in Menu. The Shackles campaign gets Codex · Maps · Ship · Calendar · Menu. |
| 26 | Table in the bar | **Menu only**, unless a slot is left over (rule 25). It is used between sessions, not mid-play. |
| 27 | Pass time without Ship | It advances the day, crafting and holdings, and spends no supplies |
| 28 | Dev mode | Still unlocked by tapping the sync status |
| 29 | Saved personal layouts | Dropped. The customiser and its saved data are removed. |
| 30 | Campaign password | Set by the creator, changeable later in Settings |
| 31 | Deleting a campaign | **DM and dev mode only.** Deleting first takes a **cloud-only** backup, never stored on a device. Backups are listed under dev options in Settings › Switch campaign, can be restored from there, and are removed after **30 days**. |
| 31a | Confirming a delete | Three steps, in order:<br>1. Type the campaign's name exactly.<br>2. Type `abcdefghijklmnopqrstuvwxyz`.<br>3. A final "Are you sure you want to delete all campaign files for [campaign name]?" with Delete and Cancel.<br>A mistyped field keeps Next disabled, and Cancel at any step deletes nothing. |
| 32 | Export / import | A campaign can be exported to a file and imported as a new campaign (DM or dev) |
| 33 | Events with Calendar off | Hidden |

Nothing is open. Further questions come from the design pass.

## 7 · Build order (after the design pass)

Each step is its own release with its own check, and nothing visible breaks
in between.

1. **Groups in the data.** Groups and channels on `NAV_DEFS`; Council folded
   into Organisations; old keys mapped. No visual change.
2. **Identity and wording.** Codex+ branding, the campaign name in the
   header, and "party" for "crew".
3. **The header split.** Campaign bar plus the group strip.
4. **The fixed bottom bar and Menu** (phone), then the sidebar (desktop).
   Remove the customiser.
5. **Module rules.**
   - Ships category tied to Ship;
   - party gold when Ship is off, and plunder hidden;
   - category on/off switches;
   - Crafting as a part of Calendar.
6. **Calendar presets.** Golarion, Harptos with its events, and simple days.
7. **Campaign creation and removal.**
   - Create: blank, module switches, setup steps; anyone creates a campaign and
     becomes its DM; the creator sets the password.
   - Delete (DM or dev): type the name, type the alphabet, then a final
     are-you-sure; a cloud backup is kept for 30 days.
   - Export and import a campaign.
8. **Characters and Fallen merged.**
9. **The check across campaigns.** Shackles and a blank campaign side by side,
   each module off in turn, old links, offline, no data lost.

## 8 · Brief for Claude Design

This is pass A (the shell). The full schedule of passes A–H, and which
release each must come before, is in `IMPLEMENTATION.md` › Design passes.


Design the shell of a mobile-first campaign companion for tabletop RPG
groups, "Codex+". Seven-person tables, used at the table on phones and
on a desktop by the GM. Keep today's look: dark brown header, parchment cards,
brass accents. The boards in `design/codex-tabs` and `design/map` are the
current style.

Decisions in §2 are fixed; follow them. Boards wanted (390×844 phone unless noted):

1. **Campaign bar plus Codex strip**, at rest and condensed on scroll.
2. **The same bar with the Ship strip, and with the Calendar strip.** This shows
   how the strip changes with the group.
3. **The bottom bar.** Codex · Maps · two campaign slots · Menu, with one group
   active.
4. **A group's channel sheet** (from tapping the active slot), for Ship.
5. **Menu**: campaign name on top, groups collapsible (Discord-style),
   Table, Settings and the DM group.
6. **Settings › Switch campaign**, with two or three campaigns, reached from the campaign name.
7. **A campaign with only core switched on**: what the bar and Menu look like
   with almost nothing optional.
8. **Desktop (1280×800).** The sidebar with groups, the header and a Codex list.
9. **New campaign: the module switches** (Core shown locked; Ship with Fleet and
   Favour; Holdings; Calendar with its preset and Crafting), then a setup step.

Reference: §4 › Inspiration: Tailchat (the rail, the pill, the ▾ header,
collapsible sections). Design from those ideas in Codex+'s own look.

Content rules:
- Plain English, sentence case, no exclamation marks.
- Labels from §3.
- The campaign name in the bar is "The Shackles" on boards 1–5, and "Ptolus"
  on board 7.
- "Party", never "crew".
- The anchored switch appears in the campaign bar only when Ship is on.
