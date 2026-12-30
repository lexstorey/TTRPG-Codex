#!/usr/bin/env python3
"""
tools/v4626-check.py — v46.26 the opening waits for the app, and its sound keeps time
(index.html's #codexSplash script, 128-opening-ready.js).

  1  the opening never leaves before the first screen (or a gate) is drawn, at full
     speed and with the CPU slowed six times (a budget phone)
  2  at full speed it still leaves by ~1.6 s; it never stays past ~3.3 s
  3  sound allowed at once: the page turn and the chime
  4  sound allowed 0.3 s in: it plays (since v46.28 it is scheduled at once)
  5  sound still held back at 0.6 s: the audio context is closed, silent, never late
  6  the cloud gets a preconnect in the page head
  7  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4626-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright
from signed_in import sign_in  # v49.4: a device that has to log in never sees the opening

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []
HUMAN = "Object.defineProperty(navigator, 'webdriver', { get: () => false });"
# Record when a screen or gate is first drawn, and when the opening leaves.
TIMES = """window.__times = {};
new MutationObserver(() => {
  const t = performance.now();
  const s = document.querySelector('.screen.active');
  if (!window.__times.drawn && (document.querySelector('.player-gate.active') || (s && s.childElementCount))) window.__times.drawn = t;
  if (window.__times.seen && !window.__times.gone && !document.getElementById('codexSplash')) window.__times.gone = t;
  if (!window.__times.seen && document.getElementById('codexSplash')) window.__times.seen = t;
}).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });"""
# Sound the browser allows only after `__delay` ms, and a count of what is made.
LATE = """window.__sfx = { osc: 0, noise: 0, closed: 0 };
const AC = window.AudioContext || window.webkitAudioContext;
const osc = AC.prototype.createOscillator, src = AC.prototype.createBufferSource;
AC.prototype.createOscillator = function () { window.__sfx.osc++; return osc.apply(this, arguments); };
AC.prototype.createBufferSource = function () { window.__sfx.noise++; return src.apply(this, arguments); };
Object.defineProperty(AC.prototype, 'state', { get() { return this.__ok ? 'running' : 'suspended'; } });
AC.prototype.resume = function () { return new Promise(r => setTimeout(() => { if (this.__closed) return; this.__ok = true; r(); }, window.__delay)); };
const close = AC.prototype.close; AC.prototype.close = function () { window.__sfx.closed++; this.__closed = true; return close.apply(this, arguments); };"""


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        errors = []

        # 1, 2
        for rate in (1, 6):
            ctx = b.new_context(viewport={"width": 390, "height": 844})
            sign_in(ctx, BASE)
            ctx.add_init_script(HUMAN + TIMES)
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            cdp = ctx.new_cdp_session(pg)
            cdp.send("Emulation.setCPUThrottlingRate", {"rate": rate})
            pg.goto(BASE, wait_until="commit")
            pg.wait_for_function("() => window.__times && window.__times.gone", timeout=20000)
            t = pg.evaluate("() => window.__times")
            check(f"1 CPU ×{rate}: it leaves only after the first screen is drawn", bool(t.get("drawn")) and t["gone"] >= t["drawn"], json.dumps({k: round(v) for k, v in t.items()}))
            shown = t["gone"] - t["seen"]
            if rate == 1:
                check("2 full speed: up for under 2 s (the whole app draws under it, not a gate, since v49.4)", 1000 <= shown <= 2000, f"{round(shown)} ms")
            else:
                check("2 slowed: never past its 4 s cap", shown <= 4200, f"{round(shown)} ms")
            ctx.close()

        # 3, 4, 5
        # v46.28: the sound is scheduled at once on the audio clock; a context the browser
        # still holds back after 0.6 s is closed, so it never chimes late.
        for delay, want, label in ((0, {"osc": 6, "noise": 1, "closed": 0}, "3 sound at once: the page turn and the chime"),
                                   (300, {"osc": 6, "noise": 1, "closed": 0}, "4 sound allowed 0.3 s in: it plays (already scheduled)"),
                                   (900, {"osc": 6, "noise": 1, "closed": 1}, "5 sound still held at 0.6 s: closed, silent, never late")):
            ctx = b.new_context(viewport={"width": 390, "height": 844})
            sign_in(ctx, BASE)
            ctx.add_init_script(f"window.__delay = {delay};" + HUMAN + LATE)
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(BASE, wait_until="domcontentloaded")
            pg.wait_for_timeout(1300)
            got = pg.evaluate("() => window.__sfx")
            check(label, got == want, json.dumps(got))
            ctx.close()

        # 6
        ctx = b.new_context()
        pg = ctx.new_page()
        pg.goto(BASE, wait_until="domcontentloaded")
        check("6 the cloud is preconnected", pg.evaluate("() => !!document.querySelector('head link[rel=preconnect][href*=\"supabase.co\"]')"))
        ctx.close()

        check("7 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
