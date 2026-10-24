#!/usr/bin/env python3
"""
tools/v4422-check.py — v44.22 (Alex: "sometimes the red mark off screen isn't
there unless I refresh").

The mark hooked into the first map only; opening another chart (or a level,
or the picture reloading) builds a new map, and the mark never moved again.

  1  after opening another chart and coming back, panning the party off
     screen shows the mark
  2  a chart with no party never shows a stale mark from the last chart
  3  moving the sheet updates the mark

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4422-check.py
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
  state.maps = [
    { id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: img, pins: [{ id: 'p1', label: 'Quent', x: .5, y: .5, kind: 'port' }], party: { x: .5, y: .5 } },
    { id: 'm2', name: 'Port Peril', chartType: 'place', imageUrl: img, pins: [{ id: 'q1', label: 'Harbour', x: .5, y: .5, kind: 'port' }] }];
  state.territories = []; state.territoryEvents = []; state.factionColours = {};
  await Actions.commit('Test seed'); App.go('maps'); }"""

EDGE = "() => { const e = document.getElementById('mpPartyEdge'); return !!e && !e.hidden && [...e.children].some(c => c.style.display === 'block'); }"
OFF = "() => { const P = MapPreview, s = P.map.getSize(), pt = P.map.latLngToContainerPoint(L.latLng(P.toLeaflet(.5, .5, P.w, P.h))); P.map.panBy([pt.x - s.x - 150, 0], { animate: false }); }"
ON = "() => MapPreview.focusParty()"


def open_chart(pg, mid):
    pg.evaluate(f"() => MapEditor.open('{mid}')")
    pg.wait_for_function(f"() => MapPreview.chart?.id === '{mid}' && !!MapPreview.map && !MapPreview.mounting", timeout=15000)
    pg.wait_for_timeout(800)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof MapPreview !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SEED)
        pg.wait_for_timeout(400)
        pg.evaluate("() => { state.maps[0].party.levelId = ''; }")

        open_chart(pg, "m1")
        pg.evaluate(OFF); pg.wait_for_timeout(300)
        check("the mark shows on first opening", pg.evaluate(EDGE))
        open_chart(pg, "m2")
        check("2 a chart with no party shows no stale mark", not pg.evaluate(EDGE))
        pg.evaluate("() => MapPreview.back()")
        pg.wait_for_function("() => MapPreview.chart?.id === 'm1' && !!MapPreview.map && !MapPreview.mounting", timeout=15000)
        pg.wait_for_timeout(800)
        pg.evaluate(ON); pg.wait_for_timeout(500)
        check("1 back on the chart, with the party in view, no mark", not pg.evaluate(EDGE))
        pg.evaluate(OFF); pg.wait_for_timeout(300)
        check("1 after another chart, panning the party off shows the mark", pg.evaluate(EDGE))
        pg.evaluate("() => { while (MapPreview.isOpen()) MapEditor.close(); }")
        pg.wait_for_timeout(300)
        open_chart(pg, "m1")
        pg.evaluate(OFF); pg.wait_for_timeout(300)
        check("1 after closing and reopening, it still shows", pg.evaluate(EDGE))

        # 3 — the party just under where the half sheet will reach
        pg.evaluate("() => { MapPreview.setSheet('peek'); }"); pg.wait_for_timeout(400)
        pg.evaluate("""() => { const P = MapPreview, sh = document.getElementById('mpSheet').offsetHeight, s = P.map.getSize(), pt = P.map.latLngToContainerPoint(L.latLng(P.toLeaflet(.5, .5, P.w, P.h)));
          P.map.panBy([pt.x - s.x / 2, pt.y - (s.y - sh - 60)], { animate: false }); }""")
        pg.wait_for_timeout(300)
        before = pg.evaluate(EDGE)
        pg.evaluate("() => MapPreview.setSheet('half')"); pg.wait_for_timeout(700)
        check("3 a sheet pulled up over the party brings the mark", before is False and pg.evaluate(EDGE), f"before {before}")
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
