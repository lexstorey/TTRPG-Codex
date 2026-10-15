# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of seven. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v44.4**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **v44.4 — The chart list.**
  - Back returns to the chart you came from; a place with nothing else to
    show opens straight away; markers can be searched and edited on every
    chart.
  - Town and bastion plans get their own marker kinds; Maps › Charts follows
    the board.
- **v44.3 — The old chart viewer retired.**
  - Its code is gone (the marker dialogs it shared stay), as is what the
    prototype left behind.
  - Safer on older phones, kinder to keyboards and reduced motion, and a
    chart that stops being shared closes for that player.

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
