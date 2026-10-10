# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of seven. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v44.0**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **v44.0 — Territories are part of the campaign.**
  - Borders drawn on a chart save and sync like everything else, with one
    Undo; anyone can draw and edit them, and only the DM can hide one.
  - The chart viewer has a Territories button, and record sheets list the
    territories a person, organisation or place rules or holds.
- **v43.3 — The map's new engine, installed but not switched on.**
  - Leaflet, Geoman (free) and polygon-clipping are vendored, checked
    byte-for-byte against npm.
  - The territory viewer from the prototype is in the app with its demo
    scaffolding removed. Nothing opens it yet; v44 does.
- **v43.2 — Renames that keep their links, and god albums.**
  - Renaming an entry updates every reference and mention of it; one Undo
    reverts it all.
  - Gods take up to three pictures, like NPCs.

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
python3 tools/v4302-check.py
python3 tools/contrast-check.py
python3 tools/layout-check.py
node tools/globals-check.js
```
