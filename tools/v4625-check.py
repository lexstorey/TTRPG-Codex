#!/usr/bin/env python3
"""
tools/v4625-check.py — v46.25 the opening on every load, with settings and sound
(index.html's #codexSplash script, 115-settings.js).

  1  by default it plays on the first load and again on a reload
  2  Settings › This device › The opening: Every time · Once a day · Off, Sound,
     Play it now; a chip saves the choice ('codex-splash-mode')
  3  Off: a load shows no opening
  4  Play it now plays it, with sound: the page turn (one noise source) and the
     chime (three notes, two oscillators each)
  5  Sound off: Play it now plays it silently
  6  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4625-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []
# A person's browser, and a count of the sounds the opening makes.
INIT = """Object.defineProperty(navigator, 'webdriver', { get: () => false });
window.__sfx = { osc: 0, noise: 0 };
const AC = window.AudioContext || window.webkitAudioContext;
if (AC) {
  const osc = AC.prototype.createOscillator, src = AC.prototype.createBufferSource;
  AC.prototype.createOscillator = function () { window.__sfx.osc++; return osc.apply(this, arguments); };
  AC.prototype.createBufferSource = function () { window.__sfx.noise++; return src.apply(this, arguments); };
}"""


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        ctx.add_init_script(INIT)
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        shown = lambda: pg.evaluate("() => { const el = document.getElementById('codexSplash'); return !!el && !el.hidden; }")

        # 1
        pg.goto(BASE, wait_until="domcontentloaded")
        check("1 the first load plays it", shown())
        pg.wait_for_timeout(1600)
        check("1 and it leaves", not shown())
        pg.reload(wait_until="domcontentloaded")
        check("1 a reload plays it again (every time is the default)", shown())

        # 2
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof SettingsPages !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(1600)
        pg.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); App.selectPlayer(App.dmRosterEntry().name); SettingsPages.open('device'); }")
        pg.wait_for_timeout(400)
        r = pg.evaluate("""() => ({ chips: [...document.querySelectorAll('[aria-label="When the opening plays"] .st-part')].map(b => ({ t: b.textContent.replace('✓', ''), on: b.getAttribute('aria-checked') })),
          sound: document.querySelector('.st-switch[aria-label="Sound"]')?.getAttribute('aria-checked'),
          play: [...document.querySelectorAll('.st-part')].some(b => b.textContent === 'Play it now') })""")
        check("2 the three choices, Every time chosen", [c["t"] for c in r["chips"]] == ["Every time", "Once a day", "Off"] and r["chips"][0]["on"] == "true", json.dumps(r))
        check("2 Sound on, and Play it now", r["sound"] == "true" and r["play"], json.dumps(r))
        pg.click('[aria-label="When the opening plays"] .st-part:has-text("Once a day")')
        pg.wait_for_timeout(200)
        check("2 a chip saves the choice", pg.evaluate("() => localStorage.getItem('codex-splash-mode')") == "daily")
        pg.click('[aria-label="When the opening plays"] .st-part:has-text("Off")')
        pg.wait_for_timeout(200)

        # 3
        pg.reload(wait_until="domcontentloaded")
        check("3 Off: no opening", not shown() and pg.evaluate("() => localStorage.getItem('codex-splash-mode')") == "off")

        # 4
        pg.wait_for_function("() => typeof SettingsPages !== 'undefined' && typeof state !== 'undefined' && !!state", timeout=20000)
        pg.wait_for_timeout(500)
        pg.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); App.selectPlayer(App.dmRosterEntry().name); SettingsPages.open('device'); window.__sfx = { osc: 0, noise: 0 }; }")
        pg.wait_for_timeout(300)
        pg.click('.st-part:has-text("Play it now")')
        pg.wait_for_timeout(300)
        s = pg.evaluate("() => window.__sfx")
        check("4 Play it now plays it", shown())
        check("4 with the page turn and the chime", s["noise"] == 1 and s["osc"] == 6, json.dumps(s))
        pg.wait_for_timeout(1500)

        # 5
        pg.click('.st-switch[aria-label="Sound"]')
        pg.wait_for_timeout(300)
        pg.evaluate("() => { window.__sfx = { osc: 0, noise: 0 }; }")
        pg.click('.st-part:has-text("Play it now")')
        pg.wait_for_timeout(300)
        s = pg.evaluate("() => window.__sfx")
        check("5 sound off: it plays silently", shown() and s == {"osc": 0, "noise": 0} and pg.evaluate("() => localStorage.getItem('codex-splash-sound')") == "off", json.dumps(s))

        check("6 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
