#!/usr/bin/env python3
"""
tools/v4620-check.py — v46.20 (Alex: "I can't click into the picture of items in the Codex").

The item sheets (ship loot and player items, 08b) handed recordSheet their
picture with no onclick, so neither the thumbnail nor the large picture
could be opened. They now open AppImageViewer.single, as the character,
ship, handout and place sheets do.

  1 ship loot: tapping the large picture opens the full-screen viewer on it
  2 ship loot: so does the thumbnail beside the name
  3 player item: the same two
  4 an item without a picture shows no picture button
  5 no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4620-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
PIC = "assets/img/shackles-map-seed.webp"
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE)
        pg.wait_for_function("() => !!state && typeof AppNav !== 'undefined' && typeof AppImageViewer !== 'undefined'")
        pg.wait_for_timeout(600)
        pg.evaluate("""pic => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
          App.selectPlayer(App.dmRosterEntry().name);
          const owner = (state.roster || []).find(r => r.name !== App.dmRosterEntry().name) || state.roster[0];
          state.loot = (state.loot || []).concat([{ id: 'v4620-loot', name: 'Fixture cutlass', type: 'Weapon', qty: 1, rarity: 'uncommon', imageUrl: pic },
                                                  { id: 'v4620-bare', name: 'Fixture rope', type: 'Gear', qty: 1 }]);
          state.playerItems = (state.playerItems || []).concat([{ id: 'v4620-item', name: 'Fixture knife', type: 'Weapon', qty: 1, owner: owner.name, rarity: 'uncommon', imageUrl: pic }]);
          App.go('codex'); }""", PIC)
        pg.wait_for_timeout(400)

        def tap(opener, sel):
            pg.evaluate("() => { try { AppImageViewer.close(); } catch (e) {} Modal.close && Modal.close(); }")
            pg.wait_for_timeout(250)
            pg.evaluate(opener)
            pg.wait_for_timeout(400)
            el = pg.query_selector(f"#modal {sel}")
            if not el:
                return False, f"no {sel} on the sheet"
            el.click()
            pg.wait_for_timeout(700)
            shown = pg.evaluate("""pic => { const imgs = [...document.querySelectorAll('.pswp img, .app-image-viewer img, [class*="viewer"] img')]
              .filter(i => i.getBoundingClientRect().width > 200 && (i.currentSrc || i.src).includes(pic.split('/').pop()));
              return { active: !!AppImageViewer.active, big: imgs.length }; }""", PIC)
            return shown["active"] and shown["big"] > 0, str(shown)

        ok, d = tap("() => App.openLoot('v4620-loot')", "button.rs-media")
        check("1 ship loot: the large picture opens full screen", ok, d)
        ok, d = tap("() => App.openLoot('v4620-loot')", "button.rs-thumb")
        check("2 ship loot: the thumbnail opens it too", ok, d)
        ok, d = tap("() => App.openPlayerItem('v4620-item')", "button.rs-media")
        check("3 player item: the large picture opens full screen", ok, d)
        ok, d = tap("() => App.openPlayerItem('v4620-item')", "button.rs-thumb")
        check("3 player item: the thumbnail opens it too", ok, d)

        pg.evaluate("() => { try { AppImageViewer.close(); } catch (e) {} Modal.close && Modal.close(); }")
        pg.wait_for_timeout(250)
        pg.evaluate("() => App.openLoot('v4620-bare')")
        pg.wait_for_timeout(400)
        check("4 an item without a picture shows no picture button", pg.evaluate("() => !document.querySelector('#modal .rs-media, #modal button.rs-thumb')"))
        check("5 no script errors", not errs, "; ".join(errs[:3]))
        b.close()
    print()
    if failures:
        print(f"{len(failures)} FAILED")
        sys.exit(1)
    print("all passed")


if __name__ == "__main__":
    main()
