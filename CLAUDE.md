# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game. Seven
people use it: Alex (owner), Dave the DM (in-app as "Dr Gideon"), and five
players. It is a vanilla-JS PWA — no build step, no framework, no bundler —
deployed to Cloudflare Pages with Supabase behind it.

Current version: **web-v45.5**.

> **Live is behind.** On 2026-10-08 https://the-shackles-campaign.pages.dev/ was
> serving **web-v42.46**, older than this repo's v42.56 baseline. Check what is
> deployed before assuming a release is live: `curl -s <site>/sw.js | grep VERSION`.

---

## 1 · How to work on this

These are Alex's standing preferences. They are not negotiable defaults; they
are how the project has run for forty-odd releases.

**Audit before you change.** Read the code that already does the thing before
writing code that does it again. This codebase has been burned repeatedly by
parallel systems: a second filter funnel next to `CodexFacets`, a second Share
button next to the one `27-share-links.js` injects, a second image block next to
the one the Place card already rendered. Search first.

**Surgical, scoped edits.** Change the thing asked for. Do not refactor
adjacent code, do not "tidy" files you are passing through, do not rename.

**Prove it rather than claim it.** Do not say a thing is fixed because the code
looks right. Run the checks (§3). Several past releases shipped "done" work that
had changed nothing measurable — a font-weight pass on a font stack with only
two weights, a skeleton migration that reached one of eight record types. If you
cannot measure the change, say so plainly instead of asserting it.

**No apologising, no hedging.** State what happened and what you did about it.

**One zip, one SETUP.md per delivery.** No `STAGE-3-NOTES.md`, no accumulating
scratch files in the repo root. The root holds exactly `CLAUDE.md`, `README.md`
and `SETUP.md` (the old notes files went in v42.58; `v4258-check.py` asserts it).
**Never delete CLAUDE.md** — it is how every session starts.

**Automated tests before every release.** Always. See §3.

**Keep README.md current.** Each release updates its version line and adds
a one-line summary to "Recent releases" (newest first, about three kept).
GitHub shows it on the repo's front page, so a stale one misleads. Commit and
push as work lands, and merge to `main` (Alex's standing request) — merging
is what rebuilds the deploy zip.

---

## 2 · Shape of the thing

```
index.html          ~116 <script> tags + ~65 <link> tags, each with ?v=web-vNN
sw.js               service worker; SHELL_ASSETS precaches the same list
_headers            Cloudflare Pages cache rules (assets immutable, shell no-cache)
assets/js/NN-*.js   load order is the filename number; globals, no modules
assets/css/NN-*.css same
assets/vendor/      embla, minisearch, itemsjs, photoswipe, tom-select, supabase,
                    leaflet, geoman (free), polygon-clipping
                    (each pinned, with PROVENANCE; nothing loads from a CDN)
tools/              Playwright check scripts (§3)
.github/workflows/  site-zip.yml — the deploy zip (below)
```

**Deploy zip.** Every push to `main` builds `shackles-site.zip` with the site
at the zip's base level (GitHub's own "Download ZIP" nests it in
`TTRPG-Codex-main/`). It leaves out `tools/`, `design/`, `*.md`,
`Facilities.csv` and the mockup, fails the build if anything `index.html` or
`SHELL_ASSETS` names is missing, and publishes it to the `site` release:
`releases/download/site/shackles-site.zip`. A new root file the site needs
is included automatically; a new dev-only one should be added to the
workflow's exclude list.

Everything is a global: `App`, `Store`, `Actions`, `Render`, `Utils`,
`Components`, `Modal`, `Forms`, `CodexFacets`, `ImageCache`, `CharacterPhotos`.
Later-numbered files patch earlier ones by reassigning or wrapping.

**Adding a file means three edits, not one:** create it, add a `<script>` to
`index.html` with the current `?v=`, *and* add it to `SHELL_ASSETS` in `sw.js`.
Miss the third and it works online and 404s offline.

`tools/v4258-check.py` fails if `index.html` and `SHELL_ASSETS` ever differ
(five files had drifted out of `sw.js` before v42.58).

**Version bump** touches three files: `sw.js` (`const VERSION`),
`assets/js/00-config.js`, and all 187 `?v=` strings in `index.html`. A
`sed -i 's/web-v45\.5/web-v45.6/g' index.html sw.js assets/js/00-config.js`
does it.

### Data and sync

One Supabase row per campaign holding the whole state as JSON, with optimistic
concurrency on `updated_at`. `Store.saveCloud` → conflict → `_mergeAndRetrySave`
→ three-way merge (`Store.mergeStates` against `_syncBase`). Realtime
subscriptions push other players' changes in.

`Actions.commit(label, details)` is the single mutation path: capture undo
state, save local, re-render, then save cloud. **The cloud is the source of
truth; localStorage is a cache.** A failed local save must never abort the
cloud save — that bug (v41.84) is what made a player's iPhone unable to save
anything once its quota filled. There is an IndexedDB mirror
(`shackles-state-mirror`) as a second local fallback.

**Which project the app talks to** (`00-config.js`, v42.58): the deployed site
always uses production. On `localhost` the app is **local-only** unless the
address has `?cloud=live`, because the checks seed fixture state and several of
them save. A test project is used only when a harness injects
`window.__SHACKLES_TEST_CLOUD__ = { url, key }` before load, and one that is
really production is refused. Do not weaken this.

**Undo and the offline copy (v44.11).** Gods, handouts and crafting vanished
a second after every refresh on Alex's phone: localStorage was full (Undo
kept ten whole campaigns there), a refused save left the old copy, every
load opened that frozen copy and the cloud copy replaced it. Since then:
- `UndoHistory` lives in **sessionStorage** (`persist` trims oldest entries
  to fit); an old localStorage stack is moved to the mirror DB
  (`legacy-undo:<key>`) on load. Each entry keeps `snapshot` (before) and
  `after`; `undo` is `Store.mergeStates(after, before, now)`, each through
  `mergeDefaults` first (it adds empty fields like `updatedAt: ''`, and
  without it a record that went through the cloud reads as changed). Undo
  never restores a whole old campaign again — that wiped everyone else's
  saves since, and is the likeliest way the cloud lost those entries.
- `saveLocal` on a refused write removes the old copy and retries once.
- A cloud save that throws (or "Pull first") calls `markLocalAhead`, and
  saves it, so the next load merges instead of taking the cloud copy.
- `101-state-recovery.js` (`StateRecovery`): `Store._bootLocal` is what
  load opened; the first `applyCloudRow` of a visit stores the id-array
  records it has and the cloud lacks (`shacklesRecoveryV1`, small) before
  the state is replaced — only when the copy was frozen (`Store._bootMirror`:
  the IndexedDB mirror held a copy at load) or `meta.localAhead`, because an
  ordinary copy that predates someone's delete looks the same — or for the
  DM always; it waits while another dialog is open; then offers them: Put them back · Not now · Leave
  them out. A new id-array collection is compared automatically; catalogue
  and history lists are in its `SKIP`. `tools/v4411-check.py`.

Images live in Supabase Storage as hosted URLs, surfaced through `ImageCache`.
The JSON export (`10-actions-images.js`) deliberately *inlines* images as
base64, so a 90 MB backup file does not mean a bloated state — the state is
~0.3 MB. Do not "fix" that again.

---

## 3 · Running and checking

```bash
python3 -m http.server 8899        # from the repo root
# then http://localhost:8899/index.html
```

The checks are Playwright scripts that seed `state` in the page and assert
against the **rendered DOM**, not the source. Requires `playwright` and
`pillow`.

```bash
node --check assets/js/<changed>.js         # syntax, every changed file
node tools/globals-check.js                 # no accidental globals / redeclarations
python3 tools/contrast-check.py             # WCAG AA across ~33 views, by pixel sampling
python3 tools/layout-check.py               # overlapping boxes, cross-parent
python3 tools/v42NN-check.py                # the check for whatever you just built
python3 tools/sync-check.py                 # real two-device sync; skips unless configured
```

