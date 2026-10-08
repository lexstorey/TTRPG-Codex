# Codex progress and retained inspiration

Updated 1 October 2026 after v41.95. This is the implementation ledger accompanying the comprehensive roadmap. It distinguishes delivered review builds from future work. No release has been deployed by these passes.

## Product direction

Codex is the campaign's shared memory: find an entry, understand it, follow meaningful relationships and record changes during play. Connections should explain why entries relate. Operational state remains in its existing system: inventory in Spoils, ship calculations in Ship, holdings in their management screens. Parchment, ink, brass and lagoon remain the visual identity.

## Delivered builds

| Build | Implemented | Scope still outstanding |
|---|---|---|
| v41.90 | NPC/quest parchment full-height editor, one scroller, top Save, grouped fields, Next behaviour, restrained focus correction and background lock | Real keyboard/device validation; other editor types |
| v41.91 | Local NPC/quest drafts, explicit recovery/discard, record-change warning, profile/campaign scoping, expiry, validation and repeated-save guard | Shared publication/conflict management; wider editor coverage |
| v41.92 | Shared ranked global/type query, match context, incremental results, inclusive quest All/Ongoing, recent views, compact NPC reading and hidden-leader metadata fix | Full registry and reader consolidation; all navigation routes; favourites and richer discovery |
| v41.93 | Ship/player item pictures, NPC compression, thumbnails/heroes, replace/remove, description references/backlinks, discovery and unambiguous owner adapters; media/description-safe transfers and merging | Item editor migration at that release; stable ownership IDs; explicit relationship editing |
| v41.95 | Shared persistent-entry adapters; reciprocal organisation/handout Connections; multiple reasons and unique counts; reader navigation and invisible-link preservation | Explicit fact/reference/suggestion provenance; general editing and stable mentions |
| v41.94 | Item forms on shared editor/drafts; accessible batch creation; quantity validation; retained checkbox intent and photo reselection warning; merged-stack draft clearing; staged item field changes during media work | Physical devices, remaining entry forms, broad Connections architecture |

Browser suites expanded from 18 to 36, 50, 66 92 and now 124 checks. These are cumulative suites, not independent counts to add together. All application JavaScript passes syntax checking. Isolated tests use synthetic campaign fixtures with external browser requests blocked. These results do not certify production Storage policies, server confidentiality or real mobile keyboards.

## Inspiration retained

The following references come from the original research and remain design inputs. They are not claims of new research or current popularity measurements.

