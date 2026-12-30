#!/usr/bin/env python3
"""
tools/v4624-check.py — v46.24 the daily opening (index.html, #codexSplash).

  1  the first load of the day plays it: shown at once, above the gates,
     the book halves and the word animate
  2  it fades and leaves the page by ~1.4 s
  3  a reload the same day skips it
  4  the next day (yesterday's date stored) plays it again
  5  a tap skips it: gone within 0.4 s
  6  reduced motion: a plain fade (no book animation), gone by ~1 s
  7  test browsers (navigator.webdriver) never see it, unless ?splash=1
  8  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4624-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright
from signed_in import sign_in  # v49.4: a device that has to log in never sees the opening

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []
HUMAN = "Object.defineProperty(navigator, 'webdriver', { get: () => false }); try { localStorage.setItem('codex-splash-mode', 'daily'); } catch (e) {}"  # v46.25: every load is the default now; this check covers Once a day


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def present(pg):
    return pg.evaluate("() => { const el = document.getElementById('codexSplash'); return !!el && !el.hidden; }")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []

        # 1–4: a person's browser
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        sign_in(ctx, BASE)
        ctx.add_init_script(HUMAN)
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="domcontentloaded")
        # v46.29: it waits with the book shut until the app has drawn, then animates
        pg.wait_for_function("() => { const el = document.getElementById('codexSplash'); return !el || !el.classList.contains('is-waiting'); }", timeout=5000)
        s = pg.evaluate("""() => { const el = document.getElementById('codexSplash'); if (!el) return null;
          const cs = getComputedStyle(el); const anims = document.getAnimations().map(a => a.animationName);
          return { shown: !el.hidden && cs.display !== 'none', z: +cs.zIndex, fixed: cs.position === 'fixed', anims }; }""")
        check("1 the first load of the day plays it", bool(s) and s["shown"] and s["fixed"] and s["z"] >= 400, str(s))
        check("1 the book opens, the + pops, the word comes into focus",
              bool(s) and all(n in s["anims"] for n in ("cxs-open", "cxs-open-r", "cxs-pop", "cxs-wsharp")), str(s and s["anims"]))
        pg.wait_for_timeout(700)
        check("1 it is still up at 0.7 s", present(pg))
        pg.wait_for_timeout(900)
        check("2 gone from the page by ~1.6 s", pg.evaluate("() => !document.getElementById('codexSplash')"))
        pg.reload(wait_until="domcontentloaded")
        check("3 a reload the same day skips it", pg.evaluate("() => !document.getElementById('codexSplash')"))
        pg.evaluate("() => localStorage.setItem('codex-splash-day', '2000-1-1')")
        pg.reload(wait_until="domcontentloaded")
        check("4 a new day plays it again", present(pg))
        pg.wait_for_timeout(1700)

        # 5: tap to skip
        pg.evaluate("() => localStorage.removeItem('codex-splash-day')")
        pg.reload(wait_until="domcontentloaded")
        pg.mouse.click(195, 422)
        pg.wait_for_timeout(400)
        check("5 a tap skips it", pg.evaluate("() => !document.getElementById('codexSplash')"))
        ctx.close()

        # 6: reduced motion
        ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        sign_in(ctx, BASE)
        ctx.add_init_script(HUMAN)
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="domcontentloaded")
        r = pg.evaluate("""() => { const el = document.getElementById('codexSplash'); return el && { reduced: el.classList.contains('is-reduced'),
          book: document.getAnimations().some(a => /cxs-(open|pop|w)/.test(a.animationName)) }; }""")
        check("6 reduced motion: a fade, no book animation", bool(r) and r["reduced"] and not r["book"], str(r))
        pg.wait_for_timeout(1700)
        check("6 and gone by ~1.7 s", pg.evaluate("() => !document.getElementById('codexSplash')"))
        ctx.close()

        # 7: test browsers
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        sign_in(ctx, BASE)
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="domcontentloaded")
        check("7 a test browser never sees it", pg.evaluate("() => !document.getElementById('codexSplash')"))
        pg.goto(BASE + "?splash=1", wait_until="domcontentloaded")
        check("7 unless ?splash=1", present(pg))
        pg.wait_for_timeout(1700)
        ctx.close()

        check("8 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
