# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of seven. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v47.8**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **v47.8 — The Ask box finds more.** Questions about a state ("Who has died?", "What did we
  fail?", "Who is missing?") send every entry in that state; a player sends what they carry, and
  items say who holds them by name; events say "campaign day" and the time, and today's day is
  always sent. From the first round of Ask box tests.
- **v47.7 — The Ask box log.** Every question asked in a tab is logged: what was typed, every
  entry sent, the reply, the model's raw text and what was kept or dropped, and why. In developer
  mode a Copy for Claude button sits under each answer or error, and Settings › This device has
  Copy the whole log. Needs Codex Bridge 2.6.1 for the model's raw text.
- **v47.6 — Bigger changes.** The Ask box can now suggest a relationship ("Mira is Brin's
  sister"), a membership (an organisation, a ship's crew, a god's followers) and a new quest or
  person. Each waits for the DM like any other change; approving does exactly what doing it by
  hand does. Needs Codex Bridge 2.5.1 (2.4.0 refused the live site).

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
