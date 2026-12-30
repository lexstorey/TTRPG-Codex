#!/usr/bin/env python3
"""
tools/v4408-check.py — v44.8 (Alex's border list, 2026-10-16).

  1  pinching on a phone, borders grow with the chart (they stayed the size
     of the screen until the pinch ended, then jumped)
  2  a chart picture that doesn't load still draws the sheet and offers
     Try again (it left the chart dark with an empty sheet)
  3  a border's colour can be changed: an unheld border keeps its own, a
     held one sets its owner's colour, which every border they hold uses
  4  Ruler and Controlling faction are searchable and grouped by kind

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4408-check.py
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
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  const img = 'assets/img/shackles-map-seed.webp';
  state.orgs = [{ id: 'o1', name: 'Free Captains' }, { id: 'o2', name: 'Chelish Navy' }];
  state.npcs = [{ id: 'n1', name: 'Kerdak Bonefist' }, { id: 'n2', name: 'Tessa Fairwind' }];
  state.maps = [{ id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: img, pins: [] },
                { id: 'm2', name: 'Broken chart', chartType: 'place', imageUrl: 'assets/img/no-such-chart.webp', pins: [] }];
  state.territories = []; state.factionColours = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('maps'); }"""

RATIO = """() => { const img = document.querySelector('#mpMap .leaflet-image-layer').getBoundingClientRect(),
  path = document.querySelector('#mpMap .leaflet-overlay-pane path').getBoundingClientRect(); return +(path.width / img.width).toFixed(3); }"""


def boot(pg):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(700)
    pg.evaluate(SEED)
    pg.wait_for_timeout(400)


def open_chart(pg, mid):
    pg.evaluate(f"() => MapEditor.open('{mid}')")
    pg.wait_for_function(f"() => MapPreview.chart?.id === '{mid}' && !!MapPreview.map", timeout=15000)
    pg.wait_for_timeout(900)


def draw(pg):
    pg.evaluate("() => MapPreview.fitView(true)")  # since v44.29 a chart opens fitted; these taps are for one that fills the screen
    pg.evaluate("() => { MapPreview.setEditing(true, 'borders'); MapPreview.draw(); }")
    pg.wait_for_timeout(300)
    r = pg.evaluate("() => { const r = MapPreview.map.getContainer().getBoundingClientRect(); return [r.left, r.top]; }")
    for x, y in ((60, 140), (300, 150), (280, 330), (80, 320), (60, 140)):
        pg.mouse.click(r[0] + x, r[1] + y)
        pg.wait_for_timeout(250)
    pg.wait_for_timeout(600)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []
        ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg)
        open_chart(pg, "m1")

        # 4 — the two owner lists.
        draw(pg)
        lists = pg.evaluate("""() => Object.fromEntries(['mpRuler', 'mpController'].map(id => [id, { search: !!document.getElementById(id).tomselect,
          groups: [...document.querySelectorAll('#' + id + ' optgroup')].map(g => g.label) }]))""")
        check("Ruler is searchable, grouped by kind", lists["mpRuler"] == {"search": True, "groups": ["NPCs", "Characters"]}, json.dumps(lists["mpRuler"]))
        check("Controlling faction is searchable, organisations first", lists["mpController"] == {"search": True, "groups": ["Organisations", "NPCs", "Characters"]}, json.dumps(lists["mpController"]))
        pg.locator("#mpController").evaluate("el => el.tomselect.control.scrollIntoView()")
        pg.locator("#mpController + .ts-wrapper .ts-control").click()
        pg.wait_for_timeout(300)
        pg.keyboard.type("free")
        pg.wait_for_timeout(300)
        found = pg.evaluate("() => [...document.querySelectorAll('.ts-dropdown .option')].filter(o => o.offsetParent).map(o => o.textContent.trim())")
        check("  typing narrows it to the match", found == ["Free Captains"], json.dumps(found))
        pg.keyboard.press("Enter")
        pg.wait_for_timeout(300)
        picked = pg.evaluate("() => ({ value: mpController.value, colourOpen: !mpColour.disabled })")
        check("  choosing sets the controller, and the colour stays changeable", picked == {"value": "org:o1", "colourOpen": True}, json.dumps(picked))

        # 3 — a held border sets its owner's colour.
        pg.evaluate("() => { mpColour.value = '#2255aa'; mpColour.dispatchEvent(new Event('input', { bubbles: true })); }")
        pg.click("#mpSave")
        pg.wait_for_timeout(900)
        held = pg.evaluate("() => ({ colours: state.factionColours, drawn: document.querySelector('#mpMap .leaflet-overlay-pane path')?.getAttribute('stroke') })")
        check("a held border's colour becomes its owner's", held == {"colours": {"org:o1": "#2255aa"}, "drawn": "#2255aa"}, json.dumps(held))

        # 1 — pinch.
        pg.evaluate("() => MapPreview.setEditing(false)")
        pg.wait_for_timeout(400)
        before = pg.evaluate(RATIO)
        cdp = ctx.new_cdp_session(pg)
        cx, cy = pg.evaluate("() => { const r = document.getElementById('mpMap').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 3]; }")
        touch = lambda t, pts: cdp.send("Input.dispatchTouchEvent", {"type": t, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(pts)]})
        touch("touchStart", [(cx - 40, cy), (cx + 40, cy)])
        mid = []
        for k in range(1, 13):
            d = 40 + k * 8
            touch("touchMove", [(cx - d, cy), (cx + d, cy)])
            pg.wait_for_timeout(40)
            if k in (6, 12):
                mid.append(pg.evaluate(RATIO))
        touch("touchEnd", [])
        pg.wait_for_timeout(800)
        check("pinching, borders grow with the chart", all(abs(m - before) <= .01 for m in mid), json.dumps({"before": before, "midPinch": mid}))

        # 3b — an unheld border keeps its own colour.
        draw(pg)
        pg.evaluate("() => { mpColour.value = '#aa3311'; mpColour.dispatchEvent(new Event('input', { bubbles: true })); }")
        pg.fill("#mpName", "Open water")
        pg.select_option("#mpOverlap", "keep")   # it overlaps the first; keep both rather than review a cut
        pg.click("#mpSave")
        pg.wait_for_timeout(900)
        own = pg.evaluate("() => state.territories.find(t => t.name === 'Open water')?.colour")
        check("an unheld border keeps the colour chosen for it", own == "#aa3311", str(own))
        pg.evaluate("() => MapPreview.close(false)")
        pg.wait_for_timeout(400)

        # 2 — a picture that doesn't load.
        pg.evaluate("() => MapEditor.open('m2')")
        pg.wait_for_timeout(1800)
        broken = pg.evaluate("""() => ({ notice: document.querySelector('#mpMap .mp-image-failed p')?.textContent || '',
          tabs: [...document.querySelectorAll('.mpc-tabs [role=tab], .mpc-tabs button')].length, panel: (document.getElementById('mpPanel')?.innerText || '').trim().length > 0 })""")
        check("a picture that doesn't load still draws the sheet, and says so", "didn't load" in broken["notice"] and broken["tabs"] > 0 and broken["panel"], json.dumps(broken))
        pg.evaluate("() => { state.maps.find(m => m.id === 'm2').imageUrl = 'assets/img/shackles-map-seed.webp'; }")
        pg.locator("#mpMap .mp-image-failed button").click()
        pg.wait_for_timeout(1500)
        check("  and Try again loads it", pg.evaluate("() => !!MapPreview.map && !document.querySelector('#mpMap .mp-image-failed')"))
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
