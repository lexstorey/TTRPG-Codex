#!/usr/bin/env python3
"""
tools/v4407-check.py — v44.7: the Maps search and tabs stay put.

  On Maps › Charts and Maps › Places the search, the section tabs (and on
  Places the region chips) stay at the top of the screen while the list
  scrolls, as the Codex's search and category rail do; typing in the
  search keeps the keyboard.

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4407-check.py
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
  const names = Array.from({ length: 16 }, (_, i) => 'Place ' + String.fromCharCode(65 + i));
  state.locations = names.map((n, i) => ({ id: 'l' + i, name: n, kind: 'Settlement', region: i % 2 ? 'Shackles' : 'Fever Sea' }));
  state.maps = names.map((n, i) => ({ id: 'c' + i, name: n, chartType: i ? 'place' : 'world', imageUrl: img, pins: [] }));
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('maps'); }"""

STICKY = """() => { const s = document.querySelector('#screen-maps .mpc-maps-sticky'); if (!s) return null;
  return { top: Math.round(s.getBoundingClientRect().top), scrolled: Math.round(scrollY), position: getComputedStyle(s).position,
    kids: [...s.children].map(c => c.matches('.filter-rail') ? 'search' : c.getAttribute('aria-label')) }; }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.wait_for_timeout(700)
        pg.evaluate(SEED)
        pg.wait_for_timeout(400)
        for seg, kids in (("charts", ["search", "Maps sections"]), ("places", ["search", "Maps sections", "Region filter"])):
            pg.evaluate(f"() => App.switchMapsSegment('{seg}')")
            # The switch runs inside a view transition (43-motion.js), a frame later.
            pg.wait_for_function(f"() => mapsSegment === '{seg}'", timeout=5000)
            pg.evaluate("() => window.scrollTo(0, 0)")
            pg.wait_for_timeout(300)
            pg.mouse.wheel(0, 1500)
            pg.wait_for_timeout(500)
            got = pg.evaluate(STICKY)
            # v45.8.1: the campaign bar stays put too, so "the top" is just under
            # it: --shell-h, the measured height of the sticky header (112).
            shell = pg.evaluate("() => Math.round(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shell-h')) || 0)")
            check(f"Maps › {seg.title()}: search and tabs stay at the top, under the campaign bar, after scrolling",
                  bool(got) and got["position"] == "sticky" and abs(got["top"] - shell) <= 1 and got["scrolled"] > 200 and got["kids"] == kids, json.dumps({**got, "shell": shell}))
        pg.click("#placeSearchInput")
        pg.keyboard.type("Place B")
        pg.wait_for_timeout(400)
        typed = pg.evaluate("() => ({ focus: document.activeElement?.id, value: placeSearchInput.value, rows: document.querySelectorAll('#screen-maps .lrow').length })")
        check("typing in the search keeps the keyboard and filters", typed == {"focus": "placeSearchInput", "value": "Place B", "rows": 1}, json.dumps(typed))
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
