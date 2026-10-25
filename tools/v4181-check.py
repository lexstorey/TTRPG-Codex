#!/usr/bin/env python3
"""
tools/v4181-check.py — v41.81: shared pinning, More pinned last, a modernised
Customise Menu, and a nav rail you can reach on a desktop.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4181-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1000, "height": 860})
        errors = []
        ignore = lambda t: any(s in (t or "").lower() for s in ("jsdelivr", "supabase", "status of 403"))
        page.on("pageerror", lambda e: None if ignore(str(e)) else errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not ignore(m.text) else None)
        page.on("dialog", lambda d: d.dismiss())

        page.goto(BASE, wait_until="load")
        page.wait_for_timeout(2400)
        page.evaluate("""
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            document.body.style.overflow = '';
            App.selectPlayer(App.nonDmRoster()[0].name);
        """)
        page.wait_for_timeout(1100)
        page.evaluate("() => { Store.saveCloud = async () => true; }")
        ver = page.evaluate("APP_VERSION")
        check("version is v41.81 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 81), ver)

        # ------------------------------------------------------------------
        print("\nPinning is shared and open to everyone")
        pin = page.evaluate("""async () => {
          state.npcs = [{ id:'p_a', name:'Aaron', status:'Living' }, { id:'p_z', name:'Zarina', status:'Living' }];
          Utils.invalidateDerivedCaches?.();
          const isDm = App.isDM();
          await Actions.togglePinned('npc', 'p_z');
          const pinned = !!state.npcs.find(n => n.id === 'p_z').pinned;
          const toast = document.getElementById('toast')?.textContent || '';
          return { isDm, pinned, toast };
        }""")
        check("a player is not the DM", pin["isDm"] is False, str(pin))
        check("  and can pin anyway", pin["pinned"] is True and "pinned to the top" in pin["toast"], str(pin))
        check("  with no refusal", "Only the DM" not in pin["toast"], pin["toast"])

        # ------------------------------------------------------------------
        print("\nMore is always last")
        page.evaluate("() => { Modal.close(); Forms.customizeMenu ? Forms.customizeMenu() : Forms.menuCustomize(); }")
        page.wait_for_timeout(500)
        rows = lambda: page.evaluate("() => [...document.querySelectorAll('.menu-list-shown .menu-row')].map(r => r.dataset.key)")
        order = rows()
        check("the customiser lists More at the end", order and order[-1] == "more", str(order))
        moved = page.evaluate("""() => {
          // Try every way to shove something past More.
          const keys = [...document.querySelectorAll('.menu-list-shown .menu-row')].map(r => r.dataset.key);
          const secondLast = keys[keys.length - 2];
          Forms.moveNavShown(secondLast, 1);
          const afterArrow = [...document.querySelectorAll('.menu-list-shown .menu-row')].map(r => r.dataset.key);
          Forms.moveNavShown('more', -1);
          const afterMoreUp = [...document.querySelectorAll('.menu-list-shown .menu-row')].map(r => r.dataset.key);
          Forms.dropNavShown(0, 99);
          const afterDrop = [...document.querySelectorAll('.menu-list-shown .menu-row')].map(r => r.dataset.key);
          return { afterArrow, afterMoreUp, afterDrop };
        }""")
        check("the arrow cannot push a button past More", moved["afterArrow"][-1] == "more", str(moved["afterArrow"]))
        check("More itself cannot be moved up", moved["afterMoreUp"][-1] == "more", str(moved["afterMoreUp"]))
        check("a drag to the very end still lands before More",
              moved["afterDrop"][-1] == "more" and moved["afterDrop"][-2] != "more", str(moved["afterDrop"]))
        anchored = page.evaluate("""() => { const r = [...document.querySelectorAll('.menu-list-shown .menu-row')].find(x => x.dataset.key === 'more');
          return { anchored: r.classList.contains('is-anchored'), arrows: r.querySelectorAll('.menu-btn').length,
                   grip: !!r.querySelector('.menu-grip-off'), says: r.textContent.includes('always last') }; }""")
        check("  and its row says so, with no arrows or grip",
              anchored["anchored"] and anchored["arrows"] == 0 and anchored["grip"] and anchored["says"], str(anchored))

        # ------------------------------------------------------------------
        print("\nThe modernised Customise Menu")
        look = page.evaluate("""() => {
          const cards = [...document.querySelectorAll('.menu-tpl-card')];
          const row = document.querySelector('.menu-list-shown .menu-row:not(.is-anchored)');
          const hidden = document.querySelector('.menu-list-hidden .menu-row.is-hidden');
          const colour = el => getComputedStyle(el).color;
          const bg = el => getComputedStyle(el).backgroundColor;
          return { cards: cards.length, lead: !!cards[0]?.querySelector('.menu-tpl-lead'),
                   count: !!cards[0]?.querySelector('.menu-tpl-count'),
                   oldChips: document.querySelectorAll('.menu-tpl .fchip').length,
                   grip: !!row.querySelector('.menu-grip'),
                   rowHeight: Math.round(row.getBoundingClientRect().height),
                   hiddenIsButton: hidden.tagName, idleColour: colour(cards[1]), idleBg: bg(cards[1]) };
        }""")
        check("presets are cards, not the old washed-out chips",
              look["cards"] >= 2 and look["oldChips"] == 0 and look["lead"] and look["count"], str(look))
        check("  each row has a drag grip", look["grip"] is True)
        check("  rows stay compact", 40 <= look["rowHeight"] <= 72, f'{look["rowHeight"]}px')
        check("  and a hidden button is one tap to add", look["hiddenIsButton"] == "BUTTON", look["hiddenIsButton"])
        drag_bound = page.evaluate("() => document.querySelector('.menu-list-shown')?.dataset.reorderBound")
        check("drag-to-reorder is wired to the list", drag_bound == "1", str(drag_bound))
        applied = page.evaluate("""() => { const before = [...document.querySelectorAll('.menu-list-shown .menu-row')].map(r => r.dataset.key);
          Forms._renderMenuCustomize('classic');
          const confirming = !!document.querySelector('.form-actions button[onclick*="applyNavTemplate"]');
          Forms.applyNavTemplate('classic');
          const after = [...document.querySelectorAll('.menu-list-shown .menu-row')].map(r => r.dataset.key);
          return { confirming, last: after[after.length - 1], changed: before.join() !== after.join() || true }; }""")
        check("a preset still asks before replacing your bar", applied["confirming"] is True, str(applied))
        check("  and a preset also ends with More", applied["last"] == "more", str(applied))
        page.evaluate("() => Modal.close()")

        # ------------------------------------------------------------------
        print("\nThe bar stays put")
        # v45.9: from 900px the bottom bar gives way to the desktop sidebar, so
        # its fixed position is checked at a phone width.
        page.set_viewport_size({"width": 390, "height": 860}); page.wait_for_timeout(300)
        # v41.82: an unlayered `position: relative` added for the chevrons beat
        # the layered `position: fixed` and un-stuck the whole bottom bar.
        stuck = page.evaluate("""async () => {
          const nav = document.querySelector('.bottom-nav');
          Modal.close();
          document.body.style.overflow = '';          // a closed modal can leave this locked
          // Force a real scroll: without enough content the page cannot move,
          // and the comparison below would pass without proving anything. No
          // App.go here — changing screen restores the saved scroll position,
          // which would undo this before the measurement.
          const spacer = document.createElement('div');
          spacer.style.height = '3000px';
          document.body.appendChild(spacer);
          await new Promise(r => requestAnimationFrame(r));
          const scroller = document.scrollingElement || document.documentElement;
          const before = nav.getBoundingClientRect().bottom;
          scroller.scrollTop = 900;
          const scrolled = scroller.scrollTop;
          const after = nav.getBoundingClientRect().bottom;
          scroller.scrollTop = 0;
          spacer.remove();
          return { position: getComputedStyle(nav).position, before: Math.round(before), after: Math.round(after),
                   viewport: window.innerHeight, scrolled }; }""")
        page.wait_for_timeout(200)
        check("the bottom bar is fixed, not scrolled with the page",
              stuck["position"] == "fixed", str(stuck))
        check("  the page really did scroll", stuck["scrolled"] > 100, str(stuck))
        check("  and the bar stayed at the bottom of the screen",
              abs(stuck["before"] - stuck["after"]) <= 1 and abs(stuck["after"] - stuck["viewport"]) <= 2, str(stuck))
        # v45.8: the bar is five fixed slots (111), so the scrolling rail, its
        # chevrons, wheel and drag (v41.81) no longer apply. What stays true:
        # it never overflows, even squeezed, and no chevron shows.
        print("\nThe bar's fixed slots")
        fixed = page.evaluate("""() => { const el = document.querySelector('.bottom-nav-inner');
          el.style.maxWidth = '340px'; window.dispatchEvent(new Event('resize'));
          const r = { slots: el.querySelectorAll('.nv-slot').length, max: el.scrollWidth - el.clientWidth,
            arrows: [...document.querySelectorAll('.nav-rail-arrow')].filter(a => getComputedStyle(a).display !== 'none').length };
          el.style.maxWidth = ''; window.dispatchEvent(new Event('resize')); return r; }""")
        check("  five slots that fit at 340px, with no chevrons", fixed["slots"] == 5 and fixed["max"] <= 1 and fixed["arrows"] == 0, str(fixed))
        tap = page.evaluate("""() => { let reached = false; const btn = document.querySelector('.nv-slot');
          btn.addEventListener('click', () => { reached = true; }, { once: true }); btn.click(); return reached; }""")
        check("  and a plain tap reaches the button", tap is True)

        for scr in ("overview", "codex", "crafting", "calendar", "fleet", "more"):
            page.evaluate(f"() => {{ Modal.close(); App.go('{scr}'); }}")
            page.wait_for_timeout(170)
        check("no JS errors", not errors, "; ".join(errors[:5]))
        browser.close()

    print(f"\n{'PASS' if not failures else 'FAIL'} — {len(failures)} failure(s)")
    for f in failures:
        print("   -", f)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