**Sync tests** run against a separate Supabase project, never production. Set
it up with `tools/sync/schema.sql` then `tools/sync/seed.sql`, and provide
`SHACKLES_TEST_SUPABASE_URL` and `SHACKLES_TEST_SUPABASE_PUBLISHABLE_KEY` (the
publishable/anon key, never a secret key) as environment secrets. The harness
refuses production by URL, project ref and key, refuses secret keys, and
requires the sentinel row from `seed.sql` before writing anything.

**Failures that are not yours.** Many older checks fail on a clean checkout too,
mostly their "no JS errors" assertion tripping on blocked network requests in a
sandbox. Run the suite on the previous commit as well and compare FAIL lines;
only a difference is yours.

Write a new check for each release and keep it: `tools/v42NN-check.py`, and from
v43 `tools/v43NN-check.py` (`v4300` is 43.0). The old ones
still run; if one fails because the markup it asserts was legitimately
redesigned, **update the check** rather than deleting it or working around it.

> `tools/v4176-check.py` currently fails on both this build and the previous
> one — it expects a short Connections category to start open, which the
> redesign changed. Retarget or retire it.

### Traps that have cost real time

- **`@layer legacy`.** `assets/css/styles.css` is wrapped in `@layer legacy`.
  Every later CSS file is *unlayered*, so **any** unlayered rule beats **any**
  layered rule regardless of specificity. This cuts both ways: it is why the
  post-v37 files work without `!important`, and it is how a stray
  `.bottom-nav { position: relative }` silently killed the sticky footer
  (v41.81). Declared order in `index.html`: `@layer editor-pilot, legacy;`.
- **`27-share-links.js` injects a Share button** into every codex sheet. Do not
  add one in the sheet markup — you get two.
- **`#modal.codex-editor`** is the only safe scope for editor-wide rules.
  Unscoped editor rules renamed crafting's "Start project" button to "Save" and
  gave the Game Dates dialog three conflicting actions (v42.47).
- **`CharacterPhotos.photos()`** derives a throwaway object when a record has no
  album. Code that mutates the result silently loses the write.
- **Own-write echo.** `Store.noteOwnWrite(stamp)` / `isOwnWrite(stamp)` stop the
  realtime channel treating our own save as a remote change (the orange cloud
  flicker). Any new write path must note its stamp.
- **Avatar cropping.** `.avatar img` rules win on specificity; row-level
  overrides need `.lrow .avatar img`.
- **Pages never 404s an asset.** A missing file comes back as `index.html` with
  status 200, so a JS file left out of a deploy fails as a syntax error, not a
  404. Check the response body, not the status.
- **The type scale wins on labels.** `41-codex-refinement.css` sets label sizes
  with `!important` (`--cx-label`). Don't fight it from a later file.
- **`!important` inside a layer beats unlayered `!important`.** `styles.css`
  (`@layer legacy`) forces dialogs to the top on phones with `!important`, and
  `41-codex-refinement.css` forces `font-size: inherit !important` on every
  element inside a record reader. The only way past either is the earlier
  `@layer editor-pilot` with `!important` — see `31-codex-editor.css`,
  `49-codex-filters.css` (the bottom sheet) and `46-editor-connections.css`.
- **Ship officers resolve in one place.** `Components.shipOfficerRef(record,
  role)` — list row, editor and sheet all use it. Ships have no `captain` or
  `commodore` field; reading one is how v42.53 showed "Unassigned" (v42.59).

---

## 4 · The Codex design system (built, v42.44 – v43.2)

Nine record types — NPC, Quest, Place, Ship, Organisation, God, Item, Handout, PC —
used to have eight ad-hoc layouts. They now share one skeleton. The wireframes
these were built from are in `design/` (§6); when something looks wrong, the
board is the reference, not taste.

### Record sheets — `assets/js/82-record-sheet.js`

`Components.recordSheet(spec)` renders every sheet in a fixed block order:

1. **Identity** — portrait/thumb, name once, status chips
2. **Facts** — label left, value right; two columns above 560px
3. **Picture** — single photo beside the facts, *or* the carousel if there is an
   album, never both
4. **Sections** — type-specific; capped at `max` (default 3) with a "See all N"
   row via `s.more`
5. **Connections** — always present, always directly above the actions
6. **Actions** — Primary · Edit · Share · Delete, in that order, Delete last
7. **Last edited Day N by X**

Helpers: `Components.facePile(records, onclick, max = 5)` for crew and member
lists (overlapping avatars, `+N` overflow — never a long list);
`Components.recordEdited(rec)`.

Three files enforce the skeleton over markup that predates it:
`83-sheet-rules.js` (hide duplicate names — note it must skip `#modalTitle` and
`.modal-head`; strip pins from inside records; move connections above actions;
order the actions), `84-editor-rules.js`, `86-connection-rows.js`.

**No pin icon inside a record sheet.** Pins belong on list rows only.

### List rows — `87-codex-rows.js`, `assets/css/48-codex-rows.css`

