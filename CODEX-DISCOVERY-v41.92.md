# v41.92 — Codex discovery and compact reading

First P4 increment; review build only. No live deployment or campaign data migration.

## Changes

- One ranked search path for All and every selected Codex type. Search covers the existing visible-record index: names, aliases, metadata, notes and indexed related details.
- Selected-type searches include completed records and intentionally bypass browse-only status/segment filters. The results explicitly explain this scope. Clearing the query returns to the existing browse filters.
- Multiword queries require each word; exact names/aliases rank highest. No typo-tolerance/fuzzy distance matching is introduced yet.
- Match explanations identify name, alias, metadata or note context. Text is escaped before rendering.
- Search results show 60 entries initially and allow loading further batches, including entries beyond the old 120 limit. The search input DOM node is retained while results update.
- All quests includes completed and failed quests. Ongoing excludes both. Applied to the Codex panel and the legacy quest renderer.
- Recently viewed is scoped to campaign/profile and stored for the current browser session. IDs/types only are retained, then resolved against currently visible records. Direct NPC/quest/ship/fallen-PC/event/handout/organisation opening and generic Codex reference opening are recorded; some specialised direct map/place opening paths are not yet covered.
- Missing NPC portraits no longer create a large empty panel. Detail actions are compact, retaining the parchment palette.
- Public organisation metadata/search no longer includes the name of a leader NPC hidden from the current viewer.
- Cache/version stamps advanced together and new CSS/JS precached.

## Checks

50 isolated headless Edge/Chromium browser checks passed: previous editor/draft checks plus ranked results, type-search parity, alias search, pagination beyond 120, completed/failed filters, retained input node, compact missing-portrait reader, recent view and visibility paths. All application JavaScript syntax checks passed. The NPC reader screenshot was visually inspected. External requests were blocked throughout tests.

## Remaining scope

P4 is not complete: central type-registry consolidation, broader reader layouts, personal favourites, all direct-navigation history paths and richer reference excerpts remain. Search still relies on the existing index and does not include future articles or arbitrary custom fields. The server access audit and real-phone keyboard verification remain pending from Package A. Connections semantics and layout have not been redesigned in this build.

Next pass: establish the shared type/relationship adapter foundation and preserve current search behaviour while bringing organisations and handouts into the main Connections system. Finish reader consistency incrementally alongside those adapters.
