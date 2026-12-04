#!/usr/bin/env python3
"""
tools/v4632-check.py — v46.32 two of Alex's small bugs (82-record-sheet.js, 69-maps-places.css).

  1  deleting a person from their sheet closes the sheet (it stayed open, showing someone
     who no longer existed); Undo brings them back
  2  the same for a quest
  3  a delete that asks first (a ship with a picture) is left to its own dialog
  4  Maps › Places at 1280px: "Pinned" and "All places · A–Z" each span the whole row,
     and the first place under each starts below its heading
  5  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4632-check.py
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


GATE = """() => { const dm = App.dmRosterEntry();
  App.setCookie(Campaign.localKey(ACCESS_COOKIE), Campaign.accessHash(), ACCESS_TTL_HOURS);
  App.setCookie(Campaign.localKey(PLAYER_COOKIE), dm.name, PLAYER_TTL_HOURS);
  state.settings.playerName = dm.name;
  const g = document.getElementById('accessGate'); if (g && g.classList.contains('active')) { g.classList.remove('active'); App.startApp(); }
  document.querySelectorAll('.player-gate').forEach(x => x.classList.remove('active')); }"""
OPEN = "() => !!document.querySelector('#modal .rs-actions') && document.getElementById('modalBackdrop').classList.contains('active')"


def boot(b, width):
    pg = b.new_page(viewport={"width": width, "height": 844 if width < 900 else 800}, reduced_motion="reduce")
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AppNav !== 'undefined'", timeout=20000)
    pg.wait_for_timeout(400)
    pg.evaluate(GATE)
    pg.wait_for_timeout(800)
    return pg, errs


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg, errs = boot(b, 390)

        # 1
        pg.evaluate("async () => { state.npcs.push({ id: 'n-del', name: 'Doomed Dan', status: 'Alive', location: 'Port Peril' }); await Actions.commit('Added NPC', {}); App.setCodexOverviewType('npc'); App.openNpc('n-del'); }")
        pg.wait_for_timeout(600)
        check("1 the person's sheet is open", pg.evaluate(OPEN))
        pg.click("#modal .rs-actions button.danger")
        pg.wait_for_timeout(900)
        r = pg.evaluate("() => ({ gone: !state.npcs.some(n => n.id === 'n-del'), open: document.getElementById('modalBackdrop').classList.contains('active'), title: document.getElementById('modalTitle')?.textContent || '' })")
        check("1 deleting them closes the sheet", r["gone"] and not r["open"], json.dumps(r))
        pg.evaluate("() => Actions.undoLast()")
        pg.wait_for_timeout(900)
        check("1 Undo brings them back", pg.evaluate("() => state.npcs.some(n => n.id === 'n-del')"))
        pg.evaluate("() => Modal.close()")

        # 2
        pg.evaluate("() => { state.quests.push({ id: 'q-del', title: 'Doomed errand', status: 'Active' }); Utils.invalidateDerivedCaches(); App.openQuest('q-del'); }")
        pg.wait_for_timeout(600)
        pg.click("#modal .rs-actions button.danger")
        pg.wait_for_timeout(900)
        r = pg.evaluate("() => ({ gone: !state.quests.some(q => q.id === 'q-del'), open: document.getElementById('modalBackdrop').classList.contains('active') })")
        check("2 a quest's sheet closes too", r["gone"] and not r["open"], json.dumps(r))

        # 3 a delete that asks first and is cancelled leaves the sheet alone
        pg.evaluate("() => { state.ships = state.ships || []; state.ships.push({ id: 's-ask', name: 'Kept Ketch', imageUrl: 'https://example.invalid/k.webp', imagePath: 'x/ships/s-ask.webp' }); Utils.invalidateDerivedCaches(); App.openShip('s-ask'); }")
        pg.wait_for_timeout(600)
        before = pg.evaluate("() => document.getElementById('modalTitle')?.textContent || ''")
        pg.click("#modal .rs-actions button.danger")
        pg.wait_for_timeout(600)
        asked = pg.evaluate("() => !!document.querySelector('#modal .confirm-actions')")
        if asked:
            pg.click("#modal .confirm-actions .secondary")
            pg.wait_for_timeout(600)
        r = pg.evaluate("() => ({ kept: state.ships.some(s => s.id === 's-ask'), title: document.getElementById('modalTitle')?.textContent || '', open: document.getElementById('modalBackdrop').classList.contains('active') })")
        check("3 a delete that asks first is left to its own dialog (nothing deleted, nothing closed)", r["kept"] and r["open"] and r["title"] != before, json.dumps({"asked": asked, **r, "before": before}))
        errors += errs
        pg.close()

        # 4
        pg, errs = boot(b, 1280)
        pg.evaluate("""() => { const names = ['Aldermere', 'Bracken Cay', 'Corsair Rock', 'Driftwood', 'Eelgrass', 'Fogwater'];
          names.forEach((n, i) => state.locations.push({ id: 'pl' + i, name: n, kind: 'Island', pinned: i < 3 }));
          Utils.invalidateDerivedCaches(); App.go('maps'); App.switchMapsSegment('places'); }""")
        pg.wait_for_function("() => typeof mapsSegment !== 'undefined' && mapsSegment === 'places' && !!document.querySelector('#screen-maps .place-list')", timeout=6000)
        pg.wait_for_timeout(700)
        g = pg.evaluate("""() => { const list = document.querySelector('#screen-maps .place-list');
          const lr = list.getBoundingClientRect();
          const heads = [...list.querySelectorAll(':scope > .mpp-head')].map(h => { const r = h.getBoundingClientRect(); const next = h.nextElementSibling?.getBoundingClientRect();
            return { text: h.textContent, w: Math.round(r.width), listW: Math.round(lr.width), below: next ? next.top >= r.bottom - 1 : null }; });
          return { cols: getComputedStyle(list).gridTemplateColumns.split(' ').length, heads }; }""")
        check("4 the list has more than one column here", g["cols"] >= 2, json.dumps(g))
        check("4 both headings show", [h["text"] for h in g["heads"]] == ["Pinned", "All places · A–Z"], json.dumps(g["heads"]))
        check("4 each heading spans the row, and its places start below it",
              all(abs(h["w"] - h["listW"]) <= 6 and h["below"] for h in g["heads"]), json.dumps(g["heads"]))
        errors += errs
        pg.close()

        check("5 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
