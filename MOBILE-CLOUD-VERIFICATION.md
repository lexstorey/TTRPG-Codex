# Remaining device and hosted verification

Prepared 2 October 2026 for v41.113. These checks have not been run on physical devices or against production.

## Inputs needed

A hosted URL running this build, an isolated test campaign, authorised DM and player test identities, and access to inspect the actual database/storage policies. Physical iPhone and Android devices are needed for genuine keyboard and camera behaviour. Use synthetic records and test images in that campaign.

## Device matrix

Run on iPhone Safari and installed PWA, then Android Chrome and installed PWA:

1. Open ship, organisation, marker assignment and document editors. Focus top, middle and bottom fields. Confirm one form scroller and a reachable Save.
2. Show/hide the keyboard repeatedly, rotate, select multiline text and use Next/Done. Check that initial focus does not steal typing and scroll position settles.
3. Create a child from an unfinished parent, including a selected parent photo. Verify all parent values/files remain present while the child saves separately.
4. Close/reopen and reload an organisation membership draft. Check exact selections, recovery identity and file-reselection messaging where applicable.
5. Change marker aliases and selections; create a Location view with a blank heading. Verify return to the pending assignment and correct new-view selection.
6. Background/resume during a save, and test a failed request using network controls. Verify busy feedback, recovery and no duplicate records on retry.
7. Test a large camera image with the existing compression rules, plus replacement/removal/primary-picture selection. Confirm the carousel still loops.

## Hosted multi-device and authorization matrix

1. On two test devices, add distinct memberships to one organisation; sync both. Both additions should survive without duplicates.
2. Edit the same description concurrently. Review the retained alternative and verify only an explicit Save publishes the chosen draft.
3. Change a captain on one device while the other changes the description. Confirm one authoritative officer and both independent edits.
4. Rename a mentioned entry, delete a test target, repair it and follow backlinks. Confirm stable IDs and correct passages.
5. Check secret sources/targets as DM, allowed player and excluded player. Inspect actual server/storage enforcement separately from UI hiding.
6. Save and reload an image from storage. Verify the intended access policy with authorised test identities.
7. Export and restore into a separate test campaign; compare relationships, descriptions, media references and supported records.

Record device/browser versions, build number, campaign, expected/actual result and reproduction steps for failures. Local emulation and merge-unit results are supporting evidence, not substitutes for this matrix.
