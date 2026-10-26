#!/usr/bin/env python3
"""
tools/v4608-check.py — v46.8 (Alex: a second tap on a bottom button whose
menu is open closes it).

  1  the lit button's first tap opens its channels
  2  a second tap on the same button closes them
  3  a third opens them again; another group's button still goes there
  4  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4608-check.py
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


OPEN = "() => CampaignBar.current() === 'channels' && !document.getElementById('cbSheet').hidden"


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AppNav !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = ''; Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true); App.selectPlayer(App.dmRosterEntry().name); AppNav.openGroup('codex'); }")
        pg.wait_for_timeout(500)

        pg.click('.nv-slot[data-group="codex"]'); pg.wait_for_timeout(350)
        check("1 the lit button's first tap opens its channels", pg.evaluate(OPEN))
        pg.click('.nv-slot[data-group="codex"]'); pg.wait_for_timeout(350)
        check("2 a second tap on it closes them", not pg.evaluate(OPEN) and pg.evaluate("() => activeScreen") == "codex")
        pg.click('.nv-slot[data-group="codex"]'); pg.wait_for_timeout(350)
        check("3 a third opens them again", pg.evaluate(OPEN))
        pg.click('.nv-slot[data-group="maps"]'); pg.wait_for_timeout(500)
        check("3 another group's button still goes there, closing them", not pg.evaluate(OPEN) and pg.evaluate("() => activeScreen") == "maps")

        check("4 no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
