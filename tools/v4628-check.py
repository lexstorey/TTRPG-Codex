#!/usr/bin/env python3
"""
tools/v4628-check.py — v46.28 the opening's sound survives a busy refresh.

On a refresh the app's scripts come from the device in one burst and keep the page busy
while the opening plays. The sound used to start from a callback that waited behind them,
arrived after the + had landed, and was dropped. Since v46.28 it is scheduled at once on
the audio clock, which keeps time while the page is busy.

  1  sound allowed (the audio starts 50 ms in) but the page busy for 0.8 s from the start:
     the page turn and the chime are scheduled, and nothing is closed (v46.27: nothing made)
  2  sound off in Settings: nothing is made even then
  3  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4628-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright
from signed_in import sign_in  # v49.4: a device that has to log in never sees the opening

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []
INIT = """Object.defineProperty(navigator, 'webdriver', { get: () => false });
window.__sfx = { osc: 0, noise: 0, closed: 0 };
const AC = window.AudioContext || window.webkitAudioContext;
const osc = AC.prototype.createOscillator, src = AC.prototype.createBufferSource, close = AC.prototype.close;
AC.prototype.createOscillator = function () { window.__sfx.osc++; return osc.apply(this, arguments); };
AC.prototype.createBufferSource = function () { window.__sfx.noise++; return src.apply(this, arguments); };
AC.prototype.close = function () { window.__sfx.closed++; return close.apply(this, arguments); };
Object.defineProperty(AC.prototype, 'state', { get() { return this.__ok ? 'running' : 'suspended'; } });
AC.prototype.resume = function () { return new Promise(r => setTimeout(() => { this.__ok = true; r(); }, 50)); };
// a refresh: the page is busy for 0.8 s from the moment the opening appears
(function w() { if (!document.getElementById('codexSplash')) return requestAnimationFrame(w);
  const e = performance.now() + 800; while (performance.now() < e) {} })();"""


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []
        for sound, want, label in (("on", {"osc": 6, "noise": 1, "closed": 0}, "1 a busy refresh still makes the page turn and the chime"),
                                   ("off", {"osc": 0, "noise": 0, "closed": 0}, "2 sound off: nothing is made")):
            ctx = b.new_context(viewport={"width": 390, "height": 844})
            sign_in(ctx, BASE)
            ctx.add_init_script(f"try {{ localStorage.setItem('codex-splash-sound', '{sound}'); }} catch (e) {{}}" + INIT)
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(BASE, wait_until="domcontentloaded")
            pg.wait_for_timeout(1800)
            got = pg.evaluate("() => window.__sfx")
            check(label, got == want, json.dumps(got))
            ctx.close()
        check("3 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
