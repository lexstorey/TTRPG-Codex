# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of seven. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v47.6**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **v47.6 — Bigger changes.** The Ask box can now suggest a relationship ("Mira is Brin's
  sister"), a membership (an organisation, a ship's crew, a god's followers) and a new quest or
  person. Each waits for the DM like any other change; approving does exactly what doing it by
  hand does. Needs Codex Bridge 2.4.2 (2.4.0 refused the live site).
- **v47.5 — Suggested changes.** When you ask the Ask box for a change, it shows the change
  (old → new, and why) with Send to the DM · Leave it. Only allowed fields and valid values
  get through. You see when the DM approves or turns it down. Needs Codex Bridge 2.3.0 for the "why".
- **v47.4 — Pending changes.** The DM's queue for changes someone asks for: Approve, Edit
  then approve, or Turn down, with Undo and a line in What changed. A change made since the
  request shows what it is now and asks again. Shown on Things to watch, Menu and the DM Screen.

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
