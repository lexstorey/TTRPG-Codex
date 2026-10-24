#!/usr/bin/env python3
"""
tools/v4403-check.py — v44.3 (the old chart viewer retired; hardening).

Retired:
  · 10b keeps the chart model, marker taxonomy, location views, _dropAt and
    the save debounce; the old viewer's drawing, zoom, pan and declutter code
    is gone, and #mapEditor is never drawn into
  · the prototype's per-device storage, toolbar and panel code is gone from
    94–96, and its toolbar CSS from 53
  · what other files still call works: kindMeta, kindsForMap, openPinInfo
Hardened:
  · drawing works without crypto.randomUUID and editing without
    structuredClone (older phones)
  · panning is limited to the chart and a margin
  · reduced motion turns Leaflet's animations off
  · arrow keys nudge a focused marker while editing; a burst is one Undo
  · Escape steps out one layer (callout, record) and leaves the chart open
  · closing the chart returns focus to whatever opened it
  · colliding labels follow the device's marker order
  · a chart that stops being shared closes for that player
  · the Codex lookup is built once per repaint

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4403-check.py
"""
import json
import os
import re
import sys

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def read(rel):
    return open(os.path.join(ROOT, rel), encoding="utf-8").read()


SEED = """async (who) => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(who === 'player' ? App.nonDmRoster()[0].name : App.dmRosterEntry().name);
  Store.saveCloud = async () => true;
  state.locations = [{ id: 'l1', name: 'Port Peril', kind: 'Settlement' }];
  state.maps = [{ id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: 'assets/img/shackles-map-seed.webp',
     pins: [{ id: 'p1', label: 'Port Peril', x: 0.42, y: 0.42, kind: 'port' }, { id: 'p4', label: 'Wreck', x: 0.43, y: 0.42, kind: 'danger' }] }];
  const sq = (x0, y0, x1, y1) => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]];
  state.territories = [{ id: 't1', chartId: 'm1', levelId: 'm1', name: 'Pirate waters', status: 'Independent', ruler: '', controller: '', notes: '', secret: false, geometry: sq(.32, .32, .52, .52) }];
  state.territoryEvents = []; state.factionColours = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('codex'); }"""


def boot(pg, who="dm"):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(700)
    pg.evaluate(SEED, who)
    pg.wait_for_timeout(400)


def open_chart(pg):
    pg.evaluate("() => MapEditor.open('m1')")
    pg.wait_for_function("() => !!MapPreview.map", timeout=15000)
    pg.wait_for_timeout(600)
    # v44.29 opens on Fit the chart; these taps were placed on the filled view
    pg.evaluate("() => MapPreview.fitView(true)")
    pg.wait_for_timeout(500)


