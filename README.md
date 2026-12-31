# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of six. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v50.0**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **v50.0 — Cloudflare's login is the front door.** Sign in with your email and a code, and the book opens onto the campaigns. No campaign has a password unless somebody puts one on.
- **v49.7 — Whose turn it is to write the log.** Table › Logs has the players with their log counts, says when it's time for a roll-off, and shows who has to write the next one.
- **v49.6 — Quicker on a phone.** The app opens in about a third of the time, a save is close to instant, and Codex lists and sheets open several times faster.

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
