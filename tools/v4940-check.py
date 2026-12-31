#!/usr/bin/env python3
"""
tools/v4940-check.py — v49.4 the login is a book (145-book-login.js, 81-book-login.css, 60, 114).

Every campaign, name and password here is made up; the cloud is tools/lock_cloud.py.

  words   shut, a wrong password, the names on the page, the DM's page, back, picking a name
  ways    straight in (the DM's password, a name this device knows), asked again after a new password,
          a slow cloud, less motion, no opening before it, somebody who is in never sees it
  shelf   a small book per campaign on Codex+'s page (v50.0), long names, the way back
  look    360, 390 and 1280: sizes, nothing off the page, both pages on a wide screen
  smooth  only moves and fades, few of them; it keeps moving while the app is busy; no page loses a
          piece as it turns, on a sharp screen either

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4940-check.py [words|ways|shelf|look|smooth]     (all at once with no name)
"""
import base64
import io
import os
import subprocess
import sys

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

import lock_cloud

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
PARTS = ("words", "ways", "shelf", "look", "smooth")
bad = []


def check(name, ok, detail=""):
    print(f"{'ok   ' if ok else 'FAIL '} {name}" + ("" if ok else f"  {str(detail)[:400]}"), flush=True)
    ok or bad.append(name)


def person(i, name, role="player", character=""):
    return {"id": i, "name": name, "role": role, "character": character, "active": True, "familyLinks": [], "romanceLinks": []}


def party(more=()):
    return {"campaign": {"currentDay": 3}, "npcs": [], "quests": [], "log": [],
            "roster": [person("dm1", "Ines", "dm"), person("p1", "Bea", character="Wren Halloway"), person("p2", "Colm", character="Sorrel Finch"), *more]}


SLOW = """;(() => { const f = window.fetch; window.fetch = async (...a) => { const u = String(a[0]?.url || a[0]);
  if (window.__slow && u.includes('shackles_campaign_state')) await new Promise(r => setTimeout(r, window.__slow)); return f(...a); }; })();"""


class Table:
    def __init__(self, browser, data=None, campaigns=()):
        self.b, self.cloud, self.errors = browser, lock_cloud.Cloud(), []
        self.cloud.seed("salt", "The Salt Road", "gulls and rope", dm="quarterdeck", data=data or party())
        for i, name in enumerate(campaigns):
            self.cloud.seed(f"camp-{i}", name, "x1", data=party())

    def device(self, w=390, h=844, slug="salt", human=False, **more):
        ctx = self.b.new_context(viewport={"width": w, "height": h}, service_workers="block", **more)
        ctx.add_init_script(self.cloud.script + SLOW)
        if human:
            ctx.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false }); new MutationObserver(() => { const e = document.getElementById('codexSplash'); if (e && !e.hidden && !e.classList.contains('is-waiting')) window.__opened = true; }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });")
        if slug:
            ctx.add_init_script(f"if (!localStorage.getItem('shacklesCampaignV1')) localStorage.setItem('shacklesCampaignV1', '{slug}');")
        ctx.route(self.cloud.url + "/**", self.cloud.handle)
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: self.errors.append(str(e)))
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => !!document.querySelector('.player-gate.active') || (typeof App !== 'undefined' && App._running)", timeout=20000)
        pg.wait_for_timeout(250)
        return pg


def say(pg, word):
    pg.fill("#accessPassword", word)
    pg.click("#accessGate .access-submit")


def gate(pg):
    return pg.evaluate("() => document.querySelector('.player-gate.active')?.id || ''")


def scene(pg):
    return pg.evaluate("() => document.getElementById('bookLogin')?.className.replace(' is-narrow', '') ?? null")


def names(pg):
    return pg.evaluate("() => [...document.querySelectorAll('#playerGate .gate-player')].map(b => [b.querySelector('.gate-player-name').textContent, b.querySelector('.gate-player-as')?.textContent || ''])")


def seen(pg, sel):
    """Really on top of the screen there, and not faded out."""
    return pg.evaluate("""sel => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); if (!r.width) return false;
      let o = 1; for (let x = e; x; x = x.parentElement) o *= +getComputedStyle(x).opacity;
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 20)); return o > .95 && !!t && (e.contains(t) || t.contains(e)); }""", sel)


