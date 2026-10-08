# v41.91 — recoverable editor drafts and validation

Continues the v41.90 parchment NPC/quest editor pilot. Review build only; no live campaign changes or deployment.

## Changes

- Device-local text drafts persist after closing/reloading. Keys are scoped to campaign, selected profile, record type and existing record ID (or one new-record draft per type).
- Reopening offers Restore or Discard. Restoring is explicit and does not silently overwrite the current form.
- Drafts include field values, secrecy selections and quest handout links. Photo bytes are excluded; the banner asks for photo reselection.
- Drafts older than 14 days are removed when read. Drafts are not shared or encrypted; profile scoping prevents accidental cross-profile restoration, not access by someone inspecting browser storage.
- A changed record timestamp produces a warning before draft restoration. This is a review warning, not automatic conflict merging.
- Empty NPC names and quest titles are rejected before mutation with labelled inline errors. Correction clears the error.
- Repeated Save calls are guarded. The header shows Saving while a save is underway and re-enables on failure.
- Recovery copies are cleared only after the corresponding record is confirmed in the local campaign mirror. IndexedDB-only fallback conservatively retains a draft.
- Parchment visual layout remains intact. Version/cache stamps and service-worker precache include the new module.

## Validation

36 isolated local headless Edge/Chromium browser checks passed, including the prior geometry/save journeys, reload recovery, explicit restoration, linked handouts/secrecy restoration, discard, changed-record warning, storage-quota failure indication, blank field validation, repeated saves, expiry and photo reselection. All application JavaScript passed syntax checks. Recovery screenshot visually inspected. External browser requests blocked during tests.

## Remaining work

Physical iPhone/Android keyboard behaviour remains unverified. Draft expiry is evaluated on access, not by a background timer. Persistent drafts are currently limited to NPC/quest pilots. Live permissions and backup rehearsal from P0 remain outstanding. This build does not deploy or change Connections mechanics.

Next implementation pass can begin P4: shared reading/search foundation, accurate quest filters, incremental results and recent views; retain the pending physical-device gate for wider editor rollout.
