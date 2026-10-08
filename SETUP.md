# v42.58 — Cleanup, a pinned sync library, and a guard for production

This branch delivers two releases. **v42.58** is below, then the **v42.57**
editor work. Nothing here is merged or deployed.

> **The live site is older than you might think.** On 2026-10-08
> https://the-shackles-campaign.pages.dev/ was serving **web-v42.46**: ten
> releases behind the v42.56 this repo started from, so the v42.47–v42.56
> work (record sheets, tabs, rows, condensed header) isn't live either. It's
> worth checking why before merging this. A deploy may have failed, or Pages
> may be building from a different branch.

## 1 · The Supabase library is pinned and bundled

`index.html` loaded `@supabase/supabase-js@2` from jsdelivr: no exact version,
and not in the offline cache. It's now `assets/vendor/supabase/supabase.js`,
version **2.117.3**. That's byte-for-byte the file `@2` resolved to today, so
the app runs exactly the same code. It is precached and has a PROVENANCE file,
like the other vendored libraries.

## 2 · The offline cache matches the page

Five files the page loads were never precached:
`73-character-relationship-layout.js`, `74-relationship-roles.js`,
`75-relationship-edit.js`, `76-connection-groups.js` and
`42-app-modern-style.css`. All 161 files are now precached, with nothing extra,
and `v4258-check.py` fails if the two lists ever drift apart again.

## 3 · Localhost no longer talks to the real campaign

**This one matters.** Every check boots the real app, and on a normal connection
the app connected to the production Supabase project. The checks replace the
game state with test records, and 5 of the 39 (`v4145`, `v4151`, `v4153`,
`v4156` and `v4157`) commit changes without stubbing out the cloud save. Run on your own machine, they could have written test records into
the real campaign. I can't tell from here whether that ever happened. If the
campaign ever showed unexpected test records or lost real ones after someone
ran the checks, that would be the cause.

Now (`00-config.js`):

| Where | Talks to |
|---|---|
| The deployed site | production, exactly as before |
| `localhost` | nothing: local only |
| `localhost/?cloud=live` | production, when you deliberately want it |
| `localhost` with a test project injected by a harness | that test project, and never production: if the injected project *is* production, the app refuses it and stays local |

Side effect: the checks start in 0.4s instead of waiting 8.5s for a cloud they
can't reach.

## 4 · Real sync tests, against a separate project

`tools/sync-check.py` drives two browsers, a DM and a player, against a real
Supabase project. It checks that an edit reaches the cloud and the other device
over realtime, that a device ignores the echo of its own save, and that two
devices saving at once from the same starting point both keep their edits (the
three-way merge).

**It has not run yet.** It needs a test project, so it skips cleanly until one
is configured. Setup:

1. Create a new, free Supabase project. Don't reuse production.
2. In its SQL editor, run `tools/sync/schema.sql`, then `tools/sync/seed.sql`.
3. Add two environment secrets to this cloud environment:
   - `SHACKLES_TEST_SUPABASE_URL`: `https://<test-project-ref>.supabase.co`
   - `SHACKLES_TEST_SUPABASE_PUBLISHABLE_KEY`: the test project's
     **publishable** key (`sb_publishable_…`), or its legacy **anon** key.
     **Never a secret or service-role key.** Those bypass row-level security,
     so the test would no longer behave like a player, and the harness refuses
     them.
4. Allow `<test-project-ref>.supabase.co` under Network access.

The schema is inferred from the app's code, because production's own table
definitions aren't in the repo. The end of `schema.sql` has three read-only
queries to run in **production** (they change nothing). If the column type of
`updated_at` or the policies differ, make the test project match production.

**What the guard refuses.** Before it writes anything, the harness refuses:
- the production URL or project ref, both read from `00-config.js` so they
  can't go stale
- production's key
- any secret or service-role key
- the real campaign's row

It also requires a sentinel row that only `seed.sql` creates and that the
app's key can't create or change. Any refusal exits with code 2.
`--guard-self-test` proves all of this offline, and `v4258-check.py` runs that
self-test.

## 5 · Tags line up on phones, and none is clipped

