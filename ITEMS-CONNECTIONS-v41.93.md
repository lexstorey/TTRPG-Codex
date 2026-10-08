# Item pictures and Connections — v41.93

Ship loot and player items now support pictures, with a thumbnail on the left of each inventory row and a larger contained image when the item is opened. No empty portrait space appears when there is no picture. The parchment palette is preserved.

Both item forms offer upload, replace and remove. Upload uses the NPC compressor: maximum 520px dimension, WebP starting quality 0.75, 400KB target. Bytes live in the campaign-scoped IndexedDB cache; ordinary campaign state holds short image metadata. The existing cloud sync, hydration, portable backup/import and embedded-image rescue paths now include both inventory collections. Cloud item images use content-hashed paths so replacing one picture does not overwrite artwork shared by a transferred stack.

Descriptions recognise Codex names as tappable references. Item details include the shared Connections hub, with outgoing mentions and incoming references. Both item types participate in Codex search and type browsing. Player-item ownership connects to a roster profile only when the stored owner matches exactly one non-DM roster name, with held items available in the reverse direction.

Take, Give and Return preserve artwork and descriptions. Stack merging now also compares descriptions and photo identities, preventing silent loss when superficially identical items have different histories or pictures. Matching stacks still combine. Repeated Save taps are guarded while compression runs. Removing a photo does not delete remote artwork that another transferred record might reference; storage cleanup remains a later maintenance task.

Validation: 66 isolated browser checks passed in headless Edge, including the preceding editor/draft/discovery checks and new item compression, thumbnail/detail rendering, references/backlinks, partial Take, Return merging, distinct-stack preservation, removal, Codex browsing and cache reload. All JavaScript files passed syntax checks. Only synthetic test data was used; external requests were blocked. The included screenshot uses synthetic artwork.

Limits: production Storage policies/uploads and physical iOS/Android keyboards were not tested. Existing item forms have not yet been migrated to the full-screen keyboard-safe editor/draft pilot. Name mentions remain inferred references, not persistent typed relationship edges; owner strings remain legacy identifiers. Those improvements remain on the roadmap.

Next pass: extend the shared editor and draft lifecycle to item forms, then add explicit typed links and stable ownership identifiers with migration and transfer rules. Keep inventory quantities and trading actions separate from narrative relationships.
