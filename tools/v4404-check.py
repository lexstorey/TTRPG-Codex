#!/usr/bin/env python3
"""
tools/v4404-check.py — v44.4 (Alex's chart list, 2026-10-10).

  1  a marker whose menu would only say "Open Place" opens the place
  2  a chart opened from another chart remembers it: ‹ and Back return there
     (with the view you left), and only then leave charts
  3  the press-and-hold ring is centred on the marker
  4  ⋯ › Edit offers markers and borders on every chart, locked or not (the
     lock guards chart settings, as on the old viewer)
  5  the Markers tab can be searched
  6  marker chips wrap on a desktop
  7  choosing a marker from the list centres it in the part of the chart the
     sheet leaves visible
  8  location views show the view's name and a link mark, not "Linked to …"
  9  each chart type has its own design: a world chart groups markers, a town
     plan lists its marker kinds, a bastion plan has no Territories or
     Factions and edits markers only
  10 Maps › Charts follows the Charts board: underline tabs, World / Towns and
     places, cards with counts

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4404-check.py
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
  document.body.style.overflow = ''; App.selectPlayer(who === 'player' ? App.nonDmRoster()[0].name : App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  state.locations = [{ id: 'l1', name: 'Port Peril', kind: 'Settlement', gallery: [{ id: 'g1', name: 'Harbour', imageUrl: 'assets/img/shackles-map-seed.webp' }] },
                     { id: 'l2', name: 'Bag Island', kind: 'Island' }];
  const img = 'assets/img/shackles-map-seed.webp';
  state.maps = [
   { id: 'm1', name: 'Isles of the Shackles', chartType: 'world', locked: true, imageUrl: img, pins: [
     { id: 'p1', label: 'Port Peril', x: .42, y: .42, kind: 'port' }, { id: 'p2', label: 'Bag Island', x: .25, y: .30, kind: 'region' },
     { id: 'p3', label: 'Quent', x: .62, y: .55, kind: 'port' }, { id: 'p4', label: 'Wreck', x: .70, y: .25, kind: 'danger' },
     { id: 'p5', label: 'Fort Hazard', x: .30, y: .70, kind: 'holding' }, { id: 'p6', label: 'Shrine', x: .80, y: .80, kind: 'poi' },
     { id: 'p7', label: 'Lighthouse', x: .15, y: .15, kind: 'poi' } ] },
   { id: 'm2', name: 'Port Peril', chartType: 'place', imageUrl: img, pins: [{ id: 'q1', label: 'Harbour', x: .5, y: .5, kind: 'port', locationViewIds: ['g1'] }, { id: 'q2', label: 'Rusty Dragon', x: .3, y: .3, kind: 'shop' }] },
   { id: 'm3', name: 'Fort Hazard', chartType: 'bastion', bastionId: 'b1', imageUrl: img, pins: [{ id: 'f1', label: 'Gatehouse', x: .5, y: .5, kind: 'defence' }] }];
  state.territories = []; state.territoryEvents = []; state.factionColours = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('codex'); }"""


def boot(pg, who="dm"):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(700)
    pg.evaluate(SEED, who)
    pg.wait_for_timeout(400)


