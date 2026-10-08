# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of seven. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v43.1**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **v43.1 — Treasure, restyled.**
  - Ship gold and plunder cards match the Codex.
  - Tapping a figure opens a simple Set to · steps · Save sheet.
  - Who holds what keeps a readable width on a desktop.
- **v43.0 — Every story thread, always.**
  - Codex › All lists every active story thread; the See all button is gone.
  - Closes out the Codex redesign (v42.44 – v43.0).
- **v42.66 — Compact threads, tags that fit, god favour.**
  - Story threads are one compact row each.
  - Row tags are as wide as their text; organisations count members.
  - Gods show how much they favour the party.
  - Choosing Events no longer empties the Treasure count.

Full notes for the current delivery are in [SETUP.md](SETUP.md). How to work on
the project, run the checks and avoid known traps is in [CLAUDE.md](CLAUDE.md).

## Deploying (the zip for Cloudflare)

Don't use GitHub's green "Download ZIP" button. It wraps everything in a
`TTRPG-Codex-main/` folder. Instead, every merge to `main` builds a flat zip,
with `index.html`, `sw.js`, `_headers` and `assets/` at the base level and no
dev files:

**https://github.com/lexstorey/TTRPG-Codex/releases/download/site/shackles-site.zip**

Upload that zip as it is. The build (`.github/workflows/site-zip.yml`) checks
that every file the page and its offline cache need is in the zip before
publishing it.

## Running locally

```bash
python3 -m http.server 8899      # from the repo root
# open http://localhost:8899/index.html
```

On localhost the app runs local-only and never touches the real campaign,
unless the address ends in `?cloud=live`.

## Checks

Playwright scripts in `tools/` assert against the rendered page. Each release
adds a `tools/vNNNN-check.py` (`v4266` for 42.66, `v4300` for 43.0).

```bash
python3 tools/v4301-check.py
python3 tools/contrast-check.py
python3 tools/layout-check.py
node tools/globals-check.js
```
