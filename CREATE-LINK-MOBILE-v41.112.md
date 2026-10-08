# v41.112 — Broader create-and-link and mobile editor rollout

Updated 2 October 2026. This combined review build delivers the two requested work packages. It is not deployed.

## Pass 1: broader create-and-link

| Surface | Delivered behaviour |
|---|---|
| General NPC/ship/organisation/quest relationship manager | Create an eligible related NPC, organisation or ship and apply the selected role through the existing authoritative relationship action. Role targets determine which types are offered. |
| Quest-giver pilot | Existing NPC/organisation creation retained; duplicate checks now include visible names and aliases; optional description templates added. |
| Ship form | Create/select captain or commodore NPCs, replacement ship identity, and home-port Place without leaving the parent form. Player officers can be selected from existing profiles. |
| Organisation form and membership pickers | Create/select a leader NPC or Place; create NPC members or affiliated ships while retaining all existing unsaved checkbox choices. |
| NPC/quest whereabouts and quest handouts | Create an appropriate Place/Ship or handout and stage the existing field. Name-based whereabouts remain name-based; no competing relationship field is invented. |
| Character family/romance | DM quick creation of NPCs in both focused managers and normal character profile pickers. Normal profile checkboxes remain staged until Save, with draft recovery. Existing profile-link capacity is respected. |
| Description-link pickers | Create NPC, organisation, ship, Place, quest or handout, then insert its stable reference in the description draft. |
| Fleet references and map-marker labels | Create/select the appropriate Codex ship or Place; fleet references use the existing stable field and marker labels retain existing name-based behaviour. |

Related entries save separately. Parent fields and selected files remain mounted during creation, and parent text/selection drafts are flushed before creating a child. Cancelling the parent does not delete an already saved child. A failed child creation removes its unsaved record; a child whose creation succeeds is retained if linking subsequently fails. After an interrupted flow it remains selectable from the regular picker.

Creation requires the DM at both the interface and action level. Existing player linking permissions are preserved. The child has an explicit Secret checkbox; it does not silently inherit parent visibility. Hidden records are excluded from duplicate choices for viewers who cannot see them. A visible matching name or alias offers Use existing and requires confirmation before a different entry with that name can be created. Exact duplicate Place names remain disallowed because existing whereabouts links depend on them.

Optional templates are Blank, Brief profile, Place or scene, and Quest or lead. Appending a template is explicit and preserves existing description text. These are text starters, not a custom template database.

## Pass 2: mobile parchment editors

Existing NPC, quest, ship-item and player-item editors remain in place. Newly migrated forms:

- Codex ship
- Organisation
- Place
- Calendar event
- Handout
- Chart/map, including the later Bastion-aware map override
- Fallen/retired character
- Player character profile
- Location view (heading remains optional)
- Map marker
- Chart level
- Fleet holding/reference

All use the shared parchment surface, one scrolling form body, viewport-aware sizing, fixed top Save, field labels, recovery/discard drafts and scoped draft identity. Delete remains available under More actions. Multi-argument editors retain their parent/child identity when discarding drafts. The map form now actually exposes and saves notes through its active override, fixing a gap from the preceding pass.

Validation covers required entry names, existing input ranges/form constraints, event days and required new map/view/level images. Errors are attached to fields and focus the relevant control. Domain-specific existing rules, such as duplicate chart names and valid Bastion selection, remain enforced by their original actions.

Saving shows Saving… and prevents duplicate submission. The form becomes temporarily inert while values remain readable by its existing save handler; disabled relationship checkboxes retain their meaning. Closing/navigation is deferred until the save resolves. Failures retain the editor and device draft; changed record fields are restored when the attempt is still current. Failed ship renames also restore affected crew locations; map-to-Bastion metadata is included in rollback coverage.

Two shared focus/draft defects were corrected: initial delayed focus no longer steals focus from a field already being edited, and profile relationship checkboxes now have stable draft identifiers with escaped selectors.