def open_chart(pg, mid, opts="{}"):
    pg.evaluate(f"() => MapEditor.open('{mid}', {opts})")
    pg.wait_for_function(f"() => MapPreview.chart?.id === '{mid}' && !!MapPreview.map", timeout=15000)
    pg.wait_for_timeout(600)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.accept())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg)
        open_chart(pg, "m1")

        # 1 — straight to the place.
        pg.evaluate("() => { MapPreview.setSheet('half'); MapPreview.markerSheet('p2'); }")
        pg.wait_for_timeout(300)
        pg.locator("#mpPinOpen").click()
        pg.wait_for_timeout(600)
        m1 = pg.evaluate("() => ({ title: document.getElementById('modalTitle')?.textContent || '', menu: !!document.querySelector('#modal .marker-action-sheet') })")
        check("a marker with only Open Place opens the place", "Bag Island" in m1["title"] and not m1["menu"], json.dumps(m1))
        pg.evaluate("() => Modal.close()")
        pg.wait_for_timeout(300)

        # 3 — the hold ring is centred on the dot.
        ring = pg.evaluate("""() => { const el = MapPreview.pinLabels.find(r => r.id === 'p1').marker.getElement();
          const d = el.querySelector('.map-pin-dot').getBoundingClientRect(), r = el.querySelector('.map-pin-hold-ring').getBoundingClientRect();
          return { dx: Math.round((d.left + d.width / 2) - (r.left + r.width / 2)), dy: Math.round((d.top + d.height / 2) - (r.top + r.height / 2)) }; }""")
        check("the hold ring is centred on the marker", abs(ring["dx"]) <= 1 and abs(ring["dy"]) <= 1, json.dumps(ring))

        # 4 — editing markers on a locked chart.
        pg.locator("#mpMore").click()
        pg.wait_for_timeout(200)
        items = pg.evaluate("() => [...document.querySelectorAll('#mpMenu button')].map(b => b.textContent.trim())")
        check("⋯ offers Edit markers and borders on a locked chart", "Edit markers and borders" in items and "Chart settings" not in items, json.dumps(items))
        pg.locator("#mpMenu button", has_text="Edit markers and borders").click()
        pg.wait_for_timeout(300)
        seg = pg.evaluate("() => [...document.querySelectorAll('#mpBar .mpc-seg button')].map(b => b.textContent + ':' + b.disabled + ':' + b.getAttribute('aria-pressed'))")
        check("the Markers side is open, not disabled", seg == ["Markers:false:true", "Borders:false:false"], json.dumps(seg))
        pg.evaluate("() => MapPreview.setEditing(false)")
        pg.wait_for_timeout(200)

        # 5 — search.
        pg.evaluate("() => { MapPreview.setSheet('half'); document.getElementById('mpTab-markers').click(); }")
        pg.wait_for_timeout(200)
        pg.locator("#mpMarkerFind").fill("light")
        pg.wait_for_timeout(200)
        found = pg.evaluate("() => [...document.querySelectorAll('#mpPanel .mpc-row .mpc-row-name')].map(e => e.textContent)")
        check("the Markers tab can be searched", found == ["Lighthouse"] and pg.evaluate("() => document.activeElement?.id") == "mpMarkerFind", json.dumps(found))
        pg.locator("#mpMarkerFind").fill("")
        pg.wait_for_timeout(200)

        # 7 — centred above the sheet.
        pg.locator("#mpPanel [data-pin='p6']").click()
        pg.wait_for_timeout(900)
        pos = pg.evaluate("""() => { const m = document.getElementById('mpMap').getBoundingClientRect(), s = document.getElementById('mpSheet').getBoundingClientRect();
          const e = MapPreview.pinLabels.find(r => r.id === 'p6').marker.getElement().getBoundingClientRect();
          return { y: Math.round(e.top + e.height / 2), mid: Math.round((m.top + s.top) / 2), x: Math.round(e.left + e.width / 2), cx: Math.round((m.left + m.right) / 2) }; }""")
        check("a marker chosen from the list is centred above the sheet", abs(pos["y"] - pos["mid"]) <= 40 and abs(pos["x"] - pos["cx"]) <= 40, json.dumps(pos))

        # 2 — Back returns to the chart you came from.
        before = pg.evaluate("() => { const c = MapPreview.map.getCenter(); return [c.lat, c.lng, MapPreview.map.getZoom()]; }")
        open_chart(pg, "m2")
        label = pg.evaluate("() => document.getElementById('mpClose').getAttribute('aria-label')")
        check("the back button names the chart you came from", label == "Back to Isles of the Shackles", label)
        pg.locator("#mpClose").click()
        pg.wait_for_function("() => MapPreview.chart?.id === 'm1' && !!MapPreview.map", timeout=15000)
        pg.wait_for_timeout(500)
        after = pg.evaluate("() => { const c = MapPreview.map.getCenter(); return [c.lat, c.lng, MapPreview.map.getZoom()]; }")
        check("‹ returns to that chart, where you left it", all(abs(a - b) < 1 for a, b in zip(before, after)), json.dumps([before, after]))
        open_chart(pg, "m2")
        pg.evaluate("() => MapEditor.close()")
        pg.wait_for_function("() => MapPreview.chart?.id === 'm1'", timeout=15000)
        pg.wait_for_timeout(400)
        check("device Back does the same", pg.locator("#mpShell").count() == 1 and pg.evaluate("() => MapPreview.chart.id") == "m1")
        pg.evaluate("() => MapEditor.close()")
        pg.wait_for_timeout(400)
        check("then Back leaves charts", pg.locator("#mpShell").count() == 0)

        # 8 — location views.
        open_chart(pg, "m2")
        pg.evaluate("() => MapEditor.openLocationViews()")
        pg.wait_for_timeout(500)
        tile = pg.evaluate("""() => { const t = document.querySelector('.place-gallery-tile'); if (!t) return null;
          const l = t.querySelector('.marker-view-linked'); return { text: t.textContent.replace(/\\s+/g, ' ').trim(), aria: l?.getAttribute('aria-label') || '' }; }""")
        check("location views show the view's name, not 'Linked to'", bool(tile) and tile["text"] == "Harbour" and tile["aria"] == "Linked to Harbour", json.dumps(tile))
        pg.evaluate("() => { App.closeSheet?.(); Modal.close?.(); document.querySelectorAll('.sheet.active, #sheet.active').forEach(s => s.classList.remove('active')); }")
        pg.wait_for_timeout(300)

        # 9 — chart types.
        pg.evaluate("() => { MapPreview.setSheet('half'); document.getElementById('mpTab-markers').click(); }")
        pg.wait_for_timeout(200)
        town = pg.evaluate("() => [...document.querySelectorAll('#mpPanel [data-filter]')].map(c => c.textContent.replace(/\\s+/g, ' ').trim())")
        check("a town plan lists its own marker kinds", town == ["All 2", "Settlements 1", "Shops and inns 1"], json.dumps(town))
        open_chart(pg, "m3")
        plan = pg.evaluate("""() => { document.getElementById('mpMore').click();
          const menu = [...document.querySelectorAll('#mpMenu button')].map(b => b.textContent.trim()); document.getElementById('mpMenu').hidden = true;
          return { tabs: [...document.querySelectorAll('#mpTabs [data-tab]')].map(b => b.dataset.tab), menu }; }""")
        check("a bastion plan has Markers and Layers only", plan["tabs"] == ["markers", "layers"], json.dumps(plan["tabs"]))
        check("a bastion plan's ⋯ edits markers and has no border tools", "Edit markers" in plan["menu"] and not any("border" in m.lower() or "Territory" in m for m in plan["menu"]), json.dumps(plan["menu"]))
        pg.evaluate("() => MapPreview.setEditing(true)")
        pg.wait_for_timeout(200)
        check("a bastion plan edits markers, with no Markers | Borders switch", pg.evaluate("() => MapPreview.editTarget") == "markers" and pg.locator("#mpBar .mpc-seg").count() == 0)
        layer = pg.evaluate("() => { MapPreview.setEditing(false); MapPreview.tab = 'markers'; MapPreview.renderPanel(); return [...document.querySelectorAll('#mpPanel .mpc-row-sub')].map(e => e.textContent); }")
        check("a bastion marker is its own kind, not a landmark", layer == ["Defence"], json.dumps(layer))
        pg.evaluate("() => MapPreview.close(false)")

        # 10 — Maps › Charts.
        pg.evaluate("() => { App.go('maps'); App.switchMapsSegment('charts'); }")
        pg.wait_for_timeout(500)
        maps = pg.evaluate("""() => { const a = document.querySelector('#screen-maps .status-chips[aria-label="Maps sections"] .fchip.active');
          return { heads: [...document.querySelectorAll('#screen-maps .mpc-grid-head')].map(h => h.textContent),
            underline: a ? getComputedStyle(a).borderBottomColor : '', fill: a ? getComputedStyle(a).backgroundColor : '',
            counts: document.querySelector('#screen-maps .mpc-chart-counts')?.getAttribute('aria-label') || [...document.querySelectorAll('#screen-maps .mpc-chart-counts > span')].map(s => s.getAttribute('aria-label')).join(','),
            note: !!document.querySelector('#screen-maps .map-grid + .rule-note') }; }""")
        check("Maps › Charts: World, then Towns and places", maps["heads"] == ["World", "Towns and places"], json.dumps(maps["heads"]))
        check("Maps sections are underline tabs", maps["underline"] == "rgb(193, 138, 42)" and maps["fill"] in ("rgba(0, 0, 0, 0)", "transparent"), json.dumps(maps))
        # v44.6: a territory count shows only when there is a territory (v4406 asserts a non-zero one).
        check("chart cards count markers, and no '0 territories'", "7 markers" in maps["counts"] and "territor" not in maps["counts"], maps["counts"])
        check("the old viewer's help line is gone", not maps["note"])
        check("no JS errors", not errors, "; ".join(errors[:3]))

        # 6 — desktop chips wrap.
        pg2 = b.new_page(viewport={"width": 1280, "height": 800})
        pg2.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg2)
        open_chart(pg2, "m1")
        pg2.evaluate("() => document.getElementById('mpTab-markers').click()")
        pg2.wait_for_timeout(300)
        wrap = pg2.evaluate("() => { const r = document.querySelector('#mpPanel .mpc-chips'); return { wrap: getComputedStyle(r).flexWrap, hidden: r.scrollWidth > r.clientWidth + 1 }; }")
        check("marker chips wrap on a desktop", wrap == {"wrap": "wrap", "hidden": False}, json.dumps(wrap))
        pg2.evaluate("() => MapPreview.setEditing(true)")
        pg2.wait_for_timeout(300)
        edit = pg2.evaluate("() => { const b = document.getElementById('mpBar').getBoundingClientRect(); return { h: Math.round(b.height), seg: Math.round(document.querySelector('#mpBar .mpc-seg').getBoundingClientRect().width) }; }")
        check("the edit bar is one row on a desktop", edit["h"] <= 64 and 300 <= edit["seg"] <= 340, json.dumps(edit))
        check("no JS errors on desktop", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
