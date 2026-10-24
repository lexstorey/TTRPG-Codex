#!/usr/bin/env python3
"""
tools/v4429-check.py — v44.29 (Alex: Maps › Places rows ran off the right
edge; a chart did not open on "Fit the chart").

  1  Maps › Places rows fit the screen (v44.24's `.place-list` rule for the
     People-at list reached the Maps list; it is scoped to #modal now)
  2  the People-at list is still a column
  3  a chart opens on Fit the chart, even when a closer view was remembered
  4  Back along the chart trail still returns to where you were
  5  a marker sheet: chart tile above People here, no location views

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4429-check.py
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
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
  const img = 'assets/img/shackles-map-seed.webp';
  state.locations = [{ id: 'l1', name: 'Island of Empty Eyes', kind: 'Island', region: 'The Shackles', imageUrl: img },
    { id: 'l2', name: 'Port Peril', kind: 'Settlement', imageUrl: img }, { id: 'l3', name: 'Bonewrack Isle', kind: 'Island' }];
  state.npcs = [1, 2, 3, 4].map(i => ({ id: 'n' + i, name: 'Deckhand ' + i, location: 'Island of Empty Eyes' }));
  state.quests = [{ id: 'q1', title: 'Find it', location: 'Island of Empty Eyes', status: 'Active' }];
  state.maps = [{ id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: img, pins: [{ id: 'p1', label: 'Port Peril', x: .5, y: .5, kind: 'port' }] },
    { id: 'm2', name: 'Port Peril', chartType: 'place', imageUrl: img, pins: [] }];
  await Actions.commit('Test seed'); App.go('maps'); }"""

FIT = """() => { const m = MapPreview.map, b = L.latLngBounds([[0,0],[MapPreview.h, MapPreview.w]]); return { zoom: m.getZoom(), fit: m.getBoundsZoom(b), fill: m.getBoundsZoom(b, true), size: m.getSize(), min: m.getMinZoom() }; }"""


def opened(pg, mid):
    pg.wait_for_function(f"() => MapPreview.chart?.id === '{mid}' && !!MapPreview.map && !MapPreview.mounting", timeout=15000)
    pg.wait_for_timeout(900)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 412, "height": 892})
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof MapEditor !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SEED); pg.wait_for_timeout(400)
        pg.evaluate("() => App.switchMapsSegment('places')")
        pg.wait_for_function("() => document.querySelector('#screen-maps .place-row')", timeout=5000); pg.wait_for_timeout(400)
        r = pg.evaluate("""() => { const vw = document.documentElement.clientWidth; const rows = [...document.querySelectorAll('#screen-maps .place-row')];
          return { vw, doc: document.documentElement.scrollWidth, right: Math.max(...rows.map(e => e.getBoundingClientRect().right)),
            list: getComputedStyle(document.querySelector('#screen-maps .place-list')).display }; }""")
        check("1 Maps › Places rows end inside the screen", r["right"] <= r["vw"] - 8 and r["doc"] <= r["vw"], str(r))
        check("1 the Maps place list keeps its grid", r["list"] == "grid", r["list"])

        pg.evaluate("() => App.openPlaceList('Island of Empty Eyes', 'npcs')"); pg.wait_for_timeout(400)
        check("2 the People-at list is still a column", pg.evaluate("() => getComputedStyle(document.querySelector('#modal .place-list')).flexDirection") == "column")
        pg.evaluate("() => Modal.close()"); pg.wait_for_timeout(200)

        pg.evaluate("() => MapEditor.open('m1')"); opened(pg, "m1")
        pg.evaluate("() => MapPreview.markerSheet('p1')"); pg.wait_for_timeout(300)
        order = pg.evaluate("() => { const t = document.querySelector('.mpc-chart-tiles'), h = document.querySelector('.mpc-here'); return { tile: !!t, before: !h || !!(t && (t.compareDocumentPosition(h) & 4)), views: document.querySelectorAll('.mpc-view').length }; }")
        check("5 the chart tile sits above People here, no location views", order["tile"] and order["before"] and order["views"] == 0, str(order))
        f = pg.evaluate(FIT)
        check("3 a chart opens on Fit the chart", abs(f["zoom"] - f["fit"]) < 0.15, str(f))
        pg.evaluate("() => MapPreview.map.setView(MapPreview.map.getCenter(), MapPreview.map.getZoom() + 1.5, { animate: false })"); pg.wait_for_timeout(900)
        zoomed = pg.evaluate("() => MapPreview.map.getZoom()")
        pg.evaluate("() => MapEditor.open('m2')"); opened(pg, "m2")
        pg.evaluate("() => MapPreview.back()"); opened(pg, "m1")
        check("4 Back along the trail returns to the zoom you left", abs(pg.evaluate("() => MapPreview.map.getZoom()") - zoomed) < 0.15)
        pg.evaluate("() => { while (MapPreview.isOpen()) MapEditor.close(); }"); pg.wait_for_timeout(400)
        pg.evaluate("() => MapEditor.open('m1')"); opened(pg, "m1")
        f = pg.evaluate(FIT)
        check("3 reopening after zooming in still fits the chart", abs(f["zoom"] - f["fit"]) < 0.15, str(f))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
