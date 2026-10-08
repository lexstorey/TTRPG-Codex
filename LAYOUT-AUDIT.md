# Layout audit — v41.58 baseline

`tools/layout-check.py`, first full run. **10 touching, 0 overlapping, 9 bleeding**
across 16 scenes.

No genuine overlaps anywhere — nothing is actually drawn on top of anything
else. What looks like clipping is two separate faults.

## Fault 1 — BLEED (9)

One declaration, two very different results depending on what is behind it.

`.empty` / `.empty-compact` is a **72%-opaque parchment**. Inside a parchment
card that is invisible and correct. On the dark hull it composites to the grey
slab in all three of your screenshots. It appears on:

- Ship/Loadout (two of them)
- Spoils/Coin — "Nothing to sell."
- Codex
- Fleet — "No squadrons yet."
- Calendar

Two more of the same kind:

- `.map-card-hero` at 60% white and `.map-card-pin` at 90% parchment on the
  hull — the Tideborn Mannor card and its caption band.
- `.settings-toggle` at 90% on the hull, in More.

## Fault 2 — TOUCHING (10)

Stacked blocks with a visible surface and a **0px gap**, so their edges merge
into one another:

- Spoils/Coin — four: the empty box against the rule note, the worth strip
  against the rule note, and two worth rows against each other
- More — two settings rows
- Overview and Ship/Helm — component rows
- Ship/Loadout — a crossref row against a board
- Holdings — two buttons 1px apart

## Deliberately not flagged

Tints below 45% alpha. White at 6% on the hull is a subtle panel by design, not
a mistake; flagging those buried the real defects in noise on the first run.
Segmented controls, chips, nav and toasts are skipped for the same reason —
they are meant to sit flush.

## Fix order

1. **`.empty` surface-awareness** — one rule, six of the nine bleeds, and the
   exact thing in your screenshots.
2. **Spoils/Coin spacing** — four of the ten touching, on a screen you use every
   session.
3. Map card and settings toggle surfaces.
4. The remaining touching pairs.
