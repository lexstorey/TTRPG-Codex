#!/usr/bin/env python3
"""
tools/v4402-check.py — v44.2 (better border drawing, free Geoman only).

  · drawing tips are plain English (setLang), lines are brass
  · a live corner count; Finish waits for three corners; Undo last corner
    keeps the count honest
  · a corner that would make the border cross itself is refused, with a
    message saying why
  · the snapping switch changes Geoman's snapping and is remembered
  · Cut out an area: a hole in one territory, one commit, one Undo; an area
    outside the territory is refused and changes nothing
  · Move the whole border: drag it, Save, and the border has moved
  · editing a border explains add / move / remove corner

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4402-check.py
"""
import json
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
  try { localStorage.removeItem('shackles-chart-snap'); } catch {}
  state.npcs = [{ id: 'n1', name: 'Kerdak Bonefist', status: 'Alive' }];
  state.maps = [{ id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: 'assets/img/shackles-map-seed.webp', pins: [] }];
  const sq = (x0, y0, x1, y1) => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]];
  state.territories = [
   { id: 't1', chartId: 'm1', levelId: 'm1', name: 'Pirate waters', status: 'Independent', ruler: 'npc:n1', controller: '', notes: '', secret: false, geometry: sq(.30, .25, .60, .55) },
   { id: 't3', chartId: 'm1', levelId: 'm1', name: 'Southern reach', status: 'Occupied', ruler: '', controller: '', notes: '', secret: false, geometry: sq(.10, .62, .25, .78) }];
  state.territoryEvents = []; state.factionColours = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('codex'); }"""

AT = """([x, y]) => { const m = MapPreview.map, pt = m.latLngToContainerPoint(MapPreview.toLeaflet(x, y, MapPreview.w, MapPreview.h)),
  r = m.getContainer().getBoundingClientRect(); return { x: r.left + pt.x, y: r.top + pt.y }; }"""
AREA = "(id) => TerritoryGeometry.area(TerritoryGeometry.of(state.territories.find(t => t.id === id)))"


def tap(pg, x, y):
    p = pg.evaluate(AT, [x, y])
    pg.mouse.click(p["x"], p["y"])
    pg.wait_for_timeout(180)


def frame(pg, x0, y0, x1, y1):
    pg.evaluate(f"""() => MapPreview.map.fitBounds(L.latLngBounds([MapPreview.toLeaflet({x0}, {y0}, MapPreview.w, MapPreview.h), MapPreview.toLeaflet({x1}, {y1}, MapPreview.w, MapPreview.h)]),
      {{ paddingTopLeft: [20, 20], paddingBottomRight: [20, 320], animate: false }})""")
    pg.wait_for_timeout(300)


def corners_text(pg):
    return pg.evaluate("() => document.getElementById('mpCorners')?.textContent || ''")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.accept())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.wait_for_timeout(700)
        pg.evaluate(SEED)
        pg.wait_for_timeout(400)
        pg.evaluate("() => MapEditor.open('m1')")
        pg.wait_for_function("() => !!MapPreview.map", timeout=15000)
        pg.wait_for_timeout(700)

        tip = pg.evaluate("() => L.PM.Utils.getTranslation('tooltips.finishPoly')")
        check("drawing tips are plain English", tip == "Tap the first corner to close the border", tip)

        pg.evaluate("() => MapPreview.setEditing(true, 'borders')")
        pg.wait_for_timeout(200)
        frame(pg, .62, .05, .95, .45)
        pg.locator("#mpDraw").click()
        pg.wait_for_timeout(300)
        check("no corners yet, Finish waits", corners_text(pg) == "No corners yet" and pg.locator("#mpFinish").is_disabled(), corners_text(pg))
        tap(pg, .65, .10)
        tap(pg, .90, .10)
        two = corners_text(pg)
        brass = pg.evaluate("() => [...document.querySelectorAll('#mpMap path')].some(p => (p.getAttribute('stroke') || '').toLowerCase() === '#c18a2a')")
        check("a live corner count", two == "2 corners so far · 1 more to finish" and pg.locator("#mpFinish").is_disabled(), two)
        check("the drawing line is brass", brass)
        tooltip = pg.evaluate("() => [...document.querySelectorAll('#mpMap .leaflet-pm-tooltip, #mpMap .leaflet-tooltip')].map(t => t.textContent.trim()).filter(Boolean).join(' | ')")
        check("the tip under the finger is in plain English", "corner" in tooltip and "Click" not in tooltip, tooltip)

        # A corner that would cross the border is refused.
        tap(pg, .65, .40)
        tap(pg, .90, .05)
        crossed = pg.evaluate("() => ({ n: MapPreview.corners(), status: document.getElementById('mpStatus').textContent })")
        check("a crossing corner is refused, with a reason", crossed["n"] == 3 and "cross itself" in crossed["status"], json.dumps(crossed))
        check("three corners: Finish is ready", corners_text(pg).startswith("3 corners so far") and pg.locator("#mpFinish").is_enabled(), corners_text(pg))
        pg.locator("#mpLastCorner").click()
        pg.wait_for_timeout(200)
        check("Undo last corner keeps the count honest", corners_text(pg).startswith("2 corners so far"), corners_text(pg))

        # Snapping switch.
        pg.locator("#mpSnap").uncheck()
        pg.wait_for_timeout(100)
        snap = pg.evaluate("() => ({ global: MapPreview.map.pm.getGlobalOptions().snappable, draw: MapPreview.map.pm.Draw.Polygon.options.snappable, stored: localStorage.getItem('shackles-chart-snap') })")
        check("the snapping switch turns snapping off and is remembered", snap == {"global": False, "draw": False, "stored": "off"}, json.dumps(snap))
        pg.locator("#mpCancelDraw").click()
        pg.wait_for_timeout(200)
        pg.locator("#mpDraw").click()
        pg.wait_for_timeout(200)
        check("a new drawing keeps the choice", not pg.locator("#mpSnap").is_checked() and pg.evaluate("() => MapPreview.map.pm.Draw.Polygon.options.snappable") is False)
        pg.locator("#mpSnap").check()
        pg.locator("#mpCancelDraw").click()
        pg.wait_for_timeout(200)

        # Cut out an area.
        a0 = pg.evaluate(AREA, "t1")
        pg.evaluate("() => { MapPreview.setEditing(false); MapPreview.inspect('t1'); }")
        pg.wait_for_timeout(300)
        check("the territory sheet offers Cut out an area", pg.locator("#mpCutOut").count() == 1)
        pg.locator("#mpCutOut").click()
        pg.wait_for_timeout(300)
        head = pg.evaluate("() => document.querySelector('#mpPanel h2')?.textContent")
        frame(pg, .28, .23, .62, .57)
        for xy in ((.40, .35), (.50, .35), (.50, .45), (.40, .45)):
            tap(pg, *xy)
        pg.locator("#mpFinish").click()
        pg.wait_for_timeout(600)
        cut = pg.evaluate("""() => { const t = state.territories.find(x => x.id === 't1');
          return { n: state.territories.length, rings: TerritoryGeometry.of(t)[0].length, label: UndoHistory.peekLabel(), view: MapPreview.view }; }""")
        a1 = pg.evaluate(AREA, "t1")
        check("Cut out an area is its own drawing", head == "Cut out an area", head)
        check("cutting leaves a hole in that territory only", cut["n"] == 2 and cut["rings"] == 2 and abs((a0 - a1) - 0.01) < 0.004, json.dumps([cut, a0, a1]))
        check("the cut is one undoable change", cut["label"] == "Borders: Cut an area out of Pirate waters", cut["label"])
        check("the territory sheet comes back after the cut", cut["view"] == {"kind": "territory", "id": "t1"}, json.dumps(cut["view"]))
        pg.evaluate("() => Actions.undoLast()")
        pg.wait_for_timeout(500)
        check("Undo fills the hole", abs(pg.evaluate(AREA, "t1") - a0) < 1e-9)

        # An area outside the territory changes nothing.
        pg.evaluate("() => MapPreview.inspect('t1')")
        pg.wait_for_timeout(300)
        pg.locator("#mpCutOut").click()
        pg.wait_for_timeout(300)
        frame(pg, .62, .05, .95, .45)
        for xy in ((.70, .10), (.85, .10), (.85, .20)):
            tap(pg, *xy)
        pg.locator("#mpFinish").click()
        pg.wait_for_timeout(500)
        outside = pg.evaluate("() => document.getElementById('mpStatus').textContent")
        check("cutting outside the territory is refused", "isn't inside Pirate waters" in outside and abs(pg.evaluate(AREA, "t1") - a0) < 1e-9, outside)

        # Move the whole border.
        pg.evaluate("() => { MapPreview.setEditing(true, 'borders'); MapPreview.edit(state.territories.find(t => t.id === 't3')); }")
        pg.wait_for_timeout(400)
        hint = pg.evaluate("() => document.getElementById('mpEditHint')?.textContent || ''")
        check("editing explains add, move and remove corner", "Tap the small dot" in hint and "hold a corner to remove it" in hint, hint)
        frame(pg, .05, .55, .45, .85)
        pg.locator("#mpMoveBorder").click()
        pg.wait_for_timeout(200)
        c = pg.evaluate(AT, [.175, .70])
        d = pg.evaluate(AT, [.235, .70])
        pg.mouse.move(c["x"], c["y"])
        pg.mouse.down()
        pg.mouse.move((c["x"] + d["x"]) / 2, c["y"], steps=5)
        pg.mouse.move(d["x"], d["y"], steps=5)
        pg.mouse.up()
        pg.wait_for_timeout(300)
        pg.locator("#mpSave").click()
        pg.wait_for_timeout(600)
        moved = pg.evaluate("() => { const r = TerritoryGeometry.of(state.territories.find(t => t.id === 't3'))[0][0]; return Math.min(...r.map(v => v[0])); }")
        check("Move the whole border, then Save, moves it", 0.14 < moved < 0.2, str(moved))

        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