Tile · name over role · **status tag at the right** (`.row-tag-column`) ·
chevron. Since v42.66 the tag is as wide as its text and tags share the
right edge only — the fixed 96px column (v42.56–65) gave a bare count the
width of "Suspicious" and cost names 30–60px. Count chips (`.count-chip`)
stay out of the tag column; organisations count members with the person
icon. Thumbnails use `object-position: top center` so faces are not
beheaded, and are 56px square, dense lists included (v44.5, Alex: "a bit
hard to see"); that costs names 12px, and `v4258`'s name floors say so. Lists of `DENSE_FROM = 12` or more get `.is-dense`. Place rows count NPCs
and quests as number + tab icon (`.chip.place-counts`, v42.61); a chip whose
badge carries `html` renders it unescaped, with `text` as its label. Shared pins are
brass, personal pins teal — they must not look alike.

### Tabs — `85-codex-tab-icons.js`, `assets/css/47-codex-tabs.css`

Option C: an icon per type, a 3px brass underline on the active chip
(`.fchip.active::after`), tabular-nums counts, mask-image edge fades, hidden
scrollbar. Flair options A (brass plaques) and B (ribbon tabs) were explored and
rejected — the boards are still in `design/codex-tabs/` for reference.

### Sticky header — `89-codex-condense.js`

Scrolling past `ON_AT = 120` adds `.codex-condensed`; it comes back below
`OFF_AT = 40` (hysteresis, so it cannot flicker). Condensed, the sticky header
costs ~100px instead of 138px. Changing category keeps it condensed while
scrolled (v42.61), and `restoreCodexTypeRail` calls `App.decorateCodexTabs`
first so the icons are in before the first paint — adding them a frame late
is what made the rail bounce. The icons stay when condensed (v44.5; the
Scrolled-compact board dropped them, and Alex missed them).

### Filtering

`CodexFacets.toggle()` is the one funnel. Do not add another. Since v42.59 it
opens the bottom sheet from `design/codex-tabs/Filters.html` (draft selection,
live counts, Show applies, Escape/backdrop discard, Clear all resets the draft,
Sort per category). The inline dropdown panel is gone.

### Treasure — `90-treasure.js`, `assets/css/51-treasure.css` (v42.62)

Since v44.5 **Treasure is its own Codex category** (`codexType`
`treasure`, between Organisations and Handouts; facet schema `treasure`;
its own tab icon). Other is Gods and Events only. `setCodexOverviewType`
maps `loot`, `playerItem` and `items` to it, `setCodexSubcategory('items')`
and a saved Other › Treasure session land on it. (v42.62–v44.4 it was
Codex › Other › Items, labelled Treasure.) Ship gold and plunder sit above Who holds what, built with the
Spoils coin cards (`Components.coinCard`, exported from `29-spoils.js`). The
(i) opens `App.openPlunderValue`. Tapping a figure opens `App.editCoin(id)`
(v43.1): Now · Set to · steps that change the field · one Save — not the
Stores `Forms.adjustResource` dialog, which Stores still uses. Strip and
table stop at 640px on a desktop. **There is no Spoils screen any more**:
`NAV_DEFS` has no `treasure`, `shiploot` or `playeritems`, the feature
toggle is gone, and `App.go('treasure')` redirects to `App.openCodexTreasure()`.
`Render.treasure` and `#screen-treasure` still exist only because older
filter handlers call them; nothing shows that screen. Coin sizes inside
`#codexOverviewBody` need the `editor-pilot` layer (the type-scale trap).
`tools/v4168` and `v4169` still drive the old screen and need retargeting.

### Dice ledger — `100-dice-rolls.js`, `assets/css/55-dice.css` (v44.5)

Admin's Dice Ledger counts nat 1s and nat 20s by who rolled them. A session
keeps its totals (`ones`, `twenties` — the chart reads them) and adds
`byPlayer` (roster id → `{ones, twenties}`); the totals beyond `byPlayer`
are "Not split by player", which is every session logged before v44.5.
`state.diceBacklog` (roster id → counts) holds what people had before, and
adds to their totals. `Forms.session` (09), `Actions.saveSession` (10) and
`Render.admin` (07) call `DiceRolls`; 70 still owns the form's drafts and
validation, which is why `#sessOnes` / `#sessTwenties` stay (read-only,
summed from the counters). Since v44.12 each person on the ledger is a button
(`DiceRolls.openPerson(id)`): their sessions with a split count, newest
first (`personSessions`), and their backlog; a row opens `Forms.session`,
which edits or deletes it. `tools/v4412-check.py`.

### Who is at a place (v44.24)

A place's sheet (08b) turns "NPCs here" / "Quests here" into `.fact-link`
buttons that call `App.openPlaceList(name, 'npcs' | 'quests')` (end of 08b):
`Utils.locationLinks(name)` filtered by `canViewSecret`, people with round
faces (`.place-list-face`) and attitude, quests open-first; rows open the
record and Modal's history gives Back. Styles at the end of 48.
`tools/v4424-check.py`.

### Connections refined (v44.25) and see-through pictures (v44.26)

- `102-connection-refine.js` wraps `Utils.codexConnectionData` (after 23 and
  76): a person's own location is dropped from their `direct` connections,
  `reference` items already in `direct` are dropped, and the totals are
  recounted. It also wraps `Components.codexConnectionItem` so 66's passage
  rows get the `codex-connection-avatar`. In 16, `clusterHtml` draws every
  row and folds the rest behind a "Show N more" that reveals in place; the
  explorer's `SHOW_FIRST` is 8. `tools/v4425-check.py`.
- `103-image-alpha.js` (`ImageAlpha`): a capture-phase `load` listener and a
  MutationObserver sample each picture at 24×24; see-through ones get an
  inline `background-color: #fbf7ec !important` and `.img-has-alpha`.
  Cross-origin pictures are re-read once with `crossOrigin='anonymous'`.
  Leaflet/chart images are skipped. `tools/v4426-check.py`.

### Gods — `91-gods.js`, `assets/css/52-gods.css` (v42.63)

Type `god`, collection `gods`, under Codex › Other. Since v43.2 a god has
an album like an NPC's (`CharacterPhotos` kind `gods`, three pictures; the
widget, viewer and cloud upload all take the kind). Each god has a `favour`
(`App.godFavours`: Patron, Favoured, Watchful, Indifferent, Displeased,
Wrathful, Unknown) shown as its row tag, sheet chip and a filter. (`otherMode` `god`, facet
`entryKind` value `Gods`, filter `domain`). Titles are `aliases`; domains a
cleaned list; followers `followerNpcIds` / `followerPlayerIds` on the god,
like an organisation's members. Registered in `03c` (so it must stay in that
file's table, which 14 reads at load), 14, 80, 88, 16, 08c, 83, 04 and 01. A
type added after `27-share-links.js` registers through `App.shareableTypes`;
one added after `88-editor-skeleton.js` calls `CodexEditor.trackSaves(kind)`
or Save & add another saves and stops.

### Story threads and the All page — `14-codex-overview.js` (v42.65)

`buildStoryThreads` groups live quests (not Completed, not **Failed**) by
place. A thread's `people` are its givers (`giverRef`, or a giver name that
matches an NPC) and the npc/player tokens in its notes; `residents` are the
other living NPCs at the place. Threads rank by quests then people, never by
town size. All lists every thread as a compact row (faces · place · icon counts,
v42.66; no "See all" since v43.0); the Other sub-category counts use `view.alone()` so one
sub-category's filters never zero another's; the thread page is drawn
into `#screen-codex` and calls `App.restyleCodexRows()` (87), since it is
rendered outside the paths 87 wraps.

### Renames — `92-codex-rename.js` (v43.2)

Saving a new name through any Codex editor rewrites every **name-based**
reference inside the same commit (one Undo): place-name fields (quest/NPC/
holding location, ship home port, org seat), map pin labels and a chart named
after a renamed place or ship; quest givers typed as a renamed NPC; and the
old name as a whole word in every prose field (`PROSE` table). It wraps each
save in `CodexEditor.kinds`, so a new type is covered automatically once
registered there. **A new field that stores a name must be added to
`PLACE_FIELDS` or `PROSE`, or renames will orphan it.** It refuses when
another entry still has the old name.

### Connections — `16-codex-connections.js` (v42.59)

The full view (`App.openCodexConnections`) follows `Connections-sheet.html`:
search, a type rail, and sections by provenance — Recorded by hand, Through the
data, Mentioned in notes, Possible matches, Archived. Rows reuse
`Components.codexConnectionItem` plus a badge; a mention never reads as a
confirmed tie and an archived or dead record keeps its status on the row. A
record sheet with no connections shows the `Connections-empty` block, and
"Connection tools" lives inside Connections, never after the actions.

### Editors — `88-editor-skeleton.js`, `assets/css/50-editor-skeleton.css` (v42.57)

Built from the `Edit-*` boards. Every Codex editor (all nine forms) files the
rows its form builder already renders into six sections, in order: **Identity ·
Details · Picture · Links · Visibility · Notes**. Form builders, field ids,
drafts (53), validation (68) and saves are untouched — rows are moved, never
re-created. The per-type layout is the `LAYOUT` table; anything unlisted lands in
Details, so a new field never vanishes.

- A form with **10+ fields** (today only the NPC) opens an existing record with
  Identity and Notes open; closed sections summarise ("5 set", "not secret").
  Counted, not measured — "Create and link" panels make short forms tall.
- The photo album in the Picture section is a strip of 76px tiles
  (`.ed-photo-strip`, v42.60): tap sets the portrait via
  `App.chooseProfilePrimary`, × removes, uploads add tiles. Same widget as the
  reader's carousel, restyled inside `#modal.codex-editor` only.
- Open/closed state is remembered per type (`shackles-editor-sections`); a new
  record always opens fully; an `aria-invalid` field opens its section.
- Header: Cancel · title · Save. Footer: Save · **Save & add another** (all
  types but PC). The request lives as long as the save call, however slow.
- **Delete never appears in an editor** — it is on the record sheet. The
  handout sheet gained its Delete (DM only) in v42.57.
- `84-editor-rules.js` still unifies footers; it skips adding a footer Cancel
  when the header has one.
- **One button vocabulary** (v42.64, `Edit-buttons.html`): every Codex
  editor — events, charts and the character profile included — has Cancel ·
  sentence-case title · Save, a footer of only Save (+ Save & add another),
  one brass Save colour, and **quiet** in-form buttons (no fill). Titles come
  from `NOUN` in 88. Types with no sheet (`NO_SHEET`: event, map) keep one
  Delete as `.ed-delete-row`, the form's last row.

