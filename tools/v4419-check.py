#!/usr/bin/env python3
"""
tools/v4419-check.py — v44.19 (Alex: zoomed out, a tap sometimes opens the
island instead of the holding, settlement or landmark on it).

  1  islands are drawn under every other marker
  2  a tap where an island and a settlement, holding or landmark overlap
     opens the settlement, holding or landmark
  3  a tap on an island on its own still opens the island

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4419-check.py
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
  // Islands listed last and a little south, so Leaflet's own ordering would put them on top.
  state.maps = [{ id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: img, pins: [
    { id: 's1', label: 'Quent', x: .50, y: .50, kind: 'port' },
    { id: 'h1', label: 'Fort Hazard', x: .30, y: .50, kind: 'holding' },
    { id: 'l1', label: 'Wreck', x: .70, y: .50, kind: 'danger' },
    { id: 'i1', label: 'Motaku Isle', x: .502, y: .502, kind: 'region' },
    { id: 'i2', label: 'Bag Island', x: .302, y: .502, kind: 'region' },
    { id: 'i3', label: 'Hell Island', x: .702, y: .502, kind: 'region' },
    { id: 'i4', label: 'Lonely Isle', x: .50, y: .20, kind: 'region' } ] }];
  state.territories = []; state.territoryEvents = []; state.factionColours = {};
  await Actions.commit('Test seed'); App.go('maps'); }"""


def point(pg, fx, fy):
    return pg.evaluate(f"() => {{ const P = MapPreview, p = P.map.latLngToContainerPoint(L.latLng(P.toLeaflet({fx}, {fy}, P.w, P.h))), r = P.map.getContainer().getBoundingClientRect(); return {{ x: r.left + p.x, y: r.top + p.y }}; }}")


def tapped(pg, fx, fy):
    pg.evaluate("() => { MapPreview.hideCallout(); MapPreview.view = { kind: 'tab' }; }")
    pg.evaluate(f"() => MapPreview.map.setView(L.latLng(MapPreview.toLeaflet({fx}, {fy}, MapPreview.w, MapPreview.h)), MapPreview.map.getZoom(), {{ animate: false }})")
    pg.wait_for_timeout(300)
    pt = point(pg, fx, fy)
    pg.mouse.click(pt["x"], pt["y"])
    pg.wait_for_timeout(400)
    return pg.evaluate("() => String(MapPreview.activePin || '')")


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
        pg.evaluate("() => MapEditor.open('m1')")
        pg.wait_for_function("() => MapPreview.chart?.id === 'm1' && !!MapPreview.map && !MapPreview.mounting", timeout=15000)
        pg.wait_for_timeout(900)
        pg.evaluate("() => MapPreview.map.setZoom(MapPreview.map.getBoundsZoom(L.latLngBounds([[0, 0], [MapPreview.h, MapPreview.w]])), { animate: false })")
        pg.wait_for_timeout(400)
        z = pg.evaluate("() => Object.fromEntries((MapPreview.pinLabels || []).map(r => [r.id, +getComputedStyle(r.marker.getElement()).zIndex]))")
        islands, others = [z[k] for k in ("i1", "i2", "i3", "i4")], [z[k] for k in ("s1", "h1", "l1")]
        check("1 islands are drawn under every other marker", max(islands) < min(others), str(z))
        check("2 a settlement on an island wins the tap", tapped(pg, .50, .50) == "s1")
        check("2 a holding on an island wins the tap", tapped(pg, .30, .50) == "h1")
        check("2 a landmark on an island wins the tap", tapped(pg, .70, .50) == "l1")
        check("3 an island on its own still opens", tapped(pg, .50, .20) == "i4")
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
