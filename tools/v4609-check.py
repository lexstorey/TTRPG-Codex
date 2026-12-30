#!/usr/bin/env python3
"""
tools/v4609-check.py — v46.9 (Alex: a top tab sometimes opens the new page
but the tab strip still lights the old one; Ship showed Loadout under a lit
Actions, Calendar showed Events under a lit Calendar).

Runs with motion ON, as a phone does: 43 runs pane switches in a view
transition, which is what made the strip read the old pane.

  1  Ship: every strip tab lights itself and shows its pane, in turn and
     straight after another tap
  2  Calendar: Calendar ⇄ Events ⇄ Crafting light the tab that is showing
  3  Table: the same for its five tabs
  4  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4609-check.py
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


LIT = "() => ({ lit: document.querySelector('#groupStrip .gs-tab.is-on')?.textContent.trim(), here: AppNav.here().channel })"


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="no-preference")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof GroupStrip !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = ''; Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true); App.selectPlayer(App.dmRosterEntry().name); }")

        def run(group, tabs, label):
            pg.evaluate(f"() => AppNav.openGroup('{group}')"); pg.wait_for_timeout(700)
            bad = []
            for quick in (False, True):
                for t in tabs:
                    pg.click(f"#groupStrip .gs-tab:text-is('{t}')")
                    pg.wait_for_timeout(120 if quick else 700)
                if quick:
                    pg.wait_for_timeout(700)
                    s = pg.evaluate(LIT)
                    if s["lit"] != tabs[-1]: bad.append(["after quick taps", s])
            for t in tabs:
                pg.click(f"#groupStrip .gs-tab:text-is('{t}')"); pg.wait_for_timeout(700)
                s = pg.evaluate(LIT)
                if s["lit"] != t: bad.append([t, s])
            check(label, not bad, json.dumps(bad[:3]))

        run("ship", ["Loadout", "Battle", "Stores", "Helm", "Loadout", "Fleet", "Favour", "Battle"], "1 Ship: the lit tab is the page showing")
        run("calendar", ["Events", "Calendar", "Crafting", "Events", "Calendar"], "2 Calendar: the lit tab is the page showing")
        run("table", ["Next game", "Logs", "Dice", "Coins", "Docs", "Party"], "3 Table: the lit tab is the page showing")

        check("4 no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
