#!/usr/bin/env python3
"""
tools/v4426-check.py — v44.26 (Alex: a black-symbol PNG on a god's album
vanished into the slide's dark backing; "make it a false white background").

  1  a picture with see-through parts gets an off-white behind it
  2  an ordinary photo keeps the frame's own backing
  3  it holds in the album slide, the sheet's thumbnail and a list row

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4426-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
OUT = os.environ.get("SHOT_DIR", "")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  // a black hook on a transparent background, like the Dagon symbol
  const c = document.createElement('canvas'); c.width = 200; c.height = 250; const x = c.getContext('2d');
  x.strokeStyle = '#000'; x.lineWidth = 18; x.beginPath(); x.arc(100, 125, 60, 0.3, 5.2); x.stroke();
  const png = c.toDataURL('image/png');
  window.__png = png;
  state.gods = [{ id: 'g1', name: 'Dagon', favour: 'Wrathful', domains: ['Water'], notes: 'We fouled up a tad.',
    photos: [{ id: 'p1', imageUrl: png }, { id: 'p2', imageUrl: 'assets/img/shackles-map-seed.webp' }], primaryPhotoId: 'p1' }];
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); }"""

BG = """sel => [...document.querySelectorAll(sel)].map(i => ({ alpha: i.classList.contains('img-has-alpha'), bg: getComputedStyle(i).backgroundColor, png: i.src.startsWith('data:image/png') }))"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof ImageAlpha !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SEED)
        pg.wait_for_timeout(400)
        pg.evaluate("() => App.openGod ? App.openGod('g1') : CodexEntries.open('god', 'g1')")
        pg.wait_for_timeout(1200)
        slides = pg.evaluate(BG, "#modal .profile-photo-slide img")
        tr = [s for s in slides if s["png"]]
        op = [s for s in slides if not s["png"]]
        check("1 the see-through picture gets an off-white behind it", bool(tr) and all(s["alpha"] and s["bg"] == "rgb(251, 247, 236)" for s in tr), str(slides))
        check("2 the ordinary photo keeps the dark backing", bool(op) and all(not s["alpha"] and s["bg"] != "rgb(251, 247, 236)" for s in op), str(op))
        thumbs = pg.evaluate(BG, "#modal .rs-identity img, #modal .rs-thumb img")
        check("3 the sheet's thumbnail too", any(t["png"] and t["alpha"] for t in thumbs) or not any(t["png"] for t in thumbs), str(thumbs))
        if OUT:
            pg.locator("#modal .profile-photo-slide").first.scroll_into_view_if_needed()
            pg.screenshot(path=os.path.join(OUT, "v4426-god.png"))
        pg.evaluate("() => Modal.close()")
        pg.evaluate("() => { App.go('codex'); App.setCodexOverviewType('other'); App.setCodexSubcategory?.('gods'); }")
        pg.wait_for_timeout(800)
        rows = pg.evaluate(BG, "#screen-codex .lrow img")
        check("3 and in the Codex list row", any(r["png"] and r["alpha"] for r in rows), str(rows))
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
