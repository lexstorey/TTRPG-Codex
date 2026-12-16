# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of seven. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v46.38**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **v46.38 — Days to the next event.** Things to watch reads "Next event in 5 days" (or tomorrow, today)
  above the date.
- **v46.37 — Battle's fleet rows.** Each squadron in Battle › Fleet reads like Ship › Fleet's table:
  face, name over commodore · ships · guns, then AV · Damage · DV · Hits under one header.
- **v46.36 — Dave's fleet list.** Squadrons take hits and repairs from their editor and sink ships as hits fall;
  the desktop table reads AV · Damage · DV · Hits; the flagship has a hits bar in Battle › Fleet.
- **v46.35 — Sync no longer rolls back.** A device whose save had failed days earlier no longer
  wins every clash when it next opens (newer stamps win, otherwise the cloud); deleted entries
  are no longer offered back as "entries only this device has".
- **v46.34 — The DM Screen.** Players (who knows how much), Every secret (filter by player, DM only,
  revealed lately) and Plot hooks; a player's page shares secrets with them. Three columns on a desktop.
- **v46.33 — One secret system.** Every Codex entry has "Who can see this" (Everyone · Some people ·
  DM only); secrets show a purple lock and who knows, and their sheet has Share and Reveal. The
  easter eggs are switched off until their own pass.
- **v46.32 — Small fixes.** Deleting from a record's sheet closes the sheet; Maps › Places
  headings span the row on a wide screen.
- **v46.31 — Codex › All, redesigned.** The page the app opens on shows the next game and where
  the party is, story threads, what's coming up and who changed what; a story thread's page is
  redrawn with its people and ships as rows.
- **v46.30 — Opens on the Codex.** A new visit lands on Codex › All instead of Ship › Helm;
  a refresh still keeps the page you were on.
- **v46.29 — The book waits shut.** The opening holds the shut book until the app has drawn
  (0.9 s at most), then plays the animation and sound together.
- **v46.28 — Sound on a refresh.** The opening's sound is set up the instant it starts, so a busy
  refresh no longer drops it.
- **v46.27 — Smooth on a refresh.** The opening no longer stutters while the app draws underneath,
  and never waits long for the cloud.
- **v46.26 — The opening keeps time.** Its chime rings on the beat even when sound is allowed
  late, and it waits for the app (and its cloud copy) before fading.
- **v46.25 — The opening, every time.** It plays on each load, with a page turn and a brass
  chime; Settings › This device chooses every time, once a day or off, and the sound.
- **v46.24 — The daily opening.** Once a day the logo's book opens and Codex+ comes
  into focus as the app loads; a tap skips it.
- **v46.23 — Manning the ship.** Loadout shows the crew it takes and what's spare,
  asks before going short, and Android Back steps through Ship's tabs.
- **v46.22 — Battle, Fleet and Loadout.** Ship › Battle: the ship's vitals and
  Sailing · Chase · Combat · Boarding · Fleet, where a tap moves everyone to that stage.
  Fleet and Loadout are redrawn, with a new weapon picker.
- **v46.21 — Modification pictures.** Each ship modification has a picture tile:
  add one, tap it to see it full screen, change or remove it.
- **v46.20 — Item pictures open.** Tapping an item's picture (ship loot or a
  player's item) opens it full screen, as on every other Codex sheet.
- **v46.19 — Two little things.** Favour's dots sit under their icons; Crafting's
  "finished" count sits on the same line as the others.
- **v46.18 — The genie, for real.** Closing a channel list squeezes the list itself,
  rows and all, down into its button, like a window minimising on a Mac.
- **v46.16 — Sucked in, properly.** Closing a channel list pinches it into a
  funnel and pours it down into its button, instead of shrinking it.
- **v46.15 — Alex's list of twelve.** Gold and plunder use the add-up adjust
  sheet; Take lists the players; exhaustion is editable (0–5); clearer council
  tiles; smaller launcher icon; the channels sheet shrinks into its button.
- **v46.14 — Slower, visible animations.** The bottom-button pop and the
  channel list's rise and fall take about twice as long and move further.
- **v46.13 — The channels rise and fall.** A button's channel list rises out of
  the bottom bar and drops back into it when the button is tapped again.
- **v46.12 — The bottom buttons pop.** A tap gives a little, the icon pops and
  the lit pill grows in, all inside a quarter of a second; pages open as fast
  as before.
- **v46.11 — The DM's desktop list.** Codex lists go to three columns on a
  wide screen; Gods and Events are their own categories; Treasure's coins sit
  beside Who holds what; a plan's levels open on Fit the chart; the border
  history no longer stores shapes (the campaign is 85% smaller to save); the
  30-second cloud check no longer downloads the campaign; a picture still in
  use is never deleted from storage.
- **v46.10 — Creating a campaign says why it failed.** Create shows
  "Creating…", gives up after 15 seconds, and shows the cloud's reason in
  the flow instead of under it.
- **v46.9 — The lit tab follows the page.** A tab under the header always
  lights the page that is showing (Ship and Calendar could lag behind).
- **v46.8 — A second tap closes.** Tapping a bottom button again closes the
  menu of channels it opened.
- **v46.7 — Places and the spacing pass.** Maps › Places in Pinned and A–Z
  sections with unrecorded names folded away; the bar's sheets no longer
  slide under the tab strip; nothing in the app is cramped or cut off.
