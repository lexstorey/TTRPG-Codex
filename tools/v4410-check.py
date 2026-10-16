#!/usr/bin/env python3
"""
tools/v4410-check.py — v44.10: fewer corners on a border.

  Editing a border offers Remove corners (a tap on a corner removes it) and
  Fewer corners (thins the outline a step at a time, keeping its shape),
  with a live corner count. Checked on a Gazetteer border, which has
  hundreds: Fewer corners cuts them and Save keeps the result; Remove
  corners removes one per tap; a border never drops below three; Cancel
  leaves the saved border as it was.

Synthetic campaign, the bundled chart picture. Run:
  python3 -m http.server 8899   (app root)
  python3 tools/v4410-check.py
"""
import json
import os
import re
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILE = os.path.join(ROOT, "design", "map", "shackles-gazetteer-borders.json")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  state.maps = [{ id: 'world-1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: 'assets/img/shackles-map-seed.webp', pins: [] }];
  state.territories = []; state.territoryEvents = []; state.factionColours = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('maps'); }"""
COUNT = "() => { const r = l => Array.isArray(l[0]) ? l.flatMap(r) : [l]; return r(MapPreview.draftLayer.getLatLngs()).reduce((n, x) => n + x.length, 0); }"
# Saved rings may repeat their first corner at the end (GeoJSON); count corners, not points.
SAVED = """(name) => TerritoryGeometry.of(state.territories.find(t => t.name === name)).reduce((n, p) => n + p.reduce((m, r) => {
  const a = r[0], z = r[r.length - 1]; return m + r.length - (a && z && a[0] === z[0] && a[1] === z[1] ? 1 : 0); }, 0), 0)"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []
        pg = b.new_page(viewport={"width": 1400, "height": 900})
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.wait_for_timeout(700)
        pg.evaluate(SEED)
        pg.wait_for_timeout(400)
        pg.evaluate("() => MapEditor.open('world-1')")
        pg.wait_for_function("() => MapPreview.chart?.id === 'world-1' && !!MapPreview.map", timeout=15000)
        pg.wait_for_timeout(800)
        pg.set_input_files("#mpImportFile", FILE)
        pg.wait_for_timeout(700)
        pg.click("#mpConfirmImport")
        pg.wait_for_timeout(900)
        name = "Bag Island"
        start = pg.evaluate(SAVED, name)

        # Cancel leaves it as it was.
        pg.evaluate("(n) => { MapPreview.setEditing(true, 'borders'); MapPreview.edit(state.territories.find(t => t.name === n)); }", name)
        pg.wait_for_timeout(500)
        tools = pg.evaluate("() => [...document.querySelectorAll('#mpPanel .mpc-edit-tools button')].map(b => b.textContent.trim())")
        check("editing a border offers Remove corners and Fewer corners", tools == ["Move the whole border", "Remove corners", "Fewer corners"], json.dumps(tools))
        shown = pg.evaluate("() => document.getElementById('mpCornerCount').textContent")
        check("  with a corner count", shown == f"{start} corners", f"{shown} vs {start}")
        pg.click("#mpFewerCorners")
        pg.wait_for_timeout(300)
        pg.evaluate("() => MapPreview.cancel()")
        pg.wait_for_timeout(500)
        check("Cancel keeps the saved border as it was", pg.evaluate(SAVED, name) == start)

        # Fewer corners, twice, then Save.
        pg.evaluate("(n) => MapPreview.edit(state.territories.find(t => t.name === n))", name)
        pg.wait_for_timeout(500)
        pg.click("#mpFewerCorners")
        pg.wait_for_timeout(300)
        one = pg.evaluate(COUNT)
        line = pg.evaluate("() => document.getElementById('mpCornerCount').textContent")
        pg.click("#mpFewerCorners")
        pg.wait_for_timeout(300)
        two = pg.evaluate(COUNT)
        check("Fewer corners thins the outline, a step at a time", start > one > two >= 3 and line == f"{start} → {one} corners", json.dumps([start, one, two, line]))
        area = pg.evaluate("""(n) => { const t = state.territories.find(t => t.name === n), a = TerritoryGeometry.area(TerritoryGeometry.of(t)),
          b = TerritoryGeometry.area(MapPreview.geometryFromLayer(MapPreview.draftLayer)); return Math.abs(b - a) / a; }""", name)
        check("  keeping its shape (area within 5%)", area < .05, f"{area:.3f}")

        # Remove corners: a tap removes one.
        pg.click("#mpRemoveCorners")
        pg.wait_for_timeout(300)
        pressed = pg.evaluate("() => document.getElementById('mpRemoveCorners').getAttribute('aria-pressed')")
        box = pg.locator("#mpMap .marker-icon:not(.marker-icon-middle)").first.bounding_box()
        pg.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        pg.wait_for_timeout(400)
        three = pg.evaluate(COUNT)
        check("Remove corners: a tap on a corner removes it", pressed == "true" and three == two - 1, json.dumps([pressed, two, three]))
        pg.click("#mpSave")
        pg.wait_for_timeout(900)
        if pg.locator("#mpConfirmImport, #mpReview").count():
            pg.click("#mpSave")
            pg.wait_for_timeout(900)
        saved = pg.evaluate(SAVED, name)
        check("Save keeps the fewer corners", saved == three, json.dumps([saved, three]))

        # Never below three.
        pg.evaluate("""() => { MapPreview.setEditing(true, 'borders'); MapPreview.draw(); }""")
        pg.wait_for_timeout(300)
        r = pg.evaluate("() => { const r = MapPreview.map.getContainer().getBoundingClientRect(); return [r.left, r.top]; }")
        for x, y in ((200, 200), (420, 210), (320, 400), (200, 200)):
            pg.mouse.click(r[0] + x, r[1] + y)
            pg.wait_for_timeout(250)
        pg.wait_for_timeout(400)
        pg.fill("#mpName", "Tiny")
        pg.select_option("#mpOverlap", "keep")
        pg.click("#mpSave")
        pg.wait_for_timeout(900)
        pg.evaluate("() => MapPreview.edit(state.territories.find(t => t.name === 'Tiny'))")
        pg.wait_for_timeout(400)
        pg.click("#mpRemoveCorners")
        pg.wait_for_timeout(200)
        box = pg.locator("#mpMap .marker-icon:not(.marker-icon-middle)").first.bounding_box()
        pg.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        pg.wait_for_timeout(300)
        tiny = pg.evaluate("""() => { const r = l => Array.isArray(l[0]) ? l.flatMap(r) : [l];
          return { saved: state.territories.some(t => t.name === 'Tiny'), editing: !!MapPreview.draftLayer,
            n: MapPreview.draftLayer ? r(MapPreview.draftLayer.getLatLngs()).reduce((n, x) => n + x.length, 0) : 0,
            status: document.getElementById('mpStatus')?.textContent }; }""")
        check("a border keeps at least three corners", tiny["n"] == 3, json.dumps(tiny))
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