def main():
    # --- source-level: what was retired ---------------------------------------
    ed = read("assets/js/10b-map-editor.js")
    check("10b is the data and dialog core, not a viewer", len(ed.splitlines()) < 250 and "declutterLabels" not in ed and "_bindPinKeys" not in ed
          and "zoomAt(" not in ed and "listPanel(" not in ed, f"{len(ed.splitlines())} lines")
    engine = "".join(read(f"assets/js/{f}.js") for f in ("94-map-viewer", "95-map-territories", "96-map-labels"))
    leftovers = [w for w in ("localStorage", "shackles-territories-draft", "shackles-map-preview", "mp-tools", "mpMode", "mpLegend", "mpPinFilters", "mp-launch") if w in engine]
    check("the prototype's storage, toolbar and panel code is gone", not leftovers, ", ".join(leftovers))
    css = read("assets/css/53-map-viewer.css")
    css_left = [w for w in (".mp-shell", ".mp-tools", ".mp-bar", ".mp-panel", ".mp-legend", ".mp-more") if re.search(re.escape(w) + r"\b", css)]
    check("53 keeps only live rules", not css_left and ".mp-feature-label" in css and ".mp-territory-directory" in css, ", ".join(css_left))
    check("no randomUUID or structuredClone without a fallback", not re.search(r"crypto\.randomUUID\(\)", engine) and "structuredClone(" not in engine)

    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.accept())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg)

        api = pg.evaluate("""() => ({ gone: ['fitView', 'declutterLabels', 'zoomAt', 'listPanel', '_bind', 'applyTransform'].filter(k => typeof MapEditor[k] !== 'undefined'),
          kind: MapEditor.kindMeta('port').label, kinds: MapEditor.kindsForMap({ chartType: 'world' }).join(','), key: typeof MapPreview.key })""")
        check("the old viewer's methods are gone", not api["gone"], ", ".join(api["gone"]))
        check("the kept API answers: marker kinds", api["kind"] == "Settlement" and api["kinds"].startswith("poi,port,region"), json.dumps(api))
        check("the prototype's storage key is gone", api["key"] == "undefined")

        # Focus returns to the opener.
        pg.evaluate("() => { App.go('maps'); App.switchMapsSegment('charts'); }")
        pg.wait_for_timeout(400)
        pg.locator("#screen-maps .map-card-open").first.click()
        pg.wait_for_function("() => !!MapPreview.map", timeout=15000)
        pg.wait_for_timeout(500)
        opened = pg.evaluate("() => ({ focus: document.activeElement?.id, drawn: document.getElementById('mapEditor').innerHTML.trim().length })")
        check("opening focuses the chart's back button", opened["focus"] == "mpClose", json.dumps(opened))
        check("#mapEditor is never drawn into", opened["drawn"] == 0)
        pg.locator("#mpClose").click()
        pg.wait_for_timeout(400)
        check("closing returns focus to the chart card", pg.evaluate("() => !!document.activeElement?.closest('.map-card')"))

        open_chart(pg)
        info = pg.evaluate("() => { MapEditor.openPinInfo('p1'); return document.getElementById('modalTitle')?.textContent || ''; }")
        pg.wait_for_timeout(300)
        check("the kept API answers: openPinInfo opens the place", "Port Peril" in info, info)
        pg.evaluate("() => Modal.close()")
        pg.wait_for_timeout(200)

        bounds = pg.evaluate("""() => { const mb = MapPreview.map.options.maxBounds; if (!mb) return null; const c = L.latLngBounds([[0, 0], [MapPreview.h, MapPreview.w]]);
          return { contains: mb.contains(c), larger: mb.getNorth() > c.getNorth() && mb.getSouth() < c.getSouth() }; }""")
        check("panning is limited to the chart and a margin", bool(bounds) and bounds["contains"] and bounds["larger"], json.dumps(bounds))

        # Label priority follows the device's marker order.
        pr = pg.evaluate("""() => { const before = App.getMarkerOrder(); App.setMarkerOrder(['danger', ...before.filter(k => k !== 'danger')]); Render.all();
          const rows = Object.fromEntries(MapPreview.pinLabels.map(r => [r.id, r.priority])); App.setMarkerOrder(before); Render.all(); return rows; }""")
        check("colliding labels follow the device's marker order", pr.get("p4") == 0 and pr.get("p1", 0) > 0, json.dumps(pr))

        # Codex lookup cached per repaint.
        cache = pg.evaluate("() => { const a = MapPreview.refs(), b = MapPreview.refs(); Render.all(); const c = MapPreview.refs(); return { same: a === b, fresh: a !== c }; }")
        check("the Codex lookup is built once per repaint", cache == {"same": True, "fresh": True}, json.dumps(cache))

        # Escape.
        pg.evaluate("() => MapPreview.showCallout(state.maps[0].pins[0])")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(150)
        hid = pg.evaluate("() => document.getElementById('mpCallout').hidden")
        pg.evaluate("() => MapPreview.inspect('t1')")
        pg.wait_for_timeout(200)
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(150)
        esc = pg.evaluate("() => ({ view: MapPreview.view.kind, open: !!document.getElementById('mpShell') })")
        check("Escape steps out a layer and leaves the chart open", hid and esc == {"view": "tab", "open": True}, json.dumps([hid, esc]))

        # Arrow keys nudge a marker while editing.
        pg.evaluate("() => MapPreview.setEditing(true, 'markers')")
        pg.wait_for_timeout(300)
        x0 = pg.evaluate("() => state.maps[0].pins[0].x")
        pg.evaluate("() => MapPreview.pinLabels.find(r => r.id === 'p1').marker.getElement().focus()")
        for _ in range(3):
            pg.keyboard.press("ArrowRight")
        pg.wait_for_timeout(900)
        nudged = pg.evaluate("() => ({ x: state.maps[0].pins[0].x, label: UndoHistory.peekLabel() })")
        check("arrow keys nudge a focused marker", abs(nudged["x"] - (x0 + 0.012)) < 1e-9 and nudged["label"] == "Moved map marker", json.dumps([x0, nudged]))
        pg.evaluate("() => Actions.undoLast()")
        pg.wait_for_timeout(400)
        check("a burst of nudges is one Undo", abs(pg.evaluate("() => state.maps[0].pins[0].x") - x0) < 1e-9)
        pg.evaluate("() => MapPreview.setEditing(false)")

        # Older phones: no randomUUID, no structuredClone.
        pg.evaluate("() => { Object.defineProperty(Crypto.prototype, 'randomUUID', { value: undefined, configurable: true }); window.structuredClone = undefined; }")
        pg.evaluate("() => MapPreview.setEditing(true, 'borders')")
        pg.wait_for_timeout(200)
        pg.locator("#mpDraw").click()
        pg.wait_for_timeout(200)
        box = pg.locator("#mpMap").bounding_box()
        for fx, fy in ((.15, .2), (.35, .2), (.35, .35)):
            pg.mouse.click(box["x"] + box["width"] * fx, box["y"] + box["height"] * fy)
            pg.wait_for_timeout(150)
        pg.locator("#mpFinish").click()
        pg.wait_for_timeout(300)
        pg.locator("#mpName").fill("Old phone cove")
        pg.locator("#mpOverlap").select_option("keep")
        pg.locator("#mpSave").click()
        pg.wait_for_timeout(500)
        made = pg.evaluate("() => state.territories.find(t => t.name === 'Old phone cove')?.id || ''")
        check("drawing works without crypto.randomUUID", bool(made), made)
        pg.evaluate("() => MapPreview.edit(state.territories.find(t => t.id === 't1'))")
        pg.wait_for_timeout(300)
        check("editing works without structuredClone", pg.evaluate("() => MapPreview.draft?.id === 't1' && MapPreview.draft !== state.territories.find(t => t.id === 't1')"))
        pg.evaluate("() => { MapPreview.cancel(false); MapPreview.setEditing(false); MapPreview.close(false); }")

        # A chart that stops being shared closes for a player.
        boot(pg, "player")
        open_chart(pg)
        pg.evaluate("() => { state.maps[0].secret = true; state.maps[0].secretKnownBy = []; Render.all(); }")
        pg.wait_for_timeout(400)
        check("a chart no longer shared closes for that player", pg.locator("#mpShell").count() == 0 and "no longer shared" in pg.evaluate("() => document.getElementById('toast').textContent"))

        check("no JS errors", not errors, "; ".join(errors[:3]))

        # Reduced motion.
        ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        pg2 = ctx.new_page()
        pg2.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg2)
        open_chart(pg2)
        anim = pg2.evaluate("() => ({ zoom: MapPreview.map._zoomAnimated, fade: MapPreview.map.options.fadeAnimation })")
        check("reduced motion turns Leaflet's animations off", anim == {"zoom": False, "fade": False}, json.dumps(anim))
        check("no JS errors with reduced motion", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
