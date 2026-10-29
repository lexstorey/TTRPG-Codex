#!/usr/bin/env python3
"""
tools/v4619-check.py — v46.19 (Alex: two little things).

  1 Ship › Favour: every empty berth dot sits under its icon. 04's .favour-stop
    gave the buttons justify-content: flex-end, so each dot drew at its button's
    right edge (~17px right of the icon) while the tokens, positioned on the
    button, lined up. Measured by pixels: the dot colour is found in each row
    and its centre compared with the icon above it.
  2 Calendar › Crafting: "N finished" sits on the same line as "N on the go"
    and "N ready" (the button's 32px height centred its text lower, and a narrow
    phone wrapped it under them); New project stays inside the screen.
  3 no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4619-check.py
"""
import io
import os
import sys

from PIL import Image
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
DOT = (0xc9, 0xb7, 0x8f)
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def dot_centres(png, y):
    """x centres (CSS px) of runs of the dot colour along row y of a 1x screenshot."""
    im = Image.open(io.BytesIO(png)).convert("RGB")
    xs = [x for x in range(im.width) if all(abs(a - b) <= 6 for a, b in zip(im.getpixel((x, y)), DOT))]
    runs, start = [], None
    for i, x in enumerate(xs):
        if start is None:
            start = x
        if i == len(xs) - 1 or xs[i + 1] != x + 1:
            if x - start >= 4:
                runs.append((start + x) / 2)
            start = None
    return runs


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, touch in ((390, True), (360, True), (1280, False)):
            pg = b.new_page(viewport={"width": w, "height": 844}, is_mobile=touch, has_touch=touch)
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE)
            pg.wait_for_function("() => !!state && typeof AppNav !== 'undefined'")
            pg.wait_for_timeout(600)
            for who in ("player", "dm"):
                pg.evaluate("""who => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
                  const pl = who === 'dm' ? App.dmRosterEntry() : (state.roster || []).find(r => !App.isDmName || !App.isDmName(r.name)) || state.roster[1];
                  App.selectPlayer(pl.name); App.go('favour'); }""", who)
                pg.wait_for_timeout(500)
                icons = pg.evaluate("() => [...document.querySelectorAll('.sh-berth-row > span')].map(e => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; })")
                rows = pg.evaluate("() => [...document.querySelectorAll('.sh-berths')].map(t => { const r = t.getBoundingClientRect(); return { y: Math.round(r.top + r.height / 2), on: [...t.children].findIndex(c => c.classList.contains('is-on')) }; })")
                shot = pg.screenshot()
                worst, n = 0, 0
                for r in rows:
                    got = dot_centres(shot, r["y"])
                    want = [x for i, x in enumerate(icons) if i != r["on"]]
                    for x in want:
                        near = min((abs(g - x) for g in got), default=99)
                        worst = max(worst, near); n += 1
                check(f"1 [{w}px, {who}] {n} empty dots each sit under their icon", n >= 4 and worst <= 2, f"worst {worst:.1f}px")
            pg.evaluate("() => { App.go('calendar'); }")
            pg.wait_for_timeout(300)
            pg.evaluate("() => { const c = App.groupChannels ? App.groupChannels('calendar').find(x => x.id === 'crafting') : null; if (c && AppNav.openChannel) AppNav.openChannel('calendar', 'crafting'); else App.go('crafting'); }")
            pg.wait_for_timeout(600)
            base = pg.evaluate("""() => [...document.querySelectorAll('.cl-craft-sum > *')].map(e => { const b = e.querySelector('b'); const r = b.getBoundingClientRect();
              const probe = document.createElement('span'); probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; b.after(probe); const y = probe.getBoundingClientRect().top; probe.remove(); return { t: e.textContent.trim(), y: Math.round(y) }; })""")
            ys = [x["y"] for x in base]
            check(f"2 [{w}px] the crafting counts share one baseline", len(base) == 3 and max(ys) - min(ys) <= 1, str(base))
            fit = pg.evaluate("() => { const n = document.querySelector('.cl-new').getBoundingClientRect(), s = document.querySelector('.cl-craft-sum').getBoundingClientRect(); return n.right <= innerWidth && (n.top >= s.bottom - 1 || n.left >= s.right); }")
            check(f"2 [{w}px] New project fits beside or below the counts", fit)
            check(f"3 [{w}px] no script errors", not errs, "; ".join(errs[:3]))
            pg.close()
        b.close()
    print()
    if failures:
        print(f"{len(failures)} FAILED")
        sys.exit(1)
    print("all passed")


if __name__ == "__main__":
    main()
