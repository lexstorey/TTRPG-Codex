#!/usr/bin/env python3
"""
tools/v4703-check.py — v47.3, names spotted as you type (134-ask-box.js, 76-ask-box.css;
the "Names as you type" boards).

  1  matching: misspellings find the entry; a whole name or a first name spelled right is
     a solid box, a close match a dashed one; common words alone never match
  2  never a secret (even for someone told it) and never the DM's roster row
  3  real typing: a word is boxed only once it is finished (a first name is boxed, and the
     box takes in the surname once that is typed), the caret stays put, the text
     is exactly what was typed, the box shows the entry's picture or initial
  4  "It will read X and Y" under the box
  5  tapping a box lists the likely entries; choosing another one boxes and sends that one
  6  "Not an entry" leaves the words alone, unboxed and unsent
  7  what is sent: the boxed entries first, as linked; nothing secret
  8  360/390/1280: nothing outside the box, contrast; no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4703-check.py
"""
import importlib.util
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
spec = importlib.util.spec_from_file_location("v4702", os.path.join(os.path.dirname(__file__), "v4702-check.py"))
v4702 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v4702)
LAYOUT = v4702.LAYOUT
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)[:300]) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


SEED = """() => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
  const me = App.nonDmRoster()[0];
  App.selectPlayer(me.name);
  const dm = state.roster.find(r => r.role === 'dm');
  if (dm) dm.name = 'Gideon Marrow';
  state.npcs = [
    { id: 'n1', name: 'Smessa Fairwind', job: 'Captain', location: 'Port Peril' },
    { id: 'n2', name: 'Tessaly Windrow', job: 'Cook' },
    { id: 'n3', name: 'Brin Fairwind', job: 'Smuggler' },
    { id: 'n4', name: 'Orsolya Darkwater', secret: true, visible: false, secretKnownBy: [String(me.id)], notes: 'SECRETNOTES' } ];
  state.locations = [{ id: 'l1', name: 'Port Peril', summary: 'A pirate city.' }];
  localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: 's' }));
  Render.all();
  return AskBridge.health();
}"""


