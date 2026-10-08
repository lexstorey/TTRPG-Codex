# The Eternal — Shackles Web

A mobile-first campaign companion for a Pathfinder *Skull & Shackles* game, used
by a table of seven. Vanilla-JS PWA (no build step), deployed to Cloudflare
Pages with Supabase behind it.

**Current version: web-v42.59**

The version lives in three places that always agree: `assets/js/00-config.js`,
`sw.js` and the `?v=` strings in `index.html`.

## Recent releases

- **v42.59 — Ten corrections from the preview.**
  - Ship captain and commodore show correctly on the record sheet.
  - Editor footers no longer hide fields.
  - A filter sheet with live counts and sort.
  - A rebuilt Connections view.
  - Record sheets match the design boards.
  - Row tags line up, and the category rail keeps its place.
- **v42.58 — Cleanup and a production guard.**
  - The Supabase library is pinned and bundled.
  - The offline cache matches the page.
  - Localhost never talks to the real campaign.
  - A guarded harness for real sync tests.
- **v42.57 — One editor skeleton.** Every Codex editor uses the same six
  sections (Identity, Details, Picture, Links, Visibility, Notes), long forms
  collapse, and there's a "Save & add another" button.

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
adds a `tools/v42NN-check.py`.

```bash
python3 tools/v4259-check.py
python3 tools/contrast-check.py
python3 tools/layout-check.py
node tools/globals-check.js
```