| Project | Borrowed ideas | Current application and future work |
|---|---|---|
| [Kanka](https://github.com/owlchester/kanka) | Simple creation, structured fields, linked selectors, contextual create-and-link, stable mentions, named posts, role-labelled quest elements, nested places and relationship management | Editor/discovery foundations delivered; pickers, durable references and narrative depth remain |
| [Kanka characters](https://docs.kanka.io/en/latest/entries/characters.html) | Minimal entry requirements, optional structured details and linked entities | Progressive sections rather than a mandatory wall of fields |
| [Kanka Quick Creator](https://docs.kanka.io/en/latest/features/quick-creator.html) | Create a related entry without leaving the current task | Future create-and-link flow must retain the parent draft |
| [Kanka mentions](https://docs.kanka.io/en/latest/features/mentions.html) | Selected references backed by stable targets | Current name matching remains inferred; explicit ID references are still pending |
| [Kanka posts](https://docs.kanka.io/en/latest/features/posts.html) | Named articles and reusable templates | Future Summary, Backstory, Session notes, Rumours and DM notes |
| [Trilium](https://github.com/TriliumNext/Trilium) | Named relations, metadata, revisions and relationship maps | Relationship vocabulary and history remain planned |
| [Logseq](https://github.com/logseq/logseq) | References retain surrounding passage context | Backlinks exist; passage destinations and multiple reasons remain incomplete |
| [Obsidian Leaflet](https://github.com/javalent/obsidian-leaflet) | Linked map markers, layers, filters and navigable map context | Explicit marker IDs and return-to-map position belong to P8 |
| [shadcn/ui](https://github.com/shadcn-ui/ui) | Label/control/help/error anatomy and field grouping | Used as an interaction reference for parchment forms; component consolidation continues |
| [React Spectrum / React Aria](https://github.com/adobe/react-spectrum) | Accessible mobile selection surfaces, visual viewport engineering and scroll containment | Editor groundwork exists; reusable reference pickers and device/accessibility journeys remain |
| [Radix Primitives](https://github.com/radix-ui/primitives) | Dialog focus, dismissal and component behaviour | Reference for the existing app's dialog lifecycle, not a framework migration |
| [Vaul](https://github.com/emilkowalski/vaul) | Touch-friendly short sheets | Keep long typing tasks in the editor; a drawer library does not establish keyboard correctness |

No React/Tailwind migration or copying Kanka's colour scheme is required. If source code is reused later, check its licence then. The plan currently adapts concepts in the existing vanilla JavaScript app.

## Roadmap status

| Pass | Status | Remaining deliverable |
|---|---|---|
| P0 Baseline | Partial | Physical-phone reproduction, portable backup round trip and live server access findings |
| P1 Visual primitives | Partial, used by four editor families | Shared field/media/visibility components, contrast and enlarged-text/accessibility coverage |
| P2 Geometry | Implemented in review editors, device gate open | iPhone Safari/PWA and Android keyboard journeys; address observed device failures before production rollout |
| P3 Pilot forms | NPC/quest delivered; inventory extension delivered | Wider recovery/validation lifecycle and dirty-navigation decisions |
| P4 Entry/read/search foundation | Partial | Authoritative type registry, consistent readers, all direct-navigation history routes, richer discovery |
| P5 Connections foundation | Inventory and organisation/handout adapter increments delivered | Full coverage, recorded facts vs references vs suggestions, provenance and general relationship contract |
| P6 Relationship editing | Pending | Shared pickers, create-and-link, explicit ID-backed mentions, add/edit/end/dismiss and inverse semantics |
| P7 Ships/organisations | Pending | Editor migration, member roles, aboard vs crew, officer/member history |
| P8 Places/maps | Pending | Hierarchy, chart depicts links, marker targets, layer/zoom/origin restoration |
| P9 Narrative/remaining types | Pending | Named articles, quest roles/objectives, events/handouts, PC identity continuity, sessions and holding adapters |
| P10 Lifecycle/collaboration | Pending | Server-enforced audiences, article/edge visibility, revisions, soft delete, intentional merging/redirects and conflict journeys |
| P11 Consolidation | Pending | Remove superseded overrides, document write ownership, index/cache/media tuning |
| P12 Exploration | Optional, pending | Saved views, session dashboard, focused graph and timeline with accessible list alternatives |

Do not treat endpoint death as ending all relationships. Shared surname is a suggestion, not confirmed family. Being aboard is not necessarily crew membership. A note mention is not a participation fact. Multiple reasons connecting the same target must be preserved. Existing ID-backed operational fields remain authoritative through adapters until a deliberate migration changes ownership.

## Next work after v41.95

1. Complete remaining registry/editor/virtual adapters and reader consistency. Organisation/handout integration and the persistent metadata/source/media registry are delivered in v41.95.
2. Separate facts, passage references and inferred suggestions; preserve multiple reasons and distinguish their counts. Start from existing authoritative fields.
3. Introduce shared searchable relationship pickers, then create-and-link and durable ID mentions. Stable item owner IDs need a reversible migration with ambiguity review.
4. Migrate ship/organisation forms and role workflows, then places/maps and narrative entry types.
5. Complete lifecycle, collaboration and cleanup work; add graphs only once the relationship model is dependable.

Physical devices and server policies remain parallel verification tasks, not silently completed phases. If a live confidentiality problem is established, its fix takes priority over these later feature passes.


## v41.110 — complete and harden relationships and descriptions

Readable ID-link chips and ambiguity/repair controls now integrate with normal description forms. Backlinks open highlighted passages. Removed relationship targets can be replaced or removed while preserving authoritative ownership. Independent relationship changes merge by identity; competing description edits remain reviewable alternatives. Back navigation and clipboard handling are hardened. Automatic Held items is removed from player Connections; deliberate description references and item-side ownership remain.

331 cumulative isolated browser checks and all JavaScript syntax checks passed. See hardened-connections-pass-notes.md for exact scope. The two requested sections are implemented at the code/local-test level. Physical-phone keyboard behaviour, live multi-device sync, production authorization and restore rehearsal remain external verification gates. Broader history/privacy/lifecycle/create-and-link work is a future phase. Kanka, Trilium, Logseq, prior visual research and actual Embla looping remain retained.


## v41.112 — broader creation and remaining Codex editors

Combined two work packages: contextual create-and-link across relationship/form/description pickers, duplicate and alias review, optional text templates, and shared parchment/local drafts for twelve additional content forms (ship, organisation, Place, event, handout, map, fallen PC, profile, location view, marker, chart level and fleet). Validation/save feedback, failure recovery and focus lifecycle were hardened. The active map override now saves notes.

See create-link-and-mobile-rollout-notes.md for the full surface matrix and explicit non-implementation checklist. Custom template management, bulk creation, account creation, unsupported quick-create types, durable uploads, short membership-dialog recovery and non-Codex gameplay/admin editors remain outside this delivery. Physical-phone/server/multi-device checks and performance benchmarking remain unverified. Original GitHub research and actual Embla looping are retained.

Validation for v41.112: 331 regression assertions plus 60 focused assertions passed, zero browser runtime errors, and all JavaScript syntax checks passed. Mobile parchment screenshots reviewed. No deployment performed.


## v41.113 — remaining picker and record-editor completion

Saved-entry giver creation is implemented. Organisation member/ship dialogs and marker assignments now have scoped local drafts. Creating a marker Location view returns to the pending assignment draft; blank headings and original compression are retained. Sessions, document links, festivals, resources, fittings, consumables, false flags and weapon inventory now use the parchment editor.

See picker-recovery-editor-completion-notes.md for precise coverage and mobile-cloud-verification-checklist.md for unperformed external checks. Physical devices and live server tests remain open. Immediate transaction/confirmation dialogs and security/credential configuration retain their existing workflows; custom template/bulk/history/graph work is still a future phase. Prior GitHub inspirations and Embla are retained. No deployment performed.

Validation for v41.113: 331 regression + 60 rollout + 51 new assertions passed; zero browser runtime errors; all JS syntax checks passed. Full reload recovery and isolated browser-context merge tests included. Production/device checks remain unperformed.


## v41.114 — history and Connections visual refinement

Added recoverable relationship-manager history, independent ending, occupied-role protection, shared ship/organisation editor capture and append-only event merging. Search contrast and Connections hierarchy improved; repeated recorded targets combine with source disclosures. 457 browser assertions and all JS syntax checks passed. Generated-backup import rehearsed locally only. See relationship-history-visual-pass-notes.md for exact coverage and outstanding paths. Legacy family/romance/giver/repair history, full Codex visual consolidation, representative performance and real-device/production verification remain open. No deployment.


## v41.115 — compact Codex and final local cleanup

Player relationship targets and existing profile-field ownership added. Compact cards/pins/category rail, grouped reader tools, readable quest layout and tighter Connections delivered. Empty ship fields hidden; repeated defence markers and complementary character/place views no longer generate the reported ambiguity prompts. Older family/romance/giver/repair history capture added; nested profile insertion bug fixed. 477 assertions and JS syntax passed. See codex-final-pass-v41_115.md for complete coverage and remaining external verification. Real devices, production permissions/sync/restore, full specialised-screen accessibility coverage and effective-date timeline remain open. No deployment.


# v41.116 — shared pinning, spacing and item health

- Every player, DM and dev can pin/unpin Places from lists and detail views, including derived Places. Chart and Bastion-chart pin controls are visible to players too. Pins remain shared campaign ordering.
- Connections header reserves the full 42px icon width and a 12px gap, fixing mobile text overlap.
- Ship/player items are excluded from duplicate-name and ambiguous-name health review. Item duplicates remain valid data, and genuinely ambiguous item links still show a chooser. NPC and other entity duplicate review remains active.

Validation: 36 focused and existing-pass assertions passed, no browser runtime errors; all JavaScript syntax checks passed. Mobile screenshot checked. Physical-device and production checks remain unperformed. Nothing deployed.


# v41.117 — consistent collapsed Connections

- DM Character Intel now uses the shared Connections hub, matching Codex profiles instead of the unscoped legacy group display.
- All connection groups, subcategories and explorer categories start closed. Opening the hub does not expand them; tapping their headers does.
- Aliases are no longer separate recorded ties, relationship counts or explorer categories. They remain in Also known as, search and description-link matching.
- Dropdown headers have bordered parchment button surfaces, clear chevrons and at least 44px touch targets.
- Connection subtitles wrap rather than clip on narrow layouts.

Validation: 32 focused and pin-regression assertions passed, zero runtime errors, all JavaScript syntax checks passed. Mobile profile and Character Intel screenshots reviewed. No deployment or production mutation performed.


# v41.118 — consistent Codex filters

All Codex status/filter/subcategory rails now share the main category button styling: 12px corners, 44px minimum height, consistent padding/font weight/gaps and thin horizontal scrolling. Includes Place regions, ship status/relation, character subgroups and quest/NPC/event/chart filters. Ship filter labels use smaller, calmer typography. Existing selected colours and filter behaviour are retained.

8 focused browser assertions passed, with no runtime errors. Mobile ship and Place screenshots reviewed. Nothing deployed.


# v41.123 — organisations and Codex legacy audit

Player characters can now join organisations alongside NPCs. Membership appears on both the organisation and the character's Connections. The membership picker preserves hidden entries and recovers saved drafts. The relationship manager uses the same organisation membership field, including history and recovery, rather than storing a second conflicting link.

Organisations now support aliases using the character alias rules. Aliases appear under Also known as and participate in search and description-link matching. Concurrent membership and alias changes use the existing set-aware merge system. Older backups remain compatible with these optional fields.

## Legacy audit decisions

| Area | Result |
| --- | --- |
| NPC, quest, ship and place pins | One shared modern pin renderer and 44px control. Overview cards and saved place readers use it too. Retired place-specific pin CSS removed. |
| Unnamed/unsaved places | Preserved the useful create-and-pin workflow, with the same visual control. |
| Family, romance and ship-role readers | Removed superseded implementations; shared Connections remains the reader. Relationship editing remains in editors. |
| Mention, family-surname, crew and backlink navigation | Removed older duplicate implementations; modern navigation and References explorer remain. |
| Character photo carousel | Removed the old native-scroll engine and duplicate controls. Embla remains the sole engine; compression, uploads, primary-photo selection and preview cleanup remain. |
| Organisation membership | NPC and player membership use canonical organisation fields, with reciprocal Connections. |
| Alias rendering | Aliases are identity information, never separate recorded relationships. |
| Compatibility adapters and hidden form inputs | Retained where old backups, restored markup or existing saves require them. These do not create a second visible feature. |
| Quest-giver selection, family suggestions, location views and map tools | Retained because they provide distinct functions. Spatial map markers are separate from Codex favourite pins. |
| Fallen/retired records | Preserved campaign data; these are historical records, not obsolete implementations. |

Thirteen retired implementations or override blocks were removed. This is a Codex feature audit, not a claim that every old CSS declaration across the entire app has been removed.

## Verification

631 automated browser assertions passed: organisation membership/aliases/pins (23), character editor relationships (15), typography (262), broad regression including descriptions, history, drafts and galleries (331). All application JavaScript passed syntax checks. The place-pin mobile screenshot was reviewed.

Physical-phone keyboards and gestures, production permissions, live multi-device changes and production restoration remain unverified. No production data was changed and nothing was deployed.
