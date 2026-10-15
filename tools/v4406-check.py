#!/usr/bin/env python3
"""
tools/v4406-check.py — v44.6 (Alex's chart list, part two, 2026-10-15).

  1  marker names show with the whole chart in view (they hid below the
     zoom that fits the chart, which a chart shown with a margin sits under)
  2  the border form's fields are not bold
  3  a new border offers the names of the markers inside it, and takes one
  4  a territory can be Owned (the party's own)
  5  Maps › Charts: kind and counts share one line, no "0 territories", brass
     pins, pinned then A–Z, the Charts count agrees on every tab; Maps ›
     Places rows have brass pins as soon as the tab is drawn
  6  a bastion plan's repeated markers are one row that opens, and their
     names wait until you zoom in
  7  a player can add a location view to a place they can see

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4406-check.py
"""
import json
import os
import sys
import tempfile

from PIL import Image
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
  const img = 'assets/img/shackles-map-seed.webp';
  state.locations = [{ id: 'l1', name: 'Port Peril', kind: 'Settlement', region: 'Shackles', gallery: [] }, { id: 'l2', name: 'Bag Island', kind: 'Island', pinned: true }];
  const pins = [['Port Peril',.42,.42,'port'],['Bag Island',.25,.30,'region'],['Quent',.62,.55,'port'],['Wreck',.70,.25,'danger'],['Fort Hazard',.30,.70,'holding'],
                ['Shrine',.80,.80,'poi'],['Lighthouse',.15,.15,'poi'],['Drenchport',.5,.2,'port'],['Tidewater Rock',.55,.75,'region'],['Slipcove',.35,.55,'port']];
  state.maps = [{ id: 'm1', name: 'Isles of the Shackles', chartType: 'world', locked: true, imageUrl: img, pins: pins.map((p, i) => ({ id: 'p' + i, label: p[0], x: p[1], y: p[2], kind: p[3] })) },
    { id: 'm4', name: 'Quent', chartType: 'place', imageUrl: img, pins: [] },
    { id: 'm5', name: 'Ollo', chartType: 'place', imageUrl: img, pins: [], pinned: true },
    { id: 'm6', name: 'Beachcomber', chartType: 'place', imageUrl: img, pins: [{ id: 'bq', label: 'Dock', x: .5, y: .5, kind: 'poi' }] },
    { id: 'm3', name: 'Tideborn Manor', chartType: 'bastion', bastionId: 'b1', imageUrl: img, pins: [
      ...Array.from({ length: 12 }, (_, i) => ({ id: 'w' + i, label: 'Ballista', x: .1 + .06 * i, y: .2 + (i % 3) * .2, kind: 'defence' })),
      { id: 'f1', label: 'Barracks', x: .5, y: .5, kind: 'facility' }, { id: 'f2', label: 'Library', x: .3, y: .85, kind: 'facility' }] }];
  state.bastions = [{ id: 'b1', name: 'Tideborn Manor' }];
  state.territories = [{ id: 't1', chartId: 'm1', levelId: '', name: 'Far reach', status: 'Allied', geometry: [[[[.85,.85],[.95,.85],[.95,.95],[.85,.85]]]], vertices: [[.85,.85],[.95,.85],[.95,.95]] }];
  state.territoryEvents = []; state.factionColours = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('maps'); }"""

SHOWN = "() => MapPreview.pinLabels.filter(r => !r.marker.getElement().classList.contains('mp-label-hidden')).map(r => r.id)"


def boot(pg, who="dm"):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(700)
    pg.evaluate(SEED, who)
    pg.wait_for_timeout(400)


def open_chart(pg, mid):
    pg.evaluate(f"() => MapEditor.open('{mid}')")
    pg.wait_for_function(f"() => MapPreview.chart?.id === '{mid}' && !!MapPreview.map", timeout=15000)
    pg.wait_for_timeout(900)


def tap_chart(pg, points):
    pts = pg.evaluate("""(pts) => pts.map(([x, y]) => { const P = MapPreview, pt = P.map.latLngToContainerPoint(P.toLeaflet(x, y, P.w, P.h)),
      r = P.map.getContainer().getBoundingClientRect(); return [r.left + pt.x, r.top + pt.y]; })""", points)
    for x, y in pts + [pts[0]]:
        pg.mouse.click(x, y)
        pg.wait_for_timeout(250)
    pg.wait_for_timeout(400)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []

        # 1 — names with the whole chart in view.
        pg = b.new_page(viewport={"width": 2000, "height": 1250})
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg)
        open_chart(pg, "m1")
        pg.evaluate("() => { const P = MapPreview; P.map.fitBounds(L.latLngBounds([[0, 0], [P.h, P.w]]), { padding: [80, 80], animate: false }); }")
        pg.wait_for_timeout(500)
        z = pg.evaluate("() => { const P = MapPreview; return P.map.getZoom() - P.map.getBoundsZoom(L.latLngBounds([[0, 0], [P.h, P.w]])); }")
        shown = pg.evaluate(SHOWN)
        check("every marker name shows with the whole chart in view", z < 0 and len(shown) == 10, json.dumps({"zoomBelowFit": round(z, 2), "shown": len(shown)}))

        # 2–4 — the border form.
        pg.evaluate("() => { MapPreview.setEditing(true, 'borders'); MapPreview.draw(); }")
        pg.wait_for_timeout(300)
        tap_chart(pg, [[.18, .18], [.47, .12], [.52, .48], [.2, .52]])   # corners clear of every marker
        weights = pg.evaluate("""() => ({ fields: [...document.querySelectorAll('#mpPanel :is(input:not([type=checkbox]), select, textarea)')].map(e => getComputedStyle(e).fontWeight),
          labels: [...new Set([...document.querySelectorAll('#mpPanel label:not(.mp-layer)')].map(e => getComputedStyle(e).fontWeight))] })""")
        check("the border form's fields are regular weight", weights["fields"] and set(weights["fields"]) == {"400"} and weights["labels"] == ["600"], json.dumps(weights))
        ideas = pg.evaluate("() => ({ name: mpName.value, ideas: [...document.querySelectorAll('.mpc-name-idea')].map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')) })")
        check("a new border offers the markers inside it, island first", ideas == {"name": "Bag Island", "ideas": ["Bag Island*", "Port Peril"]}, json.dumps(ideas))
        pg.locator(".mpc-name-idea", has_text="Port Peril").click()
        opts = pg.evaluate("() => [...mpPoliticalStatus.options].map(o => o.value)")
        check("Owned is a territory status", "Owned" in opts, json.dumps(opts))
        pg.select_option("#mpPoliticalStatus", "Owned")
        pg.click("#mpSave")
        pg.wait_for_timeout(900)
        saved = pg.evaluate("() => state.territories.filter(t => t.id !== 't1').map(t => [t.name, t.status])")
        check("  it saves with the chosen name and Owned", saved == [["Port Peril", "Owned"]], json.dumps(saved))
        pg.evaluate("() => MapPreview.setEditing(false)")
        pg.wait_for_timeout(300)
        tone = pg.evaluate("() => { MapPreview.tab = 'territories'; MapPreview.view = { kind: 'tab' }; MapPreview.renderTabs(); MapPreview.renderPanel(); return document.querySelector('#mpPanel [data-territory]') ? 'ok' : 'none'; }")
        check("  Owned territories list on the Territories tab", tone == "ok", tone)
        pg.close()

        # 6 — a bastion plan's repeated markers.
        pg = b.new_page(viewport={"width": 1400, "height": 900})
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg)
        open_chart(pg, "m3")
        rows = pg.evaluate("() => [...document.querySelectorAll('#mpPanel .mpc-list > .mpc-row')].map(r => r.querySelector('.mpc-row-name').textContent.trim())")
        check("twelve ballistae are one row", rows == ["Ballista ×12", "Barracks", "Library"], json.dumps(rows))
        pg.locator("#mpPanel .mpc-group").click()
        pg.wait_for_timeout(300)
        opened = pg.evaluate("() => ({ kids: document.querySelectorAll('#mpPanel .mpc-group-list .mpc-row').length, expanded: document.querySelector('#mpPanel .mpc-group').getAttribute('aria-expanded'), focus: document.activeElement?.classList.contains('mpc-group') })")
        check("  it opens to list each one, keeping focus", opened == {"kids": 12, "expanded": "true", "focus": True}, json.dumps(opened))
        pg.locator("#mpPanel .mpc-group-list .mpc-row").first.click()
        pg.wait_for_timeout(500)
        check("  a listed ballista opens its marker sheet", pg.evaluate("() => MapPreview.view?.kind === 'marker'"))
        pg.evaluate("() => { MapPreview.activePin = null; MapPreview.hoverPin = null; MapPreview.view = { kind: 'tab' }; MapPreview.renderPanel(); MapPreview.fitView(); }")
        pg.wait_for_timeout(500)
        labels = pg.evaluate("""() => { const shown = new Set(MapPreview.pinLabels.filter(r => !r.marker.getElement().classList.contains('mp-label-hidden')).map(r => r.id));
          return { ballistae: [...shown].filter(id => id.startsWith('w')).length, others: ['f1', 'f2'].filter(id => shown.has(id)).length }; }""")
        check("  repeated names wait for a closer zoom; the rest show", labels == {"ballistae": 0, "others": 2}, json.dumps(labels))
        pg.evaluate("() => MapPreview.map.setZoom(MapPreview.map.getBoundsZoom(L.latLngBounds([[0, 0], [MapPreview.h, MapPreview.w]])) + 2, { animate: false })")
        pg.wait_for_timeout(500)
        close = pg.evaluate("() => MapPreview.pinLabels.filter(r => r.id.startsWith('w') && !r.marker.getElement().classList.contains('mp-label-hidden')).length")
        check("  and show zoomed in", close > 0, str(close))
        pg.evaluate("() => MapPreview.close(false)")
        pg.wait_for_timeout(400)

        # 5 — Maps › Charts and Places.
        pg.evaluate("() => App.switchMapsSegment('charts')")
        pg.wait_for_timeout(500)
        cards = pg.evaluate("""() => [...document.querySelectorAll('#screen-maps .mpc-chart-group.is-place .mpc-chart-card')].map(c => ({
          name: c.querySelector('.map-card-name').textContent.trim(),
          sub: c.querySelector('.map-card-sub').textContent.trim(),
          counts: [...c.querySelectorAll('.map-card-sub .mpc-chart-counts > span')].map(s => s.getAttribute('aria-label')),
          oneLine: (() => { const k = c.querySelector('.mpc-chart-kind').getBoundingClientRect(), n = c.querySelector('.mpc-chart-counts').getBoundingClientRect(); return Math.abs(k.top + k.height / 2 - (n.top + n.height / 2)) <= 3; })(),
          pin: !!c.querySelector(':scope > .codex-row-pin.row-pin-brass svg') && !/📌/.test(c.querySelector(':scope > .codex-row-pin')?.textContent || '') }))""")
        check("place charts: pinned first, then A–Z", [c["name"] for c in cards] == ["Ollo", "Beachcomber", "Quent"], json.dumps([c["name"] for c in cards]))
        check("  kind and counts on one line", all(c["oneLine"] for c in cards), json.dumps([c["sub"] for c in cards]))
        check("  no '0 territories'", all(not any("territor" in (x or "") for x in c["counts"]) for c in cards), json.dumps([c["counts"] for c in cards]))
        check("  brass pins, not 📌", all(c["pin"] for c in cards))
        world = pg.evaluate("() => [...document.querySelectorAll('#screen-maps .mpc-chart-group.is-world .mpc-chart-counts > span')].map(s => s.getAttribute('aria-label'))")
        check("  the world chart counts its territories", world == ["10 markers", "1 territory"], json.dumps(world))
        count = lambda: pg.evaluate("() => document.querySelector('#screen-maps .status-chips[aria-label=\"Maps sections\"] .fchip .fcount').textContent")
        on_charts = count()
        # The switch runs inside a view transition (43), a frame later. Wait for the rows, then read the pins
        # at once: 98 restyles them inside Render.maps, before any later full render.
        pg.evaluate("() => App.switchMapsSegment('places')")
        pg.wait_for_function("() => mapsSegment === 'places' && !!document.querySelector('#screen-maps .lrow')", timeout=5000)
        drawn = pg.evaluate("""() => {
          return { seg: mapsSegment, rows: document.querySelectorAll('#screen-maps .lrow').length,
            pins: [...document.querySelectorAll('#screen-maps .lrow > .codex-row-pin')].map(p => !!p.querySelector('svg') && p.classList.contains('row-pin-brass')) }; }""")
        on_places = count()
        check("the Charts count is the same on every tab", on_charts == on_places == "4", json.dumps([on_charts, on_places]))
        check("Places rows have brass pins as soon as the tab is drawn", drawn["pins"] and all(drawn["pins"]), json.dumps(drawn))
        pg.close()

        # 7 — a player adds a location view.
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg, "player")
        pg.evaluate("() => App.openLocation('l1')")
        pg.wait_for_timeout(500)
        add = pg.locator("#modal .place-gallery-add")
        check("a player sees Add view on a place", add.count() == 1)
        pg.evaluate("() => document.querySelector('#modal .loc-gallery-panel')?.setAttribute('open', '')")
        add.click()
        pg.wait_for_timeout(400)
        tmp = os.path.join(tempfile.mkdtemp(), "view.png")
        Image.new("RGB", (64, 48), (120, 90, 40)).save(tmp)
        pg.fill("#placeGalleryName", "Docks")
        pg.set_input_files("#placeGalleryImage", tmp)
        pg.locator("#modal button.primary:visible").filter(has_text=__import__("re").compile("^(Save|Add View)$")).first.click()
        pg.wait_for_timeout(1500)
        gallery = pg.evaluate("() => (state.locations.find(l => l.id === 'l1').gallery || []).map(g => g.name)")
        check("  and adds one", gallery == ["Docks"], json.dumps(gallery))
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
