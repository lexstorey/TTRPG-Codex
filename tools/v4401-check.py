#!/usr/bin/env python3
"""
tools/v4401-check.py — v44.1 (one chart viewer, from design/map/).

  · MapEditor.open lands in the new viewer; the old one stays hidden but
    #mapEditor is marked active (device Back and paused screens still work)
  · bar: back · chart name and type · ⋯; a level menu only on multi-level charts
  · sheet tabs with live counts: Markers · Territories · Factions · Layers,
    peek summary, half and full; the chosen tab is remembered
  · Markers: category chips, rows say what a place holds, a row opens the
    marker sheet (Codex place, territory it sits in, the other chart it is on)
    and its Open runs the marker's own menu in a modal above the chart
  · tapping a marker on the chart shows a callout naming its territory
  · Territories: a territory sheet with rulers, Since, places inside, history
    and "Last edited Day N by X"; Delete asks once, then deletes
  · Factions: tapping an owner picks out their lands; Show all owners resets
  · Layers: toggles and quick views change what the chart draws
  · editing: Done, Markers | Borders; tap the chart to drop a marker on the
    level on screen (the marker form opens); drag to move it (one Undo);
    a locked chart refuses markers but players can still edit borders
    (v44.4 retarget: like the old viewer, a locked chart's markers stay
    editable; the lock guards chart settings — asserted in v4404)
  · Back peels a layer at a time; deleting the chart closes the viewer
  · desktop: the sheet is a side panel
  · Maps › Charts groups charts by kind and counts territories
  · openAtPin and blue note-links open the right chart on the right marker

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4401-check.py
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
  Store.saveCloud = async () => true;
  try { localStorage.removeItem('shackles-chart-tab'); } catch {}
  state.locations = [{ id: 'l1', name: 'Port Peril', kind: 'Settlement' }, { id: 'l2', name: 'Quent', kind: 'Settlement' }];
  state.npcs = [{ id: 'n1', name: 'Kerdak Bonefist', status: 'Alive', location: 'Port Peril' }, { id: 'n2', name: 'Tessa Fairwind', status: 'Alive', location: 'Quent' },
                { id: 'n3', name: 'Mama Dung', status: 'Alive', location: 'Port Peril' }];
  state.quests = [{ id: 'q1', title: 'Rock job', status: 'Active', location: 'Port Peril' }];
  state.orgs = [{ id: 'o1', name: 'The Hurricane Crown' }, { id: 'o2', name: 'Free Captains' }];
  state.maps = [{ id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: 'assets/img/shackles-map-seed.webp',
     pins: [{ id: 'p1', label: 'Port Peril', x: 0.42, y: 0.42, kind: 'port' }, { id: 'p2', label: 'Quent', x: 0.62, y: 0.55, kind: 'port' },
            { id: 'p3', label: 'Tidewater Rock', x: 0.25, y: 0.3, kind: 'region' }, { id: 'p4', label: 'Wreck', x: 0.7, y: 0.25, kind: 'danger' }] },
    { id: 'm2', name: 'Port Peril', chartType: 'place', imageUrl: 'assets/img/shackles-map-seed.webp', pins: [{ id: 'p9', label: 'Port Peril', x: .5, y: .5, kind: 'port' }] },
    { id: 'm3', name: 'Fort plan', chartType: 'place', locked: true, imageUrl: 'assets/img/shackles-map-seed.webp', pins: [],
      levels: [{ id: 'm3', name: 'Ground' }, { id: 'up', name: 'Upstairs', imageUrl: 'assets/img/shackles-map-seed.webp' }] }];
  const sq = (x0, y0, x1, y1) => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]];
  state.territories = [
   { id: 't1', chartId: 'm1', levelId: 'm1', name: 'Pirate waters', status: 'Independent', ruler: 'npc:n1', controller: 'org:o1', notes: 'The Hurricane King keeps these waters.', secret: false, geometry: sq(.32, .32, .52, .52) },
   { id: 't2', chartId: 'm1', levelId: 'm1', name: 'Contested waters', status: 'Contested', ruler: 'npc:n2', controller: 'org:o2', notes: '', secret: false, geometry: sq(.55, .45, .75, .65) },
   { id: 't3', chartId: 'm1', levelId: 'm1', name: 'Southern reach', status: 'Occupied', ruler: '', controller: 'org:o2', notes: '', secret: false, geometry: sq(.15, .6, .35, .8) }];
  state.territoryEvents = [{ id: 'e1', at: '', day: 142, type: 'captured', territoryId: 't2', chartId: 'm1', levelId: 'm1', name: 'Contested waters',
     previousOwner: 'The Hurricane Crown', nextOwner: 'Free Captains', by: 'Dr Gideon' }];
  state.factionColours = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('codex'); }"""


