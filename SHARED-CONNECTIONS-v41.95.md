# v41.95 — shared entry adapters and organisation/handout Connections

The persistent Codex types now share a registry for collection identity, display metadata, names/aliases, note sources, media and record opening. Overview metadata, mention targets, backlink source text, thumbnails and the main Connections resolver use these adapters. Virtual places, chart markers/views and operational holdings retain their specialised handling; editor schemas and per-type search metadata are not fully consolidated yet.

## Delivered

- Organisation leader, independent NPC membership, affiliated ships and seat appear in the shared Connections hub. Reciprocal links appear on NPC, ship and place records. Being leader does not automatically create membership; a recorded leader who is also a recorded member retains both reasons.
- Quest handout IDs appear in Connections from both ends. Completed quests remain valid handout users. The existing fields remain authoritative; there is no duplicate relationship collection or automatic data migration.
- Organisation and handout prose recognises Codex names/aliases as tappable references and participates in incoming backlinks. Their artwork uses the same shared media adapter as discovery and connection rows.
- A direct link no longer suppresses note-reference reasons to the same target. Whole-hub, group counts and avatar previews count unique entries, while category rows retain distinct reasons. This does not yet provide passage-level reference counts.
- Removed the separate NPC/ship organisation injection blocks and the separate quest handout block. Organisation and handout readers use one shared hub; existing membership/ship management actions remain available.
- Linked navigation opens readers and preserves dialog Back history, rather than closing the originating record or opening the destination editor.
- Hidden endpoints/sources are filtered before connection counts and media resolution. Hidden/missing links that an editor cannot offer remain intact when visible memberships, ship affiliations or handout selections are changed. An inaccessible organisation leader remains intact during an unrelated edit.
- Quest handout selection is now applied before the main local/cloud commit. Previously it was applied only after that save returned.
- Fixed the earlier inventory adapter mistake: item names now belong in the mention target index and are excluded from character family candidates.
- Handout note links remain inline prose rather than inheriting the form-field grid. Parchment styling is retained.

## Verification

124 cumulative isolated headless Edge browser checks passed, covering preceding editor/draft/item journeys plus reciprocal links, independent leadership/membership, organisation seats, completed handout usage, multiple reasons, aliases, artwork, reader navigation/Back, rename-safe field links, hidden endpoints and counts, inaccessible-link preservation, handout state at commit, immediate unlink updates and historical status styling. All application JavaScript passed syntax checking. Organisation and handout screenshots were visually inspected. Fixtures are synthetic and external browser requests were blocked.

## Remaining scope

Review build only, without deployment or production campaign edits. Physical-phone keyboards, actual Storage policies/uploads and server access enforcement remain unverified. Client visibility filtering is not server confidentiality. Notes remain inferred name/alias matches; they can break after a rename unless the text uses a surviving alias. Recorded ID links survive renaming. Automatic surname associations and location-based crew assumptions elsewhere still require provenance/suggestion treatment. General typed relationships, shared relationship editing, durable selected mentions, relationship dates and passage navigation are pending.

Next pass: make recorded facts, name-based references and inferred suggestions explicit, retain multiple reasons and establish relationship/write-owner metadata. Then build the common searchable picker and create-and-link workflow. The Kanka, Trilium, Logseq, map and visual research remains in the roadmap and progress ledger.