The fixed tag column from v42.56 sat inside an older cap: the right-hand
cluster could take at most 40% of the row. A tag wider than the column's
minimum overflowed it.
- At 412px, "Indifferent" ended 5px right of the others, and "Suspicious" 9px.
- At 360px, "Unknown", "Indifferent" and "Suspicious" were cut off mid-word.

The cap is gone. Every tag now ends on one edge and shows in full at 412, 390
and 360px. **The trade:** at 360px with a photo, names now get 71–86px (it was
101px, bought by clipping the tags). It's the same trade v42.56 chose
deliberately, and the floors are in the check.

## 6 · Tidying

- Deleted 13 unreferenced notes files. The root now holds `CLAUDE.md`,
  `README.md` (unchanged, as asked) and `SETUP.md`.
- CLAUDE.md is updated:
  - the version, plus a warning that the live site is behind
  - the editor system and the localhost rule
  - how to run and set up the sync tests
  - two new traps: Pages answers a missing file with `index.html` and a 200,
    and the label type scale uses `!important`
  - a "What is next" list that is current again

## Files (v42.58)

- New:
  - `assets/vendor/supabase/` (the library, LICENSE, PROVENANCE)
  - `tools/sync-check.py`
  - `tools/sync/schema.sql`, `seed.sql` and `fixture-state.json` (synthetic)
  - `tools/v4258-check.py`
- Changed: `assets/js/00-config.js`, `assets/js/04-store-cloud.js` (two lines),
  `assets/css/48-codex-rows.css`, `index.html`, `sw.js`, `CLAUDE.md`.
- Deleted: the 13 notes files.

## Gate (v42.58)

| Check | Result |
|---|---|
| `tools/v4258-check.py` (new) | PASS, 23/23 |
| `tools/v4257-check.py` | PASS, 112/112 |
| `tools/sync-check.py --guard-self-test` | PASS, 10/10, offline |
| `tools/sync-check.py` | SKIP until a test project is configured; pointed at production it refuses with exit 2 |
| `tools/contrast-check.py` | PASS — 505 elements, WCAG AA |
| `tools/layout-check.py` | PASS |
| `globals-check.js` | clean, 99 files |
| `node --check` on every changed file, including the vendored library | clean |
| Every check in `tools/` | **23 of 40 pass, up from 4 of 38 on v42.56. No check fails that didn't already fail on v42.56.** |

How that was compared: each check's FAIL lines on v42.58 against the v42.56
run made earlier with no network access, which is the same local-only
situation v42.58 now gives by design. The only differences are removals:
- Every "no JS errors" failure is gone, because nothing tries to reach an
  unreachable cloud any more.
- `v4244`'s "every tag ends on the same edge" now passes.

v42.57 couldn't serve as the baseline. With jsdelivr allowed it spends 8.5s
trying to reach production at startup, and every check crashed on the empty
game data.

**Still failing, and failing the same way on v42.56:** about 35 assertions in
17 older checks. They're expectations the app has since moved past: item
sheet layout, rarity sort order, fleet damage, the pinned-category toggle,
the bastion form wrapper, a short category starting open (`v4176`). `v4182`
crashes on both builds because it calls `Components.codexRowImage`, which no
longer exists. Per §1 of CLAUDE.md these should be retargeted or retired, one
check at a time. That's left for a later release.

---

## v42.57 — The editor phase: one six-section skeleton