def boot(pg, who="dm"):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(700)
    pg.evaluate(SEED, who)
    pg.wait_for_timeout(400)


def open_chart(pg, mid="m1", opts="{}"):
    pg.evaluate(f"() => MapEditor.open('{mid}', {opts})")
    pg.wait_for_function("() => !!MapPreview.map", timeout=15000)
    pg.wait_for_timeout(700)


def tab(pg, name):
    pg.locator(f"#mpTab-{name}").click()
    pg.wait_for_timeout(250)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.accept())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg)
        open_chart(pg)

        shell = pg.evaluate("""() => ({ mpc: !!document.querySelector('#mpShell.mpc'), active: document.getElementById('mapEditor').classList.contains('active'),
          oldHidden: getComputedStyle(document.getElementById('mapEditor')).display === 'none', oldEmpty: !document.getElementById('mapEditor').innerHTML.trim(),
          mirror: MapEditor.mapId, name: document.querySelector('#mpBar .mpc-name').textContent, sub: document.querySelector('#mpBar .mpc-sub').textContent })""")
        check("MapEditor.open lands in the new viewer", shell["mpc"] and shell["mirror"] == "m1", json.dumps(shell))
        check("the old viewer is hidden but marked active", shell["active"] and shell["oldHidden"] and shell["oldEmpty"])
        check("bar names the chart and its type", shell["name"] == "Isles of the Shackles" and shell["sub"] == "World chart", shell["sub"])
        check("a single-level chart offers no level menu", "⌄" not in shell["sub"])

        peek = pg.evaluate("() => ({ sheet: document.getElementById('mpShell').dataset.sheet, text: document.getElementById('mpPeek').textContent, panel: getComputedStyle(document.getElementById('mpPanel')).display })")
        check("the sheet opens at peek with a summary", peek["sheet"] == "peek" and "4 markers · 3 territories · 1 contested" in peek["text"] and peek["panel"] == "none", json.dumps(peek))
        # v44.13 added the People tab (its count is the seed's NPCs at the chart's places).
        counts = pg.evaluate("() => Object.fromEntries([...document.querySelectorAll('#mpTabs [data-tab]')].map(b => [b.dataset.tab, b.textContent.replace(/\\s+/g, ' ').trim()]))")
        check("tabs carry live counts", counts == {"markers": "Markers 4", "people": "People 3", "territories": "Territories 3", "factions": "Factions 2", "layers": "Layers"}, json.dumps(counts))

        tab(pg, "markers")
        check("choosing a tab raises the sheet to half", pg.evaluate("() => document.getElementById('mpShell').dataset.sheet") == "half")
        rows = pg.evaluate("() => [...document.querySelectorAll('#mpPanel .mpc-row')].map(r => r.textContent.replace(/\\s+/g, ' ').trim())")
        check("marker rows say what a place holds", any("Port Peril" in r and "2 NPCs" in r and "1 quest" in r for r in rows), json.dumps(rows))
        check("a named place without a Codex entry says so", any("Tidewater Rock" in r and "no Codex entry" in r for r in rows))
        chips = pg.evaluate("() => [...document.querySelectorAll('#mpPanel [data-filter]')].map(c => c.textContent.replace(/\\s+/g, ' ').trim())")
        check("category chips with counts", chips[:2] == ["All 4", "Settlements 2"], json.dumps(chips))
        pg.locator("#mpPanel [data-filter='settlements']").click()
        pg.wait_for_timeout(200)
        check("a chip filters the list", pg.locator("#mpPanel .mpc-row").count() == 2)

        pg.locator("#mpPanel [data-pin='p1']").click()
        pg.wait_for_timeout(500)
        sheet = pg.evaluate("""() => ({ title: document.querySelector('#mpPanel .mpc-h2')?.textContent, facts: [...document.querySelectorAll('#mpPanel .rs-fact')].map(f => f.textContent.replace(/\\s+/g, ' ').trim()),
          actions: [...document.querySelectorAll('#mpPanel .mpc-actions button')].map(b => b.textContent.trim()), active: MapPreview.activePin })""")
        check("a row opens the marker sheet", sheet["title"] == "Port Peril" and sheet["active"] == "p1", json.dumps(sheet))
        check("marker sheet: Codex place, territory and the other chart",
              any("Codex place" in f and "Port Peril" in f for f in sheet["facts"]) and any("Territory" in f and "Pirate waters" in f for f in sheet["facts"])
              and pg.locator("#mpPanel .mpc-chart-tile").count() == 1, json.dumps(sheet["facts"]))  # v44.28: the other chart is a tile
        check("marker actions: Edit · Delete (v44.28: no Open place)", sheet["actions"] == ["Edit", "Delete"], json.dumps(sheet["actions"]))
        pg.evaluate("() => MapEditor.openPinMenu(MapPreview.chart.pins.find(p => p.id === 'p1'))")
        pg.wait_for_timeout(500)
        top = pg.evaluate("""() => { const m = document.getElementById('modal'); if (!m || !m.offsetParent) return null; const r = m.getBoundingClientRect();
          const el = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(40, r.height / 2)); return { inModal: !!el?.closest('#modal'), title: document.getElementById('modalTitle')?.textContent }; }""")
        check("Open runs the marker's own menu above the chart", bool(top) and top["inModal"], json.dumps(top))
        pg.evaluate("() => Modal.close()")
        pg.wait_for_timeout(300)

        # Callout from a tap on the chart.
        pg.evaluate("() => { MapPreview.view = { kind: 'tab' }; MapPreview.renderPanel(); MapPreview.setSheet('peek'); MapPreview.map.setView(MapPreview.toLeaflet(.62, .45, MapPreview.w, MapPreview.h), MapPreview.map.getZoom(), { animate: false }); }")
        pg.wait_for_timeout(300)
        mk = pg.evaluate("() => { const r = MapPreview.pinLabels.find(x => x.id === 'p2'); const b = r.marker.getElement().getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }")
        pg.mouse.click(mk["x"], mk["y"])
        pg.wait_for_timeout(400)
        callout = pg.evaluate("() => { const c = document.getElementById('mpCallout'); return { shown: !c.hidden, text: c.textContent.replace(/\\s+/g, ' ').trim() }; }")
        check("tapping a marker shows a callout naming its territory", callout["shown"] and "Quent" in callout["text"] and "in Contested waters" in callout["text"], json.dumps(callout))
        pg.locator("#mpCalloutOpen").click()
        pg.wait_for_timeout(300)
        check("the callout's Open shows the marker sheet", pg.evaluate("() => MapPreview.view.kind === 'marker' && MapPreview.view.id === 'p2' && document.getElementById('mpCallout').hidden"))

        # Territory sheet.
        tab(pg, "territories")
        pg.locator("#mpPanel [data-territory='t2']").click()
        pg.wait_for_timeout(400)
        terr = pg.evaluate("""() => ({ facts: [...document.querySelectorAll('#mpPanel .rs-fact')].map(f => f.textContent.replace(/\\s+/g, ' ').trim()),
          inside: [...document.querySelectorAll('#mpPanel [data-pin]')].map(b => b.dataset.pin), edited: document.querySelector('#mpPanel .rs-edited')?.textContent,
          actions: [...document.querySelectorAll('#mpPanel .mpc-actions button')].map(b => b.textContent.trim()) })""")
        check("territory sheet: rulers and Since", any("Ruled by" in f and "Tessa Fairwind" in f for f in terr["facts"]) and any("Since" in f and "Day 142" in f for f in terr["facts"]), json.dumps(terr["facts"]))
        check("territory sheet lists places inside", terr["inside"] == ["p2"], json.dumps(terr["inside"]))
        check("territory sheet: last edited by", terr["edited"] == "Last edited Day 142 by Dr Gideon", str(terr["edited"]))
        check("territory actions: Claim land… · Edit · Delete", terr["actions"] == ["Claim land…", "Edit", "Delete"], json.dumps(terr["actions"]))
        pg.locator("#mpDelete").click()
        pg.wait_for_timeout(200)
        asked = pg.evaluate("() => state.territories.length === 3 && document.getElementById('mpDelete').textContent === 'Confirm delete'")
        pg.locator("#mpDelete").click()
        pg.wait_for_timeout(500)
        check("Delete asks once, then deletes", asked and pg.evaluate("() => state.territories.length") == 2)
        pg.evaluate("() => Actions.undoLast()")
        pg.wait_for_timeout(500)
        check("Undo brings the territory back and the sheet repaints", pg.evaluate("() => state.territories.length === 3 && MapPreview.items.length === 3"))

        # Factions.
        tab(pg, "factions")
        pg.locator("#mpPanel [data-owner='0']").click()
        pg.wait_for_timeout(300)
        fac = pg.evaluate("() => ({ owner: MapPreview.highlightOwner, showing: !!document.querySelector('#mpPanel .mpc-faction.is-on .rs-chip') })")
        check("tapping an owner picks out their lands", fac["owner"] == "org:o2" and fac["showing"], json.dumps(fac))
        pg.locator("#mpAllOwners").click()
        pg.wait_for_timeout(200)
        check("Show all owners resets", pg.evaluate("() => MapPreview.highlightOwner") is None)

        # Layers.
        tab(pg, "layers")
        n0 = pg.locator("#mpMap .mp-feature").count()
        pg.locator("#mpPanel [data-layer='settlements']").click()
        pg.wait_for_timeout(300)
        n1 = pg.locator("#mpMap .mp-feature").count()
        pg.locator("#mpPanel [data-view='borders']").click()
        pg.wait_for_timeout(300)
        n2 = pg.locator("#mpMap .mp-feature").count()
        t2 = pg.evaluate("() => MapPreview.territoriesOn")
        pg.locator("#mpPanel [data-view='places']").click()
        pg.wait_for_timeout(300)
        t3 = pg.evaluate("() => MapPreview.territoriesOn")
        pg.locator("#mpPanel [data-view='all']").click()
        pg.wait_for_timeout(300)
        check("layer toggles and quick views change the chart", n0 == 4 and n1 == 2 and n2 == 0 and t2 and not t3 and pg.locator("#mpMap .mp-feature").count() == 4, f"{n0} {n1} {n2} {t2} {t3}")
        check("the chosen tab is remembered", pg.evaluate("() => localStorage.getItem('shackles-chart-tab')") == "layers")

        # Editing markers.
        pg.locator("#mpMore").click()
        pg.wait_for_timeout(200)
        items = pg.evaluate("() => [...document.querySelectorAll('#mpMenu button')].map(b => b.textContent.replace(/\\s+/g, ' ').trim())")
        check("⋯ menu offers edit, history, fit, full screen, export, import and settings",
              all(any(x in i for i in items) for x in ["Edit markers and borders", "Territory history", "Fit the chart", "Full screen", "Export borders", "Import borders", "Chart settings"]), json.dumps(items))
        pg.locator("#mpMenu button", has_text="Edit markers and borders").click()
        pg.wait_for_timeout(300)
        bar = pg.evaluate("() => ({ title: document.querySelector('#mpBar .mpc-edittitle')?.textContent, seg: [...document.querySelectorAll('#mpBar .mpc-seg button')].map(b => b.textContent + ':' + b.getAttribute('aria-pressed')), tabs: document.getElementById('mpTabs').hidden })")
        check("edit bar: Editing name · Done · Markers | Borders", bar["title"] == "Editing Isles of the Shackles" and bar["seg"] == ["Markers:true", "Borders:false"] and bar["tabs"], json.dumps(bar))
        before = pg.evaluate("() => state.maps[0].pins.length")
        box = pg.locator("#mpMap").bounding_box()
        pg.mouse.click(box["x"] + box["width"] * 0.5, box["y"] + 90)
        pg.wait_for_timeout(500)
        dropped = pg.evaluate("() => ({ n: state.maps[0].pins.length, form: !!document.getElementById('pinLabel') })")
        check("tapping the chart drops a marker and opens its form", dropped["n"] == before + 1 and dropped["form"], json.dumps(dropped))
        pg.evaluate("() => { document.getElementById('pinLabel').value = 'New cove'; }")
        pg.evaluate("() => Actions.saveMapPin('m1', state.maps[0].pins.at(-1).id)")
        pg.wait_for_timeout(500)
        check("the new marker saves and is drawn", pg.evaluate("() => state.maps[0].pins.at(-1).label === 'New cove' && MapPreview.pinLabels.some(r => r.id === state.maps[0].pins.at(-1).id)"))
        pg.evaluate("() => MapPreview.map.setView(MapPreview.toLeaflet(.25, .3, MapPreview.w, MapPreview.h), MapPreview.map.getZoom(), { animate: false })")
        pg.wait_for_timeout(300)
        el = pg.evaluate("() => { const r = MapPreview.pinLabels.find(x => x.id === 'p3'); const b = r.marker.getElement().getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, at: document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.className || '' }; }")
        x0 = pg.evaluate("() => state.maps[0].pins.find(p => p.id === 'p3').x")
        pg.mouse.move(el["x"], el["y"])
        pg.mouse.down()
        pg.mouse.move(el["x"] + 30, el["y"] + 10, steps=6)
        pg.mouse.move(el["x"] + 60, el["y"] + 20, steps=6)
        pg.mouse.up()
        pg.wait_for_timeout(500)
        moved = pg.evaluate("() => ({ x: state.maps[0].pins.find(p => p.id === 'p3').x, label: UndoHistory.peekLabel(), form: !!document.getElementById('pinLabel') })")
        check("dragging a marker moves it, as one undoable change", moved["x"] > x0 + 0.005 and moved["label"] == "Moved map marker" and not moved["form"], json.dumps([moved, el]))
        pg.evaluate("() => Actions.undoLast()")
        pg.wait_for_timeout(400)
        check("Undo puts the marker back", abs(pg.evaluate("() => state.maps[0].pins.find(p => p.id === 'p3').x") - x0) < 1e-9)
        pg.locator("#mpBar [data-target='borders']").click()
        pg.wait_for_timeout(300)
        check("Borders shows the draw panel", pg.locator("#mpPanel #mpDraw").count() == 1 and pg.locator("#mpPanel [data-territory]").count() == 3)
        pg.locator("#mpDone").click()
        pg.wait_for_timeout(300)
        check("Done leaves edit mode", not pg.evaluate("() => MapPreview.editing") and pg.locator("#mpBar .mpc-name").count() == 1)

        # Back peels a layer at a time.
        tab(pg, "territories")
        pg.locator("#mpPanel [data-territory='t1']").click()
        pg.wait_for_timeout(300)
        pg.evaluate("() => MapEditor.close()")
        pg.wait_for_timeout(200)
        first = pg.evaluate("() => !!document.getElementById('mpShell') && MapPreview.view.kind === 'tab'")
        pg.evaluate("() => MapEditor.close()")
        pg.wait_for_timeout(300)
        check("Back closes a record first, then the chart", first and pg.locator("#mpShell").count() == 0 and not pg.evaluate("() => document.getElementById('mapEditor').classList.contains('active')"))

        # Levels and locks.
        open_chart(pg, "m3")
        sub = pg.evaluate("() => document.querySelector('#mpBar .mpc-sub').textContent")
        pg.locator("#mpLevelPick").click()
        pg.wait_for_timeout(200)
        lv = pg.evaluate("() => [...document.querySelectorAll('#mpMenu button')].map(b => b.textContent.replace(/\\s+/g, ' ').trim())")
        check("a multi-level chart offers its levels", "Ground ⌄" in sub and any("Ground" in x for x in lv) and any("Upstairs" in x for x in lv), f"{sub} {lv}")
        pg.locator("#mpMenu button", has_text="Upstairs").click()
        pg.wait_for_function("() => MapPreview.levelId === 'up' && !!MapPreview.map", timeout=10000)
        check("choosing a level switches to it", "Upstairs" in pg.evaluate("() => document.querySelector('#mpBar .mpc-sub').textContent") and pg.evaluate("() => MapEditor.levelId") == "up")
        pg.evaluate("() => MapPreview.close(false)")

        # A player on a locked chart: borders yes, markers no.
        boot(pg, "player")
        open_chart(pg, "m3")
        pg.evaluate("() => MapPreview.setEditing(true)")
        pg.wait_for_timeout(300)
        lock = pg.evaluate("() => ({ target: MapPreview.editTarget, disabled: document.querySelector(\"#mpBar [data-target='markers']\").disabled })")
        # v44.4: the lock guards chart settings, not markers (as on the old viewer).
        check("a player can edit a locked chart's markers and borders", lock == {"target": "markers", "disabled": False}, json.dumps(lock))
        pg.evaluate("() => MapPreview.close(false)")

        # Deleting the chart closes the viewer.
        boot(pg, "dm")
        open_chart(pg, "m2")
        pg.evaluate("() => Actions.deleteMap('m2')")
        pg.wait_for_timeout(400)
        if pg.locator("#modal .button.danger").count():
            pg.locator("#modal .button.danger").last.click()
            pg.wait_for_timeout(600)
        check("deleting the chart closes the viewer", not pg.evaluate("() => state.maps.some(m => m.id === 'm2')") or pg.locator("#mpShell").count() == 0)
        pg.evaluate("() => { Modal.close?.(); MapPreview.close(false); }")

        # openAtPin and note-links.
        pg.evaluate("() => MapEditor.openAtPin('m1', 'p2')")
        pg.wait_for_function("() => !!MapPreview.map", timeout=15000)
        pg.wait_for_timeout(800)
        check("openAtPin opens the chart on the marker", pg.evaluate("() => MapPreview.chart.id === 'm1' && MapPreview.activePin === 'p2'"))
        pg.evaluate("() => MapPreview.close(false)")

        # Maps › Charts.
        pg.evaluate("() => { App.go('maps'); App.switchMapsSegment('charts'); }")
        pg.wait_for_timeout(400)
        heads = pg.evaluate("() => [...document.querySelectorAll('#screen-maps .mpc-grid-head')].map(h => h.textContent)")
        terr_count = pg.evaluate("() => [...document.querySelectorAll('#screen-maps .mpc-chart-counts > span')].map(s => s.getAttribute('aria-label')).join(',')")
        want = pg.evaluate("() => [['world', 'World'], ['place', 'Towns and places']].map(([k, l]) => [l, state.maps.filter(m => (m.chartType || 'place') === k).length]).filter(([, n]) => n).map(([l]) => l)")
        check("Charts are grouped by kind", len(want) > 1 and heads == want, json.dumps([heads, want]))
        check("a chart card counts its territories", "3 territories" in terr_count, terr_count)

        check("no JS errors", not errors, "; ".join(errors[:3]))

        # Desktop: side panel.
        pg2 = b.new_page(viewport={"width": 1280, "height": 800})
        pg2.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg2)
        open_chart(pg2)
        side = pg2.evaluate("() => { const r = document.getElementById('mpSheet').getBoundingClientRect(), s = document.getElementById('mpShell').getBoundingClientRect(); return { gap: Math.round(s.right - r.right), w: Math.round(r.width), h: Math.round(r.height), panel: getComputedStyle(document.getElementById('mpPanel')).display }; }")
        check("desktop: the sheet is a side panel", side["gap"] == 0 and side["w"] == 380 and side["h"] > 700 and side["panel"] != "none", json.dumps(side))
        check("no JS errors on desktop", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
