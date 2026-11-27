#!/usr/bin/env python3
"""
tools/v4630-check.py — v46.30 a new visit opens on Codex › All (02-runtime-state.js,
index.html; it used to open on Ship › Helm).

  1  the markup marks #screen-codex active, not #screen-overview
  2  a fresh visit (new tab) lands on the Codex, type All, the Codex bottom button lit
  3  a refresh keeps the tab's last screen (Calendar stays Calendar)
  4  a new tab after that opens on Codex › All again
  5  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4630-check.py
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


READY = "() => typeof state !== 'undefined' && !!state && typeof AppNav !== 'undefined' && !!document.querySelector('#screen-codex.active, .screen.active')"
WHERE = """() => ({ screen: activeScreen, active: document.querySelector('.screen.active')?.id,
  type: App.currentCodexType ? App.currentCodexType() : null,
  lit: document.querySelector('.nv-slot[aria-current="page"], .nv-slot.active')?.dataset.group || null })"""


def open_app(pg):
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function(READY, timeout=20000)
    # Pass the gates as a person would, so start-up (and its session restore) runs, and a
    # reload is let straight in by the cookies.
    pg.evaluate("""() => { const dm = App.dmRosterEntry();
      App.setCookie(Campaign.localKey(ACCESS_COOKIE), Campaign.accessHash(), ACCESS_TTL_HOURS);
      App.setCookie(Campaign.localKey(PLAYER_COOKIE), dm.name, PLAYER_TTL_HOURS);
      state.settings.playerName = dm.name;
      const gate = document.getElementById('accessGate');
      if (gate && gate.classList.contains('active')) { gate.classList.remove('active'); App.startApp(); }
      document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); }""")
    pg.wait_for_timeout(900)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))

        # 1
        html = open(os.path.join(os.path.dirname(__file__), "..", "index.html"), encoding="utf-8").read()
        check("1 the markup marks the Codex active", 'id="screen-codex" class="screen active"' in html and 'id="screen-overview" class="screen active"' not in html)

        # 2
        open_app(pg)
        w = pg.evaluate(WHERE)
        check("2 a fresh visit lands on Codex › All", w["screen"] == "codex" and w["active"] == "screen-codex" and w["type"] == "all", json.dumps(w))
        check("2 the Codex button is lit", w["lit"] == "codex", json.dumps(w))

        # 3
        pg.evaluate("() => App.go('calendar')")
        pg.wait_for_timeout(600)
        pg.reload(wait_until="domcontentloaded")
        pg.wait_for_function(READY, timeout=20000)
        pg.wait_for_timeout(900)
        w = pg.evaluate(WHERE)
        check("3 a refresh keeps the last screen", w["screen"] == "calendar", json.dumps(w))

        # 4
        pg2 = ctx.new_page()
        pg2.on("pageerror", lambda e: errors.append(str(e)))
        open_app(pg2)
        w = pg2.evaluate(WHERE)
        check("4 a new tab opens on Codex › All again", w["screen"] == "codex" and w["type"] == "all", json.dumps(w))

        check("5 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
