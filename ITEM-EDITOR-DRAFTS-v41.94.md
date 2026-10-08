# v41.94 — parchment item editors and recoverable drafts

Ship loot and player-item forms now use the same full-height parchment editor as NPCs and quests: one scrolling body, top Save, labelled Identity/Details/Picture/Description sections, restrained focus correction and background scroll lock. Inventory actions and Connections from the preceding build are retained.

Both forms save device-local recoverable drafts scoped to campaign/profile/type/record. Restore/Discard, changed-record warnings, expiry and storage-failure messages reuse the shared lifecycle. Drafts retain owner, quantity, item flags, descriptions and picture-removal intent. File bytes are excluded; a selected photo must be reselected after reopening, and the reminder remains visible after restoration. Manual consumable choices remain manual after recovery and subsequent type changes.

Save and add another remains available as a secondary action inside the scrolling body. A matching player stack can merge once, clear the submitted draft against the saved stack, and open a fresh editor retaining owner/type. The new form does not offer the prior submitted draft. Repeated taps are guarded and visible actions disable during save.

Inline errors reject blank names and non-whole quantities below one. Existing item edits stage field changes until picture processing succeeds, so a media error leaves the original item fields unchanged and the draft recoverable. Missing/deleted item IDs do not proceed with a save.

Validation: 92 cumulative isolated headless Edge browser checks passed, including all previous checks plus item recovery, manual flags, photo reminders, zero/fractional quantity errors, reduced viewport focus/Save, narrow layouts, merged batch creation, fresh batch forms, discard, record-specific drafts, nested navigation, a synthetic media failure and successful retry. All app JavaScript passes syntax checking. The player-item editor screenshot was visually inspected. External requests were blocked and only synthetic data was used.

Review build only. No deployment or production data edits. Real iOS/Android keyboards and production Storage policies remain unverified. Device drafts are not encrypted or shared; profile scoping protects against accidental recovery into another profile, not inspection by someone with browser access. Stable owner IDs and general typed relationships remain pending.

Next: P4/P5 type/relationship adapter consolidation and organisation/handout integration, then explicit facts/references/suggestions and shared relationship editing. See the retained inspiration ledger and full roadmap for all later passes.
