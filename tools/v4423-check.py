#!/usr/bin/env python3
"""
tools/v4423-check.py — v44.23 (Alex: a tapped territory showed a box round it;
"can it instead do something to the territory like bold it and some light
animation").

  1  tapping a territory draws no focus box round it
  2  the territory is picked out: a 4px outline, a light fill in its colour
     and a pulsing glow
  3  on a phone there is no tooltip box; with a mouse the name still shows
     on hover
  4  leaving the territory (back to the list, another territory) clears it

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4423-check.py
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
  const img = 'assets/img/shackles-map-seed.webp';
  const sq = (x, y, s) => [[[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]]];
  state.maps = [{ id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: img, pins: [] }];
  state.territories = [
    { id: 't1', chartId: 'm1', levelId: 'x', name: 'Kepre Dua', status: 'Independent', colour: '#7ad151', geometry: sq(.3, .3, .2), vertices: sq(.3, .3, .2)[0][0] },
    { id: 't2', chartId: 'm1', levelId: 'x', name: 'Bag Island', status: 'Independent', colour: '#b5655b', geometry: sq(.55, .3, .2), vertices: sq(.55, .3, .2)[0][0] }];
  state.territoryEvents = []; state.factionColours = {};
  await Actions.commit('Test seed'); App.go('maps'); }"""

PATH = """id => { const l = MapPreview.layers.get(id), e = l?.getElement(); if (!e) return null; const cs = getComputedStyle(e);
  return { selected: e.classList.contains('mpc-terr-selected'), weight: l.options.weight, fill: l.options.fillOpacity, outline: cs.outlineStyle,
    anim: cs.animationName, tooltip: (() => { const t = l.getTooltip()?.getElement?.(); return !!t && t.isConnected && getComputedStyle(t).display !== 'none'; })() }; }"""


def run(pg, touch):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof MapPreview !== 'undefined'", timeout=20000)
    pg.wait_for_timeout(600)
    pg.evaluate(SEED)
    pg.wait_for_timeout(400)
    pg.evaluate("() => MapEditor.open('m1')")
    pg.wait_for_function("() => MapPreview.chart?.id === 'm1' && !!MapPreview.map && !MapPreview.mounting", timeout=15000)
    pg.wait_for_timeout(800)
    pg.evaluate("async () => { const lv = MapPreview.levelId; state.territories.forEach(t => t.levelId = lv); await Actions.commit('Test level'); MapPreview.read(); MapPreview.refresh(); }")
    pg.wait_for_timeout(600)
    pg.evaluate("() => MapPreview.map.setView(L.latLng(MapPreview.toLeaflet(.4, .4, MapPreview.w, MapPreview.h)), MapPreview.map.getZoom(), { animate: false })")
    pg.wait_for_timeout(300)
    pt = pg.evaluate("() => { const P = MapPreview, p = P.map.latLngToContainerPoint(L.latLng(P.toLeaflet(.4, .4, P.w, P.h))), r = P.map.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }")
    if touch:
        pg.touchscreen.tap(pt["x"], pt["y"])
    else:
        pg.mouse.move(pt["x"], pt["y"])
        pg.wait_for_timeout(200)
        pg.mouse.click(pt["x"], pt["y"])
    pg.wait_for_timeout(500)
    return pg.evaluate(PATH, "t1")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []

        phone = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
        pg = phone.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        st = run(pg, True)
        check("2 a tapped territory is picked out", bool(st) and st["selected"] and st["weight"] == 4 and st["fill"] > 0, str(st))
        check("2 it pulses", bool(st) and st["anim"] == "mpc-terr-pulse", str(st))
        check("1 no focus box round it", bool(st) and st["outline"] == "none", str(st))
        check("3 on a phone, no tooltip box", bool(st) and st["tooltip"] is False, str(st))
        check("the sheet shows the territory", pg.evaluate("() => MapPreview.view.kind") == "territory")
        if OUT:
            pg.screenshot(path=os.path.join(OUT, "v4423-selected.png"))
        pg.evaluate("() => MapPreview.inspect('t2')")
        pg.wait_for_timeout(300)
        check("4 another territory moves the highlight", not pg.evaluate(PATH, "t1")["selected"] and pg.evaluate(PATH, "t2")["selected"])
        pg.click("#mpSheetBack")
        pg.wait_for_timeout(300)
        after = pg.evaluate(PATH, "t2")
        check("4 back to the list clears it", not after["selected"] and after["weight"] != 4, str(after))
        phone.close()

        desk = b.new_context(viewport={"width": 1280, "height": 860})
        pg = desk.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        st = run(pg, False)
        check("2 with a mouse, a click picks it out too", bool(st) and st["selected"], str(st))
        pt = pg.evaluate("() => { const P = MapPreview, p = P.map.latLngToContainerPoint(L.latLng(P.toLeaflet(.65, .4, P.w, P.h))), r = P.map.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }")
        pg.mouse.move(pt["x"], pt["y"]); pg.mouse.move(pt["x"] + 3, pt["y"] + 3)
        pg.wait_for_timeout(300)
        tip = pg.evaluate("() => [...document.querySelectorAll('.mpc .leaflet-tooltip')].filter(t => getComputedStyle(t).display !== 'none').map(t => t.textContent)")
        check("3 with a mouse, the name still shows on hover", any("Bag Island" in t for t in tip), str(tip))
        desk.close()

        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
