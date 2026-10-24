#!/usr/bin/env python3
"""
tools/v4413-check.py — v44.13 (Alex: "viewing the people who live at a place
is pretty important and it's hidden away and does not look good").

  1  a chart has a People tab with a count: everyone located at the chart's
     own place first, then at each marker's place, grouped under the place
  2  each person is a row with a round portrait (or initial), name, role and
     attitude; the dead sort last and say so; secrets stay hidden from players
  3  tapping a person opens them; tapping a group's place opens the place
  4  a marker's sheet lists the first people there, and See all opens the
     People tab at that place
  5  a chart with no one shows a plain note; bastion plans have no People tab

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4413-check.py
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
  state.locations = [{ id: 'l1', name: 'Island of Empty Eyes', kind: 'Island' }, { id: 'l2', name: 'Tideborn Manor', kind: 'Holding' },
                     { id: 'l3', name: 'Calamari Cove', kind: 'Settlement' }];
  state.npcs = [
    { id: 'n1', name: 'Odessa Requeno', job: 'Entertainer', race: 'Human', attitude: 'Helpful', location: 'Island of Empty Eyes', imageUrl: img },
    { id: 'n2', name: 'Bosun Grell', job: 'Cook', attitude: 'Friendly', location: 'Island of Empty Eyes' },
    { id: 'n3', name: 'Old Marrow', job: 'Gardener', attitude: 'Neutral', location: 'Island of Empty Eyes', status: 'Dead' },
    { id: 'n4', name: 'Secret Spy', job: 'Maid', attitude: 'Hostile', location: 'Island of Empty Eyes', secret: true, visible: false, secretKnownBy: [] },
    ...['Ada','Bram','Cora','Dain','Esk','Fenn'].map((n, i) => ({ id: 'm' + i, name: n + ' Tideborn', job: 'Servant', attitude: 'Friendly', location: 'Tideborn Manor' })),
    { id: 'x1', name: 'Elsewhere Ed', location: 'Port Peril' }];
  state.maps = [
   { id: 'm1', name: 'Island of Empty Eyes', chartType: 'place', imageUrl: img, pins: [
     { id: 'p1', label: 'Tideborn Manor', x: .4, y: .5, kind: 'poi' }, { id: 'p2', label: 'Calamari Cove', x: .6, y: .6, kind: 'poi' } ] },
   { id: 'm2', name: 'Empty Rock', chartType: 'place', imageUrl: img, pins: [{ id: 'r1', label: 'Nothing', x: .5, y: .5, kind: 'poi' }] },
   { id: 'm3', name: 'Fort Hazard', chartType: 'bastion', bastionId: 'b1', imageUrl: img, pins: [{ id: 'f1', label: 'Gatehouse', x: .5, y: .5, kind: 'defence' }] }];
  state.territories = []; state.territoryEvents = []; state.factionColours = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('maps'); }"""

GROUPS = """() => [...document.querySelectorAll('#mpPanel .mpc-people-group')].map(g => ({
  place: g.querySelector('.mpc-group-h .mpc-link')?.textContent.replace('›', '').trim(),
  people: [...g.querySelectorAll('.mpc-person')].map(r => ({ name: r.querySelector('.mpc-row-name')?.firstChild?.textContent.trim(),
    sub: r.querySelector('.mpc-row-sub')?.textContent.trim() || '', tag: r.querySelector('.mpc-tag')?.textContent.trim() || '',
    img: !!r.querySelector('.mpc-face img'), round: getComputedStyle(r.querySelector('.mpc-face')).borderRadius })) }))"""


def boot(pg, who="dm"):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof MapPreview !== 'undefined'", timeout=20000)
    pg.wait_for_timeout(600)
    pg.evaluate(SEED, who)
    pg.wait_for_timeout(400)


def open_chart(pg, mid):
    pg.evaluate(f"() => MapEditor.open('{mid}')")
    pg.wait_for_function(f"() => MapPreview.chart?.id === '{mid}' && !!MapPreview.map", timeout=15000)
    pg.wait_for_timeout(600)


