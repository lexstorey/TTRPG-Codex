# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of seven. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v47.0.1**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **Codex Bridge 2.1.0 — backups.** The bridge keeps dated copies of the campaign on the PC,
  checking every 30 minutes and downloading only what changed; restore one with the app's
  import.
- **Codex Bridge 2.0.0 (the PC side).** A window that walks through setup and shows who is
  waiting, an installer that keeps the bridge up to date by itself, and the secret kept in
  Windows Credential Manager. The site is unchanged.
- **v47.0.1 — Share the Ask box with the party.** One device sets up the bridge and shares it;
  the campaign keeps it encrypted with the party password, and everyone signed in gets it.
- **v47.0 — The Ask box finds the bridge.** Settings › This device › Ask box takes the address
  and secret of the Codex+ bridge (`bridge/`, `CodexBridge.exe`) and shows whether it answers.
  Nothing else changes yet.
- **v46.38 — Days to the next event.** Things to watch reads "Next event in 5 days" (or tomorrow, today)
  above the date.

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
