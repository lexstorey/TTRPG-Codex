# v41.110 — Relationship and description-link hardening

This pass completes the remaining code-side integration for the two requested sections. It does not add a new feature phase. The parchment theme, existing gallery/compression rules, and locally bundled Embla loop carousel remain in place.

## What changed

- Readable linked-entry chips now appear in normal description fields as well as the dedicated description editor. The underlying stable IDs still survive renames and travel with backup/sync data.
- Normal forms support selecting text, searching for an entry, linking, reviewing ambiguous names, replacing/unlinking references, and undo/redo. This includes NPCs, ships, quests, organisations, places, events, handouts, ship/player items, fallen-character reason, charts and character notes. Additional fallen-character notes remain available through the dedicated field editor.
- Character and chart normal forms now expose their notes fields. Existing character-owner permission checks still apply.
- Broken description links can be replaced or removed. Deleted relationship endpoints can be repaired or removed using the existing authoritative role field or the canonical relationship owner. Hidden endpoints are not labelled as deleted.
- Description backlinks open a full passage view with each occurrence highlighted, passage navigation, and an Open source entry action. Visibility is checked again when opened.
- Independent relationship additions/removals merge by relationship identity. Concurrent duplicate ties are deduplicated; command and giver fields merge as a unit. Competing description text is preserved as a reviewable alternative in the dedicated description editor.
- Back navigation retains the correct description/repair context. Failed saves preserve drafts or restore changed relationship fields. Copied internal links retain IDs; external pasted markup stays plain text.
- Automatic Held items has been removed from player Connections. Item ownership in Spoils and the item's own owner connection are preserved. Deliberately authored item links in descriptions still work.

## Ownership and permissions

NPC family, sibling, partner, ally and rival relationships use one canonical owner; parent/child remains directional. Ship command, organisation membership and quest giver continue to use their existing fields. Ship crew/passenger and quest participant/opponent/contact remain owned by the ship or quest. Description links are references, not relationship facts.

General relationship management is DM-only. Character owners retain their existing profile/description permissions. The application checks visibility before offering targets and displaying backlinks. This is client-side verification, not certification of production server policy.

## Validation and remaining external checks

331 cumulative isolated Edge browser checks passed, including the previous 295 checks and 36 additional checks. Coverage includes normal-form ID links, selection, undo/redo, drafts, rename rendering, unlink/repair, passage focus and visibility, authoritative role repair and rollback, semantic merge cases, saved alternatives, Back-navigation context, copied links/plain paste, and the player Held items exclusion. All application JavaScript syntax checks passed. A delayed Back-navigation restoration bug found during this pass was fixed so scroll settling no longer restores old form values over new edits.

The mobile-width parchment editor screenshot was reviewed. Browser tests run against an isolated local app with external requests blocked; saves and failures are simulated. No deployment or live campaign conversion occurred.

Physical iOS/Android keyboard behaviour, real concurrent devices, production authorization policies, and a production backup/restore rehearsal still require verification in the hosted environment. These remain release checks, rather than claimed completed tests.

## Roadmap boundary and inspiration

This completes the currently requested implementation scope for general relationship editing and reliable description references. Broader relationship dates/history/privacy, merge redirects, more create-and-link flows and optional graph/timeline work remain separate future phases.

The original Kanka linked-entry/Quick Creator, Trilium relationship, and Logseq contextual-backlink inspirations are retained in the main roadmap and inspiration log, alongside previous mobile-layout and Embla references. This pass extends the app's vanilla-JavaScript implementation; it does not introduce a new framework.
