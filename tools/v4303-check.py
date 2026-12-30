#!/usr/bin/env python3
"""
tools/v4303-check.py — v43.3 (map Phase 0).

The territory prototype is ported in with no visible change:
  · Leaflet 1.9.4, Geoman free 2.20.2 and polygon-clipping 0.15.7 load from
    assets/vendor, byte-identical to the sha256 in each PROVENANCE.json, and
    no Geoman Pro build is present
  · 93–96 load with no page errors and every layer of MapPreview is in place
  · nothing new is visible: no floating Territories button, no viewer shell,
    no Territories section on a record sheet (even with a draft border on
    this device), and the old chart viewer still opens
  · opening the viewer programmatically mounts Leaflet on a seeded chart and
    leaves campaign state untouched (no demo faction)
  · (v44.0 retarget: borders are now read from state.territories, and the
    record-sheet section is v4400's to assert)
  · drawing with real taps saves a border; a second, overlapping border
    with "cut" asks for review first, then trims the first one
  · TerritoryGeometry.plan / valid and the label collision picker behave
  · selects inside the viewer are left native (78 skips .mp-shell)

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4303-check.py
"""
import hashlib
import json
import os
import sys

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
  state.locations = [{ id: 'l1', name: 'Tidewater Rock', kind: 'Island' }];
  state.npcs = [{ id: 'n1', name: 'Mama Dung', status: 'Alive', location: 'Tidewater Rock' }];
  state.orgs = [{ id: 'o1', name: 'Rock Guild' }];
  state.maps = [{ id: 'm1', name: 'Test chart', chartType: 'world', imageUrl: 'assets/img/shackles-map-seed.webp',
                  pins: [{ id: 'p1', label: 'Tidewater Rock', x: 0.3, y: 0.3, kind: 'port' }] }];
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('codex'); }"""


def vendor_hashes():
    bad = []
    for lib in ("leaflet", "geoman", "polygon-clipping"):
        prov = json.load(open(os.path.join(ROOT, "assets/vendor", lib, "PROVENANCE.json")))
        for f in prov["files"]:
            data = open(os.path.join(ROOT, "assets/vendor", lib, f["file"]), "rb").read()
            if hashlib.sha256(data).hexdigest() != f["sha256"]:
                bad.append(f"{lib}/{f['file']}")
    return bad


def tap_map(pg, points):
    box = pg.locator("#mpMap").bounding_box()
    for fx, fy in points:
        pg.mouse.click(box["x"] + box["width"] * fx, box["y"] + box["height"] * fy)
        pg.wait_for_timeout(150)


def draw(pg, name, points, overlap=None):
    pg.locator("#mpDraw").click()
    pg.wait_for_timeout(200)
    tap_map(pg, points)
    pg.locator("#mpFinish").click()
    pg.wait_for_timeout(300)
    pg.locator("#mpName").fill(name)
    if overlap:
        pg.locator("#mpOverlap").select_option(overlap)
    pg.locator("#mpSave").click()
    pg.wait_for_timeout(300)


# v44.0 moved borders from a per-device draft into state.territories; read them there.
STORED = """() => (state.territories || []).map(t => ({ name: t.name, area: TerritoryGeometry.area(TerritoryGeometry.of(t)) }))"""


def main():
    bad = vendor_hashes()
    check("vendor files match their PROVENANCE sha256", not bad, ", ".join(bad))
    gm = open(os.path.join(ROOT, "assets/vendor/geoman/leaflet-geoman.min.js"), encoding="utf-8").read()
    check("Geoman is the free build", "geoman-io/leaflet-geoman-pro" not in gm and "leaflet-geoman-free" in json.dumps(
        json.load(open(os.path.join(ROOT, "assets/vendor/geoman/PROVENANCE.json")))))

    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.dismiss())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.wait_for_timeout(800)

        libs = pg.evaluate("""() => ({ leaflet: window.L && L.version, pm: !!(window.L && L.PM && L.Map.prototype.options),
          clip: typeof polygonClipping?.union === 'function' && typeof polygonClipping?.difference === 'function',
          geom: typeof TerritoryGeometry?.plan === 'function',
          layers: ['labelChoices', 'legend', 'planImport', 'paintTerritories', 'openTerritoryDirectory', 'fullView', 'refreshPinLabels']
            .filter(k => typeof MapPreview?.[k] !== 'function'),
          demo: typeof MapPreview?.demo })""")
        check("Leaflet 1.9.4 loaded", libs["leaflet"] == "1.9.4", str(libs["leaflet"]))
        check("Geoman loaded", libs["pm"])
        check("polygon-clipping loaded", libs["clip"])
        check("TerritoryGeometry loaded", libs["geom"])
        check("viewer layers 94/95/96 all applied", not libs["layers"], ", ".join(libs["layers"]))
        check("sample-border demo removed", libs["demo"] == "undefined", libs["demo"])

        pg.evaluate(SEED)
        pg.wait_for_timeout(600)
        check("no floating Territories button", pg.locator(".mp-launch").count() == 0
              and not pg.evaluate("() => [...document.querySelectorAll('button')].some(b => b.offsetParent && b.textContent.trim() === 'Territories')"))
        check("no viewer shell on load", pg.locator("#mpShell").count() == 0)

        # A draft border on this device must not reach a record sheet yet.
        pg.evaluate("""() => localStorage.setItem('shackles-territories-draft:' + Campaign.localKey('territories'), JSON.stringify([
          { id: 'x', chartId: 'm1', levelId: 'm1', name: 'Guild waters', ruler: 'npc:n1', controller: '', status: 'Independent',
            vertices: [[.1, .1], [.2, .1], [.2, .2]] }]))""")
        pg.evaluate("() => App.openNpc('n1')")
        pg.wait_for_timeout(500)
        check("NPC sheet has no Territories section", pg.locator("#modal .record-sheet").count() == 1
              and pg.locator(".mp-codex-territories").count() == 0)
        pg.evaluate("() => { Modal.close(); localStorage.removeItem('shackles-territories-draft:' + Campaign.localKey('territories')); }")
        pg.wait_for_timeout(300)

        # v44.1: MapEditor.open lands in the one chart viewer (98-map-chart.js).
        pg.evaluate("() => MapEditor.open('m1')")
        pg.wait_for_timeout(800)
        check("opening a chart still works", pg.evaluate("() => MapPreview.chart?.id === 'm1' && !!document.getElementById('mpShell')"), f"errors: {errors[:2]}")
        pg.evaluate("() => { MapPreview.close(false); Modal.close?.(); }")
        pg.wait_for_timeout(300)

        # The old viewer normalises the chart (levels, primaryLevelId); snapshot after it.
        before = pg.evaluate("() => JSON.stringify({ orgs: state.orgs, maps: state.maps, t: state.territories })")
        shape_before = pg.evaluate("() => JSON.stringify({ orgs: state.orgs.map(o => [o.id, o.name]), maps: state.maps.map(m => [m.id, m.name, (m.pins || []).map(p => [p.id, p.label, p.x, p.y])]) })")
        # Programmatic only.
        pg.evaluate("() => MapPreview.open('m1')")
        pg.wait_for_function("() => !!MapPreview.map", timeout=15000)
        pg.wait_for_timeout(600)
        pg.evaluate("() => MapPreview.fitView(true)")  # since v44.29 a chart opens fitted; these taps are for one that fills the screen
        pg.wait_for_timeout(300)
        mounted = pg.evaluate("""() => ({ leaflet: !!document.querySelector('#mpMap.leaflet-container'),
          overlay: !!document.querySelector('#mpMap img.leaflet-image-layer'), w: MapPreview.w, h: MapPreview.h,
          pins: document.querySelectorAll('#mpMap .mp-feature').length,
          native: [...document.querySelectorAll('#mpShell select')].every(s => !s.tomselect) })""")
        check("viewer mounts Leaflet with the chart image", mounted["leaflet"] and mounted["overlay"] and mounted["w"] > 0,
              json.dumps(mounted))
        check("chart markers drawn in the viewer", mounted["pins"] == 1, str(mounted["pins"]))
        after = pg.evaluate("() => JSON.stringify({ orgs: state.orgs, maps: state.maps, t: state.territories })")
        check("opening the viewer leaves campaign state untouched", before == after)

        pg.evaluate("() => MapPreview.setEditing(true, 'borders')")
        pg.wait_for_timeout(200)
        draw(pg, "West", [(0.2, 0.3), (0.5, 0.3), (0.5, 0.6), (0.2, 0.6)])
        rows = pg.evaluate(STORED) or []
        check("a drawn border saves", len(rows) == 1 and rows[0]["name"] == "West" and rows[0]["area"] > 0, json.dumps(rows))
        check("a saved border is painted", pg.locator("#mpMap path.leaflet-interactive").count() >= 1)
        a0 = rows[0]["area"] if rows else 0

        draw(pg, "East", [(0.35, 0.3), (0.7, 0.3), (0.7, 0.6), (0.35, 0.6)], overlap="cut")
        review = pg.locator("#mpReview").count() == 1 and "West" in pg.locator("#mpReview").inner_text()
        unchanged = pg.evaluate(STORED) or []
        check("an overlapping cut asks for review first", review and len(unchanged) == 1)
        pg.locator("#mpSave").click()
        pg.wait_for_timeout(400)
        rows = {r["name"]: r["area"] for r in (pg.evaluate(STORED) or [])}
        check("confirming trims the earlier border", set(rows) == {"West", "East"} and 0 < rows["West"] < a0 - 1e-6,
              json.dumps(rows))

        pg.locator("#mpUndo").click()
        pg.wait_for_timeout(300)
        rows = {r["name"]: r["area"] for r in (pg.evaluate(STORED) or [])}
        check("one Undo restores the earlier border", set(rows) == {"West"} and abs(rows["West"] - a0) < 1e-9, json.dumps(rows))

        pg.evaluate("() => MapPreview.setEditing(false)")
        pg.wait_for_timeout(200)
        pg.evaluate("() => MapPreview.close()")
        pg.wait_for_timeout(300)
        check("closing removes the shell and restores scrolling",
              pg.locator("#mpShell").count() == 0 and pg.evaluate("() => document.body.style.overflow") != "hidden")
        # Since v44.0 drawing commits (and every commit normalises records), so
        # compare what drawing could wrongly add: factions, charts, markers.
        shape = "() => JSON.stringify({ orgs: state.orgs.map(o => [o.id, o.name]), maps: state.maps.map(m => [m.id, m.name, (m.pins || []).map(p => [p.id, p.label, p.x, p.y])]) })"
        check("drawing adds no factions, charts or markers", pg.evaluate(shape) == shape_before)

        geo = pg.evaluate("""() => { const sq = (x0, y0, x1, y1) => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]];
          const a = { id: 'a', chartId: 'c', levelId: 'c', name: 'A', geometry: sq(0, 0, .5, .5) };
          const b = { id: 'b', chartId: 'c', levelId: 'c', name: 'B', geometry: sq(.25, 0, .75, .5) };
          const c = { id: 'c', chartId: 'c', levelId: 'c', name: 'C', geometry: sq(0, 0, 1, 1) };
          const other = { ...a, id: 'o', levelId: 'other' };
          const p1 = TerritoryGeometry.plan([a, other], b, ['a', 'o']);
          const p2 = TerritoryGeometry.plan([a], c, ['a']);
          const p3 = TerritoryGeometry.plan([a], b, []);
          return { trimmed: TerritoryGeometry.area(TerritoryGeometry.of(p1.rows.find(r => r.id === 'a'))),
            otherLevel: !!p1.rows.find(r => r.id === 'o') && p1.changed.length === 1,
            absorbed: p2.changed[0]?.removed === true && !p2.rows.some(r => r.id === 'a'),
            ineligible: p3.changed.length === 0,
            valid: TerritoryGeometry.valid(sq(0, 0, .5, .5)), outside: TerritoryGeometry.valid(sq(0, 0, 1.5, .5)),
            empty: TerritoryGeometry.valid([]) }; }""")
        check("plan trims the overlap", abs(geo["trimmed"] - 0.125) < 1e-9, str(geo["trimmed"]))
        check("plan leaves another level alone", geo["otherLevel"])
        check("plan removes a fully covered border", geo["absorbed"])
        check("plan skips borders that are not eligible", geo["ineligible"])
        check("valid accepts in-chart and rejects outside/empty", geo["valid"] and not geo["outside"] and not geo["empty"])

        labels = pg.evaluate("""() => { const r = (l, t) => ({ left: l, right: l + 50, top: t, bottom: t + 20 });
          const c = [{ id: 'a', priority: 0, minZoom: 0, rect: r(0, 0), inView: true },
                     { id: 'b', priority: 1, minZoom: 0, rect: r(10, 5), inView: true, selected: true },
                     { id: 'c', priority: 2, minZoom: 1, rect: r(200, 0), inView: true },
                     { id: 'd', priority: 2, minZoom: 0, rect: r(300, 0), inView: false }];
          return [...MapPreview.labelChoices(c, 0)].sort(); }""")
        check("label picker: selected wins a collision, zoom and view respected", labels == ["b"], str(labels))

        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
