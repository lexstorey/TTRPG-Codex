# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of seven. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v48.2**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **v48.2 — Quest givers.** Anyone can pick who gave a quest: type a name, tap the match. The quests
  someone has given are listed on their sheet, with finished ones kept to one line that opens the
  full list.
- **v48.1 — Names in ties.** Someone called Mr or Miss keeps their name in a tie (it said "Mr is
  Pip's boss"), and a nickname in quotes stands without them.
- **v48.0 — Ties between people.** One place for how people know each other: a short tag (Parent,
  Rival, Boss, or one of your own), a line of up to 80 characters, and how each feels about the
  other. It replaces the list of about 70 roles and the two family and romance pickers. Changes from
  the Ask box are now made by whoever asked, at once, with Undo; nothing goes to the DM. Needs Codex
  Bridge 2.7.0 for the Ask box to suggest ties.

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
