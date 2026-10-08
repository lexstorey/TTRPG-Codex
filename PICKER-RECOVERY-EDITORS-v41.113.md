# v41.113 — Remaining pickers, recovery and record editors

Updated 2 October 2026. This build addresses the remaining local implementation work requested after v41.112. It has not been deployed.

## Delivered

### Specialised pickers

- The saved-entry quest-giver picker now creates NPCs and organisations through the shared create-and-link controls. Existing duplicate/alias warnings, optional templates and secret choices apply. Giver identity is saved through the existing authoritative action.
- Removed an accidental family-creation panel from giver-only pickers: the shared family surface now requires an actual player identity.
- Marker/location-view assignment uses the parchment editor, Save feedback and local recovery. Alias text and individual view selections have stable draft identities scoped to campaign, viewer, map and marker.
- The New Location view action remains visible after migrating the footer. Its form uses the same editor, optional heading, inline missing-image validation and existing NPC compression profile.
- Adding and assigning a view returns to the pending assignment editor and restores its previous draft automatically. Newly created views remain selected while earlier unsaved selections and aliases are preserved.
- Image-processing failure no longer leaves a newly created empty Place record. Failed commits restore the affected gallery and marker links together when those values have not subsequently changed.

### Organisation membership recovery

Both NPC-member and affiliated-ship dialogs now have device drafts, Restore/Discard, stable checkbox identities, Save progress and retry behaviour. Drafts are scoped separately by organisation and picker type. Successful saves clear the recovery copy. Inline creation continues to preserve parent choices. Existing invisible memberships remain governed by the existing merge-selection logic.

### Additional record editors

The following now use the shared parchment editor and draft system, preserving their existing save actions:

| Area | Migrated forms |
|---|---|
| Sessions | Session number/date and roll statistics |
| Documents | Document title, URL and short description |
| Festivals | Festival name, date, origin and description |
| Resources | Resource name, stock, weight, category and notes |
| Ship equipment | Fittings and consumables |
| Flags | False-flag records |
| Weapons | Unequipped weapon inventory |

Document validation requires a complete http/https URL. Session statistics and applicable quantities reject fractional/negative values. Festival dates respect month lengths, including the possible leap day. Existing field constraints and domain-specific actions remain active. Credentials are not included in the draft system.

## Verification performed

331 regression assertions, 60 previous rollout assertions and 51 new completion assertions passed (442 assertions across three suites), with zero browser runtime errors. All application JavaScript passed syntax checks.

The new tests exercise giver creation, both organisation recovery/save paths, full-page reload recovery, marker alias/checkbox drafts, creation with an optional heading, return-to-parent preservation, failed assignment and gallery commits, all eight new record editors, URL/statistic validation, reduced mobile viewport behaviour and two isolated browser contexts merging independent memberships and competing description edits.

Tests use synthetic campaign data in isolated local Edge sessions, with external browser requests blocked. One second context uses mobile/touch emulation. This verifies local behaviour and merge code; it does not reproduce a physical keyboard or a real server round trip. The mobile parchment screenshot was visually reviewed.

## Still not performed or migrated

- Physical iPhone Safari/PWA and Android Chrome/PWA keyboard, orientation, camera/file-picker and background/resume verification. No physical mobile device is attached. Safari/WebKit and Firefox test binaries were not available locally.
- Actual production cloud authorization, image-storage policy checks, concurrent devices writing through the live server, and a hosted backup/restore rehearsal. No production policy export or isolated hosted test campaign was supplied; no live data, server configuration or deployment was changed.
- Short transaction/confirmation dialogs: ship damage/repair, crew/infamy/resource adjustments, spending and transfers, weapon assignment, campaign-time changes and similar immediate operations. They retain their existing explicit action flows rather than gaining persistent unfinished transactions.
- Account/campaign/security configuration, passwords and cloud credentials. These retain their current interfaces and are deliberately excluded from persistent drafts.
- Custom template management, bulk creation, unsupported quick-create types, relationship history/privacy and graph/timeline work remain the separate future features identified in v41.112.
- Files still need to be selected again after closing/reloading. Local image-cache side effects are not a production media rollback guarantee.

These are explicit boundaries; this build is not labelled a migration of every dialog in the application.

## Retained inspiration and implementation

This extends the existing Kanka-inspired contextual creation, React Aria/Radix-inspired focus and dialog work, and shadcn-inspired field/error grouping already documented in the roadmap. It adds no new library dependency or licence obligation. The shared creation/editor/draft modules are reused. Parchment styling, actual Embla looping, image compression and the player Held items exclusion remain in place. No new performance benchmark or speedup is claimed.

See mobile-cloud-verification-checklist.md for the remaining hosted/device checks.