---

## 5 · What is next

### The map rebuild — done (v43.3 → v44.3)

Alex had ChatGPT Codex build a territory prototype on Leaflet + Geoman. It
was reviewed and ported in v43.3 (**Phase 0: installed, not switched on**);
the redesign is the 11 boards in `design/map/` (§6).

**Alex's decisions (2026-10-09).** No Geoman Pro — a subscription for a free
app for seven people is not on. Everyone can edit borders. The new viewer
eventually replaces the old one, and the old viewer's markers fold into it
(the `Charts`/`Markers`/`Marker`/`EditMarkers` boards). Start fresh: no
import of the prototype's borders.

**What is in v43.3.** Vendored, byte-identical to npm (sha256 in each
`PROVENANCE.json`): Leaflet 1.9.4, `@geoman-io/leaflet-geoman-free` 2.20.2,
polygon-clipping 0.15.7. Then:
- `93-map-geometry.js` — `TerritoryGeometry`: MultiPolygon rings of image
  fractions `[x, y]` in 0..1; `of`, `area`, `valid`, `plan` (the cut: one
  border's overlap is removed from the eligible others on the same chart
  and level).
- `94-map-viewer.js` — `MapPreview`: full-screen `#mpShell`, Leaflet
  `CRS.Simple` with the chart as an `imageOverlay`
  (`toLeaflet(x, y, w, h) = [(1 - y) * h, x * w]`), markers from the chart's
  pins, draw / edit / cut-with-review, the territory directory.
- `95-map-territories.js` — owner colours, history events, claim land,
  full screen, owner avatars, import (DM only, 2 MB, 2,000 borders) and
  export.
- `96-map-labels.js` — layer categories and label collision.
- `assets/css/53-map-viewer.css` — everything scoped to `.mp-shell` or `mp-`
  classes. `78-searchable-dropdowns.js` leaves selects inside `.mp-shell`
  native.

Nothing opens it: no button, and the record-sheet Territories section
(`MapPreview.attachTerritories`) is not installed. Borders are still a
per-device draft in `localStorage` (`shackles-territories-draft:<campaign>`),
never campaign data. Removed from the prototype: the injected demo faction,
the sample borders, the floating launch button, the bundled-map fallback,
and its edits to `00-config.js`, `05-app-shell.js` and `03-utils-rules.js`.
`tools/v4303-check.py` draws with real taps and asserts the cut, Undo, and
that campaign state is untouched.

**v44.0 — territories are campaign data** (`97-map-territories-data.js`).
State holds `territories` (each `{id, chartId, levelId, name, status,
ruler, controller, notes, secret, colour, geometry, vertices}`, coordinates
rounded to 5 places), `territoryEvents` (capped at 500) and
`factionColours` (owner ref → hex); `mergeDefaults` guards all three and
the sync merge handles them as ordinary id arrays / a record. 97 replaces
the viewer's `read` / `commit` / `undo`:
- `commit` applies only what changed between the viewer's copy and its new
  rows onto the **latest** `state.territories`, so another player's border
  saved meanwhile survives; then `Actions.commit('Borders: …')` and a toast
  in the same tick, so the toast carries Undo.
- The map's Undo button is the app's Undo, enabled only while the top of
  the stack starts with `Borders: `.
- `Render.all` is wrapped to repaint an open viewer (Undo, realtime, pull);
  a draft in progress is left alone.
- Anyone draws and edits; the DM-only box is hidden from players, who never
  see a secret border, and a cut only touches borders the cutter can see.
- The old viewer (`MapEditor.render`, wrapped) gets a **Territories** tool
  that opens the new viewer on the same chart and level. At 390px it pushes
  the zoom group to a second row — accepted until v44.1 replaces the bar.
- Record sheets (NPC, organisation, fallen PC, character, place) list the
  territories the entry rules or holds as an `rs-section` above
  Connections; it re-anchors after 83 moves Connections into place.
- Territory `notes` are in 92's `PROSE`, so renames reach them.
- (v44.3 removed the prototype's own localStorage `read`/`commit`/`undo`
  and `key()` from 94/95; 97's are the only ones.)

**v44.1 — one chart viewer** (`98-map-chart.js`, `assets/css/54-map-chart.css`).
The territory viewer is now the viewer for every chart, built from the
boards: bar (‹ · name and type, level menu ⌄ on multi-level charts · ⋯),
the chart, and one sheet — peek (summary line) · half · full on a phone, a
380px side panel from 900px — with Markers · Territories · Factions ·
Layers. 98 replaces only the shell and panels; the engine (94–97: draw,
cut, claim, history, labels, storage) is untouched.
- **Routing.** `MapEditor.open` / `openAtPin` land here; `MapEditor.render`
  repaints this viewer (`MapPreview.refresh`); `MapEditor.close` peels one
  layer per call (draft → editing → menu → record → chart), which is what
  device Back calls. `MapEditor.mapId` / `levelId` / `hidden` / `editMode`
  mirror the viewer (`MapPreview.mirror()`), so the old marker menu
  (`openPinMenu`, chain 18 → 23 → 36), `openPinInfo`, `Forms.mapPin`,
  `_dropAt` (kind per chart, level stamp, haptic) and the level manager
  all work unchanged. The old DOM in `#mapEditor` is never drawn; the
  element is marked `.active` (and hidden by CSS) because 22 (Back), 05
  and 28 test that class.
- **Stacking.** The shell is `z-index: 200` like the old viewer, so app
  modals (260) open above it with no special handling. While it is open
  toasts sit under the bar.
- **Sheet views** (`MapPreview.view.kind`): `tab`, `marker`, `territory`,
  `engine` (a draw/form/review panel the engine owns). The engine's
  `list()` means "back to the tab". `refresh()` re-reads state and repaints
  without disturbing a draft.
- **Markers.** Tap → callout (names the territory it sits in, by
  point-in-polygon) → Open › → marker sheet (Codex place, territory, the
  other chart the place is on); its primary runs `MapEditor.openPinMenu`.
  Hold → the marker menu directly. Editing markers: tap the chart to drop
  one (via `_dropAt` with `fractionAt` stubbed), drag to move
  (`Actions.commit('Moved map marker')`), tap to edit. (v44.1 also made a
  locked chart refuse markers; v44.4 undid that — see below.)
- **Compact sheet.** While placing markers or tapping corners the sheet is
  only its controls (`.mpc-edit-markers`, `.mpc-compact`), or the taps land
  on the sheet; it grows back when the border form opens.
- **Maps › Charts** groups cards by kind (World · Place · Bastion) and adds
  territory counts and a levels badge (DOM pass after `Render.maps`).
- The shell is `.mpc`, not `.mp-shell`, so 53's prototype rules (broad
  button styles, `!important` weights) do not reach it; 78 skips selects in
  either.
- Checks retargeted to the new viewer: `v4144` (.py and .js: level chips →
  level menu; stage → Leaflet; drops via `MapPreview.dropAt`; synthetic
  artwork, since local-only mode has none for the bundled chart), `v4153`,
  `v4303`, `v4400`.

**v44.2 — better drawing** (`99-map-drawing.js`), free Geoman only:
- `map.pm.setLang('shackles', …)` — tips like "Tap the first corner to
  close the border"; brass temp/hint lines (set per map in `mount`, and
  `map.pm.enableDraw` is wrapped per map so the engine's own draw options
  cannot override snapping or style).
- A live corner count (`#mpCorners`, from `pm:vertexadded` on the working
  layer); Finish stays disabled under three corners.
- Crossing corners: `allowSelfIntersection: false` refuses them; while
  drawing Geoman fires `pm:intersect` on **the map** (not the layer), once
  per red hint line; in edit it fires on the layer. Both say why.
