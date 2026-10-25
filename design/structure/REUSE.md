# Codex+ — what we can reuse (researched 2026-10-25)

For each step of `IMPLEMENTATION.md`: is there an existing project whose
code or data would do part of the job? Only code or data with a licence
that allows it is a candidate. A repo with no licence is "all rights
reserved", whatever it looks like.

## Worth taking

### Calendars: Simple Calendar's presets (MIT)

[vigoren/foundryvtt-simple-calendar](https://github.com/vigoren/foundryvtt-simple-calendar)
is MIT-licensed. Its npm package (`foundryvtt-simple-calendar` 2.4.18) holds
14 calendars as JSON in `src/predefined-calendars/`:

| File | Calendar | Shape |
|---|---|---|
| `harptos.json` | Forgotten Realms | 12 months + 6 festival days, tendays, leap every 4, Selûne, 10 holidays |
| `golarianpf1e.json` | Golarion, Pathfinder 1e | leap every 8 (the rule Codex+ uses; Skull & Shackles is 1e) |
| `golarianpf2e.json` | Golarion, Pathfinder 2e | **leap every 4**, a different rule |
| `eberron.json` | Eberron | 12 months, 29 holidays |
| `exandrian.json` | Exandria (Critical Role) | 11 months, two moons, 22 holidays |
| `greyhawk.json` | Greyhawk | 12 months + 4 festival weeks, two moons |
| `darksun.json` | Dark Sun | 12 months + 3 intercalary, two moons |
| `warhammer.json` | Warhammer | 12 months + 6 intercalary, 8-day week |
| others | `gregorian`, `symbaroum`, `forbidden-lands`, `exalted`, `traveller-ic`, `dsa-tde5e` | |

Its model matches the presets 105 already uses:
- intercalary months map to `festival` months;
- `numberOfLeapYearDays` maps to the leap day;
- `leapYear.customMod` maps to the leap rule;
- `weekdays` maps directly;
- each moon's `cycleLength` and `firstNewMoon` map to `moon`;
- `notes` map to holidays.

Its Harptos is the same 18-entry structure Codex+ built (Shieldmeet a 0-day
month in non-leap years), which is an independent check on v45.2.

**Done in v45.2.1.** A small adapter that turns these files into Codex+ presets, the
JSON vendored under `assets/vendor/simple-calendar/` with its LICENSE and a
`PROVENANCE.json` (as Leaflet and Geoman are). That gives about ten more
calendars, a Golarion PF2e variant, and their Selûne anchor (30.45 days, a
known new moon) in place of the one estimated in v45.2.

**Caveat:** the MIT licence covers their files. The calendar names, festival
names and descriptions belong to each setting's publisher. That's the same
position as the Golarion festival list the app already has, and fine for a
private table app; it would matter if Codex+ were ever sold.

### Deleting after 30 days: Supabase's `pg_cron` (step 9)

The [Supabase pg_cron docs](https://supabase.com/docs/guides/database/extensions/pgcron)
give a scheduled job that deletes rows older than an interval. That is the
`__trash:` row clean-up, using `now() - interval '30 days'`, with the logic
in a function and only the call scheduled. Deleting rows from
`storage.objects` with SQL doesn't remove the files themselves. Trashed
pictures need the Storage API, which means a small Edge Function on a
schedule, or the app cleaning up when a DM opens the backup list.

### Icons: Lucide (ISC), with Tabler (MIT) for the gaps (pass I)

Checked 2026-10-25 against the npm packages: `lucide-static` 1.61.0 (2,171
icons), `@tabler/icons` 3.49.0 (5,184 outline), `@phosphor-icons/core` 2.1.1
(1,512) and `iconoir` 7.12.1 (1,383).

- **Lucide is the main set.** It is drawn the way ours already are: 24px
  grid, stroke 2, round caps and joins, `currentColor`. It also has the
  most of what this campaign needs: `ship-wheel`, `anchor`, `skull`,
  `castle`, `barrel`, `swords`, `scroll`, `anvil`, `gem`, `flask-conical`,
  `lighthouse`, `drama`, `book-open`, `tent`, `compass`, `coins`, `crown`.
- **Tabler fills the gaps**, in the same 24/2/round style: `treasure-chest`,
  `bucket` (the bilge berth), `masks-theater`, `campfire`.
- Phosphor and Iconoir draw to other grids and weights and would look like a
  second family beside them. Octicons is for developer tools, and Simple
  Icons is brand logos, so neither fits.
- Neither set has a cannon or a pirate flag. Those few stay drawn by hand
  in the same style.

How to take them: vendor only the icons used, as a generated
`assets/vendor/icons/icons.js` (name → path data), with both licences and a
`PROVENANCE.json` giving each tarball's sha256. A `tools/` script rebuilds and
verifies it, as `simple-calendar-build.py` does. Nothing loads from a CDN.

## Ideas only, not code

- **Kanka** (owlchester/kanka) is the best-known open-source campaign
  manager, under **GPL-3.0**. Copying its code would make Codex+ GPL, so use
  it only to see how it organises modules and permissions.
- **Real DM-only security** (PLAN step 9's caveat). Multi-tenant Supabase
  templates with owner/admin/member roles enforced by row-level security
  exist: the
  [Levelup multi-tenancy template](https://levelup.gitconnected.com/supabase-support-multi-tenancy-with-detail-template-project-34f3a3d97ee4),
  [Blackie360/lockin](https://dev.to/blackie360/-enforcing-row-level-security-in-supabase-a-deep-dive-into-lockins-multi-tenant-architecture-4hd2)
  and the [supabase_rbac extension](https://database.dev/pointsource/supabase_rbac)
  (not audited, by its author's account). Their licences weren't verified.
  Adopting the pattern means per-person sign-in instead of a shared password,
  which is a project of its own and not part of v45.
- **The phone bar / desktop sidebar** (steps 4–5). There's no framework-free
  library worth taking on. A
  [CSSScript sidebar-to-bottom-bar demo](https://www.cssscript.com/responsive-side-tab-navigation/)
  shows the pattern, and the
  [Axmed AxSideNav](https://www.mintlify.com/ax-derrick/axmed-design-system/components/sidenav)
  (React) shows a "first four, then More" overflow. Codex+ builds its own,
  to the Claude Design boards, as it did for Codex and Maps.

## Not usable

- **Fantasy-Calendar** (fantasycalendar/Fantasy-Calendar) and the Obsidian
  **Fantasy Calendar** plugin: no licence file found, so all rights reserved.
- **2024 bastion rules**: they're in the 2024 *Dungeon Master's Guide*, and
  it wasn't confirmed that SRD 5.2 (CC-BY-4.0) includes them. Don't import
  rule text. The Holdings module stays a tracker the table fills in.

## Chinese projects (跑团 tools), checked 2026-10-25

Gitee is blocked from the build sandbox, so only projects mirrored on GitHub
were checked. Licences were read from each repo's LICENSE file.

| Project | What it is | Licence | Use for v45 |
|---|---|---|---|
| [Tailchat](https://github.com/msgbyte/tailchat) (msgbyte / moonrailgun) | Discord-style app: groups, collapsible panel groups, channels | Apache-2.0 | **Reference for steps 4–5** (group → channel navigation, collapsing, ordering). It's React, so take ideas, not code. |
| TRPG Engine ([Client](https://github.com/TRPGEngine/Client), [Server](https://github.com/TRPGEngine/Server)) | A TRPG platform with groups, character cards and templates | Client GPL-3.0, Server MIT | The client can't be copied (GPL). The server is a Node backend; Codex+ uses Supabase. Ideas only. |
| [SealDice / 海豹核心](https://github.com/sealdice/sealdice-core) | A dice bot for chat apps (Go) | MIT | Nothing for v45. Possibly a dice-expression reference if the Dice Ledger ever rolls dice. |
| [OlivOS](https://github.com/OlivOS-Team/OlivOS), [Dice!](https://github.com/Dice-Developer-Team/Dice) | Dice bots | AGPL-3.0 | Not usable: AGPL would bind the whole app. |

None of them has calendar presets, a campaign switcher or map tools
beyond what Codex+ already has.

## No outside help needed

These steps are app-specific glue with nothing generic to borrow:
- step 1 (groups);
- step 2 (identity);
- step 3 (the header);
- step 6 (module rules);
- step 8 (campaign creation);
- step 9's typed confirmation;
- step 10 (merging Characters and Fallen).
