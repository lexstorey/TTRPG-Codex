#!/usr/bin/env python3
"""
tools/v4627-check.py — v46.27 the opening keeps moving while the app draws.

A signed-in refresh draws the whole app under the opening; on a slow phone that froze
the page for 60–100 ms twice, mid-animation. Since v46.27 every moving part is a
transform or opacity on its own layer, run by the browser's compositor.

  1  the main thread is frozen for 0.4 s while the + pops and the word comes in; the
     word still changes on screen through the freeze (v46.26: not once)
  2  the word is two layers (a blurred copy fading out, the sharp one fading in), not a
     blur filter that animates
  3  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4627-check.py
"""
import base64
import io
import os
import sys

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
from signed_in import sign_in  # v49.4: a device that has to log in never sees the opening

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []
INIT = """Object.defineProperty(navigator, 'webdriver', { get: () => false });
// v46.29: freeze from the word animation's own start (it begins on the next style pass after
// the opening stops waiting, which a busy page can push back), across its 0.5–0.9 s.
(function w() { const a = document.getAnimations().find(x => x.animationName === 'cxs-wsharp');
  if (!a || a.startTime == null) return requestAnimationFrame(w);
  setTimeout(() => { window.__b0 = performance.now(); const e = performance.now() + 400; while (performance.now() < e) {} window.__b1 = performance.now(); },
    Math.max(0, a.startTime + 500 - document.timeline.currentTime)); })();"""


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        sign_in(ctx, BASE)
        ctx.add_init_script(INIT)
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        cdp = ctx.new_cdp_session(pg)
        frames = []

        def on(f):
            frames.append((f["metadata"]["timestamp"], f["data"]))
            cdp.send("Page.screencastFrameAck", {"sessionId": f["sessionId"]})
        cdp.on("Page.screencastFrame", on)
        cdp.send("Page.startScreencast", {"format": "png"})
        pg.goto(BASE)
        pg.wait_for_timeout(1500)
        cdp.send("Page.stopScreencast")
        origin = pg.evaluate("() => performance.timeOrigin") / 1000
        b0 = origin + pg.evaluate("() => window.__b0") / 1000
        b1 = origin + pg.evaluate("() => window.__b1") / 1000
        word = (60, 560, 330, 640)
        inside = [Image.open(io.BytesIO(base64.b64decode(d))).convert("L").crop(word) for t, d in frames if b0 + 0.03 < t < b1]
        moved = sum(1 for a, c in zip(inside, inside[1:]) if ImageChops.difference(a, c).getbbox())
        check("1 the word keeps moving through a 0.4 s freeze", len(inside) >= 8 and moved >= len(inside) // 2, f"{moved} changes in {len(inside)} frames")
        pg.goto(BASE + "?splash=1", wait_until="domcontentloaded")
        pg.wait_for_function("() => { const el = document.getElementById('codexSplash'); return !el || !el.classList.contains('is-waiting'); }", timeout=5000)
        w = pg.evaluate("""() => { const el = document.querySelector('#codexSplash .cxs-word'); if (!el) return null;
          return { layers: el.children.length, blur: getComputedStyle(el.querySelector('.cxs-w-blur')).filter,
            anims: document.getAnimations().map(a => a.animationName).filter(n => /cxs-w/.test(n)) }; }""")
        check("2 the word is a blurred copy and a sharp one, crossfading", bool(w) and w["layers"] == 2 and "blur" in w["blur"] and sorted(w["anims"]) == ["cxs-wblur", "cxs-wsharp"], str(w))
        check("3 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