- "Snap to nearby borders" switch (`shackles-chart-snap`), finish on Enter.
- Editing: bigger corner handles, a hint (drag / tap the middle dot / hold
  to remove), **Move the whole border** (`pm.enableLayerDrag`), and the
  border is framed above the half sheet.
- **Cut out an area** (territory sheet): draw, then
  `polygonClipping.difference` on that one territory → a hole ring; refused
  if it misses the territory or would remove all of it. The engine sets
  "Border finished…" right after `form()`; 99 reports after it.
- Not used: `requireSnapToFinish` (would refuse any border that does not
  end on an existing one) and the Text tool (would need a new record kind;
  region markers already draw as names). Everything Pro stays out.

**v44.3 — the old viewer retired, and hardening.**
- `10b-map-editor.js` (1,120 → ~180 lines) is now the chart model and
  marker dialogs only: `map/level/levelPins/pin`, `kindMeta/kindOrder/
  kindsForMap`, location views, `openPinInfo`, `_dropAt`, `queueSave/
  flushSave`, and stubs for `open/close/render/setLevel/toggleList/focusPin`
  (98 replaces them; 13, 38 and 40 wrap some at load, so the names must
  exist first). Its header lists what stays and why.
- The prototype's superseded code is gone: 94's own `open`, panels,
  `paintPins/paintTerritories/draw` (96/95 replace them), local storage and
  `attachTerritories` (97's); 95's `read/commit/undo/open/panel/setEditing/
  legend/inspect/showHistory` and the `.mp-tools` listeners; 96's
  `open/pinFilters`; 53's toolbar, panel and legend CSS (14.9 KB → 5.5 KB).
- Hardening: `crypto.randomUUID` and `structuredClone` fall back to
  `Utils.uid` / `Utils.clone`; `maxBounds` = the chart padded by one chart
  each side (less and a chart's bottom edge can't be lifted above the half
  sheet); reduced motion turns Leaflet animation off; arrow keys nudge a
  focused marker while editing (a burst is one Undo); Escape peels a layer
  but never closes the chart; focus goes to ‹ on open and back to the
  opener (or its redrawn twin, matched by `id`/`onclick`) on close; bar and
  tab re-renders keep focus; colliding labels follow `App.getMarkerOrder()`;
  a chart that stops being visible closes with a toast; `refs()` is cached
  per `Render.all` (`MapPreview.rev`).
- `tools/v4403-check.py`.

**v44.4 — Alex's chart list (2026-10-10).**
- A marker menu (18 → 23 → 36) whose only action is one button runs it
  (98 wraps `openPinMenu`; a DM's Manage panel keeps the menu).
- **Chart trail.** Opening a chart while one is open pushes `{id, level,
  centre, zoom}` onto `MapPreview.trail`; ‹ (`P.back`) and device Back pop it
  and reopen there (the engine's animated fill is skipped while restoring —
  Leaflet ignores `setView` mid-animation and then lands on the fill), and
  only an empty trail leaves charts. Reopening skips the close's
  `Render.all` (`this.closing`).
- One mount at a time (`MapPreview.mounting`): a repaint while an image
  loads no longer starts a second mount.
- **The lock is not a marker lock.** The old viewer let anyone add and move
  markers on a locked chart; the lock (a dev setting) guards Chart settings
  and Manage levels. `canEditMarkers()` is true; `canEditChart()` holds the
  lock.
- **Chart types.** `P.categories()` / `P.categoryOf()`: a world chart groups
  markers (Settlements, Islands, Holdings, Landmarks, Other); a place chart
  and a bastion plan list their own kinds (`kindsForMap`, plural labels);
  96 asks `categoryOf`. A bastion plan (`P.isPlan()`) has Markers and Layers
  only, edits markers only, and its ⋯ has no border tools.
- Markers tab search (`#mpMarkerFind`, from six markers); chips wrap on a
  desktop and a mouse wheel scrolls a row sideways; a marker chosen from
  the list is centred in the part of the chart the sheet leaves visible
  (`P.sheetCover()`); the hold ring's legacy `translateX(-50%)` and
  `bottom` are cancelled in 53; the edit bar is one row on a desktop.
- Location views (18) show the view's name and a link mark, not "Linked to".
- **Maps › Charts / Bastions** follow the Charts board: underline section
  tabs (CSS on `.status-chips[aria-label="Maps sections"]`), sections World ·
  Towns and places · Bastions, cards rebuilt in place (picture with levels,
  name, kind, marker and territory counts) keeping `.map-card`,
  `.map-card-open`, `.map-card-name` and 77's pin toggle; the old help line
  is removed.
- `tools/v4404-check.py`; `v4401` retargeted (lock, section labels, counts).

**v44.6 — Alex's chart list, part two (2026-10-15).**
- **Names at every zoom.** 96 gated labels on zoom relative to the zoom
  that fits the chart; a chart shown whole with a margin sits a fraction
  under it, so every name hid. Now only collisions hide a name, except a
  name shared by three or more markers of one kind (a plan's ballistae),
  which waits for +1.5 zoom.
- **Repeated markers group** in the Markers tab (`P.markerGroupKey`: kind +
  name): "Ballista ×12" opens to list each (`P.openGroups`).
- **The border form** was all bold: the app's 800 label weight reached the
  fields inside each label; 54's field rule lost on specificity until it
  gained `#mpPanel`.
- **Name ideas** (99, `P.pinsInside`/`P.suggestNames`): a new border offers
  the markers it encloses, islands first, and takes the first while the
  name is still "New territory". Claims and edits are left alone.
- **Owned** is a territory status (94 form, 95 import, 98 tone `ok`).
- **Location views for everyone**: `App.canEditPlaceViews(loc)` (05) — any
  signed-in person adds, edits and deletes views of places they can see
  (was DM only; 08b, 09, 10). Marker view management stays DM only.
- **Maps › Charts**: kind and counts on one line, territory count only when
  non-zero, brass pins (not 📌), pinned then A–Z, as many columns as fit.
  36 split a DM's charts into "Pinned"/"Other" grids and matched cards by
  name (a locked chart's 🔒 broke the match, dropping it); 36 now matches by
  id and 98 gathers every grid into one. The Charts count leaves bastion
  plans out on the Places tab too. **Maps › Places** rows get 87's pass as
  they are drawn (`App.restyleCodexRows`), and 87 densifies `#screen-maps`.
- Boards for the next pass: the Design canvas "Maps screen redesign"
  (Charts, Places, Bastions, Desktop) — not yet in `design/`.
- `tools/v4406-check.py`.

**v44.7 — the Maps header stays put.** 98's `Render.maps` pass wraps the
search (`.filter-rail`), the section tabs and, on Places, the region chips
in `.mpc-maps-sticky` (sticky, top 0), as the Codex's search and rail are.
Trap: `App.switchMapsSegment` runs inside a view transition (43-motion), so
the new segment is drawn a frame later; a check must wait for
`mapsSegment`. `tools/v4407-check.py`.

**v44.8 — Alex's border list (2026-10-16).**
- **Pinch zoom.** 94's `TerritoryPanRenderer` redraws on `move` so borders
  past the padding appear while panning; a pinch fires `move` too, and the
  redraw reset the renderer's `_zoom`, so `_updateTransform` stopped scaling
  the borders until `zoomend`. It now redraws only while the zoom is
  unchanged (not `_animatingZoom`, not `touchZoom._zooming`).
- **A chart picture that fails** (94 `mount`): `img.decode()` can reject a
  large picture that loads (Chrome), and a real failure returned before the
  sheet was drawn — a dark chart and an empty panel. It now falls back to
  the load event, and a real failure draws the sheet (`list()`) and a
  "Try again" notice (`P.imageFailed`). Reported on a PC after borders were
  drawn on a phone; not reproduced with synthetic data, so this is the
  failure path made visible, not a proven root cause.
- **Colours.** The colour box was disabled once a border had a ruler or
  controller. It is open now: unheld, it is the border's own colour; held,
  it sets the owner's `factionColours` entry on Save (`ownerColourDraft`),
  which recolours every border they hold — what the Factions tab does.
- **Ruler / Controlling faction** are grouped by kind (optgroups,
  organisations first for the controller) and searchable: 78 skips selects
  in the viewer unless they carry `data-app-search`.
- `tools/v4408-check.py` (pinch by CDP touch events).

**v44.9 — the Gazetteer borders.** `design/map/shackles-gazetteer-borders.json`
(38 regions) and its `-preview.jpg`, made outside the app: the dashed
regions of "The Shackles Gazetteer" map were segmented by image (dark
pixels < 90, closed with a 13px disc, connected components; regions a
label's outline split were merged by hand), grown into their dashed line so
neighbours meet, then fitted onto `assets/img/shackles-map-seed.webp` (the
Isles of the Shackles chart) by an affine first guess plus a thin-plate
spline through 15 matched islands. Alex's rules for the result: no gaps
between territories (every patch they enclose goes to the nearest one;
open sea stays open), and no island half captured (on the chart, an
island-sized shape mostly in one territory goes wholly to it). Upper Terwa
Archipelago includes the orange land south of Jeopardy Bay. Fractions are of that picture, so the
file only fits that chart. The file says `placeOnOpenChart: true`; 95's
`planImport` then gives every border the open chart and level instead of
refusing a chart id it does not know (it had none to know). Import is
still DM / dev only. `tools/v4409-check.py` imports the real file.

**v44.10 — fewer corners** (99). Editing a border adds **Remove corners**
(`removingCorners`: Geoman's `removeVertexOn` becomes `click`, so a tap on
a corner removes it) and **Fewer corners** (`P.fewerCorners`:
`L.LineUtil.simplify` on each ring in chart pixels, the tolerance growing
×1.6 a tap), with a live count (`#mpCornerCount`). A
`removeVertexValidation` keeps every ring at three corners or more —
Geoman's own floor did not hold. Saved rings repeat their first corner, so
count corners, not points. `tools/v4410-check.py`.

**v44.13 — people on charts** (98). A **People** tab (`TABS`, second; not
on plans): `P.peopleGroups()` — the chart's own place (`placeFor({label:
chart.name})`) then each visible marker's place, each with `P.peopleOf(place)`
(NPCs by `Utils.locationKey(location)`, secrets filtered, dead last).
`P.personRow` is a round face (`.mpc-face`), name, role · race, attitude tag.
The marker sheet shows the first four as "People here"; See all is
`P.showPeople(placeId)`. `tools/v4413-check.py`.

**v44.14 — the party, a borders switch, clearing history** (98).
`chart.party = {x, y, levelId, at, by}` on the map record, drawn by
`P.paintParty()` (called from the `paintPins` wrapper) as a red `L.marker`
(`.mpc-party`, z 5000). The bar's flag (`#mpParty`) toggles
`P.movingParty`: `mapTap` → `placeParty` → `saveParty` (`Actions.commit('Moved
the party')`). Since v44.18 the marker is never interactive (no drag, no tap;
`pointer-events: none`), and `#mpPartyEdge` is a sliver, not a control (two pulsing 4px bars since v44.21, `.mpc-edge-h` / `.mpc-edge-v`, each 40px × its share of the overshoot, so a corner is an L). v44.22: `paintParty` binds the edge to *each* new map (`partyEdgeBound !== this.map` — binding once lost it after another chart), hides it when the chart has no party, and `setSheet` re-places it; `tools/v4422-check.py`. While moving, `P.inspect` and `P.pinInfo` return
early (guards at the top of their 98 definitions — an earlier wrapper is
overwritten by them), Back/Escape peel it. `#mpBordersToggle` (only with
territories, not plans) is `P.toggleTerritories()`; the Layers chip and
quick views call `renderBar`. `P.clearHistory()` (DM/dev) drops this
chart+level's `territoryEvents`. `tools/v4414-check.py`. Since v44.15 the party marker is
`interactive` only while moving (CSS lets taps through otherwise), so the
place beneath stays tappable. v44.16: `P.placePartyEdge()` (on map move/zoom/
resize) shows `#mpPartyEdge`, a red disc clamped to the map's edge, half
clipped by `.mp-body { overflow: hidden }`, when the party is outside the view
less the sheet; it calls `focusParty`.

**v44.17 — charts remember you** (98). `views` (localStorage
`shackles-chart-view:<roster id>` → chart id → `{territoriesOn, layers,
outlines, view: {center, zoom, level}}`): read in `P.open` (and a saved view
becomes `opts.restore` unless a pin or trail restore is given), written by
`P.saveViewSettings()` from the Layers chips, quick views and the bar switch,
and on `moveend`. `tools/v4417-check.py`. Since v44.27 a saved view (`restore.saved`) further out
than the fill zoom (`min(4, getBoundsZoom(bounds, true))`) is dropped and the
chart fills instead.

**v44.19 — islands give way** (96): island markers get `zIndexOffset: -1000`, so
a tap where one overlaps a settlement, holding or landmark opens that one.
`tools/v4419-check.py`.

**v44.23 — territories light up** (98). `P.highlightTerritory(id)` (called from
`inspect`, re-applied by a `paintTerritories` wrapper, cleared by `renderPanel`
outside the territory view): weight 4, a 0.14 fill and `.mpc-terr-selected`
(a `drop-shadow` pulse in `--terr-glow`). 54 removes the focus outline on
`.leaflet-interactive` and hides territory tooltips under `(hover: none)`
(unbinding them instead throws in Leaflet on the tap). `tools/v4423-check.py`.

**v44.28 — the marker is the place** (98, 08b). A place marker's sheet has
no Open button (only a marker with no place keeps `#mpPinOpen`); it shows the
place's location views (`.mpc-view`, tap → `Forms.placeGalleryImage`; `#mpViewAdd`
when `App.canEditPlaceViews`) and the place's other charts as icon tiles
(`.mpc-chart-tile`, was the "Also on" fact). The Codex place sheet's chart rows
are two `.loc-chart-tile`s in `.loc-chart-tiles` (48). `tools/v4428-check.py`.

**v44.29 — Alex's follow-ups.** A chart always opens on **Fit the chart**
(`fitView(false)`; `P.fitOnOpen` skips the engine's animated fill, whose end
would undo it); only the trail's Back restores a position — the remembered
view is no longer applied (layer settings still are). The marker sheet drops
location views and puts its chart tiles above People here, labels only
("Open chart", "Show on world chart"); a lone tile spans the row and is short
(`.is-one`, also on the Codex place sheet). Trap: v44.24's `.place-list` rule
was unscoped and turned Maps › Places into a flex column that overflowed; it
is `#modal .place-list` now. `tools/v4429-check.py`; `v4401`, `v4403`,
`v4414`, `v4417` and `v4428` retargeted.

**Could come next** (not specced): the territory a place sits in, on that
place's Codex sheet; territory names drawn across the territory itself.

**Traps.**
- Pro-only Geoman features (marked ⭐ in its typings) are **not available**:
  auto-trace, pinning, union/difference/split tools, scale, snap guides,
  freehand, lasso, line simplification, measurement, copy. Do the geometry
  with polygon-clipping instead.
- `MapEditor` is wrapped by `13` (secrecy), `23` (holdings), `36` (chart
  links), `38` (levels) and `40` (haptics); that is why v44.1 routes to
  the new viewer and keeps 10b's dialogs rather than replacing them, and
  why v44.3 left stubs. Deleting a stub breaks a wrapper at load.
- A chart with no image (local-only mode for the bundled chart; a cloud
  image not hydrated yet) opens with the sheet and no map; `refresh()`
  mounts it once the image source appears.
- Opening a chart in the old viewer normalises it (adds `levels`,
  `primaryLevelId`, a pin `levelId`), and every `Actions.commit` normalises
  records (`updatedAt`, `aliases`). Snapshot state after that in a check,
  or compare only the fields that matter.
- `.toast` sits at z-index 90; the viewer is 6000. 53 lifts `#toast` above
  it while `#mpShell` is open. A new overlay above the viewer needs the
  same.
- `geoman.io` and `leafletjs.com` are blocked from the sandbox; the npm
  registry and `cdn.jsdelivr.net` are not
  (`@geoman-io/leaflet-geoman-free@2.20.2/dist/leaflet-geoman.d.ts` is the
  API reference).

### Location views — reported, not reproduced

Alex can't add location views on the live site (v42.59). Here, as the DM, with
real taps and small or camera-sized photos, it saves and shows (asserted in
`v4260-check.py`). Since v44.6 players can add views too (Alex asked; he is not the DM, which may be the whole report). Waiting on what
exactly fails on his phone; suspects are the cloud image upload and Android
reloading the tab after the camera picker.

### Real sync tests

`tools/sync-check.py` is written but has never run: it needs the test project
(§3). Its first run will show whether the inferred schema in
`tools/sync/schema.sql` matches production — compare with the read-only queries
at the end of that file.

### Smaller open items

- Closed-state filter summary: count plus the active filters on one line. The
  funnel exists; this is the summary row above it.
- Handout sheets have no Share: `27-share-links.js` does not cover the handout
  type. The Handout board shows one. Since v42.63 it is one line —
  `App.shareableTypes.handout = { label, opener: 'openHandout', find }` — plus
  `share:` in the handout's `recordSheet` spec.
- Retarget `tools/v4168` and `v4169` from the removed Spoils screen to Codex ›
  Treasure (same three failures each on v42.61 and v42.62).
- Retarget or retire `tools/v4176-check.py`, and the other stale assertions:
  about 35 across 17 older checks fail identically on v42.56 and v42.58
  (SETUP.md v42.58 Gate lists them). `v4182` calls `Components.codexRowImage`,
  which no longer exists.
- At 360px a row with a photo leaves names 71–86px beside a whole tag.
  Possible: a smaller tag type size below 380px.


---

### Codex+ restructure (v45.0 →)

Plan and decisions: `design/structure/PLAN.md`. Steps: `design/structure/IMPLEMENTATION.md`
(one release each; Claude Design passes A–H gate steps 3, 4, 5, 8, 12–16).

**v45.0 — groups in the data** (`104-app-groups.js`; no visible change).
`App.GROUPS` (codex, maps, ship, holdings, calendar, table, dm, settings —
each with channels naming today's screen, pane or Codex type);
`App.channelFor(key)` maps every `NAV_DEFS` key and screen id (council →
Codex › Organisations, treasure keys → Codex › Treasure); `App.moduleOn`,
`partOn`, `categoryOn`, `groupOn`, `groupChannels` sit on 25's
`App.featureEnabled`, which still enforces what is hidden. Holdings is 25's
`bastions`; Ships needs Ship, Events needs Calendar; People/Quests/Places
can't be hidden. `state.campaign.codexCategories` (booleans) and
`featuresVersion: 2` are normalised in `upgradeState` — but `App.init()` (11)
loads state before 104 exists, so the first load is normalised on the next
merge or commit, not at boot. 25's Codex and Admin toggles still work until
step 4 removes them; the saved `bastions` id stays (Holdings reads it). A
v44.29 client keeps both new fields when it saves (checked). `tools/v4500-check.py`.

**v45.1 — identity and wording.** The app is **Codex+** (title, the
manifest, the picker, the version footer, the home-screen name; it was briefly
"TTRPG Codex+", renamed in v45.1.1).
The header (`#shipTitle`, set in 07 and 13's DM-screen path) is
`Campaign.displayName()`, the registry name, and the subtitle is who is signed
in. The ship's name left the header; it returns in Ship's strip (v45.2). The
DM renames a campaign in Campaign app settings › Campaign name
(`Forms.renameCampaign` → `App.renameCampaign` in 26): it writes the
registry row's `name` and never the slug. Local-only mode writes the cache.
The built-in fallback name is now "The Shackles". "Crew" became "party"
wherever it means the people at the table (profiles, password, gates,
toasts, Undo labels). Ship-rule wording (the crew's cut, crew needed to fire,
officers) and code names (`crewProfiles`, `crewManager`) stay. The easter
eggs' "The Eternal" text swaps no longer match the header, which is harmless.
**v45.1.2 — the icon.** Alex's SVG is `design/codex-plus-icon.svg` (the
source) and `favicon.svg` (served, in `SHELL_ASSETS` and `_headers`). The
PNGs (`android-chrome-192/512`, `apple-touch-icon` 180, `favicon-16/32`) and
`favicon.ico` (16/32/48) are rendered from it: Chromium screenshot at 1254px,
then a Lanczos downscale. To change the icon, replace the SVG and render
them again. The manifest lists the 192 and 512 icons as `any` and as
`maskable`; the artwork sits inside the 80% safe circle. `tools/v4501-check.py`.

**v45.2 — calendar presets** (`105-calendars.js`; IMPLEMENTATION step 7, done
before the design-gated steps 3–5). `state.campaign.calendar` is `golarion`
(the default, so existing campaigns don't move), `harptos` or `simple`;
`state.campaign.calendarStart = {y, m, d}` is the date of campaign day 1
(absent → the preset's own). 105 replaces `Calendar`'s core functions with
preset-aware ones. `MONTHS`, `WEEKDAYS` and `SYNODIC` are getters, and
`App.builtInFestivals`, `allFestivals`, `festivalById`, `holidayOccurrence`
and `upcomingHolidays` read the preset. Harptos festival days are one-day
"months" flagged `festival`; Shieldmeet is a 0-day month outside leap years
(`leapOnly`); the tenday restarts each month, and a festival day stands outside
it (`✦`). Simple has no months: `formatAR` is "Day N". New helpers:
`Calendar.preset/start/isSimple/hasMoon/era/dateLabel/weekLength/
formatMonthDay/maxMonthDays`. Template edits that used to hard-code Golarion:
- 07: the Calendar screen (hero, week strip of `weekLength()` cells, moon only
  if `hasMoon`, the festivals section and the note from the preset);
- 08: the today card, and the Festival manager hidden on simple days;
- 08b: festival dates use `formatMonthDay`, and the sheet title and note come
  from the preset;
- 09: "Pathfinder date" is `dateLabel()`, the year label is `era()`, the
  start year is `start().y`, and the date toggle is hidden on simple days;
- 10: the start year;
- 70: the festival day limit;
- 25: the feature hint.

A custom festival is tagged with the `calendar` it was made in and is shown
only on that calendar. The DM changes all this in Campaign app settings ›
Calendar (`Forms.campaignCalendar` → `App.setCampaignCalendar`). Golarion
is proved identical: `tools/v4502-check.py` compares 3,801 days of every
date output with the v45.1.2 arithmetic, and the rendered Calendar, event,
Set day and festival views matched v45.1.2 text for text (a one-off run).

**v45.2.1 — eleven more calendars** (`design/structure/REUSE.md`).
Simple Calendar's predefined calendars (Dean Vigoren, **MIT**, npm
`foundryvtt-simple-calendar` 2.4.18) are vendored as
`assets/vendor/simple-calendar/` (`calendars.js`, `LICENSE`,
`PROVENANCE.json` with the tarball's sha256 and each source file's).
`calendars.js` is **generated**, a slim subset (30 KB of the 160 KB). Run
`python3 tools/simple-calendar-build.py` to rebuild and verify it, or add
`--pin` after checking a new version. Never edit it by hand. 105's `fromSC`
turns each entry into a preset with id `sc-<name>`:
- intercalary months become `festival` months, and one that isn't
  `include`d stands outside the week (`inWeek`);
- `numberOfLeapYearDays` becomes `leapExtra`, and the leap rule is
  none / gregorian / custom mod;
- `counted` weekdays are the in-week days since year zero plus
  `firstWeekday`, as in Simple Calendar's `dateToDays`, with
  `startingWeekday` honoured;
- the first moon runs from its known new moon (`moon.new`; their yearly
  resets aren't modelled);
- yearly notes become holidays.

The presets are Golarion PF2e (leap every 4; ours stays PF1e), Eberron,
Exandria, Greyhawk, Dark Sun, Warhammer, Symbaroum, Forbidden Lands, The Dark
Eye, Exalted and Gregorian. Our own Golarion and Harptos stay. A festival
period longer than one day (Greyhawk's festival weeks) keeps its day numbers.
`upgradeState` keeps an unknown calendar id rather than resetting it (a
preset whose data didn't load must not overwrite the campaign's choice);
`preset()` shows it as Golarion. Setting names and festival text are their
publishers' (fan content, as the Golarion list always was). `tools/v4502-check.py` §6.

**v45.3 — module rules** (`106-module-rules.js`; IMPLEMENTATION step 6).
- **Parts follow their module** through 25's `requires`: `fleet` and
  `favour` need `ship`, and `crafting` needs `calendar`. 25's toggles grey
  out and name the blocker.
- **Codex categories.** `Utils.codexOverviewRecords` is wrapped to drop rows
  whose category is off. The category comes from `App.codexCategoryOf`: pc →
  player, loot/playerItem → treasure, otherwise the type. That reaches the
  rail counts, All, the filter sheet, discovery and search. Connections are
  not filtered, so a linked record still opens.
- **The rail.** A chip whose category is off gets `hidden`. 47 needs
  `.fchip[hidden] { display: none !important }`, because the chip's own
  display rule beat the attribute: the Ships chip stayed drawn until that
  rule was added. Other hides when both Gods and Events are off, and an open
  category that is switched off falls back to All.
- **Settings.** Campaign app settings › Codex categories
  (`Forms.codexCategories` → `App.saveCodexCategories`) offers Organisations,
  Ships (needs Ship), Treasure, Handouts, Characters, Gods and Events (needs
  Calendar). People, Quests and Places aren't offered.
- **Party gold (D6)** was already there (v41.7, 90 and 25's
  `App.treasury`).
- **The council (D7)** is a `.codex-council-row` at the top of Organisations
  (14 now exposes `App.currentCodexType()`). It opens `App.go('council')`,
  and membership stays on `npc.council`, so no data moved. The Council nav
  button goes in step 4.
- `tools/v4503-check.py` switches everything off and on and deep-compares
  the records. A one-off render comparison with v45.2 differed only in the
  council row and the version number.

**v45.4 — one Characters category** (`107-characters.js`; IMPLEMENTATION
step 10). Roster characters and `state.pcs` were already one Codex category,
with 14's `characterMode` all/active/fallen/retired and 80's `characterState`
facet, but only Active showed. 107 draws a status row on Characters
(`.codex-character-status`: All · Alive · Dead · Retired, with counts), and it
sets the same `characterMode` through `App.setCodexSubcategory`, so the row
and the filter sheet agree. The words are Alive / Dead / Retired everywhere:
80's `display` relabels Active/Fallen, and a past character's sheet chip, row
tag (08c), connections (16, 76, 86), editor noun (88), add-menu item (14:
"Past character"), DM-screen labels (13), map owner list (94), search meta
(03) and the roster-removal text (09, 10) come from its outcome (Retired, else
Dead). The internal mode names (`active`, `fallen`) and `state.pcs` are
unchanged; no data moved. `tools/v4504-check.py`.

**v45.5 — deleting, backups, import** (`108-campaign-vault.js`; IMPLEMENTATION
step 9). `CampaignVault`; `CampaignVault.backend` is the only code that talks
to Supabase for this, and `tools/v4505-check.py` swaps in an in-memory one.

- **Delete** (DM or dev mode; never `LEGACY_CAMPAIGN_SLUG`, because the
  registry re-adds it as the fallback). `Forms.deleteCampaign` asks three
  times: the exact name, the alphabet, then the are-you-sure. Next stays
  disabled until each matches. `deleteCampaign` then does, in order:
  1. writes `__trash:<slug>` = `{kind:'trash', slug, entry, deletedAt,
     deletedBy, state}`;
  2. reads it back and compares, and stops if they differ;
  3. overwrites the campaign row with `{__deleted:true, …}`;
  4. drops the registry entry;
  5. `forgetLocal` removes this device's `::<slug>` keys and its mirror.

  Production's anon role has no row delete policy (`tools/sync/schema.sql`),
  hence the marker rather than a delete. Pictures stay under `<slug>/` for
  the 30 days.
- **The marker** stops other devices: wrappers on `Store.applyCloudRow`,
  `_mergeAndRetrySave` and `_saveCloudNow` see `data.__deleted` and set
  `Store._campaignDeleted`. That shows "This campaign was deleted" and never
  saves again, so an open device can't write the old campaign back.
- **Deleted campaigns** (dev mode, from Settings › Switch campaign):
  `listDeleted` lists the backups with days left, and `restore(slug)`
  writes the state back, re-registers it and marks the trash row
  `restored` (the copy is dropped). Opening the list purges backups older
  than 30 days: their Storage folders (`CAMPAIGN_IMAGE_FOLDERS`, recursive),
  then the row (deleted, or emptied to `{purged:true}`). There's no
  scheduled job; pg_cron is in REUSE.md if one is wanted.
- **Import as a new campaign** (Campaign app settings): reuses
  `App.createCampaign` (26), which now writes the cached registry in
  local-only mode as rename does. The file waits in IndexedDB
  `shackles-pending-import` keyed by slug, and a wrapper on `App.startApp`
  runs `Actions.restoreBackupData` (10, split out of `importBackupFile`) the
  first time that campaign opens, then drops it. 26 exports
  `App.saveCampaignRegistry`.

## 6 · The design files

`design/` holds the canvases as plain, standalone HTML — open
`design/codex-entries/index.html`, `design/codex-tabs/index.html` or
`design/map/index.html` for a contact sheet of every board, or any board
file directly.

**`design/codex-entries/`** — 17 boards. The shared skeleton (`Main`), then one
board per type (`NPC`, `Quest`, `Place`, `Ship`, `Organisation`, `Item`,
`Handout`), the connections treatments (`Connections-inline`,
`Connections-sheet`, `Connections-empty`, `Connections-wide`), the editor specs
(`Edit-skeleton`, `Edit-NPC`, `Edit-Quest`, `Edit-collapsed`) and `Desktop-NPC`.

**`design/codex-tabs/`** — 12 boards. `Proposed-phone`, `Scrolled`,
`Scrolled-compact`, `Filters`, `Desktop`, the row treatments (`Rows-proposed`,
`Rows-today`, `Rows-ships`) and the three flair studies (`Flair-A` brass
plaques, `Flair-B` ribbon tabs, `Flair-C` the underline rail that shipped).

**`design/map/`** — 11 boards for the map rebuild (§5). The chart in the
Codex's pattern: `Main` (one bar, one sheet), `Territories`, `Territory` (a
territory as a record sheet), `Factions`, `Layers`, `Edit` (claim land) and
`Desktop` (the sheet becomes a side panel). The old viewer folded in:
`Charts`, `Markers`, `Marker`, `EditMarkers`.

Each folder keeps its `canvas.json` with the original board positions and
titles. Phone boards are 390×844; every board is annotated with the reasoning.

---

## 7 · Tone, for anything player-facing

Plain English, lower-case sentence style, no exclamation marks, no jargon. The
app talks to a table of friends, not to users. Error messages say what happened
and what to do: *"This device's offline copy is full, so it wasn't updated. Your
change is still being saved to the cloud."*