def words(b):
    t = Table(b)
    pg = t.device()
    check("words: the book is shut, with the campaign's name on it", scene(pg) == "bk" and pg.locator("#bookLogin .bk-title strong").text_content() == "The Salt Road", scene(pg))
    check("words: under it, one box and one button, ready to type", seen(pg, "#accessGate .access-submit") and pg.evaluate("() => document.activeElement.id") == "accessPassword" and pg.locator("#accessGate .access-submit").inner_text() == "Open the book")
    say(pg, "wrong one")
    pg.wait_for_selector("#accessError:not([hidden])")
    check("words: a wrong password shakes the clasp, says so and stays shut", "is-wrong" in scene(pg) and gate(pg) == "accessGate" and "right password" in pg.locator("#accessError").inner_text(), [scene(pg), pg.locator("#accessError").inner_text()])
    say(pg, "gulls and rope")
    pg.wait_for_function("() => document.getElementById('bookLogin')?.classList.contains('is-open')", timeout=8000)
    check("words: the right one opens it, and the box is gone", not seen(pg, "#accessGate .access-submit"))
    pg.wait_for_timeout(2300)
    check("words: the names are on the page, the DM last", gate(pg) == "playerGate" and seen(pg, "#playerGate .gate-player") and names(pg) == [["Bea", "Wren Halloway"], ["Colm", "Sorrel Finch"], ["Ines", "DM, with their own password"]], names(pg))
    check("words: the book holds still once it is open", scene(pg) is not None and "is-still" in scene(pg) and pg.evaluate("() => document.getAnimations().filter(a => /^bk-/.test(a.animationName || '')).length") == 0, scene(pg))
    pg.click("#gateDmCard")
    pg.wait_for_timeout(1400)
    check("words: the DM's row turns one more page", gate(pg) == "dmLockGate" and seen(pg, "#dmLockPassword") and pg.locator("#dmLockGate .gate-seat").inner_text() == "Ines")
    pg.fill("#dmLockPassword", "nope")
    pg.click("#dmLockForm .access-submit")
    pg.wait_for_selector("#dmLockError:not([hidden])")
    check("words: a wrong DM password stays there", gate(pg) == "dmLockGate")
    pg.click("#dmLockGate .dm-lock-cancel")
    pg.wait_for_timeout(900)
    check("words: Back to the names", gate(pg) == "playerGate" and seen(pg, "#playerGate .gate-player"))
    pg.click(".gate-player:has-text('Colm')")
    check("words: the name tapped says Welcome", pg.evaluate("() => [...document.querySelectorAll('.gate-player.is-picked .gate-welcome')].map(e => getComputedStyle(e).display !== 'none' && e.textContent)") == ["Welcome"])
    pg.wait_for_timeout(1000)
    check("words: then the app, as Colm, with nothing of the book left", gate(pg) == "" and scene(pg) is None and pg.evaluate("() => state.settings.playerName") == "Colm" and pg.evaluate("() => document.documentElement.style.backgroundColor + document.querySelectorAll('.player-gate[class*=is-]').length") == "0")
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof App !== 'undefined' && App._running", timeout=20000)
    check("words: coming back, no book and no questions", gate(pg) == "" and scene(pg) is None)
    check("words: no page errors", not t.errors, t.errors)


