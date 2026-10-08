# v41.90 — parchment editor pilot

Implemented the first editor pass from Package A. This is a review build, not a deployment. Live campaign data was not imported or changed during testing; external requests were blocked.

## Included

- NPC and quest editors use a full-height parchment surface on phones.
- One scrolling body, compact header, top Save action and labelled sections.
- Existing save handlers, record fields, conditional romance/council controls, secrecy controls and quest handout links are preserved.
- Focus corrections are minimal and instant after geometry settles; these two editors skip the older repeated smooth-scroll correction.
- Enter advances through single-line fields instead of publishing. Multiline Return is unchanged.
- Background scroll is locked while the editor flow is open and restored on close.
- Nested modal history retains pilot form values and restores the editor.
- Parchment fields, readable labels and focus states; secrecy panel matches the parchment palette.
- Version/cache stamps advanced together and new assets included in service-worker precache.

## Validation

18 isolated automated browser checks passed using local headless Edge/Chromium. Checked original save behaviour, linked handouts, conditional sections, nested restoration, reduced viewport focus/Save visibility, stable scroll after settling, full mobile sizing, and no horizontal overflow at 320/430/800px. No runtime errors in these journeys. All application JavaScript passed syntax checking. NPC and quest screenshots were visually inspected.

## Limits and next work

- Actual iPhone Safari/Android software-keyboard movement has not been reproduced or verified. Reduced viewport tests are an approximation, not certification.
- P0 is only partially complete: live server permissions, physical-device baseline and backup restore rehearsal remain outstanding.
- P1/P2 and initial P3 pilot are implemented; persistent draft recovery, validation components and wider form migration remain pending.
- Unsaved edits currently follow the app's existing close behaviour. This pass does not add persistent drafts or save/discard prompts.
- Other form types retain their existing modal behaviour. No Connections mechanics changed.

Next pass: validate the pilot on physical phones, address geometry findings, then add recoverable drafts and validation before migrating more editors. Rollback is the original v41.89 ZIP; no campaign schema migration is required by this pass.

The full build ZIP includes the existing static application at its root. It is suitable for reviewing or replacing a Cloudflare Pages static upload when deployment is explicitly requested.
