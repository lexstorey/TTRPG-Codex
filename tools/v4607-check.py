#!/usr/bin/env python3
"""
tools/v4607-check.py — v46.7 Maps › Places from the "Maps screen redesign"
canvas (design/maps-screen, Places board).

  1  pinned places sit under "Pinned", the rest under "All places · A–Z"
  2  names with no place entry fold into "Named in the Codex, no entry yet ·
     N", closed until opened, and still open their place sheet
  3  the search field carries the magnifier and still searches
  4  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4607-check.py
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


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  Store.saveCloud = async () => true; App.selectPlayer(App.dmRosterEntry().name);
  state.locations = [{ id: 'l1', name: 'Port Peril', region: 'Shackles', kind: 'Settlement', pinned: true }, { id: 'l2', name: 'Bag Island', region: 'Shackles', kind: 'Island' },
    { id: 'l3', name: 'Quent', region: 'Shackles', kind: 'Settlement' }];
  state.npcs.push({ id: 'g1', name: 'Ghost Teller', status: 'Alive', location: 'Nowhere Cove' });
  await Actions.commit('Seeded places'); }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof MapsPlaces !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SEED); pg.wait_for_timeout(300)
        pg.evaluate("() => { App.go('maps'); App.switchMapsSegment('places'); }")
        pg.wait_for_function("() => typeof mapsSegment !== 'undefined' && mapsSegment === 'places' && !!document.querySelector('.place-list')", timeout=5000)
        pg.wait_for_timeout(400)

        # 1
        order = pg.evaluate("() => [...document.querySelectorAll('#screen-maps .place-list > *')].map(e => e.classList.contains('mpp-head') ? '# ' + e.textContent : (e.querySelector('.lrow-title, .codex-row-title, b')?.textContent || e.textContent).trim().split('\\n')[0])")
        check("1 Pinned, then All places · A–Z", order[:2] == ["# Pinned", "Port Peril"] and order[2] == "# All places · A–Z" and "Bag Island" in order[3], json.dumps(order))

        # 2
        g = pg.evaluate("() => { const d = document.querySelector('#screen-maps .mpp-ghosts'); return d ? { sum: d.querySelector('summary').textContent, open: d.open, rows: [...d.querySelectorAll('.loc-ghost-row')].map(r => r.textContent) } : null; }")
        check("2 names with no entry fold, closed", bool(g) and g["sum"].startswith("Named in the Codex, no entry yet · ") and not g["open"] and any("Nowhere Cove" in r for r in g["rows"]), json.dumps(g))
        check("2 none of them sit in the list", not pg.evaluate("() => !!document.querySelector('#screen-maps .place-list .loc-ghost-row')"))
        pg.click("#screen-maps .mpp-ghosts summary"); pg.wait_for_timeout(200)
        pg.locator("#screen-maps .mpp-ghosts .loc-ghost-row", has_text="Nowhere Cove").first.click(); pg.wait_for_timeout(500)
        check("2 one opens its place sheet", "Nowhere Cove" in pg.evaluate("() => document.querySelector('#modal')?.innerText || ''"))
        pg.evaluate("() => Modal.close()")

        # 3
        s = pg.evaluate("() => { const i = document.getElementById('placeSearchInput'); return { wrapped: !!i.closest('.mpp-search'), icon: !!i.closest('.mpp-search').querySelector('.cx-icon-search') }; }")
        check("3 the search field has the magnifier", s == {"wrapped": True, "icon": True}, json.dumps(s))
        pg.fill("#placeSearchInput", "quent"); pg.wait_for_timeout(600)
        names = pg.evaluate("() => [...document.querySelectorAll('#screen-maps .place-list .place-row')].map(r => r.textContent)")
        check("3 and still searches", len(names) == 1 and "Quent" in names[0], json.dumps(names))

        check("4 no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