Built from `design/codex-entries/Edit-skeleton.html`, `Edit-NPC.html`,
`Edit-Quest.html` (which is drawn as the ship editor) and `Edit-collapsed.html`.
All nine Codex forms are covered: NPC, Quest, Place, Ship, Organisation, Item
(loot and a player's item), Handout and PC.

### 1 · Six sections, one order

Every editor now reads **Identity · Details · Picture · Links · Visibility ·
Notes**. A type with nothing for a section skips it. Quests have no picture,
for example, so they go straight from Details to Links.

The form builders were not rewritten. `88-editor-skeleton.js` takes the rows a
form already renders and moves each one into its section. Field ids, drafts,
validation and the save handlers are the same code as before. Any field a form
renders that the layout table doesn't list goes into Details, so a field added
later still shows up and is never lost.

### 2 · Switches in one place

Secret and its list of who can see it now sit under Visibility on every type.
Before, Organisation and Handout had their Secret box in among the text fields.

Council membership stays in Details. It is a fact about the NPC, not a question
of who can see the record, and its allegiance field opens beneath it.

### 3 · The long form collapses

A form with ten or more fields opens an existing record with only Identity and
Notes open. Today that is only the NPC (11 fields), which matches the boards:
the NPC is drawn collapsed and the ship (8) is drawn open. Each closed section
says what it holds: "5 set", "set", "1 · org", "not secret".

I first used the form's height in pixels to decide this, and that collapsed the
organisation (6 fields) too, because the "Create and link" panels make short
forms tall. The older `v4179` check caught it, so the test now counts fields.

- A section you open stays open the next time you edit that type.
- A new record always opens with every section open.
- If a save fails on a field in a closed section, that section opens and the
  field gets focus.

Measured on the board's NPC (Mama Dung):

| | Before | Now |
|---|---|---|
| A plain field (label + box) | 80px | 68px (board 66; our labels are 14px, not 12px) |
| Existing NPC as it opens | 2,456px | 934px |
| Existing NPC, every section open | 2,456px | 2,275px |

**Not there yet:** opened in full, the NPC is nowhere near the board's ~1,050px.
The Picture section is 631px of it, because the photo album editor (portrait
picker, carousel, upload) takes 464px where the board draws one filename row.
That album editor is the next piece to redesign. This release only rearranged
existing parts and did not redraw any.

### 4 · Save & add another

The footer now reads **Save · Save & add another** on NPC, Quest, Place, Ship,
Organisation, Item and Handout, for new records and for edits. A fallen PC
doesn't get it.

The button saves through each type's normal save. Once that save has closed the
editor, a blank form of the same type opens. If the save fails (say there's no
name), nothing is added and you stay on the form. Items keep their own version,
which carries the type over to the next item.

### 5 · Cancel at the top, Delete on the record

The header reads **Cancel · title · Save**, as on the boards.

Delete never appears in an editor. Place, Ship and Organisation had it at the
bottom of the form under "More actions", and Organisation and Handout also had
a second Cancel there. Both are gone.

Delete was already on every record sheet except the handout's, so the handout
sheet now has one. It is DM-only and uses the same confirmation as before. I
checked as a player: wherever a player could delete before, they still can,
now from the sheet.

### Files (v42.57)

- New: `assets/js/88-editor-skeleton.js`, `assets/css/50-editor-skeleton.css`,
  `tools/v4257-check.py`.
- Changed: `assets/js/84-editor-rules.js` (no footer Cancel when the header has
  one) and `assets/js/47-handouts.js` (Delete on the handout sheet).
- Version bump: `index.html` and `sw.js`, which also list the two new files,
  and `00-config.js`.

### Gate (v42.57)

Every check in `tools/` was run on the untouched v42.56 commit and on this
build, and the failures compared line by line.

| Check | Result |
|---|---|
| `tools/v4257-check.py` (new) | PASS, 112/112 |
| `tools/contrast-check.py` | PASS — 505 elements, WCAG AA |
| `tools/layout-check.py` | PASS |
| `globals-check.js` | clean, 99 files |
| `node --check` on every changed file | clean |
| Every older check (36 more) | the same failures as v42.56, line for line; nothing new |

Two older checks broke on this build and were dealt with:

- **`v4179`** opens an organisation to change its leader. My first version
  hid that field in a closed section. That was my bug, not the check's, and
  is fixed (see §3).
- **`v4244`** looked for Cancel in the footer and for paired fields on the
  outer grid. Both moved in this redesign on purpose, so those assertions
  were updated, not deleted.

Most of the older checks fail on v42.56 as well. Mostly that's because the
sandbox blocks outside network requests, so the checks count a failed download
as a page error. They'll pass on a normal connection. One genuine failure from
before this release is still open: `v4244` "every tag ends on the same edge"
(one list-row tag sits 5px off). It's in the list rows, which this release
doesn't touch.
