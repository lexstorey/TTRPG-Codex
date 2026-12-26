#!/usr/bin/env python3
"""
tools/v4705-check.py — v47.5, suggested changes (134-ask-box.js, 135-pending-changes.js,
76-ask-box.css; AI-ASSISTANT phase 6, board "An answer", the Suggested change card).

  1  each entry sent says what may be changed on it ("changeable"), from 135's FIELDS
  2  with a fake bridge returning good and bad proposals, only the good ones show:
     dropped are an entry that wasn't sent, a made-up field, a value not in the list, a
     place that doesn't exist and a value that is already so; "role" means the NPC's job
  3  the card: entry · field, old → new (or the line added to notes), why, Send · Leave it
  4  Leave it hides the card; Send puts it in Pending changes with the why as the request,
     and changes nothing
  5  a reply without a why (bridge 2.2.0) still works; the question is the request
  6  the asker sees what happened: waiting, approved, turned down with the reason
  7  the DM's own requests wait in the queue by default; with the Settings switch on,
     "Make the change" saves at once, with a log line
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
        check(f"1 the entry says what may change {tag}", {k for k in ch if not k.startswith("relation:")} == {"attitude", "status", "job", "location", "notes"} and "Friendly" in ch.get("attitude", ""), ch)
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
        check(f"3 why and the two buttons {tag}", cards and cards[0]["why"] == "She thanked the party on Day 131." and cards[0]["btns"] == ["Send to the DM", "Leave it"], cards[:1])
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
        pg.locator("#askSheet .ak-change").first.locator(".ak-send").click()
        pg.wait_for_function("() => (state.pendingChanges || []).length === 1", timeout=5000)
        pg.wait_for_timeout(150)
        r = pg.evaluate("""() => ({ p: state.pendingChanges[0], att: state.npcs[0].attitude,
          sent: document.querySelector('#askSheet .ak-change .ak-sent')?.textContent })""")
        check(f"4 Send puts it in Pending changes, the why as the request {tag}",
              r["p"]["status"] == "pending" and r["p"]["changes"][0]["field"] == "attitude" and r["p"]["changes"][0]["after"] == "Friendly" and r["p"]["request"] == "She thanked the party on Day 131.", r["p"])
        check(f"4 sending changes nothing and says so {tag}", r["att"] == "Suspicious" and "Sent to the DM" in (r["sent"] or ""), r)
        check(f"4 one request per Send {tag}", pg.evaluate("() => state.pendingChanges.length") == 1)

        # 5
        ask("Mira works the docks now, can you change her role", {"answer": "That has been suggested for approval.", "used": [],
                                                                  "proposals": [{"type": "npc", "id": "n1", "field": "job", "value": "Dockhand"}]})
        cards = pg.evaluate("() => [...document.querySelectorAll('#askSheet .ak-change')].map(c => ({ why: !!c.querySelector('.ak-why'), nu: c.querySelector('.ak-new')?.textContent }))")
        check(f"5 a reply without a why shows its card without one {tag}", cards == [{"why": False, "nu": "Dockhand"}], cards)
        pg.locator("#askSheet .ak-send").first.click()
        pg.wait_for_function("() => state.pendingChanges.length === 2", timeout=5000)
        check(f"5 the question is the request {tag}", pg.evaluate("() => state.pendingChanges[1].request").startswith("Mira works the docks"))

        # 6
        pg.evaluate("""async () => {
          const dm = state.roster.find(r => r.role === 'dm'); const me = state.settings.playerName;
          App.selectPlayer(dm.name);
          await PendingChanges.approve(state.pendingChanges[0].id);
          await new Promise(r => setTimeout(r, 300));
          PendingChanges.decline(state.pendingChanges[1].id);
          document.getElementById('pqReason').value = 'She is still a harbourmaster.';
          await PendingChanges._declineNow(state.pendingChanges[1].id);
          Modal.close();
          App.selectPlayer(me);
        }""")
        pg.wait_for_timeout(200)
        pg.evaluate("() => { AskBox.again(); AskBox.close(); AskBox.show(); }")
        pg.wait_for_timeout(150)
        rows = pg.evaluate("() => [...document.querySelectorAll('#askSheet .ak-mine-row')].map(r => r.textContent.replace(/\\s+/g, ' ').trim())")
        check(f"6 the asker sees approved and turned down, with the reason {tag}",
              len(rows) == 2 and any("Approved" in x and "Attitude" in x for x in rows) and any("Turned down" in x and "still a harbourmaster" in x for x in rows), rows)
        check(f"6 the approval changed the field {tag}", pg.evaluate("() => state.npcs[0].attitude") == "Friendly")
        layout = pg.evaluate(LAYOUT)
        check(f"8 compose with requests {tag}: nothing outside, contrast", not layout["outside"] and not layout["sideways"] and not layout["lowContrast"], layout)

        if first:
            # 7
            pg.evaluate("() => { const dm = state.roster.find(r => r.role === 'dm'); App.selectPlayer(dm.name); Render.all(); }")
            check("7 the DM's switch is off by default", pg.evaluate("() => PendingChanges.directOn()") is False)
            ask("Mark Mira as missing", {"answer": "Suggested.", "used": [], "proposals": [{"type": "npc", "id": "n1", "field": "status", "value": "missing"}]})
            check("7 off: the DM's card says Send to the DM", pg.inner_text("#askSheet .ak-send") == "Send to the DM")
            pg.evaluate("() => { AskBox.close(); App.go('more'); SettingsPages.open('device'); }")
            pg.wait_for_timeout(200)
            check("7 Settings › This device has the switch for the DM", pg.locator("#askDirect").count() == 1 and pg.get_attribute("#askDirect", "aria-checked") == "false")
            pg.click("#askDirect")
            pg.wait_for_timeout(300)
            check("7 the switch turns it on", pg.evaluate("() => state.campaign.askDirect") is True)
            ask("Mark Mira as missing", {"answer": "Suggested.", "used": [], "proposals": [{"type": "npc", "id": "n1", "field": "status", "value": "missing"}]})
            check("7 on: the card says Make the change", pg.inner_text("#askSheet .ak-send") == "Make the change")
            n = pg.evaluate("() => state.pendingChanges.length")
            pg.click("#askSheet .ak-send")
            pg.wait_for_function("() => state.npcs[0].status === 'Missing'", timeout=5000)
            pg.wait_for_timeout(150)
            r = pg.evaluate("() => ({ n: state.pendingChanges.length, log: state.log[0]?.action, done: document.querySelector('#askSheet .ak-sent')?.textContent, note: document.querySelector('#askSheet .ak-note')?.textContent })")
            check("7 on: saved at once, not queued, logged", r["n"] == n and "changed from the Ask box" in (r["log"] or "") and "Alive → Missing" in (r["log"] or ""), r)
            check("7 on: the card and note say it changed", "Changed" in (r["done"] or "") and "Nothing has been changed" not in (r["note"] or ""), r)
            pg.evaluate("() => { const me = App.nonDmRoster()[0]; App.selectPlayer(me.name); }")
            check("7 a player never skips the queue", pg.evaluate("() => PendingChanges.directOn()") is False)

        check(f"8 no script errors {tag}", not errors, errors)
        b.close()


run(390, 844, True)
run(360, 740, False)
run(1280, 900, False)
print(f"\n{len(failures)} FAIL")
sys.exit(1 if failures else 0)
