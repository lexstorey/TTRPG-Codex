# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of seven. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v48.19**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **v48.19 — Repairs and D&D Beyond.** "We used 40 lumber on the hull" repairs the hull too. Money given to a player waits in teal at the
  top of their treasure until they've put it in D&D Beyond and removed it. Platinum, electrum, silver and copper are turned into gold, and sums are worked out in the app.
- **v48.18 — Gold and items in the Ask box.** "We found 200 gold and a wand of sleep", "Give Wren the brass compass" or "We sold the
  brandy for 80 gold" is offered as that change, at once and without asking the PC. "How much gold do we have?" has an answer.
- **v48.17 — The Codex as text.** Settings › Backups and sync downloads every entry as one small text file, or only the
  names, to read or give to Claude. Nothing marked secret is in either, whoever downloads it.
  A tab left open notices a newer Codex+, and the Ask box doesn't make up the next session.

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
