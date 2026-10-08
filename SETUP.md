# v42.56 — Condensed header, dense rows, tag column, pin colours

The five polish items, in the order you set them. The editors are the next
phase and are not in this build.

## 1 · The header condenses as you scroll

Past the first screenful the search field loses height and the rail tightens;
it expands again at the top. Measured: the search block goes 60px → 52px, and
the rail drops its icons, so the sticky header costs about 100px once you are
into a list instead of 138px.

## 2 · Dense rows for long lists

A list of twelve or more switches to the denser row — 34px tiles and tighter
padding — because a long list is scanned rather than read. Shorter lists keep
the roomier row.

## 3 · The status tag is a column on the right

It was inline after the role, so every tag started wherever that role happened
to end. Tags now share a right edge, within 2px down the list.

**The trade:** the name column goes from 270px to 184px on a 412px phone, so
long names truncate sooner. That is the cost of the alignment, and it is in the
check so it cannot drift further.

## 4 · Pinned for everyone and pinned for yourself look different

The shared pin stays brass. A personal pin is teal. They were identical before.

## 5 · No picture twice when there is a carousel

An NPC with an album showed the same photo small beside the facts and full size
in the carousel. With an album, the carousel has it; with a single photo, the
small one stays.

## Files

New: `assets/js/89-codex-condense.js`. Changed: `assets/js/87-codex-rows.js`
(tag column, density), `assets/js/08-components-more.js` (album dedupe),
`assets/css/48-codex-rows.css`, `assets/css/49-codex-filters.css`,
`tools/v4244-check.py`, `index.html`, `sw.js`, `00-config.js`.

## Gate

| Check | Result |
|---|---|
| `tools/v4244-check.py` | PASS, 115/115 |
| `tools/contrast-check.py` | PASS — 505 elements, 33 views |
| `tools/layout-check.py` | PASS |
| `v4189`, `v4188`, `v4187`, `v4180`, `v4179`, `v4166` | PASS |
| `globals-check.js` | clean, 98 files |
| `node --check` | clean |

Three older checks contradicted the new design and were updated rather than
worked around: the tag is expected on the right now, an album is expected to
replace the small picture, and the name's width target moved with the tag
column.

## Next phase

The editor boards: six sections in one order, switches grouped under
Visibility, the collapsing long form, and "Save & add another" everywhere it
applies.
