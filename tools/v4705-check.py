#!/usr/bin/env python3
"""
tools/v4705-check.py — v47.5, suggested changes (134-ask-box.js, 135-pending-changes.js,
76-ask-box.css; AI-ASSISTANT phase 6, board "An answer", the Suggested change card).

  1  each entry sent says what may be changed on it ("changeable"), from 135's FIELDS
  2  with a fake bridge returning good and bad proposals, only the good ones show:
     dropped are an entry that wasn't sent, a made-up field, a value not in the list, a
     place that doesn't exist and a value that is already so; "role" means the NPC's job
  3  the card: entry · field, old → new (or the line added to notes), why, Make the change · Leave it
  4  (v48.0) Leave it hides the card; Make the change makes it, as the person asking, with Undo,
     and changes nothing
  5  a reply without a why (bridge 2.2.0) still works; the question is the request
  6  a request from before v48.0 still shows to whoever asked
  7  the DM Screen row shows while one waits, and goes once it is decided; no setting for it
  8  360/390/1280: nothing outside the box, contrast; no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4705-check.py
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
SHOTS = "/tmp/claude-0/s/108028487206/scratchpad"
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)[:300]) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


SEED = """() => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
  const me = App.nonDmRoster()[0];
  App.selectPlayer(me.name);
  state.npcs = [
    { id: 'n1', name: 'Mira Saltwind', attitude: 'Suspicious', status: 'Alive', job: 'Harbourmaster', location: 'Port Peril', notes: 'Keeps the ledger.' },
    { id: 'n2', name: 'Orsolya Darkwater', attitude: 'Hostile', secret: true, visible: false } ];
  state.quests = []; state.orgs = []; state.ships = []; state.gods = [];
  state.locations = [{ id: 'l1', name: 'Port Peril', summary: 'A pirate city.' }];
  state.pendingChanges = [];
  localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: 's' }));
  Render.all();
  return AskBridge.health();
}"""

GOOD_BAD = [
    {"type": "npc", "id": "n1", "field": "attitude", "value": "friendly", "why": "She thanked the party on Day 131."},
    {"type": "npc", "id": "n1", "field": "role", "value": "Smuggler", "why": "She runs cargo at night now."},
    {"type": "npc", "id": "n1", "field": "notes", "value": "Owes the party a favour.", "why": "She said so."},
    {"type": "npc", "id": "n2", "field": "attitude", "value": "Friendly"},
    {"type": "npc", "id": "n9", "field": "attitude", "value": "Friendly"},
    {"type": "npc", "id": "n1", "field": "shoeSize", "value": "9"},
    {"type": "npc", "id": "n1", "field": "status", "value": "Sleepy"},
    {"type": "npc", "id": "n1", "field": "location", "value": "Atlantis"},
    {"type": "npc", "id": "n1", "field": "location", "value": "Port Peril"},
]


def run(width, height, first):
    tag = f"@{width}"
    fake = {"bodies": [], "reply": None}

    def handle(route, req):
        if req.url.endswith("/health"):
            return route.fulfill(status=200, json={"ok": True, "busy": False, "asking": "", "usual": 18, "ollama": "ready", "model": "m"})
        fake["bodies"].append(json.loads(req.post_data or "{}"))
        route.fulfill(status=200, json=fake["reply"])

    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route("https://bridge.test/**", handle)
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof PendingChanges !== 'undefined' && typeof AskBox !== 'undefined' && !!state", timeout=20000)
        pg.evaluate(SEED)
        pg.wait_for_function("() => AskBridge.status() === 'ready'", timeout=5000)

        def ask(q, reply):
            fake["reply"] = reply
            pg.evaluate("() => { AskBox.close(); AskBox.show(); }")
            pg.wait_for_timeout(100)
            pg.click("#askQ")
            pg.keyboard.type(q)
            pg.keyboard.press("Space")
            pg.wait_for_function("() => !document.getElementById('askGo').disabled", timeout=5000)
            pg.click("#askGo")
            pg.wait_for_function("() => AskBox.view() === 'answer'", timeout=8000)
            pg.wait_for_timeout(100)

        ask("Does Mira Saltwind trust us now?", {"answer": "Mostly. Her entry says she is suspicious, but she thanked you on Day 131.",
                                               "used": [{"type": "npc", "id": "n1"}], "proposals": GOOD_BAD})
        body = fake["bodies"][-1]
        ent = {f"{e['type']}:{e['id']}": e for e in body.get("entries", [])}
        # 1
        mira = ent.get("npc:n1", {})
        ch = mira.get("changeable", {})
        check(f"1 the entry says what may change {tag}", {k for k in ch if not k.startswith(("relation:", "feels:", "line"))} == {"attitude", "status", "job", "location", "notes"} and "Friendly" in ch.get("attitude", ""), ch)
        check(f"1 a place says only notes {tag}", ent.get("location:l1", {}).get("changeable", {}).keys() == {"notes"} if "location:l1" in ent else True, ent.get("location:l1"))
        check(f"1 no secret is sent {tag}", "npc:n2" not in ent and "Orsolya" not in json.dumps(body))

        # 2, 3
        cards = pg.evaluate("""() => [...document.querySelectorAll('#askSheet .ak-change')].map(c => ({
          what: c.querySelector('.ak-change-what')?.textContent, old: c.querySelector('.ak-old')?.textContent, nu: c.querySelector('.ak-new')?.textContent,
          add: c.querySelector('.ak-add')?.textContent, why: c.querySelector('.ak-why')?.textContent,
          btns: [...c.querySelectorAll('button')].map(x => x.textContent.trim()) }))""")
        whats = [c["what"] for c in cards]
        check(f"2 only the three good proposals show {tag}", whats == ["Mira Saltwind · Attitude", "Mira Saltwind · Role", "Mira Saltwind · Notes"], whats)
        check(f"3 old → new, spelled as the list has it {tag}", cards and cards[0]["old"] == "Suspicious" and cards[0]["nu"] == "Friendly", cards[:1])
        check(f"3 notes show the line to add {tag}", len(cards) > 2 and cards[2]["add"] == "Owes the party a favour.", cards[2:3])
        check(f"3 why and the two buttons {tag}", cards and cards[0]["why"] == "She thanked the party on Day 131." and cards[0]["btns"] == ["Make the change", "Leave it"], cards[:1])
        check(f"3 the note still says nothing has changed {tag}", "Nothing has been changed" in pg.inner_text("#askSheet .ak-note"))
        layout = pg.evaluate(LAYOUT)
        check(f"8 answer with cards {tag}: nothing outside the box, no sideways scroll", not layout["outside"] and not layout["sideways"], layout)
        check(f"8 answer with cards {tag}: text contrast", not layout["lowContrast"], layout["lowContrast"])
        pg.locator("#askSheet .ak-change").first.scroll_into_view_if_needed()
        pg.screenshot(path=f"{SHOTS}/v4705-answer-{width}.png")

        # 4
        pg.locator("#askSheet .ak-change").nth(1).locator(".ak-quiet").click()
        pg.wait_for_timeout(100)
        whats = pg.evaluate("() => [...document.querySelectorAll('#askSheet .ak-change-what')].map(x => x.textContent)")
        check(f"4 Leave it hides the card {tag}", whats == ["Mira Saltwind · Attitude", "Mira Saltwind · Notes"], whats)
        pg.evaluate("() => { UndoHistory.baseline = UndoHistory.snapshot(); }")   # the fixture was never committed
        pg.locator("#askSheet .ak-change").first.locator(".ak-send").click()
        # v48.0: whoever asked makes the change (Alex: "Don't need to send to dm")
        pg.wait_for_function("() => state.npcs[0].attitude === 'Friendly'", timeout=5000)
        pg.wait_for_timeout(200)
        r = pg.evaluate("""() => ({ n: (state.pendingChanges || []).length, dm: App.isDM(), log: state.log[0]?.action, by: state.npcs[0].updatedBy, me: App.currentRosterEntry()?.name,
          done: document.querySelector('#askSheet .ak-change .ak-sent')?.textContent, note: document.querySelector('#askSheet .ak-note')?.textContent, toast: document.getElementById('toast')?.textContent })""")
        check(f"4 a player's change is made at once, as theirs, and nothing waits for the DM {tag}",
              r["n"] == 0 and r["dm"] is False and r["by"] == r["me"] and "changed from the Ask box" in (r["log"] or "") and "Suspicious → Friendly" in (r["log"] or ""), r)
        check(f"4 the card, the note and the toast say so, with Undo {tag}", "Changed" in (r["done"] or "") and "Nothing has been changed" not in (r["note"] or "") and "Undo" in (r["toast"] or ""), r)
        check(f"4 no words about sending it to the DM {tag}", "to the DM" not in pg.inner_text("#askSheet"))
        pg.evaluate("() => Actions.undoLast()")
        pg.wait_for_timeout(250)
        check(f"4 one Undo takes it back {tag}", pg.evaluate("() => state.npcs[0].attitude") == "Suspicious")

        # 5
        ask("Mira works the docks now, can you change her role", {"answer": "That has been suggested for approval.", "used": [],
                                                                  "proposals": [{"type": "npc", "id": "n1", "field": "job", "value": "Dockhand"}]})
        cards = pg.evaluate("() => [...document.querySelectorAll('#askSheet .ak-change')].map(c => ({ why: !!c.querySelector('.ak-why'), nu: c.querySelector('.ak-new')?.textContent }))")
        check(f"5 a reply without a why shows its card without one {tag}", cards == [{"why": False, "nu": "Dockhand"}], cards)
        pg.locator("#askSheet .ak-send").first.click()
        pg.wait_for_function("() => state.npcs[0].job === 'Dockhand'", timeout=5000)
        check(f"5 the question is kept with the change in the log {tag}", "Mira works the docks" in json.dumps(pg.evaluate("() => state.log[0]")))

        # 6 a request from before v48.0 still shows to whoever asked, and the DM can still decide it
        pg.evaluate("""async () => {
          await PendingChanges.add({ request: 'An older request', changes: [{ type: 'npc', id: 'n1', field: 'status', value: 'Missing' }] });
          AskBox.again(); AskBox.close(); AskBox.show(); }""")
        pg.wait_for_timeout(150)
        rows = pg.evaluate("() => [...document.querySelectorAll('#askSheet .ak-mine-row')].map(r => r.textContent.replace(/\\s+/g, ' ').trim())")
        check(f"6 an older request still shows {tag}", len(rows) == 1 and "Status" in rows[0] and "Waiting" in rows[0], rows)
        layout = pg.evaluate(LAYOUT)
        check(f"8 compose with a request {tag}: nothing outside, contrast", not layout["outside"] and not layout["sideways"] and not layout["lowContrast"], layout)

        if first:
            # 7 the DM: the same card, no switch, and the queue's row goes once nothing waits
            pg.evaluate("() => { AskBox.close(); const dm = state.roster.find(r => r.role === 'dm'); App.selectPlayer(dm.name); Render.all(); }")
            check("7 the DM Screen row shows while an old request waits", "1 waiting" in pg.evaluate("() => PendingChanges.dmRow()"))
            pg.evaluate("async () => { await PendingChanges.approve(state.pendingChanges[0].id); await new Promise(r => setTimeout(r, 300)); Modal.close(); }")
            check("7 and goes when it is decided", pg.evaluate("() => [state.npcs[0].status, PendingChanges.dmRow()]") == ["Missing", ""])
            pg.evaluate("() => { App.go('more'); SettingsPages.open('device'); }")
            pg.wait_for_timeout(200)
            check("7 there is no setting for it any more", pg.locator("#askDirect").count() == 0)

        check(f"8 no script errors {tag}", not errors, errors)
        b.close()


run(390, 844, True)
run(360, 740, False)
run(1280, 900, False)
print(f"\n{len(failures)} FAIL")
sys.exit(1 if failures else 0)
