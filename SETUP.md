# v42.57 — The editor phase: one six-section skeleton

Built from `design/codex-entries/Edit-skeleton.html`, `Edit-NPC.html`,
`Edit-Quest.html` (which is drawn as the ship editor) and `Edit-collapsed.html`.
All nine Codex forms are covered: NPC, Quest, Place, Ship, Organisation, Item
(loot and a player's item), Handout and PC.

## 1 · Six sections, one order

Every editor now reads **Identity · Details · Picture · Links · Visibility ·
Notes**. A type with nothing for a section skips it. Quests have no picture,
for example, so they go straight from Details to Links.

The form builders were not rewritten. `88-editor-skeleton.js` takes the rows a
form already renders and moves each one into its section. Field ids, drafts,
validation and the save handlers are the same code as before. Any field a form
renders that the layout table doesn't list goes into Details, so a field added
later still shows up and is never lost.

## 2 · Switches in one place

Secret and its list of who can see it now sit under Visibility on every type.
Before, Organisation and Handout had their Secret box in among the text fields.

Council membership stays in Details. It is a fact about the NPC, not a question
of who can see the record, and its allegiance field opens beneath it.

## 3 · The long form collapses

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

## 4 · Save & add another

The footer now reads **Save · Save & add another** on NPC, Quest, Place, Ship,
Organisation, Item and Handout, for new records and for edits. A fallen PC
doesn't get it.

The button saves through each type's normal save. Once that save has closed the
editor, a blank form of the same type opens. If the save fails (say there's no
name), nothing is added and you stay on the form. Items keep their own version,
which carries the type over to the next item.

## 5 · Cancel at the top, Delete on the record

The header reads **Cancel · title · Save**, as on the boards.

Delete never appears in an editor. Place, Ship and Organisation had it at the
bottom of the form under "More actions", and Organisation and Handout also had
a second Cancel there. Both are gone.

Delete was already on every record sheet except the handout's, so the handout
sheet now has one. It is DM-only and uses the same confirmation as before. I
checked as a player: wherever a player could delete before, they still can,
now from the sheet.

## Files

- New: `assets/js/88-editor-skeleton.js`, `assets/css/50-editor-skeleton.css`,
  `tools/v4257-check.py`.
- Changed: `assets/js/84-editor-rules.js` (no footer Cancel when the header has
  one) and `assets/js/47-handouts.js` (Delete on the handout sheet).
- Version bump: `index.html` and `sw.js`, which also list the two new files,
  and `00-config.js`.

## Gate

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