def ways(b):
    t = Table(b)
    pg = t.device()
    say(pg, "quarterdeck")
    pg.wait_for_timeout(500)
    asked = []
    for _ in range(10):
        asked.append(gate(pg)); pg.wait_for_timeout(120)
    pg.wait_for_function("() => !document.getElementById('bookLogin')", timeout=8000)
    check("ways: the DM's password at the first page goes straight in, asking nothing else", not any(asked) and pg.evaluate("() => state.settings.playerName") == "Ines", asked)
    pg.evaluate("() => App.openAccessGate('The party password has changed. Type it again; anything you changed here is kept.')")
    pg.wait_for_timeout(300)
    check("ways: asked again, it says why above the box", scene(pg) == "bk" and seen(pg, "#accessGateHelp") and seen(pg, "#accessPassword"), scene(pg))
    say(pg, "gulls and rope")
    pg.wait_for_function("() => !document.getElementById('bookLogin')", timeout=8000)
    check("ways: and it is the same person, with no gate left", pg.evaluate("() => state.settings.playerName") == "Ines" and gate(pg) == "")

    pg = t.device()
    pg.evaluate("() => { window.__slow = 3600; }")
    say(pg, "gulls and rope")
    pg.wait_for_function("() => (document.querySelector('.bk-wait')?.textContent || '') !== ''", timeout=9000)
    check("ways: a slow cloud: the open page says what it is waiting for", pg.locator(".bk-wait").inner_text() == "Getting the names…" and gate(pg) != "playerGate")
    pg.wait_for_function("() => document.querySelector('#playerGate.active.is-set')", timeout=12000)
    check("ways: then the names", names(pg)[0][0] == "Bea" and pg.locator(".bk-wait").inner_text() == "" and seen(pg, "#playerGate .gate-player"))

    pg = t.device(reduced_motion="reduce")
    say(pg, "gulls and rope")
    pg.wait_for_function("() => document.getElementById('playerGate').classList.contains('active')", timeout=8000)
    pg.wait_for_timeout(250)
    check("ways: less motion: open at once, nothing moving", "is-still" in scene(pg) and pg.evaluate("() => document.getAnimations().filter(a => /^bk-/.test(a.animationName || '')).length") == 0 and seen(pg, "#playerGate .gate-player"), scene(pg))
    pg.click(".gate-player:has-text('Bea')")
    pg.wait_for_timeout(200)
    check("ways: and gone at once", scene(pg) is None)

    t.cloud.forget_users()                                        # the party password changed, say
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function("() => document.querySelector('#accessGate.active')", timeout=15000)
    say(pg, "gulls and rope")
    pg.wait_for_function("() => App._running && !document.querySelector('.player-gate.active')", timeout=9000)
    pg.wait_for_timeout(400)
    check("ways: signed out, back in: a device that knows who it is isn't asked again", gate(pg) == "" and scene(pg) is None and pg.evaluate("() => state.settings.playerName") == "Bea", [gate(pg), scene(pg)])

    pg = t.device(human=True)
    pg.wait_for_timeout(1300)
    check("ways: no opening plays in front of the login", pg.evaluate("() => !window.__opened && !document.getElementById('codexSplash')") and scene(pg) == "bk")
    check("ways: no page errors", not t.errors, t.errors)


def shelf(b):
    long = "The Extraordinary Voyages of the Brass Heron and Her Crew"
    t = Table(b, campaigns=(long, "Pneumonoultramicroscopic Tales", "Wed"))
    pg = t.device(slug=None)
    pg.wait_for_function("() => document.querySelectorAll('#campaignChoiceGrid .campaign-choice').length >= 4", timeout=8000)
    got = pg.evaluate("""() => [...document.querySelectorAll('#campaignChoiceGrid .campaign-choice')].map(b => { const c = b.querySelector('.bk-leather'), n = b.querySelector('.gate-camp-name'), C = c.getBoundingClientRect(), N = n.getBoundingClientRect();
      return [n.textContent, N.left >= C.left && N.right <= C.right + .5 && N.bottom < C.bottom && n.scrollWidth <= n.clientWidth + 1, c.style.getPropertyValue('--l1')]; })""")
    check("shelf: a book per campaign, every name inside its cover", {"The Salt Road", long, "Wed"} <= {g[0] for g in got} and all(g[1] for g in got), got)
    check("shelf: they are on the page of Codex+'s own book", scene(pg) is not None and gate(pg) == "campaignGate" and pg.locator("#bookLogin .bk-title strong").text_content() == "Codex+")
    check("shelf: Start a new campaign comes last", pg.evaluate("() => document.getElementById('campaignChoiceGrid').lastElementChild.classList.contains('gate-new-campaign')"))
    pg.click(".campaign-choice:has-text('The Salt Road')")
    pg.wait_for_function("() => document.querySelector('#accessGate.active') && document.getElementById('bookLogin')", timeout=15000)
    colour = [g[2] for g in got if g[0] == "The Salt Road"][0]
    check("shelf: the one tapped is the one that opens, in its own leather", bool(colour) and pg.evaluate("() => document.getElementById('bookLogin').style.getPropertyValue('--l1')") == colour and pg.locator("#bookLogin .bk-title strong").text_content() == "The Salt Road", colour)
    pg.wait_for_timeout(300)
    pg.click("#accessGateBack")
    pg.wait_for_timeout(500)
    check("shelf: A different campaign, and Back to this one", gate(pg) == "campaignGate" and "is-still" in (scene(pg) or "") and pg.locator("#campaignGateBack").inner_text() == "Back to The Salt Road")
    pg.click("#campaignGateBack")
    pg.wait_for_timeout(500)
    check("shelf: back at the shut book", gate(pg) == "accessGate" and scene(pg) == "bk")
    check("shelf: no page errors", not t.errors, t.errors)


