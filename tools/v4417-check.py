#!/usr/bin/env python3
"""
tools/v4417-check.py — v44.17 (Alex: "make it remember the logged in player's
map settings so it doesn't just default").

  1  territories on/off, marker layers and outlines are kept per chart,
     per person, on this device, and come back on reopening and reloading
  2  so is where the chart was looking (centre and zoom); opening at a
     marker still goes to the marker
  3  another person on the same device has their own settings

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4417-check.py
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
  state.maps = [{ id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: img, pins: [
     { id: 'p1', label: 'Quent', x: .5, y: .5, kind: 'port' }, { id: 'p2', label: 'Bag Island', x: .2, y: .3, kind: 'region' }] }];
  state.territories = [{ id: 't1', chartId: 'm1', levelId: 'x', name: 'Free Coast', status: 'Independent', geometry: [[[[.1,.1],[.3,.1],[.3,.3],[.1,.1]]]], vertices: [[.1,.1],[.3,.1],[.3,.3]] }];
  state.territoryEvents = []; state.factionColours = {};
  await Actions.commit('Test seed'); App.go('maps'); }"""

AS = """(who) => { App.selectPlayer(who === 'player' ? App.nonDmRoster()[0].name : App.dmRosterEntry().name); }"""
STATE = """() => ({ territories: MapPreview.territoriesOn, layers: [...MapPreview.mapLayers].sort(), outlines: MapPreview.individualBorders,
  zoom: Math.round(MapPreview.map.getZoom() * 100) / 100, lat: Math.round(MapPreview.map.getCenter().lat), lng: Math.round(MapPreview.map.getCenter().lng) })"""


def open_chart(pg, opts="{}"):
    pg.evaluate(f"() => MapEditor.open('m1', {opts})")
    pg.wait_for_function("() => MapPreview.chart?.id === 'm1' && !!MapPreview.map && !MapPreview.mounting", timeout=15000)
    pg.wait_for_timeout(900)


def close(pg):
    pg.evaluate("() => { while (MapPreview.isOpen()) MapEditor.close(); }")
    pg.wait_for_timeout(400)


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
        open_chart(pg)
        pg.evaluate("async () => { const lv = MapPreview.levelId; state.territories.forEach(t => t.levelId = lv); await Actions.commit('Test level'); MapPreview.read(); MapPreview.refresh(); }")
        pg.wait_for_timeout(500)
        default = pg.evaluate(STATE)

        pg.click("#mpBordersToggle")
        pg.click("#mpTab-layers")
        pg.wait_for_timeout(300)
        layer = pg.evaluate("() => [...document.querySelectorAll('#mpPanel [data-layer]')].map(b => b.dataset.layer).find(k => !['territories', 'outlines'].includes(k))")
        pg.click(f'#mpPanel [data-layer="{layer}"]')
        pg.click('#mpPanel [data-layer="outlines"]')
        pg.evaluate("() => MapPreview.map.setView(L.latLng(MapPreview.toLeaflet(.3, .3, MapPreview.w, MapPreview.h)), MapPreview.map.getZoom() + 1, { animate: false })")
        pg.wait_for_timeout(900)
        mine = pg.evaluate(STATE)
        check("1 the changes took", mine["territories"] is False and layer not in mine["layers"] and mine["outlines"] is True, str(mine))
        close(pg)
        open_chart(pg)
        again = pg.evaluate(STATE)
        check("1 reopening keeps territories, layers and outlines", {k: again[k] for k in ("territories", "layers", "outlines")} == {k: mine[k] for k in ("territories", "layers", "outlines")}, str(again))
        # v44.29: a chart always opens on Fit the chart; only the settings come back
        fitz = pg.evaluate("() => MapPreview.map.getBoundsZoom(L.latLngBounds([[0, 0], [MapPreview.h, MapPreview.w]]))")
        check("2 reopening fits the chart (v44.29), settings kept", abs(again["zoom"] - fitz) < 0.15 and again["territories"] == mine["territories"] and again["layers"] == mine["layers"], f"{mine} → {again} fit {fitz}")
        check("1 the bar switch reflects it", pg.get_attribute("#mpBordersToggle", "aria-pressed") == "false")
        close(pg)

        pg.reload(wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof MapPreview !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = ''; Store.saveCloud = async () => true; }")
        pg.evaluate(AS, "dm")
        open_chart(pg)
        after = pg.evaluate(STATE)
        check("1 it survives a reload", after["territories"] is False and layer not in after["layers"] and after["outlines"] is True, str(after))
        close(pg)
        open_chart(pg, "{ pinId: 'p1' }")
        at = pg.evaluate("() => { const P = MapPreview, pt = P.map.latLngToContainerPoint(L.latLng(P.toLeaflet(.5, .5, P.w, P.h))), s = P.map.getSize(); return pt.x > 0 && pt.x < s.x && pt.y > 0 && pt.y < s.y; }")
        check("2 opening at a marker still goes to the marker", at)
        close(pg)

        pg.evaluate(AS, "player")
        open_chart(pg)
        other = pg.evaluate(STATE)
        check("3 another person has their own settings", other["territories"] is True and other["layers"] == default["layers"] and other["outlines"] is False, str(other))
        close(pg)
        # v44.27: a remembered view further out than filling the screen is not brought back
        pg.evaluate(AS, "dm")
        open_chart(pg)
        pg.evaluate("() => MapPreview.map.setZoom(MapPreview.map.getBoundsZoom(L.latLngBounds([[0, 0], [MapPreview.h, MapPreview.w]])) - 0.5, { animate: false })")
        pg.wait_for_timeout(900)
        close(pg)
        open_chart(pg)
        z = pg.evaluate("() => ({ zoom: MapPreview.map.getZoom(), fit: MapPreview.map.getBoundsZoom(L.latLngBounds([[0, 0], [MapPreview.h, MapPreview.w]])) })")
        check("2 a zoomed-out view is not remembered: the chart opens fitted (v44.29)", abs(z["zoom"] - z["fit"]) < 0.15, str(z))
        close(pg)
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