def tabs(pg):
    return pg.evaluate("() => [...document.querySelectorAll('#mpTabs [data-tab]')].map(b => b.textContent.trim().replace(/\\s+/g, ' '))")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        boot(pg)
        open_chart(pg, "m1")
        t = tabs(pg)
        check("1 the chart has a People tab with its count", "People 10" in t and t.index("People 10") == 1, str(t))
        pg.click("#mpTab-people")
        pg.wait_for_timeout(400)
        g = pg.evaluate(GROUPS)
        check("1 the chart's own place first, then the markers' places", [x["place"] for x in g] == ["Island of Empty Eyes", "Tideborn Manor"], str([x["place"] for x in g]))
        first = g[0]["people"] if g else []
        check("1 everyone located there is listed", [x["name"] for x in first] == ["Bosun Grell", "Odessa Requeno", "Secret Spy", "Old Marrow"], str([x["name"] for x in first]))
        check("1 places with no one are left out, as is anyone elsewhere", "Calamari Cove" not in [x["place"] for x in g] and "Elsewhere Ed" not in str(g))
        odessa = next((x for x in first if x["name"] == "Odessa Requeno"), {})
        check("2 a person has a round portrait, role and attitude", odessa.get("img") and odessa.get("round") in ("999px", "50%") and odessa.get("sub") == "Entertainer · Human" and odessa.get("tag") == "Helpful", str(odessa))
        check("2 without a portrait, an initial", pg.evaluate("() => [...document.querySelectorAll('#mpPanel .mpc-person')].find(r => r.textContent.includes('Bosun'))?.querySelector('.mpc-face')?.textContent.trim()") == "B")
        check("2 the dead sort last and say so", first[-1:] and first[-1]["name"] == "Old Marrow" and first[-1]["tag"] == "Dead")
        check("2 the DM sees a secret person, marked DM only", pg.evaluate("() => [...document.querySelectorAll('#mpPanel .mpc-person')].find(r => r.textContent.includes('Secret Spy'))?.querySelector('.mpc-secret')?.textContent") == "DM only")
        check("1 eight or more people get a search", pg.locator("#mpPeopleFind").count() == 1)
        pg.fill("#mpPeopleFind", "cook")
        pg.wait_for_timeout(300)
        g2 = pg.evaluate(GROUPS)
        check("1 the search finds by role", [p2["name"] for x in g2 for p2 in x["people"]] == ["Bosun Grell"], str(g2))
        pg.fill("#mpPeopleFind", "")
        pg.wait_for_timeout(300)
        if OUT:
            pg.evaluate("() => MapPreview.setSheet('full')")
            pg.wait_for_timeout(400)
            pg.screenshot(path=os.path.join(OUT, "v4413-people.png"))
            pg.evaluate("() => MapPreview.setSheet('half')")

        pg.locator("#mpPanel .mpc-person", has_text="Odessa").click()
        pg.wait_for_timeout(500)
        title = pg.evaluate("() => document.querySelector('#modal.active, #modal.open, #modal')?.innerText.slice(0, 200) || ''")
        check("3 tapping a person opens them", "Odessa Requeno" in title, title[:80])
        pg.evaluate("() => Modal.close()")
        pg.wait_for_timeout(300)

        pg.evaluate("() => { MapPreview.focusPin('p1', false); MapPreview.markerSheet('p1'); }")
        pg.wait_for_timeout(400)
        here = pg.evaluate("() => [...document.querySelectorAll('#mpPanel .mpc-here .mpc-person .mpc-row-name')].map(x => x.textContent.trim())")
        check("4 a marker's sheet lists the first four people there", here == ["Ada Tideborn", "Bram Tideborn", "Cora Tideborn", "Dain Tideborn"], str(here))
        if OUT:
            pg.screenshot(path=os.path.join(OUT, "v4413-marker.png"))
        pg.click("#mpPeopleAll")
        pg.wait_for_timeout(400)
        st = pg.evaluate("() => ({ tab: MapPreview.tab, top: (() => { const p = document.getElementById('mpPanel'), g = p.querySelector('[data-people-place=\"l2\"]'); return g ? Math.abs((g.offsetTop - p.offsetTop) - p.scrollTop) : -1; })() })")
        check("4 See all opens People at that place", st["tab"] == "people" and 0 <= st["top"] <= 12, str(st))
        pg.evaluate("() => MapPreview.markerSheet('p2')")
        pg.wait_for_timeout(300)
        check("4 a marker whose place has no one shows no People here", pg.locator("#mpPanel .mpc-here").count() == 0)

        pg.evaluate("() => MapEditor.open('m2')")
        pg.wait_for_function("() => MapPreview.chart?.id === 'm2'", timeout=15000)
        pg.wait_for_timeout(500)
        pg.evaluate("() => { MapPreview.tab = 'people'; MapPreview.view = { kind: 'tab' }; MapPreview.renderTabs(); MapPreview.renderPanel(); }")
        pg.wait_for_timeout(300)
        check("5 a chart with no one says so", "No one in the Codex lives at a place on this chart yet" in pg.inner_text("#mpPanel") and "People 0" in tabs(pg))
        pg.evaluate("() => MapEditor.open('m3')")
        pg.wait_for_function("() => MapPreview.chart?.id === 'm3'", timeout=15000)
        pg.wait_for_timeout(500)
        check("5 a bastion plan has no People tab", not any(x.startswith("People") for x in tabs(pg)), str(tabs(pg)))

        # players: secrets stay hidden
        boot(pg, "player")
        open_chart(pg, "m1")
        check("2 a player never sees a secret person", pg.evaluate("() => MapPreview.peopleOf(state.locations[0]).map(n => n.id)") == ["n2", "n1", "n3"])
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