def run(width, height, first):
    tag = f"@{width}"
    bodies, held = [], []

    def handle(route, req):
        if req.url.endswith("/health"):
            return route.fulfill(status=200, json={"ok": True, "busy": False, "model": "m", "usual": 18})
        bodies.append(json.loads(req.post_data or "{}"))
        held.append(route)

    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route("https://bridge.test/**", handle)
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof AskBox !== 'undefined' && !!state", timeout=20000)
        pg.evaluate(SEED)
        pg.wait_for_timeout(200)
        spot = lambda q: pg.evaluate("q => AskBox._spot(q)", q)
        btn = "#deskNav .dk-ask" if width >= 900 else "#cbAsk"

        if first:
            # 1
            for q in ("what about smessa fairwind", "what about smesa farewind", "what about smasha fairwind",
                      "what about smessa fairwnd", "smessa's ship"):
                r = spot(q)
                check(f"1 '{q}' finds Smessa Fairwind", r and r[0]["entry"] == "Smessa Fairwind", r)
            r = spot("what about Smessa Fairwind")
            check("1 a whole name spelled right is a solid box", r and r[0]["exact"] and r[0]["typed"] == "Smessa Fairwind", r)
            r = spot("is Smessa angry")
            check("1 a first name spelled right is a solid box", r and r[0]["exact"] and r[0]["entry"] == "Smessa Fairwind", r)
            r = spot("is smesa farewind angry")
            check("1 a misspelling is a dashed box", r and not r[0]["exact"], r)
            r = spot("what about Fairwind")
            check("1 a surname two people share offers both", r and r[0]["others"] >= 1, r)
            r = spot("the captain of the port in the bay")
            check("1 common words alone never match", r == [], r)
            check("1 Port Peril as a whole name matches", [x["entry"] for x in spot("what happened in port peril")] == ["Port Peril"])
            # 2
            for q in ("what about Orsolya Darkwater", "what about orsolya", "is darkwater lying"):
                r = spot(q)
                check(f"2 a secret is never matched: '{q}'", all("Darkwater" not in x["entry"] for x in r), r)
            r = spot("ask Gideon Marrow")
            check("2 the DM's roster row is never matched", all("Gideon" not in x["entry"] for x in r), r)

        pg.click(btn)
        pg.wait_for_timeout(150)
        q = "#askQ"
        qtext = lambda: pg.evaluate("() => document.getElementById('askQ').textContent")
        tags = lambda: pg.evaluate("() => [...document.querySelectorAll('#askQ .ak-tag')].map(t => ({ text: t.textContent, close: t.classList.contains('is-close'), face: !!t.querySelector('.ak-face') }))")

        # 3
        pg.click(q)
        pg.keyboard.type("Does smesa farewin", delay=10)
        check(f"3 a word still being typed is not boxed {tag}", all("farewin" not in x["text"] for x in tags()), tags())
        pg.keyboard.type("d still trust us after the Port Peril job?", delay=10)
        pg.wait_for_timeout(150)
        typed = "Does smesa farewind still trust us after the Port Peril job?"
        check(f"3 the text is exactly what was typed {tag}", qtext() == typed, qtext())
        t = tags()
        check(f"3 both names boxed, the misspelling dashed, each with a face {tag}",
              [(x["text"], x["close"], x["face"]) for x in t] == [("smesa farewind", True, True), ("Port Peril", False, True)], t)
        pg.keyboard.type(" Thanks", delay=10)
        check(f"3 the caret stayed at the end {tag}", qtext() == typed + " Thanks", qtext())
        for _ in range(7):
            pg.keyboard.press("Backspace")
        check(f"3 backspace edits the words after a box {tag}", qtext() == typed, qtext())

        # 4
        seen = pg.inner_text("#askSeen")
        check(f"4 it says what it will read {tag}", "It will read Smessa Fairwind and Port Peril. Tap a name to change it." in seen, seen)
        layout = pg.evaluate(LAYOUT)
        check(f"8 boxes {tag}: inside the box, readable", not layout["outside"] and not layout["sideways"] and not layout["lowContrast"], layout)

        # 5
        pg.evaluate("() => { const q = document.getElementById('askQ'); q.textContent = ''; q.focus(); }")
        pg.keyboard.type("Is Fairwind in town?", delay=10)
        pg.wait_for_timeout(100)
        pg.click("#askQ .ak-tag")
        pg.wait_for_timeout(150)
        rows = pg.eval_on_selector_all(".ak-pick-row b", "els => els.map(e => e.textContent)")
        check(f"5 tapping a box lists the likely entries {tag}", set(rows) == {"Smessa Fairwind", "Brin Fairwind"}, rows)
        check(f"5 and never a secret {tag}", "Orsolya Darkwater" not in rows)
        layout = pg.evaluate(LAYOUT)
        check(f"8 the list {tag}: inside the box, readable", not layout["outside"] and not layout["sideways"] and not layout["lowContrast"], layout)
        other = [r for r in rows if r != pg.inner_text(".ak-pick-row.is-on b")][0]
        pg.click(f".ak-pick-row:has-text('{other}')")
        pg.wait_for_timeout(150)
        check(f"5 the chosen entry is what it will read {tag}", f"It will read {other}." in pg.inner_text("#askSeen"), pg.inner_text("#askSeen"))
        check(f"5 the words stay as typed {tag}", qtext() == "Is Fairwind in town?", qtext())

        # 7
        pg.click("#askGo")
        pg.wait_for_function("() => AskBox.view() === 'asking'", timeout=5000)
        sent = bodies[-1]
        first_entry = sent["entries"][0]
        want_id = "n3" if other == "Brin Fairwind" else "n1"
        check(f"7 the boxed entry is sent first, as linked {tag}", first_entry["id"] == want_id and first_entry.get("why") == "linked", first_entry)
        check(f"7 nothing secret is sent {tag}", "Darkwater" not in json.dumps(sent) and "SECRETNOTES" not in json.dumps(sent))
        pg.click(".ak-quiet:has-text('Stop waiting')")
        check(f"7 Stop waiting keeps the choice {tag}", f"It will read {other}." in pg.inner_text("#askSeen"))

        # 6
        pg.click("#askQ .ak-tag")
        pg.click(".ak-pick-leave")
        pg.wait_for_timeout(150)
        check(f"6 Not an entry: the words stay, unboxed {tag}", tags() == [] and qtext() == "Is Fairwind in town?", (tags(), qtext()))
        check(f"6 and nothing is said to be read {tag}", pg.is_hidden("#askSeen"))
        pg.click("#askGo")
        pg.wait_for_function("() => AskBox.view() === 'asking'", timeout=5000)
        check(f"6 and nothing linked is sent {tag}", not any(e.get("why") == "linked" for e in bodies[-1]["entries"]), bodies[-1]["entries"][:1])
        pg.click(".ak-quiet:has-text('Stop waiting')")

        # Escape closes the list before the box
        pg.evaluate("() => { const q = document.getElementById('askQ'); q.textContent = ''; q.focus(); }")
        pg.keyboard.type("Is Brin in town?", delay=5)
        pg.click("#askQ .ak-tag")
        pg.keyboard.press("Escape")
        check(f"5 Escape closes the list first {tag}", pg.locator(".ak-pick").count() == 0 and pg.evaluate("() => AskBox.isOpen()"))

        for r in held:
            try:
                r.abort()
            except Exception:
                pass
        check(f"8 no script errors {tag}", not errors, errors[:3])
        b.close()


def main():
    for i, (w, h) in enumerate(((390, 844), (360, 740), (1280, 800))):
        run(w, h, i == 0)
    print(f"\n{len(failures)} failed" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
