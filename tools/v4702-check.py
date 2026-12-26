#!/usr/bin/env python3
"""
tools/v4702-check.py — v47.2, the Ask box (134-ask-box.js, 76-ask-box.css).

A fake bridge answers at https://bridge.test; its /ask replies are held until the check
lets them go, so every state can be seen.

  1  no sparkle until this device can reach a bridge; then one in the bar (phone) or the
     sidebar (desktop)
  2  Ready: status line with the usual time, Try asking, the lock note; Ask waits for text
  3  Name an entry offers what you can see and never a secret; a chip sends its exact
     type and id first in the request, and nothing secret is in the request
  4  Your question running: "Reading N entries", the bar; closing keeps the answer
     waiting (brass dot), reopening shows it
  5  An answer: the reply, Read from chips that open the entry; closing and reopening
     after reading leaves nothing behind
  6  Someone else is asking: their name, Ask greys to "Free in a moment", typing is kept,
     Codex+ checks about every 3 seconds, and Ask lights up once they're done
  7  a refused question (409) goes back to that state with the question kept
  8  Stop waiting gives the question back; Escape closes
  9  Asleep: the words, Check again asks the bridge
 10  every state at 360, 390 and 1280: nothing outside the box, no sideways scroll, text
     contrast at least 4.5:1 (3:1 for large text); the campaign name keeps its room at 390
 11  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4702-check.py
"""
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)[:300]) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


SEED = """() => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
  App.selectPlayer(App.nonDmRoster()[0].name);
  state.npcs = [
    { id: 'n-pub', name: 'Mira Saltwind', job: 'Harbourmaster', location: 'Port Peril', attitude: 'Friendly', notes: 'Owes the party a favour.' },
    { id: 'n-two', name: 'Mirko Hale', job: 'Cooper', location: 'Port Peril' },
    { id: 'n-sec', name: 'Mirabel Shroud', job: 'Spy', secret: true, visible: false, secretKnownBy: [String(App.nonDmRoster()[0].id)], notes: 'SECRETNOTES' } ];
  state.locations = [{ id: 'l-pub', name: 'Port Peril', summary: 'A pirate city.' }];
  Render.all();
}"""

# Every visible text node inside the box: inside it, and readable.
LAYOUT = """() => {
  const box = document.getElementById('askSheet');
  const r = box.getBoundingClientRect();
  const out = { outside: [], lowContrast: [], sideways: box.scrollWidth > box.clientWidth + 1 };
  const lum = c => { const m = c.match(/[\\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    return [m[0], m[1], m[2]].map(f).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0); };
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; const a = b.match(/[\\d.]+/g); if (a && (a.length < 4 || Number(a[3]) > .5)) return b; } return 'rgb(251,247,236)'; };
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement; const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || el.closest('[hidden]') || !el.offsetWidth || el.tagName === 'TEXTAREA') continue;  // a textarea's text has no layout box of its own
    const range = document.createRange(); range.selectNodeContents(n); const t = range.getBoundingClientRect();
    if (t.left < r.left - 1 || t.right > r.right + 1) out.outside.push(n.textContent.trim().slice(0, 40));
    if (el.closest('button:disabled')) continue;  // disabled controls are exempt (WCAG 1.4.3)
    const L1 = lum(cs.color), L2 = lum(bgOf(el)); const ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
    const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && Number(cs.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) out.lowContrast.push(`${n.textContent.trim().slice(0, 30)} ${ratio.toFixed(2)}`);
  }
  return out;
}"""