- **v46.6 — The council.** The Pirate Council lives in Codex ›
  Organisations: a card with the balance, a page of lords by allegiance,
  a sheet per lord, and five columns to drag between on a desktop.
- **v46.5 — Pop-ups and the toast.** A parchment toast with who or what it
  is about and a bar for the time left; the are-you-sure card, things to
  watch, what changed, the suggestion box and the notices from the boards;
  every older dialog in the same look.
- **v46.4 — Table and the DM Screen.** Party, Next game, Dice ledger,
  Coins and Documents as tabs; a page per person's dice; a dossier per
  player on the DM Screen.
- **v46.3 — Holdings.** A turn banner and a card per bastion, a page per
  bastion with its rooms, a sheet per facility, and the turn in three steps
  that records a maintained bastion's event.
- **v46.2 — Calendar, Events, Crafting.** A month in the campaign's own
  calendar (tendays for Harptos), an Events tab with a sheet per event, and
  crafting cards with a page per project.
- **v46.1 — Ship.** Helm tiles and parts, a sheet to damage or repair a part
  and one to change a store, the drawn ship for Loadout, tick-box duties,
  Fleet and Captain's Favour as the boards draw them.
- **v46.0.1 — Settings pages, and new campaigns.** You, Backups and the
  other pages open inside Settings; the party password can be changed;
  a four-step flow makes a new, empty campaign with a first-steps card;
  deleting and the deleted list follow the boards.
- **v46.0 — The way in, and Settings.** Full-screen gates (campaigns,
  password, who, DM seat); Settings in four parts; Campaign setup with the
  module switches.
- **v45.9 — The desktop sidebar.** From 900px a rail of groups and a sidebar
  of channels (with Codex counts and Pinned) replace the phone bars.
- **v45.8.1 — Group strips.** Ship, Calendar, Holdings, Table and the DM
  Screen get their strip under the campaign bar; the header stays put and
  shrinks as you scroll.
- **v45.8 — The bottom bar and Menu.** Codex · Maps · two module slots ·
  Menu; tap the lit one for its channels; Menu lists every group. The menu
  customiser is gone.
- **v45.7 — The campaign bar.** Name ▾ for campaigns, Day for passing time,
  Anchored, and a cloud that explains the sync state; the old Pass 1 Day rail
  is gone.
- **v45.6 — The approved designs, and the icons.** Every Codex+ design
  board is in `design/`, and the chosen Lucide/Tabler icons are vendored;
  nothing looks different yet.
- **v45.5 — Deleting and importing campaigns.** Three-step delete with a
  30-day cloud backup; import a backup file as a new campaign.
- **v45.4 — One Characters list.** All · Alive · Dead · Retired on Codex ›
  Characters; "Fallen PCs" is gone.
- **v45.3 — Module rules.** The DM hides Codex categories; Fleet, Favour and
  Crafting follow their module; the council sits in Organisations.
- **v45.2.1 — Eleven more calendars.** Eberron, Exandria, Greyhawk, Golarion
  (PF2e), Gregorian and more, taken from Simple Calendar's MIT presets.
- **v45.2 — Calendar presets.** Golarion (unchanged), Forgotten Realms
  (Harptos) or simple days, chosen by the DM per campaign.
- **v45.1.2 — The Codex+ icon.** A new icon on the home screen, browser tab
  and Apple devices.
- **v45.1.1 — Codex+.** The name is Codex+ everywhere (was TTRPG Codex+).
- **v45.1 — Codex+.** The app's new name; the header shows the campaign
  (renamable by the DM), and profiles and passwords say party, not crew.
- **v45.0 — Groups in the data.** First step of Codex+: groups,
  channels and module switches are modelled; nothing looks different yet.
- **v44.29 — Charts open fitted.** A chart opens on Fit the chart; Maps ›
  Places rows fit the screen again; marker chart buttons are labels only.
- **v44.28 — A marker is the place.** A place marker's sheet shows its
  location views and chart tiles; the Open place button is gone.
- **v44.27 — Charts open filled.** A remembered zoomed-out view no longer
  makes a chart open small; closer remembered views still come back.
- **v44.26 — See-through pictures.** A PNG with a transparent background
  shows on an off-white card instead of disappearing into a dark frame.
Full notes for the current delivery are in [SETUP.md](SETUP.md). How to work on
the project, run the checks and avoid known traps is in [CLAUDE.md](CLAUDE.md).

## Deploying (the zip for Cloudflare)

Don't use GitHub's green "Download ZIP" button. It wraps everything in a
`TTRPG-Codex-main/` folder. Instead, every merge to `main` builds a flat zip,
with `index.html`, `sw.js`, `_headers` and `assets/` at the base level and no
dev files:

**https://github.com/lexstorey/TTRPG-Codex/releases/download/site/shackles-site.zip**

Upload that zip as it is. The build (`.github/workflows/site-zip.yml`) checks
that every file the page and its offline cache need is in the zip before
publishing it.

## Running locally

```bash
python3 -m http.server 8899      # from the repo root
# open http://localhost:8899/index.html
```

On localhost the app runs local-only and never touches the real campaign,
unless the address ends in `?cloud=live`.

## Checks

Playwright scripts in `tools/` assert against the rendered page. Each release
adds a `tools/vNNNN-check.py` (`v4266` for 42.66, `v4300` for 43.0).

```bash
python3 tools/v4302-check.py
python3 tools/contrast-check.py
python3 tools/layout-check.py
node tools/globals-check.js
```
