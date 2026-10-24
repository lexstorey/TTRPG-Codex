#!/usr/bin/env python3
"""
tools/v4424-check.py — v44.24 (Alex: on a place, "NPCs here 12" and "Quests
here 3" did nothing; seeing who is there meant opening the chart).

  1  on a place's sheet, "NPCs here" and "Quests here" are buttons
  2  NPCs here opens "People at <place>": a row per person with a round face
     (or initial), role and attitude; the dead last; secrets hidden from
     players and marked for the DM
  3  Quests here opens "Quests at <place>": open quests first, then done
  4  a row opens the record, and Back returns to the list
  5  it works the same when the place is reached from a marker's hold menu

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4424-check.py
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
  state.locations = [{ id: 'l1', name: 'Quent', kind: 'Settlement' }];
  state.npcs = [
    { id: 'n1', name: 'Tessa Fairwind', job: 'Pirate lord', race: 'Human', attitude: 'Friendly', location: 'Quent', imageUrl: img },
    { id: 'n2', name: 'Bosun Grell', job: 'Cook', attitude: 'Neutral', location: 'Quent' },
    { id: 'n3', name: 'Old Marrow', job: 'Gardener', location: 'Quent', status: 'Dead' },
    { id: 'n4', name: 'Secret Spy', job: 'Maid', attitude: 'Hostile', location: 'Quent', secret: true, visible: false, secretKnownBy: [] },
    { id: 'n5', name: 'Elsewhere Ed', location: 'Port Peril' }];
  state.quests = [
    { id: 'q1', title: 'The Old Debt', status: 'Completed', location: 'Quent' },
    { id: 'q2', title: 'Find the map', status: 'Active', location: 'Quent', giver: 'Tessa Fairwind' }];
  state.maps = [{ id: 'm1', name: 'Isles of the Shackles', chartType: 'world', imageUrl: img, pins: [{ id: 'p1', label: 'Quent', x: .5, y: .5, kind: 'port' }] }];
  await Actions.commit('Test seed'); App.go('maps'); }"""

ROWS = """() => [...document.querySelectorAll('#modal .place-list-row')].map(r => ({ name: r.querySelector('.place-list-name')?.firstChild?.textContent.trim(),
  sub: r.querySelector('.place-list-sub')?.textContent.trim() || '', tag: r.querySelector('.place-list-tag')?.textContent.trim() || '',
  face: r.querySelector('.place-list-face') ? (r.querySelector('.place-list-face img') ? 'img' : r.querySelector('.place-list-face').textContent.trim()) : '',
  round: r.querySelector('.place-list-face') ? getComputedStyle(r.querySelector('.place-list-face')).borderRadius : '', secret: !!r.querySelector('.place-list-secret') }))"""
TITLE = "() => (document.querySelector('#modalTitle')?.textContent || '').trim()"


def boot(pg, who="dm"):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof App.openPlaceList === 'function'", timeout=20000)
    pg.wait_for_timeout(600)
    pg.evaluate(SEED, who)
    pg.wait_for_timeout(400)


