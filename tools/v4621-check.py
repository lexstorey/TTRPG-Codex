#!/usr/bin/env python3
"""
tools/v4621-check.py — v46.21 (Alex: "can you let ship modifications have pictures?").

  1 every modification card has a picture tile; with none it is "Add a picture"
  2 adding one through its dialog (a real file) stores it for that modification
    and the card then shows it
  3 tapping the picture opens the full-screen viewer on it
  4 the card's Picture button reopens the dialog, and Remove clears it
  5 the picture survives Store.upgradeState (which rebuilds fittings from the
    catalogue on every load) and fittings is a Storage folder and an upload kind
  6 no script errors
  7 Cloud.syncImagesToStorage uploads it to <campaign>/fittings/<id>.webp and stores the
    path (Storage is a stub in the page: nothing leaves the machine)

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4621-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PIC = os.path.join(ROOT, "assets", "img", "shackles-map-seed.webp")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE)
        pg.wait_for_function("() => !!state && typeof AppNav !== 'undefined' && typeof ShipScreens !== 'undefined'")
        pg.wait_for_timeout(600)
        mid = pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
          App.selectPlayer(App.dmRosterEntry().name);
          state.fittings.forEach(f => { delete f.imageUrl; delete f.imagePath; delete f.itemImageHash; });
          const m = state.fittings.find(f => f.equipped) || state.fittings[0]; m.owned = true; m.equipped = true;
          App.go('ship'); ShipScreens.mods(); return m.id; }""")
        pg.wait_for_timeout(500)
        tiles = pg.evaluate("() => ({ cards: document.querySelectorAll('#modal .mod-card').length, tiles: document.querySelectorAll('#modal .mod-card button.mod-pic').length, empty: document.querySelectorAll('#modal .mod-card button.mod-pic.is-empty').length })")
        check("1 every modification card has a picture tile, empty ones offer to add", tiles["cards"] > 0 and tiles["tiles"] == tiles["cards"] and tiles["empty"] == tiles["cards"], str(tiles))

        pg.click(f"#modal button.mod-pic[onclick*=\"'{mid}'\"]")
        pg.wait_for_timeout(400)
        pg.set_input_files("#modPicImage", PIC)
        pg.click("#modal .form-actions .button.primary")
        pg.wait_for_timeout(1200)
        stored = pg.evaluate("id => { const m = state.fittings.find(f => f.id === id); return { hash: !!m.itemImageHash, src: !!ImageCache.resolve('fittings', m) }; }", mid)
        check("2 the picture is stored for that modification", stored["hash"] and stored["src"], str(stored))
        pg.evaluate("() => ShipScreens.mods()")
        pg.wait_for_timeout(500)
        shown = pg.evaluate("id => { const t = document.querySelector(`#modal button.mod-pic[onclick*=\"'${id}'\"]`); return !!t && !t.classList.contains('is-empty') && !!t.querySelector('img'); }", mid)
        check("2 the card then shows it", shown)

        pg.click(f"#modal button.mod-pic[onclick*=\"'{mid}'\"]")
        pg.wait_for_timeout(800)
        view = pg.evaluate("() => ({ active: !!AppImageViewer.active, big: [...document.querySelectorAll('.pswp img')].filter(i => i.getBoundingClientRect().width > 200).length })")
        check("3 tapping it opens the full-screen viewer", view["active"] and view["big"] > 0, str(view))
        pg.evaluate("() => { try { AppImageViewer.close(); } catch (e) {} }")
        pg.wait_for_timeout(400)

        pg.evaluate("() => ShipScreens.mods()")
        pg.wait_for_timeout(400)
        btn = pg.query_selector(f"#modal .mod-card:has(button.mod-pic[onclick*=\"'{mid}'\"]) .inline-actions button.secondary")
        check("4 the card has a Picture button", bool(btn) and btn.inner_text().strip() == "Picture")
        if btn:
            btn.click()
            pg.wait_for_timeout(400)
        has_remove = pg.query_selector("#modPicRemoveImage") is not None
        check("4 the dialog offers to remove it", has_remove)

        kept = pg.evaluate("""id => { const m = state.fittings.find(f => f.id === id); m.imageUrl = 'https://example.invalid/x.webp'; m.imagePath = 'x/fittings/x.webp';
          const copy = JSON.parse(JSON.stringify(state)); Store.upgradeState(copy); const n = copy.fittings.find(f => f.id === id);
          return { url: n.imageUrl, path: n.imagePath, folder: CAMPAIGN_IMAGE_FOLDERS.includes('fittings') }; }""", mid)
        check("5 the picture survives the load-time rebuild of fittings", kept["url"] == "https://example.invalid/x.webp" and kept["path"] == "x/fittings/x.webp", str(kept))
        check("5 fittings is a campaign Storage folder", kept["folder"])
        src = open(os.path.join(ROOT, "assets", "js", "04-store-cloud.js")).read()
        check("5 fittings is uploaded, cached and audited like handouts", "queueImage(f, 'fittings')" in src and "kind: 'fittings'" in src and "inspectReference('fittings'" in src)
        if has_remove:
            pg.check("#modPicRemoveImage")
            pg.click("#modal .form-actions .button.primary")
            pg.wait_for_timeout(800)
            gone = pg.evaluate("id => { const m = state.fittings.find(f => f.id === id); return !m.imageUrl && !m.itemImageHash; }", mid)
            check("4 Remove clears it", gone)
        up = pg.evaluate("""async id => { const ups = []; cloudReady = true;
          supabaseClient = { storage: { from: () => ({ upload: async path => { ups.push(path); return { error: null }; }, remove: async () => ({ error: null }) }) } };
          const m = state.fittings.find(f => f.id === id); delete m.imagePath; delete m.imageUploadedFrom;
          const blob = await (await fetch('assets/img/shackles-map-seed.webp')).blob();
          await ImageCache.set(ImageCache.cacheKey('fittings', m.id), blob, await ImageCache.hashBlob(blob));
          await Cloud.syncImagesToStorage(); cloudReady = false; supabaseClient = null;
          return { ups, path: m.imagePath || '', slug: Campaign.slug }; }""", mid)
        want = f"{up['slug']}/fittings/{mid}.webp"
        check("7 the picture uploads to the campaign's fittings folder", want in up["ups"] and up["path"] == want, str(up))
        check("6 no script errors", not [e for e in errs if "Transition was skipped" not in e], "; ".join(errs[:3]))
        b.close()
    print()
    if failures:
        print(f"{len(failures)} FAILED")
        sys.exit(1)
    print("all passed")


if __name__ == "__main__":
    main()
