# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of seven. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v48.12**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **v48.12 — Names you can tap.** The people, places and quests an Ask box answer names are tiles with their
  picture, and open the entry. Codex+ works out "which quests are open in Saltmere?" itself, and answers are quick again.
- **v48.11 — Plain answers, whole lists.** The Ask box answers in plain sentences, without the model's ** marks and
  headings. "Who has died?" and "who is at Port Peril?" get every name, however many there are.
- **v48.10 — Capitals, and whole answers.** What the Ask box says starts its sentences with capitals and
  spells names as the Codex does. It sends less text, so nothing gets cut off a long question.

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
