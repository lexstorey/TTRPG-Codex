#!/usr/bin/env python3
"""
tools/v4300-check.py — v43.0.

  · Codex › All shows every active story thread, always: no "See all N
    threads" button and no cut at five
  · the version is v43.0

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4300-check.py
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
        b = p.chromium.launch()
        errors = []
        for width in (390, 1280):
            pg = b.new_page(viewport={"width": width, "height": 900})
            pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
            pg.goto(BASE, wait_until="load")
            pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
            pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
              document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
              const places = [...Array(9)].map((_, i) => 'Place ' + i);
              state.locations = places.map((n, i) => ({ id: 'l' + i, name: n }));
              state.quests = places.map((n, i) => ({ id: 'q' + i, title: 'Job ' + i, status: 'Active', location: n }));
              Utils.invalidateDerivedCaches?.(); App.go('codex'); App.setCodexOverviewType('all'); }""")
            pg.wait_for_timeout(500)
            if width == 390:
                ver = pg.evaluate("APP_VERSION")
                check("version is v43.0 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (43, 0), ver)
            r = pg.evaluate("() => ({ rows: document.querySelectorAll('.codex-story-list .codex-thread-card').length, seeAll: !!document.querySelector('.codex-see-all'), toggle: typeof App.toggleCodexThreads, hint: document.querySelector('.codex-story-section .ch-hint')?.textContent  /* v46.31: board A's heading */ })")
            check(f"{width}px: all nine threads show", r["rows"] == 9, str(r))
            check(f"{width}px: no See all button", not r["seeAll"] and r["toggle"] == "undefined", str(r))
            check(f"{width}px: the heading still counts them", r["hint"] == "by place · 9", str(r["hint"]))
            pg.close()
        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