def run(width, height, first):
    fake = {"health": {"ok": True, "busy": False, "asking": "", "usual": 18, "ollama": "ready", "model": "qwen2.5:14b"},
            "held": [], "bodies": [], "health_hits": 0, "down": False}

    def handle(route, req):
        if fake["down"]:
            return route.abort()
        if req.url.endswith("/health"):
            fake["health_hits"] += 1
            return route.fulfill(status=200, json=fake["health"])
        fake["bodies"].append(json.loads(req.post_data or "{}"))
        fake["held"].append(route)

    def release(status=200, body=None):
        route = fake["held"].pop(0)
        route.fulfill(status=status, json=body if body is not None else {
            "answer": "Mostly. Her entry says she is friendly.\n\nNothing says she has forgiven the fire.",
            "used": [{"type": "npc", "id": "n-pub"}, {"type": "location", "id": "l-pub"}], "proposals": []})

    tag = f"@{width}"
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route("https://bridge.test/**", handle)
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof AskBox !== 'undefined' && !!state", timeout=20000)
        pg.evaluate(SEED)
        desk = width >= 900
        btn = "#deskNav .dk-ask" if desk else "#cbAsk"
        visible = lambda: pg.evaluate(f"() => {{ const e = document.querySelector('{btn}'); return !!e && !e.hidden && e.offsetWidth > 0; }}")
        view = lambda: pg.evaluate("() => AskBox.isOpen() ? AskBox.view() : 'closed'")
        text = lambda: pg.evaluate("() => document.getElementById('askSheet').innerText")
        qtext = lambda: pg.evaluate("() => document.getElementById('askQ').textContent")  # v47.3: an editor, not a textarea

        def layout(state_name):
            r = pg.evaluate(LAYOUT)
            check(f"10 {state_name} {tag}: nothing outside the box, no sideways scroll", not r["outside"] and not r["sideways"], r)
            check(f"10 {state_name} {tag}: text contrast", not r["lowContrast"], r["lowContrast"])

        # 1
        check(f"1 no sparkle before a bridge is set {tag}", not visible())
        pg.evaluate("() => { localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: 's' })); return AskBridge.health(); }")
        pg.wait_for_timeout(200)
        pg.evaluate("() => Render.all()")
        check(f"1 the sparkle shows once it can reach one {tag}", visible())
        if not desk and first:
            names = pg.evaluate("() => { const t = document.getElementById('shipTitle'); return [t.offsetWidth, t.scrollWidth]; }")
            check(f"10 the campaign name keeps its room beside the sparkle {tag}", width < 390 or names[0] >= names[1], names)

        # 2
        pg.click(btn)
        pg.wait_for_timeout(150)
        t = text()
        check(f"2 Ready {tag}", view() == "compose" and "Ready · answers in about 18 seconds" in t and "Try asking" in t and "Secret entries never leave the app" in t, t[:200])
        check(f"2 Ask waits for a question {tag}", pg.is_disabled("#askGo"))
        check(f"2 the button reads as open {tag}", pg.get_attribute(btn, "aria-pressed") == "true")
        layout("Ready")

        # 3
        pg.click(".ak-name")
        pg.fill("#askFind", "mir")
        pg.wait_for_timeout(100)
        offered = pg.eval_on_selector_all(".ak-find-row .ak-find-name", "els => els.map(e => e.textContent)")
        check(f"3 Name an entry offers what you can see {tag}", "Mira Saltwind" in offered and "Mirko Hale" in offered, offered)
        check(f"3 a secret is never offered, even to someone told it {tag}", "Mirabel Shroud" not in offered and pg.evaluate("() => Utils.canViewSecret(state.npcs[2])"), offered)
        layout("Name an entry")
        pg.click(".ak-find-row:has-text('Mira Saltwind')")
        pg.fill("#askQ", "Does Mira still trust us after Mirabel Shroud talked?")
        check(f"3 the chip is there and Ask lights up {tag}", pg.locator(".ak-box .ak-chip").count() == 1 and not pg.is_disabled("#askGo"))

        # 4
        pg.click("#askGo")
        pg.wait_for_function("() => AskBox.view() === 'asking'", timeout=5000)
        sent = fake["bodies"][-1]
        check(f"3 the chip sends its exact type and id first {tag}", sent["entries"][0]["type"] == "npc" and sent["entries"][0]["id"] == "n-pub" and sent["entries"][0].get("why") == "linked", sent["entries"][:1])
        check(f"3 nothing secret is in the request {tag}", "Mirabel" not in json.dumps(sent) and "SECRETNOTES" not in json.dumps(sent), sent["question"])
        check(f"4 the asker goes by first name {tag}", sent.get("asker") and " " not in sent["asker"], sent.get("asker"))
        t = text()
        check(f"4 Your question running {tag}", "Answering your question" in t and "Reading 1 entry and what they link to" in t and "Stop waiting" in t, t[:200])
        layout("Running")
        pg.click(".ak-close")
        release()
        pg.wait_for_function(f"() => document.querySelector('{btn}').dataset.state === 'answer'", timeout=5000)
        check(f"4 closed, the answer waits behind a dot {tag}", view() == "closed")
        pg.click(btn)
        pg.wait_for_timeout(150)

        # 5
        t = text()
        check(f"5 An answer {tag}", view() == "answer" and "Nothing says she has forgiven the fire." in t and "Read from" in t and "Nothing has been changed" in t, t[:200])
        layout("Answer")
        pg.click(".ak-src:has-text('Mira Saltwind')")
        pg.wait_for_timeout(300)
        check(f"5 a Read from chip opens the entry {tag}", pg.evaluate("() => document.getElementById('modalBackdrop')?.classList.contains('active') && document.getElementById('modal').innerText.includes('Mira Saltwind')"))
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(200)
        check(f"5 Escape closes the entry first, the box stays {tag}", view() == "answer")
        pg.click(".ak-close")
        pg.click(btn)
        pg.wait_for_timeout(150)
        check(f"5 after reading, nothing survives closing {tag}", view() == "compose" and qtext() == "" and pg.locator(".ak-box .ak-chip").count() == 0)

        # 6
        fake["health"] = dict(fake["health"], ok=False, busy=True, asking="Tamsin")
        pg.evaluate("() => AskBridge.health()")
        pg.wait_for_timeout(150)
        pg.fill("#askQ", "What did we promise the Harbour Guild?")
        t = text()
        check(f"6 Someone else is asking {tag}", "Answering Tamsin’s question" in t and "Tamsin is asking a question" in t and "Free in a moment" in t and pg.is_disabled("#askGo"), t[:200])
        check(f"6 the sparkle shows the amber dot {tag}", pg.get_attribute(btn, "data-state") == "busy")
        layout("Busy")
        n0 = fake["health_hits"]
        pg.wait_for_timeout(6500)
        hits = fake["health_hits"] - n0
        check(f"6 Codex+ checks about every 3 seconds while open {tag}", 2 <= hits <= 3, hits)
        fake["health"] = dict(fake["health"], ok=True, busy=False, asking="")
        pg.wait_for_function("() => !document.getElementById('askGo').disabled", timeout=5000)
        check(f"6 Ask lights up when they're done, the question kept {tag}", qtext() == "What did we promise the Harbour Guild?")

        # 7
        pg.click("#askGo")
        pg.wait_for_function("() => AskBox.view() === 'asking'", timeout=5000)
        fake["health"] = dict(fake["health"], ok=False, busy=True, asking="Rook")
        release(409, {"error": "busy", "asking": "Rook"})
        pg.wait_for_function("() => AskBox.view() === 'compose'", timeout=5000)
        t = text()
        check(f"7 a refused question waits its turn, kept {tag}", "Rook is asking" in t and qtext() == "What did we promise the Harbour Guild?", t[:160])
        fake["health"] = dict(fake["health"], ok=True, busy=False, asking="")
        pg.evaluate("() => AskBridge.health()")
        pg.wait_for_function("() => !document.getElementById('askGo').disabled", timeout=5000)

        # 8
        pg.click("#askGo")
        pg.wait_for_function("() => AskBox.view() === 'asking'", timeout=5000)
        pg.click(".ak-quiet:has-text('Stop waiting')")
        check(f"8 Stop waiting gives the question back {tag}", view() == "compose" and qtext() == "What did we promise the Harbour Guild?")
        release()
        pg.wait_for_timeout(200)
        check(f"8 and the late answer is dropped {tag}", view() == "compose")
        pg.keyboard.press("Escape")
        check(f"8 Escape closes the box {tag}", view() == "closed")

        # 9
        fake["down"] = True
        pg.evaluate("() => AskBridge.health()")
        pg.wait_for_timeout(200)
        pg.click(btn)
        pg.wait_for_timeout(150)
        t = text()
        check(f"9 Asleep {tag}", view() == "asleep" and "The Ask box is asleep" in t and "Check again" in t and "Last answered" in t, t[:200])
        check(f"9 the sparkle greys {tag}", pg.get_attribute(btn, "data-state") == "asleep")
        layout("Asleep")
        fake["down"] = False
        pg.click(".ak-quiet:has-text('Check again')")
        pg.wait_for_function("() => AskBox.view() === 'compose'", timeout=5000)
        check(f"9 Check again wakes it once the PC answers {tag}", True)

        check(f"11 no script errors {tag}", not errors, errors[:3])
        b.close()


def main():
    for i, (w, h) in enumerate(((390, 844), (360, 740), (1280, 800))):
        run(w, h, i == 0)
    print(f"\n{len(failures)} failed" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