def fact(pg, label):
    return pg.locator(f"#modal .rs-fact:has(dt:text-is('{label}')) .fact-link")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        boot(pg)
        pg.evaluate("() => App.openLocation('l1')")
        pg.wait_for_timeout(500)
        n, q = fact(pg, "NPCs here"), fact(pg, "Quests here")
        check("1 NPCs here and Quests here are buttons", n.count() == 1 and q.count() == 1 and n.evaluate("e => e.tagName") == "BUTTON")
        check("1 they still show the counts", n.inner_text().startswith("4") and q.inner_text().startswith("2"), f"{n.inner_text()!r} {q.inner_text()!r}")
        box = n.bounding_box()
        check("1 a full-height tap target", bool(box) and box["height"] >= 44, str(box))

        n.click(); pg.wait_for_timeout(400)
        rows = pg.evaluate(ROWS)
        check("2 it opens People at Quent", pg.evaluate(TITLE) == "People at Quent", pg.evaluate(TITLE))
        check("2 everyone there, the dead last, nobody from elsewhere", [r["name"] for r in rows] == ["Bosun Grell", "Secret Spy", "Tessa Fairwind", "Old Marrow"], str([r["name"] for r in rows]))
        tessa = next((r for r in rows if r["name"] == "Tessa Fairwind"), {})
        check("2 a round face, role and attitude", tessa.get("face") == "img" and tessa.get("round") in ("999px", "50%") and tessa.get("sub") == "Pirate lord · Human" and tessa.get("tag") == "Friendly", str(tessa))
        check("2 without a picture, an initial", next(r for r in rows if r["name"] == "Bosun Grell")["face"] == "B")
        check("2 the dead say so", rows[-1]["tag"] == "Dead")
        check("2 the DM sees a secret person marked DM only", next(r for r in rows if r["name"] == "Secret Spy")["secret"])
        if OUT:
            pg.screenshot(path=os.path.join(OUT, "v4424-people.png"))

        pg.locator("#modal .place-list-row", has_text="Tessa Fairwind").click(); pg.wait_for_timeout(400)
        check("4 a row opens the person", "Tessa Fairwind" in pg.evaluate(TITLE) or "Tessa Fairwind" in pg.inner_text("#modal")[:200])
        pg.evaluate("() => Modal.back ? Modal.back() : document.querySelector('#modal .modal-back, #modal [aria-label=\"Back\"]')?.click()")
        pg.wait_for_timeout(400)
        check("4 Back returns to the list", pg.evaluate(TITLE) == "People at Quent", pg.evaluate(TITLE))

        pg.evaluate("() => App.openLocation('l1')"); pg.wait_for_timeout(400)
        fact(pg, "Quests here").click(); pg.wait_for_timeout(400)
        qrows = pg.evaluate(ROWS)
        check("3 it opens Quests at Quent, open quests first", pg.evaluate(TITLE) == "Quests at Quent" and [r["name"] for r in qrows] == ["Find the map", "The Old Debt"], str(qrows))
        check("3 a quest shows who gave it and its status", qrows[0]["sub"] == "From Tessa Fairwind" and qrows[0]["tag"] == "Active", str(qrows[0]))
        pg.locator("#modal .place-list-row", has_text="Find the map").click(); pg.wait_for_timeout(400)
        check("4 a quest row opens the quest", "Find the map" in pg.inner_text("#modal")[:300])
        pg.evaluate("() => Modal.close()"); pg.wait_for_timeout(300)

        # 5 — from the marker's hold menu
        pg.evaluate("() => MapEditor.open('m1')")
        pg.wait_for_function("() => MapPreview.chart?.id === 'm1' && !!MapPreview.map", timeout=15000)
        pg.wait_for_timeout(700)
        pg.evaluate("() => { const p = MapPreview.chart.pins[0]; MapPreview.openPinLocation(p); }")
        pg.wait_for_timeout(600)
        f = fact(pg, "NPCs here")
        check("5 from a marker's hold menu the count is a button too", f.count() == 1)
        if f.count():
            f.click(); pg.wait_for_timeout(400)
            check("5 and opens the people there", pg.evaluate(TITLE) == "People at Quent")
        pg.evaluate("() => { Modal.close(); while (MapPreview.isOpen()) MapEditor.close(); }")
        pg.wait_for_timeout(300)

        boot(pg, "player")
        pg.evaluate("() => App.openLocation('l1')"); pg.wait_for_timeout(400)
        fact(pg, "NPCs here").click(); pg.wait_for_timeout(400)
        prow = [r["name"] for r in pg.evaluate(ROWS)]
        check("2 a player never sees the secret person", "Secret Spy" not in prow and len(prow) == 3, str(prow))
        pg.evaluate("() => App.openLocation('l1')"); pg.wait_for_timeout(400)
        check("2 and the player's count matches what they can see", fact(pg, "NPCs here").inner_text().startswith("3"), fact(pg, "NPCs here").inner_text())
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
