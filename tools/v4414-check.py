#!/usr/bin/env python3
"""
tools/v4414-check.py — v44.14 (Alex's chart list, 2026-10-24).

  1  a chart with territories has a show/hide switch in the bar, left of ⋯;
     a chart without them (and a bastion plan) has none; the switch, the
     Layers chip and the quick views stay in step
  2  a red party marker: the flag in the bar starts moving it, a tap on the
     chart puts it down (saved on the chart, one change), dragging moves it,
     it looks nothing like a marker, ⋯ can go to or remove it, and Back or
     Escape stops moving it
  3  the DM (and dev) can clear a chart's territory history, after a
     confirm; other charts' history and the borders stay; players can't

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4414-check.py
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


SEED = """async (who) => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(who === 'player' ? App.nonDmRoster()[0].name : App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  const img = 'assets/img/shackles-map-seed.webp';
  state.maps = [
   { id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: img, pins: [{ id: 'p1', label: 'Quent', x: .5, y: .5, kind: 'port' }] },
   { id: 'm2', name: 'Port Peril', chartType: 'place', imageUrl: img, pins: [{ id: 'q1', label: 'Harbour', x: .5, y: .5, kind: 'port' }] },
   { id: 'm3', name: 'Fort Hazard', chartType: 'bastion', bastionId: 'b1', imageUrl: img, pins: [{ id: 'f1', label: 'Gate', x: .5, y: .5, kind: 'defence' }] }];
  const sq = (x, y, s) => [[[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]]];
  state.territories = [{ id: 't1', chartId: 'm1', levelId: 'main', name: 'Free Coast', status: 'Independent', geometry: sq(.1, .1, .2), vertices: sq(.1, .1, .2)[0][0] }];
  state.territoryEvents = [
    { id: 'e1', chartId: 'm1', levelId: 'main', type: 'created', name: 'Free Coast', day: 3, next: { secret: false } },
    { id: 'e2', chartId: 'm1', levelId: 'main', type: 'boundary', name: 'Free Coast', day: 4, next: { secret: false } },
    { id: 'e3', chartId: 'm2', levelId: 'main', type: 'created', name: 'Docks', day: 5, next: { secret: false } }];
  state.factionColours = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('maps'); }"""


def boot(pg, who="dm"):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof MapPreview !== 'undefined'", timeout=20000)
    pg.wait_for_timeout(600)
    pg.evaluate(SEED, who)
    pg.wait_for_timeout(400)


def open_chart(pg, mid):
    pg.evaluate(f"() => MapEditor.open('{mid}')")
    pg.wait_for_function(f"() => MapPreview.chart?.id === '{mid}' && !!MapPreview.map", timeout=15000)
    pg.wait_for_timeout(700)
    # v44.29 opens on Fit the chart; these taps were placed on the filled view
    pg.evaluate("() => MapPreview.fitView(true)")
    pg.wait_for_timeout(500)


def bar(pg):
    return pg.evaluate("() => [...document.querySelectorAll('#mpBar button')].map(b => b.id)")


def tap_chart(pg, fx, fy):
    pg.evaluate(f"() => MapPreview.map.setView(L.latLng(MapPreview.toLeaflet({fx}, {fy}, MapPreview.w, MapPreview.h)), MapPreview.map.getZoom(), {{ animate: false }})")
    pg.wait_for_timeout(300)
    pt = pg.evaluate(f"() => {{ const P = MapPreview, ll = L.latLng(P.toLeaflet({fx}, {fy}, P.w, P.h)), p = P.map.latLngToContainerPoint(ll), r = P.map.getContainer().getBoundingClientRect(); return {{ x: r.left + p.x, y: r.top + p.y }}; }}")
    pg.mouse.click(pt["x"], pt["y"])
    pg.wait_for_timeout(500)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        boot(pg)

        # 1 — territories switch (borders take the chart's own level id, which opening sets)
        open_chart(pg, "m1")
        pg.evaluate("async () => { const lv = MapPreview.levelId; state.territories.forEach(t => t.levelId = lv); state.territoryEvents.forEach(e => e.levelId = e.chartId === 'm1' ? lv : e.levelId); await Actions.commit('Test levels'); MapPreview.read(); MapPreview.refresh(); }")
        pg.wait_for_timeout(600)
        ids = bar(pg)
        check("1 a chart with territories has the switch, left of ⋯", "mpBordersToggle" in ids and ids.index("mpBordersToggle") == ids.index("mpMore") - 1, str(ids))
        paths = "() => document.querySelectorAll('#mpShell .leaflet-overlay-pane path').length"
        before = pg.evaluate(paths)
        pg.click("#mpBordersToggle")
        pg.wait_for_timeout(300)
        check("1 tapping it hides the territories", pg.evaluate(paths) < before and pg.get_attribute("#mpBordersToggle", "aria-pressed") == "false", f"{before} → {pg.evaluate(paths)}")
        pg.click("#mpTab-layers")
        pg.wait_for_timeout(300)
        check("1 the Layers chip agrees", pg.get_attribute('#mpPanel [data-layer="territories"]', "aria-pressed") == "false")
        pg.click('#mpPanel [data-layer="territories"]')
        pg.wait_for_timeout(300)
        check("1 the Layers chip turns the switch back on", pg.get_attribute("#mpBordersToggle", "aria-pressed") == "true" and pg.evaluate(paths) == before)
        pg.click('#mpPanel [data-view="places"]')
        pg.wait_for_timeout(300)
        check("1 a quick view keeps the switch in step", pg.get_attribute("#mpBordersToggle", "aria-pressed") == "false")
        pg.click("#mpBordersToggle")
        pg.wait_for_timeout(200)
        open_chart(pg, "m2")
        check("1 a chart with no territories has no switch", "mpBordersToggle" not in bar(pg) and "mpParty" in bar(pg), str(bar(pg)))
        pg.evaluate("() => MapEditor.open('m3')")
        pg.wait_for_function("() => MapPreview.chart?.id === 'm3'", timeout=15000)
        pg.wait_for_timeout(500)
        check("1 a bastion plan has no switch", "mpBordersToggle" not in bar(pg))

        # 2 — the party
        open_chart(pg, "m1")
        check("2 no party marker until one is placed", pg.locator(".mpc-party").count() == 0)
        pg.click("#mpParty")
        pg.wait_for_timeout(300)
        check("2 the flag starts moving the party", pg.get_attribute("#mpParty", "aria-pressed") == "true" and "Tap the chart where the party is" in pg.inner_text("#mpStatus"))
        tap_chart(pg, .6, .4)
        party = pg.evaluate("() => state.maps.find(m => m.id === 'm1').party")
        check("2 a tap puts the party down, saved on the chart", bool(party) and abs(party["x"] - .6) < .01 and abs(party["y"] - .4) < .01, str(party))
        check("2 it is one change, and moving stops", pg.evaluate("() => UndoHistory.peekLabel()") == "Moved the party" and pg.get_attribute("#mpParty", "aria-pressed") == "false")
        check("2 a tap did not drop a normal marker", pg.evaluate("() => state.maps.find(m => m.id === 'm1').pins.length") == 1)
        look = pg.evaluate("() => { const f = document.querySelector('.mpc-party-flag'), pin = document.querySelector('#mpShell .map-pin'); return { red: getComputedStyle(f).backgroundColor, label: document.querySelector('.mpc-party-label')?.textContent, pinBg: pin ? getComputedStyle(pin).backgroundColor : '' }; }")
        check("2 it is red, labelled, and unlike a marker", look["red"] == "rgb(179, 38, 30)" and look["label"] == "The party" and look["pinBg"] != look["red"], str(look))
        if OUT:
            pg.screenshot(path=os.path.join(OUT, "v4414-party.png"))
        # v44.15: when not moving, a tap on the party goes through to the marker beneath.
        pg.evaluate("async () => { const m = state.maps.find(x => x.id === 'm1'), q = m.pins[0]; m.party = { ...m.party, x: q.x, y: q.y }; await Actions.commit('Test party on Quent'); MapPreview.refresh(); }")
        pg.wait_for_timeout(600)
        pg.evaluate("() => MapPreview.map.setView(L.latLng(MapPreview.toLeaflet(.5, .5, MapPreview.w, MapPreview.h)), MapPreview.map.getZoom(), { animate: false })")
        pg.wait_for_timeout(300)
        fb = pg.locator(".mpc-party-flag").bounding_box()
        top = pg.evaluate(f"() => {{ const el = document.elementFromPoint({fb['x'] + fb['width'] / 2}, {fb['y'] + fb['height'] / 2}); return !!el?.closest('.mpc-party'); }}")
        check("2 the party ignores taps", top is False and "leaflet-interactive" not in (pg.get_attribute(".mpc-party-icon", "class") or ""))
        pg.mouse.click(fb["x"] + fb["width"] / 2, fb["y"] + fb["height"] / 2)
        pg.wait_for_timeout(500)
        check("2 a tap there reaches the marker beneath", pg.evaluate("() => !document.getElementById('mpCallout').hidden || MapPreview.view.kind === 'marker'"))
        pg.evaluate("() => MapPreview.hideCallout()")
        sz = pg.evaluate("() => { const f = document.querySelector('.mpc-party-flag').getBoundingClientRect(); return f.width; }")
        check("2 the party is marker-sized", sz <= 28, str(sz))
        check("2 on screen, no edge mark", pg.evaluate("() => document.getElementById('mpPartyEdge').hidden"))
        pg.evaluate("() => MapPreview.map.setView(L.latLng(MapPreview.toLeaflet(.05, .5, MapPreview.w, MapPreview.h)), MapPreview.map.getZoom() + 1, { animate: false })")
        pg.wait_for_timeout(300)
        edge = pg.evaluate("() => ({ hidden: document.getElementById('mpPartyEdge').hidden })")
        dims = pg.evaluate("() => { const e = document.getElementById('mpPartyEdge'), v = e.querySelector('.mpc-edge-v'), r = v.getBoundingClientRect(), m = document.getElementById('mpMap').getBoundingClientRect(); return { w: r.width, h: r.height, atRight: Math.round(m.right - r.right), pe: getComputedStyle(e).pointerEvents, anim: getComputedStyle(v).animationName, top: getComputedStyle(e.querySelector('.mpc-edge-h')).display }; }")
        check("2 off screen, a thin red sliver on the party's side", edge["hidden"] is False and dims["w"] <= 5 and 36 <= dims["h"] <= 44 and dims["anim"] == "mpc-party-edge-pulse" and abs(dims["atRight"]) <= 1, str(dims))
        check("2 the sliver is a hint, not a control", dims["pe"] == "none")
        check("2 straight off one side is one bar", dims["top"] == "none", str(dims))
        # a corner: off to the right and above by the same amount → an L, meeting at the corner
        pg.evaluate("() => { const P = MapPreview, s = P.map.getSize(), pt = P.map.latLngToContainerPoint(L.latLng(P.toLeaflet(.5, .5, P.w, P.h))); P.map.panBy([pt.x - s.x - 120, pt.y + 120], { animate: false }); }")
        pg.wait_for_timeout(300)
        corner = pg.evaluate("() => { const m = document.getElementById('mpMap').getBoundingClientRect(), h = document.querySelector('.mpc-edge-h').getBoundingClientRect(), v = document.querySelector('.mpc-edge-v').getBoundingClientRect(); return { h: [Math.round(h.width), Math.round(m.right - h.right), Math.round(h.top - m.top)], v: [Math.round(v.height), Math.round(m.right - v.right), Math.round(v.top - m.top)] }; }")
        check("2 in a corner it is an L that meets at the corner", corner["h"][0] >= 36 and corner["v"][0] >= 36 and corner["h"][1] == 0 and corner["h"][2] == 0 and corner["v"][1] == 0 and corner["v"][2] == 0, str(corner))
        # swinging round: mostly right, a little above → the top bar is shorter, not gone or full
        pg.evaluate("() => { const P = MapPreview, s = P.map.getSize(), pt = P.map.latLngToContainerPoint(L.latLng(P.toLeaflet(.5, .5, P.w, P.h))); P.map.panBy([pt.x - s.x - 120, pt.y + 40], { animate: false }); }")
        pg.wait_for_timeout(300)
        part = pg.evaluate("() => [Math.round(document.querySelector('.mpc-edge-h').getBoundingClientRect().width), Math.round(document.querySelector('.mpc-edge-v').getBoundingClientRect().height)]")
        check("2 between a side and a corner the bars grow and shrink smoothly", 5 < part[0] < 36 and part[1] >= 36, str(part))
        if OUT:
            pg.screenshot(path=os.path.join(OUT, "v4420-edge.png"))
        pg.evaluate("() => MapPreview.focusParty()")
        pg.wait_for_timeout(700)
        party = pg.evaluate("() => state.maps.find(m => m.id === 'm1').party")
        # drag
        pg.click("#mpParty")
        pg.wait_for_timeout(300)
        box = pg.locator(".mpc-party-flag").bounding_box()
        pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        pg.mouse.down()
        pg.mouse.move(box["x"] + 60, box["y"] + 50, steps=8)
        pg.mouse.up()
        pg.wait_for_timeout(500)
        party2 = pg.evaluate("() => state.maps.find(m => m.id === 'm1').party")
        check("2 dragging the party does nothing, even while moving", party2 == party, f"{party} → {party2}")
        pg.evaluate("() => MapPreview.toggleMoveParty(false)")
        pg.wait_for_timeout(200)
        # Escape stops moving
        pg.click("#mpParty")
        pg.wait_for_timeout(200)
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)
        check("2 Escape stops moving it", pg.get_attribute("#mpParty", "aria-pressed") == "false")
        pg.click("#mpParty")
        pg.wait_for_timeout(200)
        pg.evaluate("() => MapEditor.close()")
        pg.wait_for_timeout(300)
        check("2 Back stops moving it and keeps the chart open", pg.get_attribute("#mpParty", "aria-pressed") == "false" and pg.evaluate("() => MapPreview.isOpen()"))
        pg.click("#mpMore")
        pg.wait_for_timeout(200)
        menu = pg.evaluate("() => [...document.querySelectorAll('#mpMenu button')].map(b => b.textContent.trim())")
        check("2 ⋯ can go to or remove the party", "Go to the party" in menu and "Remove the party marker" in menu, str(menu))
        pg.locator("#mpMenu button", has_text="Remove the party marker").click()
        pg.wait_for_timeout(500)
        check("2 Remove takes it off", pg.evaluate("() => state.maps.find(m => m.id === 'm1').party") is None and pg.locator(".mpc-party").count() == 0)

        # 3 — clear history
        pg.evaluate("() => { MapPreview.showHistory(); MapPreview.setSheet('half'); }")
        pg.wait_for_timeout(300)
        check("3 the DM sees Clear this chart's history", pg.locator("#mpClearHistory").count() == 1)
        pg.click("#mpClearHistory")
        pg.wait_for_timeout(200)
        check("3 it asks first", "The borders themselves stay" in pg.inner_text("#mpPanel") and pg.evaluate("() => state.territoryEvents.length") == 3)
        pg.click("#mpClearYes")
        pg.wait_for_timeout(500)
        ev = pg.evaluate("() => state.territoryEvents.map(e => e.id)")
        check("3 this chart's history is cleared, another chart's kept", ev == ["e3"], str(ev))
        check("3 the borders stay", pg.evaluate("() => state.territories.length") == 1)
        check("3 the history now says it is empty", "No border changes on this chart yet." in pg.inner_text("#mpPanel") and pg.locator("#mpClearHistory").count() == 0)

        boot(pg, "player")
        open_chart(pg, "m1")
        pg.evaluate("async () => { const lv = MapPreview.levelId; state.territories.forEach(t => t.levelId = lv); state.territoryEvents.forEach(e => e.levelId = e.chartId === 'm1' ? lv : e.levelId); await Actions.commit('Test levels'); MapPreview.read(); MapPreview.refresh(); }")
        pg.wait_for_timeout(600)
        pg.evaluate("() => MapPreview.showHistory()")
        pg.wait_for_timeout(300)
        check("3 a player can't clear it", pg.locator("#mpClearHistory").count() == 0 and pg.evaluate("() => state.territoryEvents.length") == 3)
        pg.click("#mpParty")
        pg.wait_for_timeout(200)
        tap_chart(pg, .2, .2)
        check("2 a tap on a territory puts the party there, without opening it", pg.evaluate("() => MapPreview.view.kind") != "territory" and abs((pg.evaluate("() => state.maps.find(m => m.id === 'm1').party") or {}).get("x", 0) - .2) < .02, str(pg.evaluate("() => [MapPreview.view.kind, state.maps.find(m => m.id === 'm1').party]")))
        check("2 a player can move the party", bool(pg.evaluate("() => state.maps.find(m => m.id === 'm1').party")), str(pg.evaluate("() => ({ moving: MapPreview.movingParty, status: document.getElementById('mpStatus')?.textContent, who: state.settings.playerName, sheet: MapPreview.sheet })")))

        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