MEASURE = """sel => { const g = document.querySelector('.player-gate.active'), W = innerWidth, H = innerHeight, out = [];
  g.querySelectorAll('button, input, h1, h2, p, label, .gate-player-name').forEach(e => { const r = e.getBoundingClientRect(); if (!r.width || e.hidden) return;
    if (r.left < 0 || r.right > W + .5) out.push([e.className || e.id || e.tagName, Math.round(r.left), Math.round(r.right)]); });
  const b = document.querySelector('.bk-page')?.getBoundingClientRect(), rows = [...g.querySelectorAll('.gate-player')].map(e => e.getBoundingClientRect().height);
  const box = g.querySelector('.access-submit')?.getBoundingClientRect();
  const inside = !b || !g.matches('#playerGate, #dmLockGate') || [...g.querySelectorAll('.gate-player, .access-submit, h1, h2')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= b.left && r.right <= b.right); });
  return { out, rows, button: box && [Math.round(box.height), getComputedStyle(g.querySelector('.access-submit')).fontSize, box.bottom <= H], inside, wide: document.documentElement.scrollWidth <= W }; }"""


def look(b):
    t = Table(b)
    for w, h in ((360, 640), (390, 844), (1280, 820)):
        pg = t.device(w, h)
        m = pg.evaluate(MEASURE)
        check(f"look {w}: shut: the button is 56px, 17px type and on the screen; nothing off it", m["button"] == [56, "17px", True] and not m["out"] and m["wide"], m)
        r = pg.evaluate("() => { const c = document.querySelector('.bk-cover').getBoundingClientRect(), f = document.getElementById('accessForm').getBoundingClientRect(); return [c.top, c.bottom, f.top, c.height]; }")
        check(f"look {w}: the book is above the box, clear of it", r[0] >= 0 and r[1] <= r[2] and r[3] > 120, r)
        say(pg, "gulls and rope")
        pg.wait_for_function("() => document.querySelector('#playerGate.is-set')", timeout=9000)
        pg.wait_for_timeout(200)
        m = pg.evaluate(MEASURE)
        check(f"look {w}: names 60px apart, inside the page", len(m["rows"]) == 3 and all(59.5 <= x <= 62 for x in m["rows"]) and m["inside"] and not m["out"], m)
        left = seen(pg, ".bk-left") if w < 900 else pg.evaluate("() => { const r = document.querySelector('.bk-left strong').getBoundingClientRect(); return r.left > 0 && r.width > 50 && +getComputedStyle(document.querySelector('.bk-left')).opacity === 1; }")
        check(f"look {w}: " + ("both pages show" if w >= 900 else "the page fills the width"), left if w >= 900 else pg.evaluate("() => document.querySelector('.bk-page').getBoundingClientRect().width / innerWidth") > .85)
        pg.click("#gateDmCard")
        pg.wait_for_timeout(1400)
        m = pg.evaluate(MEASURE)
        check(f"look {w}: the DM's page fits", m["button"][0] == 54 and m["button"][2] and m["inside"] and not m["out"], m)
        pg.context.close()
    check("look: no page errors", not t.errors, t.errors)


