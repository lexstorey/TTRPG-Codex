#!/usr/bin/env python3
"""
tools/v4409-check.py — v44.9: the Gazetteer borders.

  design/map/shackles-gazetteer-borders.json holds 38 regions traced from The
  Shackles Gazetteer map and fitted to the Isles of the Shackles chart. A
  file marked placeOnOpenChart has no chart id of its own: it imports onto
  the chart and level that are open. Checked through the real import button:
  the DM sees the review, imports, and every region lands on this chart with
  a valid shape inside the picture; Undo takes them all back. An ordinary
  file for another chart is still refused, and a player cannot import.

Synthetic campaign, the bundled chart picture. Run:
  python3 -m http.server 8899   (app root)
  python3 tools/v4409-check.py
"""
import json
import os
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


SEED = """async (who) => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(who === 'player' ? App.nonDmRoster()[0].name : App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  state.maps = [{ id: 'world-1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: 'assets/img/shackles-map-seed.webp', pins: [] }];
  state.territories = []; state.territoryEvents = []; state.factionColours = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('maps'); }"""


def boot(pg, who="dm"):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(700)
    pg.evaluate(SEED, who)
    pg.wait_for_timeout(400)
    pg.evaluate("() => MapEditor.open('world-1')")
    pg.wait_for_function("() => MapPreview.chart?.id === 'world-1' && !!MapPreview.map", timeout=15000)
    pg.wait_for_timeout(800)


def main():
    data = json.load(open(FILE))
    check("the file holds 38 named regions, each with a shape", len(data["territories"]) == 38 and all(t["name"] and t["geometry"] for t in data["territories"]), str(len(data["territories"])))
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []
        pg = b.new_page(viewport={"width": 1400, "height": 900})
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg)
        pg.set_input_files("#mpImportFile", FILE)
        pg.wait_for_timeout(800)
        review = pg.evaluate("() => ({ head: document.querySelector('#mpPanel h2')?.textContent, line: document.querySelector('#mpPanel p')?.textContent, button: document.getElementById('mpConfirmImport')?.textContent })")
        check("the DM sees the import review", review == {"head": "Import borders", "line": "38 new · 0 existing borders to update", "button": "Import 38 borders"}, json.dumps(review))
        pg.click("#mpConfirmImport")
        pg.wait_for_timeout(1000)
        got = pg.evaluate("""() => { const level = String(MapPreview.levelId); const rows = state.territories;
          return { n: rows.length, onChart: rows.every(t => t.chartId === 'world-1' && String(t.levelId) === level),
            valid: rows.every(t => TerritoryGeometry.valid(TerritoryGeometry.of(t))), drawn: MapPreview.layers?.size || 0,
            names: ['Motaku Island', 'Shark Island', "Dahak's Teeth", 'Bonewrack Isle', 'Upper Terwa Archipelago'].every(n => rows.some(t => t.name === n)) }; }""")
        check("all 38 land on the open chart and level, valid and drawn", got == {"n": 38, "onChart": True, "valid": True, "drawn": 38, "names": True}, json.dumps(got))
        motaku = pg.evaluate("""() => { const t = state.territories.find(t => t.name === 'Motaku Island');
          return [[.43, .64], [.40, .66]].map(([x, y]) => MapPreview.territoryAt(x, y)?.name || ''); }""")
        check("Motaku Island covers Motaku on the chart", motaku == ["Motaku Island", "Motaku Island"], json.dumps(motaku))
        pg.evaluate("() => Actions.undoLast()")
        pg.wait_for_timeout(900)
        pg.evaluate("() => Modal.close?.()")
        check("one Undo takes them all back", pg.evaluate("() => state.territories.length") == 0)
        other = dict(data, placeOnOpenChart=False)
        other["territories"] = [dict(data["territories"][0], chartId="some-other-chart", levelId="x")]
        pg.evaluate("(d) => { try { MapPreview.planImport(d); window.__msg = 'accepted'; } catch (e) { window.__msg = e.message; } }", other)
        check("a file for another chart is still refused", "Open the chart and level" in pg.evaluate("() => window.__msg"), pg.evaluate("() => window.__msg"))
        pg.close()
        pg = b.new_page(viewport={"width": 1400, "height": 900})
        boot(pg, "player")
        msg = pg.evaluate("(d) => { try { MapPreview.planImport(d); return 'accepted'; } catch (e) { return e.message; } }", data)
        check("a player cannot import", "Only the DM" in msg, msg)
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
