#!/usr/bin/env python3
"""
tools/v4612-check.py — v46.12 (Alex: the bottom buttons should look like they
pop out when tapped, near instant, "just smoother").

  1  tapping a bottom button gives it the pop: the icon's animation and the
     lit pill's, each 300–450ms (slowed in v46.14)
  2  the page changes within 100ms (43's view transition), not after the pop
  3  the pop class clears itself
  4  with reduced motion there is no animation and the press does not scale
  6  (Alex: "same for when I click the button again and send it back") a
     group's channels rise out of the bar, drop back into it on the second
     tap (150ms, then hidden), and a third tap mid-drop reopens it cleanly;
     with reduced motion it simply goes
  5  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4612-check.py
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


SEED = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true; App.go('codex'); }"""

ANIM = """g => { const b = document.querySelector(`.nv-slot[data-group="${g}"]`); if (!b) return null;
  const i = getComputedStyle(b.querySelector('.cx-icon')), s = getComputedStyle(b);
  const ms = v => Math.max(...v.split(',').map(x => parseFloat(x) * (x.trim().endsWith('ms') ? 1 : 1000)));
  return { pop: b.classList.contains('nv-pop'), on: b.classList.contains('is-on'), icon: i.animationName, iconMs: ms(i.animationDuration), pill: s.animationName, pillMs: ms(s.animationDuration) }; }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errs = []
        for motion in ("no-preference", "reduce"):
            ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, reduced_motion=motion)
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE, wait_until="load")
            pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AppNav !== 'undefined'", timeout=20000)
            pg.wait_for_timeout(600)
            pg.evaluate(SEED)
            pg.wait_for_timeout(500)
            target = pg.evaluate("() => [...document.querySelectorAll('.nv-slot')].map(b => b.dataset.group).find(g => g !== 'codex' && g !== 'menu')")
            box = pg.locator(f'.nv-slot[data-group="{target}"]').bounding_box()
            same_tick = pg.evaluate(f"""() => new Promise(res => {{ const b = document.querySelector('.nv-slot[data-group="{target}"]'); const before = activeScreen, t0 = performance.now(); b.click();
              const tick = () => activeScreen !== before ? res(Math.round(performance.now() - t0)) : performance.now() - t0 > 1000 ? res(9999) : requestAnimationFrame(tick); tick(); }})""")
            pg.wait_for_timeout(20)
            a = pg.evaluate(ANIM, target)
            if motion == "no-preference":
                check(f"1 tapping {target}: the icon pops", a["pop"] and a["icon"] == "nv-icon-pop" and 300 <= a["iconMs"] <= 450, str(a))
                check("1 and the lit pill grows in", a["on"] and a["pill"] == "nv-pill-in" and 300 <= a["pillMs"] <= 450, str(a))
                check("2 the page changes within 100ms, not after the pop", same_tick <= 100, f"{same_tick}ms")
                pg.wait_for_timeout(700)
                check("3 the pop clears itself", not pg.evaluate(ANIM, target)["pop"])
                # the press
                pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
                pg.mouse.down(); pg.wait_for_timeout(150)
                t = pg.evaluate(f"() => getComputedStyle(document.querySelector('.nv-slot[data-group=\"{target}\"]')).transform")
                pg.mouse.up()
                check("1 a press gives a little", t not in ("none", "") and "0.88" in t, t)
            else:
                check("4 reduced motion: no animation", a["icon"] == "none" and a["pill"] == "none", str(a))
                pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
                pg.mouse.down(); pg.wait_for_timeout(150)
                t = pg.evaluate(f"() => getComputedStyle(document.querySelector('.nv-slot[data-group=\"{target}\"]')).transform")
                pg.mouse.up()
                check("4 reduced motion: the press does not scale", t in ("none", ""), t)
            # 6 the channels sheet
            pg.evaluate("() => { CampaignBar.close(); App.go('codex'); }")
            pg.wait_for_timeout(400)
            SH = "() => { const s = document.getElementById('cbSheet'); return { hidden: s.hidden, leaving: s.classList.contains('cb-leaving'), inert: !!s.inert, anim: getComputedStyle(s).animationName, genie: !!document.querySelector('.cb-genie') && document.getAnimations().some(x => !x.animationName && x.playState === 'running'), open: CampaignBar.current() }; }"
            pg.click('.nv-slot[data-group="codex"]')
            pg.wait_for_timeout(40)
            a = pg.evaluate(SH)
            if motion == "no-preference":
                check("6 the channels rise out of the bar", not a["hidden"] and a["open"] == "channels" and a["anim"] == "nv-sheet-in", str(a))
                pg.wait_for_timeout(300)
                pg.click('.nv-slot[data-group="codex"]')
                pg.wait_for_timeout(40)
                a = pg.evaluate(SH)
                check("6 a second tap drops them back (still drawn, leaving)", not a["hidden"] and a["leaving"] and a["genie"] and a["open"] == "", str(a))
                pg.wait_for_timeout(400)
                a = pg.evaluate(SH)
                check("6 then they are gone", a["hidden"] and not a["leaving"] and not a["inert"], str(a))
                pg.click('.nv-slot[data-group="codex"]'); pg.wait_for_timeout(450)
                pg.click('.nv-slot[data-group="codex"]'); pg.wait_for_timeout(80)
                pg.click('.nv-slot[data-group="codex"]'); pg.wait_for_timeout(300)
                a = pg.evaluate(SH)
                check("6 a third tap mid-drop reopens them cleanly", not a["hidden"] and not a["leaving"] and not a["inert"] and a["open"] == "channels", str(a))
                pg.evaluate("() => CampaignBar.close()")
            else:
                pg.click('.nv-slot[data-group="codex"]')
                pg.wait_for_timeout(20)
                a = pg.evaluate(SH)
                check("6 reduced motion: a second tap just closes them", a["hidden"] and not a["leaving"], str(a))
            ctx.close()
        check("5 no script errors", not errs, "; ".join(errs[:3]))
        b.close()
    print()
    if failures:
        print(f"{len(failures)} FAILED")
        sys.exit(1)
    print("all passed")


if __name__ == "__main__":
    main()