def smooth(b):
    t = Table(b)
    pg = t.device()
    cdp = pg.context.new_cdp_session(pg)
    frames = []

    def on(f):
        frames.append((f["metadata"]["timestamp"], f["data"]))
        cdp.send("Page.screencastFrameAck", {"sessionId": f["sessionId"]})
    cdp.on("Page.screencastFrame", on)
    pg.fill("#accessPassword", "gulls and rope")
    # 0.25 s in, the app is busy for 0.5 s: the book must keep moving.
    pg.evaluate("""() => { const o = new MutationObserver(() => { const r = document.getElementById('bookLogin'); if (!r?.classList.contains('is-open') || window.__b0) return; window.__b0 = 1;
      window.__moves = document.getAnimations().filter(a => /^bk-/.test(a.animationName || '')).map(a => [a.animationName, [...new Set(a.effect.getKeyframes().flatMap(k => Object.keys(k)))].filter(k => !['offset', 'computedOffset', 'easing', 'composite'].includes(k))]);
      setTimeout(() => { window.__b0 = performance.now(); while (performance.now() - window.__b0 < 500); window.__b1 = performance.now(); }, 250); }); o.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); }""")
    cdp.send("Page.startScreencast", {"format": "png"})
    pg.click("#accessGate .access-submit")
    pg.wait_for_function("() => window.__b1", timeout=8000)
    pg.wait_for_timeout(1500)
    cdp.send("Page.stopScreencast")
    moves = pg.evaluate("() => window.__moves")
    check("smooth: the book only moves and fades, nothing that has to be drawn again", bool(moves) and all(set(m[1]) <= {"transform", "opacity"} for m in moves), moves)
    check("smooth: and in few pieces", len(moves) <= 20, len(moves))
    origin = pg.evaluate("() => performance.timeOrigin") / 1000
    b0, b1 = (origin + pg.evaluate(f"() => window.__{k}") / 1000 for k in ("b0", "b1"))
    inside = [Image.open(io.BytesIO(base64.b64decode(d))).convert("L") for s, d in frames if b0 + .03 < s < b1]
    moved = sum(1 for x, y in zip(inside, inside[1:]) if ImageChops.difference(x, y).getbbox())
    check("smooth: it keeps moving through half a second when the app is busy", len(inside) >= 8 and moved >= len(inside) // 2, f"{moved} changes in {len(inside)} frames")
    pg.context.close()

    # A page halfway over, on a sharp screen: no strip may lose a piece (painted on the strips themselves,
    # the browser left out every tile but the first). The first strip is one colour from top to bottom.
    pg = t.device(1280, 820, device_scale_factor=2)
    pg.evaluate("() => { const o = setTimeout; window.setTimeout = (f, ms, ...a) => o(f, ms > 700 && ms < 3000 ? 1e6 : ms || 0, ...a); }")
    say(pg, "gulls and rope")
    pg.wait_for_function("() => document.getElementById('bookLogin')?.classList.contains('is-open')", timeout=8000)
    pg.evaluate("() => { const hold = () => document.getAnimations().forEach(a => { if (/^bk-/.test(a.animationName || '')) { a.pause(); a.currentTime = 1200; } }); hold(); setInterval(hold, 30); }")
    pg.wait_for_timeout(900)
    im = Image.open(io.BytesIO(pg.screenshot())).convert("RGB")
    r = pg.evaluate("() => { const p = document.querySelector('.bk-page').getBoundingClientRect(); return [p.left, p.top, p.bottom]; }")
    rows = [im.getpixel((int((r[0] - 24) * 2), int(y * 2))) for y in range(int(r[1]) + 20, int(r[2]) - 24, 6)]
    odd = [c for c in rows if min(c) < 175]                       # the cover's inside is 217,197,151; paper is 220,207,181 at its darkest here
    check("smooth: a turning page is whole from top to bottom on a sharp screen", len(rows) > 60 and len(odd) <= len(rows) * .3 and max(max(abs(a - c) for a, c in zip(rows[3], x)) for x in rows[-6:]) < 30, [rows[3], rows[-6:], len(odd)])
    check("smooth: no page errors", not t.errors, t.errors)


def main():
    if len(sys.argv) < 2:
        runs = [subprocess.Popen([sys.executable, __file__, part], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for part in PARTS[:4]]
        outs = [r.communicate()[0] for r in runs]
        last = subprocess.run([sys.executable, __file__, "smooth"], capture_output=True, text=True)      # alone: it measures frames
        print("".join(outs) + last.stdout + last.stderr)
        wrong = sum(r.returncode != 0 for r in runs) + (last.returncode != 0)
        print("PASS" if not wrong else f"{wrong} part(s) failed")
        sys.exit(1 if wrong else 0)
    with sync_playwright() as p:
        b = p.chromium.launch()
        globals()[sys.argv[1]](b)
        b.close()
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
