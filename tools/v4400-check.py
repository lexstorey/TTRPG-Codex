#!/usr/bin/env python3
"""
tools/v4400-check.py — v44.0 (territories are campaign data).

  · the old chart viewer has a Territories button that opens the territory
    viewer on the same chart
  · a border drawn with real taps lands in state.territories (coordinates
    rounded), through Actions.commit: the app's Undo
    stack names it and the toast offers Undo
  · an overlapping "cut" asks for review, then trims the earlier border in
    the same commit; the map's Undo reverts both together
  · a border another device saved while this one was open is kept when this
    one saves (the change is applied to the latest state, not overwritten)
  · a player can draw and edit, cannot mark a border DM only, never sees a
    DM-only border and cannot cut into one
  · a record sheet lists the territories its entry rules or holds, above
    Connections, and the row opens the directory
  · a rename reaches territory notes (92 PROSE)
  · the sync merge keeps territories added on two devices

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4400-check.py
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


SEED = """async (who) => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(who === 'dm' ? App.dmRosterEntry().name : App.nonDmRoster()[0].name);
  Store.saveCloud = async () => true;
  state.locations = [{ id: 'l1', name: 'Tidewater Rock', kind: 'Island' }];
  state.npcs = [{ id: 'n1', name: 'Mama Dung', status: 'Alive', location: 'Tidewater Rock' }];
  state.orgs = [{ id: 'o1', name: 'Rock Guild' }];
  state.maps = [{ id: 'm1', name: 'Test chart', chartType: 'world', imageUrl: 'assets/img/shackles-map-seed.webp',
                  pins: [{ id: 'p1', label: 'Tidewater Rock', x: 0.3, y: 0.3, kind: 'port' }] }];
  state.territories = []; state.factionColours = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('codex'); }"""

AREAS = """() => Object.fromEntries((state.territories || []).map(t => [t.name, TerritoryGeometry.area(TerritoryGeometry.of(t))]))"""


def tap_map(pg, points):
    box = pg.locator("#mpMap").bounding_box()
    for fx, fy in points:
        pg.mouse.click(box["x"] + box["width"] * fx, box["y"] + box["height"] * fy)
        pg.wait_for_timeout(150)


def draw(pg, name, points, overlap=None, confirm=False):
    pg.locator("#mpDraw").click()
    pg.wait_for_timeout(200)
    tap_map(pg, points)
    pg.locator("#mpFinish").click()
    pg.wait_for_timeout(300)
    pg.locator("#mpName").fill(name)
    if overlap:
        pg.locator("#mpOverlap").select_option(overlap)
    pg.locator("#mpSave").click()
    pg.wait_for_timeout(400)
    if confirm:
        pg.locator("#mpSave").click()
        pg.wait_for_timeout(400)


def open_viewer(pg):
    # v44.1: there is one chart viewer; MapEditor.open lands in it (no
    # Territories button on an old bar any more).
    pg.evaluate("() => MapEditor.open('m1')")
    pg.wait_for_function("() => !!MapPreview.map", timeout=15000)
    pg.wait_for_timeout(500)
    pg.evaluate("() => MapPreview.fitView(true)")  # since v44.29 a chart opens fitted; these taps are for one that fills the screen
    pg.wait_for_timeout(300)
    return pg.locator("#mpShell").count() == 1


def boot(pg, who):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(800)
    pg.evaluate(SEED, who)
    pg.wait_for_timeout(600)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.dismiss())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
        boot(pg, "dm")

        check("opening a chart opens the territory-capable viewer", open_viewer(pg))
        check("it opens on the same chart", pg.evaluate("() => MapPreview.chart?.id === 'm1'"))

        pg.evaluate("() => MapPreview.setEditing(true, 'borders')")
        pg.wait_for_timeout(200)
        draw(pg, "West", [(0.2, 0.3), (0.5, 0.3), (0.5, 0.6), (0.2, 0.6)])
        saved = pg.evaluate("""() => ({ n: state.territories.length, t: state.territories[0], events: 'territoryEvents' in state,
          label: UndoHistory.peekLabel(), toast: document.getElementById('toast').textContent })""")
        t = saved["t"] or {}
        digits = max((len(str(v).split(".")[-1]) for poly in t.get("geometry", []) for ring in poly for pt in ring for v in pt), default=0)
        check("a drawn border is campaign data", saved["n"] == 1 and t.get("name") == "West" and t.get("chartId") == "m1", json.dumps(saved)[:200])
        check("coordinates are rounded to 5 places", 0 < digits <= 5, str(digits))
        check("no history is kept (v49.2)", saved["events"] is False)
        check("the change is on the app's Undo stack", saved["label"].startswith("Borders: "), saved["label"])
        check("the toast offers Undo", "Undo" in saved["toast"], saved["toast"])
        a0 = pg.evaluate(AREAS).get("West", 0)

        draw(pg, "East", [(0.35, 0.3), (0.7, 0.3), (0.7, 0.6), (0.35, 0.6)], overlap="cut")
        check("an overlapping cut asks for review first",
              pg.locator("#mpReview").count() == 1 and pg.evaluate("() => state.territories.length") == 1)
        pg.locator("#mpSave").click()
        pg.wait_for_timeout(500)
        areas = pg.evaluate(AREAS)
        check("confirming trims the earlier border", set(areas) == {"West", "East"} and 0 < areas["West"] < a0 - 1e-6, json.dumps(areas))

        check("the map's Undo is enabled for a border change", pg.locator("#mpUndo").is_enabled())
        pg.locator("#mpUndo").click()
        pg.wait_for_timeout(600)
        areas = pg.evaluate(AREAS)
        check("one Undo reverts the cut and the new border together",
              set(areas) == {"West"} and abs(areas["West"] - a0) < 1e-9, json.dumps(areas))
        check("the map repaints after Undo", pg.locator("#mpMap path.leaflet-interactive").count() >= 1
              and pg.evaluate("() => MapPreview.items.length") == 1)

        # Another device saves a border while this one is open.
        pg.evaluate("""() => { state.territories.push({ id: 'remote', chartId: 'm1', levelId: 'm1', name: 'Remote', status: 'Independent',
          ruler: '', controller: '', notes: '', secret: false, geometry: [[[[0.8, 0.8], [0.9, 0.8], [0.9, 0.9]]]] }); Render.all(); }""")
        pg.wait_for_timeout(300)
        check("a remote border appears without reopening", pg.evaluate("() => MapPreview.items.some(t => t.id === 'remote')"))
        draw(pg, "North", [(0.2, 0.1), (0.3, 0.1), (0.3, 0.2)], overlap="keep")
        names = sorted(pg.evaluate("() => state.territories.map(t => t.name)"))
        check("saving keeps the other device's border", names == ["North", "Remote", "West"], str(names))

        # Record sheet section.
        pg.evaluate("""async () => { const w = state.territories.find(t => t.name === 'West'); w.ruler = 'npc:n1'; w.notes = 'Mama Dung keeps it.';
          await Actions.commit('Test ruler'); MapPreview.setEditing(false); MapPreview.close(false); }""")
        pg.wait_for_timeout(300)
        pg.evaluate("() => App.openNpc('n1')")
        pg.wait_for_timeout(600)
        order = pg.evaluate("""() => { const s = document.querySelector('#modal .mp-territories-section'); if (!s) return null;
          const c = document.querySelector('#modal .codex-connections-wrap'), a = document.querySelector('#modal .rs-actions');
          const before = n => n ? !!(s.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) : true;
          return { text: s.textContent.replace(/\\s+/g, ' ').trim(), aboveConn: before(c), aboveActions: before(a) }; }""")
        check("NPC sheet lists the territory it rules", bool(order) and "1 territory" in order["text"] and "1 ruled" in order["text"], json.dumps(order))
        check("the section sits above Connections and the actions", bool(order) and order["aboveConn"] and order["aboveActions"])
        if order:
            pg.locator("#modal .mp-territory-row").click()
            pg.wait_for_timeout(400)
            check("the row opens the territory directory", "West" in pg.locator("#mpDirectoryResults").inner_text())
        pg.evaluate("() => Modal.close()")

        r = pg.evaluate("""() => { const n = state.npcs[0]; n.name = 'Mama Gold'; App.codexRenameCascade('npc', n, 'Mama Dung', 'Mama Gold');
          return state.territories.find(t => t.name === 'West').notes; }""")
        check("a rename reaches territory notes", r == "Mama Gold keeps it.", r)

        merged = pg.evaluate("""() => { const base = { territories: [{ id: 'a', name: 'A' }] };
          const local = { territories: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] };
          const remote = { territories: [{ id: 'a', name: 'A' }, { id: 'c', name: 'C' }] };
          return Store.mergeStates(base, local, remote).territories.map(t => t.id).sort(); }""")
        check("sync merge keeps borders added on two devices", merged == ["a", "b", "c"], str(merged))

        # A player: can draw, cannot hide, never sees or cuts a DM-only border.
        boot(pg, "player")
        pg.evaluate("""async () => { state.territories = [{ id: 'dm', chartId: 'm1', levelId: 'm1', name: 'Hidden cove', status: 'Unknown',
          ruler: '', controller: '', notes: '', secret: true, geometry: [[[[0.2, 0.3], [0.5, 0.3], [0.5, 0.6], [0.2, 0.6]]]] }];
          await Actions.commit('Test secret'); }""")
        hidden_area = pg.evaluate(AREAS)["Hidden cove"]
        check("player opens the viewer", open_viewer(pg))
        check("player does not see a DM-only border", pg.evaluate("() => MapPreview.currentItems().length") == 0
              and "Hidden cove" not in pg.locator("#mpShell").inner_text())
        pg.evaluate("() => MapPreview.setEditing(true, 'borders')")
        pg.wait_for_timeout(200)
        pg.locator("#mpDraw").click()
        pg.wait_for_timeout(200)
        tap_map(pg, [(0.35, 0.3), (0.7, 0.3), (0.7, 0.6), (0.35, 0.6)])
        pg.locator("#mpFinish").click()
        pg.wait_for_timeout(300)
        check("player cannot mark a border DM only", not pg.locator("#mpSecret").is_visible())
        pg.locator("#mpName").fill("Player land")
        pg.locator("#mpOverlap").select_option("cut")
        pg.locator("#mpSave").click()
        pg.wait_for_timeout(500)
        if pg.locator("#mpReview").count():
            pg.locator("#mpSave").click()
            pg.wait_for_timeout(400)
        areas = pg.evaluate(AREAS)
        check("player can draw a border", "Player land" in areas, json.dumps(areas))
        check("player's cut leaves the DM-only border whole", abs(areas.get("Hidden cove", 0) - hidden_area) < 1e-9, json.dumps(areas))

        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
