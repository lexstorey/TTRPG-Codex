#!/usr/bin/env python3
"""
tools/v4428-check.py — v44.28 (Alex: a marker's sheet had an "Open place"
button that opened the Codex sheet of the same place, and "Also on: Little
Oppara ›" read oddly).

  1  a place marker's sheet has no Open button, shows the place's location
     views (a tap opens the view) and an Add view tile
  2  the other charts the place is on are icon tiles, not an "Also on" fact,
     and a tile opens that chart
  3  a marker with no place keeps Open
  4  the Codex place sheet's chart rows are two icon tiles side by side

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4428-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  const img = 'assets/img/shackles-map-seed.webp';
  state.locations = [{ id: 'l1', name: 'Quent', kind: 'Settlement', gallery: [{ id: 'v1', title: 'Harbour', imageUrl: img }] }];
  state.maps = [
    { id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: img, pins: [{ id: 'p1', label: 'Quent', x: .5, y: .5, kind: 'port' }, { id: 'p2', label: 'Lone rock', x: .3, y: .3, kind: 'landmark' }] },
    { id: 'm2', name: 'Quent', chartType: 'place', imageUrl: img, pins: [] }];
  await Actions.commit('Test seed'); App.go('maps'); }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof MapEditor !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SEED); pg.wait_for_timeout(400)
        pg.evaluate("() => MapEditor.open('m1')")
        pg.wait_for_function("() => MapPreview.chart?.id === 'm1' && !!MapPreview.map", timeout=15000)
        pg.wait_for_timeout(700)
        pg.evaluate("() => MapPreview.markerSheet('p1')"); pg.wait_for_timeout(400)
        check("1 no Open button on a place marker", pg.locator("#mpPinOpen").count() == 0)
        check("1 no location views on the marker sheet (v44.29)", pg.locator(".mpc-view, #mpViewAdd").count() == 0)
        text = pg.inner_text("#mpPanel")
        check("2 no 'Also on' fact", "Also on" not in text, text[:200])
        tiles = pg.locator(".mpc-chart-tile")
        check("2 the other chart is an icon tile", tiles.count() == 1 and tiles.first.locator(".mpc-chart-icon svg").count() == 1)
        one = pg.evaluate("() => { const t = document.querySelector('.mpc-chart-tile'), w = document.querySelector('.mpc-chart-tiles').getBoundingClientRect().width, r = t.getBoundingClientRect(); return { label: t.textContent.trim(), full: r.width >= w - 1, h: r.height }; }")
        check("2 the label only, no chart name (v44.29)", one["label"] == "Open chart", one["label"])
        check("2 one tile spans the row and is short (v44.29)", one["full"] and one["h"] <= 60, str(one))
        tiles.first.click(); pg.wait_for_timeout(900)
        check("2 the tile opens that chart", pg.evaluate("() => MapPreview.chart?.id") == "m2")
        pg.evaluate("() => MapEditor.open('m1')"); pg.wait_for_timeout(900)
        pg.evaluate("() => MapPreview.markerSheet('p2')"); pg.wait_for_timeout(400)
        check("3 a marker with no place keeps Open", pg.locator("#mpPinOpen").count() == 1)
        pg.evaluate("() => { MapEditor.close(); MapEditor.close(); MapEditor.close(); App.openLocation('l1'); }"); pg.wait_for_timeout(600)
        boxes = pg.evaluate("() => [...document.querySelectorAll('#modal .loc-chart-tiles .loc-chart-tile')].map(e => e.getBoundingClientRect().toJSON())")
        check("4 two chart tiles on the place sheet", len(boxes) == 2, str(len(boxes)))
        labels = pg.evaluate("() => [...document.querySelectorAll('#modal .loc-chart-tile')].map(e => e.textContent.trim())")
        check("4 labels only (v44.29)", labels == ["Open chart", "Show on world chart"], str(labels))
        if len(boxes) == 2:
            check("4 side by side in one row", abs(boxes[0]["top"] - boxes[1]["top"]) < 2 and boxes[1]["left"] > boxes[0]["right"] - 1, str(boxes))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
