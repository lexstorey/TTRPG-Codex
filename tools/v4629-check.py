#!/usr/bin/env python3
"""
tools/v4629-check.py — v46.29 the opening holds the book shut until the app has drawn.

Alex: on a refresh the animation still lagged and the sound was missing. The opening now
shows only the shut book (the two brass tips) while the app's scripts run and draw, then
plays the animation and the sound together.

  1  it appears shut and still: no animation, no sound made yet
  2  it opens only after the first screen is drawn (CPU slowed six times), and the sound is
     made when it opens
  3  if the app never says it has drawn, it opens at 0.9 s anyway
  4  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4629-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright
from signed_in import sign_in  # v49.4: a device that has to log in never sees the opening

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []
INIT = """Object.defineProperty(navigator, 'webdriver', { get: () => false });
window.__sfx = { osc: 0 }; window.__t = {};
const AC = window.AudioContext || window.webkitAudioContext;
const osc = AC.prototype.createOscillator;
AC.prototype.createOscillator = function () { if (!window.__sfx.osc) window.__t.sound = performance.now(); window.__sfx.osc++; return osc.apply(this, arguments); };
new MutationObserver(() => {
  const t = performance.now(), s = document.querySelector('.screen.active'); let el = document.getElementById('codexSplash'); if (el && el.hidden) el = null;  // the template in the markup is hidden
  if (el && !window.__t.seen) { window.__t.seen = t; window.__t.first = { waiting: el.classList.contains('is-waiting'), anims: document.getAnimations().length, osc: window.__sfx.osc }; }
  if (el && window.__t.seen && !window.__t.open && !el.classList.contains('is-waiting')) window.__t.open = t;
  if (!window.__t.drawn && (document.querySelector('.player-gate.active') || (s && s.childElementCount))) window.__t.drawn = t;
}).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });"""


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        errors = []

        ctx = b.new_context(viewport={"width": 390, "height": 844})
        sign_in(ctx, BASE)
        ctx.add_init_script(INIT)
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        cdp = ctx.new_cdp_session(pg)
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 6})
        pg.goto(BASE, wait_until="commit")
        pg.wait_for_function("() => window.__t.open && window.__t.drawn", timeout=20000)
        pg.wait_for_timeout(300)
        t = pg.evaluate("() => window.__t")
        check("1 it appears shut and still, with no sound yet", t["first"] == {"waiting": True, "anims": 0, "osc": 0}, json.dumps(t["first"]))
        check("2 it opens once the first screen is drawn, or at 0.9 s if that is sooner", t["open"] >= min(t["drawn"], t["seen"] + 850), json.dumps({k: round(v) for k, v in t.items() if isinstance(v, (int, float))}))
        check("2 the sound is made as it opens", bool(t.get("sound")) and abs(t["sound"] - t["open"]) < 50, json.dumps({k: round(v) for k, v in t.items() if isinstance(v, (int, float))}))
        ctx.close()

        # 3: no word from the app (128 is not loaded): it opens at 0.9 s anyway
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        sign_in(ctx, BASE)
        ctx.add_init_script(INIT)
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route("**/128-opening-ready.js*", lambda r: r.fulfill(status=200, content_type="text/javascript", body="/* left out */"))
        pg.goto(BASE, wait_until="commit")
        pg.wait_for_function("() => window.__t.open", timeout=10000)
        t = pg.evaluate("() => window.__t")
        waited = t["open"] - t["seen"]
        check("3 with no word from the app it opens at 0.9 s", 850 <= waited <= 1300, f"{round(waited)} ms")
        ctx.close()

        check("4 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