## What is deliberately not implemented

| Item | Status / boundary |
|---|---|
| Custom template authoring, sharing, CRUD and structured schema templates | Not implemented. Three optional built-in description starters are supplied. |
| Bulk creation and automatic creation of several related records at once | Not implemented. Creation is one explicit child at a time. |
| Player account creation or manufacturing active/fallen player identities from pickers | Not implemented. Existing player/PC records remain selectable; new NPC creation is available where appropriate. Account and character lifecycle actions stay in their existing workflows. |
| Quick creation of inventory items, image-required maps/views, or Bastions from every picker | Not implemented. Create these through their full editors, then link existing entries. Supported quick-created types are listed above. |
| Recursive full child-editor navigation and durable file drafts | Not implemented. Inline creation preserves the live parent's files; after closing/reloading, uploads must be selected again. Stored drafts exclude files, credentials and staged gallery deletions/primary-photo changes. |
| Organisation checkbox-picker drafts across closing/reloading | Parent choices survive inline creation; these short membership dialogs do not yet have their own durable local draft system. The full organisation editor does. |
| Saved-entry giver-only legacy picker and specialised marker/view assignment pickers | Their existing selection flows remain. Broader creation is available through the quest form/general relationship manager and marker's Place creation. |
| Gameplay/admin tools outside Codex content | Crew/resource adjustments, ship damage/repair, currency, campaign/security/settings, session statistics, document links, festival administration and specialised operational editors retain their current dialog workflows. They were not silently counted as migrated. |
| New relationship history/privacy/merge redirects or graph/timeline | Not added. They remain future roadmap phases. |
| Physical phone, production cloud and performance certification | Not completed. Local browser tests cannot certify iOS/Android keyboards, real simultaneous devices, server access policy or media rollback in production. No before/after speed benchmark is claimed. |

## GitHub research retained and applied

- [Kanka Quick Creator](https://docs.kanka.io/en/latest/features/quick-creator.html) and [Kanka repository](https://github.com/owlchester/kanka): contextual related-entry creation while retaining the parent task. Adapted to the app's existing fields and save rules.
- [React Spectrum / React Aria](https://github.com/adobe/react-spectrum): accessibility and adaptive interaction reference for focus, labels, input errors and dialog behaviour.
- [shadcn/ui](https://github.com/shadcn-ui/ui): consistent field/control/help/error organisation, expressed in the existing parchment style.
- Prior [Radix](https://github.com/radix-ui/primitives) and [Vaul](https://github.com/emilkowalski/vaul) references remain in the visual roadmap; long editing tasks use the existing full-height editor.
- [Trilium](https://github.com/TriliumNext/Trilium), [Logseq](https://github.com/logseq/logseq) and [Obsidian Leaflet](https://github.com/javalent/obsidian-leaflet) remain the relationship, contextual-backlink and map references from earlier passes.

These new changes adapt interaction patterns in vanilla JavaScript. No new framework/library dependency was added. The actual vendored Embla 9.0.0-rc03 engine and its existing licence remain unchanged. Shared helpers handle creation, duplicates, drafts and editor behaviour; duplicate choices are capped at 20 rendered candidates. Those design choices limit extra dependency/rendering work, but are not measured performance gains.

## Validation

331 existing regression assertions and 60 focused rollout assertions passed (391 assertions across two suites), with zero runtime errors. All application JavaScript passed syntax checks. Tests cover twelve editor surfaces, draft/selection recovery, actual description saves, secret child creation, duplicate handling, parent preservation, canonical links, map and level notes/identity, image and commit failures, pending-save controls, profile checkbox preservation and crew-location rollback. Mobile-width parchment screenshots were visually reviewed. Local entrypoint assets were checked for missing files.

External browser requests were blocked and synthetic fixtures used. No production deployment, cloud migration or campaign-data conversion was performed. Existing image-compression profiles, photo limits, Embla looping, parchment colours and the player Held items exclusion remain unchanged.
